<script lang="ts" setup>
import type { FormInstance, InputRef } from 'antdv-next';

import { computed, nextTick, ref } from 'vue';

import {
  Alert,
  Button,
  Checkbox,
  Form,
  FormItem,
  Input,
  InputPassword,
} from 'antdv-next';

import { SolidSlotOutlet } from '#/extensions';

import { useLoginAuth } from './use-login-auth';

/**
 * 管理端登录表单视图：
 * 对接 `/admin/auth/login-config`、条件 `/admin/auth/captcha` 多租户开关、图形验证码、记住账号、登录扩展插槽与 `101004` 防爆破锁定倒计时。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'Login' });

const formRef = ref<FormInstance>();
const tenantInputRef = ref<InputRef>();

const {
  activeErrorText,
  captcha,
  captchaConfigError,
  captchaLoading,
  form,
  formRules,
  handleSubmit,
  isLocked,
  loadCaptcha,
  rememberAccount,
  submitButtonText,
  submitDisabled,
  submitting,
  tenantCodeTouched,
  tenantModeResolved,
} = useLoginAuth({
  onTenantUnavailable: () => {
    void nextTick(() => {
      tenantInputRef.value?.focus();
    });
  },
  validateForm: async () => {
    if (!formRef.value) {
      return true;
    }
    await formRef.value.validate();
    return true;
  },
});

const isMultiTenantMode = computed<boolean>(
  () => tenantModeResolved.value && captcha.tenantEnabled,
);

function handleTenantInput(): void {
  tenantCodeTouched.value = true;
}
</script>

<template>
  <div data-testid="login-form-card" class="w-full">
    <div class="mb-6">
      <h2 class="m-0 text-2xl font-semibold tracking-tight text-foreground">
        欢迎登录管理后台
      </h2>
      <p class="mt-1.5 text-sm text-muted-foreground">
        请使用管理员分配的账号与密码登录系统
      </p>
    </div>

    <Alert
      v-if="captchaConfigError"
      data-testid="login-captcha-error-alert"
      type="error"
      variant="outlined"
      show-icon
      :title="captchaConfigError"
      class="mb-4"
    >
      <template #action>
        <Button size="small" type="link" @click="loadCaptcha">重试</Button>
      </template>
    </Alert>

    <Alert
      v-if="activeErrorText"
      data-testid="login-error-alert"
      :type="isLocked ? 'warning' : 'error'"
      variant="outlined"
      show-icon
      :title="activeErrorText"
      class="mb-4"
    />

    <Form
      ref="formRef"
      :model="form"
      :rules="formRules"
      layout="vertical"
      @finish="handleSubmit"
    >
      <FormItem v-if="isMultiTenantMode" name="tenantCode" label="租户编码">
        <Input
          ref="tenantInputRef"
          v-model:value="form.tenantCode"
          data-testid="login-tenant-input"
          placeholder="请输入租户编码（默认 000000）"
          size="large"
          allow-clear
          @input="handleTenantInput"
        />
      </FormItem>

      <FormItem name="username" label="登录账号">
        <Input
          v-model:value="form.username"
          data-testid="login-username-input"
          placeholder="请输入登录账号"
          size="large"
          autocomplete="username"
          allow-clear
        />
      </FormItem>

      <FormItem name="password" label="登录密码">
        <InputPassword
          v-model:value="form.password"
          data-testid="login-password-input"
          placeholder="请输入登录密码"
          size="large"
          autocomplete="current-password"
        />
      </FormItem>

      <FormItem v-if="captcha.enabled" name="captchaCode" label="图形验证码">
        <div class="flex items-stretch gap-2.5">
          <Input
            v-model:value="form.captchaCode"
            data-testid="login-captcha-input"
            placeholder="请输入验证码"
            size="large"
            autocomplete="off"
            allow-clear
            class="min-w-0 flex-1"
          />
          <button
            type="button"
            data-testid="login-captcha-refresh-btn"
            class="flex h-10 w-30 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40 transition hover:border-primary"
            title="点击刷新验证码"
            @click="loadCaptcha"
          >
            <img
              v-if="captcha.imageBase64"
              :src="captcha.imageBase64"
              alt="图形验证码"
              class="h-full w-full object-contain"
            />
            <span v-else class="text-xs text-muted-foreground">
              {{ captchaLoading ? '加载中...' : '点击刷新' }}
            </span>
          </button>
        </div>
      </FormItem>

      <div class="mb-5 flex items-center justify-between">
        <Checkbox
          v-model:checked="rememberAccount"
          data-testid="login-remember-checkbox"
        >
          {{ isMultiTenantMode ? '记住账号与租户' : '记住账号' }}
        </Checkbox>
        <span class="text-xs text-muted-foreground">
          {{ isMultiTenantMode ? 'SaaS 多租户模式' : '平台单租户模式' }}
        </span>
      </div>

      <Button
        data-testid="login-submit-btn"
        type="primary"
        html-type="submit"
        size="large"
        block
        :loading="submitting"
        :disabled="submitDisabled"
      >
        {{ submitButtonText }}
      </Button>
    </Form>

    <SolidSlotOutlet
      target="login-extra"
      :slot-props="{ tenantCode: form.tenantCode }"
    />
  </div>
</template>
