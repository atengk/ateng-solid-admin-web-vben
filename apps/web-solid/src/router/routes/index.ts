import type { RouteRecordRaw } from 'vue-router';

import { mergeRouteModules, traverseTreeValues } from '@vben/utils';

import { solidSlotRegistry } from '#/extensions/registry';

import { coreRoutes, fallbackNotFoundRoute } from './core';

const dynamicRouteFiles = import.meta.glob('./modules/**/*.ts', {
  eager: true,
});

// 有需要可以自行打开注释，并创建文件夹
// const externalRouteFiles = import.meta.glob('./external/**/*.ts', { eager: true });
// const staticRouteFiles = import.meta.glob('./static/**/*.ts', { eager: true });

/** 动态路由 */
const dynamicRoutes: RouteRecordRaw[] = mergeRouteModules(dynamicRouteFiles);

/** 外部路由列表，访问这些页面可以不需要Layout，可能用于内嵌在别的系统(不会显示在菜单中) */
// const externalRoutes: RouteRecordRaw[] = mergeRouteModules(externalRouteFiles);
// const staticRoutes: RouteRecordRaw[] = mergeRouteModules(staticRouteFiles);
const staticRoutes: RouteRecordRaw[] = [];
const externalRoutes: RouteRecordRaw[] = [];

/** 基本路由列表，这些路由不需要进入权限拦截 */
const coreRouteNames = traverseTreeValues(coreRoutes, (route) => route.name);
const reservedPublicRouteNames = new Set<unknown>([
  ...coreRouteNames,
  'FallbackNotFound',
  'FallbackNotFoundLayout',
]);

const extensionPublicRoutes = solidSlotRegistry
  .getPublicRoutes()
  .filter((route) => {
    if (!route.name || reservedPublicRouteNames.has(route.name)) {
      const extId =
        typeof route.meta?.extensionId === 'string'
          ? route.meta.extensionId
          : 'unknown';
      console.warn(
        `[extension:${extId}] skipped public route "${String(route.name ?? '')}" colliding with core route`,
      );
      return false;
    }
    return true;
  });

/** 路由列表，由基本路由、外部路由、扩展公开路由和404兜底路由组成
 *  无需走权限验证（会一直显示在菜单中） */
const routes: RouteRecordRaw[] = [
  ...coreRoutes,
  ...externalRoutes,
  ...extensionPublicRoutes,
  fallbackNotFoundRoute,
];

/** 有权限校验的路由列表，包含动态路由和静态路由 */
const accessRoutes = [...dynamicRoutes, ...staticRoutes];
export { accessRoutes, coreRouteNames, routes };
