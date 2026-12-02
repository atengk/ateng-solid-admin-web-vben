import type { Router } from 'vue-router';

import { cloneDeep, resetStaticRoutes } from '@vben/utils';

import { routes } from './routes';

/**
 * 彻底卸载全部动态路由并重置 `Root` 嵌套子路由，防止切租户或登出后旧路由在 `Root.children` 残留。
 *
 * 独立拆分为无环模块，供 `router/index.ts` 与 `router/access.ts` 共用，避免循环依赖。
 *
 * @author Ateng
 * @since 2026-11-29
 * @param targetRouter 应用路由实例
 */
export function resetDynamicRoutes(targetRouter: Router): void {
  resetStaticRoutes(targetRouter, routes);
  const staticRoot = routes.find((item) => item.name === 'Root');
  if (staticRoot) {
    if (targetRouter.hasRoute('Root')) {
      targetRouter.removeRoute('Root');
    }
    targetRouter.addRoute(cloneDeep(staticRoot));
  }
}
