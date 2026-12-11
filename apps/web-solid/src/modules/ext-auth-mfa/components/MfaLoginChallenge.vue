<script lang="ts" setup>
import type { MfaSetupInitVO, MfaVerifyMethod } from '../api';

import type { SolidLoginChallengeSlotProps } from '#/extensions';

import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

import { Check, Copy, LockKeyhole, RotateCw } from '@vben/icons';

import { Alert, Button, Input, InputOTP, QRCode, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  copyTextToClipboard,
  initForcedMfaSetupApi,
  parseMfaLoginMetadata,
} from '../api';
import MfaRecoveryCodesPanel from './MfaRecoveryCodesPanel.vue';

/**
 * VBen 登录页 `login-challenge` 壳位多因素认证组件：
 * 基于纯 antdv-next 承载常规 TOTP / 一次性恢复码切换核验、
 * 强制首绑态幂等二维码激活与 8 组恢复码原地确认闭环。
 *
 * @author Ateng
 * @since 2026-12-11
 */
defineOptions({ name: 'MfaLoginChallenge' });

const props = defineProps<SolidLoginChallengeSlotProps>();

const SECRET_COPY_FEEDBACK_MS = 2000;

const otpContainerRef = ref<HTMLElement>();
const activeMethod = ref<MfaVerifyMethod>('totp');
const totpCode = ref<string>('');
const recoveryCode = ref<string>('');
const localSubmitting = ref<boolean>(false);

const setupLoading = ref<boolean>(false);
const setupError = ref<string>('');
const setupData = ref<MfaSetupInitVO | null>(null);
const secretCopyStatus = ref<string>('');

let setupInitRequestSeq = 0;
let secretCopyTimer: ReturnType<typeof setTimeout> | undefined;

const metadataInfo = computed(() =>
  parseMfaLoginMetadata(props.context.loginExtensionMetadata['auth-mfa']),
);

const otpLength = computed<number>(() => {
  const digits = setupData.value?.digits;
  if (typeof digits === 'number' && Number.isFinite(digits) && digits >= 4) {
    return Math.trunc(digits);
  }
  return metadataInfo.value.totpDigits;
});

const hasRecoveryCodesStage = computed<boolean>(
  () =>
    Array.isArray(props.challenge.recoveryCodes) &&
    props.challenge.recoveryCodes.length > 0,
);

const supportsRecoveryCode = computed<boolean>(
  () =>
    !props.challenge.setupRequired &&
    props.challenge.methods.includes('recovery_code'),
);

const isBusy = computed<boolean>(
  () => props.submitting || localSubmitting.value,
);
const isActionLocked = computed<boolean>(() =>
  Boolean(props.isLocked || props.isIpLocked),
);

const canSubmit = computed<boolean>(() => {
  if (isBusy.value || isActionLocked.value) {
    return false;
  }
  if (props.challenge.setupRequired) {
    return (
      Boolean(setupData.value) &&
      totpCode.value.trim().length === otpLength.value
    );
  }
  if (activeMethod.value === 'recovery_code') {
    return recoveryCode.value.trim().length > 0;
  }
  return totpCode.value.trim().length === otpLength.value;
});

const headerTitle = computed<string>(() => {
  if (hasRecoveryCodesStage.value) {
    return '多因素认证已启用';
  }
  return props.challenge.setupRequired
    ? '首次安全绑定多因素认证'
    : '多因素认证二次校验';
});

const headerDescription = computed<string>(() => {
  if (hasRecoveryCodesStage.value) {
    return '请妥善保存以下一次性应急恢复码后点击按钮进入工作台。';
  }
  if (props.challenge.setupRequired) {
    return '当前安全策略要求绑定动态口令，请使用手机认证器扫码后输入动态验证码完成激活。';
  }
  return activeMethod.value === 'recovery_code'
    ? '请输入预先保存的 10 位应急恢复码（支持粘贴）完成身份校验。'
    : `请输入手机认证器中显示的 ${otpLength.value} 位动态验证码以继续登录。`;
});

function clearSecretCopyTimer(): void {
  if (secretCopyTimer !== undefined) {
    clearTimeout(secretCopyTimer);
    secretCopyTimer = undefined;
  }
}

function normalizeNumericOtp(raw: string): string {
  return raw.replaceAll(/\D+/g, '');
}

async function loadSetupPayload(): Promise<void> {
  if (!props.challenge.setupRequired || !props.challenge.challengeToken) {
    setupData.value = null;
    setupError.value = '';
    return;
  }
  const currentSeq = ++setupInitRequestSeq;
  setupLoading.value = true;
  setupError.value = '';
  try {
    const res = await initForcedMfaSetupApi({
      challengeToken: props.challenge.challengeToken,
    });
    if (currentSeq !== setupInitRequestSeq) {
      return;
    }
    setupData.value = res;
  } catch (error) {
    if (currentSeq !== setupInitRequestSeq) {
      return;
    }
    setupData.value = null;
    setupError.value = resolveContextualErrorMessage(
      error,
      '获取绑定二维码失败，请点击重试或返回重新登录',
    );
    props.reportError(error, '初始化强制绑定二维码失败，请重试');
  } finally {
    if (currentSeq === setupInitRequestSeq) {
      setupLoading.value = false;
    }
  }
}

watch(
  () =>
    [props.challenge.challengeToken, props.challenge.setupRequired] as const,
  ([_token, setupRequired]) => {
    activeMethod.value = 'totp';
    totpCode.value = '';
    recoveryCode.value = '';
    setupError.value = '';
    setupData.value = null;
    if (setupRequired) {
      void loadSetupPayload();
    }
  },
  { immediate: true },
);

async function handleCopySecret(): Promise<void> {
  const secret = setupData.value?.secret?.trim();
  if (!secret) {
    return;
  }
  clearSecretCopyTimer();
  const ok = await copyTextToClipboard(secret);
  secretCopyStatus.value = ok ? '密钥已复制' : '复制失败，请手动抄录';
  secretCopyTimer = setTimeout(() => {
    secretCopyStatus.value = '';
  }, SECRET_COPY_FEEDBACK_MS);
}

function switchMethod(nextMethod: MfaVerifyMethod): void {
  if (activeMethod.value === nextMethod || isBusy.value) {
    return;
  }
  activeMethod.value = nextMethod;
  totpCode.value = '';
  recoveryCode.value = '';
  props.clearError();
  props.clearNotice();
}

function toggleVerifyMethod(): void {
  if (!supportsRecoveryCode.value) {
    return;
  }
  switchMethod(activeMethod.value === 'totp' ? 'recovery_code' : 'totp');
}

async function handleSubmit(): Promise<void> {
  if (!canSubmit.value) {
    return;
  }
  const submittedChallengeToken = props.challenge.challengeToken;
  const method: MfaVerifyMethod = props.challenge.setupRequired
    ? 'totp'
    : activeMethod.value;
  const code =
    method === 'recovery_code'
      ? recoveryCode.value.trim()
      : totpCode.value.trim();

  localSubmitting.value = true;
  props.clearError();
  props.clearNotice();
  try {
    await props.submitChallengeGrant({
      extras: {
        challengeToken: submittedChallengeToken,
        code,
        method,
      },
      grantType: 'mfa',
    });
  } finally {
    localSubmitting.value = false;
  }

  if (
    props.challenge.challengeToken === submittedChallengeToken &&
    !hasRecoveryCodesStage.value &&
    method === 'totp'
  ) {
    totpCode.value = '';
    if (!isActionLocked.value) {
      await nextTick();
      const firstInput =
        otpContainerRef.value?.querySelector<HTMLInputElement>('input');
      firstInput?.focus();
    }
  }
}

function handleOtpInput(value: string): void {
  if (value.trim().length > 0 && !isActionLocked.value) {
    props.clearError();
  }
}

function handleOtpChange(value: string): void {
  if (value.trim().length === otpLength.value) {
    void handleSubmit();
  }
}

function handleRecoveryInput(): void {
  if (recoveryCode.value.trim().length > 0 && !isActionLocked.value) {
    props.clearError();
  }
}

function handleRecoveryEnter(event: KeyboardEvent): void {
  if (event.isComposing) {
    return;
  }
  void handleSubmit();
}

function handleCancel(): void {
  props.cancelChallenge();
}

onBeforeUnmount(() => {
  setupInitRequestSeq += 1;
  clearSecretCopyTimer();
});
</script>

<template>
  <div class="flex flex-col gap-5">
    <header class="flex flex-col gap-1.5">
      <div class="flex items-center gap-2">
        <Tag
          class="m-0 shrink-0"
          :color="challenge.setupRequired ? 'warning' : 'blue'"
        >
          {{ challenge.setupRequired ? '强制首绑' : '二阶段验证' }}
        </Tag>
        <h2
          class="m-0 text-xl leading-7 font-semibold tracking-tight text-foreground"
        >
          {{ headerTitle }}
        </h2>
      </div>
      <p class="m-0 text-xs leading-5 text-muted-foreground">
        {{ headerDescription }}
      </p>
    </header>

    <!-- 形态 3：强制首绑确认完成后原地停留在恢复码确认面板 -->
    <MfaRecoveryCodesPanel
      v-if="hasRecoveryCodesStage"
      :account-label="setupData?.account || challenge.tenantCode"
      :codes="challenge.recoveryCodes ?? []"
      :confirm-loading="submitting"
      @confirm="completeAuthenticatedLogin"
    />

    <!-- 形态 2：强制首绑态扫码开户 + 动态验证码激活 -->
    <div v-else-if="challenge.setupRequired" class="flex flex-col gap-4">
      <div
        v-if="setupLoading"
        class="flex h-56 items-center justify-center rounded-lg border border-border bg-muted/40 text-xs text-muted-foreground"
        data-testid="mfa-setup-loading"
      >
        正在生成专属认证器绑定二维码...
      </div>

      <Alert
        v-else-if="setupError || !setupData"
        show-icon
        :title="setupError || '未能获取扫码绑定配置'"
        type="error"
        variant="outlined"
      >
        <template #action>
          <div class="flex items-center gap-1.5">
            <Button
              size="small"
              type="primary"
              variant="outlined"
              @click="loadSetupPayload"
            >
              <template #icon>
                <RotateCw class="size-3.5" />
              </template>
              重新加载
            </Button>
            <Button size="small" type="link" @click="handleCancel">
              返回登录
            </Button>
          </div>
        </template>
      </Alert>

      <template v-else>
        <div
          class="flex flex-col items-center gap-3 rounded-lg border border-border bg-muted/40 p-4"
        >
          <div
            class="flex items-center justify-center rounded-md border border-border bg-card p-2"
            data-testid="mfa-setup-qrcode"
          >
            <QRCode
              :bordered="false"
              error-level="M"
              :size="176"
              type="svg"
              :value="setupData.otpauthUri"
            />
          </div>

          <div class="text-center text-xs text-muted-foreground">
            <span>认证账号：</span>
            <span class="font-mono text-foreground">{{
              setupData.account
            }}</span>
          </div>

          <div
            class="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
          >
            <div class="min-w-0 flex-1">
              <div class="text-[11px] text-muted-foreground">
                无法扫码？请手动添加以下密钥：
              </div>
              <code
                class="block truncate font-mono text-xs font-semibold tracking-wider text-foreground select-all"
                data-testid="mfa-setup-secret-text"
              >
                {{ setupData.secret }}
              </code>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <Button
                data-testid="mfa-setup-copy-secret-btn"
                html-type="button"
                size="small"
                variant="outlined"
                @click="handleCopySecret"
              >
                <template #icon>
                  <Check
                    v-if="secretCopyStatus === '密钥已复制'"
                    class="size-3.5"
                  />
                  <Copy v-else class="size-3.5" />
                </template>
                复制密钥
              </Button>
              <span aria-live="polite" class="sr-only" role="status">
                {{ secretCopyStatus }}
              </span>
            </div>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <div
            class="flex items-center justify-between text-xs font-medium text-foreground"
          >
            <span>输入认证器 {{ otpLength }} 位动态验证码</span>
            <span class="tabular-nums text-muted-foreground">
              每 {{ setupData.period }}s 刷新
            </span>
          </div>
          <div
            ref="otpContainerRef"
            class="flex justify-center py-1"
            @keydown.enter="handleSubmit"
          >
            <InputOTP
              v-model:value="totpCode"
              aria-label="强制首绑动态验证码"
              :auto-focus="true"
              data-testid="mfa-challenge-otp-input"
              :disabled="isBusy || isActionLocked"
              :formatter="normalizeNumericOtp"
              input-mode="numeric"
              :length="otpLength"
              size="large"
              @change="handleOtpChange"
              @update:value="handleOtpInput"
            />
          </div>
        </div>

        <div class="flex flex-col gap-2.5 pt-1">
          <Button
            block
            data-testid="mfa-challenge-submit-btn"
            :disabled="!canSubmit"
            html-type="button"
            :loading="isBusy"
            size="large"
            type="primary"
            @click="handleSubmit"
          >
            {{ isBusy ? '正在验证并激活...' : '验证并启用 MFA' }}
          </Button>
          <Button
            class="self-center"
            data-testid="mfa-challenge-cancel-btn"
            :disabled="isBusy"
            html-type="button"
            type="link"
            @click="handleCancel"
          >
            返回重新登录
          </Button>
        </div>
      </template>
    </div>

    <!-- 形态 1：常规 VERIFY 态（TOTP / 一次性恢复码切换） -->
    <div v-else class="flex flex-col gap-4">
      <div v-if="activeMethod === 'totp'" class="flex flex-col gap-2">
        <div
          class="flex items-center justify-between text-xs font-medium text-foreground"
        >
          <span class="inline-flex items-center gap-1.5">
            <LockKeyhole class="size-3.5 text-primary" />
            <span>{{ otpLength }} 位动态验证码</span>
          </span>
          <span class="tabular-nums text-muted-foreground">
            有效期 {{ Math.ceil(challenge.expireSeconds / 60) }} 分钟
          </span>
        </div>
        <div
          ref="otpContainerRef"
          class="flex justify-center py-2"
          @keydown.enter="handleSubmit"
        >
          <InputOTP
            v-model:value="totpCode"
            aria-label="多因素动态验证码"
            :auto-focus="true"
            data-testid="mfa-challenge-otp-input"
            :disabled="isBusy || isActionLocked"
            :formatter="normalizeNumericOtp"
            input-mode="numeric"
            :length="otpLength"
            size="large"
            @change="handleOtpChange"
            @update:value="handleOtpInput"
          />
        </div>
      </div>

      <div v-else class="flex flex-col gap-2">
        <div
          class="flex items-center justify-between text-xs font-medium text-foreground"
        >
          <span class="inline-flex items-center gap-1.5">
            <LockKeyhole class="size-3.5 text-primary" />
            <span>一次性应急恢复码</span>
          </span>
          <span class="text-muted-foreground">单次使用后即刻作废</span>
        </div>
        <Input
          v-model:value="recoveryCode"
          allow-clear
          autocomplete="off"
          data-testid="mfa-challenge-recovery-input"
          :disabled="isBusy || isActionLocked"
          :maxlength="32"
          placeholder="请输入恢复码（如 A1B2C-3D4E5）"
          size="large"
          @input="handleRecoveryInput"
          @keydown.enter="handleRecoveryEnter"
        />
      </div>

      <div class="flex flex-col gap-2.5 pt-1">
        <Button
          block
          data-testid="mfa-challenge-submit-btn"
          :disabled="!canSubmit"
          html-type="button"
          :loading="isBusy"
          size="large"
          type="primary"
          @click="handleSubmit"
        >
          {{ isBusy ? '正在验证...' : '验证并登录' }}
        </Button>

        <div class="flex items-center justify-between pt-0.5 text-xs">
          <Button
            v-if="supportsRecoveryCode"
            data-testid="mfa-challenge-method-switch"
            :disabled="isBusy"
            html-type="button"
            size="small"
            type="link"
            @click="toggleVerifyMethod"
          >
            {{
              activeMethod === 'totp'
                ? '无法获取动态码？使用一次性恢复码'
                : '返回使用手机动态验证码'
            }}
          </Button>
          <span v-else></span>

          <Button
            data-testid="mfa-challenge-cancel-btn"
            :disabled="isBusy"
            html-type="button"
            size="small"
            type="link"
            @click="handleCancel"
          >
            返回重新登录
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
