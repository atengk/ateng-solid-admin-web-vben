import type { Router } from 'vue-router';

import type { AdminProfileVO, RouteMenuVO, TenantOptionVO } from '#/api';

import { computed, ref } from 'vue';

import { SUPER_ADMIN_ROLE } from '@vben/access';
import { preferences } from '@vben/preferences';
import { useAccessStore, useTabbarStore, useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import {
  awaitAllSettledRequests,
  DEFAULT_TENANT_ID,
  getAuthRoutesApi,
  getTenantOptionsApi,
  isInvalidTenantSwitchError,
} from '#/api';
import { notifyLocaleContextChanged } from '#/locales';
import { clearDictCache } from '#/utils';

import { useAuthSessionStore } from './auth-session';

/**
 * 多租户运行时上下文 Store（维护归属租户、工作租户、超管跨租户 7 步强时序切换及 `100002` 单飞安全回退）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const ACTIVE_TENANT_STORAGE_KEY = 'solid-vben-active-tenant-id';
export const DEFAULT_TENANT_NAME = '平台默认租户';

const STATIC_ACCESSIBLE_PATHS = new Set<string>([
  '/403',
  '/404',
  '/auth/login',
  '/dashboard',
  '/login',
  '/profile',
]);

/**
 * 动态路由重载控制器（由 `bootstrap.ts` 注入，解耦 `store <-> router` 循环依赖）。
 */
export interface TenantRouteController {
  reloadAccessRoutes: (
    router: Router,
    preloadedMenus?: RouteMenuVO[],
  ) => Promise<unknown>;
  resetDynamicRoutes: (router: Router) => void;
}

let routeController: null | TenantRouteController = null;

/**
 * 注册跨租户切换阶段使用的动态路由卸载与重载控制器。
 */
export function registerTenantRouteController(
  controller: TenantRouteController,
): void {
  routeController = controller;
}

function readStoredActiveTenantId(): string {
  if (typeof localStorage === 'undefined') {
    return DEFAULT_TENANT_ID;
  }
  try {
    const raw = localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY)?.trim();
    return raw || DEFAULT_TENANT_ID;
  } catch {
    return DEFAULT_TENANT_ID;
  }
}

function writeStoredActiveTenantId(tenantId: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(
      ACTIVE_TENANT_STORAGE_KEY,
      tenantId || DEFAULT_TENANT_ID,
    );
  } catch {
    // 存储空间受限或无权限时静默忽略
  }
}

export const useTenantStore = defineStore('solid-tenant', () => {
  const accessStore = useAccessStore();
  const tabbarStore = useTabbarStore();
  const sessionStore = useAuthSessionStore();

  const ownerTenantId = ref<string>(DEFAULT_TENANT_ID);
  const activeTenantId = ref<string>(readStoredActiveTenantId());
  const activeTenantName = ref<string>(DEFAULT_TENANT_NAME);
  const tenantOptions = ref<TenantOptionVO[]>([]);
  const switching = ref<boolean>(false);
  const guardInitDepth = ref<boolean[]>([]);
  let stateEpoch = 0;
  let recoveryPromise: null | Promise<void> = null;
  let tenantOptionsPromise: null | Promise<TenantOptionVO[]> = null;

  const isGuardInitializing = computed<boolean>(
    () => guardInitDepth.value.length > 0,
  );

  const isSuperAdminTenantSwitchAllowed = computed<boolean>(() => {
    const userStore = useUserStore();
    return (
      sessionStore.tenantEnabled &&
      ownerTenantId.value === DEFAULT_TENANT_ID &&
      userStore.userRoles.includes(SUPER_ADMIN_ROLE)
    );
  });

  const isObservingTenant = computed<boolean>(
    () =>
      isSuperAdminTenantSwitchAllowed.value &&
      activeTenantId.value !== DEFAULT_TENANT_ID,
  );

  function resolveOptionName(
    tenantId: string,
    fallback?: null | string,
  ): string {
    if (tenantId === DEFAULT_TENANT_ID) {
      return fallback?.trim() || DEFAULT_TENANT_NAME;
    }
    const matched = tenantOptions.value.find((item) => item.id === tenantId);
    return fallback?.trim() || matched?.tenantName || `租户 #${tenantId}`;
  }

  function setActiveTenant(tenantId: string, tenantName?: null | string): void {
    const normalizedId = tenantId.trim() || DEFAULT_TENANT_ID;
    activeTenantId.value = normalizedId;
    activeTenantName.value = resolveOptionName(normalizedId, tenantName);
    writeStoredActiveTenantId(normalizedId);
  }

  function pruneUnreachableTabs(router: Router): void {
    const activeRoles = new Set(useUserStore().userRoles);
    tabbarStore.tabs = tabbarStore.tabs.filter((tab) => {
      if (STATIC_ACCESSIBLE_PATHS.has(tab.path)) {
        return true;
      }
      const resolved = router.resolve(tab.path);
      if (
        resolved.name === 'FallbackNotFound' ||
        resolved.name === 'Forbidden'
      ) {
        return false;
      }
      const requiredRoles = resolved.meta?.roles;
      if (Array.isArray(requiredRoles) && requiredRoles.length > 0) {
        return requiredRoles.some((role) => activeRoles.has(role));
      }
      return true;
    });
  }

  /**
   * 跨租户视角切换前 5 步公共原语：
   * 1) 更新并持久化 `X-Tenant-Id`；
   * 2) 清空全部动态字典缓存；
   * 3) 关闭全部非固定页签并重置页签缓存；
   * 4) 卸载旧动态路由并清空权限菜单检查标记；
   * 5) 并发等待 `/admin/auth/info` 与 `/admin/auth/routes` 全量结算后再原子装配新视角路由。
   */
  async function applyTenantResetAndReload(
    nextTenantId: string,
    router?: Router,
  ): Promise<AdminProfileVO> {
    const startEpoch = stateEpoch;

    // 1. 更新并持久化 X-Tenant-Id 与临时租户展示名称
    setActiveTenant(nextTenantId, resolveOptionName(nextTenantId));

    // 2. 清空全部动态字典与选项缓存
    clearDictCache();

    // 3. 清理全部非 affixTab 页签与 KeepAlive 缓存页签（OpenAPI 文档页签跨租户切换保留，交由 pruneUnreachableTabs 校准）
    tabbarStore.tabs = tabbarStore.tabs.filter(
      (tab) =>
        Boolean(tab.meta?.affixTab) || tab.meta?.extensionId === 'openapi',
    );
    tabbarStore.cachedRoutes.clear();
    await tabbarStore.updateCacheTabs();

    // 4. 卸载已注册动态路由并重置 isAccessChecked
    if (router) {
      routeController?.resetDynamicRoutes(router);
    }
    accessStore.setAccessMenus([]);
    accessStore.setAccessRoutes([]);
    accessStore.setIsAccessChecked(false);

    // 5. 并发等待用户身份摘要与动态菜单列表全量结算，再原子更新角色与装配路由
    const [profile, rawMenus] = await awaitAllSettledRequests([
      sessionStore.refreshProfile(),
      getAuthRoutesApi(),
    ]);
    if (stateEpoch !== startEpoch || !sessionStore.isAuthenticated) {
      throw new Error('会话已注销或已过时，中止装配跨租户路由');
    }

    initForUser(profile);
    if (router && routeController) {
      await routeController.reloadAccessRoutes(router, rawMenus);
      pruneUnreachableTabs(router);
    }
    return profile;
  }

  function resolveFallbackNameFromProfile(
    profile: AdminProfileVO,
    targetTenantId: string,
  ): string | undefined {
    const profileTenantId = profile.tenantId?.trim() || DEFAULT_TENANT_ID;
    if (profileTenantId === targetTenantId && profile.tenantName?.trim()) {
      return profile.tenantName.trim();
    }
    return undefined;
  }

  async function ensureValidPostSwitchLocation(router?: Router): Promise<void> {
    if (!router) {
      return;
    }
    const currentRoute = router.currentRoute.value;
    const currentPath = currentRoute.path;
    if (!sessionStore.hasAccessibleMenus) {
      const resolvedCurrent = router.resolve(currentRoute.fullPath);
      const isZeroMenuExempt =
        resolvedCurrent.name !== 'FallbackNotFound' &&
        (currentPath === '/profile' ||
          resolvedCurrent.meta?.allowZeroMenuAuth === true ||
          resolvedCurrent.matched?.some(
            (record) => record.meta?.allowZeroMenuAuth === true,
          ));
      if (currentPath !== '/403' && !isZeroMenuExempt) {
        await router.replace('/403');
      }
      return;
    }
    if (!STATIC_ACCESSIBLE_PATHS.has(currentPath)) {
      const resolved = router.resolve(currentPath);
      const userRoles = useUserStore().userRoles;
      const requiredRoles = resolved.meta?.roles;
      const roleDenied =
        Array.isArray(requiredRoles) &&
        requiredRoles.length > 0 &&
        !requiredRoles.some((role) => userRoles.includes(role));
      if (
        resolved.name === 'FallbackNotFound' ||
        resolved.name === 'Forbidden' ||
        roleDenied
      ) {
        await router.replace(preferences.app.defaultHomePath);
        return;
      }
    }

    // 当前路由在新视角仍可达：按最新路由表补回 Tabbar 页签并刷新组件视图
    const freshLocation = router.resolve(currentRoute.fullPath);
    tabbarStore.addTab(freshLocation as never);
    await tabbarStore.updateCacheTabs();
    if (
      !STATIC_ACCESSIBLE_PATHS.has(currentPath) &&
      freshLocation.meta?.extensionId !== 'openapi'
    ) {
      await tabbarStore.refresh(router);
    }
  }

  /**
   * 登录成功阶段暂存当前归属与默认工作租户（具体越权与开关校准以 `/admin/auth/info` 为准）。
   */
  function recordLoginTenant(
    tenantId?: null | string,
    tenantName?: null | string,
  ): void {
    if (!sessionStore.tenantEnabled) {
      ownerTenantId.value = DEFAULT_TENANT_ID;
      setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
      return;
    }
    const normalizedOwner = tenantId?.trim() || DEFAULT_TENANT_ID;
    ownerTenantId.value = normalizedOwner;
    setActiveTenant(normalizedOwner, tenantName);
  }

  /**
   * 依据 `/admin/auth/info` 校准真实归属租户与工作视角权限边界。
   */
  function initForUser(profile: AdminProfileVO): void {
    if (!sessionStore.tenantEnabled) {
      ownerTenantId.value = DEFAULT_TENANT_ID;
      setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
      return;
    }

    const isSuper = (profile.roles ?? []).includes(SUPER_ADMIN_ROLE);
    if (isSuper) {
      ownerTenantId.value = DEFAULT_TENANT_ID;
      const stored = readStoredActiveTenantId();
      const targetId = stored || DEFAULT_TENANT_ID;
      const matchedName = resolveFallbackNameFromProfile(profile, targetId);
      setActiveTenant(targetId, matchedName);
      return;
    }

    const realOwner = profile.tenantId?.trim() || DEFAULT_TENANT_ID;
    ownerTenantId.value = realOwner;
    setActiveTenant(realOwner, profile.tenantName);
  }

  /**
   * 拉取平台超管可供切换的正常未过期租户列表；无切换权限时清空并保底返回空数组。
   */
  async function loadTenantOptions(): Promise<TenantOptionVO[]> {
    if (!isSuperAdminTenantSwitchAllowed.value) {
      tenantOptions.value = [];
      return [];
    }
    if (tenantOptionsPromise) {
      return tenantOptionsPromise;
    }

    const requestEpoch = stateEpoch;
    const requestTask = getTenantOptionsApi()
      .then((options) => {
        if (
          stateEpoch === requestEpoch &&
          tenantOptionsPromise === requestTask &&
          isSuperAdminTenantSwitchAllowed.value
        ) {
          tenantOptions.value = options;
          activeTenantName.value = resolveOptionName(activeTenantId.value);
        }
        return options;
      })
      .finally(() => {
        if (tenantOptionsPromise === requestTask) {
          tenantOptionsPromise = null;
        }
      });

    tenantOptionsPromise = requestTask;
    return requestTask;
  }

  /**
   * 本地清除当前租户状态回退平台默认租户 `'0'`，并递增代次隔离在途异步请求。
   */
  function resetLocalTenant(): void {
    stateEpoch += 1;
    recoveryPromise = null;
    tenantOptionsPromise = null;
    guardInitDepth.value = [];
    ownerTenantId.value = DEFAULT_TENANT_ID;
    tenantOptions.value = [];
    switching.value = false;
    setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
  }

  /**
   * 仅将当前工作租户本地复位至 `'0'`（供守卫并发初始化重试使用）。
   */
  function recoverToDefaultTenant(): void {
    setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
  }

  /**
   * 运行态遇 `100002`（目标租户不可用）时执行单飞平台回退至 `'0'` 并保活超管登录态。
   */
  async function recoverFromInvalidTenant(
    router?: Router,
    options?: { skipRedirect?: boolean },
  ): Promise<void> {
    if (recoveryPromise) {
      await recoveryPromise;
      return;
    }

    const ownsSwitchingLock = !switching.value;
    if (ownsSwitchingLock) {
      switching.value = true;
    }

    recoveryPromise = (async () => {
      const profile = await applyTenantResetAndReload(
        DEFAULT_TENANT_ID,
        router,
      );
      setActiveTenant(
        DEFAULT_TENANT_ID,
        resolveFallbackNameFromProfile(profile, DEFAULT_TENANT_ID),
      );
      void notifyLocaleContextChanged('tenant-switch');
      const shouldRedirect =
        !options?.skipRedirect &&
        guardInitDepth.value.length === 0 &&
        router &&
        router.currentRoute.value.path !== preferences.app.defaultHomePath;
      if (shouldRedirect) {
        await router.replace(preferences.app.defaultHomePath);
      }
    })();

    try {
      await recoveryPromise;
    } finally {
      recoveryPromise = null;
      if (ownsSwitchingLock) {
        switching.value = false;
      }
    }
  }

  /**
   * 响应全局 HTTP `100002` 拦截器回调：守卫初始化或切换锁期间不重复抢跳。
   */
  async function handleHttpInvalidTenantSwitch(router?: Router): Promise<void> {
    if (recoveryPromise) {
      await recoveryPromise;
      return;
    }
    if (switching.value || guardInitDepth.value.length > 0) {
      return;
    }
    await recoverFromInvalidTenant(router);
  }

  /**
   * 平台超管按严格 7 步强时序切换工作租户视角；关闭多租户或非超管账号一律拒绝返回 `false`。
   */
  async function switchTenant(
    targetTenantId: string,
    router?: Router,
  ): Promise<boolean> {
    if (!isSuperAdminTenantSwitchAllowed.value) {
      if (activeTenantId.value !== ownerTenantId.value) {
        setActiveTenant(ownerTenantId.value, activeTenantName.value);
      }
      return false;
    }
    if (switching.value) {
      return false;
    }

    const nextTenantId = targetTenantId.trim() || DEFAULT_TENANT_ID;
    const previousTenantId = activeTenantId.value || DEFAULT_TENANT_ID;
    const previousTenantName = activeTenantName.value;
    switching.value = true;

    try {
      const profile = await applyTenantResetAndReload(nextTenantId, router);

      // 6. 校验当前所在路由在目标租户视角下是否仍然可达
      await ensureValidPostSwitchLocation(router);

      // 7. 刷新目标租户展示名称并通知语言包上下文刷新
      setActiveTenant(
        nextTenantId,
        resolveFallbackNameFromProfile(profile, nextTenantId),
      );
      void notifyLocaleContextChanged('tenant-switch');
      return true;
    } catch (error) {
      if (!sessionStore.isAuthenticated) {
        setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
        throw error;
      }

      if (isInvalidTenantSwitchError(error)) {
        await recoverFromInvalidTenant(router);
        return false;
      }

      try {
        const rollbackProfile = await applyTenantResetAndReload(
          previousTenantId,
          router,
        );
        setActiveTenant(
          previousTenantId,
          resolveFallbackNameFromProfile(rollbackProfile, previousTenantId) ??
            previousTenantName,
        );
      } catch {
        accessStore.setIsAccessChecked(false);
        if (sessionStore.isAuthenticated) {
          setActiveTenant(previousTenantId, previousTenantName);
        } else {
          setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
        }
      }
      throw error;
    } finally {
      switching.value = false;
    }
  }

  /**
   * 平台超管一键切回平台默认租户（`'0'`）。
   */
  async function resetToPlatform(router?: Router): Promise<boolean> {
    return await switchTenant(DEFAULT_TENANT_ID, router);
  }

  /**
   * 标记路由守卫是否正在执行首次会话初始化（避免并发 `100002` 时与全局回调竞态）。
   */
  function setGuardInitializationActive(active: boolean): void {
    if (active) {
      guardInitDepth.value.push(true);
    } else if (guardInitDepth.value.length > 0) {
      guardInitDepth.value.pop();
    }
  }

  return {
    activeTenantId,
    activeTenantName,
    handleHttpInvalidTenantSwitch,
    initForUser,
    isGuardInitializing,
    isObservingTenant,
    isSuperAdminTenantSwitchAllowed,
    loadTenantOptions,
    ownerTenantId,
    recordLoginTenant,
    recoverFromInvalidTenant,
    recoverToDefaultTenant,
    resetLocalTenant,
    resetToPlatform,
    setGuardInitializationActive,
    switching,
    switchTenant,
    tenantOptions,
  };
});
