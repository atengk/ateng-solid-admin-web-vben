import type { SolidModuleDescriptor } from '#/extensions';

/**
 * 实时数据大屏 VBen 生态端扩展模块自注册描述符（零 `@atengk/*` 与 `gridstack` 依赖，不暴露拖拽设计器入口）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
const extScreenModuleDescriptor: SolidModuleDescriptor = {
  id: 'screen',
  name: '实时大屏',
  protectedRoutes: [
    {
      component: () => import('./views/viewer.vue'),
      meta: {
        hideInBreadcrumb: true,
        hideInMenu: true,
        hideInTab: true,
        noBasicLayout: true,
        title: '大屏运行态',
      },
      name: 'ExtScreenViewer',
      path: '/ext/screen/view/:id',
    },
  ],
  publicRoutes: [
    {
      component: () => import('./views/share.vue'),
      meta: {
        hideInBreadcrumb: true,
        hideInMenu: true,
        hideInTab: true,
        ignoreAccess: true,
        title: '实时数据大屏投屏',
      },
      name: 'ExtScreenPublicShare',
      path: '/screen/share/:shareToken',
    },
  ],
};

export default extScreenModuleDescriptor;
