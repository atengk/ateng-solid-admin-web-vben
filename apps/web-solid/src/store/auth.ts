import type { Router } from 'vue-router';

import type {
  AdminLoginRequest,
  AdminLoginVO,
  AdminProfileVO,
  LoginConfigVO,
} from '#/api';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';
import { useAccessStore, useTabbarStore, useUserStore } from '@vben/stores';

import { defineStore, storeToRefs } from 'pinia';

import {
  DEFAULT_TENANT_ID,
  loginApi,
  logoutApi,
  resetSessionExpiredCooldown,
} from '#/api';
import { notifyLocaleContextChanged } from '#/locales';
import { buildLoginRedirectQuery } from '#/router/redirect';
import { clearDictCache } from '#/utils';

import {
  TENANT_ENABLED_STORAGE_KEY,
  useAuthSessionStore,
} from './auth-session';
import { useTenantStore } from './tenant';

/**
 * 管理端认证会话、身份摘要与多租户开关状态仓库（对齐后端 `/admin/auth/**` 协议）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const PASSWORD_REMINDER_DISMISS_PREFIX =
  'solid-vben-pwd-reminder-dismissed:';
export { TENANT_ENABLED_STORAGE_KEY };

let registeredRouter: null | Router = null;
let routeResetter: (() => void) | null = null;

/**
 * 注入路由实例与动态路由复位器（由 `bootstrap.ts` 调用，避免 Store 与 Router 循环依赖）。
 */
export function registerAuthNavigation(
  routerInstance: Router,
  resetDynamicRoutes?: () => void,
): void {
  registeredRouter = routerInstance;
  routeResetter = resetDynamicRoutes ?? null;
}

function clearPasswordReminderDismissals(): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    const keysToRemove: string[] = [];
    for (let idx = 0; idx < sessionStorage.length; idx += 1) {
      const key = sessionStorage.key(idx);
      if (key && key.startsWith(PASSWORD_REMINDER_DISMISS_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // 会话存储受限时静默忽略
  }
}

/** 管理端登录请求结果：区分直接认证完成态与二阶段 MFA 挑战拦截态 */
export interface AdminLoginAttemptResult {
  challengeRequired: boolean;
  profile?: AdminProfileVO;
  session: AdminLoginVO;
}

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const tabbarStore = useTabbarStore();
  const sessionStore = useAuthSessionStore();
  const { hasAccessByCodes, hasAccessByRoles } = useAccess();

  const {
    enabledExtensions,
    enabledGrantTypes,
    hasAccessibleMenus,
    isAuthenticated,
    isInitialized,
    loginConfig,
    loginExtensions,
    profile,
    tenantEnabled,
    tenantEnabledKnown,
  } = storeToRefs(sessionStore);

  const loginLoading = ref<boolean>(false);

  const passwordNeedsChange = computed<boolean>(() =>
    Boolean(profile.value?.passwordNeedsChange),
  );
  const roles = computed<string[]>(() => userStore.userRoles);
  const permissions = computed<string[]>(() => accessStore.accessCodes);

  function setTenantEnabled(enabled: boolean): void {
    sessionStore.setTenantEnabled(enabled);
  }

  function setLoginConfig(config: LoginConfigVO | null): void {
    sessionStore.setLoginConfig(config);
  }

  function hasExtension(extensionId: string): boolean {
    return sessionStore.hasExtension(extensionId);
  }

  function hasLoginExtension(extensionId: string): boolean {
    return sessionStore.hasLoginExtension(extensionId);
  }

  function normalizeMatchList(input: string | string[]): string[] {
    const items = Array.isArray(input) ? input : [input];
    return items.map((item) => item.trim()).filter(Boolean);
  }

  function hasRole(
    role: string | string[],
    mode: 'all' | 'any' | 'every' | 'some' = 'any',
  ): boolean {
    const targets = normalizeMatchList(role);
    if (targets.length === 0) {
      return false;
    }
    const normalizedMode =
      mode === 'all' || mode === 'every' ? 'every' : 'some';
    return hasAccessByRoles(targets, normalizedMode);
  }

  function hasPermission(
    code: string | string[],
    mode: 'all' | 'any' | 'every' | 'some' = 'any',
  ): boolean {
    const targets = normalizeMatchList(code);
    if (targets.length === 0) {
      return false;
    }
    const normalizedMode =
      mode === 'all' || mode === 'every' ? 'every' : 'some';
    return hasAccessByCodes(targets, normalizedMode);
  }

  function setHasAccessibleMenus(accessible: boolean): void {
    sessionStore.setHasAccessibleMenus(accessible);
  }

  /**
   * 同步清理本地认证令牌、身份摘要、工作租户、非固定页签与动态路由状态。
   */
  function clearLocalSession(): void {
    accessStore.setAccessToken(null);
    accessStore.setRefreshToken(null);
    accessStore.setAccessCodes([]);
    accessStore.setAccessMenus([]);
    accessStore.setAccessRoutes([]);
    accessStore.setIsAccessChecked(false);
    accessStore.setLoginExpired(false);

    userStore.setUserInfo(null);
    sessionStore.resetSessionState();

    clearPasswordReminderDismissals();
    clearDictCache();
    useTenantStore().resetLocalTenant();
    void notifyLocaleContextChanged('logout');

    tabbarStore.tabs = tabbarStore.tabs.filter((tab) =>
      Boolean(tab.meta?.affixTab),
    );
    tabbarStore.cachedRoutes.clear();
    void tabbarStore.updateCacheTabs();
    routeResetter?.();
  }

  /**
   * 从 `/admin/auth/info` 拉取最新身份摘要、角色与细粒度权限并校准多租户上下文。
   */
  async function fetchUserInfo(): Promise<AdminProfileVO> {
    const syncedProfile = await sessionStore.refreshProfile();
    useTenantStore().initForUser(syncedProfile);
    return syncedProfile;
  }

  /**
   * 提交管理端登录：
   * 命中二阶段 MFA 挑战（`mfaRequired=true`）时不写入 `accessToken` 亦不拉取 `/admin/auth/info`；
   * 强制首绑完成并返回 `mfaRecoveryCodes` 时签发 `accessToken` 供恢复码确认后延迟水合；
   * 其余常规登录签发裸 `satoken-admin` 令牌后立即拉取 `/admin/auth/info`，若失败则回滚局部会话。
   */
  async function login(
    payload: AdminLoginRequest,
  ): Promise<AdminLoginAttemptResult> {
    loginLoading.value = true;
    let tokenIssued = false;
    try {
      const session = await loginApi(payload);
      resetSessionExpiredCooldown();

      if (session.mfaRequired) {
        return {
          challengeRequired: true,
          session,
        };
      }

      const tokenValue = session.tokenValue?.trim();
      if (!tokenValue) {
        throw new Error('服务端未返回有效的管理端访问令牌');
      }

      const effectiveTenantId = session.tenantId?.trim() || DEFAULT_TENANT_ID;
      sessionStore.inferTenantEnabledFromId(effectiveTenantId);
      useTenantStore().recordLoginTenant(effectiveTenantId, session.tenantName);

      clearPasswordReminderDismissals();
      accessStore.setAccessToken(tokenValue);
      tokenIssued = true;

      const hasRecoveryCodes =
        Array.isArray(session.mfaRecoveryCodes) &&
        session.mfaRecoveryCodes.some((item) => Boolean(item?.trim()));
      if (hasRecoveryCodes) {
        return {
          challengeRequired: false,
          session,
        };
      }

      const profile = await fetchUserInfo();
      void notifyLocaleContextChanged('login');
      return {
        challengeRequired: false,
        profile,
        session,
      };
    } catch (error) {
      if (tokenIssued) {
        clearLocalSession();
      }
      throw error;
    } finally {
      loginLoading.value = false;
    }
  }

  /**
   * 注销登录态并安全重定向至登录页（已在登录页时绝不拼接嵌套 `?redirect=`）。
   */
  async function logout(options?: {
    redirect?: string;
    remote?: boolean;
    router?: Router;
  }): Promise<void> {
    if (options?.remote !== false && accessStore.accessToken) {
      try {
        await logoutApi();
      } catch {
        // 服务端会话过期或网络故障时仍必须清理本地会话
      }
    }

    clearLocalSession();

    const targetRouter = options?.router ?? registeredRouter;
    if (!targetRouter) {
      return;
    }

    const currentRoute = targetRouter.currentRoute.value;
    const alreadyOnLogin =
      currentRoute.path === LOGIN_PATH || currentRoute.path === '/login';
    const query = alreadyOnLogin
      ? {}
      : buildLoginRedirectQuery(
          options?.redirect ?? currentRoute.fullPath,
          preferences.app.defaultHomePath,
        );

    await targetRouter.replace({
      path: LOGIN_PATH,
      query,
    });
  }

  /**
   * 局部刷新个人中心已变更的昵称与头像摘要，同步驱动顶栏用户区与页签展示更新。
   */
  function updateUserSummary(patch: {
    avatar?: null | string;
    nickname?: string;
  }): void {
    sessionStore.updateUserSummary(patch);
  }

  function $reset(): void {
    clearLocalSession();
    loginLoading.value = false;
  }

  return {
    $reset,
    clearLocalSession,
    enabledExtensions,
    enabledGrantTypes,
    fetchUserInfo,
    hasAccessibleMenus,
    hasExtension,
    hasLoginExtension,
    hasPermission,
    hasRole,
    isAuthenticated,
    isInitialized,
    login,
    loginConfig,
    loginExtensions,
    loginLoading,
    logout,
    passwordNeedsChange,
    permissions,
    profile,
    roles,
    setHasAccessibleMenus,
    setLoginConfig,
    setTenantEnabled,
    tenantEnabled,
    tenantEnabledKnown,
    updateUserSummary,
  };
});
