<script lang="ts" setup>
import type { FormInstance, Rule } from 'antdv-next';

import type { OtpChannel } from '../api';

import type { SolidGrantLoginPayload, SolidSlotContext } from '#/extensions';

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

import { Alert, Button, Form, FormItem, Input } from 'antdv-next';

import { extractRetryAfterSeconds, sendOtpCodeApi } from '../api';

/**
 * VBen 短信/邮箱验证码登录平级页签组件：
 * 基于纯 antdv-next 消费登录页宿主只读租户与图形码上下文，
 * 实现发码 60s 冷却、112005 同步续接、内联图形验证码流与无账密授权提交。
 *
 * @author Ateng
 * @since 2026-12-07
 */
defineOptions({ name: 'OtpLoginTab' });

const props = defineProps<{
  /** 是否开启登录图形验证码 */
  captchaEnabled?: boolean;
  /** 当前图形验证码 Base64 DataURI */
  captchaImageBase64?: string;
  /** 当前图形验证码流水键 */
  captchaKey?: string;
  /** 显式指定验证码通道（缺省回退读取 slotKey） */
  channel?: OtpChannel;
  /** 清理宿主错误横幅及账号维度锁定态 */
  clearError?: () => void;
  /** 登录前置能力配置是否已就绪 */
  configReady?: boolean;
  /** 登录前扩展只读上下文（含 loginExtensionMetadata.auth-otp） */
  context?: SolidSlotContext;
  /** 宿主是否处于 IP 维度防爆破锁定态 */
  isIpLocked?: boolean;
  /** 宿主是否处于锁定倒计时状态 */
  isLocked?: boolean;
  /** 标记当前共享图形验证码已被消费，切换页签时由宿主补刷新 */
  markCaptchaConsumed?: () => void;
  /** 租户不可用或未就绪时触发宿主聚焦租户框 */
  onTenantUnavailable?: () => void;
  /** 刷新宿主图形验证码 */
  refreshCaptcha?: () => Promise<void>;
  /** 上报前置异常至宿主统一错误/倒计时横幅 */
  reportError?: (error: unknown, fallbackMessage?: string) => void;
  /** 由 `login-tab` 插槽透传的当前页签键（sms 或 email） */
  slotKey?: string;
  /** 提交扩展授权登录至宿主统一处理认证、锁定与路由加载 */
  submitGrantLogin: (payload: SolidGrantLoginPayload) => Promise<void>;
  /** 宿主是否正在提交认证请求 */
  submitting?: boolean;
  /** 宿主公共租户编码输入当前值 */
  tenantCode?: string;
  /** 是否开启 SaaS 多租户模式 */
  tenantEnabled?: boolean;
  /** 触发宿主公共租户表单校验 */
  validateTenantCode?: () => Promise<boolean>;
}>();

const DEFAULT_COOLDOWN_SECONDS = 60;
const DEFAULT_CODE_LENGTH = 6;
const TENANT_CODE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const CHINA_MOBILE_PATTERN = /^1[3-9]\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_CODE_PATTERN = /^\d{4,8}$/;

const formRef = ref<FormInstance>();
const sending = ref<boolean>(false);
const cooldownSeconds = ref<number>(0);
const sentNotice = ref<string>('');
const captchaVerified = ref<boolean>(false);
let cooldownTimer: ReturnType<typeof setInterval> | undefined;

const form = reactive({
  captchaCode: '',
  code: '',
  target: '',
});

const effectiveChannel = computed<OtpChannel>(() => {
  const candidate = props.channel ?? props.slotKey;
  return candidate === 'email' ? 'email' : 'sms';
});

const isSmsChannel = computed<boolean>(() => effectiveChannel.value === 'sms');

const otpMetadata = computed<Readonly<Record<string, unknown>>>(
  () => props.context?.loginExtensionMetadata['auth-otp'] ?? {},
);

const defaultCooldownSeconds = computed<number>(() => {
  const raw = otpMetadata.value.resendCooldownSeconds;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? Math.trunc(raw)
    : DEFAULT_COOLDOWN_SECONDS;
});

const codeMaxLength = computed<number>(() => {
  const raw = otpMetadata.value.codeLength;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 4 && raw <= 8) {
    return Math.trunc(raw);
  }
  return DEFAULT_CODE_LENGTH;
});

const targetLabel = computed<string>(() =>
  isSmsChannel.value ? '手机号码' : '邮箱地址',
);
const targetPlaceholder = computed<string>(() =>
  isSmsChannel.value ? '请输入 11 位手机号' : '请输入邮箱地址',
);
const targetAutocomplete = computed<string>(() =>
  isSmsChannel.value ? 'tel' : 'email',
);

const isConfigReady = computed<boolean>(() => props.configReady ?? true);
const isActionLocked = computed<boolean>(() =>
  Boolean(props.isLocked || props.isIpLocked),
);
const sendDisabled = computed<boolean>(
  () =>
    !isConfigReady.value ||
    sending.value ||
    cooldownSeconds.value > 0 ||
    isActionLocked.value,
);
const submitDisabled = computed<boolean>(
  () =>
    !isConfigReady.value || Boolean(props.submitting) || isActionLocked.value,
);

const sendButtonText = computed<string>(() => {
  if (sending.value) {
    return '发送中...';
  }
  if (cooldownSeconds.value > 0) {
    return `${cooldownSeconds.value}s 后重发`;
  }
  return '获取验证码';
});

const submitButtonText = computed<string>(() =>
  props.submitting ? '登录中...' : '登录',
);

const formRules = computed<Record<string, Rule[]>>(() => ({
  captchaCode: props.captchaEnabled
    ? [
        {
          trigger: 'blur',
          validator: async (_rule, value: string) => {
            if (captchaVerified.value) {
              return;
            }
            if (!(value ?? '').trim()) {
              throw new Error('请输入图形验证码');
            }
          },
        },
      ]
    : [],
  code: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          throw new Error('请输入验证码');
        }
        if (!OTP_CODE_PATTERN.test(trimmed)) {
          throw new Error('请输入 4~8 位数字验证码');
        }
      },
    },
  ],
  target: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          throw new Error(
            isSmsChannel.value ? '请输入手机号码' : '请输入邮箱地址',
          );
        }
        const pattern = isSmsChannel.value
          ? CHINA_MOBILE_PATTERN
          : EMAIL_PATTERN;
        if (!pattern.test(trimmed)) {
          throw new Error(
            isSmsChannel.value
              ? '请输入正确的 11 位手机号码'
              : '请输入正确的邮箱地址',
          );
        }
      },
    },
  ],
}));

function clearCooldownTimer(): void {
  if (cooldownTimer !== undefined) {
    clearInterval(cooldownTimer);
    cooldownTimer = undefined;
  }
}

function startCooldown(seconds: number): void {
  clearCooldownTimer();
  const normalized = Math.max(1, Math.ceil(seconds));
  cooldownSeconds.value = normalized;
  cooldownTimer = setInterval(() => {
    if (cooldownSeconds.value <= 1) {
      clearCooldownTimer();
      cooldownSeconds.value = 0;
      if (captchaVerified.value) {
        void refreshCaptchaAfterSendAttempt().catch(() => {});
      }
      return;
    }
    cooldownSeconds.value -= 1;
  }, 1000);
}

watch(
  () => props.captchaKey,
  () => {
    captchaVerified.value = false;
    form.captchaCode = '';
  },
);

watch(
  () => form.target,
  () => {
    sentNotice.value = '';
    props.clearError?.();
  },
);

async function ensureTenantReadyForSend(): Promise<boolean> {
  if (!props.tenantEnabled) {
    return true;
  }
  if (props.validateTenantCode) {
    const valid = await props.validateTenantCode();
    if (!valid) {
      props.onTenantUnavailable?.();
    }
    return valid;
  }
  const trimmedTenant = (props.tenantCode ?? '').trim();
  if (!trimmedTenant || !TENANT_CODE_PATTERN.test(trimmedTenant)) {
    props.onTenantUnavailable?.();
    return false;
  }
  return true;
}

async function refreshCaptchaAfterSendAttempt(): Promise<void> {
  if (!props.captchaEnabled) {
    return;
  }
  captchaVerified.value = false;
  form.captchaCode = '';
  await props.refreshCaptcha?.();
}

async function validateFormFields(fieldNames: string[]): Promise<boolean> {
  if (!formRef.value) {
    return true;
  }
  try {
    await formRef.value.validateFields(fieldNames);
    return true;
  } catch {
    return false;
  }
}

async function handleSendCode(): Promise<void> {
  if (sendDisabled.value) {
    return;
  }

  const tenantValid = await ensureTenantReadyForSend();
  if (!tenantValid) {
    return;
  }

  const fieldsToValidate = props.captchaEnabled
    ? ['target', 'captchaCode']
    : ['target'];
  const fieldsValid = await validateFormFields(fieldsToValidate);
  if (!fieldsValid) {
    return;
  }

  sending.value = true;
  sentNotice.value = '';
  props.clearError?.();

  try {
    const res = await sendOtpCodeApi({
      captchaCode: props.captchaEnabled ? form.captchaCode.trim() : undefined,
      captchaKey: props.captchaEnabled ? props.captchaKey : undefined,
      channel: effectiveChannel.value,
      target: form.target.trim(),
      tenantCode: props.tenantEnabled
        ? (props.tenantCode ?? '').trim()
        : undefined,
    });
    if (props.captchaEnabled) {
      captchaVerified.value = true;
      props.markCaptchaConsumed?.();
      formRef.value?.clearValidate(['captchaCode']);
    }
    startCooldown(res.resendCooldownSeconds ?? defaultCooldownSeconds.value);
    const masked = res.maskedTarget?.trim();
    const channelLabel = isSmsChannel.value ? '手机号' : '邮箱';
    sentNotice.value = masked
      ? `若该${channelLabel}已绑定可用账号，验证码已发送至 ${masked}，请注意查收`
      : `若该${channelLabel}已绑定可用账号，验证码已发送，请注意查收`;
  } catch (error) {
    const retryAfter = extractRetryAfterSeconds(error);
    if (retryAfter === undefined) {
      props.reportError?.(error, '获取验证码失败，请稍后重试');
    } else {
      startCooldown(retryAfter);
      props.reportError?.(error, `发送过于频繁，请在 ${retryAfter} 秒后重试`);
    }
    await refreshCaptchaAfterSendAttempt();
  } finally {
    sending.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (submitDisabled.value) {
    return;
  }

  const fieldsValid = await validateFormFields(['target', 'code']);
  if (!fieldsValid) {
    return;
  }

  await props.submitGrantLogin({
    extras: {
      code: form.code.trim(),
      target: form.target.trim(),
    },
    grantType: effectiveChannel.value,
  });
}

function handleManualCaptchaRefresh(): void {
  if (captchaVerified.value) {
    return;
  }
  void props.refreshCaptcha?.();
}

function handleEnterSubmit(event: KeyboardEvent): void {
  if (event.isComposing) {
    return;
  }
  void handleSubmit();
}

function handleCaptchaEnter(event: KeyboardEvent): void {
  if (event.isComposing) {
    return;
  }
  void handleSendCode();
}

onBeforeUnmount(() => {
  clearCooldownTimer();
});
</script>

<template>
  <Form
    ref="formRef"
    :model="form"
    :rules="formRules"
    layout="vertical"
    @submit.prevent="handleSubmit"
  >
    <FormItem :label="targetLabel" name="target">
      <Input
        v-model:value="form.target"
        :autocomplete="targetAutocomplete"
        :maxlength="isSmsChannel ? 11 : 128"
        :placeholder="targetPlaceholder"
        allow-clear
        data-testid="login-otp-target-input"
        size="large"
        @keydown.enter="handleEnterSubmit"
      />
    </FormItem>

    <FormItem
      v-if="captchaEnabled"
      :required="false"
      label="图形验证码"
      name="captchaCode"
    >
      <div class="flex items-stretch gap-2.5">
        <Input
          v-model:value="form.captchaCode"
          allow-clear
          autocomplete="off"
          class="min-w-0 flex-1"
          data-testid="login-otp-captcha-input"
          :disabled="captchaVerified"
          :maxlength="8"
          placeholder="请输入图形验证码"
          size="large"
          @keydown.enter="handleCaptchaEnter"
        />
        <button
          :disabled="captchaVerified"
          :title="
            captchaVerified
              ? '图形验证码已验证，倒计时结束后自动刷新'
              : '点击刷新验证码'
          "
          class="flex h-10 w-30 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40 transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-65"
          data-testid="login-otp-captcha-refresh-btn"
          type="button"
          @click="handleManualCaptchaRefresh"
        >
          <img
            v-if="captchaImageBase64"
            alt="图形验证码"
            class="h-full w-full object-contain"
            :src="captchaImageBase64"
          />
          <span v-else class="text-xs text-muted-foreground">点击刷新</span>
        </button>
      </div>
      <p
        v-if="captchaVerified"
        class="mb-0 mt-1 text-xs leading-snug text-green-600 dark:text-green-400"
        data-testid="login-otp-captcha-verified-hint"
      >
        已验证，登录无需重填；倒计时结束后自动刷新
      </p>
    </FormItem>

    <FormItem label="动态验证码" name="code">
      <div class="flex items-stretch gap-2.5">
        <Input
          v-model:value="form.code"
          allow-clear
          autocomplete="one-time-code"
          class="min-w-0 flex-1"
          data-testid="login-otp-code-input"
          inputmode="numeric"
          :maxlength="codeMaxLength"
          placeholder="请输入动态验证码"
          size="large"
          @keydown.enter="handleEnterSubmit"
        />
        <Button
          class="h-10 w-30 shrink-0 tabular-nums"
          data-testid="login-otp-send-btn"
          :disabled="sendDisabled"
          :loading="sending"
          size="large"
          @click="handleSendCode"
        >
          {{ sendButtonText }}
        </Button>
      </div>
    </FormItem>

    <Alert
      v-if="sentNotice"
      class="mb-4"
      data-testid="login-otp-sent-notice"
      show-icon
      :title="sentNotice"
      type="success"
      variant="outlined"
    />

    <Button
      block
      data-testid="login-otp-submit-btn"
      :disabled="submitDisabled"
      html-type="button"
      :loading="Boolean(submitting)"
      size="large"
      type="primary"
      @click="handleSubmit"
    >
      {{ submitButtonText }}
    </Button>
  </Form>
</template>
