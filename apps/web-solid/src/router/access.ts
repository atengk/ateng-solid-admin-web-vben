import type { RouteMeta, Router } from 'vue-router';

import type {
  ComponentRecordType,
  GenerateMenuAndRoutesOptions,
  MenuRecordRaw,
  RouteRecordStringComponent,
} from '@vben/types';

import type { RouteMenuVO } from '#/api';

import { generateAccessible } from '@vben/access';
import { preferences } from '@vben/preferences';
import { useAccessStore, useTabbarStore, useUserStore } from '@vben/stores';

import { awaitAllSettledRequests, getAuthRoutesApi } from '#/api';
import { solidSlotRegistry } from '#/extensions/registry';
import {
  getRuntimePageMap,
  normalizeViewComponentPath,
} from '#/extensions/view-resolver';
import { BasicLayout, IFrameView } from '#/layouts';
import { $t } from '#/locales';
import { accessRoutes, coreRouteNames } from '#/router/routes';
import { useAuthStore } from '#/store';
import { resolveVbenMenuIcon } from '#/utils';

import { resetDynamicRoutes } from './reset';

/**
 * `/admin/auth/routes` 动态菜单路由适配器，实现 `RouteMenuVO[] -> Vben` 路由转换、
 * 双向菜单图标解析、目录重定向自愈、零菜单判定及旧动态路由重建能力。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const COMING_SOON_COMPONENT = '/_core/fallback/coming-soon';

const HTTP_URL_PATTERN = /^https?:\/\//i;
const forbiddenComponent = () => import('#/views/_core/fallback/forbidden.vue');
const RESERVED_CORE_ROUTE_NAMES = new Set<unknown>([
  ...coreRouteNames,
  'FallbackNotFound',
  'FallbackNotFoundLayout',
]);

function normalizeComponentPath(rawPath: string): string {
  return normalizeViewComponentPath(rawPath);
}

function removeExtensionProtectedRoutes(routerInstance: Router): void {
  for (const record of routerInstance.getRoutes()) {
    if (
      record.name &&
      record.meta?.extensionId &&
      !record.meta?.extensionPublic &&
      routerInstance.hasRoute(record.name)
    ) {
      routerInstance.removeRoute(record.name);
    }
  }
}

function collectNonExtensionRouteNames(routerInstance: Router): Set<unknown> {
  const names = new Set<unknown>(RESERVED_CORE_ROUTE_NAMES);
  for (const record of routerInstance.getRoutes()) {
    if (record.name && !record.meta?.extensionId) {
      names.add(record.name);
    }
  }
  return names;
}

function hasProtectedNameCollision(
  route: { children?: unknown[]; name?: unknown },
  forbiddenNames: ReadonlySet<unknown>,
): boolean {
  if (!route.name || forbiddenNames.has(route.name)) {
    return true;
  }
  if (!Array.isArray(route.children)) {
    return false;
  }
  return route.children.some((child) =>
    hasProtectedNameCollision(
      child as { children?: unknown[]; name?: unknown },
      forbiddenNames,
    ),
  );
}

function mountExtensionProtectedRoutes(
  routerInstance: Router,
  enabledExtensions: readonly string[],
  options?: { zeroMenuOnly?: boolean },
): void {
  const protectedRoutes = solidSlotRegistry.getProtectedRoutes(
    enabledExtensions,
    options,
  );
  const nonExtensionRouteNames = collectNonExtensionRouteNames(routerInstance);
  for (const route of protectedRoutes) {
    if (hasProtectedNameCollision(route, nonExtensionRouteNames)) {
      const extId =
        typeof route.meta?.extensionId === 'string'
          ? route.meta.extensionId
          : 'unknown';
      console.warn(
        `[extension:${extId}] skipped protected route "${String(route.name ?? '')}" colliding with core route`,
      );
      continue;
    }
    if (route.name && routerInstance.hasRoute(route.name)) {
      routerInstance.removeRoute(route.name);
    }
    if (!route.meta?.noBasicLayout && routerInstance.hasRoute('Root')) {
      routerInstance.addRoute('Root', route);
    } else {
      routerInstance.addRoute(route);
    }
  }
}

function isZeroMenuExemptRoute(target: {
  matched?: readonly { meta?: RouteMeta }[];
  meta?: RouteMeta;
  name?: unknown;
  path: string;
}): boolean {
  if (target.name === 'FallbackNotFound') {
    return false;
  }
  return (
    target.path === '/profile' ||
    target.meta?.allowZeroMenuAuth === true ||
    Boolean(
      target.matched?.some((item) => item.meta?.allowZeroMenuAuth === true),
    )
  );
}

function buildKnownPageKeys(pageMap: ComponentRecordType): Set<string> {
  const keys = new Set<string>();
  for (const key of Object.keys(pageMap)) {
    keys.add(normalizeComponentPath(key));
  }
  return keys;
}

function resolvePageComponent(
  rawComponent: null | string | undefined,
  knownPageKeys: Set<string>,
): string {
  const trimmed = rawComponent?.trim();
  if (!trimmed) {
    return COMING_SOON_COMPONENT;
  }
  if (trimmed === 'BasicLayout' || trimmed === 'IFrameView') {
    return trimmed;
  }
  const normalizedWithVue = normalizeComponentPath(trimmed);
  if (knownPageKeys.has(normalizedWithVue)) {
    return normalizedWithVue.slice(0, -4);
  }
  if (!normalizedWithVue.endsWith('/index.vue')) {
    const indexFallback = `${normalizedWithVue.slice(0, -4)}/index.vue`;
    if (knownPageKeys.has(indexFallback)) {
      return indexFallback.slice(0, -4);
    }
  }
  return COMING_SOON_COMPONENT;
}

function joinRoutePaths(parentPath: string, childPath: string): string {
  const normalizedChild = childPath.trim();
  if (!normalizedChild) {
    return parentPath || '/';
  }
  if (normalizedChild.startsWith('/')) {
    return normalizedChild;
  }
  const base = parentPath.replace(/\/+$/, '');
  return base ? `${base}/${normalizedChild}` : `/${normalizedChild}`;
}

function resolveFirstAccessiblePath(
  routes: RouteRecordStringComponent[],
  parentPath = '',
): string | undefined {
  for (const route of routes) {
    const fullPath = joinRoutePaths(parentPath, route.path);
    if (route.children && route.children.length > 0) {
      const nestedPath = resolveFirstAccessiblePath(route.children, fullPath);
      if (nestedPath) {
        return nestedPath;
      }
    } else if (!route.meta?.hideInMenu && fullPath.startsWith('/')) {
      return fullPath;
    }
  }
  for (const route of routes) {
    const fullPath = joinRoutePaths(parentPath, route.path);
    if (route.children && route.children.length > 0) {
      const nested = resolveFirstAccessiblePath(route.children, fullPath);
      if (nested) {
        return nested;
      }
    } else if (fullPath.startsWith('/')) {
      return fullPath;
    }
  }
  return undefined;
}

/**
 * 递归提取转换后动态路由树中的所有站内可达绝对路径集合。
 *
 * @param routes 动态路由树
 * @param parentPath 父级绝对路径前缀
 * @returns 可达路由路径集合
 */
export function collectAccessibleRoutePaths(
  routes: RouteRecordStringComponent[],
  parentPath = '',
): Set<string> {
  const paths = new Set<string>();
  for (const route of routes) {
    const fullPath = joinRoutePaths(parentPath, route.path);
    if (fullPath.startsWith('/')) {
      paths.add(fullPath);
    }
    if (route.children && route.children.length > 0) {
      for (const childPath of collectAccessibleRoutePaths(
        route.children,
        fullPath,
      )) {
        paths.add(childPath);
      }
    }
  }
  return paths;
}

function convertNodeList(
  menus: RouteMenuVO[],
  knownPageKeys: Set<string>,
  depth: number,
  parentPath = '',
): RouteRecordStringComponent[] {
  const sortedMenus = [...menus]
    .filter((item) => item.menuType !== 'F')
    .toSorted((left, right) => (left.sort ?? 0) - (right.sort ?? 0));

  const converted: RouteRecordStringComponent[] = [];

  for (const menu of sortedMenus) {
    const rawPath = (menu.path ?? '').trim();
    const isHttpUrl = HTTP_URL_PATTERN.test(rawPath);
    const isExternalHttp =
      isHttpUrl && (Boolean(menu.isExternal) || menu.menuType === 'C');

    let routePath = rawPath;
    if (isExternalHttp) {
      routePath =
        menu.component === 'IFrameView'
          ? `/iframe-${menu.id}`
          : `/external-${menu.id}`;
    } else if (depth === 0 && routePath && !routePath.startsWith('/')) {
      routePath = `/${routePath}`;
    }

    const currentFullPath = joinRoutePaths(parentPath, routePath);
    const children = convertNodeList(
      menu.children ?? [],
      knownPageKeys,
      depth + 1,
      currentFullPath,
    );

    if (menu.menuType === 'M' && !isExternalHttp && children.length === 0) {
      continue;
    }

    let component: string;
    const meta: RouteMeta = {
      hideInMenu: menu.visible === 1,
      icon: resolveVbenMenuIcon(menu.icon),
      keepAlive: Boolean(menu.keepAlive),
      order: menu.sort ?? undefined,
      title: menu.title,
    };

    if (menu.menuType === 'M') {
      component = depth === 0 ? 'BasicLayout' : '';
    } else if (isExternalHttp) {
      if (menu.component === 'IFrameView') {
        component = 'IFrameView';
        meta.iframeSrc = rawPath;
      } else {
        component = COMING_SOON_COMPONENT;
        meta.link = rawPath;
        meta.openInNewWindow = true;
      }
    } else {
      component = resolvePageComponent(menu.component, knownPageKeys);
    }

    let resolvedRedirect = menu.redirect?.trim() || undefined;
    if (menu.menuType === 'M') {
      const childPaths = collectAccessibleRoutePaths(children, currentFullPath);
      if (!resolvedRedirect || !childPaths.has(resolvedRedirect)) {
        resolvedRedirect = resolveFirstAccessiblePath(
          children,
          currentFullPath,
        );
      }
    }

    const routeNode: RouteRecordStringComponent = {
      component,
      meta,
      name: menu.name?.trim() || `SolidMenu_${menu.id}`,
      path: routePath,
      ...(resolvedRedirect ? { redirect: resolvedRedirect } : {}),
      ...(children.length > 0 ? { children } : {}),
    };

    converted.push(routeNode);
  }

  return converted;
}

/**
 * 判定当前后端菜单树是否至少包含一个非按钮（非 `'F'`）的可用页面菜单。
 */
export function hasAccessibleBusinessMenus(menus: RouteMenuVO[]): boolean {
  for (const item of menus) {
    if (item.menuType === 'F') {
      continue;
    }
    if (item.menuType === 'C') {
      return true;
    }
    if (item.children?.length && hasAccessibleBusinessMenus(item.children)) {
      return true;
    }
  }
  return false;
}

/**
 * 将 `/admin/auth/routes` 返回的菜单树转换为 VBen `RouteRecordStringComponent[]`；
 * 自动过滤按钮节点 `'F'`、解析双向图标，并将未落地页面组件映射为 `coming-soon` 占位视图。
 */
export function convertRouteMenusToVbenRoutes(
  menus: RouteMenuVO[],
  pageMap: ComponentRecordType,
): RouteRecordStringComponent[] {
  const knownPageKeys = buildKnownPageKeys(pageMap);
  return convertNodeList(menus, knownPageKeys, 0);
}

/**
 * 从 `/admin/auth/routes` 拉取（或直接消费预拉取）动态菜单并装配受保护工作区路由；
 * 若账号无任何可访问业务菜单，则标记 `hasAccessibleMenus = false` 并返回空菜单。
 */
export async function generateAccess(
  options: GenerateMenuAndRoutesOptions & { preloadedMenus?: RouteMenuVO[] },
) {
  const authStore = useAuthStore();
  const pageMap: ComponentRecordType = getRuntimePageMap();
  const layoutMap: ComponentRecordType = {
    BasicLayout,
    IFrameView,
  };

  type RawRouteMenuNode = Parameters<
    typeof convertRouteMenusToVbenRoutes
  >[0][number];

  function normalizeMenuPath(
    rawPath: string,
    parentPath: string,
    isExternalHttp: boolean,
  ): string {
    if (isExternalHttp) {
      return rawPath;
    }
    if (rawPath.startsWith('/')) {
      return rawPath.replaceAll(/\/+/g, '/');
    }
    if (rawPath) {
      const base = parentPath === '/' ? '' : parentPath;
      return `${base}/${rawPath}`.replaceAll(/\/+/g, '/');
    }
    return parentPath;
  }

  function collectPlatformOnlyPaths(
    nodes: readonly RawRouteMenuNode[],
    parentPath = '',
    inheritedPlatformOnly = false,
    target: Set<string> = new Set(),
  ): Set<string> {
    for (const node of nodes) {
      const rawPath = (node.path ?? '').trim();
      const isExternalHttp = /^https?:\/\//i.test(rawPath);
      const normalizedPath = normalizeMenuPath(
        rawPath,
        parentPath,
        isExternalHttp,
      );

      const currentPlatformOnly =
        inheritedPlatformOnly || Boolean(node.platformOnly);

      if (currentPlatformOnly) {
        if (normalizedPath) {
          target.add(normalizedPath);
        }
        if (isExternalHttp && node.id) {
          target.add(`/iframe-${node.id}`);
        }
      }

      if (Array.isArray(node.children) && node.children.length > 0) {
        collectPlatformOnlyPaths(
          node.children,
          normalizedPath,
          currentPlatformOnly,
          target,
        );
      }
    }
    return target;
  }

  function attachPlatformOnlyMenus(
    menus: readonly MenuRecordRaw[],
    platformOnlyPaths: ReadonlySet<string>,
  ): MenuRecordRaw[] {
    if (platformOnlyPaths.size === 0) {
      return [...menus];
    }
    return menus.map((menu) => {
      const nextChildren = Array.isArray(menu.children)
        ? attachPlatformOnlyMenus(menu.children, platformOnlyPaths)
        : undefined;
      const isPlatformOnly = platformOnlyPaths.has(menu.path);
      return {
        ...menu,
        ...(isPlatformOnly ? { platformOnly: true } : {}),
        ...(nextChildren ? { children: nextChildren } : {}),
      };
    });
  }

  removeExtensionProtectedRoutes(options.router);
  const rawMenus = options.preloadedMenus ?? (await getAuthRoutesApi());
  const accessible = hasAccessibleBusinessMenus(rawMenus);
  authStore.setHasAccessibleMenus(accessible);

  if (!accessible) {
    mountExtensionProtectedRoutes(options.router, authStore.enabledExtensions, {
      zeroMenuOnly: true,
    });
    return {
      accessibleMenus: [],
      accessibleRoutes: [],
    };
  }

  const convertedRoutes = convertRouteMenusToVbenRoutes(rawMenus, pageMap);
  const platformOnlyPaths = collectPlatformOnlyPaths(rawMenus);

  const result = await generateAccessible('backend', {
    ...options,
    fetchMenuListAsync: async () => convertedRoutes,
    forbiddenComponent,
    layoutMap,
    pageMap,
  });

  mountExtensionProtectedRoutes(options.router, authStore.enabledExtensions);

  const dashboardMenu: MenuRecordRaw = {
    icon: 'lucide:layout-dashboard',
    name: $t('page.dashboard.workspace'),
    order: -1,
    path: preferences.app.defaultHomePath,
    show: true,
  };

  return {
    accessibleMenus: [
      dashboardMenu,
      ...attachPlatformOnlyMenus(result.accessibleMenus, platformOnlyPaths),
    ],
    accessibleRoutes: result.accessibleRoutes,
  };
}

/**
 * 卸载旧动态路由并依据最新角色与动态菜单（可传预拉取结果）原子构建菜单和路由，同步更新 `useAccessStore`。
 *
 * @param routerInstance 应用路由实例
 * @param preloadedMenus 可选预拉取菜单树（跨租户切换双请求并发结算后传入）
 * @returns 最新可访问菜单与路由列表
 */
export async function reloadAccessRoutes(
  routerInstance: Router,
  preloadedMenus?: RouteMenuVO[],
) {
  const accessStore = useAccessStore();
  const userStore = useUserStore();

  resetDynamicRoutes(routerInstance);

  const accessResult = await generateAccess({
    preloadedMenus,
    roles: userStore.userRoles ?? [],
    router: routerInstance,
    routes: accessRoutes,
  });

  accessStore.setAccessMenus(accessResult.accessibleMenus);
  accessStore.setAccessRoutes(accessResult.accessibleRoutes);
  accessStore.setIsAccessChecked(true);

  return accessResult;
}

const STATIC_SYNC_PATHS = new Set<string>([
  '/403',
  '/404',
  '/auth/login',
  '/dashboard',
  '/login',
  '/profile',
]);

function syncTabbarAfterAccessRefresh(routerInstance: Router): void {
  const authStore = useAuthStore();
  const tabbarStore = useTabbarStore();
  const nextTabs = [];
  for (const tab of tabbarStore.tabs) {
    if (STATIC_SYNC_PATHS.has(tab.path)) {
      nextTabs.push(tab);
      continue;
    }
    const fresh = routerInstance.resolve(tab.fullPath ?? tab.path);
    const requiredRoles = fresh.meta?.roles;
    const roleDenied =
      Array.isArray(requiredRoles) &&
      requiredRoles.length > 0 &&
      !authStore.hasRole([...requiredRoles], 'any');
    if (
      fresh.name === 'FallbackNotFound' ||
      fresh.name === 'Forbidden' ||
      roleDenied
    ) {
      continue;
    }
    nextTabs.push({
      ...tab,
      meta: {
        ...tab.meta,
        ...fresh.meta,
      },
      name: fresh.name ?? tab.name,
    });
  }
  tabbarStore.tabs = nextTabs;
}

/**
 * 在菜单/权限变更后即时同步当前用户身份权限、重建动态路由与侧栏菜单，并校准标签页状态（无需刷新整页）。
 *
 * @param routerInstance 应用路由实例
 * @returns 最新可访问菜单与路由列表
 */
export async function refreshAccessAndRoutes(routerInstance: Router) {
  const authStore = useAuthStore();
  const tabbarStore = useTabbarStore();

  // 1. 并发全量拉取最新身份权限摘要与动态菜单树
  const [, rawMenus] = await awaitAllSettledRequests([
    authStore.fetchUserInfo(),
    getAuthRoutesApi(),
  ]);

  // 2. 卸载旧动态路由并重装最新侧栏菜单与路由表
  const accessResult = await reloadAccessRoutes(routerInstance, rawMenus);

  // 3. 剔除失效动态页签、同步留存页签元数据并刷新缓存视图名
  syncTabbarAfterAccessRefresh(routerInstance);
  await tabbarStore.updateCacheTabs();

  // 4. 若当前停留页面已丢失权限或被隐藏/删除，安全跳转至兜底页面；否则保留原地状态
  const currentRoute = routerInstance.currentRoute.value;
  const currentPath = currentRoute.path;
  if (!authStore.hasAccessibleMenus) {
    const resolvedCurrent = routerInstance.resolve(currentRoute.fullPath);
    if (currentPath !== '/403' && !isZeroMenuExemptRoute(resolvedCurrent)) {
      await routerInstance.replace('/403');
    }
    return accessResult;
  }

  if (!STATIC_SYNC_PATHS.has(currentPath)) {
    const resolved = routerInstance.resolve(currentPath);
    const requiredRoles = resolved.meta?.roles;
    const roleDenied =
      Array.isArray(requiredRoles) &&
      requiredRoles.length > 0 &&
      !authStore.hasRole([...requiredRoles], 'any');
    if (
      resolved.name === 'FallbackNotFound' ||
      resolved.name === 'Forbidden' ||
      roleDenied
    ) {
      await routerInstance.replace(preferences.app.defaultHomePath);
    } else {
      // 若语种切换或菜单更新导致当前路由/父级标题变化，原地刷新匹配元数据以同步面包屑与标签页标题
      const freshTitle = resolved.meta?.title;
      const matchedTitleChanged =
        resolved.matched.length !== currentRoute.matched.length ||
        resolved.matched.some(
          (record, idx) =>
            record.meta?.title !== currentRoute.matched[idx]?.meta?.title,
        );
      if (freshTitle !== currentRoute.meta?.title || matchedTitleChanged) {
        await routerInstance.replace({
          force: true,
          hash: currentRoute.hash,
          path: currentRoute.path,
          query: currentRoute.query,
        });
      }
    }
  }

  return accessResult;
}
