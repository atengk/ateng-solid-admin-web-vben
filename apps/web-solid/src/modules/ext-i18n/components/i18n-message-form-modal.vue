<script lang="ts" setup>
import type { FormInstance, Rule } from 'antdv-next';

import type { I18nLanguageVO, I18nMessageMergedVO } from '../api/i18n';
import type { I18nMessageCategory } from '../i18n-helper';

import type { CommonStatus } from '#/api';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Form,
  FormItem,
  Input,
  message,
  Modal,
  Radio,
  RadioGroup,
  Select,
  SelectOption,
  TextArea,
} from 'antdv-next';

import {
  createI18nMessageApi,
  updateI18nMessageApi,
  upsertI18nMessageApi,
} from '../api/i18n';
import {
  I18N_CATEGORY_OPTIONS,
  MAX_MESSAGE_VALUE_LENGTH,
  resolveUnhandledI18nErrorMessage,
  validateMessageKeyAndPrefix,
} from '../i18n-helper';

/**
 * 动态多语言词条新增、编辑与租户一键覆写弹窗（560px）：
 * 新增时实时校验词条键名格式、原型污染防护及 5 类正交命名空间前缀规则；
 * 覆写模式同步回显平台基线原文作为参照。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nMessageFormModal' });

const props = defineProps<{
  /** 新增时的默认目标语种 */
  defaultLocaleCode?: string;
  /** 当前可选语种清单 */
  languages: I18nLanguageVO[];
  /** 操作模式 */
  mode: 'create' | 'edit' | 'override';
  /** 编辑或覆写模式的目标合并词条行 */
  targetRow?: I18nMessageMergedVO | null;
}>();

const emit = defineEmits<{
  saved: [info: { category: I18nMessageCategory; localeCode: string }];
}>();

const open = defineModel<boolean>('open', { default: false });

const isCreate = computed<boolean>(() => props.mode === 'create');
const isOverride = computed<boolean>(() => props.mode === 'override');
const modalTitle = computed<string>(() => {
  if (props.mode === 'override') {
    return '租户覆写词条';
  }
  if (props.mode === 'edit') {
    return '修改多语言词条';
  }
  return '新增多语言词条';
});

const formRef = ref<FormInstance>();
const saving = ref<boolean>(false);
const submitError = ref<string>('');

const form = reactive({
  category: 'UI' as I18nMessageCategory,
  localeCode: '',
  messageKey: '',
  messageValue: '',
  remark: '',
  status: 0 as CommonStatus,
});

const selectedCategoryHint = computed<string>(
  () =>
    I18N_CATEGORY_OPTIONS.find((item) => item.value === form.category)
      ?.prefixHint ?? '',
);

const rules = computed<Record<string, Rule[]>>(() => ({
  category: [{ message: '请选择词条分类', required: true, trigger: 'change' }],
  localeCode: [
    { message: '请选择目标语种', required: true, trigger: 'change' },
  ],
  messageKey: [
    {
      required: isCreate.value,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        if (!isCreate.value) {
          return;
        }
        const err = validateMessageKeyAndPrefix(value ?? '', form.category);
        if (err) {
          throw new Error(err);
        }
      },
    },
  ],
  messageValue: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          throw new Error('译文内容不能为空');
        }
        if ((value ?? '').length > MAX_MESSAGE_VALUE_LENGTH) {
          throw new Error(
            `译文内容不能超过 ${MAX_MESSAGE_VALUE_LENGTH} 个字符`,
          );
        }
      },
    },
  ],
  remark: [
    { max: 255, message: '备注长度不能超过 255 个字符', trigger: 'blur' },
  ],
}));

function syncInitialForm(): void {
  submitError.value = '';
  const row = props.targetRow;
  if (!isCreate.value && row) {
    form.localeCode = row.localeCode;
    form.category = row.category;
    form.messageKey = row.messageKey;
    form.messageValue =
      props.mode === 'override'
        ? (row.overrideValue ?? row.platformValue ?? row.effectiveValue ?? '')
        : (row.overrideValue ?? row.effectiveValue ?? '');
    form.status = row.status ?? 0;
    form.remark = row.remark ?? '';
  } else {
    form.localeCode =
      props.defaultLocaleCode ||
      props.languages.find((item) => item.status === 0)?.localeCode ||
      'zh-CN';
    form.category = 'UI';
    form.messageKey = '';
    form.messageValue = '';
    form.status = 0;
    form.remark = '';
  }
  formRef.value?.clearValidate?.();
}

watch(
  () => [open.value, props.mode, props.targetRow] as const,
  ([opened]) => {
    if (opened) {
      syncInitialForm();
    } else {
      submitError.value = '';
    }
  },
);

async function handleConfirm(): Promise<void> {
  if (saving.value) {
    return;
  }
  const valid = await formRef.value
    ?.validate()
    .then(() => true)
    .catch(() => false);
  if (!valid) {
    return;
  }
  saving.value = true;
  submitError.value = '';
  try {
    const trimmedValue = form.messageValue.trim();
    const trimmedRemark = form.remark.trim() || null;
    if (props.mode === 'create') {
      await createI18nMessageApi({
        category: form.category,
        localeCode: form.localeCode,
        messageKey: form.messageKey.trim(),
        messageValue: trimmedValue,
        remark: trimmedRemark,
        status: form.status,
      });
      message.success('已新增多语言词条');
    } else if (props.mode === 'override' || !props.targetRow?.id) {
      await upsertI18nMessageApi({
        category: form.category,
        localeCode: form.localeCode,
        messageKey: form.messageKey.trim(),
        messageValue: trimmedValue,
        remark: trimmedRemark,
        status: form.status,
      });
      message.success(
        props.mode === 'override' ? '已保存租户覆写词条' : '已补译并保存词条',
      );
    } else {
      await updateI18nMessageApi(props.targetRow.id, {
        messageValue: trimmedValue,
        remark: trimmedRemark,
        status: form.status,
      });
      message.success('已更新多语言词条');
    }
    open.value = false;
    emit('saved', { category: form.category, localeCode: form.localeCode });
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '保存词条失败，请检查键名或输入内容',
    );
    if (msg) {
      submitError.value = msg;
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="open"
    destroy-on-hidden
    :footer="null"
    :title="modalTitle"
    width="560px"
  >
    <div class="flex flex-col gap-3 pt-1">
      <Alert
        v-if="submitError"
        :closable="false"
        data-testid="i18n-msg-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="isOverride && targetRow?.platformValue"
        class="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-foreground"
      >
        <div class="font-medium">平台基线参考译文：</div>
        <div class="mt-1 break-all text-muted-foreground">
          {{ targetRow.platformValue }}
        </div>
      </div>

      <Form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <div class="grid grid-cols-2 gap-4">
          <FormItem label="目标语种" name="localeCode">
            <Select
              v-model:value="form.localeCode"
              class="w-full"
              :disabled="!isCreate"
            >
              <SelectOption
                v-for="lang in languages"
                :key="lang.localeCode"
                :disabled="lang.status !== 0"
                :value="lang.localeCode"
              >
                {{ lang.displayName }} ({{ lang.localeCode }})
              </SelectOption>
            </Select>
          </FormItem>

          <FormItem label="词条分类" name="category">
            <Select
              v-model:value="form.category"
              class="w-full"
              :disabled="!isCreate"
            >
              <SelectOption
                v-for="cat in I18N_CATEGORY_OPTIONS"
                :key="cat.value"
                :value="cat.value"
              >
                {{ cat.label }}
              </SelectOption>
            </Select>
          </FormItem>
        </div>

        <FormItem label="词条键名" name="messageKey">
          <Input
            v-model:value="form.messageKey"
            class="font-mono"
            data-testid="i18n-msg-key-input"
            :disabled="!isCreate"
            :maxlength="191"
            placeholder="如 ui.login.submit / error.101002 / dict.sys_user_gender.0"
            :readonly="!isCreate"
          />
          <div v-if="isCreate" class="mt-1 text-[11px] text-muted-foreground">
            命名约束：{{ selectedCategoryHint }}
          </div>
        </FormItem>

        <FormItem label="译文内容" name="messageValue">
          <TextArea
            v-model:value="form.messageValue"
            data-testid="i18n-msg-value-input"
            :maxlength="MAX_MESSAGE_VALUE_LENGTH"
            placeholder="请输入对应语种的译文文案"
            :rows="3"
            show-count
          />
        </FormItem>

        <FormItem label="启停状态" name="status">
          <RadioGroup v-model:value="form.status">
            <Radio :value="0">启用</Radio>
            <Radio :value="1">停用</Radio>
          </RadioGroup>
        </FormItem>

        <FormItem label="备注" name="remark">
          <Input
            v-model:value="form.remark"
            :maxlength="255"
            placeholder="可选，记录上下文或使用场景"
          />
        </FormItem>
      </Form>

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button html-type="button" @click="open = false">取消</Button>
        <Button
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleConfirm"
        >
          {{ isOverride ? '保存覆写' : '保存词条' }}
        </Button>
      </div>
    </div>
  </Modal>
</template>
