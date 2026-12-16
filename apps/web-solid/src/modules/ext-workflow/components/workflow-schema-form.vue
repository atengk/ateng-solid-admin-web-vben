<script lang="ts" setup>
import type {
  BackendFieldPermission,
  CanonicalFormSchema,
  CanonicalFormWidget,
  CanonicalSelectOption,
  WorkflowDeptOptionVO,
  WorkflowRecipientOptionsVO,
} from '../api/types';

import type { VbenFormSchema } from '#/adapter/form';

import { computed, markRaw, nextTick, ref, watch } from 'vue';

import { Alert } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';

import { formatWorkflowUserLabel } from '../composables/use-workflow-recipients';
import {
  buildInitialFormValues,
  collectDynamicRuleTriggerFields,
  evaluateDynamicRules,
  filterSubmittableFormData,
  normalizeCanonicalFormSchema,
  resolveEffectiveFieldState,
} from '../workflow-helper';
import WorkflowAttachmentField from './workflow-attachment-field.vue';

/**
 * 纯 VBen `useVbenForm` + `antdv-next` 规范表单动态渲染器：
 * 100% 对称支持 14 类叶子控件 + 3 类容器（`grid`/`card`/`subform`），
 * 执行节点级 `FieldPermission`（含 `subformKey.childKey` 二级权限）与结构化 `DynamicRule`（零 `eval`）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowSchemaForm' });

const props = withDefaults(
  defineProps<{
    fieldPermissions?: null | Record<string, BackendFieldPermission>;
    modelValue?: null | Record<string, unknown>;
    readonly?: boolean;
    recipients?: null | WorkflowRecipientOptionsVO;
    schema?: null | Record<string, unknown>;
    showEmptyHint?: boolean;
  }>(),
  {
    fieldPermissions: undefined,
    modelValue: undefined,
    readonly: false,
    recipients: undefined,
    schema: undefined,
    showEmptyHint: true,
  },
);

const validationNotice = ref('');

const normalizedSchema = computed<CanonicalFormSchema>(() =>
  normalizeCanonicalFormSchema(props.schema),
);

const hasWidgets = computed(() => normalizedSchema.value.widgets.length > 0);

const triggerFields = computed(() =>
  collectDynamicRuleTriggerFields(normalizedSchema.value),
);

const userSelectOptions = computed(() =>
  (props.recipients?.users ?? []).map((user) => ({
    label: formatWorkflowUserLabel(user),
    value: user.userId,
  })),
);

interface DeptTreeOption {
  children?: DeptTreeOption[];
  label: string;
  value: string;
}

function mapDeptTree(nodes: readonly WorkflowDeptOptionVO[]): DeptTreeOption[] {
  return nodes.map((item) => ({
    children:
      item.children && item.children.length > 0
        ? mapDeptTree(item.children)
        : undefined,
    label: item.deptName,
    value: item.id,
  }));
}

const deptTreeOptions = computed(() =>
  mapDeptTree(props.recipients?.departments ?? []),
);

// 静态列宽类映射，避免动态拼接 Tailwind 类名在构建期被裁剪
const SPAN_CLASS_MAP: Readonly<Record<number, string>> = {
  1: 'col-span-12 md:col-span-1',
  2: 'col-span-12 md:col-span-2',
  3: 'col-span-12 md:col-span-3',
  4: 'col-span-12 md:col-span-4',
  5: 'col-span-12 md:col-span-5',
  6: 'col-span-12 md:col-span-6',
  7: 'col-span-12 md:col-span-7',
  8: 'col-span-12 md:col-span-8',
  9: 'col-span-12 md:col-span-9',
  10: 'col-span-12 md:col-span-10',
  11: 'col-span-12 md:col-span-11',
  12: 'col-span-12',
};

function resolveColSpanClass(
  widget: CanonicalFormWidget,
  fallback = 12,
): string {
  const rawSpan = Number(widget.layout?.span ?? widget.props.span ?? 0);
  if (!Number.isFinite(rawSpan) || rawSpan <= 0) {
    return SPAN_CLASS_MAP[fallback] ?? 'col-span-12';
  }
  const cols12 =
    rawSpan > 12 ? Math.round((rawSpan / 24) * 12) : Math.round(rawSpan);
  const clamped = Math.max(1, Math.min(12, cols12));
  return SPAN_CLASS_MAP[clamped] ?? 'col-span-12';
}

function readOptions(rawOptions: unknown): CanonicalSelectOption[] {
  if (!Array.isArray(rawOptions)) {
    return [];
  }
  const options: CanonicalSelectOption[] = [];
  for (const item of rawOptions) {
    if (item && typeof item === 'object' && 'value' in item) {
      const rec = item as Record<string, unknown>;
      const value = rec.value as boolean | number | string;
      options.push({
        disabled: Boolean(rec.disabled),
        label: String(rec.label ?? value),
        value,
      });
    } else if (
      typeof item === 'string' ||
      typeof item === 'number' ||
      typeof item === 'boolean'
    ) {
      options.push({ label: String(item), value: item });
    }
  }
  return options;
}

function isBaseRequired(widget: CanonicalFormWidget): boolean {
  return Boolean(widget.rules?.some((rule) => rule.required === true));
}

function resolveDateFormat(rawFormat: unknown, showTime: boolean): string {
  if (typeof rawFormat === 'string' && rawFormat.trim()) {
    return rawFormat;
  }
  return showTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD';
}

function resolveGridFallbackSpan(
  columns: number,
  childCount: number,
  defaultColSpan: number,
): number {
  if (columns > 0) {
    return Math.max(1, Math.min(12, Math.floor(12 / columns)));
  }
  if (childCount > 0 && childCount <= 4) {
    return Math.max(3, Math.floor(12 / childCount));
  }
  return defaultColSpan;
}

function resolveRuleCode(
  widget: CanonicalFormWidget,
): 'required' | 'selectRequired' {
  switch (widget.type) {
    case 'date-picker':
    case 'date-range':
    case 'dept-picker':
    case 'dict-select':
    case 'radio':
    case 'select':
    case 'time-picker':
    case 'user-picker': {
      return 'selectRequired';
    }
    default: {
      return 'required';
    }
  }
}

function buildLeafFieldSchema(
  widget: CanonicalFormWidget,
  options: {
    formItemClass?: string;
    inSubform?: boolean;
    permissionKey: string;
  },
): null | VbenFormSchema {
  if (!widget.modelKey) {
    return null;
  }
  const baseRequired = isBaseRequired(widget);
  const initialEff = resolveEffectiveFieldState(
    options.permissionKey,
    props.fieldPermissions,
    props.readonly,
    baseRequired,
  );
  if (!initialEff.visible) {
    return null;
  }

  const ruleCode = resolveRuleCode(widget);
  const staticOptions = readOptions(widget.props.options);
  const commonProps: Record<string, unknown> = {
    placeholder:
      widget.placeholder ??
      (typeof widget.props.placeholder === 'string'
        ? widget.props.placeholder
        : undefined),
  };

  let component: VbenFormSchema['component'];
  let componentProps: Record<string, unknown>;
  let modelPropName: string | undefined;

  switch (widget.type) {
    case 'checkbox': {
      if (staticOptions.length > 0) {
        component = 'CheckboxGroup';
        componentProps = {
          class: 'w-auto',
          options: staticOptions,
          ...commonProps,
        };
      } else {
        component = 'Checkbox';
        modelPropName = 'checked';
        componentProps = {
          class: 'w-auto',
        };
      }
      break;
    }
    case 'date-picker': {
      const showTime = Boolean(
        widget.props.showTime || widget.props.type === 'datetime',
      );
      component = 'DatePicker';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        format: resolveDateFormat(widget.props.format, showTime),
        showTime,
        valueFormat: resolveDateFormat(widget.props.valueFormat, showTime),
        ...commonProps,
      };
      break;
    }
    case 'date-range': {
      const showTime = Boolean(
        widget.props.showTime || widget.props.type === 'datetimerange',
      );
      component = 'RangePicker';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        format: resolveDateFormat(widget.props.format, showTime),
        showTime,
        valueFormat: resolveDateFormat(widget.props.valueFormat, showTime),
      };
      break;
    }
    case 'dept-picker': {
      component = 'TreeSelect';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        fieldNames: { children: 'children', label: 'label', value: 'value' },
        multiple: Boolean(widget.props.multiple),
        showSearch: { treeNodeFilterProp: 'label' },
        treeData: deptTreeOptions.value,
        treeDefaultExpandAll: true,
        ...commonProps,
      };
      break;
    }
    case 'dict-select': {
      component = 'DictSelect';
      componentProps = {
        allowClear: true,
        dictType: String(widget.props.dictType ?? widget.props.code ?? ''),
        mode: widget.props.multiple ? 'multiple' : undefined,
        showSearch: true,
        ...commonProps,
      };
      break;
    }
    case 'file-upload': {
      component = markRaw(WorkflowAttachmentField);
      componentProps = {
        accept:
          typeof widget.props.accept === 'string' ? widget.props.accept : '',
        maxCount:
          typeof widget.props.maxCount === 'number' ? widget.props.maxCount : 5,
        maxSizeMb:
          typeof widget.props.maxSizeMb === 'number'
            ? widget.props.maxSizeMb
            : 20,
        multiple: widget.props.multiple !== false,
        readonly: initialEff.disabled,
        ...commonProps,
      };
      break;
    }
    case 'input': {
      component = 'Input';
      componentProps = {
        allowClear: true,
        maxlength:
          typeof widget.props.maxlength === 'number'
            ? widget.props.maxlength
            : undefined,
        ...commonProps,
      };
      break;
    }
    case 'input-number': {
      component = 'InputNumber';
      componentProps = {
        class: 'w-full',
        max:
          typeof widget.props.max === 'number' ? widget.props.max : undefined,
        min:
          typeof widget.props.min === 'number' ? widget.props.min : undefined,
        precision:
          typeof widget.props.precision === 'number'
            ? widget.props.precision
            : undefined,
        step:
          typeof widget.props.step === 'number' ? widget.props.step : undefined,
        ...commonProps,
      };
      break;
    }
    case 'radio': {
      component = 'RadioGroup';
      componentProps = {
        class: 'w-auto',
        options: staticOptions,
      };
      break;
    }
    case 'select': {
      component = 'Select';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        mode: widget.props.multiple ? 'multiple' : undefined,
        optionFilterProp: 'label',
        options: staticOptions,
        showSearch: staticOptions.length > 8,
        ...commonProps,
      };
      break;
    }
    case 'switch': {
      component = 'Switch';
      modelPropName = 'checked';
      componentProps = {
        checkedChildren: widget.props.activeText ?? '是',
        class: 'w-auto',
        unCheckedChildren: widget.props.inactiveText ?? '否',
      };
      break;
    }
    case 'textarea': {
      component = 'Textarea';
      componentProps = {
        allowClear: true,
        autoSize: { minRows: 2, maxRows: 5 },
        maxlength:
          typeof widget.props.maxlength === 'number'
            ? widget.props.maxlength
            : undefined,
        rows: typeof widget.props.rows === 'number' ? widget.props.rows : 3,
        ...commonProps,
      };
      break;
    }
    case 'time-picker': {
      component = 'TimePicker';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        format:
          typeof widget.props.format === 'string'
            ? widget.props.format
            : 'HH:mm:ss',
        valueFormat:
          typeof widget.props.valueFormat === 'string'
            ? widget.props.valueFormat
            : 'HH:mm:ss',
        ...commonProps,
      };
      break;
    }
    case 'user-picker': {
      component = 'Select';
      componentProps = {
        allowClear: true,
        class: 'w-full',
        mode: widget.props.multiple ? 'multiple' : undefined,
        optionFilterProp: 'label',
        options: userSelectOptions.value,
        showSearch: true,
        ...commonProps,
      };
      break;
    }
    default: {
      return null;
    }
  }

  const schemaTriggers = triggerFields.value;
  const dependencies =
    !options.inSubform && schemaTriggers.length > 0
      ? {
          resolve: ({
            actions,
            values,
          }: {
            actions: {
              getFieldValue: (name: string) => unknown;
              setFieldValue: (
                name: string,
                value: unknown,
                shouldValidate?: boolean,
              ) => Promise<void>;
            };
            values: Record<string, unknown>;
          }) => {
            const dynStates = evaluateDynamicRules(
              normalizedSchema.value,
              values,
            );
            const dyn = dynStates[options.permissionKey];
            const eff = resolveEffectiveFieldState(
              options.permissionKey,
              props.fieldPermissions,
              props.readonly,
              baseRequired,
              dyn,
            );
            if (dyn?.hasValueOverride && widget.modelKey && !eff.disabled) {
              const current = actions.getFieldValue(widget.modelKey);
              if (
                JSON.stringify(current) !== JSON.stringify(dyn.valueOverride)
              ) {
                void actions.setFieldValue(
                  widget.modelKey,
                  dyn.valueOverride,
                  false,
                );
              }
            }
            return {
              ...(widget.type === 'file-upload'
                ? { componentProps: { readonly: eff.disabled } }
                : {}),
              disabled: eff.disabled,
              if: eff.visible,
              required: eff.required,
              rules: eff.required ? ruleCode : null,
            };
          },
          triggerFields: schemaTriggers,
        }
      : undefined;

  return {
    component,
    componentProps,
    defaultValue: widget.defaultValue,
    dependencies,
    disabled: initialEff.disabled,
    fieldName: widget.modelKey,
    formItemClass: options.formItemClass ?? resolveColSpanClass(widget),
    label: widget.label,
    ...(modelPropName ? { modelPropName } : {}),
    rules: initialEff.required ? ruleCode : undefined,
  } as VbenFormSchema;
}

function buildSubformSchema(
  widget: CanonicalFormWidget,
): null | VbenFormSchema {
  if (!widget.modelKey) {
    return null;
  }
  const subformKey = widget.modelKey;
  const subformEff = resolveEffectiveFieldState(
    subformKey,
    props.fieldPermissions,
    props.readonly,
    isBaseRequired(widget),
  );
  if (!subformEff.visible) {
    return null;
  }

  const children: VbenFormSchema[] = [];
  for (const child of widget.children ?? []) {
    if (
      !child.modelKey ||
      child.type === 'grid' ||
      child.type === 'card' ||
      child.type === 'subform'
    ) {
      continue;
    }
    const childSchema = buildLeafFieldSchema(child, {
      formItemClass: 'w-full',
      inSubform: true,
      permissionKey: `${subformKey}.${child.modelKey}`,
    });
    if (childSchema) {
      children.push(childSchema);
    }
  }

  return {
    arrayProps: {
      addButtonText:
        typeof widget.props.addButtonText === 'string'
          ? widget.props.addButtonText
          : '添加一行',
      emptyText:
        typeof widget.props.emptyText === 'string'
          ? widget.props.emptyText
          : '暂无明细行',
      max:
        typeof widget.props.maxRows === 'number'
          ? widget.props.maxRows
          : undefined,
      min: typeof widget.props.minRows === 'number' ? widget.props.minRows : 0,
      showIndex: true,
    },
    children,
    defaultValue: [],
    disabled: subformEff.disabled,
    fieldName: subformKey,
    formItemClass: 'col-span-12',
    label: widget.label,
    rules: subformEff.required ? 'required' : undefined,
    type: 'array',
  } as VbenFormSchema;
}

function buildSchemasFromWidgets(
  widgets: readonly CanonicalFormWidget[],
  defaultColSpan = 12,
): VbenFormSchema[] {
  const result: VbenFormSchema[] = [];
  for (const widget of widgets) {
    if (widget.type === 'grid') {
      const childList = widget.children ?? [];
      const columns = Number(widget.props.columns ?? 0);
      const fallbackSpan = resolveGridFallbackSpan(
        columns,
        childList.length,
        defaultColSpan,
      );
      result.push(...buildSchemasFromWidgets(childList, fallbackSpan));
      continue;
    }

    if (widget.type === 'card') {
      const groupChildren = buildSchemasFromWidgets(widget.children ?? [], 12);
      if (groupChildren.length > 0) {
        result.push({
          children: groupChildren,
          collapsible: false,
          formItemClass: 'col-span-12',
          name: widget.id,
          title: widget.label,
          type: 'group',
          wrapperClass: 'grid-cols-12 gap-x-4',
        } as VbenFormSchema);
      }
      continue;
    }

    if (widget.type === 'subform') {
      const subformSchema = buildSubformSchema(widget);
      if (subformSchema) {
        result.push(subformSchema);
      }
      continue;
    }

    if (!widget.modelKey) {
      continue;
    }
    const leafSchema = buildLeafFieldSchema(widget, {
      formItemClass: resolveColSpanClass(widget, defaultColSpan),
      permissionKey: widget.modelKey,
    });
    if (leafSchema) {
      result.push(leafSchema);
    }
  }
  return result;
}

const formSchemas = computed<VbenFormSchema[]>(() =>
  buildSchemasFromWidgets(normalizedSchema.value.widgets, 12),
);

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
  },
  layout: 'vertical',
  schema: formSchemas.value,
  showDefaultActions: false,
  wrapperClass: 'grid-cols-12 gap-x-4',
});

async function syncInitialValues(): Promise<void> {
  await nextTick();
  const initial = buildInitialFormValues(props.schema, props.modelValue);
  await formApi.setValues(initial, false);
}

watch(
  formSchemas,
  async (nextSchemas) => {
    const existing = await formApi.getValues().catch(() => ({}));
    formApi.setState({ schema: nextSchemas });
    await nextTick();
    const defaults = buildInitialFormValues(props.schema, props.modelValue);
    const merged = { ...defaults, ...existing };
    await formApi.setValues(merged, false);
  },
  { flush: 'post' },
);

watch(
  () => props.modelValue,
  async () => {
    await syncInitialValues();
  },
  { deep: true, immediate: true },
);

function checkCustomRequiredFields(
  values: Record<string, unknown>,
): null | string {
  const dynStates = evaluateDynamicRules(normalizedSchema.value, values);

  function walk(widgets: readonly CanonicalFormWidget[]): null | string {
    for (const widget of widgets) {
      if (widget.type === 'grid' || widget.type === 'card') {
        const err = walk(widget.children ?? []);
        if (err) {
          return err;
        }
        continue;
      }
      if (!widget.modelKey) {
        continue;
      }
      const eff = resolveEffectiveFieldState(
        widget.modelKey,
        props.fieldPermissions,
        props.readonly,
        isBaseRequired(widget),
        dynStates[widget.modelKey],
      );
      if (!eff.required) {
        continue;
      }
      const value = values[widget.modelKey];
      if (
        (widget.type === 'file-upload' || widget.type === 'subform') &&
        (!Array.isArray(value) || value.length === 0)
      ) {
        return widget.type === 'file-upload'
          ? `请上传必填附件【${widget.label}】`
          : `请至少添加一行必填明细【${widget.label}】`;
      }
    }
    return null;
  }

  return walk(normalizedSchema.value.widgets);
}

export interface WorkflowSchemaFormValidateResult {
  submittableValues: Record<string, unknown>;
  valid: boolean;
  values: Record<string, unknown>;
}

async function validate(): Promise<WorkflowSchemaFormValidateResult> {
  validationNotice.value = '';
  const result = await formApi.validate();
  const values = (await formApi.getValues()) as Record<string, unknown>;
  const customErr = checkCustomRequiredFields(values);
  if (!result.valid || customErr) {
    validationNotice.value = customErr || '请检查并补全标红的必填表单项';
    return {
      submittableValues: {},
      valid: false,
      values,
    };
  }
  return {
    submittableValues: filterSubmittableFormData(
      values,
      props.schema,
      props.fieldPermissions,
    ),
    valid: true,
    values,
  };
}

async function getValues(): Promise<Record<string, unknown>> {
  return (await formApi.getValues()) as Record<string, unknown>;
}

async function setValues(values: Record<string, unknown>): Promise<void> {
  await formApi.setValues(values, false);
}

async function resetForm(): Promise<void> {
  validationNotice.value = '';
  const initial = buildInitialFormValues(props.schema, props.modelValue);
  await formApi.resetForm({ values: initial });
}

defineExpose({
  getValues,
  resetForm,
  setValues,
  validate,
});
</script>

<template>
  <div class="w-full" data-testid="wf-schema-form">
    <Alert
      v-if="validationNotice"
      aria-live="polite"
      class="mb-3"
      role="alert"
      show-icon
      :title="validationNotice"
      type="error"
      variant="outlined"
    />

    <Form v-if="hasWidgets" />

    <div
      v-else-if="props.showEmptyHint"
      class="border-border text-muted-foreground rounded-md border border-dashed px-4 py-8 text-center text-xs"
      data-testid="wf-schema-form-empty"
    >
      该流程未配置业务表单字段，可直接填写申请标题与说明后提交。
    </div>
  </div>
</template>
