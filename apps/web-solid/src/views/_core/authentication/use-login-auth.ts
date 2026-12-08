import type { Rule } from 'antdv-next';

import type { CaptchaVO, LoginLockDetailVO } from '#/api';
import type { SolidGrantLoginPayload, SolidLoginOverlay } from '#/extensions';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { preferences } from '@vben/preferences';

import {
  BIZ_TENANT_UNAVAILABLE,
  DEFAULT_TENANT_CODE,
  extractLoginLockDetail,
  getCaptcha,
  getLoginConfigApi,
  isAdminApiError,
  resolveContextualErrorMessage,
} from '#/api';
import { resolveSafePostLoginPath } from '#/router/redirect';
import { useAuthStore } from '#/store';

/**
 * 管理端登录页认证编排组合式函数：
 * 管理图形验证码与多租户开关前置配置拉取、记住账号持久化、`101004` 双维度倒计时与登录后安全跳转。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const LOGIN_REMEMBER_STORAGE_KEY = 'solid-vben-remember-account';
const TENANT_CODE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

interface RememberedAccount {
  remember: boolean;
  tenantCode: string;
  username: string;
}

export interface UseLoginAuthOptions {
  /** `101005` 租户不可用错误时触发租户编码输入框聚焦的回调 */
  onTenantUnavailable?: () => void;
  /** 表单校验函数（提交前校验，未传入时跳过客户端规则触发） */
  validateForm?: () => Promise<boolean>;
  /** 宿主顶部公共租户表单校验函数（跨页签共享校验） */
  validateTenantForm?: () => Promise<boolean>;
}

function readRememberedAccount(): null | RememberedAccount {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = localStorage.getItem(LOGIN_REMEMBER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<RememberedAccount>;
    if (!parsed || typeof parsed.username !== 'string') {
      return null;
    }
    return {
      remember: Boolean(parsed.remember),
      tenantCode:
        typeof parsed.tenantCode === 'string' && parsed.tenantCode.trim()
          ? parsed.tenantCode.trim()
          : DEFAULT_TENANT_CODE,
      username: parsed.username.trim(),
    };
  } catch {
    return null;
  }
}

function writeRememberedAccount(payload: null | RememberedAccount): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    if (!payload) {
      localStorage.removeItem(LOGIN_REMEMBER_STORAGE_KEY);
      return;
    }
    // 安全底线：仅持久化记住开关、租户编码与账号名，严禁保存密码
    localStorage.setItem(
      LOGIN_REMEMBER_STORAGE_KEY,
      JSON.stringify({
        remember: payload.remember,
        tenantCode: payload.tenantCode,
        username: payload.username,
      }),
    );
  } catch {
    // 本地存储受限时静默忽略
  }
}

function padTwo(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

function formatChineseCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${padTwo(mins)}分${padTwo(secs)}秒`;
}

function formatClockCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${padTwo(mins)}:${padTwo(secs)}`;
}

/**
 * 构建登录页面所需的响应式表单状态、校验规则与提交动作。
 */
export function useLoginAuth(options: UseLoginAuthOptions = {}) {
  const route = useRoute();
  const router = useRouter();
  const authStore = useAuthStore();

  const loginConfigLoaded = ref<boolean>(false);
  const captchaReady = ref<boolean>(false);
  const captchaLoading = ref<boolean>(false);
  const captchaConfigError = ref<string>('');
  const captcha = reactive<CaptchaVO>({
    captchaKey: '',
    enabled: false,
    expireSeconds: 120,
    imageBase64: '',
    tenantEnabled: authStore.tenantEnabled,
  });

  const tenantModeResolved = computed<boolean>(
    () => captchaReady.value || authStore.tenantEnabledKnown,
  );

  const remembered = readRememberedAccount();
  const form = reactive({
    captchaCode: '',
    password: '',
    tenantCode: remembered?.tenantCode ?? DEFAULT_TENANT_CODE,
    username: remembered?.username ?? '',
  });
  const rememberAccount = ref<boolean>(remembered ? remembered.remember : true);
  const tenantCodeTouched = ref<boolean>(false);

  const submitting = ref<boolean>(false);
  const loginErrorMessage = ref<string>('');
  const loginOverlay = ref<null | SolidLoginOverlay>(null);
  const isTenantCodeLocked = computed<boolean>(() =>
    Boolean(
      captcha.tenantEnabled && loginOverlay.value?.lockedTenantCode?.trim(),
    ),
  );
  const lockDetail = reactive<{
    remainSeconds: number;
    type: 'ACCOUNT' | 'IP' | null;
  }>({
    remainSeconds: 0,
    type: null,
  });
  let lockIntervalTimer: ReturnType<typeof setInterval> | undefined;

  const tenantFormRules = computed<Record<string, Rule[]>>(() => ({
    tenantCode: captcha.tenantEnabled
      ? [
          {
            required: true,
            trigger: 'blur',
            validator: async (_rule, value: string) => {
              const trimmed = (value ?? '').trim();
              if (!trimmed) {
                throw new Error('请输入租户编码');
              }
              if (!TENANT_CODE_PATTERN.test(trimmed)) {
                throw new Error('租户编码须为 1~32 位字母、数字、_ 或 -');
              }
            },
          },
        ]
      : [],
  }));

  const formRules = computed<Record<string, Rule[]>>(() => ({
    captchaCode: captcha.enabled
      ? [
          {
            required: true,
            trigger: 'blur',
            validator: async (_rule, value: string) => {
              if (!(value ?? '').trim()) {
                throw new Error('请输入图形验证码');
              }
            },
          },
        ]
      : [],
    password: [
      { message: '请输入登录密码', required: true, trigger: 'blur' },
      { max: 64, message: '密码长度不能超过 64 个字符', trigger: 'blur' },
    ],
    username: [
      {
        required: true,
        trigger: 'blur',
        validator: async (_rule, value: string) => {
          const trimmed = (value ?? '').trim();
          if (!trimmed) {
            throw new Error('请输入登录账号');
          }
          if (trimmed.length < 2 || trimmed.length > 64) {
            throw new Error('账号长度为 2~64 个字符');
          }
        },
      },
    ],
  }));

  const isLocked = computed<boolean>(() => lockDetail.remainSeconds > 0);
  const isIpLocked = computed<boolean>(
    () => lockDetail.type === 'IP' && lockDetail.remainSeconds > 0,
  );
  const submitDisabled = computed<boolean>(
    () => !captchaReady.value || submitting.value || isLocked.value,
  );

  const activeErrorText = computed<string>(() => {
    if (isLocked.value) {
      const scopeLabel =
        lockDetail.type === 'IP'
          ? '当前客户端 IP 请求失败过多'
          : '连续登录失败次数过多，当前账号已锁定';
      return `${scopeLabel}，请在 ${formatChineseCountdown(lockDetail.remainSeconds)} 后重试`;
    }
    return loginErrorMessage.value;
  });

  const submitButtonText = computed<string>(() => {
    if (submitting.value) {
      return '登录中...';
    }
    if (isLocked.value) {
      return `已锁定 (${formatClockCountdown(lockDetail.remainSeconds)})`;
    }
    return '登录';
  });

  function clearLockTimer(): void {
    if (lockIntervalTimer !== undefined) {
      clearInterval(lockIntervalTimer);
      lockIntervalTimer = undefined;
    }
  }

  function resetLockState(): void {
    clearLockTimer();
    lockDetail.type = null;
    lockDetail.remainSeconds = 0;
  }

  function startLockCountdown(detail: LoginLockDetailVO): void {
    clearLockTimer();
    lockDetail.type = detail.lockType;
    lockDetail.remainSeconds = Math.max(1, Math.ceil(detail.remainSeconds));
    lockIntervalTimer = setInterval(() => {
      if (lockDetail.remainSeconds <= 1) {
        resetLockState();
        loginErrorMessage.value = '';
        return;
      }
      lockDetail.remainSeconds -= 1;
    }, 1000);
  }

  watch([() => form.username, () => form.tenantCode], () => {
    // 账号维度锁：修改账号或租户编码立即解除锁定；IP 维度锁保持至倒计时归零
    if (lockDetail.type === 'ACCOUNT' && lockDetail.remainSeconds > 0) {
      resetLockState();
      loginErrorMessage.value = '';
    }
  });

  function syncLockedTenantCode(): void {
    const lockedTenant = loginOverlay.value?.lockedTenantCode?.trim();
    if (captcha.tenantEnabled && lockedTenant) {
      form.tenantCode = lockedTenant;
      tenantCodeTouched.value = true;
    }
  }

  function setLoginOverlay(overlay: null | SolidLoginOverlay): void {
    loginOverlay.value = overlay;
    syncLockedTenantCode();
  }

  function clearLoginOverlay(): void {
    loginOverlay.value = null;
  }

  function cancelLoginOverlay(): void {
    const current = loginOverlay.value;
    loginOverlay.value = null;
    if (current?.lockedTenantCode?.trim()) {
      form.tenantCode = remembered?.tenantCode ?? DEFAULT_TENANT_CODE;
      tenantCodeTouched.value = false;
    }
    loginErrorMessage.value = '';
    current?.onCancel?.();
  }

  function resolveMergedOverlayExtras(
    baseExtras?: Record<string, string>,
  ): Record<string, string> | undefined {
    const overlayExtras = loginOverlay.value?.extras ?? {};
    const merged: Record<string, string> = {
      ...overlayExtras,
      ...baseExtras,
    };
    return Object.keys(merged).length > 0 ? merged : undefined;
  }

  watch(
    () => captcha.tenantEnabled,
    () => {
      syncLockedTenantCode();
    },
  );

  function syncTenantCodeFallback(): void {
    syncLockedTenantCode();
    if (captcha.tenantEnabled && !tenantCodeTouched.value && !form.tenantCode) {
      form.tenantCode = remembered?.tenantCode ?? DEFAULT_TENANT_CODE;
    }
  }

  function applyBootstrapFailure(): void {
    loginConfigLoaded.value = false;
    captchaReady.value = false;
    authStore.setLoginConfig(null);
    captchaConfigError.value = '获取登录安全配置失败，请检查服务连接后重试';
  }

  function applyCaptchaRefreshFailure(): void {
    captchaReady.value = false;
    captchaConfigError.value = '获取登录安全配置失败，请检查服务连接后重试';
  }

  async function fetchCaptchaChallenge(): Promise<void> {
    const res = await getCaptcha();
    captcha.enabled = res.enabled;
    captcha.tenantEnabled = res.tenantEnabled;
    captcha.captchaKey = res.captchaKey ?? '';
    captcha.imageBase64 = res.imageBase64 ?? '';
    captcha.expireSeconds = res.expireSeconds ?? 120;
    captchaReady.value = true;
    form.captchaCode = '';
    authStore.setTenantEnabled(captcha.tenantEnabled);
    syncTenantCodeFallback();
  }

  async function loadLoginBootstrap(): Promise<void> {
    if (captchaLoading.value) {
      return;
    }
    captchaLoading.value = true;
    captchaConfigError.value = '';
    try {
      const config = await getLoginConfigApi();
      authStore.setLoginConfig(config);
      loginConfigLoaded.value = true;
      captcha.tenantEnabled = config.tenantEnabled;
      captcha.enabled = config.captchaEnabled;

      if (config.captchaEnabled) {
        await fetchCaptchaChallenge();
      } else {
        captcha.captchaKey = '';
        captcha.imageBase64 = '';
        form.captchaCode = '';
        captchaReady.value = true;
        syncTenantCodeFallback();
      }
    } catch {
      applyBootstrapFailure();
    } finally {
      captchaLoading.value = false;
    }
  }

  async function loadCaptcha(): Promise<void> {
    if (!loginConfigLoaded.value) {
      await loadLoginBootstrap();
      return;
    }
    if (captchaLoading.value) {
      return;
    }
    captchaLoading.value = true;
    captchaConfigError.value = '';
    try {
      await fetchCaptchaChallenge();
    } catch {
      applyCaptchaRefreshFailure();
    } finally {
      captchaLoading.value = false;
    }
  }

  function applyLoginError(
    error: unknown,
    fallbackMessage = '登录认证失败，请核对账号密码后重试',
  ): void {
    if (isAdminApiError(error) && loginOverlay.value) {
      const currentOverlay = loginOverlay.value;
      if (currentOverlay.clearOnErrorCodes?.includes(error.code)) {
        loginOverlay.value = null;
        currentOverlay.onCancel?.();
      }
    }

    const lockInfo = extractLoginLockDetail(error);
    if (lockInfo) {
      startLockCountdown(lockInfo);
      return;
    }
    if (isAdminApiError(error) && error.code === BIZ_TENANT_UNAVAILABLE) {
      loginErrorMessage.value = error.msg || '当前所属租户不可用，请联系管理员';
      options.onTenantUnavailable?.();
      return;
    }
    if (typeof error === 'string') {
      loginErrorMessage.value = error.trim() || fallbackMessage;
      return;
    }
    loginErrorMessage.value = resolveContextualErrorMessage(
      error,
      fallbackMessage,
    );
  }

  function reportError(error: unknown, fallbackMessage?: string): void {
    applyLoginError(error, fallbackMessage ?? '操作失败，请稍后重试');
  }

  function clearError(): void {
    loginErrorMessage.value = '';
    if (lockDetail.type === 'ACCOUNT') {
      resetLockState();
    }
  }

  async function validateTenantCode(): Promise<boolean> {
    if (!captcha.tenantEnabled) {
      return true;
    }
    if (options.validateTenantForm) {
      return options.validateTenantForm().catch(() => false);
    }
    const trimmed = form.tenantCode.trim();
    return Boolean(trimmed) && TENANT_CODE_PATTERN.test(trimmed);
  }

  async function handleSubmit(): Promise<void> {
    if (submitDisabled.value) {
      return;
    }

    const [tenantValid, formValid] = await Promise.all([
      validateTenantCode(),
      options.validateForm
        ? options.validateForm().catch(() => false)
        : Promise.resolve(true),
    ]);
    if (!tenantValid || !formValid) {
      return;
    }

    submitting.value = true;
    loginErrorMessage.value = '';
    const lockedTenant = loginOverlay.value?.lockedTenantCode?.trim();
    const effectiveTenantCode = captcha.tenantEnabled
      ? lockedTenant || form.tenantCode.trim()
      : DEFAULT_TENANT_CODE;
    const trimmedUsername = form.username.trim();
    const mergedExtras = resolveMergedOverlayExtras();

    try {
      await authStore.login({
        captchaCode: captcha.enabled ? form.captchaCode.trim() : undefined,
        captchaKey: captcha.enabled ? captcha.captchaKey : undefined,
        ...(mergedExtras ? { extras: mergedExtras } : {}),
        grantType: 'password',
        password: form.password,
        tenantCode: effectiveTenantCode,
        username: trimmedUsername,
      });

      if (loginOverlay.value) {
        const completedOverlay = loginOverlay.value;
        loginOverlay.value = null;
        completedOverlay.onSuccess?.();
      }

      writeRememberedAccount(
        rememberAccount.value
          ? {
              remember: true,
              tenantCode: effectiveTenantCode,
              username: trimmedUsername,
            }
          : null,
      );

      const targetPath = resolveSafePostLoginPath(
        route.query.redirect,
        preferences.app.defaultHomePath,
      );
      await router.replace(targetPath);
    } catch (error) {
      applyLoginError(error, '登录认证失败，请核对账号密码后重试');

      if (!authStore.loginConfig) {
        loginConfigLoaded.value = false;
        form.captchaCode = '';
        await loadLoginBootstrap();
      } else if (captcha.enabled) {
        form.captchaCode = '';
        await loadCaptcha();
      }
    } finally {
      submitting.value = false;
    }
  }

  async function submitGrantLogin(
    payload: SolidGrantLoginPayload,
  ): Promise<void> {
    if (!captchaReady.value || submitting.value || isLocked.value) {
      return;
    }

    const tenantValid = await validateTenantCode();
    if (!tenantValid) {
      return;
    }

    submitting.value = true;
    loginErrorMessage.value = '';
    const lockedTenant = loginOverlay.value?.lockedTenantCode?.trim();
    const effectiveTenantCode = captcha.tenantEnabled
      ? lockedTenant || form.tenantCode.trim()
      : DEFAULT_TENANT_CODE;
    const mergedExtras = resolveMergedOverlayExtras(payload.extras) ?? {};

    try {
      // 隐私底线：扩展授权登录严禁写入 rememberAccount，也不传入账密与图形验证码
      await authStore.login({
        extras: mergedExtras,
        grantType: payload.grantType,
        tenantCode: effectiveTenantCode,
      });

      if (loginOverlay.value) {
        const completedOverlay = loginOverlay.value;
        loginOverlay.value = null;
        completedOverlay.onSuccess?.();
      }

      const targetPath = resolveSafePostLoginPath(
        route.query.redirect,
        preferences.app.defaultHomePath,
      );
      await router.replace(targetPath);
    } catch (error) {
      applyLoginError(error, '登录认证失败，请核对验证码后重试');

      if (!authStore.loginConfig) {
        loginConfigLoaded.value = false;
        await loadLoginBootstrap();
      }
    } finally {
      submitting.value = false;
    }
  }

  onMounted(() => {
    void loadLoginBootstrap();
  });

  onBeforeUnmount(() => {
    clearLockTimer();
  });

  return {
    activeErrorText,
    cancelLoginOverlay,
    captcha,
    captchaConfigError,
    captchaLoading,
    captchaReady,
    clearError,
    clearLoginOverlay,
    form,
    formRules,
    handleSubmit,
    isIpLocked,
    isLocked,
    isTenantCodeLocked,
    loadCaptcha,
    loadLoginBootstrap,
    loginOverlay,
    rememberAccount,
    reportError,
    setLoginOverlay,
    submitButtonText,
    submitDisabled,
    submitGrantLogin,
    submitting,
    tenantCodeTouched,
    tenantFormRules,
    tenantModeResolved,
    validateTenantCode,
  };
}
