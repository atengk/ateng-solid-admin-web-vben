/* eslint-disable vue/one-component-per-file */
import type {
  AdminProfileVO,
  CaptchaVO,
  LoginConfigVO,
  PersonalProfileVO,
  RouteMenuVO,
} from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { computed, createApp, defineComponent, h, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore, useUserStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  normalizeExtensionId,
  normalizeExtensionIds,
  normalizeLoginExtensions,
} from '#/api';
import {
  buildMergedPageMap,
  normalizeViewComponentPath,
  registerExtraViewModules,
  resetExtraViewModules,
  SOLID_SLOT_TARGETS,
  solidSlotRegistry,
  useResolvedExtensionSlots,
} from '#/extensions';
import { BasicLayout } from '#/layouts';
import {
  COMING_SOON_COMPONENT,
  convertRouteMenusToVbenRoutes,
  reloadAccessRoutes,
} from '#/router/access';
import { resetDynamicRoutes } from '#/router/reset';
import { routes } from '#/router/routes';
import { registerAuthNavigation, useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';
import LoginView from '#/views/_core/authentication/login.vue';
import ProfileView from '#/views/_core/profile/index.vue';

/**
 * VBen 可插拔扩展体系全链路单测：API 能力归一、视图短路径解析、五处核心壳位异步插槽及架构红线守卫。
 *
 * @author Ateng
 * @since 2026-12-03
 */

const mockedApi = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  getDictDataByTypeApi: vi.fn(),
  getLoginConfigApi: vi.fn<() => Promise<LoginConfigVO>>(),
  getPersonalProfileApi: vi.fn<() => Promise<PersonalProfileVO>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
}));

const capturedHeaderSlotState = vi.hoisted(() => ({
  headerSlotNames: [] as string[],
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: mockedApi.getAuthInfoApi,
    getAuthRoutesApi: mockedApi.getAuthRoutesApi,
    getCaptcha: mockedApi.getCaptcha,
    getDictDataByTypeApi: mockedApi.getDictDataByTypeApi,
    getLoginConfigApi: mockedApi.getLoginConfigApi,
    getPersonalProfileApi: mockedApi.getPersonalProfileApi,
    getTenantOptionsApi: mockedApi.getTenantOptionsApi,
    loginApi: mockedApi.loginApi,
    logoutApi: mockedApi.logoutApi,
  };
});

vi.mock('@vben/layouts', () => {
  const BasicLayout = defineComponent({
    name: 'BasicLayoutExtensionTestStub',
    inheritAttrs: false,
    setup(_, { slots }) {
      return () => {
        const names = Object.keys(slots).filter((key) =>
          key.startsWith('header-right-'),
        );
        capturedHeaderSlotState.headerSlotNames = names;
        return h(
          'div',
          { 'data-testid': 'basic-layout-stub' },
          names.map((name) =>
            h('div', { 'data-testid': `slot-host-${name}` }, slots[name]?.()),
          ),
        );
      };
    },
  });

  const LockScreen = defineComponent({
    name: 'LockScreenStub',
    setup: () => () => h('div'),
  });

  const UserDropdown = defineComponent({
    name: 'UserDropdownStub',
    setup: () => () => h('div'),
  });

  return {
    AuthenticationColorToggle: defineComponent({
      name: 'AuthenticationColorToggleStub',
      setup: () => () => h('div'),
    }),
    AuthenticationLayoutToggle: defineComponent({
      name: 'AuthenticationLayoutToggleStub',
      setup: () => () => h('div'),
    }),
    AuthPageLayout: defineComponent({
      name: 'AuthPageLayoutStub',
      setup:
        (_, { slots }) =>
        () =>
          h('div', [slots.toolbar?.(), slots.default?.()]),
    }),
    BasicLayout,
    IFrameView: { render: () => h('div') },
    LockScreen,
    ThemeToggle: defineComponent({
      name: 'ThemeToggleStub',
      setup: () => () => h('div'),
    }),
    UserDropdown,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: [],
    nickname: '管理员',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: false,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function createSamplePersonalProfile(
  overrides: Partial<PersonalProfileVO> = {},
): PersonalProfileVO {
  return {
    avatar: '',
    createTime: '2026-12-03 00:00:00',
    deptName: '平台研发部',
    email: 'ops@example.com',
    gender: '0',
    loginDate: '2026-12-03 10:00:00',
    loginIp: '127.0.0.1',
    nickname: '管理员',
    passwordNeedsChange: false,
    phone: '13800138000',
    postNames: ['主管'],
    roles: ['super_admin'],
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function collectSourceFiles(dirPath: string): string[] {
  const collected: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (entry === 'modules' || entry === '__tests__' || entry === 'dist') {
        continue;
      }
      collected.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      collected.push(fullPath);
    }
  }
  return collected;
}

describe('vben pluggable extension architecture, view resolver, slots & guards', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const webSolidSrcRoot = resolve(currentDir, '../..');

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    solidSlotRegistry.reset();
    resetExtraViewModules();
    capturedHeaderSlotState.headerSlotNames = [];
    registerSolidIcons();
  });

  afterEach(() => {
    solidSlotRegistry.reset();
    resetExtraViewModules();
    document.body.innerHTML = '';
  });

  it('normalizes extension capabilities null-safely and respects /admin/auth/login-config HTTP contract', async () => {
    expect(normalizeExtensionId('__proto__')).toBe('');
    expect(normalizeExtensionId('Constructor')).toBe('');
    expect(normalizeExtensionIds()).toEqual([]);
    expect(normalizeExtensionIds(null)).toEqual([]);
    expect(
      normalizeExtensionIds([' Notice ', 'notice', '__proto__', ' FILE ']),
    ).toEqual(['notice', 'file']);
    expect(
      normalizeLoginExtensions([
        null,
        { id: ' OAuth ', metadata: { providers: ['github'] } },
        { id: 'oauth', metadata: { providers: ['gitlab'] } },
        { id: 'bad-meta', metadata: ['invalid'] },
        { id: 'prototype', metadata: { polluted: true } },
        { id: '   ', metadata: { ignored: true } },
      ]),
    ).toEqual([
      { id: 'oauth', metadata: { providers: ['github'] } },
      { id: 'bad-meta', metadata: {} },
    ]);

    const actualApi = await vi.importActual<typeof import('#/api')>('#/api');
    const getSpy = vi
      .spyOn(actualApi.requestClient, 'get')
      .mockResolvedValueOnce({
        captchaEnabled: false,
        enabledGrantTypes: ['password', ' oauth2 ', 'password', ''],
        loginExtensions: [
          { id: ' OAuth ', metadata: { providers: ['github'] } },
          { id: 'oauth', metadata: { providers: ['gitlab'] } },
          { id: '   ', metadata: { ignored: true } },
        ],
        tenantEnabled: true,
      })
      .mockResolvedValueOnce({
        captchaEnabled: true,
        enabledGrantTypes: [],
        loginExtensions: null,
        tenantEnabled: false,
      })
      .mockResolvedValueOnce(
        createSampleProfile({ enabledExtensions: null as unknown as string[] }),
      );

    try {
      const loginConfig = await actualApi.getLoginConfigApi();
      expect(getSpy).toHaveBeenNthCalledWith(
        1,
        '/admin/auth/login-config',
        expect.objectContaining({ silentError: true, skipAuthHeader: true }),
      );
      expect(loginConfig).toEqual({
        captchaEnabled: false,
        enabledGrantTypes: ['password', 'oauth2'],
        loginExtensions: [{ id: 'oauth', metadata: { providers: ['github'] } }],
        tenantEnabled: true,
      });

      const emptyGrantConfig = await actualApi.getLoginConfigApi();
      expect(emptyGrantConfig.enabledGrantTypes).toEqual(['password']);
      expect(emptyGrantConfig.loginExtensions).toEqual([]);

      const authProfile = await actualApi.getAuthInfoApi();
      expect(getSpy).toHaveBeenNthCalledWith(3, '/admin/auth/info');
      expect(authProfile.enabledExtensions).toEqual([]);
    } finally {
      getSpy.mockRestore();
    }
  });

  it('normalizes ext/<id>/<page>/index component paths accurately and mounts/unmounts extension dynamic routes cleanly', async () => {
    expect(
      normalizeViewComponentPath('../modules/ext-demo/views/item/index.vue'),
    ).toBe('/ext/demo/item/index.vue');
    expect(
      normalizeViewComponentPath('../modules/ext-file/views/index.vue'),
    ).toBe('/ext/file/index.vue');
    expect(
      normalizeViewComponentPath('../modules/ext-pay/views/index.vue'),
    ).toBe('/ext/pay/index.vue');
    expect(normalizeViewComponentPath('ext/pay/index')).toBe(
      '/ext/pay/index.vue',
    );
    expect(
      normalizeViewComponentPath('../modules/ext-document/views/index.vue'),
    ).toBe('/ext/document/index.vue');
    expect(normalizeViewComponentPath('ext/document/index')).toBe(
      '/ext/document/index.vue',
    );
    expect(
      normalizeViewComponentPath('../modules/ext-ai/views/chat/index.vue'),
    ).toBe('/ext/ai/chat/index.vue');
    expect(normalizeViewComponentPath('ext/ai/chat/index')).toBe(
      '/ext/ai/chat/index.vue',
    );
    expect(normalizeViewComponentPath('ext/ai/kb/index')).toBe(
      '/ext/ai/kb/index.vue',
    );
    expect(normalizeViewComponentPath('ext/ai/assistant/index')).toBe(
      '/ext/ai/assistant/index.vue',
    );
    expect(normalizeViewComponentPath('ext/ai/model/index')).toBe(
      '/ext/ai/model/index.vue',
    );
    expect(normalizeViewComponentPath('ext/ai/quota/index')).toBe(
      '/ext/ai/quota/index.vue',
    );
    expect(
      normalizeViewComponentPath('../modules/ext-member/views/users/index.vue'),
    ).toBe('/ext/member/users/index.vue');
    expect(normalizeViewComponentPath('ext/member/users/index')).toBe(
      '/ext/member/users/index.vue',
    );
    expect(
      normalizeViewComponentPath(
        '../modules/ext-member/views/clients/index.vue',
      ),
    ).toBe('/ext/member/clients/index.vue');
    expect(normalizeViewComponentPath('ext/member/clients/index')).toBe(
      '/ext/member/clients/index.vue',
    );
    expect(
      normalizeViewComponentPath(
        '../modules/ext-member/views/versions/index.vue',
      ),
    ).toBe('/ext/member/versions/index.vue');
    expect(normalizeViewComponentPath('ext/member/versions/index')).toBe(
      '/ext/member/versions/index.vue',
    );
    expect(
      normalizeViewComponentPath(
        '../modules/ext-desktop/views/releases/index.vue',
      ),
    ).toBe('/ext/desktop/releases/index.vue');
    expect(normalizeViewComponentPath('ext/desktop/releases/index')).toBe(
      '/ext/desktop/releases/index.vue',
    );
    expect(
      normalizeViewComponentPath(
        '../modules/ext-desktop/views/devices/index.vue',
      ),
    ).toBe('/ext/desktop/devices/index.vue');
    expect(normalizeViewComponentPath('ext/desktop/devices/index')).toBe(
      '/ext/desktop/devices/index.vue',
    );
    for (const portalPage of [
      'site',
      'blocks',
      'entries',
      'docs',
      'downloads',
      'leads',
    ]) {
      expect(
        normalizeViewComponentPath(
          `../modules/ext-portal/views/${portalPage}/index.vue`,
        ),
      ).toBe(`/ext/portal/${portalPage}/index.vue`);
      expect(normalizeViewComponentPath(`ext/portal/${portalPage}/index`)).toBe(
        `/ext/portal/${portalPage}/index.vue`,
      );
    }
    expect(
      normalizeViewComponentPath('../modules/ext-auth-mfa/views/index.vue'),
    ).toBe('/ext/auth-mfa/index.vue');
    expect(normalizeViewComponentPath('ext/auth-mfa/index')).toBe(
      '/ext/auth-mfa/index.vue',
    );
    expect(
      normalizeViewComponentPath(
        String.raw`..\modules\ext-Demo\views\Item\Index.vue`,
      ),
    ).toBe('/ext/demo/Item/Index.vue');
    expect(normalizeViewComponentPath('ext/demo/item/index')).toBe(
      '/ext/demo/item/index.vue',
    );
    expect(normalizeViewComponentPath('/views/system/user/index')).toBe(
      '/system/user/index.vue',
    );

    const stubView = async () => ({
      default: defineComponent({
        render: () => h('div', { 'data-testid': 'ext-demo-item' }),
      }),
    });
    const coreView = async () => ({
      default: defineComponent({ render: () => h('div') }),
    });

    const pageMap = buildMergedPageMap(
      { '../views/system/user/index.vue': coreView },
      {
        '../modules/ext-ai/views/assistant/index.vue': stubView,
        '../modules/ext-ai/views/chat/index.vue': stubView,
        '../modules/ext-ai/views/kb/index.vue': stubView,
        '../modules/ext-ai/views/model/index.vue': stubView,
        '../modules/ext-ai/views/quota/index.vue': stubView,
        '../modules/ext-auth-mfa/views/index.vue': stubView,
        '../modules/ext-demo/views/item/index.vue': stubView,
        '../modules/ext-desktop/views/devices/index.vue': stubView,
        '../modules/ext-desktop/views/releases/index.vue': stubView,
        '../modules/ext-document/views/index.vue': stubView,
        '../modules/ext-file/views/index.vue': stubView,
        '../modules/ext-member/views/clients/index.vue': stubView,
        '../modules/ext-member/views/users/index.vue': stubView,
        '../modules/ext-member/views/versions/index.vue': stubView,
        '../modules/ext-pay/views/index.vue': stubView,
        '../modules/ext-portal/views/blocks/index.vue': stubView,
        '../modules/ext-portal/views/docs/index.vue': stubView,
        '../modules/ext-portal/views/downloads/index.vue': stubView,
        '../modules/ext-portal/views/entries/index.vue': stubView,
        '../modules/ext-portal/views/leads/index.vue': stubView,
        '../modules/ext-portal/views/site/index.vue': stubView,
        '../modules/legacy-ignored/views/bad/index.vue': stubView,
        'modules/ext-demo/views/no-dot/index.vue': stubView,
      },
    );

    expect(pageMap['/system/user/index.vue']).toBe(coreView);
    expect(pageMap['/ext/ai/assistant/index.vue']).toBe(stubView);
    expect(pageMap['/ext/ai/chat/index.vue']).toBe(stubView);
    expect(pageMap['/ext/ai/kb/index.vue']).toBe(stubView);
    expect(pageMap['/ext/ai/model/index.vue']).toBe(stubView);
    expect(pageMap['/ext/ai/quota/index.vue']).toBe(stubView);
    expect(pageMap['/ext/auth-mfa/index.vue']).toBe(stubView);
    expect(pageMap['/ext/demo/item/index.vue']).toBe(stubView);
    expect(pageMap['/ext/demo/no-dot/index.vue']).toBe(stubView);
    expect(pageMap['/ext/desktop/devices/index.vue']).toBe(stubView);
    expect(pageMap['/ext/desktop/releases/index.vue']).toBe(stubView);
    expect(pageMap['/ext/document/index.vue']).toBe(stubView);
    expect(pageMap['/ext/file/index.vue']).toBe(stubView);
    expect(pageMap['/ext/member/clients/index.vue']).toBe(stubView);
    expect(pageMap['/ext/member/users/index.vue']).toBe(stubView);
    expect(pageMap['/ext/member/versions/index.vue']).toBe(stubView);
    expect(pageMap['/ext/pay/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/blocks/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/docs/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/downloads/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/entries/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/leads/index.vue']).toBe(stubView);
    expect(pageMap['/ext/portal/site/index.vue']).toBe(stubView);
    expect(pageMap['/ext/legacy-ignored/bad/index.vue']).toBeUndefined();

    const menus: RouteMenuVO[] = [
      {
        children: [
          {
            children: [],
            component: 'ext/demo/item/index',
            icon: 'ep:tickets',
            id: '5101',
            keepAlive: true,
            menuType: 'C',
            name: 'ExtDemoItem',
            parentId: '5100',
            path: 'item',
            sort: 1,
            title: '示例扩展页',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/demo/item',
            icon: 'ep:document',
            id: '5103',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtDemoShorthand',
            parentId: '5100',
            path: 'shorthand',
            sort: 2,
            title: '省略index简写',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/file/index',
            icon: 'ep:folder',
            id: '5104',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtFileRoot',
            parentId: '5100',
            path: 'file',
            sort: 3,
            title: '两段式扩展页',
            visible: 0,
          },
          {
            children: [],
            component: 'ext/uninstalled/missing/index',
            icon: 'Warning',
            id: '5102',
            keepAlive: false,
            menuType: 'C',
            name: 'ExtMissingItem',
            parentId: '5100',
            path: 'missing',
            sort: 4,
            title: '未安装扩展',
            visible: 0,
          },
        ],
        component: '',
        icon: 'Grid',
        id: '5100',
        menuType: 'M',
        name: 'ExtDemoDir',
        parentId: '0',
        path: '/ext/demo',
        sort: 50,
        title: '扩展模块',
        visible: 0,
      },
    ];

    const converted = convertRouteMenusToVbenRoutes(menus, pageMap);
    expect(converted[0]?.children?.[0]?.component).toBe('/ext/demo/item/index');
    expect(converted[0]?.children?.[1]?.component).toBe('/ext/demo/item/index');
    expect(converted[0]?.children?.[2]?.component).toBe('/ext/file/index');
    expect(converted[0]?.children?.[3]?.component).toBe(COMING_SOON_COMPONENT);

    // 端到端通过 reloadAccessRoutes 验证动态路由装配、核心路由防撞、meta锁定与卸载
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    registerExtraViewModules({
      '../modules/ext-demo/views/item/index.vue': stubView,
    });
    solidSlotRegistry.registerModule({
      id: 'demo',
      protectedRoutes: [
        {
          component: stubView,
          meta: {
            extensionPublic: true,
            ignoreAccess: true,
            title: '扩展受保护测试',
          },
          name: 'ExtDemoProtected',
          path: '/ext/demo/protected-helper',
        },
        {
          component: stubView,
          name: 'Dashboard',
          path: '/ext/demo/hijack-dashboard',
        },
      ],
      publicRoutes: [
        {
          component: stubView,
          name: 'ExtDemoPublic',
          path: '/ext/demo/public-callback',
        },
      ],
    });

    const testRouter = createRouter({
      history: createMemoryHistory(),
      routes: cloneDeep(routes),
    });
    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: `ext-route-${Date.now()}` });
    app.use(testRouter);
    const authStore = useAuthStore();
    authStore.profile = createSampleProfile({ enabledExtensions: ['demo'] });
    const accessStore = useAccessStore();
    accessStore.setAccessToken('tok-ext');

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      const extLeafMenu = menus[0]?.children?.[0];
      if (!extLeafMenu) {
        throw new Error('Missing sample extension leaf menu fixture');
      }
      mockedApi.getAuthRoutesApi.mockResolvedValueOnce([
        {
          children: [extLeafMenu],
          component: '',
          icon: 'Grid',
          id: '5100',
          menuType: 'M',
          name: 'ExtDemoDir',
          parentId: '0',
          path: '/ext/demo',
          sort: 50,
          title: '扩展模块',
          visible: 0,
        },
      ]);

      await reloadAccessRoutes(testRouter);
      expect(testRouter.hasRoute('ExtDemoItem')).toBe(true);
      expect(testRouter.hasRoute('ExtDemoProtected')).toBe(true);
      // 强制锁定 extensionPublic=false 且 ignoreAccess=false，核心 Dashboard 未被覆写
      const protectedRecord = testRouter
        .getRoutes()
        .find((r) => r.name === 'ExtDemoProtected');
      expect(protectedRecord?.meta?.extensionPublic).toBe(false);
      expect(protectedRecord?.meta?.ignoreAccess).toBe(false);
      expect(testRouter.resolve('/dashboard').name).toBe('Dashboard');
      expect(warnSpy).toHaveBeenCalled();

      // 切换为零菜单时，扩展受保护静态路由同步清理（零菜单安全隔离）
      mockedApi.getAuthRoutesApi.mockResolvedValueOnce([]);
      await reloadAccessRoutes(testRouter);
      expect(authStore.hasAccessibleMenus).toBe(false);
      expect(testRouter.hasRoute('ExtDemoProtected')).toBe(false);

      // resetDynamicRoutes 全量卸载动态/受保护扩展路由
      resetDynamicRoutes(testRouter);
      expect(testRouter.hasRoute('ExtDemoItem')).toBe(false);
    } finally {
      warnSpy.mockRestore();
      app.unmount();
      container.remove();
    }
  });

  it('never invokes loader when extension is disabled in login-extra, and renders cleanly when enabled', async () => {
    const loader = vi.fn().mockResolvedValue({
      default: defineComponent({
        props: {
          context: { required: true, type: Object },
          tenantCode: { default: '', type: String },
          tenantEnabled: { default: false, type: Boolean },
        },
        setup(props) {
          return () =>
            h(
              'button',
              {
                'data-tenant-code': props.tenantCode,
                'data-tenant-enabled': String(props.tenantEnabled),
                'data-testid': 'demo-login-btn',
                type: 'button',
              },
              String(
                props.context.loginExtensionMetadata?.oauth?.label ?? 'OAuth',
              ),
            );
        },
      }),
    });

    solidSlotRegistry.registerModule({
      id: 'oauth',
      slots: [
        {
          key: 'social-login',
          loader,
          order: 10,
          target: 'login-extra',
        },
      ],
    });

    const mountLogin = async () => {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { component: { render: () => h('div') }, path: '/auth/login' },
        ],
      });
      await router.push('/auth/login');
      await router.isReady();
      const container = document.createElement('div');
      document.body.append(container);
      const app = createApp(LoginView);
      const pinia = createPinia();
      setActivePinia(pinia);
      app.use(pinia);
      app.use(router);
      app.mount(container);
      return {
        cleanup: () => {
          app.unmount();
          container.remove();
        },
        container,
      };
    };

    // 1. 扩展停用态：零节点且永不调用 loader()
    mockedApi.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [],
      tenantEnabled: false,
    });
    const offCtx = await mountLogin();
    try {
      await vi.waitFor(() => {
        expect(mockedApi.getLoginConfigApi).toHaveBeenCalledTimes(1);
      });
      await nextTick();
      expect(mockedApi.getCaptcha).not.toHaveBeenCalled();
      expect(
        offCtx.container.querySelector(
          '[data-testid="extension-slot-login-extra"]',
        ),
      ).toBeNull();
      expect(loader).not.toHaveBeenCalled();
    } finally {
      offCtx.cleanup();
    }

    // 2. 扩展启用态：渲染 login-extra 并透传元数据，登出后彻底清空 loginConfig
    mockedApi.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'oauth2'],
      loginExtensions: [{ id: 'oauth', metadata: { label: '第三方快捷登录' } }],
      tenantEnabled: true,
    });
    const onCtx = await mountLogin();
    try {
      await vi.waitFor(() => {
        expect(
          onCtx.container.querySelector('[data-testid="demo-login-btn"]'),
        ).not.toBeNull();
      });
      expect(loader).toHaveBeenCalledTimes(1);
      const demoLoginBtn = onCtx.container.querySelector<HTMLElement>(
        '[data-testid="demo-login-btn"]',
      );
      expect(demoLoginBtn?.textContent).toBe('第三方快捷登录');
      expect(demoLoginBtn?.dataset.tenantEnabled).toBe('true');

      const authStore = useAuthStore();
      expect(authStore.loginExtensions).toHaveLength(1);
      await authStore.logout({ remote: false });
      await nextTick();
      expect(authStore.loginConfig).toBeNull();
      expect(
        onCtx.container.querySelector('[data-testid="demo-login-btn"]'),
      ).toBeNull();
    } finally {
      onCtx.cleanup();
    }

    // 3. login-config 拉取失败时清空残留配置且不崩溃
    mockedApi.getLoginConfigApi.mockRejectedValueOnce(
      new Error('network down'),
    );
    const failCtx = await mountLogin();
    try {
      await vi.waitFor(() => {
        expect(
          failCtx.container.querySelector(
            '[data-testid="login-captcha-error-alert"]',
          ),
        ).not.toBeNull();
      });
      expect(useAuthStore().loginConfig).toBeNull();
      expect(loader).toHaveBeenCalledTimes(1);
      // 响应式切换 target getter（login-extra -> login-tab -> login-challenge 均使用 login 前哨上下文，切到 header-right 时自动转为 authenticated Fail-Closed 门控）
      const dynamicTarget = ref<
        'header-right' | 'login-challenge' | 'login-extra' | 'login-tab'
      >('login-extra');
      let reactiveSlotCount = 0;
      const modeHostApp = createApp(
        defineComponent({
          setup() {
            const { resolvedSlots } = useResolvedExtensionSlots(
              () => dynamicTarget.value,
            );
            const count = computed(() => resolvedSlots.value.length);
            return () => {
              reactiveSlotCount = count.value;
              return h('div');
            };
          },
        }),
      );
      const modeContainer = document.createElement('div');
      document.body.append(modeContainer);
      const modePinia = createPinia();
      modeHostApp.use(modePinia);
      setActivePinia(modePinia);
      useAuthStore().setLoginConfig({
        captchaEnabled: false,
        enabledGrantTypes: ['password', 'sms'],
        loginExtensions: [{ id: 'oauth', metadata: {} }],
        tenantEnabled: false,
      });
      solidSlotRegistry.registerModule({
        id: 'oauth',
        slots: [
          { key: 'l1', loader, target: 'login-extra' },
          { key: 't1', loader, target: 'login-tab' },
          { key: 'c1', loader, target: 'login-challenge' },
          { key: 'h1', loader, target: 'header-right' },
        ],
      });
      modeHostApp.mount(modeContainer);
      await nextTick();
      expect(reactiveSlotCount).toBe(1);
      dynamicTarget.value = 'login-tab';
      await nextTick();
      expect(reactiveSlotCount).toBe(1);
      dynamicTarget.value = 'login-challenge';
      await nextTick();
      expect(reactiveSlotCount).toBe(1);
      dynamicTarget.value = 'header-right';
      await nextTick();
      expect(reactiveSlotCount).toBe(0);
      modeHostApp.unmount();
      modeContainer.remove();
    } finally {
      failCtx.cleanup();
    }
  });

  it('gates header-right slot with fail-closed checks and omits container when disabled', async () => {
    const loader = vi.fn().mockResolvedValue({
      default: defineComponent({
        setup: () => () =>
          h('span', { 'data-testid': 'demo-header-badge' }, '通知中心'),
      }),
    });
    const secondLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        setup: () => () =>
          h('span', { 'data-testid': 'demo-header-first' }, '快捷帮助'),
      }),
    });
    const badPredicateWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});

    // 故意先注册 order=30，再注册 order=10，验证渲染时按升序排列
    solidSlotRegistry.registerModule({
      id: 'notice',
      slots: [
        {
          key: 'bell',
          loader,
          order: 30,
          target: 'header-right',
        },
        {
          isAvailable: () => {
            throw new Error('predicate boom');
          },
          key: 'broken-bell',
          loader,
          order: 40,
          target: 'header-right',
        },
      ],
    });
    solidSlotRegistry.registerModule({
      id: 'help',
      slots: [
        {
          key: 'docs',
          loader: secondLoader,
          order: 10,
          target: 'header-right',
        },
      ],
    });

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
      ],
    });
    await router.push('/dashboard');
    await router.isReady();

    const basicLayoutModule = await BasicLayout();
    const BasicLayoutView = basicLayoutModule.default;
    const app = createApp(BasicLayoutView);
    await initStores(app, { namespace: `header-slot-${Date.now()}` });
    app.use(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      const accessStore = useAccessStore();
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      const userStore = useUserStore();

      // 未登录/未完成初始化：Fail-Closed 零渲染、不挂 #header-right-500、不调用 loader()
      await nextTick();
      expect(capturedHeaderSlotState.headerSlotNames).toEqual([
        'header-right-1',
      ]);
      expect(loader).not.toHaveBeenCalled();

      // 完全就绪且后端返回 notice + help：触发渲染并按 order 升序输出
      accessStore.setAccessToken('tok-ok');
      accessStore.setIsAccessChecked(true);
      authStore.setHasAccessibleMenus(true);
      mockedApi.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile({ enabledExtensions: ['notice', 'help'] }),
      );
      await authStore.fetchUserInfo();
      userStore.setUserRoles(['super_admin']);

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="demo-header-badge"]'),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="demo-header-first"]'),
        ).not.toBeNull();
      });
      expect(capturedHeaderSlotState.headerSlotNames).toContain(
        'header-right-500',
      );
      const renderedLabels = [
        ...container.querySelectorAll(
          '[data-testid="extension-slot-header-right"] > span',
        ),
      ].map((el) => el.textContent?.trim());
      expect(renderedLabels).toEqual(['快捷帮助', '通知中心']);
      expect(loader).toHaveBeenCalledTimes(1);
      expect(secondLoader).toHaveBeenCalledTimes(1);
      expect(badPredicateWarnSpy).toHaveBeenCalled();

      // 切换租户期间 & 零菜单隔离期间：立即隐藏
      tenantStore.switching = true;
      await nextTick();
      expect(
        container.querySelector('[data-testid="demo-header-badge"]'),
      ).toBeNull();

      tenantStore.switching = false;
      authStore.setHasAccessibleMenus(false);
      await nextTick();
      expect(
        container.querySelector('[data-testid="demo-header-badge"]'),
      ).toBeNull();
    } finally {
      badPredicateWarnSpy.mockRestore();
      app.unmount();
      container.remove();
    }
  });

  it('supports lazy profile-tab slots, blocks reserved core keys, isolates collisions, and clears stale ?tab= when disabled', async () => {
    const alphaLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        setup: () => () =>
          h('div', { 'data-testid': 'alpha-panel-body' }, 'Alpha 扩展面板'),
      }),
    });
    const betaLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        setup: () => () =>
          h('div', { 'data-testid': 'beta-panel-body' }, 'Beta 扩展面板'),
      }),
    });
    const forbiddenOverrideLoader = vi.fn();

    solidSlotRegistry.registerModule({
      id: 'alpha',
      slots: [
        {
          key: 'basic',
          label: '非法劫持基本资料',
          loader: forbiddenOverrideLoader,
          target: 'profile-tab',
        },
        {
          key: 'prefs',
          label: 'Alpha偏好',
          loader: alphaLoader,
          order: 10,
          target: 'profile-tab',
        },
      ],
    });
    solidSlotRegistry.registerModule({
      id: 'beta',
      slots: [
        {
          key: 'prefs',
          label: 'Beta偏好',
          loader: betaLoader,
          order: 20,
          target: 'profile-tab',
        },
      ],
    });

    mockedApi.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile(),
    );
    mockedApi.getDictDataByTypeApi.mockResolvedValue([]);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ProfileView, name: 'Profile', path: '/profile' },
        {
          component: { render: () => h('div') },
          name: 'Dashboard',
          path: '/dashboard',
        },
      ],
    });
    await router.push('/profile');
    await router.isReady();

    const app = createApp(ProfileView);
    await initStores(app, { namespace: `profile-ext-${Date.now()}` });
    app.use(router);
    registerAuthNavigation(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();
    accessStore.setAccessToken('tok-profile');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    mockedApi.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({ enabledExtensions: ['alpha', 'beta'] }),
    );
    await authStore.fetchUserInfo();

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      await vi.waitFor(() => {
        const tabs = [...container.querySelectorAll('[role="tab"]')].map((el) =>
          el.textContent?.trim(),
        );
        expect(tabs).toEqual(['基本资料', '修改密码', 'Alpha偏好', 'Beta偏好']);
      });

      // 未激活扩展页签前绝不触发异步 loader()，也不劫持 basic 页签
      expect(forbiddenOverrideLoader).not.toHaveBeenCalled();
      expect(alphaLoader).not.toHaveBeenCalled();
      expect(betaLoader).not.toHaveBeenCalled();

      // 碰撞键被自动命名空间隔离为 alpha:prefs / beta:prefs；点击 Beta 才按需加载 betaLoader
      const betaTab = [...container.querySelectorAll('[role="tab"]')].find(
        (el) => el.textContent?.includes('Beta偏好'),
      ) as HTMLElement;
      betaTab.click();

      await vi.waitFor(() => {
        expect(betaLoader).toHaveBeenCalledTimes(1);
        expect(
          container.querySelector('[data-testid="beta-panel-body"]'),
        ).not.toBeNull();
        expect(router.currentRoute.value.query.tab).toBe('beta:prefs');
      });
      expect(alphaLoader).not.toHaveBeenCalled();

      // 跨租户切换瞬态期间（switching=true & isAccessChecked=false）保留 URL 上的合法 ?tab= 不误删，恢复就绪后还原面板
      tenantStore.switching = true;
      accessStore.setIsAccessChecked(false);
      await nextTick();
      expect(router.currentRoute.value.query.tab).toBe('beta:prefs');

      tenantStore.switching = false;
      accessStore.setIsAccessChecked(true);
      await vi.waitFor(() => {
        expect(router.currentRoute.value.query.tab).toBe('beta:prefs');
        expect(
          container.querySelector('[data-testid="beta-panel-body"]'),
        ).not.toBeNull();
      });

      // 当扩展在运行期间被真实停用时，自动回退 'basic' 并清理 URL 上残留的 ?tab=
      mockedApi.getAuthInfoApi.mockResolvedValueOnce(
        createSampleProfile({ enabledExtensions: [] }),
      );
      await authStore.fetchUserInfo();

      await vi.waitFor(() => {
        const tabs = [...container.querySelectorAll('[role="tab"]')].map((el) =>
          el.textContent?.trim(),
        );
        expect(tabs).toEqual(['基本资料', '修改密码']);
        expect(router.currentRoute.value.fullPath).toBe('/profile');
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('enforces pure VBen boundaries, zero concrete ext imports, zero solid-ext residuals', () => {
    const sourceFiles = collectSourceFiles(webSolidSrcRoot);
    const forbiddenImports: string[] = [];

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(webSolidSrcRoot, filePath).replaceAll('\\', '/');

      if (
        /(?:from\s+['"][^'"]*modules\/ext-|import\s*\(\s*['"][^'"]*modules\/ext-|import\s+['"][^'"]*modules\/ext-)/.test(
          content,
        )
      ) {
        forbiddenImports.push(`${rel}: imports concrete ext-* module`);
      }
      if (/(?:@atengk\/|['"]ant-design-vue['"])/.test(content)) {
        forbiddenImports.push(`${rel}: violates pure VBen stack boundary`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        forbiddenImports.push(`${rel}: contains forbidden solid-ext-* token`);
      }
    }

    expect(forbiddenImports).toEqual([]);
  });

  it('enforces zero banned stack tokens across all app sources including modules and preserves 7 slot targets', () => {
    const walkAll = (dirPath: string): string[] => {
      const collected: string[] = [];
      for (const entry of readdirSync(dirPath)) {
        const fullPath = resolve(dirPath, entry);
        const stat = statSync(fullPath);
        if (stat.isDirectory()) {
          if (entry === '__tests__' || entry === 'dist') {
            continue;
          }
          collected.push(...walkAll(fullPath));
        } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
          collected.push(fullPath);
        }
      }
      return collected;
    };

    const violations: string[] = [];
    for (const filePath of walkAll(webSolidSrcRoot)) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(webSolidSrcRoot, filePath).replaceAll('\\', '/');
      if (
        /(?:@atengk\/|['"]ant-design-vue['"]|@logicflow\/|['"](?:katex|mermaid|prismjs)['"])/.test(
          content,
        )
      ) {
        violations.push(`${rel}: forbidden dependency token detected`);
      }
    }
    expect(violations).toEqual([]);
    expect(SOLID_SLOT_TARGETS).toHaveLength(7);
  });

  it('registers oper-log-detail and login-header-right with fail-closed semantics and resolves ext/i18n/index', async () => {
    expect(SOLID_SLOT_TARGETS).toEqual([
      'login-tab',
      'login-extra',
      'login-challenge',
      'login-header-right',
      'header-right',
      'profile-tab',
      'oper-log-detail',
    ]);
    expect(normalizeViewComponentPath('ext/i18n/index')).toBe(
      '/ext/i18n/index.vue',
    );

    const panelLoader = vi.fn().mockResolvedValue({
      default: defineComponent({ setup: () => () => h('div') }),
    });
    expect(
      solidSlotRegistry.registerModule({
        id: 'audit-diff',
        slots: [
          {
            isAvailable: (ctx) =>
              ctx.hasExtension('audit-diff') &&
              ctx.hasPermission('ext:audit-diff:list'),
            key: 'oper-log-audit-diff',
            label: '数据变更明细',
            loader: panelLoader,
            order: 10,
            target: 'oper-log-detail',
          },
        ],
      }),
    ).toBe(true);

    const disabledCtx = {
      enabledExtensions: [],
      enabledGrantTypes: ['password'],
      hasExtension: () => false,
      hasPermission: () => true,
      hasRole: () => false,
      loginExtensionMetadata: {},
      permissions: ['ext:audit-diff:list'],
      roles: [],
      tenantEnabled: false,
    };
    const unauthorizedCtx = {
      ...disabledCtx,
      enabledExtensions: ['audit-diff'],
      hasExtension: (id: string) => id === 'audit-diff',
      hasPermission: () => false,
      permissions: [],
    };
    const activeCtx = {
      ...unauthorizedCtx,
      hasPermission: (code: string | string[]) =>
        Array.isArray(code)
          ? code.includes('ext:audit-diff:list')
          : code === 'ext:audit-diff:list',
      permissions: ['ext:audit-diff:list'],
    };

    expect(
      solidSlotRegistry.resolveSlots('oper-log-detail', disabledCtx),
    ).toEqual([]);
    expect(
      solidSlotRegistry.resolveSlots('oper-log-detail', unauthorizedCtx),
    ).toEqual([]);
    expect(
      solidSlotRegistry
        .resolveSlots('oper-log-detail', activeCtx)
        .map((slot) => `${slot.moduleId}:${slot.key}:${slot.order}`),
    ).toEqual(['audit-diff:oper-log-audit-diff:10']);
    expect(panelLoader).not.toHaveBeenCalled();

    // 第 7 核心壳位 login-header-right 归属 login 前哨上下文并经 AuthLayout #toolbar 按需挂载
    const toolbarLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        setup: () => () =>
          h('span', { 'data-testid': 'demo-toolbar-widget' }, '多语言'),
      }),
    });
    solidSlotRegistry.registerModule({
      id: 'i18n-test',
      slots: [
        {
          key: 'toolbar-btn',
          loader: toolbarLoader,
          order: 10,
          target: 'login-header-right',
        },
      ],
    });
    const { default: AuthLayoutView } = await import('#/layouts/auth.vue');
    const toolbarRouter = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: { render: () => h('div') }, path: '/auth/login' }],
    });
    await toolbarRouter.push('/auth/login');
    await toolbarRouter.isReady();
    const toolbarApp = createApp(AuthLayoutView);
    const toolbarPinia = createPinia();
    toolbarApp.use(toolbarPinia);
    setActivePinia(toolbarPinia);
    toolbarApp.use(toolbarRouter);
    const toolbarContainer = document.createElement('div');
    document.body.append(toolbarContainer);
    toolbarApp.mount(toolbarContainer);
    await nextTick();
    // 未返回 loginExtensions['i18n-test'] 时零节点零请求
    expect(toolbarLoader).not.toHaveBeenCalled();
    expect(
      toolbarContainer.querySelector(
        '[data-testid="extension-slot-login-header-right"]',
      ),
    ).toBeNull();

    useAuthStore().setLoginConfig({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [{ id: 'i18n-test', metadata: {} }],
      tenantEnabled: false,
    });
    await vi.waitFor(() => {
      expect(
        toolbarContainer.querySelector('[data-testid="demo-toolbar-widget"]'),
      ).not.toBeNull();
    });
    expect(toolbarLoader).toHaveBeenCalledTimes(1);
    toolbarApp.unmount();
    toolbarContainer.remove();
  });
});
