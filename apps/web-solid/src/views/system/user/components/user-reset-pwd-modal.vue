<script lang="ts" setup>
import type { UserVO } from '#/api';

import { nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, InputPassword, message } from 'antdv-next';

import { useVbenForm, z } from '#/adapter/form';
import {
  getConfigByKeyApi,
  INIT_PASSWORD_CONFIG_KEY,
  resetUserPasswordApi,
  resolveContextualErrorMessage,
} from '#/api';
import { PasswordPolicyChecklist } from '#/components';
import { evaluatePasswordPolicy, PASSWORD_POLICY_SHORT_MESSAGE } from '#/utils';

/**
 * 管理员重置用户密码弹窗：
 * 异步预填 `sys.user.initPassword` 并执行全站强口令复杂度校验，重置后服务端强制下线目标用户全端会话。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'UserResetPwdModal' });

const emit = defineEmits<{
  /** 重置密码成功后触发 */
  saved: [];
}>();

/** 重置密码弹窗打开入参载荷 */
export interface UserResetPwdModalData {
  /** 目标用户摘要对象 */
  user: Pick<UserVO, 'id' | 'nickname' | 'username'>;
}

const targetUser = ref<null | Pick<UserVO, 'id' | 'nickname' | 'username'>>(
  null,
);
const currentPassword = ref('');
const submitError = ref('');
let openSeq = 0;

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 80,
  },
  handleValuesChange: (values) => {
    currentPassword.value =
      typeof values.password === 'string' ? values.password : '';
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'InputPassword',
      defaultValue: '',
      fieldName: 'password',
      label: '新密码',
      labelClass: 'self-start pt-1',
      rules: z
        .string('请输入新密码')
        .refine(
          (val) => evaluatePasswordPolicy(val).valid,
          PASSWORD_POLICY_SHORT_MESSAGE,
        ),
    },
  ],
  showDefaultActions: false,
});

function resetLocalState(): void {
  targetUser.value = null;
  currentPassword.value = '';
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<UserResetPwdModalData>({
  cancelText: '取消',
  class: 'w-[480px]',
  confirmText: '确认重置',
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
  const data = modalApi.getData();

  resetLocalState();
  targetUser.value = data?.user ?? null;

  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: '重置用户密码',
  });

  try {
    const initPassword = await getConfigByKeyApi(
      INIT_PASSWORD_CONFIG_KEY,
    ).catch(() => null);
    if (currentSeq !== openSeq) {
      return;
    }

    const prefilled = initPassword ?? '';
    currentPassword.value = prefilled;
    await nextTick();
    await formApi.reset({
      values: {
        password: prefilled,
      },
    });
    await formApi.clearValidation();

    if (currentSeq === openSeq) {
      modalApi.setState({
        confirmDisabled: !targetUser.value,
        loading: false,
      });
    }
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    submitError.value = resolveContextualErrorMessage(
      error,
      '读取系统默认初始密码失败，请手动输入强密码',
    );
    modalApi.setState({
      confirmDisabled: !targetUser.value,
      loading: false,
    });
  }
}

async function handleConfirm(): Promise<void> {
  if (!targetUser.value) {
    return;
  }
  const { valid } = await formApi.validate();
  if (!valid) {
    return;
  }
  const values = await formApi.getValues();
  const password = String(values.password ?? '');

  submitError.value = '';
  modalApi.lock();
  try {
    await resetUserPasswordApi(
      targetUser.value.id,
      { password },
      { silentError: true },
    );
    message.success(
      `已重置用户【${targetUser.value.nickname}】的登录密码并通知重新登录`,
    );
    emit('saved');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '重置用户密码失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="user-reset-pwd-modal">
      <Alert
        v-if="submitError"
        data-testid="user-reset-pwd-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <p v-if="targetUser" class="m-0 text-sm text-muted-foreground">
        即将重置用户
        <span class="font-medium text-foreground">
          {{ targetUser.nickname }}
        </span>
        <span class="font-mono">({{ targetUser.username }})</span>
        的登录密码，重置后其全部在线会话将强制下线。
      </p>

      <Form>
        <template #password="slotProps">
          <div class="flex w-full flex-col gap-1.5">
            <InputPassword
              autocomplete="new-password"
              data-testid="user-reset-pwd-input"
              :maxlength="20"
              placeholder="请输入符合全站强口令规则的新密码"
              :value="slotProps.modelValue"
              @update:value="
                (val) => slotProps.componentField['onUpdate:modelValue'](val)
              "
            />
            <PasswordPolicyChecklist :password="currentPassword" />
          </div>
        </template>
      </Form>
    </div>
  </Modal>
</template>
