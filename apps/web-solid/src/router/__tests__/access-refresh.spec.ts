import type { AdminProfileVO, RouteMenuVO } from '#/api';

import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore, useTabbarStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { refreshAccessAndRoutes, reloadAccessRoutes } from '#/router/access';
import { routes } from '#/router/routes';

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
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

vi.mock('#/views/dashboard/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/profile/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/authentication/login.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/coming-soon.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/forbidden.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/not-found.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/system/post/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/system/menu/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getAuthRoutesApi: apiMocks.getAuthRoutesApi,
  };
});

function createProfile(permissions: string[]): AdminProfileVO {
  return {
    avatar: '',
    nickname: '管理员',
    passwordNeedsChange: false,
    permissions,
    roles: ['super_admin'],
    tenantEnabled: false,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1',
    username: 'admin',
  };
}

function buildMenus(options: {
  includePost?: boolean;
  menuTitle?: string;
}): RouteMenuVO[] {
  const children: RouteMenuVO[] = [
    {
      children: [],
      component: 'system/menu/index',
      icon: 'Menu',
      id: '1300',
      keepAlive: true,
      menuType: 'C',
      name: 'SysMenu',
      parentId: '1000',
      path: '/system/menu',
      sort: 1,
      title: options.menuTitle ?? '菜单管理',
      visible: 0,
    },
  ];

  if (options.includePost) {
    children.push({
      children: [],
      component: 'system/post/index',
      icon: 'Suitcase',
      id: '1400',
      keepAlive: true,
      menuType: 'C',
      name: 'SysPost',
      parentId: '1000',
      path: '/system/post',
      sort: 2,
      title: '岗位管理',
      visible: 0,
    });
  }

  return [
    {
      children,
      component: '',
      icon: 'Setting',
      id: '1000',
      menuType: 'M',
      name: 'SystemDir',
      parentId: '0',
      path: '/system',
      redirect: '/system/menu',
      sort: 1,
      title: '系统管理',
      visible: 0,
    },
  ];
}

describe('refreshAccessAndRoutes live sidebar, permissions & tabbar sync', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('rebuilds permissions, sidebar menus, and tabbar metadata immediately and cleans unreachable tabs', async () => {
    const testRouter = createRouter({
      history: createMemoryHistory(),
      routes: cloneDeep(routes),
    });
    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: `access-refresh-${Date.now()}` });
    app.use(testRouter);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      const accessStore = useAccessStore();
      const tabbarStore = useTabbarStore();

      // 初始挂载含 菜单管理 + 岗位管理 的菜单树
      apiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createProfile(['system:menu:list', 'system:post:list']),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        buildMenus({ includePost: true, menuTitle: '菜单管理' }),
      );
      await refreshAccessAndRoutes(testRouter);

      await testRouter.push('/system/menu');
      tabbarStore.addTab(testRouter.resolve('/system/menu') as never);
      tabbarStore.addTab(testRouter.resolve('/system/post') as never);

      // 变更菜单：改名“导航菜单配置”、移除岗位路由并新增权限码 system:menu:update
      apiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createProfile(['system:menu:list', 'system:menu:update']),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        buildMenus({ includePost: false, menuTitle: '导航菜单配置' }),
      );

      await refreshAccessAndRoutes(testRouter);

      expect(accessStore.accessCodes).toEqual([
        'system:menu:list',
        'system:menu:update',
      ]);
      const dirMenu = accessStore.accessMenus.find((m) => m.path === '/system');
      expect(dirMenu?.children?.map((c) => c.name)).toEqual(['导航菜单配置']);
      // 保留仍可达的当前页签并刷新标题，同时剔除已删除的岗位页签
      expect(
        tabbarStore.tabs.find((tab) => tab.path === '/system/menu')?.meta
          ?.title,
      ).toBe('导航菜单配置');
      expect(
        tabbarStore.tabs.find((tab) => tab.path === '/system/post'),
      ).toBeUndefined();
      // 停留在仍可达的 /system/menu
      expect(testRouter.currentRoute.value.path).toBe('/system/menu');

      // 若当前正停留在被停用/删除的路由 /system/post，即时刷新后安全回退默认首页
      await reloadAccessRoutes(
        testRouter,
        buildMenus({ includePost: true, menuTitle: '菜单管理' }),
      );
      await testRouter.push('/system/post');
      expect(testRouter.currentRoute.value.path).toBe('/system/post');

      apiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createProfile(['system:menu:list']),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        buildMenus({ includePost: false, menuTitle: '菜单管理' }),
      );
      await refreshAccessAndRoutes(testRouter);

      expect(testRouter.currentRoute.value.path).toBe('/dashboard');
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
