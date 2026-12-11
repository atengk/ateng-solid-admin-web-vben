<script lang="ts" setup>
import type {
  MfaBindInitVO,
  MfaSelfVerifyMode,
  PersonalMfaStatusVO,
} from '../api';

import type { PersonalProfileVO } from '#/api';
import type { SolidSlotContext } from '#/extensions';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { Check, Copy, LockKeyhole, RotateCw } from '@vben/icons';

import {
  Alert,
  Button,
  InputOTP,
  InputPassword,
  message,
  Modal,
  QRCode,
  RadioButton,
  RadioGroup,
  Spin,
  Tag,
  Tooltip,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore, useTenantStore } from '#/store';

import {
  confirmPersonalMfaBindApi,
  copyTextToClipboard,
  getPersonalMfaStatusApi,
  initPersonalMfaBindApi,
  MFA_RECOVERY_LOW_THRESHOLD,
  regeneratePersonalRecoveryCodesApi,
  unbindPersonalMfaApi,
} from '../api';
import MfaRecoveryCodesPanel from './MfaRecoveryCodesPanel.vue';

/**
 * VBen 个人中心 `profile-tab` 多因素认证自助管理页签组件：
 * 始终锁定本人归属租户（含超管跨租户观察态提示），提供两步 TOTP 扫码绑定、
 * 剩余恢复码低水位告警、策略强制禁解绑提示与基于 TOTP/登录密码二选一核验的解绑及恢复码重生成。
 *
 * @author Ateng
 * @since 2026-12-11
 */
defineOptions({ name: 'MfaProfileTab' });

const props = defineProps<{
  /** 登录后扩展只读能力上下文 */
  context?: SolidSlotContext;
  /** 个人中心拉取的当前用户完整资料 */
  profile?: null | PersonalProfileVO;
}>();

const SECRET_COPY_FEEDBACK_MS = 2000;

const authStore = useAuthStore();
const tenantStore = useTenantStore();

const loading = ref<boolean>(false);
const loadError = ref<string>('');
const status = ref<null | PersonalMfaStatusVO>(null);

// 两步绑定弹窗状态
const bindDialogVisible = ref<boolean>(false);
const bindLoading = ref<boolean>(false);
const bindConfirming = ref<boolean>(false);
const bindInit = ref<MfaBindInitVO | null>(null);
const bindOtpCode = ref<string>('');
const bindError = ref<string>('');
const bindConfirmedCodes = ref<string[]>([]);
const bindSecretCopyText = ref<string>('');

// 二选一高敏核验弹窗状态（解绑 / 重新生成恢复码复用）
const verifyDialogVisible = ref<boolean>(false);
const verifyIntent = ref<'regenerate' | 'unbind'>('regenerate');
const verifyMode = ref<MfaSelfVerifyMode>('totp');
const verifyCode = ref<string>('');
const verifySubmitting = ref<boolean>(false);
const verifyError = ref<string>('');
const verifyResultCodes = ref<string[]>([]);

let copyStatusTimer: ReturnType<typeof setTimeout> | undefined;

const isCrossTenantObserving = computed<boolean>(() => {
  if (tenantStore.isObservingTenant) {
    return true;
  }
  const ownerTenantId = props.profile?.tenantId?.trim();
  if (authStore.tenantEnabled && ownerTenantId) {
    return tenantStore.activeTenantId !== ownerTenantId;
  }
  return false;
});

const accountLabel = computed<string>(
  () =>
    props.profile?.username?.trim() ||
    authStore.profile?.username?.trim() ||
    '',
);

const isRecoveryLow = computed<boolean>(
  () =>
    Boolean(status.value?.enabled) &&
    (status.value?.remainingRecoveryCodes ?? 0) <= MFA_RECOVERY_LOW_THRESHOLD,
);

const actionBusy = computed<boolean>(
  () =>
    loading.value ||
    bindLoading.value ||
    bindConfirming.value ||
    verifySubmitting.value,
);

const canConfirmBind = computed<boolean>(() => {
  const targetDigits = bindInit.value?.digits ?? 6;
  return (
    Boolean(bindInit.value) &&
    !bindConfirming.value &&
    bindOtpCode.value.trim().length === targetDigits
  );
});

const canSubmitSecondaryVerify = computed<boolean>(() => {
  if (verifySubmitting.value) {
    return false;
  }
  const trimmed = verifyCode.value.trim();
  if (verifyMode.value === 'totp') {
    return trimmed.length === 6;
  }
  return trimmed.length > 0;
});

const verifyDialogTitle = computed<string>(() => {
  if (verifyResultCodes.value.length > 0) {
    return '保存新签发的应急恢复码';
  }
  return verifyIntent.value === 'unbind'
    ? '安全验证并解绑 MFA'
    : '安全验证并重新生成恢复码';
});

function clearCopyStatusTimer(): void {
  if (copyStatusTimer !== undefined) {
    clearTimeout(copyStatusTimer);
    copyStatusTimer = undefined;
  }
}

function normalizeNumericOtp(raw: string): string {
  return raw.replaceAll(/\D+/g, '');
}

async function loadStatus(): Promise<void> {
  if (loading.value) {
    return;
  }
  loading.value = true;
  loadError.value = '';
  try {
    status.value = await getPersonalMfaStatusApi();
  } catch (error) {
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载多因素认证状态失败，请稍后重试',
    );
  } finally {
    loading.value = false;
  }
}

function resetBindDialogState(): void {
  clearCopyStatusTimer();
  bindInit.value = null;
  bindOtpCode.value = '';
  bindError.value = '';
  bindConfirmedCodes.value = [];
  bindSecretCopyText.value = '';
}

async function openBindDialog(): Promise<void> {
  if (actionBusy.value) {
    return;
  }
  resetBindDialogState();
  bindDialogVisible.value = true;
  bindLoading.value = true;
  try {
    bindInit.value = await initPersonalMfaBindApi();
  } catch (error) {
    bindError.value = resolveContextualErrorMessage(
      error,
      '初始化多因素认证绑定失败，请稍后重试',
    );
  } finally {
    bindLoading.value = false;
  }
}

async function handleCopyBindSecret(): Promise<void> {
  const secret = bindInit.value?.secret?.trim();
  if (!secret) {
    return;
  }
  clearCopyStatusTimer();
  const ok = await copyTextToClipboard(secret);
  bindSecretCopyText.value = ok ? '密钥已复制' : '复制失败，请手动抄录';
  copyStatusTimer = setTimeout(() => {
    bindSecretCopyText.value = '';
  }, SECRET_COPY_FEEDBACK_MS);
}

async function handleConfirmBind(): Promise<void> {
  if (!bindInit.value || !canConfirmBind.value) {
    return;
  }
  bindConfirming.value = true;
  bindError.value = '';
  try {
    const res = await confirmPersonalMfaBindApi({
      bindToken: bindInit.value.bindToken,
      totpCode: bindOtpCode.value.trim(),
    });
    bindConfirmedCodes.value = res.recoveryCodes;
    message.success('多因素认证已成功启用');
    await loadStatus();
  } catch (error) {
    bindOtpCode.value = '';
    bindError.value = resolveContextualErrorMessage(
      error,
      '动态验证码校验失败，请核对认证器时间后重试',
    );
  } finally {
    bindConfirming.value = false;
  }
}

function handleBindOtpChange(value: string): void {
  const targetDigits = bindInit.value?.digits ?? 6;
  if (value.trim().length === targetDigits) {
    void handleConfirmBind();
  }
}

function closeBindDialog(): void {
  bindDialogVisible.value = false;
}

function resetVerifyDialogState(): void {
  verifyMode.value = 'totp';
  verifyCode.value = '';
  verifyError.value = '';
  verifyResultCodes.value = [];
}

function openVerifyDialog(intent: 'regenerate' | 'unbind'): void {
  if (actionBusy.value) {
    return;
  }
  if (intent === 'unbind' && !status.value?.canSelfUnbind) {
    return;
  }
  resetVerifyDialogState();
  verifyIntent.value = intent;
  verifyDialogVisible.value = true;
}

function handleVerifyModeChange(): void {
  verifyCode.value = '';
  verifyError.value = '';
}

async function handleSubmitSecondaryVerify(): Promise<void> {
  if (!canSubmitSecondaryVerify.value) {
    return;
  }
  verifySubmitting.value = true;
  verifyError.value = '';
  const payload = {
    verifyCode: verifyCode.value.trim(),
    verifyMode: verifyMode.value,
  };

  try {
    if (verifyIntent.value === 'unbind') {
      await unbindPersonalMfaApi(payload);
      message.success('已解除当前账号的多因素认证');
      verifyDialogVisible.value = false;
      await loadStatus();
      return;
    }

    const regenerated = await regeneratePersonalRecoveryCodesApi(payload);
    verifyResultCodes.value = regenerated.recoveryCodes;
    message.success('已生成新的应急恢复码，旧恢复码均已作废');
    await loadStatus();
  } catch (error) {
    verifyCode.value = '';
    verifyError.value = resolveContextualErrorMessage(
      error,
      '二次安全验证未通过，请核对后重试',
    );
  } finally {
    verifySubmitting.value = false;
  }
}

function handleVerifyOtpChange(value: string): void {
  if (verifyMode.value === 'totp' && value.trim().length === 6) {
    void handleSubmitSecondaryVerify();
  }
}

function handlePasswordEnter(event: KeyboardEvent): void {
  if (event.isComposing) {
    return;
  }
  void handleSubmitSecondaryVerify();
}

function closeVerifyDialog(): void {
  verifyDialogVisible.value = false;
}

onMounted(() => {
  void loadStatus();
});

onBeforeUnmount(() => {
  clearCopyStatusTimer();
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <Alert
      v-if="isCrossTenantObserving"
      data-testid="profile-mfa-observation-hint"
      show-icon
      title="多因素认证凭据始终绑定至当前账号所属租户，不受工作租户观察态切换影响"
      type="warning"
      variant="outlined"
    />

    <Alert
      v-if="loadError"
      data-testid="profile-mfa-load-error"
      show-icon
      :title="loadError"
      type="error"
      variant="outlined"
    >
      <template #action>
        <Button
          data-testid="profile-mfa-retry-btn"
          :loading="loading"
          size="small"
          variant="outlined"
          @click="loadStatus"
        >
          <template #icon>
            <RotateCw class="size-3.5" />
          </template>
          重新加载
        </Button>
      </template>
    </Alert>

    <Spin :spinning="loading && !status">
      <div
        class="flex flex-col gap-4 rounded-md border border-border bg-card p-4"
        data-testid="profile-mfa-status-card"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-start gap-3">
            <div
              class="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-primary"
            >
              <LockKeyhole class="size-4.5" />
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-foreground">
                  TOTP 动态口令与应急恢复码
                </span>
                <Tag
                  v-if="status"
                  :color="status.enabled ? 'success' : 'default'"
                >
                  {{ status.enabled ? '已启用' : '未启用' }}
                </Tag>
                <Tag
                  v-if="status?.enforceRequired"
                  color="warning"
                  variant="outlined"
                >
                  策略强制开启
                </Tag>
              </div>
              <p
                class="mt-1 mb-0 text-xs leading-relaxed text-muted-foreground"
              >
                {{
                  status?.enabled
                    ? '登录管理台除校验主凭据外，还需通过手机认证器动态口令或单次恢复码进行二阶段认证。'
                    : '启用基于 RFC 6238 TOTP 的动态口令保护后，即使登录密码泄露也可有效阻断未授权访问。'
                }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <Button
              v-if="status && !status.enabled"
              data-testid="profile-mfa-bind-btn"
              :disabled="actionBusy"
              type="primary"
              @click="openBindDialog"
            >
              立即启用 MFA
            </Button>
          </div>
        </div>

        <template v-if="status && status.enabled">
          <Alert
            v-if="isRecoveryLow"
            data-testid="profile-mfa-remaining-warning"
            show-icon
            :title="`当前仅剩余 ${status.remainingRecoveryCodes} 组未使用应急恢复码，建议及时重新生成并备份。`"
            type="warning"
            variant="outlined"
          />

          <div
            class="grid grid-cols-1 gap-3 rounded-md border border-border bg-muted/40 p-3.5 text-xs sm:grid-cols-2"
          >
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground">绑定激活时间</span>
              <span class="font-medium tabular-nums text-foreground">
                {{ status.boundTime || '--' }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground">最近二阶段验证</span>
              <span class="font-medium tabular-nums text-foreground">
                {{ status.lastVerifiedTime || '暂无验证记录' }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground">恢复码最近重生成</span>
              <span class="font-medium tabular-nums text-foreground">
                {{ status.recoveryRegeneratedTime || '首次绑定签发' }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground">剩余可用恢复码</span>
              <span
                class="font-semibold tabular-nums"
                :class="
                  isRecoveryLow
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-foreground'
                "
              >
                {{ status.remainingRecoveryCodes }} 组
              </span>
            </div>
          </div>

          <div
            class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
          >
            <div class="text-xs text-muted-foreground">
              {{
                status.enforceRequired && !status.canSelfUnbind
                  ? '当前安全策略要求本账号强制开启 MFA，禁止自助解绑；高敏操作均需先通过二次验证。'
                  : '解绑与重新生成恢复码均保留当前会话在线，旧恢复码将在重生成后立即作废。'
              }}
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                data-testid="profile-mfa-regenerate-btn"
                :disabled="actionBusy"
                type="primary"
                variant="outlined"
                @click="openVerifyDialog('regenerate')"
              >
                重新生成恢复码
              </Button>

              <Tooltip
                :title="
                  status.canSelfUnbind
                    ? undefined
                    : '当前安全策略要求强制开启多因素认证，禁止自助解绑'
                "
              >
                <span class="inline-flex">
                  <Button
                    danger
                    data-testid="profile-mfa-unbind-btn"
                    :disabled="actionBusy || !status.canSelfUnbind"
                    variant="outlined"
                    @click="openVerifyDialog('unbind')"
                  >
                    解绑 MFA
                  </Button>
                </span>
              </Tooltip>
            </div>
          </div>
        </template>
      </div>
    </Spin>

    <!-- 个人中心两步启用 MFA 弹窗 -->
    <Modal
      v-model:open="bindDialogVisible"
      :after-close="resetBindDialogState"
      :destroy-on-hidden="true"
      :footer="null"
      :mask="{ closable: false }"
      :title="
        bindConfirmedCodes.length > 0
          ? '保存一次性应急恢复码'
          : '绑定手机认证器 (TOTP)'
      "
      :width="460"
    >
      <div data-testid="profile-mfa-bind-dialog">
        <MfaRecoveryCodesPanel
          v-if="bindConfirmedCodes.length > 0"
          :account-label="bindInit?.account || accountLabel"
          :codes="bindConfirmedCodes"
          confirm-button-text="已完成保存，关闭弹窗"
          @confirm="closeBindDialog"
        />

        <div
          v-else-if="bindLoading"
          class="py-10 text-center text-xs text-muted-foreground"
        >
          正在生成专属认证器绑定二维码...
        </div>

        <div v-else-if="bindInit" class="flex flex-col gap-4">
          <div
            class="flex flex-col items-center gap-2.5 rounded-md border border-border bg-muted/40 p-4"
          >
            <div
              class="flex items-center justify-center rounded-md border border-border bg-card p-2"
              data-testid="profile-mfa-bind-qrcode"
            >
              <QRCode
                :bordered="false"
                error-level="M"
                :size="168"
                type="svg"
                :value="bindInit.otpauthUri"
              />
            </div>
            <div class="text-xs text-muted-foreground">
              <span>认证账号：</span>
              <span class="font-mono text-foreground">{{
                bindInit.account
              }}</span>
            </div>
            <div
              class="flex w-full items-center justify-between gap-2 rounded border border-border bg-card px-3 py-2"
            >
              <code
                class="min-w-0 flex-1 truncate font-mono text-xs font-semibold tracking-wider text-foreground select-all"
                data-testid="profile-mfa-bind-secret-text"
              >
                {{ bindInit.secret }}
              </code>
              <Button
                data-testid="profile-mfa-bind-copy-btn"
                html-type="button"
                size="small"
                variant="outlined"
                @click="handleCopyBindSecret"
              >
                <template #icon>
                  <Check
                    v-if="bindSecretCopyText === '密钥已复制'"
                    class="size-3.5"
                  />
                  <Copy v-else class="size-3.5" />
                </template>
                {{
                  bindSecretCopyText === '密钥已复制' ? '已复制' : '复制密钥'
                }}
              </Button>
              <span aria-live="polite" class="sr-only" role="status">
                {{ bindSecretCopyText }}
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-2">
            <div
              class="flex items-center justify-between text-xs font-medium text-foreground"
            >
              <span>
                输入认证器显示的 {{ bindInit.digits }} 位动态验证码以激活
              </span>
              <span class="tabular-nums text-muted-foreground">
                步长 {{ bindInit.period }}s
              </span>
            </div>
            <div
              class="flex justify-center py-1"
              @keydown.enter="handleConfirmBind"
            >
              <InputOTP
                v-model:value="bindOtpCode"
                aria-label="绑定确认动态验证码"
                :auto-focus="true"
                data-testid="profile-mfa-bind-otp-input"
                :disabled="bindConfirming"
                :formatter="normalizeNumericOtp"
                input-mode="numeric"
                :length="bindInit.digits"
                @change="handleBindOtpChange"
              />
            </div>
          </div>

          <Alert
            v-if="bindError"
            data-testid="profile-mfa-bind-error"
            show-icon
            :title="bindError"
            type="error"
            variant="outlined"
          />

          <div class="flex justify-end gap-2 pt-1">
            <Button
              :disabled="bindConfirming"
              html-type="button"
              @click="closeBindDialog"
            >
              取消
            </Button>
            <Button
              data-testid="profile-mfa-bind-confirm-btn"
              :disabled="!canConfirmBind"
              html-type="button"
              :loading="bindConfirming"
              type="primary"
              @click="handleConfirmBind"
            >
              确认激活 MFA
            </Button>
          </div>
        </div>

        <div v-else class="flex flex-col items-center gap-3 py-6 text-center">
          <p class="m-0 text-xs text-destructive">
            {{ bindError || '加载绑定二维码失败' }}
          </p>
          <Button size="small" @click="closeBindDialog">关闭</Button>
        </div>
      </div>
    </Modal>

    <!-- 高敏操作（解绑 / 重新生成恢复码）二选一二次核验弹窗 -->
    <Modal
      v-model:open="verifyDialogVisible"
      :after-close="resetVerifyDialogState"
      :destroy-on-hidden="true"
      :footer="null"
      :mask="{ closable: false }"
      :title="verifyDialogTitle"
      :width="440"
    >
      <div data-testid="profile-mfa-verify-dialog">
        <MfaRecoveryCodesPanel
          v-if="verifyResultCodes.length > 0"
          :account-label="accountLabel"
          :codes="verifyResultCodes"
          confirm-button-text="我已保存，关闭弹窗"
          @confirm="closeVerifyDialog"
        />

        <div v-else class="flex flex-col gap-4">
          <Alert
            show-icon
            :title="
              verifyIntent === 'unbind'
                ? '解绑后当前账号登录将不再进行二阶段动态码校验，并永久作废全部剩余恢复码。'
                : '重新生成将立即作废历史未使用的全部恢复码，并为您签发全新 8 组一次性恢复码。'
            "
            type="warning"
            variant="outlined"
          />

          <div class="flex flex-col gap-2">
            <span class="text-xs font-medium text-foreground">
              选择安全核验方式
            </span>
            <RadioGroup
              v-model:value="verifyMode"
              button-style="solid"
              data-testid="profile-mfa-verify-mode-select"
              :disabled="verifySubmitting"
              size="small"
              @change="handleVerifyModeChange"
            >
              <RadioButton value="totp">当前动态口令 (TOTP)</RadioButton>
              <RadioButton value="password">当前登录密码</RadioButton>
            </RadioGroup>
          </div>

          <div v-if="verifyMode === 'totp'" class="flex flex-col gap-2">
            <span class="text-xs font-medium text-foreground">
              请输入 6 位动态口令
            </span>
            <div
              class="flex justify-center py-1"
              @keydown.enter="handleSubmitSecondaryVerify"
            >
              <InputOTP
                v-model:value="verifyCode"
                aria-label="二次核验动态口令"
                :auto-focus="true"
                data-testid="profile-mfa-verify-otp-input"
                :disabled="verifySubmitting"
                :formatter="normalizeNumericOtp"
                input-mode="numeric"
                :length="6"
                @change="handleVerifyOtpChange"
              />
            </div>
          </div>

          <div v-else class="flex flex-col gap-2">
            <span class="text-xs font-medium text-foreground">
              请输入当前账号登录密码
            </span>
            <InputPassword
              v-model:value="verifyCode"
              autocomplete="current-password"
              data-testid="profile-mfa-verify-password-input"
              :disabled="verifySubmitting"
              :maxlength="128"
              placeholder="请输入当前登录密码"
              size="large"
              @keydown.enter="handlePasswordEnter"
            />
          </div>

          <Alert
            v-if="verifyError"
            data-testid="profile-mfa-verify-error"
            show-icon
            :title="verifyError"
            type="error"
            variant="outlined"
          />

          <div class="flex justify-end gap-2 pt-1">
            <Button
              :disabled="verifySubmitting"
              html-type="button"
              @click="closeVerifyDialog"
            >
              取消
            </Button>
            <Button
              :danger="verifyIntent === 'unbind'"
              data-testid="profile-mfa-verify-submit-btn"
              :disabled="!canSubmitSecondaryVerify"
              html-type="button"
              :loading="verifySubmitting"
              type="primary"
              @click="handleSubmitSecondaryVerify"
            >
              {{
                verifyIntent === 'unbind'
                  ? '确认验证并解绑'
                  : '确认验证并重新生成'
              }}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  </div>
</template>
