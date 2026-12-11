<script lang="ts" setup>
import type { FormInstance, InputRef } from 'antdv-next';

import type { ResolvedExtensionSlot } from '#/extensions';

import { computed, nextTick, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Checkbox,
  Form,
  FormItem,
  Input,
  InputPassword,
} from 'antdv-next';

import { SolidSlotOutlet, useResolvedExtensionSlots } from '#/extensions';

import { useLoginAuth } from './use-login-auth';

/**
 * 管理端登录表单视图：
 * 对接 `/admin/auth/login-config`、条件 `/admin/auth/captcha` 多租户开关、图形验证码、
 * 记住账号、`login-tab` 平级页签扩展宿主、`login-extra` 插槽与 `101004` 防爆破锁定倒计时。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'Login' });

const MAX_EXTENSION_LOGIN_TABS = 2;

const formRef = ref<FormInstance>();
const tenantFormRef = ref<FormInstance>();
const tenantInputRef = ref<InputRef>();

function onTenantUnavailable(): void {
  void nextTick(() => {
    tenantInputRef.value?.focus();
  });
}

const {
  activeChallenge,
  activeErrorText,
  activeNotice,
  cancelChallenge,
  cancelLoginOverlay,
  captcha,
  captchaConfigError,
  captchaLoading,
  captchaReady,
  clearError,
  clearLoginOverlay,
  clearNotice,
  completeAuthenticatedLogin,
  form,
  formRules,
  handleSubmit,
  isIpLocked,
  isLocked,
  isTenantCodeLocked,
  loadCaptcha,
  loginOverlay,
  rememberAccount,
  reportError,
  reportNotice,
  setLoginOverlay,
  submitButtonText,
  submitChallengeGrant,
  submitDisabled,
  submitGrantLogin,
  submitting,
  tenantCodeTouched,
  tenantFormRules,
  tenantModeResolved,
  validateTenantCode,
} = useLoginAuth({
  onTenantUnavailable,
  validateForm: async () => {
    if (!formRef.value) {
      return true;
    }
    await formRef.value.validate();
    return true;
  },
  validateTenantForm: async () => {
    if (!tenantFormRef.value) {
      return true;
    }
    await tenantFormRef.value.validate();
    return true;
  },
});

const {
  getSlotComponent: getLoginTabSlotComponent,
  resolvedSlots: rawLoginTabSlots,
  slotContext: loginTabContext,
} = useResolvedExtensionSlots('login-tab');

const {
  getSlotComponent: getLoginChallengeSlotComponent,
  resolvedSlots: loginChallengeSlots,
  slotContext: loginChallengeContext,
} = useResolvedExtensionSlots('login-challenge');

const activeChallengeSlot = computed<ResolvedExtensionSlot | undefined>(() => {
  const current = activeChallenge.value;
  if (!current) {
    return undefined;
  }
  return (
    loginChallengeSlots.value.find(
      (slot) => slot.key === current.challengeType,
    ) ?? loginChallengeSlots.value[0]
  );
});

const loginTabSlots = computed<ResolvedExtensionSlot[]>(() =>
  rawLoginTabSlots.value
    .filter((slot) => slot.key !== 'password')
    .slice(0, MAX_EXTENSION_LOGIN_TABS),
);

const activeTabKey = ref<string>('password');
const captchaConsumed = ref<boolean>(false);

const activeExtensionTab = computed<ResolvedExtensionSlot | undefined>(() =>
  loginTabSlots.value.find((slot) => slot.key === activeTabKey.value),
);

function markCaptchaConsumed(): void {
  if (captcha.enabled && captcha.captchaKey) {
    captchaConsumed.value = true;
  }
}

function refreshConsumedCaptchaIfNeeded(): void {
  if (!captcha.enabled || !captchaConsumed.value) {
    return;
  }
  captchaConsumed.value = false;
  void loadCaptcha();
}

watch(
  () => captcha.captchaKey,
  () => {
    captchaConsumed.value = false;
  },
);

watch(
  () => captcha.enabled,
  (enabled) => {
    if (!enabled) {
      captchaConsumed.value = false;
    }
  },
);

watch(
  () => loginTabSlots.value.map((slot) => slot.key).join('|'),
  () => {
    if (activeTabKey.value !== 'password' && !activeExtensionTab.value) {
      activeTabKey.value = 'password';
      clearError();
      clearNotice();
      refreshConsumedCaptchaIfNeeded();
    }
  },
);

const isMultiTenantMode = computed<boolean>(
  () => tenantModeResolved.value && captcha.tenantEnabled,
);

function selectLoginTab(nextKey: string): void {
  if (activeTabKey.value === nextKey) {
    return;
  }
  activeTabKey.value = nextKey;
  clearError();
  clearNotice();
  refreshConsumedCaptchaIfNeeded();
}

function handleTenantInput(): void {
  tenantCodeTouched.value = true;
}
</script>

<template>
  <div data-testid="login-form-card" class="w-full">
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
      v-else-if="activeErrorText"
      data-testid="login-error-alert"
      :type="isLocked ? 'warning' : 'error'"
      variant="outlined"
      show-icon
      :title="activeErrorText"
      class="mb-4"
    />

    <Alert
      v-else-if="activeNotice"
      :data-testid="activeNotice.testId"
      closable
      type="success"
      variant="outlined"
      show-icon
      :title="activeNotice.message"
      class="mb-4"
      @close="clearNotice"
    />

    <!-- 二阶段挑战独占工作区：命中扩展挑战时原地切换，保留顶部统一错误、通知与锁定反馈层 -->
    <div v-if="activeChallenge" data-testid="login-challenge-panel">
      <component
        :is="getLoginChallengeSlotComponent(activeChallengeSlot)"
        v-if="activeChallengeSlot"
        :key="`${activeChallengeSlot.moduleId}:${activeChallengeSlot.key}:${activeChallenge.challengeToken}`"
        :cancel-challenge="cancelChallenge"
        :challenge="activeChallenge"
        :clear-error="clearError"
        :clear-notice="clearNotice"
        :complete-authenticated-login="completeAuthenticatedLogin"
        :context="loginChallengeContext"
        :is-ip-locked="isIpLocked"
        :is-locked="isLocked"
        :report-error="reportError"
        :report-notice="reportNotice"
        :submit-challenge-grant="submitChallengeGrant"
        :submitting="submitting"
      />
      <div
        v-else
        class="rounded-lg border border-border bg-card p-5 text-center"
      >
        <p class="m-0 text-sm font-medium text-foreground">
          当前环境未加载二阶段认证组件
        </p>
        <p class="mt-1.5 mb-4 text-xs text-muted-foreground">
          请刷新页面重试，或返回一阶段重新发起登录。
        </p>
        <Button
          data-testid="login-challenge-fallback-cancel-btn"
          type="primary"
          variant="outlined"
          @click="cancelChallenge"
        >
          返回重新登录
        </Button>
      </div>
    </div>

    <template v-else>
      <div class="mb-6">
        <h2 class="m-0 text-2xl font-semibold tracking-tight text-foreground">
          欢迎登录管理后台
        </h2>
        <p class="mt-1.5 text-sm text-muted-foreground">
          请使用管理员分配的账号与密码登录系统
        </p>
      </div>

      <Alert
        v-if="loginOverlay"
        class="mb-4"
        data-testid="login-overlay-banner"
        :description="loginOverlay.description"
        show-icon
        :title="loginOverlay.title"
        type="info"
        variant="outlined"
      >
        <template #action>
          <Button
            data-testid="login-overlay-cancel-btn"
            size="small"
            type="link"
            @click="cancelLoginOverlay"
          >
            取消绑定
          </Button>
        </template>
      </Alert>

      <div
        v-if="loginTabSlots.length > 0"
        aria-label="登录方式"
        class="mb-5 flex items-center gap-1 rounded-md border border-border bg-muted p-1"
        data-testid="login-tabs"
        role="tablist"
      >
        <button
          :aria-selected="activeTabKey === 'password'"
          class="min-w-0 flex-1 cursor-pointer truncate rounded-sm border-none px-3 py-1.5 text-sm font-medium transition-colors"
          :class="
            activeTabKey === 'password'
              ? 'bg-background text-foreground shadow-xs'
              : 'bg-transparent text-muted-foreground hover:text-foreground'
          "
          data-testid="login-tab-password"
          role="tab"
          type="button"
          @click="selectLoginTab('password')"
        >
          密码登录
        </button>
        <button
          v-for="tab in loginTabSlots"
          :key="`${tab.moduleId}:${tab.key}`"
          :aria-selected="activeTabKey === tab.key"
          class="min-w-0 flex-1 cursor-pointer truncate rounded-sm border-none px-3 py-1.5 text-sm font-medium transition-colors"
          :class="
            activeTabKey === tab.key
              ? 'bg-background text-foreground shadow-xs'
              : 'bg-transparent text-muted-foreground hover:text-foreground'
          "
          :data-testid="`login-tab-${tab.key}`"
          role="tab"
          type="button"
          @click="selectLoginTab(tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>

      <Form
        v-if="isMultiTenantMode"
        ref="tenantFormRef"
        :model="form"
        :rules="tenantFormRules"
        layout="vertical"
      >
        <FormItem label="租户编码" name="tenantCode">
          <Input
            ref="tenantInputRef"
            v-model:value="form.tenantCode"
            :allow-clear="!isTenantCodeLocked"
            data-testid="login-tenant-input"
            :disabled="isTenantCodeLocked"
            placeholder="请输入租户编码（默认 000000）"
            :readonly="isTenantCodeLocked"
            size="large"
            @input="handleTenantInput"
          />
        </FormItem>
      </Form>

      <Form
        v-if="activeTabKey === 'password'"
        ref="formRef"
        :model="form"
        :rules="formRules"
        layout="vertical"
        @finish="handleSubmit"
      >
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

      <component
        :is="getLoginTabSlotComponent(activeExtensionTab)"
        v-else-if="activeExtensionTab"
        :key="`${activeExtensionTab.moduleId}:${activeExtensionTab.key}`"
        :captcha-enabled="captcha.enabled"
        :captcha-image-base64="captcha.imageBase64"
        :captcha-key="captcha.captchaKey"
        :clear-error="clearError"
        :clear-notice="clearNotice"
        :config-ready="captchaReady"
        :context="loginTabContext"
        :is-ip-locked="isIpLocked"
        :is-locked="isLocked"
        :mark-captcha-consumed="markCaptchaConsumed"
        :on-tenant-unavailable="onTenantUnavailable"
        :refresh-captcha="loadCaptcha"
        :report-error="reportError"
        :report-notice="reportNotice"
        :slot-key="activeExtensionTab.key"
        :submit-grant-login="submitGrantLogin"
        :submitting="submitting"
        :tenant-code="form.tenantCode"
        :tenant-enabled="isMultiTenantMode"
        :validate-tenant-code="validateTenantCode"
      />

      <SolidSlotOutlet
        :slot-props="{
          clearError,
          clearLoginOverlay,
          clearNotice,
          configReady: captchaReady,
          isIpLocked,
          isLocked,
          onTenantUnavailable,
          reportError,
          reportNotice,
          setLoginOverlay,
          submitting,
          tenantCode: form.tenantCode,
          tenantEnabled: isMultiTenantMode,
          validateTenantCode,
        }"
        target="login-extra"
      />
    </template>
  </div>
</template>
