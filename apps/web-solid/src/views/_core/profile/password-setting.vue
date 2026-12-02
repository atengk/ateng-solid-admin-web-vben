<script setup lang="ts">
import type { FormInstance, Rule } from 'antdv-next';

import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { CircleAlert, CircleCheckBig } from '@vben/icons';
import { preferences } from '@vben/preferences';

import {
  Alert,
  Button,
  Form,
  FormItem,
  InputPassword,
  message,
} from 'antdv-next';

import { resolveContextualErrorMessage, updatePasswordApi } from '#/api';
import { useAuthStore } from '#/store';
import {
  evaluatePasswordPolicy,
  PASSWORD_MAX_LENGTH,
  PASSWORD_POLICY_SHORT_MESSAGE,
} from '#/utils';

/**
 * 个人中心自助改密面板：实时展示 4 项强口令规则达标进度，提交成功后同步清理本地登录态并跳转登录页。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'ProfilePasswordSetting' });

const router = useRouter();
const authStore = useAuthStore();

const formRef = ref<FormInstance>();
let activeSubmitValidationCount = 0;
const submitting = ref(false);
const submitError = ref('');

const formState = reactive({
  confirmPassword: '',
  newPassword: '',
  oldPassword: '',
});

const policy = computed(() => evaluatePasswordPolicy(formState.newPassword));
const isDifferentFromOld = computed(
  () =>
    formState.newPassword.length > 0 &&
    formState.newPassword !== formState.oldPassword,
);
const whitespaceStatusClass = computed(() => {
  if (policy.value.hasWhitespace) {
    return 'font-medium text-destructive';
  }
  if (policy.value.noWhitespace) {
    return 'font-medium text-emerald-600 dark:text-emerald-400';
  }
  return 'text-muted-foreground';
});

const categoryChips = computed(() => [
  { hit: policy.value.hasUpper, key: 'upper', label: '大写 A-Z' },
  { hit: policy.value.hasLower, key: 'lower', label: '小写 a-z' },
  { hit: policy.value.hasDigit, key: 'digit', label: '数字 0-9' },
  { hit: policy.value.hasSpecial, key: 'special', label: '符号 !@#' },
]);

const formRules: Record<string, Rule[]> = {
  confirmPassword: [
    {
      required: true,
      trigger: ['blur', 'change'],
      validator: async (_rule, value: string) => {
        if (!value) {
          throw new Error('请再次确认新密码');
        }
        if (value !== formState.newPassword) {
          throw new Error('两次输入的新密码不一致');
        }
      },
    },
  ],
  newPassword: [
    {
      required: true,
      trigger: ['blur', 'change'],
      validator: async (_rule, value: string) => {
        if (!value) {
          throw new Error('请输入新密码');
        }
        if (!evaluatePasswordPolicy(value).valid) {
          throw new Error(PASSWORD_POLICY_SHORT_MESSAGE);
        }
        if (value === formState.oldPassword) {
          throw new Error('新密码不能与当前密码完全一致');
        }
      },
    },
  ],
  oldPassword: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        if (!value) {
          throw new Error('请输入当前密码');
        }
      },
    },
  ],
};

watch(
  () => formState.oldPassword,
  () => {
    if (activeSubmitValidationCount > 0 || submitting.value) {
      return;
    }
    if (formState.newPassword) {
      void formRef.value
        ?.validateFields(['newPassword'])
        .catch(() => undefined);
    }
  },
);

watch(
  () => formState.newPassword,
  () => {
    if (activeSubmitValidationCount > 0 || submitting.value) {
      return;
    }
    if (formState.confirmPassword) {
      void formRef.value
        ?.validateFields(['confirmPassword'])
        .catch(() => undefined);
    }
  },
);

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  activeSubmitValidationCount += 1;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  } finally {
    activeSubmitValidationCount = Math.max(0, activeSubmitValidationCount - 1);
  }

  submitting.value = true;
  submitError.value = '';
  try {
    await updatePasswordApi({
      newPassword: formState.newPassword,
      oldPassword: formState.oldPassword,
    });
    message.success('密码已修改，请使用新密码重新登录');
    // 服务端已全端注销会话，仅本地清空凭据并重定向至登录页（不回带 /profile?tab=password）
    await authStore.logout({
      redirect: preferences.app.defaultHomePath,
      remote: false,
      router,
    });
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '修改密码失败，请核对当前密码后重试',
    );
  } finally {
    submitting.value = false;
  }
}

function handleFormKeydownEnter(event: KeyboardEvent): void {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.tagName === 'BUTTON' || target.tagName === 'TEXTAREA')
  ) {
    return;
  }
  event.preventDefault();
  void handleSubmit();
}

/**
 * 仅清理改密提交失败错误横幅，保留当前草稿输入。
 */
function clearError(): void {
  submitError.value = '';
}

defineExpose({
  clearError,
});
</script>

<template>
  <div
    class="flex max-w-xl flex-col gap-4"
    @keydown.enter="handleFormKeydownEnter"
  >
    <Alert
      v-if="submitError"
      data-testid="profile-password-error"
      show-icon
      :title="submitError"
      type="error"
      variant="outlined"
    />

    <Form
      ref="formRef"
      :label-col="{ style: { width: '104px' } }"
      :model="formState"
      :rules="formRules"
      layout="horizontal"
    >
      <FormItem label="当前密码" name="oldPassword" required>
        <InputPassword
          v-model:value="formState.oldPassword"
          autocomplete="current-password"
          data-testid="profile-old-password-input"
          :maxlength="64"
          placeholder="请输入当前密码"
        />
      </FormItem>

      <FormItem label="新密码" name="newPassword" required>
        <InputPassword
          v-model:value="formState.newPassword"
          autocomplete="new-password"
          data-testid="profile-new-password-input"
          :maxlength="PASSWORD_MAX_LENGTH"
          placeholder="请输入 8~20 位强口令"
        />

        <template #extra>
          <div
            class="mt-2 flex flex-col gap-1.5 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
            data-testid="profile-password-policy"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                :class="
                  policy.lengthOk
                    ? 'font-medium text-emerald-600 dark:text-emerald-400'
                    : 'text-muted-foreground'
                "
                class="inline-flex items-center gap-1.5"
              >
                <CircleCheckBig v-if="policy.lengthOk" class="size-3.5" />
                <CircleAlert v-else class="size-3.5 opacity-60" />
                <span>8~20 位</span>
                <span class="font-mono tabular-nums opacity-85">
                  ({{ policy.length }}/{{ PASSWORD_MAX_LENGTH }})
                </span>
              </span>

              <span
                :class="whitespaceStatusClass"
                class="inline-flex items-center gap-1.5"
              >
                <CircleAlert v-if="policy.hasWhitespace" class="size-3.5" />
                <CircleCheckBig
                  v-else-if="policy.noWhitespace"
                  class="size-3.5"
                />
                <CircleAlert v-else class="size-3.5 opacity-60" />
                <span>
                  {{
                    policy.hasWhitespace
                      ? '检测到空白字符，请删除'
                      : '不含空白字符'
                  }}
                </span>
              </span>
            </div>

            <div
              class="flex items-center justify-between text-muted-foreground"
            >
              <span>字符组合至少 3 类</span>
              <span
                :class="
                  policy.categoriesOk
                    ? 'font-medium text-emerald-600 dark:text-emerald-400'
                    : ''
                "
                class="tabular-nums"
              >
                {{ policy.categoryCount }} / 3 类
              </span>
            </div>

            <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <span
                v-for="chip in categoryChips"
                :key="chip.key"
                :class="
                  chip.hit
                    ? 'border-emerald-500/40 bg-emerald-500/12 font-medium text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-background text-muted-foreground'
                "
                :data-testid="`profile-password-policy-${chip.key}`"
                class="inline-flex h-6 items-center justify-center gap-1 rounded border px-1.5 text-xs"
              >
                <CircleCheckBig v-if="chip.hit" class="size-3" />
                <span>{{ chip.label }}</span>
              </span>
            </div>

            <div
              :class="
                isDifferentFromOld
                  ? 'font-medium text-emerald-600 dark:text-emerald-400'
                  : 'text-muted-foreground'
              "
              class="flex items-center gap-1.5 pt-0.5"
            >
              <CircleCheckBig v-if="isDifferentFromOld" class="size-3.5" />
              <CircleAlert v-else class="size-3.5 opacity-60" />
              <span>不能与当前密码完全一致</span>
            </div>
          </div>
        </template>
      </FormItem>

      <FormItem label="确认新密码" name="confirmPassword" required>
        <InputPassword
          v-model:value="formState.confirmPassword"
          autocomplete="new-password"
          data-testid="profile-confirm-password-input"
          :maxlength="PASSWORD_MAX_LENGTH"
          placeholder="请再次输入新密码"
        />
      </FormItem>

      <FormItem>
        <div class="sm:pl-[104px]">
          <Button
            :loading="submitting"
            data-testid="profile-password-submit-btn"
            type="primary"
            @click="handleSubmit"
          >
            修改密码
          </Button>
        </div>
      </FormItem>
    </Form>
  </div>
</template>
