import {
  createRouter,
  createWebHashHistory,
  createWebHistory,
} from 'vue-router';

import { cloneDeep } from '@vben/utils';

import { createRouterGuard } from './guard';
import { resetDynamicRoutes as resetRouterDynamicRoutes } from './reset';
import { routes } from './routes';

/**
 * 创建 `vue-router` 实例与全量动态路由安全卸载工具。
 *
 * @author Ateng
 * @since 2026-11-29
 */
const router = createRouter({
  history:
    import.meta.env.VITE_ROUTER_HISTORY === 'hash'
      ? createWebHashHistory(import.meta.env.VITE_BASE)
      : createWebHistory(import.meta.env.VITE_BASE),
  // 克隆静态路由表，防止 `generateAccessible` 原地修改 `Root.children` 污染静态基准
  routes: cloneDeep(routes),
  scrollBehavior: (to, _from, savedPosition) => {
    if (savedPosition) {
      return savedPosition;
    }
    return to.hash ? { behavior: 'smooth', el: to.hash } : { left: 0, top: 0 };
  },
});

const resetDynamicRoutes = resetRouterDynamicRoutes;
const resetRoutes = () => resetDynamicRoutes(router);

// 创建路由守卫
createRouterGuard(router);

export { resetDynamicRoutes, resetRoutes, router };
