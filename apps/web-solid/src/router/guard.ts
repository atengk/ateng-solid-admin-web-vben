import type { RouteMeta, Router } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';
import { startProgress, stopProgress } from '@vben/utils';

import { isInvalidTenantSwitchError } from '#/api';
import {
  buildLoginRedirectQuery,
  sanitizeRedirectTarget,
} from '#/router/redirect';
import { accessRoutes } from '#/router/routes';
import { useAuthStore, useTenantStore } from '#/store';

import { generateAccess } from './access';

const FORBIDDEN_PATH = '/403';
const LOGIN_ALIAS_PATH = '/login';

function hasRouteRoleAccess(
  meta:
    | undefined
    | { authority?: readonly string[]; roles?: readonly string[] },
  authStore: ReturnType<typeof useAuthStore>,
): boolean {
  if (
    Array.isArray(meta?.roles) &&
    meta.roles.length > 0 &&
    !authStore.hasRole([...meta.roles], 'any')
  ) {
    return false;
  }
  if (
    Array.isArray(meta?.authority) &&
    meta.authority.length > 0 &&
    !authStore.hasRole([...meta.authority], 'any')
  ) {
    return false;
  }
  return true;
}

function isZeroMenuAllowedRoute(target: {
  matched?: readonly { meta?: RouteMeta }[];
  meta?: RouteMeta;
  name?: unknown;
  path: string;
}): boolean {
  if (target.name === 'FallbackNotFound') {
    return false;
  }
  return (
    target.path === FORBIDDEN_PATH ||
    target.path === '/profile' ||
    target.meta?.allowZeroMenuAuth === true ||
    Boolean(
      target.matched?.some((item) => item.meta?.allowZeroMenuAuth === true),
    )
  );
}

function resolvePostInitPath(options: {
  fromRedirectQuery: unknown;
  homePath?: string;
  toFullPath: string;
  toPath: string;
}): string {
  const safeFromRedirect = sanitizeRedirectTarget(options.fromRedirectQuery);
  if (safeFromRedirect && options.toPath === preferences.app.defaultHomePath) {
    return safeFromRedirect;
  }
  if (options.toPath === LOGIN_PATH || options.toPath === LOGIN_ALIAS_PATH) {
    return options.homePath || preferences.app.defaultHomePath;
  }
  return options.toFullPath;
}

function setupCommonGuard(router: Router) {
  const loadedPaths = new Set<string>();

  router.beforeEach((to) => {
    to.meta.loaded = loadedPaths.has(to.path);

    if (!to.meta.loaded && preferences.transition.progress) {
      void startProgress();
    }
    return true;
  });

  router.afterEach((to) => {
    loadedPaths.add(to.path);

    if (preferences.transition.progress) {
      void stopProgress();
    }
  });
}

function setupAccessGuard(router: Router) {
  router.beforeEach(async (to, from) => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();

    // 1. 仅放行显式声明 ignoreAccess 的匿名路由（严禁放行 coreRouteNames，防止工作台裸奔）
    if (to.meta?.ignoreAccess) {
      const isLoginTarget =
        to.path === LOGIN_PATH || to.path === LOGIN_ALIAS_PATH;
      if (isLoginTarget && accessStore.accessToken) {
        const safeRedirect = sanitizeRedirectTarget(to.query?.redirect);
        if (authStore.isInitialized && !authStore.hasAccessibleMenus) {
          if (
            safeRedirect &&
            (!accessStore.isAccessChecked ||
              isZeroMenuAllowedRoute(router.resolve(safeRedirect)))
          ) {
            return safeRedirect;
          }
          return FORBIDDEN_PATH;
        }
        return (
          safeRedirect ??
          userStore.userInfo?.homePath ??
          preferences.app.defaultHomePath
        );
      }
      return true;
    }

    // 2. 未持有会话令牌 ➔ 携带经过白名单校验的回跳地址重导向登录页
    if (!accessStore.accessToken) {
      return {
        path: LOGIN_PATH,
        query: buildLoginRedirectQuery(
          to.fullPath,
          preferences.app.defaultHomePath,
        ),
        replace: true,
      };
    }

    // 3. 已完成初始化时，零菜单账号仅放行显式声明 allowZeroMenuAuth 的认证豁免页面（/profile、/sso/consent）及 /403，其余一律锁死至 /403
    if (accessStore.isAccessChecked) {
      if (!authStore.hasAccessibleMenus) {
        if (!isZeroMenuAllowedRoute(to)) {
          return { path: FORBIDDEN_PATH, replace: true };
        }
        if (
          to.path !== FORBIDDEN_PATH &&
          !hasRouteRoleAccess(to.meta, authStore)
        ) {
          return { path: FORBIDDEN_PATH, replace: true };
        }
        return true;
      }
      if (
        to.path !== FORBIDDEN_PATH &&
        !hasRouteRoleAccess(to.meta, authStore)
      ) {
        return { path: FORBIDDEN_PATH, replace: true };
      }
      return true;
    }

    // 4. 首次会话初始化（拉取身份摘要 + 动态菜单），支持 `100002` 目标租户失效时单次安全回退重试
    tenantStore.setGuardInitializationActive(true);
    try {
      const initializeAccess = async (forceRefreshUser: boolean) => {
        if (
          forceRefreshUser ||
          !authStore.isInitialized ||
          !userStore.userInfo
        ) {
          await authStore.fetchUserInfo();
        }
        return await generateAccess({
          roles: userStore.userRoles ?? [],
          router,
          routes: accessRoutes,
        });
      };

      let accessResult: Awaited<ReturnType<typeof generateAccess>>;
      try {
        accessResult = await initializeAccess(false);
      } catch (error) {
        if (!isInvalidTenantSwitchError(error)) {
          throw error;
        }
        tenantStore.recoverToDefaultTenant();
        accessResult = await initializeAccess(true);
      }

      accessStore.setAccessMenus(accessResult.accessibleMenus);
      accessStore.setAccessRoutes(accessResult.accessibleRoutes);
      accessStore.setIsAccessChecked(true);

      if (tenantStore.isSuperAdminTenantSwitchAllowed) {
        void tenantStore.loadTenantOptions().catch(() => undefined);
      }

      const targetFullPath = resolvePostInitPath({
        fromRedirectQuery: from.query?.redirect,
        homePath: userStore.userInfo?.homePath,
        toFullPath: to.fullPath,
        toPath: to.path,
      });

      const resolvedTarget = router.resolve(targetFullPath);

      if (!authStore.hasAccessibleMenus) {
        if (!isZeroMenuAllowedRoute(resolvedTarget)) {
          return to.path === FORBIDDEN_PATH
            ? true
            : { path: FORBIDDEN_PATH, replace: true };
        }
        if (
          resolvedTarget.path !== FORBIDDEN_PATH &&
          !hasRouteRoleAccess(resolvedTarget.meta, authStore)
        ) {
          return { path: FORBIDDEN_PATH, replace: true };
        }
        return {
          ...resolvedTarget,
          replace: true,
        };
      }

      if (
        resolvedTarget.path !== FORBIDDEN_PATH &&
        !hasRouteRoleAccess(resolvedTarget.meta, authStore)
      ) {
        return { path: FORBIDDEN_PATH, replace: true };
      }

      return {
        ...resolvedTarget,
        replace: true,
      };
    } catch {
      accessStore.setIsAccessChecked(false);
      if (!accessStore.accessToken) {
        return {
          path: LOGIN_PATH,
          query: buildLoginRedirectQuery(
            to.fullPath,
            preferences.app.defaultHomePath,
          ),
          replace: true,
        };
      }
      if (from.matched.length === 0) {
        authStore.setHasAccessibleMenus(false);
        return to.path === FORBIDDEN_PATH
          ? true
          : { path: FORBIDDEN_PATH, replace: true };
      }
      return false;
    } finally {
      tenantStore.setGuardInitializationActive(false);
    }
  });
}

/**
 * 装配管理端通用进度条与身份认证/动态路由访问守卫。
 *
 * @param router 应用路由实例
 */
function createRouterGuard(router: Router) {
  setupCommonGuard(router);
  setupAccessGuard(router);
}

export { createRouterGuard };
