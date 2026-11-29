import type { AdminProfileVO, RouteMenuVO } from '#/api';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import {
  convertRouteMenusToVbenRoutes,
  hasAccessibleBusinessMenus,
} from '#/router/access';
import { createRouterGuard } from '#/router/guard';
import { routes } from '#/router/routes';
import {
  ACTIVE_TENANT_STORAGE_KEY,
  PASSWORD_REMINDER_DISMISS_PREFIX,
  registerAuthNavigation,
  useAuthStore,
  useTenantStore,
} from '#/store';

import ForbiddenView from '../../_core/fallback/forbidden.vue';
import DashboardView from '../index.vue';

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
  logoutApi: vi.fn<() => Promise<void>>(),
}));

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
});
