import type { SolidModuleDescriptor } from '#/extensions/types';

import { SUPER_ADMIN_ROLE } from '@vben/access';

/**
 * 可选 OpenAPI / Swagger UI 管理端内嵌文档扩展模块描述器。
 *
 * @author Ateng
 * @since 2026-12-06
 */
const extOpenApiModule: SolidModuleDescriptor = {
  id: 'openapi',
  name: 'API 文档',
  protectedRoutes: [
    {
      component: () => import('./views/index.vue'),
      meta: {
        icon: 'ep:document',
        keepAlive: true,
        order: 9900,
        roles: [SUPER_ADMIN_ROLE],
        title: 'API 文档',
      },
      name: 'ExtOpenApiDocs',
      path: '/ext/openapi',
    },
  ],
  slots: [
    {
      isAvailable: (context) => context.hasRole(SUPER_ADMIN_ROLE),
      key: 'ext-openapi-header-entry',
      label: 'API 文档',
      loader: () => import('./components/open-api-header-slot.vue'),
      order: 20,
      target: 'header-right',
    },
  ],
};

export default extOpenApiModule;
