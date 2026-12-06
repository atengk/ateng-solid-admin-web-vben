import type { AdminProfileVO, RouteMenuVO, TenantOptionVO } from '#/api';
import type { SolidSlotContext } from '#/extensions';

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import {
  initStores,
  useAccessStore,
  useTabbarStore,
  useUserStore,
} from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { solidSlotRegistry, useResolvedExtensionSlots } from '#/extensions';
import { setupI18n } from '#/locales';
import { refreshAccessAndRoutes, reloadAccessRoutes } from '#/router/access';
import { createRouterGuard } from '#/router/guard';
import { resetDynamicRoutes } from '#/router/reset';
import { routes } from '#/router/routes';
import {
  ACTIVE_TENANT_STORAGE_KEY,
  registerAuthNavigation,
  registerTenantRouteController,
  useAuthSessionStore,
  useAuthStore,
  useTenantStore,
} from '#/store';
import { registerSolidIcons } from '#/utils';

import {
  installSameOriginFetchInterceptor,
  resolveSameOriginAdminUrl,
} from '../iframe-auth-bridge';
import extOpenApiModule from '../index';
import ExtOpenApiDocs from '../views/index.vue';

/**
 * VBen ext-openapi 同源内嵌文档、super_admin 守卫、切租户页签保留与代理边界单元测试（#155）。
 *
 * @author Ateng
 * @since 2026-12-06
 */

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getTenantOptionsApi: vi.fn<() => Promise<TenantOptionVO[]>>(),
}));

vi.mock('#/layouts', () => ({
  BasicLayout: {
    render: () =>
      h('div', { 'data-testid': 'mock-basic-layout' }, [h(RouterView)]),
  },
  IFrameView: { render: () => h('div') },
}));

vi.mock('#/layouts/basic.vue', () => ({
  default: {
    render: () =>
      h('div', { 'data-testid': 'mock-basic-layout' }, [h(RouterView)]),
  },
}));

vi.mock('#/layouts/auth.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/dashboard/index.vue', () => ({
  default: { render: () => h('div', { 'data-testid': 'mock-dashboard' }) },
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
  default: { render: () => h('div', { 'data-testid': 'mock-403' }) },
}));

vi.mock('#/views/_core/fallback/not-found.vue', () => ({
  default: { render: () => h('div', { 'data-testid': 'mock-404' }) },
}));

vi.mock('#/views/system/user/index.vue', () => ({
  default: { render: () => h('div', { 'data-testid': 'mock-system-user' }) },
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getAuthRoutesApi: apiMocks.getAuthRoutesApi,
    getTenantOptionsApi: apiMocks.getTenantOptionsApi,
  };
});

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['openapi'],
    nickname: '超级管理员',
    passwordNeedsChange: false,
    permissions: ['system:user:list'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1',
    username: 'admin',
    ...overrides,
  };
}

function createSampleMenus(): RouteMenuVO[] {
  return [
    {
      children: [],
      component: 'system/user/index',
      icon: 'ep:user',
      id: '101',
      keepAlive: true,
      menuType: 'C',
      name: 'SysUser',
      parentId: '0',
      path: '/system/user',
      sort: 1,
      title: '用户管理',
      visible: 0,
    },
  ];
}

function createSlotContext(
  overrides: Partial<SolidSlotContext> = {},
): SolidSlotContext {
  const enabledExtensions = overrides.enabledExtensions ?? ['openapi'];
  const roles = overrides.roles ?? ['super_admin'];
  const permissions = overrides.permissions ?? ['system:user:list'];
  return {
    enabledExtensions,
    enabledGrantTypes: ['password'],
    hasExtension: (id) => enabledExtensions.includes(id),
    hasPermission: (code) =>
      Array.isArray(code)
        ? code.some((c) => permissions.includes(c))
        : permissions.includes(code),
    hasRole: (role) =>
      Array.isArray(role)
        ? role.some((r) => roles.includes(r))
        : roles.includes(role),
    loginExtensionMetadata: {},
    permissions,
    roles,
    tenantEnabled: true,
    ...overrides,
  };
}

async function setupHarness(namespace: string) {
  registerSolidIcons();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: cloneDeep(routes),
  });
  createRouterGuard(router);

  const app = createApp({ render: () => h(RouterView) });
  await initStores(app, { namespace });
  await setupI18n(app);
  app.use(router);
  registerAuthNavigation(router, () => resetDynamicRoutes(router));
  registerTenantRouteController({
    reloadAccessRoutes,
    resetDynamicRoutes,
  });

  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);
  await router.isReady();

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    router,
  };
}

describe('ext-openapi module, super_admin guard, cross-tenant tab retention & proxy boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('controls header-right slot visibility strictly by extension flag, super_admin role & menus (retains in observation mode)', async () => {
    expect(extOpenApiModule.id).toBe('openapi');

    const superSlots = solidSlotRegistry.resolveSlots(
      'header-right',
      createSlotContext({
        enabledExtensions: ['openapi'],
        roles: ['super_admin'],
      }),
    );
    expect(superSlots.map((item) => item.key)).toContain(
      'ext-openapi-header-entry',
    );

    const tenantAdminSlots = solidSlotRegistry.resolveSlots(
      'header-right',
      createSlotContext({
        enabledExtensions: ['openapi'],
        roles: ['tenant_admin'],
      }),
    );
    expect(tenantAdminSlots.map((item) => item.key)).not.toContain(
      'ext-openapi-header-entry',
    );

    const disabledSlots = solidSlotRegistry.resolveSlots(
      'header-right',
      createSlotContext({
        enabledExtensions: [],
        roles: ['super_admin'],
      }),
    );
    expect(disabledSlots.map((item) => item.key)).not.toContain(
      'ext-openapi-header-entry',
    );

    // 验证运行时 composable 在零菜单隔离与超管跨租户观察态下的显隐表现
    let observedSlotKeys: string[] = [];
    const { cleanup, router } = await setupHarness('openapi-slot-runtime');
    apiMocks.getAuthInfoApi.mockResolvedValue(
      createProfile({ enabledExtensions: ['openapi'], roles: ['super_admin'] }),
    );
    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();
    accessStore.setAccessToken('tok-slot-test');
    await authStore.fetchUserInfo();
    accessStore.setIsAccessChecked(true);
    tenantStore.initForUser(
      createProfile({ tenantId: '1001', tenantName: '观察租户' }),
    );

    const Probe = {
      setup() {
        const { resolvedSlots } = useResolvedExtensionSlots('header-right');
        return () => {
          observedSlotKeys = resolvedSlots.value.map((s) => s.key);
          return h('div');
        };
      },
    };
    const probeApp = createApp(Probe);
    probeApp.use(router);
    const probeContainer = document.createElement('div');
    document.body.append(probeContainer);
    probeApp.mount(probeContainer);

    authStore.setHasAccessibleMenus(true);
    await nextTick();
    expect(observedSlotKeys).toContain('ext-openapi-header-entry');

    authStore.setHasAccessibleMenus(false);
    await nextTick();
    expect(observedSlotKeys).not.toContain('ext-openapi-header-entry');

    probeApp.unmount();
    probeContainer.remove();
    cleanup();
  });

  it('redirects unmounted /ext/openapi to /404, non-super_admin or zero-menu accounts to /403, and permits super_admin', async () => {
    // 1. 扩展未启用：访问 /ext/openapi 落入 /404
    {
      const { cleanup, router } = await setupHarness('openapi-guard-disabled');
      apiMocks.getAuthInfoApi.mockResolvedValue(
        createProfile({ enabledExtensions: [] }),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

      const accessStore = useAccessStore();
      accessStore.setAccessToken('tok-super');

      await router.push('/ext/openapi');
      await router.isReady();
      expect(router.currentRoute.value.name).toBe('FallbackNotFound');
      cleanup();
    }

    // 2. 扩展已启用但非 super_admin：初始直达与二次跳转均拦截到 /403
    {
      const { cleanup, router } = await setupHarness('openapi-guard-non-super');
      apiMocks.getAuthInfoApi.mockResolvedValue(
        createProfile({
          enabledExtensions: ['openapi'],
          roles: ['tenant_admin'],
        }),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

      const accessStore = useAccessStore();
      accessStore.setAccessToken('tok-tenant');

      await router.push('/ext/openapi');
      await router.isReady();
      expect(router.currentRoute.value.path).toBe('/403');

      await router.push('/system/user');
      expect(router.currentRoute.value.path).toBe('/system/user');
      await router.push('/ext/openapi');
      expect(router.currentRoute.value.path).toBe('/403');
      cleanup();
    }

    // 3. 零菜单账号始终锁死在 /403
    {
      const { cleanup, router } = await setupHarness('openapi-guard-zero-menu');
      apiMocks.getAuthInfoApi.mockResolvedValue(
        createProfile({
          enabledExtensions: ['openapi'],
          roles: ['super_admin'],
        }),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValue([]);

      const accessStore = useAccessStore();
      accessStore.setAccessToken('tok-zero');

      await router.push('/ext/openapi');
      await router.isReady();
      expect(router.currentRoute.value.path).toBe('/403');
      cleanup();
    }

    // 4. super_admin 且有可用菜单：放行进入 /ext/openapi
    {
      const { cleanup, router } = await setupHarness('openapi-guard-super');
      apiMocks.getAuthInfoApi.mockResolvedValue(
        createProfile({
          enabledExtensions: ['openapi'],
          roles: ['super_admin'],
        }),
      );
      apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

      const accessStore = useAccessStore();
      accessStore.setAccessToken('tok-super-ok');

      await router.push('/ext/openapi');
      await router.isReady();
      expect(router.currentRoute.value.path).toBe('/ext/openapi');
      expect(router.currentRoute.value.meta.roles).toEqual(['super_admin']);
      cleanup();
    }
  });

  it('preserves open /ext/openapi tab across super_admin cross-tenant switchTenant and prunes if extension disabled', async () => {
    const { cleanup, router } = await setupHarness('openapi-tenant-retain');
    apiMocks.getAuthInfoApi.mockResolvedValue(
      createProfile({ enabledExtensions: ['openapi'], roles: ['super_admin'] }),
    );
    apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());
    apiMocks.getTenantOptionsApi.mockResolvedValue([
      { id: '0', tenantCode: 'default', tenantName: '平台默认租户' },
      { id: '1001', tenantCode: 'demo', tenantName: '演示租户' },
    ]);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();
    const tabbarStore = useTabbarStore();
    const userStore = useUserStore();

    accessStore.setAccessToken('tok-super');
    const profile = await authStore.fetchUserInfo();
    userStore.setUserInfo({
      avatar: '',
      realName: profile.nickname,
      roles: profile.roles,
      userId: profile.userId,
      username: profile.username,
    });
    tenantStore.initForUser(profile);

    await reloadAccessRoutes(router);
    accessStore.setIsAccessChecked(true);

    await router.push('/system/user');
    tabbarStore.addTab(router.currentRoute.value);
    await router.push('/ext/openapi');
    tabbarStore.addTab(router.currentRoute.value);
    expect(tabbarStore.tabs.some((tab) => tab.path === '/system/user')).toBe(
      true,
    );
    expect(tabbarStore.tabs.some((tab) => tab.path === '/ext/openapi')).toBe(
      true,
    );

    // 切换至业务租户 1001：普通业务页签关闭，/ext/openapi 保留
    await tenantStore.switchTenant('1001', router);
    expect(tenantStore.activeTenantId).toBe('1001');
    expect(router.currentRoute.value.path).toBe('/ext/openapi');
    expect(tabbarStore.tabs.some((tab) => tab.path === '/system/user')).toBe(
      false,
    );
    expect(tabbarStore.tabs.some((tab) => tab.path === '/ext/openapi')).toBe(
      true,
    );

    // 若服务端后续关闭 openapi 扩展，refreshAccessAndRoutes 应清理 /ext/openapi
    apiMocks.getAuthInfoApi.mockResolvedValue(
      createProfile({ enabledExtensions: [], roles: ['super_admin'] }),
    );
    await refreshAccessAndRoutes(router);
    expect(tabbarStore.tabs.some((tab) => tab.path === '/ext/openapi')).toBe(
      false,
    );
    cleanup();
  });

  it('dynamically injects satoken-admin & X-Tenant-Id for same-origin /admin/** requests and backs off when disabled', async () => {
    expect(
      resolveSameOriginAdminUrl(
        '/admin/system/user/page',
        'https://admin.local',
      ),
    ).not.toBeNull();
    expect(
      resolveSameOriginAdminUrl(
        'https://evil.example/admin/system/user/page',
        'https://admin.local',
      ),
    ).toBeNull();
    expect(
      resolveSameOriginAdminUrl('/v3/api-docs/default', 'https://admin.local'),
    ).toBeNull();

    let follow = true;
    let currentToken = 'token-v1';
    let currentTenant = '0';
    const capturedCalls: Array<{
      credentials?: RequestCredentials;
      headers: Headers;
      url: string;
    }> = [];

    const fakeWindow = {
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(
          input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((val, key) =>
            headers.set(key, val),
          );
        }
        const credentials =
          input instanceof Request ? input.credentials : init?.credentials;
        let url: string;
        if (typeof input === 'string') {
          url = input;
        } else if (input instanceof URL) {
          url = input.href;
        } else {
          url = input.url;
        }
        capturedCalls.push({ credentials, headers, url });
        return new Response('ok', { status: 200 });
      }) as typeof fetch,
      location: { origin: 'https://admin.local' },
    };

    expect(
      installSameOriginFetchInterceptor(fakeWindow, {
        followCurrentSession: () => follow,
        getAccessToken: () => currentToken,
        getActiveTenantId: () => currentTenant,
      }),
    ).toBe(true);
    // 幂等二次挂载
    expect(
      installSameOriginFetchInterceptor(fakeWindow, {
        followCurrentSession: () => follow,
        getAccessToken: () => currentToken,
        getActiveTenantId: () => currentTenant,
      }),
    ).toBe(true);

    // 1. 跟随当前登录态命中 /admin/**：注入裸 satoken-admin + X-Tenant-Id 并剥离隐式 Cookie
    await fakeWindow.fetch('/admin/system/user/page');
    expect(capturedCalls[0]?.headers.get('satoken-admin')).toBe('token-v1');
    expect(capturedCalls[0]?.headers.get('Authorization')).toBeNull();
    expect(capturedCalls[0]?.headers.get('X-Tenant-Id')).toBe('0');
    expect(capturedCalls[0]?.credentials).toBe('omit');

    // 2. 切租户或轮换令牌后无需重刷 iframe，再次调试自动携带最新值
    currentToken = 'token-v2';
    currentTenant = '1008';
    await fakeWindow.fetch(
      new URL('https://admin.local/admin/system/role/list'),
    );
    expect(capturedCalls[1]?.headers.get('satoken-admin')).toBe('token-v2');
    expect(capturedCalls[1]?.headers.get('X-Tenant-Id')).toBe('1008');
    expect(capturedCalls[1]?.credentials).toBe('omit');

    // 3. 外链与 /v3/api-docs 绝不注入凭据
    await fakeWindow.fetch('https://external.example.com/admin/hack');
    expect(capturedCalls[2]?.headers.get('satoken-admin')).toBeNull();
    await fakeWindow.fetch('/v3/api-docs');
    expect(capturedCalls[3]?.headers.get('satoken-admin')).toBeNull();

    // 4. 关闭"跟随当前登录态"开关后，完整退避到 Swagger UI 原生 Authorize（且禁止偷带 Cookie）
    follow = false;
    await fakeWindow.fetch('/admin/system/menu/list', {
      headers: { 'satoken-admin': 'manual-authorize-token' },
    });
    expect(capturedCalls[4]?.headers.get('satoken-admin')).toBe(
      'manual-authorize-token',
    );
    expect(capturedCalls[4]?.headers.get('X-Tenant-Id')).toBeNull();
    expect(capturedCalls[4]?.credentials).toBe('omit');
  });

  it('renders same-origin Swagger UI iframe toolbar with follow-session switch enabled by default', async () => {
    registerSolidIcons();
    localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, '1002');
    const app = createApp(ExtOpenApiDocs);
    await initStores(app, { namespace: 'openapi-view-ui' });
    await setupI18n(app);

    const accessStore = useAccessStore();
    const authSessionStore = useAuthSessionStore();
    const tenantStore = useTenantStore();
    accessStore.setAccessToken('tok-ui-test');
    authSessionStore.setTenantEnabled(true);
    tenantStore.initForUser(
      createProfile({ tenantId: '1002', tenantName: '观察租户' }),
    );

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);
    await nextTick();

    const iframe = container.querySelector<HTMLIFrameElement>(
      '[data-testid="openapi-swagger-iframe"]',
    );
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toBe('/swagger-ui/index.html');
    expect(
      container.querySelector('[data-testid="openapi-tenant-badge"]')
        ?.textContent,
    ).toContain('1002');
    expect(
      container.querySelector('[data-testid="openapi-auth-badge"]')
        ?.textContent,
    ).toContain('令牌已就绪');
    expect(
      container
        .querySelector('[data-testid="openapi-follow-session-switch"]')
        ?.getAttribute('aria-checked'),
    ).toBe('true');

    app.unmount();
    container.remove();
  });

  it('isolates OpenAPI proxy rules inside EXT:OPENAPI_PROXY fence in vite.config.ts and keeps Nginx prod template free of doc proxies', () => {
    const appRoot = resolve(
      dirname(fileURLToPath(import.meta.url)),
      '../../../../../..',
    );
    const viteConfigText = readFileSync(
      resolve(appRoot, 'apps/web-solid/vite.config.ts'),
      'utf8',
    );
    const nginxTemplateText = readFileSync(
      resolve(appRoot, 'deploy/docker/default.conf.template'),
      'utf8',
    );

    const startIdx = viteConfigText.indexOf(
      '// === EXT:OPENAPI_PROXY:START ===',
    );
    const endIdx = viteConfigText.indexOf('// === EXT:OPENAPI_PROXY:END ===');
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);

    const proxyBlock = viteConfigText.slice(startIdx, endIdx);
    for (const prefix of [
      '/swagger-ui',
      '/v3/api-docs',
      '/docs',
      '/doc',
      '/webjars',
      '/swagger-resources',
    ]) {
      expect(proxyBlock).toContain(`'${prefix}'`);
    }

    for (const forbiddenProdPrefix of [
      '/swagger-ui',
      '/v3/api-docs',
      '/docs',
      '/doc',
      '/webjars',
      '/swagger-resources',
    ]) {
      expect(nginxTemplateText).not.toContain(forbiddenProdPrefix);
    }
  });
});
