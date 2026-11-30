import type { MenuRecordRaw } from '@vben/types';

import type { AdminProfileVO, RouteMenuVO } from '#/api';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import {
  convertRouteMenusToVbenRoutes,
  hasAccessibleBusinessMenus,
  reloadAccessRoutes,
} from '#/router/access';
import { createRouterGuard } from '#/router/guard';
import { resetDynamicRoutes } from '#/router/reset';
import { routes } from '#/router/routes';
import {
  ACTIVE_TENANT_STORAGE_KEY,
  PASSWORD_REMINDER_DISMISS_PREFIX,
  registerAuthNavigation,
  registerTenantRouteController,
  useAuthStore,
  useTenantStore,
} from '#/store';

import ForbiddenView from '../../_core/fallback/forbidden.vue';
import {
  DASHBOARD_MAX_SHORTCUTS,
  flattenDashboardShortcuts,
  resolveGreetingText,
} from '../dashboard-helper';
import DashboardView from '../index.vue';

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
  logoutApi: vi.fn<() => Promise<void>>(),
}));

vi.mock('@vben/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vben/utils')>();
  return {
    ...actual,
    startProgress: vi.fn(),
    stopProgress: vi.fn(),
  };
});

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getAuthRoutesApi: apiMocks.getAuthRoutesApi,
    getTenantOptionsApi: apiMocks.getTenantOptionsApi,
    logoutApi: apiMocks.logoutApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    loginDate: '2026-11-29 19:55:00',
    loginIp: '10.0.0.8',
    nickname: '张运维',
    passwordNeedsChange: false,
    permissions: ['system:user:list'],
    roles: ['tenant_admin'],
    tenantEnabled: true,
    tenantId: '1001',
    tenantName: '华东示例租户',
    userId: '20001',
    username: 'ops_admin',
    ...overrides,
  };
}

function createSampleMenus(): RouteMenuVO[] {
  return [
    {
      children: [
        {
          children: [
            {
              children: [],
              id: '100101',
              menuType: 'F',
              parentId: '1001',
              path: '',
              title: '查询用户',
              visible: 0,
            },
          ],
          component: 'system/user/index',
          icon: 'User',
          id: '1001',
          keepAlive: true,
          menuType: 'C',
          name: 'SystemUser',
          parentId: '1000',
          path: 'user',
          sort: 1,
          title: '用户管理',
          visible: 0,
        },
      ],
      component: 'BasicLayout',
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
}

describe('protected dashboard, route guard & zero-menu /403 anti-deadlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('converts RouteMenuVO tree cleanly and identifies zero-menu users', () => {
    const menus = createSampleMenus();
    expect(hasAccessibleBusinessMenus(menus)).toBe(true);
    expect(hasAccessibleBusinessMenus([])).toBe(false);
    expect(
      hasAccessibleBusinessMenus([
        {
          children: [],
          id: 'f-only',
          menuType: 'F',
          parentId: '0',
          path: '',
          title: '纯按钮',
          visible: 0,
        },
      ]),
    ).toBe(false);

    const converted = convertRouteMenusToVbenRoutes(menus, {});
    expect(converted).toHaveLength(1);
    expect(converted[0]?.path).toBe('/system');
    expect(converted[0]?.children).toHaveLength(1);
    // M2 未落地页面组件自动回退占位页，不崩溃且过滤 F 类型按钮
    expect(converted[0]?.children?.[0]?.component).toBe(
      '/_core/fallback/coming-soon',
    );
  });

  it('blocks unauthenticated access and isolates zero-menu user to /403 with logout', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });
    createRouterGuard(router);

    const app = createApp({ render: () => h('div') });
    const pinia = await initStores(app, { namespace: 'guard-test' });
    app.use(router);
    registerAuthNavigation(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();

    try {
      // 1. 未登录访问受保护路径 ➔ 重定向 /auth/login
      await router.push('/dashboard');
      await router.isReady();
      expect(router.currentRoute.value.path).toBe('/auth/login');
      expect(router.currentRoute.value.query).toEqual({});

      await router.push('/system/user?tab=list');
      expect(router.currentRoute.value.path).toBe('/auth/login');
      expect(router.currentRoute.value.query).toEqual({
        redirect: '/system/user?tab=list',
      });

      // 2. 零菜单账号登录后被安全引导至 /403，且不再死循环重跳
      accessStore.setAccessToken('tok-zero');
      apiMocks.getAuthInfoApi.mockResolvedValue(
        createSampleProfile({ permissions: [], roles: [] }),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValue([]);

      await router.push('/dashboard');
      expect(authStore.hasAccessibleMenus).toBe(false);
      expect(router.currentRoute.value.path).toBe('/403');

      // 停留在 /403 再次导航也不循环
      await router.push('/403');
      expect(router.currentRoute.value.path).toBe('/403');

      // 3. 挂载共享同源 Pinia 的 /403 视图：隐藏“返回工作台”，点击 [退出登录] 清理会话并返回 /auth/login
      const forbiddenHost = document.createElement('div');
      document.body.append(forbiddenHost);
      const forbiddenApp = createApp({ render: () => h(ForbiddenView) });
      forbiddenApp.use(pinia);
      forbiddenApp.use(router);
      forbiddenApp.mount(forbiddenHost);
      await nextTick();

      const logoutBtn = forbiddenHost.querySelector(
        '[data-testid="forbidden-logout-btn"]',
      ) as HTMLButtonElement | null;
      expect(logoutBtn).not.toBeNull();
      expect(
        forbiddenHost.querySelector('[data-testid="forbidden-home-btn"]'),
      ).toBeNull();

      apiMocks.logoutApi.mockResolvedValue(undefined);
      logoutBtn?.click();

      await vi.waitFor(() => {
        expect(apiMocks.logoutApi).toHaveBeenCalledTimes(1);
        expect(accessStore.accessToken).toBeNull();
        expect(router.currentRoute.value.path).toBe('/auth/login');
      });
      expect(router.currentRoute.value.query).toEqual({});
      forbiddenApp.unmount();
      forbiddenHost.remove();
    } finally {
      app.unmount();
      container.remove();
    }
  }, 15_000);

  it('recovers cleanly from guard 100002 invalid tenant switch without logging out super_admin', async () => {
    localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, '999');

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });
    createRouterGuard(router);

    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: 'guard-100002-test' });
    app.use(router);
    registerAuthNavigation(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    const accessStore = useAccessStore();
    const tenantStore = useTenantStore();

    try {
      expect(tenantStore.activeTenantId).toBe('999');
      accessStore.setAccessToken('tok-super');

      const superProfile = createSampleProfile({
        permissions: ['*:*:*'],
        roles: ['super_admin'],
        tenantId: '0',
        tenantName: '平台默认租户',
      });

      apiMocks.getAuthInfoApi
        .mockRejectedValueOnce(
          new AdminApiError({ code: 100_002, msg: '无效租户' }),
        )
        .mockResolvedValue(superProfile);
      apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

      await router.push('/dashboard');
      await router.isReady();

      expect(tenantStore.activeTenantId).toBe('0');
      expect(accessStore.accessToken).toBe('tok-super');
      expect(router.currentRoute.value.path).toBe('/dashboard');
    } finally {
      app.unmount();
      container.remove();
    }
  }, 15_000);

  it('allows authenticated normal user to /dashboard with workspace menu prepended', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });
    createRouterGuard(router);

    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: 'normal-user-test' });
    app.use(router);
    registerAuthNavigation(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();

    try {
      accessStore.setAccessToken('tok-ok');
      apiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());
      apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

      await router.push('/dashboard');
      await router.isReady();

      expect(authStore.hasAccessibleMenus).toBe(true);
      expect(router.currentRoute.value.path).toBe('/dashboard');
      expect(accessStore.isAccessChecked).toBe(true);
      expect(accessStore.accessMenus[0]?.path).toBe('/dashboard');
    } finally {
      app.unmount();
      container.remove();
    }
  }, 15_000);

  it('renders identity summary and dismissible password-change banner on /dashboard', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          component: { render: () => h('div') },
          name: 'Dashboard',
          path: '/dashboard',
        },
        {
          component: { render: () => h('div') },
          name: 'Profile',
          path: '/profile',
        },
        {
          component: { render: () => h('div') },
          name: 'Login',
          path: '/auth/login',
        },
      ],
    });
    await router.push('/dashboard');
    await router.isReady();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({ render: () => h(DashboardView) });
    await initStores(app, { namespace: 'dash-test' });
    app.use(router);

    const authStore = useAuthStore();
    authStore.setTenantEnabled(true);
    authStore.profile = createSampleProfile({ passwordNeedsChange: true });

    app.mount(container);
    await nextTick();

    try {
      expect(container.textContent).toContain('张运维');
      expect(container.textContent).toContain('ops_admin');
      expect(container.textContent).toContain('10.0.0.8');
      // 未配置头像时与用户列表保持一致展示首字，不回退卡通默认头像
      expect(container.querySelector('.ant-avatar')?.textContent?.trim()).toBe(
        '张',
      );
      expect(container.querySelector('img[src*="avatar-v1"]')).toBeNull();
      expect(
        container.querySelector('[data-testid="dashboard-pwd-reminder"]'),
      ).not.toBeNull();

      const dismissBtn = container.querySelector(
        '[data-testid="dashboard-pwd-dismiss-btn"]',
      ) as HTMLButtonElement | null;
      expect(dismissBtn).not.toBeNull();
      dismissBtn?.click();
      await nextTick();

      expect(
        container.querySelector('[data-testid="dashboard-pwd-reminder"]'),
      ).toBeNull();
      expect(
        sessionStorage.getItem(`${PASSWORD_REMINDER_DISMISS_PREFIX}20001`),
      ).toBe('1');
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('resolves time greetings and flattens up to 12 visible shortcut menus with platformOnly flags', () => {
    expect(resolveGreetingText(new Date(2026, 10, 30, 8, 0, 0))).toBe('早上好');
    expect(resolveGreetingText(new Date(2026, 10, 30, 14, 0, 0))).toBe(
      '下午好',
    );
    expect(resolveGreetingText(new Date(2026, 10, 30, 20, 0, 0))).toBe(
      '晚上好',
    );

    const menus: MenuRecordRaw[] = [
      {
        icon: 'lucide:layout-dashboard',
        name: '工作台',
        path: '/dashboard',
        show: true,
      },
      {
        icon: 'ep:setting',
        name: '组织权限',
        path: '/system',
        show: true,
        children: [
          {
            icon: 'ep:user',
            name: '用户管理',
            path: '/system/user',
            show: true,
          },
          {
            icon: 'ep:menu',
            name: '菜单管理',
            path: '/system/menu',
            platformOnly: true,
            show: true,
          },
          {
            icon: 'ep:hide',
            name: '隐藏路由',
            path: '/system/hidden',
            show: false,
          },
        ],
      },
      {
        icon: 'ep:link',
        name: '开发者文档',
        path: 'https://example.com/docs',
        show: true,
      },
      ...Array.from({ length: 15 }, (_, index) => ({
        icon: 'ep:document',
        name: `模块 ${index + 1}`,
        path: `/extra/mod-${index + 1}`,
        show: true,
      })),
    ];

    const flattened = flattenDashboardShortcuts(menus);
    expect(flattened).toHaveLength(DASHBOARD_MAX_SHORTCUTS);
    expect(flattened.some((item) => item.path === '/dashboard')).toBe(false);
    expect(flattened.some((item) => item.path === '/system/hidden')).toBe(
      false,
    );
    expect(flattened[0]).toEqual({
      groupTitle: '组织权限',
      icon: 'ep:user',
      isExternal: false,
      path: '/system/user',
      platformOnly: false,
      title: '用户管理',
    });
    expect(flattened[1]).toMatchObject({
      groupTitle: '组织权限',
      path: '/system/menu',
      platformOnly: true,
      title: '菜单管理',
    });
    expect(flattened[2]).toMatchObject({
      isExternal: true,
      path: 'https://example.com/docs',
      title: '开发者文档',
    });
  });

  it('renders shortcut grid, gates online session link by auth:online:list, and shows zero-menu logout fallback', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          component: { render: () => h('div') },
          name: 'Dashboard',
          path: '/dashboard',
        },
        {
          component: { render: () => h('div') },
          name: 'SysUser',
          path: '/system/user',
        },
        {
          component: { render: () => h('div') },
          name: 'SysOnline',
          path: '/system/online',
        },
        {
          component: { render: () => h('div') },
          name: 'Login',
          path: '/auth/login',
        },
      ],
    });
    await router.push('/dashboard');
    await router.isReady();

    const app = createApp({ render: () => h(DashboardView) });
    await initStores(app, { namespace: 'dashboard-shortcuts-test' });
    app.use(router);

    const authStore = useAuthStore();
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    const tenantStore = useTenantStore();

    authStore.setTenantEnabled(true);
    authStore.setHasAccessibleMenus(true);
    sessionStorage.clear();

    const baseProfile = createSampleProfile({
      nickname: '普通管理员',
      passwordNeedsChange: false,
      permissions: ['system:user:list'],
      roles: ['dept_admin'],
      tenantEnabled: true,
      tenantId: '100',
      tenantName: '华东分部',
      userId: '30001',
      username: 'dept_admin',
    });

    // authStore 通过 internal authSessionStore 持有 profile，借助 apiMocks.getAuthInfoApi 同步
    apiMocks.getAuthInfoApi.mockResolvedValue(baseProfile);
    accessStore.setAccessToken('tok-dept');
    await authStore.fetchUserInfo();
    userStore.setUserRoles(['dept_admin']);
    accessStore.setAccessCodes(['system:user:list']);
    accessStore.setAccessMenus([
      {
        icon: 'lucide:layout-dashboard',
        name: '工作台',
        path: '/dashboard',
        show: true,
      },
      {
        icon: 'ep:setting',
        name: '组织权限',
        path: '/system',
        show: true,
        children: [
          {
            icon: 'ep:user',
            name: '用户管理',
            path: '/system/user',
            show: true,
          },
          {
            icon: 'ep:menu',
            name: '菜单管理',
            path: '/system/menu',
            platformOnly: true,
            show: true,
          },
        ],
      },
      {
        icon: 'ep:link',
        name: '外链手册',
        path: 'https://example.com/manual',
        show: true,
      },
    ]);

    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);
    await nextTick();

    try {
      expect(container.textContent).toContain('快捷功能导航');
      expect(container.textContent).toContain('共 3 项可用入口');
      expect(container.textContent).toContain('平台专属');
      expect(container.textContent).toContain('华东分部 (100)');
      expect(
        container.querySelector('[data-testid="dashboard-online-link"]'),
      ).toBeNull();

      // 点击外链快捷入口
      const externalBtn = container.querySelector(
        '[data-testid="dashboard-shortcut-https://example.com/manual"]',
      ) as HTMLButtonElement | null;
      externalBtn?.click();
      await nextTick();
      expect(openSpy).toHaveBeenCalledTimes(1);

      // 点击路由快捷入口
      const userBtn = container.querySelector(
        '[data-testid="dashboard-shortcut-/system/user"]',
      ) as HTMLButtonElement | null;
      userBtn?.click();
      await vi.waitFor(() => {
        expect(router.currentRoute.value.path).toBe('/system/user');
      });

      // 仅授予 auth:online:list 但菜单不含 /system/online 时仍隐藏在线会话入口
      accessStore.setAccessCodes(['system:user:list', 'auth:online:list']);
      await nextTick();
      expect(
        container.querySelector('[data-testid="dashboard-online-link"]'),
      ).toBeNull();

      // 当可访问菜单与路由均包含 /system/online 时渲染在线会话快捷链接
      accessStore.setAccessMenus([
        ...accessStore.accessMenus,
        {
          icon: 'ep:monitor',
          name: '在线会话',
          path: '/system/online',
          show: true,
        },
      ]);
      await nextTick();
      const onlineLink = container.querySelector(
        '[data-testid="dashboard-online-link"]',
      ) as HTMLButtonElement | null;
      expect(onlineLink).not.toBeNull();
      onlineLink?.click();
      await vi.waitFor(() => {
        expect(router.currentRoute.value.path).toBe('/system/online');
      });

      // 零菜单时切换为受限提示卡且可触发退出登录
      tenantStore.resetLocalTenant();
      authStore.setHasAccessibleMenus(false);
      accessStore.setAccessMenus([]);
      await nextTick();
      expect(
        container.querySelector('[data-testid="dashboard-empty-menus-card"]'),
      ).not.toBeNull();

      apiMocks.logoutApi.mockResolvedValueOnce(undefined);
      const logoutBtn = container.querySelector(
        '[data-testid="dashboard-empty-logout-btn"]',
      ) as HTMLButtonElement | null;
      expect(logoutBtn).not.toBeNull();
      logoutBtn?.click();
      await vi.waitFor(() => {
        expect(accessStore.accessToken).toBeNull();
      });
    } finally {
      openSpy.mockRestore();
      app.unmount();
      container.remove();
    }
  });

  it('hides online session shortcut when super_admin switches to a tenant package without /system/online and restores it on reset', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });
    createRouterGuard(router);

    const app = createApp({ render: () => h(DashboardView) });
    await initStores(app, { namespace: `dash-tenant-online-${Date.now()}` });
    app.use(router);
    registerAuthNavigation(router);
    registerTenantRouteController({
      reloadAccessRoutes,
      resetDynamicRoutes,
    });

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();

    const fullPlatformMenus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [],
            component: 'system/user/index',
            icon: 'User',
            id: '1001',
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
            component: 'system/online/index',
            icon: 'Monitor',
            id: '1002',
            keepAlive: false,
            menuType: 'C',
            name: 'OnlineSession',
            parentId: '1000',
            path: '/system/online',
            sort: 2,
            title: '在线会话',
            visible: 0,
          },
        ],
        component: 'BasicLayout',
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

    const compactTenantMenus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [],
            component: 'system/user/index',
            icon: 'User',
            id: '1001',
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
        component: 'BasicLayout',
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

    const superProfile = createSampleProfile({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
      tenantId: '0',
      tenantName: '平台默认租户',
    });

    accessStore.setAccessToken('tok-super-observe');
    apiMocks.getAuthInfoApi.mockResolvedValue(superProfile);
    apiMocks.getAuthRoutesApi.mockResolvedValueOnce(fullPlatformMenus);

    await router.push('/dashboard');
    await router.isReady();

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);
    await nextTick();

    try {
      // 平台默认租户视角下可访问 /system/online，按钮显示
      expect(authStore.permissions).toContain('*:*:*');
      expect(
        container.querySelector('[data-testid="dashboard-online-link"]'),
      ).not.toBeNull();

      // 切换至不含 /system/online 的精简套餐租户进入观察态
      apiMocks.getAuthRoutesApi.mockResolvedValueOnce(compactTenantMenus);
      const switched = await tenantStore.switchTenant('2001', router);
      expect(switched).toBe(true);
      await nextTick();

      expect(tenantStore.isObservingTenant).toBe(true);
      expect(authStore.permissions).toContain('*:*:*');
      expect(
        container.querySelector('[data-testid="dashboard-online-link"]'),
      ).toBeNull();

      // 切回平台默认租户 0 后，在线会话入口恢复显示
      apiMocks.getAuthRoutesApi.mockResolvedValueOnce(fullPlatformMenus);
      const restored = await tenantStore.resetToPlatform(router);
      expect(restored).toBe(true);
      await nextTick();

      expect(tenantStore.isObservingTenant).toBe(false);
      expect(
        container.querySelector('[data-testid="dashboard-online-link"]'),
      ).not.toBeNull();
    } finally {
      app.unmount();
      container.remove();
    }
  }, 15_000);
});
