<script lang="ts" setup>
import type { ConfigSaveRequest, ConfigType } from '#/api';

import { computed, nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message, TextArea } from 'antdv-next';

import { useVbenForm, z } from '#/adapter/form';
import {
  createConfigApi,
  getConfigDetailApi,
  INIT_PASSWORD_CONFIG_KEY,
  resolveContextualErrorMessage,
  updateConfigApi,
} from '#/api';
import { DictTag, PasswordPolicyChecklist } from '#/components';
import {
  evaluatePasswordPolicy,
  PASSWORD_POLICY_SHORT_MESSAGE,
  preloadDicts,
} from '#/utils';

/**
 * 系统参数新增与编辑弹窗：
 * 锁定内置参数（`Y`）键名只读且禁降级、强校验 `sys.user.initPassword` 并展示强口令实时清单。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'ConfigFormModal' });

const emit = defineEmits<{
  /** 系统参数保存成功后触发，通知列表页刷新数据 */
  saved: [];
}>();

/** 系统参数弹窗打开入参载荷 */
export interface ConfigFormModalData {
  /** 编辑模式下的参数雪花主键 */
  configId?: string;
  /** 弹窗操作模式（新增或编辑） */
  mode: 'create' | 'edit';
}

const CONFIG_KEY_PATTERN = /^[a-zA-Z0-9._-]{2,100}$/;
const BASE_CONFIG_KEY_PROPS = {
  class: 'font-mono',
  'data-testid': 'config-form-key',
  maxlength: 100,
  placeholder: '例如 sys.user.initPassword 或 portal.welcome.title',
} as const;
const BASE_CONFIG_VALUE_PROPS = {
  class: 'w-full font-mono',
  'data-testid': 'config-form-value',
  maxlength: 2000,
  rows: 3,
  showCount: true,
} as const;

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const currentConfigType = ref<ConfigType>('N');
const lockedConfigKey = ref('');
const currentConfigKey = ref('');
const currentConfigValue = ref('');
const detailLoadFailed = ref(false);
const submitError = ref('');
let openSeq = 0;

const isBuiltinLocked = computed(
  () => mode.value === 'edit' && currentConfigType.value === 'Y',
);
const isInitPasswordKey = computed(
  () => currentConfigKey.value.trim() === INIT_PASSWORD_CONFIG_KEY,
);

function buildConfigKeyRule(locked: boolean) {
  if (locked) {
    return z.string();
  }
  return z
    .string()
    .trim()
    .regex(
      CONFIG_KEY_PATTERN,
      '参数键名仅支持 2~100 位字母、数字、点、下划线和短横线',
    );
}

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 92,
  },
  handleValuesChange: (values) => {
    currentConfigKey.value =
      typeof values.configKey === 'string' ? values.configKey : '';
    currentConfigValue.value =
      typeof values.configValue === 'string' ? values.configValue : '';
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'config-form-name',
        maxlength: 100,
        placeholder: '例如 用户管理-初始默认密码',
      },
      defaultValue: '',
      fieldName: 'configName',
      label: '参数名称',
      rules: z
        .string()
        .trim()
        .min(2, '参数名称长度须在 2~100 个字符之间')
        .max(100, '参数名称长度须在 2~100 个字符之间'),
    },
    {
      component: 'Input',
      componentProps: {
        ...BASE_CONFIG_KEY_PROPS,
        allowClear: true,
        disabled: false,
      },
      defaultValue: '',
      fieldName: 'configKey',
      label: '参数键名',
      rules: buildConfigKeyRule(false),
    },
    {
      component: 'Textarea',
      componentProps: {
        ...BASE_CONFIG_VALUE_PROPS,
        placeholder: '请输入参数键值',
      },
      defaultValue: '',
      dependencies: {
        resolve: ({ values }) => {
          const key = String(values.configKey ?? '').trim();
          const isInitPwd = key === INIT_PASSWORD_CONFIG_KEY;
          return {
            componentProps: {
              ...BASE_CONFIG_VALUE_PROPS,
              placeholder: isInitPwd
                ? '请输入符合平台强口令规则的初始默认密码'
                : '请输入参数键值',
            },
            required: true,
            rules: z.string('请输入参数键值').superRefine((val, ctx) => {
              if (isInitPwd) {
                // 初始默认口令须按原始未裁剪文本执行强口令校验，防止首尾空白绕过
                if (!evaluatePasswordPolicy(val).valid) {
                  ctx.addIssue({
                    code: 'custom',
                    message: PASSWORD_POLICY_SHORT_MESSAGE,
                  });
                }
                return;
              }
              const trimmed = val.trim();
              if (trimmed.length === 0 || trimmed.length > 2000) {
                ctx.addIssue({
                  code: 'custom',
                  message: '参数键值长度须在 1~2000 个字符之间',
                });
              }
            }),
          };
        },
        triggerFields: ['configKey'],
      },
      fieldName: 'configValue',
      label: '参数键值',
      labelClass: 'self-start pt-1',
    },
    {
      component: 'Input',
      defaultValue: 'N',
      fieldName: 'configType',
      label: '参数类型',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'config-form-remark',
        maxlength: 500,
        placeholder: '可选填写该参数用途及生效范围说明',
        rows: 2,
        showCount: true,
      },
      defaultValue: '',
      fieldName: 'remark',
      label: '备注',
      labelClass: 'self-start pt-1',
      rules: z
        .string()
        .trim()
        .max(500, '备注长度不能超过 500 个字符')
        .nullish(),
    },
  ],
  showDefaultActions: false,
});

function syncConfigKeySchema(locked: boolean): void {
  formApi.updateSchema([
    {
      componentProps: {
        ...BASE_CONFIG_KEY_PROPS,
        allowClear: !locked,
        disabled: locked,
      },
      description: locked
        ? '系统内置核心参数（Y）受保护，禁止修改参数键名或降级'
        : undefined,
      fieldName: 'configKey',
      rules: buildConfigKeyRule(locked),
    },
  ]);
}

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  currentConfigType.value = 'N';
  lockedConfigKey.value = '';
  currentConfigKey.value = '';
  currentConfigValue.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<ConfigFormModalData>({
  cancelText: '取消',
  class: 'w-[560px]',
  confirmText: '保存参数',
  destroyOnClose: true,
  onClosed: () => {
    resetLocalState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void initializeModal();
    }
  },
});

async function initializeModal(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = modalApi.getData() ?? { mode: 'create' };
  mode.value = data.mode;
  editingId.value = undefined;
  currentConfigType.value = 'N';
  lockedConfigKey.value = '';
  currentConfigKey.value = '';
  currentConfigValue.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';

  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: data.mode === 'edit' ? '编辑系统参数' : '新增系统参数',
  });

  await preloadDicts(['configType']);
  if (currentSeq !== openSeq) {
    return;
  }

  if (data.mode === 'edit' && data.configId) {
    try {
      const detail = await getConfigDetailApi(data.configId);
      if (currentSeq !== openSeq) {
        return;
      }
      editingId.value = detail.id;
      currentConfigType.value = detail.configType;
      lockedConfigKey.value = detail.configKey;
      currentConfigKey.value = detail.configKey;
      currentConfigValue.value = detail.configValue ?? '';

      const locked = detail.configType === 'Y';
      syncConfigKeySchema(locked);

      await nextTick();
      await formApi.setValues({
        configKey: detail.configKey ?? '',
        configName: detail.configName ?? '',
        configType: detail.configType ?? 'N',
        configValue: detail.configValue ?? '',
        remark: detail.remark ?? '',
      });
      await nextTick();
      await formApi.clearValidation();
      modalApi.setState({ confirmDisabled: false, loading: false });
    } catch (error) {
      if (currentSeq !== openSeq) {
        return;
      }
      detailLoadFailed.value = true;
      submitError.value = resolveContextualErrorMessage(
        error,
        '加载系统参数详情失败，请关闭重试',
      );
      modalApi.setState({ confirmDisabled: true, loading: false });
    }
    return;
  }

  syncConfigKeySchema(false);
  await nextTick();
  await formApi.reset({
    values: {
      configKey: '',
      configName: '',
      configType: 'N',
      configValue: '',
      remark: '',
    },
  });
  await formApi.clearValidation();
  if (currentSeq === openSeq) {
    modalApi.setState({ confirmDisabled: false, loading: false });
  }
}

async function handleConfirm(): Promise<void> {
  if (detailLoadFailed.value) {
    return;
  }
  const { valid } = await formApi.validate();
  if (!valid) {
    return;
  }

  const values = await formApi.getValues();
  const effectiveKey = isBuiltinLocked.value
    ? lockedConfigKey.value
    : String(values.configKey ?? '').trim();
  const rawValue = String(values.configValue ?? '');
  const payload: ConfigSaveRequest = {
    configKey: effectiveKey,
    configName: String(values.configName ?? '').trim(),
    configType: mode.value === 'create' ? 'N' : currentConfigType.value,
    configValue:
      effectiveKey === INIT_PASSWORD_CONFIG_KEY ? rawValue : rawValue.trim(),
    id: mode.value === 'edit' ? editingId.value : undefined,
    remark: String(values.remark ?? '').trim() || null,
  };

  submitError.value = '';
  modalApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateConfigApi(payload, { silentError: true });
      message.success(`已保存参数【${payload.configName}】`);
    } else {
      await createConfigApi(payload, { silentError: true });
      message.success(`已新增参数【${payload.configName}】`);
    }
    emit('saved');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存系统参数失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="config-form-modal">
      <Alert
        v-if="submitError"
        data-testid="config-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="config-detail-error"
      >
        未能加载系统参数详情，请关闭弹窗后重试
      </div>

      <template v-else>
        <Form>
          <template #configValue="slotProps">
            <div class="flex w-full flex-col gap-1.5">
              <TextArea v-bind="slotProps.componentProps" />
              <PasswordPolicyChecklist
                v-if="isInitPasswordKey"
                :password="currentConfigValue"
                test-id="config-password-policy"
              />
            </div>
          </template>

          <template #configType>
            <div data-testid="config-form-type">
              <DictTag code="configType" :value="currentConfigType" />
            </div>
          </template>
        </Form>
      </template>
    </div>
  </Modal>
</template>
