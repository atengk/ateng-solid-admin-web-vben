import type {
  AdminProfileVO,
  DictDataOptionVO,
  RouteMenuVO,
  TenantOptionVO,
} from '#/api';

import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore, useTabbarStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import { reloadAccessRoutes } from '#/router/access';
import { resetDynamicRoutes } from '#/router/reset';
import { routes } from '#/router/routes';
import {
  ACTIVE_TENANT_STORAGE_KEY,
  registerAuthNavigation,
  registerTenantRouteController,
  useAuthStore,
  useTenantStore,
} from '#/store';
import { getDictData } from '#/utils';

const tenantApiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getDictDataByTypeApi:
    vi.fn<(dictType: string) => Promise<DictDataOptionVO[]>>(),
  getTenantOptionsApi: vi.fn<() => Promise<TenantOptionVO[]>>(),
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

vi.mock('#/views/system/tenant/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/system/user/index.vue', () => ({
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

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: tenantApiMocks.getAuthInfoApi,
    getAuthRoutesApi: tenantApiMocks.getAuthRoutesApi,
    getDictDataByTypeApi: tenantApiMocks.getDictDataByTypeApi,
    getTenantOptionsApi: tenantApiMocks.getTenantOptionsApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    nickname: '平台超管',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1',
    username: 'superadmin',
    ...overrides,
  };
}

function createMenus(includePlatformTenant: boolean): RouteMenuVO[] {
  const children: RouteMenuVO[] = [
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
  ];
  if (includePlatformTenant) {
    children.push({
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
      redirect: '/system/user',
      sort: 1,
      title: '系统管理',
      visible: 0,
    },
  ];
}

function createSampleGenderDict(): DictDataOptionVO[] {
  return [
    {
      dictLabel: '男',
      dictType: 'sys_user_gender',
      dictValue: '0',
      id: '11001',
      isDefault: 0,
      sort: 1,
      status: 0,
    },
  ];
}

async function setupTenantTestHarness(namespace: string) {
  const testRouter = createRouter({
    history: createMemoryHistory(),
    routes: cloneDeep(routes),
  });

  const app = createApp({ render: () => h('div') });
  await initStores(app, { namespace });
  app.use(testRouter);
  registerAuthNavigation(testRouter, () => resetDynamicRoutes(testRouter));
  registerTenantRouteController({
    reloadAccessRoutes,
    resetDynamicRoutes,
  });

  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);

  await testRouter.push('/dashboard');
  await testRouter.isReady();

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    testRouter,
  };
}

describe('multi-tenant runtime state machine & 7-step switching sequence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('locks tenant to 0 when tenantEnabled=false and forbids non-super_admin or admin role switching', async () => {
    const { cleanup, testRouter } = await setupTenantTestHarness(
      'tenant-guard-boundary',
    );
    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      const accessStore = useAccessStore();

      accessStore.setAccessToken('tok-boundary');
      localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, '1001');

      // 1. 单租户关闭时即使角色为 super_admin 也锁定 0 且禁止切换
      authStore.setTenantEnabled(false);
      tenantStore.initForUser(createSampleProfile({ tenantEnabled: false }));
      expect(tenantStore.activeTenantId).toBe('0');
      expect(tenantStore.isSuperAdminTenantSwitchAllowed).toBe(false);
      expect(await tenantStore.switchTenant('1001', testRouter)).toBe(false);
      expect(await tenantStore.loadTenantOptions()).toEqual([]);
      expect(tenantApiMocks.getAuthInfoApi).not.toHaveBeenCalled();

      // 2. 普通租户账号（含 admin 角色但非 super_admin）严禁切换或读取跨租户选项
      authStore.setTenantEnabled(true);
      const normalUser = createSampleProfile({
        roles: ['tenant_admin'],
        tenantId: '1001',
        tenantName: '华东租户',
      });
      tenantStore.initForUser(normalUser);
      expect(tenantStore.ownerTenantId).toBe('1001');
      expect(tenantStore.activeTenantId).toBe('1001');
      expect(tenantStore.isSuperAdminTenantSwitchAllowed).toBe(false);
      expect(await tenantStore.switchTenant('0', testRouter)).toBe(false);
      expect(await tenantStore.loadTenantOptions()).toEqual([]);

      // 3. 平台中普通 admin 角色（非 super_admin）同样严禁免检切租户
      const adminNotSuper = createSampleProfile({
        roles: ['admin'],
        tenantId: '0',
      });
      tenantStore.initForUser(adminNotSuper);
      expect(tenantStore.isSuperAdminTenantSwitchAllowed).toBe(false);
      expect(await tenantStore.switchTenant('1001', testRouter)).toBe(false);
    } finally {
      cleanup();
    }
  });

  it('executes strict 7-step sequence for super_admin, preserves visible paths and redirects away from hidden paths', async () => {
    const { cleanup, testRouter } = await setupTenantTestHarness(
      'tenant-7-step-sequence',
    );
    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      const accessStore = useAccessStore();
      const tabbarStore = useTabbarStore();

      accessStore.setAccessToken('tok-super');
      authStore.setTenantEnabled(true);
      tenantApiMocks.getTenantOptionsApi.mockResolvedValue([
        { id: '1001', tenantCode: 'T1001', tenantName: '华东示例租户' },
      ]);
      tenantApiMocks.getDictDataByTypeApi.mockResolvedValue(
        createSampleGenderDict(),
      );

      // 初始为平台租户 '0'，已加载含 /system/tenant 的动态路由
      tenantApiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile(),
      );
      tenantApiMocks.getAuthRoutesApi.mockResolvedValueOnce(createMenus(true));
      await authStore.fetchUserInfo();
      await reloadAccessRoutes(testRouter);
      await tenantStore.loadTenantOptions();

      // 预热字典缓存与打开固定/非固定页签，并停留在平台专属路径 /system/tenant
      await getDictData('sys_user_gender');
      expect(tenantApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);

      tabbarStore.addTab({
        fullPath: '/dashboard',
        meta: { affixTab: true, keepAlive: true, title: '工作台' },
        name: 'Dashboard',
        path: '/dashboard',
      } as never);
      tabbarStore.addTab({
        fullPath: '/system/tenant',
        meta: { keepAlive: true, title: '租户管理' },
        name: 'SysTenant',
        path: '/system/tenant',
      } as never);
      await testRouter.push('/system/tenant');

      const observedSteps: string[] = [];

      tenantApiMocks.getAuthInfoApi.mockImplementationOnce(async () => {
        // 步骤 1~4 必须在步骤 5 发起并发请求前已执行完毕
        expect(tenantStore.activeTenantId).toBe('1001');
        expect(localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY)).toBe('1001');
        expect(tabbarStore.tabs.every((t) => Boolean(t.meta?.affixTab))).toBe(
          true,
        );
        expect(testRouter.hasRoute('SysTenant')).toBe(false);
        expect(accessStore.isAccessChecked).toBe(false);
        observedSteps.push('info-started-after-cleanup');

        return createSampleProfile({
          tenantId: '1001',
          tenantName: '华东示例租户',
        });
      });

      tenantApiMocks.getAuthRoutesApi.mockImplementationOnce(async () => {
        expect(tenantStore.activeTenantId).toBe('1001');
        expect(testRouter.hasRoute('SysTenant')).toBe(false);
        expect(accessStore.isAccessChecked).toBe(false);
        observedSteps.push('routes-fetched');
        return createMenus(false);
      });

      const switched = await tenantStore.switchTenant('1001', testRouter);
      expect(switched).toBe(true);
      expect(observedSteps).toHaveLength(2);
      expect(new Set(observedSteps)).toEqual(
        new Set(['info-started-after-cleanup', 'routes-fetched']),
      );
      // 步骤 2 已清空字典缓存，再次获取须重新请求接口
      await getDictData('sys_user_gender');
      expect(tenantApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(2);
      // 步骤 6：/system/tenant 在观察态不可见，自动回退 /dashboard
      expect(testRouter.currentRoute.value.path).toBe('/dashboard');
      // 步骤 7：刷新展示名称并确认归属租户仍锁定平台 '0'
      expect(tenantStore.ownerTenantId).toBe('0');
      expect(tenantStore.isSuperAdminTenantSwitchAllowed).toBe(true);
      expect(tenantStore.activeTenantName).toBe('华东示例租户');
      expect(tenantStore.isObservingTenant).toBe(true);

      // 若停留在目标租户依然可见的 /system/user，切换回平台 '0' 时应留在当前页面不误跳
      await testRouter.push('/system/user');
      tenantApiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile(),
      );
      tenantApiMocks.getAuthRoutesApi.mockResolvedValueOnce(createMenus(true));

      const backToPlatform = await tenantStore.resetToPlatform(testRouter);
      expect(backToPlatform).toBe(true);
      expect(tenantStore.activeTenantId).toBe('0');
      expect(tenantStore.activeTenantName).toBe('平台默认租户');
      expect(tenantStore.isObservingTenant).toBe(false);
      expect(testRouter.currentRoute.value.path).toBe('/system/user');
      expect(tabbarStore.tabs.some((tab) => tab.path === '/system/user')).toBe(
        true,
      );
    } finally {
      cleanup();
    }
  });

  it('recovers to platform tenant 0 on 100002 without logging out and rolls back on non-100002 failure', async () => {
    const { cleanup, testRouter } = await setupTenantTestHarness(
      'tenant-error-recovery',
    );
    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      const accessStore = useAccessStore();

      accessStore.setAccessToken('tok-super-keep');
      authStore.setTenantEnabled(true);
      tenantApiMocks.getTenantOptionsApi.mockResolvedValue([
        { id: '1001', tenantCode: 'T1001', tenantName: '华东示例租户' },
        { id: '9999', tenantCode: 'T9999', tenantName: '已停用租户' },
      ]);

      tenantApiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile(),
      );
      tenantApiMocks.getAuthRoutesApi.mockResolvedValueOnce(createMenus(true));
      await authStore.fetchUserInfo();
      await reloadAccessRoutes(testRouter);
      await tenantStore.loadTenantOptions();

      // A. 切到 9999 时遇 100002：单飞恢复平台 '0'，保持 token 不丢
      tenantApiMocks.getAuthInfoApi
        .mockRejectedValueOnce(
          new AdminApiError({ code: 100_002, msg: '目标租户不存在或已停用' }),
        )
        .mockResolvedValueOnce(createSampleProfile());
      tenantApiMocks.getAuthRoutesApi
        .mockResolvedValueOnce(createMenus(false))
        .mockResolvedValueOnce(createMenus(true));

      const invalidResult = await tenantStore.switchTenant('9999', testRouter);
      expect(invalidResult).toBe(false);
      expect(tenantStore.activeTenantId).toBe('0');
      expect(tenantStore.activeTenantName).toBe('平台默认租户');
      expect(accessStore.accessToken).toBe('tok-super-keep');

      // B. 切到 1001 成功进入观察态，再切到 9999 遇 500 网络异常 ➔ 回滚至原观察租户 1001
      tenantApiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile({ tenantId: '1001', tenantName: '华东示例租户' }),
      );
      tenantApiMocks.getAuthRoutesApi.mockResolvedValueOnce(createMenus(false));
      expect(await tenantStore.switchTenant('1001', testRouter)).toBe(true);
      expect(tenantStore.activeTenantId).toBe('1001');

      tenantApiMocks.getAuthInfoApi
        .mockRejectedValueOnce(
          new AdminApiError({ code: 500, msg: '网络超时' }),
        )
        .mockResolvedValueOnce(
          createSampleProfile({ tenantId: '1001', tenantName: '华东示例租户' }),
        );
      tenantApiMocks.getAuthRoutesApi
        .mockResolvedValueOnce(createMenus(true))
        .mockResolvedValueOnce(createMenus(false));

      await expect(
        tenantStore.switchTenant('9999', testRouter),
      ).rejects.toThrow('网络超时');
      expect(tenantStore.activeTenantId).toBe('1001');
      expect(tenantStore.activeTenantName).toBe('华东示例租户');

      // C. 运行态遇 100002 触发 handleHttpInvalidTenantSwitch：守卫期间跳过、常规态恢复 '0' 并跳回 /dashboard
      await testRouter.push('/system/user');
      tenantStore.setGuardInitializationActive(true);
      await tenantStore.handleHttpInvalidTenantSwitch(testRouter);
      expect(tenantStore.activeTenantId).toBe('1001');
      tenantStore.setGuardInitializationActive(false);

      tenantApiMocks.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile(),
      );
      tenantApiMocks.getAuthRoutesApi.mockResolvedValueOnce(createMenus(true));
      await tenantStore.handleHttpInvalidTenantSwitch(testRouter);
      expect(tenantStore.activeTenantId).toBe('0');
      expect(tenantStore.activeTenantName).toBe('平台默认租户');
      expect(accessStore.accessToken).toBe('tok-super-keep');
      expect(testRouter.currentRoute.value.path).toBe('/dashboard');
    } finally {
      cleanup();
    }
  });
});
