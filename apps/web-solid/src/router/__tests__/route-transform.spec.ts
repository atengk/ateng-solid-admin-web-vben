import type { ComponentRecordType } from '@vben/types';

import type { RouteMenuVO } from '#/api';

import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetDynamicRoutes } from '#/router';
import {
  collectAccessibleRoutePaths,
  COMING_SOON_COMPONENT,
  convertRouteMenusToVbenRoutes,
  reloadAccessRoutes,
} from '#/router/access';
import { routes } from '#/router/routes';
import { SEED_ELEMENT_PLUS_ICONS } from '#/utils';

const routeApiMocks = vi.hoisted(() => ({
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
}));

vi.mock('#/layouts', () => ({
  BasicLayout: { render: () => h('div') },
  IFrameView: { render: () => h('div') },
}));

vi.mock('#/layouts/basic.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/layouts/auth.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthRoutesApi: routeApiMocks.getAuthRoutesApi,
  };
});

function createFakePageMap(): ComponentRecordType {
  const stub = async () => ({ default: { render: () => h('div') } });
  return {
    '../modules/ext-demo/views/item/index.vue': stub,
    '../modules/ext-file/views/index.vue': stub,
    '../views/_core/fallback/coming-soon.vue': stub,
    '../views/system/oper-log/index.vue': stub,
    '../views/system/tenant/index.vue': stub,
    '../views/system/user/index.vue': stub,
  };
}

describe('route transformation, bidirectional menu icons & full route cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('filters button nodes, resolves seed and Iconify icons, keepAlive, hideInMenu, redirect fallback and external links', () => {
    const menus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [
              {
                children: [],
                id: '1101',
                menuType: 'F',
                parentId: '1100',
                path: '',
                title: '查询用户',
                visible: 0,
              },
            ],
            component: 'system/user/index',
            icon: 'User',
            id: '1100',
            keepAlive: true,
            menuType: 'C',
            name: 'SysUser',
            parentId: '1000',
            path: '/system/user',
            sort: 1,
            title: '用户管理',
            visible: 0,
          },
          {
            children: [],
            component: 'system/role/index',
            icon: 'lucide:shield',
            id: '1200',
            keepAlive: false,
            menuType: 'C',
            name: 'SysRole',
            parentId: '1000',
            path: '/system/role',
            sort: 2,
            title: '角色管理',
            visible: 1,
          },
        ],
        component: '',
        icon: 'OfficeBuilding',
        id: '1000',
        menuType: 'M',
        name: 'SystemDir',
        parentId: '0',
        path: '/system',
        redirect: '/system/tenant',
        sort: 1,
        title: '组织权限',
        visible: 0,
      },
      {
        children: [],
        component: '',
        icon: 'Folder',
        id: '2000',
        menuType: 'M',
        name: 'EmptyDir',
        parentId: '0',
        path: '/empty',
        sort: 2,
        title: '空目录',
        visible: 0,
      },
      {
        children: [
          {
            children: [],
            component: '',
            icon: 'Link',
            id: '3100',
            isExternal: true,
            keepAlive: false,
            menuType: 'C',
            name: 'DocsExternal',
            parentId: '3000',
            path: 'https://example.com/docs',
            sort: 1,
            title: '外部文档',
            visible: 0,
          },
          {
            children: [],
            component: 'IFrameView',
            icon: 'Monitor',
            id: '3200',
            isExternal: true,
            keepAlive: true,
            menuType: 'C',
            name: 'DocsFrame',
            parentId: '3000',
            path: 'https://example.com/iframe',
            sort: 2,
            title: '内嵌页面',
            visible: 0,
          },
        ],
        component: '',
        icon: 'Connection',
        id: '3000',
        menuType: 'M',
        name: 'ExternalDir',
        parentId: '0',
        path: '/external',
        sort: 3,
        title: '外链目录',
        visible: 0,
      },
    ];

    const converted = convertRouteMenusToVbenRoutes(menus, createFakePageMap());

    expect(converted).toHaveLength(2);
    const systemDir = converted[0];
    expect(systemDir?.meta?.icon).toBe('ep:office-building');
    // 原 redirect `/system/tenant` 不在有效子节点中，自动回退首个可见子路由
    expect(systemDir?.redirect).toBe('/system/user');
    expect(systemDir?.children).toHaveLength(2);

    const userNode = systemDir?.children?.[0];
    expect(userNode?.name).toBe('SysUser');
    expect(userNode?.component).toBe('/system/user/index');
    expect(userNode?.meta?.icon).toBe('ep:user');
    expect(userNode?.meta?.keepAlive).toBe(true);
    expect(userNode?.meta?.hideInMenu).toBe(false);

    const roleNode = systemDir?.children?.[1];
    expect(roleNode?.name).toBe('SysRole');
    expect(roleNode?.component).toBe(COMING_SOON_COMPONENT);
    expect(roleNode?.meta?.icon).toBe('lucide:shield');
    expect(roleNode?.meta?.keepAlive).toBe(false);
    expect(roleNode?.meta?.hideInMenu).toBe(true);

    const externalDir = converted[1];
    expect(externalDir?.meta?.icon).toBe('ep:connection');
    expect(externalDir?.children?.[0]?.meta?.link).toBe(
      'https://example.com/docs',
    );
    expect(externalDir?.children?.[0]?.meta?.openInNewWindow).toBe(true);
    expect(externalDir?.children?.[1]?.component).toBe('IFrameView');
    expect(externalDir?.children?.[1]?.meta?.iframeSrc).toBe(
      'https://example.com/iframe',
    );

    // 验证全量 16 个种子无前缀图标经路由转换器均生成有效 ep:* 图标
    const seedMenus: RouteMenuVO[] = SEED_ELEMENT_PLUS_ICONS.map(
      (icon, index) => ({
        children: [],
        component: 'system/user/index',
        icon,
        id: `seed-${index}`,
        keepAlive: false,
        menuType: 'C',
        name: `SeedMenu${index}`,
        parentId: '0',
        path: `/seed-${index}`,
        sort: index,
        title: `种子${index}`,
        visible: 0,
      }),
    );
    const seedRoutes = convertRouteMenusToVbenRoutes(
      seedMenus,
      createFakePageMap(),
    );
    expect(
      seedRoutes.every(
        (item) =>
          typeof item.meta?.icon === 'string' &&
          item.meta.icon.startsWith('ep:'),
      ),
    ).toBe(true);

    const paths = collectAccessibleRoutePaths(converted);
    expect(paths.has('/system/user')).toBe(true);
    expect(paths.has('/system/role')).toBe(true);
    expect(paths.has('/system/tenant')).toBe(false);

    // 验证扩展视图短路径 ext/<id>/<page>/index、两段式 ext/<id>/index 映射与未安装扩展降级占位
    const extMenus: RouteMenuVO[] = [
      {
        children: [],
        component: 'ext/demo/item/index',
        icon: 'Grid',
        id: '5001',
        keepAlive: true,
        menuType: 'C',
        name: 'ExtDemoItem',
        parentId: '0',
        path: '/ext/demo/item',
        sort: 1,
        title: '已安装扩展页',
        visible: 0,
      },
      {
        children: [],
        component: 'ext/file/index',
        icon: 'Folder',
        id: '5003',
        keepAlive: false,
        menuType: 'C',
        name: 'ExtFileIndex',
        parentId: '0',
        path: '/ext/file/index',
        sort: 2,
        title: '两段式扩展页',
        visible: 0,
      },
      {
        children: [],
        component: 'ext/missing/item/index',
        icon: 'Warning',
        id: '5002',
        keepAlive: false,
        menuType: 'C',
        name: 'ExtMissingItem',
        parentId: '0',
        path: '/ext/missing/item',
        sort: 3,
        title: '未安装扩展页',
        visible: 0,
      },
    ];
    const extConverted = convertRouteMenusToVbenRoutes(
      extMenus,
      createFakePageMap(),
    );
    expect(extConverted[0]?.component).toBe('/ext/demo/item/index');
    expect(extConverted[1]?.component).toBe('/ext/file/index');
    expect(extConverted[2]?.component).toBe(COMING_SOON_COMPONENT);
  });

  it('converges workflow directory redirect to /ext/workflow/start when user only holds 59100 and maps all 4 workflow views', () => {
    const stub = async () => ({ default: { render: () => h('div') } });
    const workflowPageMap: ComponentRecordType = {
      '../modules/ext-workflow/views/definition/index.vue': stub,
      '../modules/ext-workflow/views/instance/index.vue': stub,
      '../modules/ext-workflow/views/start/index.vue': stub,
      '../modules/ext-workflow/views/workbench/index.vue': stub,
      '../views/_core/fallback/coming-soon.vue': stub,
    };

    const menus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [],
            component: 'ext/workflow/start/index',
            icon: 'EditPen',
            id: '59100',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtWorkflowStart',
            parentId: '59000',
            path: 'start',
            sort: 1,
            title: '发起申请',
            visible: 0,
          },
        ],
        component: '',
        icon: 'Stamp',
        id: '59000',
        menuType: 'M',
        name: 'ExtWorkflowDir',
        parentId: '0',
        path: '/ext/workflow',
        redirect: '/ext/workflow/workbench',
        sort: 59,
        title: '审批中心',
        visible: 0,
      },
    ];

    const converted = convertRouteMenusToVbenRoutes(menus, workflowPageMap);
    expect(converted[0]?.meta?.icon).toBe('ep:stamp');
    expect(converted[0]?.redirect).toBe('/ext/workflow/start');
    expect(converted[0]?.children?.[0]?.component).toBe(
      '/ext/workflow/start/index',
    );

    const fullMenus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [],
            component: 'ext/workflow/start/index',
            icon: 'EditPen',
            id: '59100',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtWorkflowStart',
            parentId: '59000',
            path: 'start',
            sort: 1,
            title: '发起申请',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/workflow/workbench/index',
            icon: 'Finished',
            id: '59200',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtWorkflowWorkbench',
            parentId: '59000',
            path: 'workbench',
            sort: 2,
            title: '我的审批',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/workflow/definition/index',
            icon: 'Share',
            id: '59300',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtWorkflowDefinition',
            parentId: '59000',
            path: 'definition',
            sort: 3,
            title: '流程定义',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/workflow/instance/index',
            icon: 'DataAnalysis',
            id: '59400',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtWorkflowInstance',
            parentId: '59000',
            path: 'instance',
            sort: 4,
            title: '实例监控',
            visible: 0,
          },
        ],
        component: '',
        icon: 'Stamp',
        id: '59000',
        menuType: 'M',
        name: 'ExtWorkflowDir',
        parentId: '0',
        path: '/ext/workflow',
        redirect: '/ext/workflow/workbench',
        sort: 59,
        title: '审批中心',
        visible: 0,
      },
    ];
    const fullConverted = convertRouteMenusToVbenRoutes(
      fullMenus,
      workflowPageMap,
    );
    expect(fullConverted[0]?.redirect).toBe('/ext/workflow/workbench');
    expect(fullConverted[0]?.children?.map((c) => c.component)).toEqual([
      '/ext/workflow/start/index',
      '/ext/workflow/workbench/index',
      '/ext/workflow/definition/index',
      '/ext/workflow/instance/index',
    ]);
  });

  it('completely unmounts previous dynamic routes from router and Root.children on resetDynamicRoutes', async () => {
    const testRouter = createRouter({
      history: createMemoryHistory(),
      routes: cloneDeep(routes),
    });
    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: 'route-reset-test' });
    app.use(testRouter);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      const superMenus: RouteMenuVO[] = [
        {
          children: [
            {
              children: [],
              component: 'system/user/index',
              icon: 'User',
              id: '1100',
              keepAlive: true,
              menuType: 'C',
              name: 'SysUser',
              parentId: '1000',
              path: '/system/user',
              sort: 1,
              title: '用户管理',
              visible: 0,
            },
            {
              children: [],
              component: 'system/tenant/index',
              icon: 'Suitcase',
              id: '3100',
              keepAlive: true,
              menuType: 'C',
              name: 'SysTenant',
              parentId: '1000',
              path: '/system/tenant',
              platformOnly: true,
              sort: 2,
              title: '租户管理',
              visible: 0,
            },
          ],
          component: '',
          icon: 'Setting',
          id: '1000',
          menuType: 'M',
          name: 'SystemDir',
          parentId: '0',
          path: '/system',
          redirect: '/system/user',
          sort: 1,
          title: '系统管理',
          visible: 0,
        },
      ];

      routeApiMocks.getAuthRoutesApi.mockResolvedValueOnce(superMenus);
      await reloadAccessRoutes(testRouter);
      expect(testRouter.hasRoute('SysTenant')).toBe(true);
      expect(testRouter.resolve('/system/tenant').name).toBe('SysTenant');

      const accessMenus = useAccessStore().accessMenus;
      const flatMenus = accessMenus.flatMap((m) => m.children ?? [m]);
      expect(
        flatMenus.find((m) => m.path === '/system/tenant')?.platformOnly,
      ).toBe(true);
      expect(
        flatMenus.find((m) => m.path === '/system/user')?.platformOnly,
      ).toBeUndefined();

      // 切换为不包含平台专属路由的普通租户菜单前彻底卸载
      const tenantMenus: RouteMenuVO[] = [
        {
          children: [
            {
              children: [],
              component: 'system/user/index',
              icon: 'User',
              id: '1100',
              keepAlive: true,
              menuType: 'C',
              name: 'SysUser',
              parentId: '1000',
              path: '/system/user',
              sort: 1,
              title: '用户管理',
              visible: 0,
            },
          ],
          component: '',
          icon: 'Setting',
          id: '1000',
          menuType: 'M',
          name: 'SystemDir',
          parentId: '0',
          path: '/system',
          redirect: '/system/user',
          sort: 1,
          title: '系统管理',
          visible: 0,
        },
      ];

      resetDynamicRoutes(testRouter);
      expect(testRouter.hasRoute('SysTenant')).toBe(false);
      expect(testRouter.hasRoute('Dashboard')).toBe(true);
      expect(testRouter.hasRoute('Profile')).toBe(true);

      routeApiMocks.getAuthRoutesApi.mockResolvedValueOnce(tenantMenus);
      await reloadAccessRoutes(testRouter);

      expect(testRouter.hasRoute('SysTenant')).toBe(false);
      expect(testRouter.resolve('/system/tenant').name).toBe(
        'FallbackNotFound',
      );
      expect(testRouter.hasRoute('SysUser')).toBe(true);
      expect(useAccessStore().accessMenus[0]?.path).toBe('/dashboard');
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
