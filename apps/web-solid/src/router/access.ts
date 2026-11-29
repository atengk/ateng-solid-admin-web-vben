import type { RouteMeta } from 'vue-router';

import type {
  ComponentRecordType,
  GenerateMenuAndRoutesOptions,
  MenuRecordRaw,
  RouteRecordStringComponent,
} from '@vben/types';

import type { RouteMenuVO } from '#/api';

import { generateAccessible } from '@vben/access';
import { preferences } from '@vben/preferences';

import { getAuthRoutesApi } from '#/api';
import { BasicLayout, IFrameView } from '#/layouts';
import { $t } from '#/locales';
import { useAuthStore } from '#/store';

/**
 * `/admin/auth/routes` 动态菜单路由适配器，实现 `RouteMenuVO[] -> Vben` 路由转换、
 * 零菜单判定及未落地组件向 `coming-soon` 的安全回退。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const COMING_SOON_COMPONENT = '/_core/fallback/coming-soon';

const HTTP_URL_PATTERN = /^https?:\/\//i;
const forbiddenComponent = () => import('#/views/_core/fallback/forbidden.vue');

function normalizeComponentPath(rawPath: string): string {
  const withoutRelativePrefix = rawPath.trim().replace(/^(\.\.?\/)+/, '');
  const withLeadingSlash = withoutRelativePrefix.startsWith('/')
    ? withoutRelativePrefix
    : `/${withoutRelativePrefix}`;
  const normalized = withLeadingSlash.replace(/^\/views(?=\/)/, '');
  return normalized.endsWith('.vue') ? normalized : `${normalized}.vue`;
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
  if (!knownPageKeys.has(normalizedWithVue)) {
    return COMING_SOON_COMPONENT;
  }
  return normalizedWithVue.slice(0, -4);
}

function resolveFirstAccessiblePath(
  routes: RouteRecordStringComponent[],
): string | undefined {
  for (const route of routes) {
    if (!route.meta?.hideInMenu && route.path.startsWith('/')) {
      return route.path;
    }
    const firstChild = route.children?.[0];
    if (firstChild && !firstChild.meta?.hideInMenu) {
      if (firstChild.path.startsWith('/')) {
        return firstChild.path;
      }
      const base = route.path.replace(/\/$/, '');
      return `${base}/${firstChild.path}`;
    }
  }
  return undefined;
}

function convertNodeList(
  menus: RouteMenuVO[],
  knownPageKeys: Set<string>,
  depth: number,
): RouteRecordStringComponent[] {
  const sortedMenus = [...menus]
    .filter((item) => item.menuType !== 'F')
    .toSorted((left, right) => (left.sort ?? 0) - (right.sort ?? 0));

  const converted: RouteRecordStringComponent[] = [];

  for (const menu of sortedMenus) {
    const children = convertNodeList(
      menu.children ?? [],
      knownPageKeys,
      depth + 1,
    );

    const isExternalHttp =
      Boolean(menu.isExternal) && HTTP_URL_PATTERN.test(menu.path);

    if (menu.menuType === 'M' && !isExternalHttp && children.length === 0) {
      continue;
    }

    let routePath = menu.path;
    if (isExternalHttp) {
      routePath =
        menu.component === 'IFrameView'
          ? `/iframe-${menu.id}`
          : `/external-${menu.id}`;
    } else if (depth === 0 && routePath && !routePath.startsWith('/')) {
      routePath = `/${routePath}`;
    }

    let component: string;
    const meta: RouteMeta = {
      hideInMenu: menu.visible === 1,
      icon: menu.icon || undefined,
      keepAlive: Boolean(menu.keepAlive),
      order: menu.sort ?? undefined,
      title: menu.title,
    };

    if (menu.menuType === 'M') {
      component = depth === 0 ? 'BasicLayout' : '';
    } else if (isExternalHttp) {
      if (menu.component === 'IFrameView') {
        component = 'IFrameView';
        meta.iframeSrc = menu.path;
      } else {
        component = COMING_SOON_COMPONENT;
        meta.link = menu.path;
        meta.openInNewWindow = true;
      }
    } else {
      component = resolvePageComponent(menu.component, knownPageKeys);
    }

    const firstChildRedirect =
      menu.menuType === 'M'
        ? (menu.redirect ?? resolveFirstAccessiblePath(children))
        : (menu.redirect ?? undefined);

    const routeNode: RouteRecordStringComponent = {
      component,
      meta,
      name: menu.name?.trim() || `SolidMenu_${menu.id}`,
      path: routePath,
      ...(firstChildRedirect ? { redirect: firstChildRedirect } : {}),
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
 * 自动过滤按钮节点 `'F'`，并将前端尚未落地的页面组件映射为 `coming-soon` 占位视图。
 */
export function convertRouteMenusToVbenRoutes(
  menus: RouteMenuVO[],
  pageMap: ComponentRecordType,
): RouteRecordStringComponent[] {
  const knownPageKeys = buildKnownPageKeys(pageMap);
  return convertNodeList(menus, knownPageKeys, 0);
}

/**
 * 从 `/admin/auth/routes` 拉取动态菜单并装配受保护工作区路由；
 * 若账号无任何可访问业务菜单，则标记 `hasAccessibleMenus = false` 并返回空菜单。
 */
export async function generateAccess(options: GenerateMenuAndRoutesOptions) {
  const authStore = useAuthStore();
  const pageMap: ComponentRecordType = import.meta.glob('../views/**/*.vue');
  const layoutMap: ComponentRecordType = {
    BasicLayout,
    IFrameView,
  };

  const rawMenus = await getAuthRoutesApi();
  const accessible = hasAccessibleBusinessMenus(rawMenus);
  authStore.setHasAccessibleMenus(accessible);

  if (!accessible) {
    return {
      accessibleMenus: [],
      accessibleRoutes: [],
    };
  }

  const convertedRoutes = convertRouteMenusToVbenRoutes(rawMenus, pageMap);

  const result = await generateAccessible(preferences.app.accessMode, {
    ...options,
    fetchMenuListAsync: async () => convertedRoutes,
    forbiddenComponent,
    layoutMap,
    pageMap,
  });

  const dashboardMenu: MenuRecordRaw = {
    icon: 'lucide:layout-dashboard',
    name: $t('page.dashboard.workspace'),
    order: -1,
    path: preferences.app.defaultHomePath,
    show: true,
  };

  return {
    accessibleMenus: [dashboardMenu, ...result.accessibleMenus],
    accessibleRoutes: result.accessibleRoutes,
  };
}
