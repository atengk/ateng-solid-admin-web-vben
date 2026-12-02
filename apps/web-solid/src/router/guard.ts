import type { Router } from 'vue-router';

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
        if (authStore.isInitialized && !authStore.hasAccessibleMenus) {
          return FORBIDDEN_PATH;
        }
        return (
          sanitizeRedirectTarget(to.query?.redirect) ??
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

    // 3. 已完成初始化时，零菜单账号始终锁死在 /403（对 /403 本身直接放行杜绝死循环）
    if (accessStore.isAccessChecked) {
      if (!authStore.hasAccessibleMenus) {
        return to.path === FORBIDDEN_PATH
          ? true
          : { path: FORBIDDEN_PATH, replace: true };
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

      if (!authStore.hasAccessibleMenus) {
        return to.path === FORBIDDEN_PATH
          ? true
          : { path: FORBIDDEN_PATH, replace: true };
      }

      const targetFullPath = resolvePostInitPath({
        fromRedirectQuery: from.query?.redirect,
        homePath: userStore.userInfo?.homePath,
        toFullPath: to.fullPath,
        toPath: to.path,
      });

      return {
        ...router.resolve(targetFullPath),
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
