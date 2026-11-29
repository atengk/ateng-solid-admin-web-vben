import type { Router } from 'vue-router';

import type { AdminLoginRequest, AdminProfileVO } from '#/api';

import { computed, ref } from 'vue';

import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';
import { useAccessStore, useTabbarStore, useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import {
  DEFAULT_TENANT_ID,
  getAuthInfoApi,
  loginApi,
  logoutApi,
  resetSessionExpiredCooldown,
} from '#/api';
import { buildLoginRedirectQuery } from '#/router/redirect';

import { useTenantStore } from './tenant';

/**
 * 管理端认证会话、身份摘要与多租户开关状态仓库（对齐后端 `/admin/auth/**` 协议）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const PASSWORD_REMINDER_DISMISS_PREFIX =
  'solid-vben-pwd-reminder-dismissed:';
export const TENANT_ENABLED_STORAGE_KEY = 'solid-vben-tenant-enabled';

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

function readStoredTenantEnabledState(): { known: boolean; value: boolean } {
  if (typeof localStorage === 'undefined') {
    return { known: false, value: false };
  }
  try {
    const raw = localStorage.getItem(TENANT_ENABLED_STORAGE_KEY);
    if (raw === 'true' || raw === 'false') {
      return { known: true, value: raw === 'true' };
    }
    return { known: false, value: false };
  } catch {
    return { known: false, value: false };
  }
}

function writeStoredTenantEnabled(enabled: boolean): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(TENANT_ENABLED_STORAGE_KEY, String(enabled));
  } catch {
    // 存储空间受限或无权限时静默忽略
  }
}

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const tabbarStore = useTabbarStore();

  const storedTenantState = readStoredTenantEnabledState();
  const profile = ref<AdminProfileVO | null>(null);
  const tenantEnabled = ref<boolean>(storedTenantState.value);
  const tenantEnabledKnown = ref<boolean>(storedTenantState.known);
  const loginLoading = ref<boolean>(false);
  const isInitialized = ref<boolean>(false);
  const hasAccessibleMenus = ref<boolean>(true);

  const isAuthenticated = computed<boolean>(() =>
    Boolean(accessStore.accessToken),
  );
  const passwordNeedsChange = computed<boolean>(() =>
    Boolean(profile.value?.passwordNeedsChange),
  );
  const roles = computed<string[]>(() => userStore.userRoles);
  const permissions = computed<string[]>(() => accessStore.accessCodes);

  function setTenantEnabled(enabled: boolean): void {
    tenantEnabled.value = enabled;
    tenantEnabledKnown.value = true;
    writeStoredTenantEnabled(enabled);
  }

  function setHasAccessibleMenus(accessible: boolean): void {
    hasAccessibleMenus.value = accessible;
  }

  function inferTenantEnabledFromId(tenantId?: null | string): void {
    if (tenantId && tenantId !== DEFAULT_TENANT_ID && !tenantEnabled.value) {
      setTenantEnabled(true);
    }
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
    profile.value = null;
    isInitialized.value = false;
    hasAccessibleMenus.value = true;

    clearPasswordReminderDismissals();
    useTenantStore().resetLocalTenant();

    tabbarStore.tabs = tabbarStore.tabs.filter((tab) =>
      Boolean(tab.meta?.affixTab),
    );
    void tabbarStore.updateCacheTabs();
    routeResetter?.();
  }

  /**
   * 从 `/admin/auth/info` 拉取最新身份摘要、角色与细粒度权限并校准多租户上下文。
   */
  async function fetchUserInfo(): Promise<AdminProfileVO> {
    const info = await getAuthInfoApi();
    const roleList = info.roles ?? [];
    const permissionList = info.permissions ?? [];

    if (typeof info.tenantEnabled === 'boolean') {
      setTenantEnabled(info.tenantEnabled);
    } else {
      inferTenantEnabledFromId(info.tenantId);
    }

    profile.value = {
      ...info,
      permissions: permissionList,
      roles: roleList,
    };

    accessStore.setAccessCodes(permissionList);
    userStore.setUserInfo({
      avatar: info.avatar ?? '',
      homePath: preferences.app.defaultHomePath,
      realName: info.nickname || info.username,
      roles: roleList,
      userId: info.userId,
      username: info.username,
    });

    useTenantStore().initForUser(profile.value);
    isInitialized.value = true;
    return profile.value;
  }

  /**
   * 提交管理端登录：签发裸 `satoken-admin` 令牌后立即拉取 `/admin/auth/info` 完整同步权限与租户上下文；
   * 若身份拉取失败则回滚局部会话，防止登录页残留半登录态令牌。
   */
  async function login(payload: AdminLoginRequest): Promise<AdminProfileVO> {
    loginLoading.value = true;
    let tokenIssued = false;
    try {
      const session = await loginApi(payload);
      resetSessionExpiredCooldown();

      const effectiveTenantId = session.tenantId?.trim() || DEFAULT_TENANT_ID;
      inferTenantEnabledFromId(effectiveTenantId);
      useTenantStore().recordLoginTenant(effectiveTenantId, session.tenantName);

      clearPasswordReminderDismissals();
      accessStore.setAccessToken(session.tokenValue);
      tokenIssued = true;

      return await fetchUserInfo();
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

  function $reset(): void {
    clearLocalSession();
    loginLoading.value = false;
  }

  return {
    $reset,
    clearLocalSession,
    fetchUserInfo,
    hasAccessibleMenus,
    isAuthenticated,
    isInitialized,
    login,
    loginLoading,
    logout,
    passwordNeedsChange,
    permissions,
    profile,
    roles,
    setHasAccessibleMenus,
    setTenantEnabled,
    tenantEnabled,
    tenantEnabledKnown,
  };
});
