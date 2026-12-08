/* eslint-disable vue/one-component-per-file */
import type { SocialBindingVO, SocialCallbackVO } from '../api';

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

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { Modal } from 'antdv-next';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError, requestClient } from '#/api';
import { solidSlotRegistry } from '#/extensions';
import { createRouterGuard } from '#/router/guard';
import { routes as appRoutes } from '#/router/routes';
import { registerAuthNavigation, useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';
import LoginView from '#/views/_core/authentication/login.vue';
import ProfileView from '#/views/_core/profile/index.vue';

import extAuthSocialModule from '..';
import {
  readPendingSocialBind,
  savePendingSocialBind,
  SOCIAL_PENDING_BIND_STORAGE_KEY,
} from '../storage';
import SocialCallbackView from '../views/SocialCallbackView.vue';

/**
 * VBen 端 `SolidLoginOverlay` 覆盖层接缝与 `ext-auth-social` 独立扩展模块单元测试：
 * 覆盖扩展未启用零渲染、动态 Origin 授权发起、覆盖层租户只读锁定与账密/OTP 合入绑定及错误码自清理、
 * 过期残余令牌放行 `/auth/social/callback` 四态与 VBen `authStore.login` 水合/回滚、
 * 个人中心绑解绑/停用渠道独立归类/跨租户观察态提示，以及纯 VBen 零交叉依赖架构守卫。
 *
 * @author Ateng
 * @since 2026-12-08
 */

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  getDictDataByTypeApi: vi.fn().mockResolvedValue([]),
  getLoginConfigApi: vi.fn<() => Promise<LoginConfigVO>>(),
  getPersonalProfileApi: vi.fn<() => Promise<PersonalProfileVO>>(),
  getSocialBindingsApi: vi.fn<() => Promise<SocialBindingVO[]>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
  redirectBrowserToAuthorizeUrl: vi.fn<(url: string) => void>(),
  requestSocialAuthorizeApi: vi.fn(),
  submitSocialCallbackApi: vi.fn(),
  unbindSocialAccountApi: vi.fn<(providerKey: string) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getAuthRoutesApi: apiMocks.getAuthRoutesApi,
    getCaptcha: apiMocks.getCaptcha,
    getDictDataByTypeApi: apiMocks.getDictDataByTypeApi,
    getLoginConfigApi: apiMocks.getLoginConfigApi,
    getPersonalProfileApi: apiMocks.getPersonalProfileApi,
    getTenantOptionsApi: apiMocks.getTenantOptionsApi,
    loginApi: apiMocks.loginApi,
    logoutApi: apiMocks.logoutApi,
  };
});

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    getSocialBindingsApi: apiMocks.getSocialBindingsApi,
    requestSocialAuthorizeApi: apiMocks.requestSocialAuthorizeApi,
    submitSocialCallbackApi: apiMocks.submitSocialCallbackApi,
    unbindSocialAccountApi: apiMocks.unbindSocialAccountApi,
  };
});

vi.mock('../navigation', async () => {
  const actual =
    await vi.importActual<typeof import('../navigation')>('../navigation');
  return {
    ...actual,
    redirectBrowserToAuthorizeUrl: apiMocks.redirectBrowserToAuthorizeUrl,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['auth-social'],
    nickname: '社交测试管理员',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10099',
    username: 'social_vben_admin',
    ...overrides,
  };
}

function createSamplePersonalProfile(
  overrides: Partial<PersonalProfileVO> = {},
): PersonalProfileVO {
  return {
    avatar: '',
    createTime: '2026-12-01 09:00:00',
    deptName: '平台研发部',
    email: 'social@example.com',
    gender: '0',
    loginDate: '2026-12-08 10:00:00',
    loginIp: '127.0.0.1',
    nickname: '社交测试管理员',
    passwordNeedsChange: false,
    phone: '13800001234',
    postNames: ['工程师'],
    roles: ['super_admin'],
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10099',
    username: 'social_vben_admin',
    ...overrides,
  };
}

function createSampleMenus(): RouteMenuVO[] {
  return [
    {
      children: [
        {
          children: [],
          component: 'dashboard/index',
          icon: 'ep:monitor',
          id: '101',
          keepAlive: true,
          menuType: 'C',
          name: 'SampleOverview',
          parentId: '100',
          path: '/system/overview',
          sort: 1,
          title: '概览页',
          visible: 0,
        },
      ],
      component: '',
      icon: 'ep:setting',
      id: '100',
      menuType: 'M',
      name: 'SystemDir',
      parentId: '0',
      path: '/system',
      sort: 1,
      title: '系统管理',
      visible: 0,
    },
  ];
}

async function flushUi(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise<void>((resolveFn) => queueMicrotask(resolveFn));
  await nextTick();
}

function findInputElement(root: ParentNode, testId: string): HTMLInputElement {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Input host [data-testid="${testId}"] not found`);
  }
  if (host instanceof HTMLInputElement) {
    return host;
  }
  const nested = host.querySelector('input');
  if (nested instanceof HTMLInputElement) {
    return nested;
  }
  throw new Error(`Nested <input> inside [data-testid="${testId}"] not found`);
}

async function setInputValue(
  root: ParentNode,
  testId: string,
  value: string,
): Promise<void> {
  const input = findInputElement(root, testId);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: true }));
  await flushUi();
}

async function clickTestId(root: ParentNode, testId: string): Promise<void> {
  const el = root.querySelector(`[data-testid="${testId}"]`);
  if (!(el instanceof HTMLElement)) {
    throw new TypeError(
      `Clickable element [data-testid="${testId}"] not found`,
    );
  }
  el.click();
  await flushUi();
}

async function mountVbenLoginView(initialFullPath = '/auth/login') {
  const EmptyStub = defineComponent({ render: () => h('div') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: EmptyStub, name: 'Login', path: '/auth/login' },
      { component: EmptyStub, name: 'Dashboard', path: '/dashboard' },
      { component: EmptyStub, name: 'Profile', path: '/profile' },
      {
        component: EmptyStub,
        name: 'SampleOverview',
        path: '/system/overview',
      },
    ],
  });
  await router.push(initialFullPath);
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(LoginView);
  const pinia = createPinia();
  setActivePinia(pinia);
  app.use(pinia);
  app.use(router);
  app.mount(container);

  await flushUi();

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    pinia,
    router,
  };
}

function collectModuleFiles(dirPath: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectModuleFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('vben login overlay seam & ext-auth-social module (#187)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getSocialBindingsApi.mockReset();
    apiMocks.requestSocialAuthorizeApi.mockReset();
    apiMocks.submitSocialCallbackApi.mockReset();
    apiMocks.unbindSocialAccountApi.mockReset();
    apiMocks.redirectBrowserToAuthorizeUrl.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    solidSlotRegistry.reset();
    registerSolidIcons();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
  });

  it('keeps login and profile zero-DOM when disabled/empty and renders sorted social providers with dynamic Origin authorize', async () => {
    expect(extAuthSocialModule.id).toBe('auth-social');

    // 1. 扩展未启用或公开渠道列表为空：登录页零社交区域、个人中心无社交页签
    apiMocks.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [{ id: 'auth-social', metadata: { providers: [] } }],
      tenantEnabled: false,
    });
    const offCtx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(apiMocks.getLoginConfigApi).toHaveBeenCalledTimes(1);
      });
      await flushUi();
      expect(
        offCtx.container.querySelector('[data-testid="login-social-section"]'),
      ).toBeNull();
    } finally {
      offCtx.cleanup();
    }

    const EmptyStub = defineComponent({ render: () => h('div') });
    const profileOffRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ProfileView, name: 'Profile', path: '/profile' },
        { component: EmptyStub, name: 'Dashboard', path: '/dashboard' },
      ],
    });
    await profileOffRouter.push('/profile');
    await profileOffRouter.isReady();
    const profileOffApp = createApp(ProfileView);
    await initStores(profileOffApp, {
      namespace: `vben-social-off-${Date.now()}`,
    });
    profileOffApp.use(profileOffRouter);
    registerAuthNavigation(profileOffRouter);
    useAccessStore().setAccessToken('tok-off');
    useAccessStore().setIsAccessChecked(true);
    useAuthStore().setHasAccessibleMenus(true);
    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({ enabledExtensions: [] }),
    );
    apiMocks.getPersonalProfileApi.mockResolvedValueOnce(
      createSamplePersonalProfile(),
    );
    await useAuthStore().fetchUserInfo();
    const profileOffContainer = document.createElement('div');
    document.body.append(profileOffContainer);
    profileOffApp.mount(profileOffContainer);
    try {
      await vi.waitFor(() => {
        const tabs = [
          ...profileOffContainer.querySelectorAll('[role="tab"]'),
        ].map((el) => el.textContent?.trim());
        expect(tabs).toEqual(['基本资料', '修改密码']);
      });
    } finally {
      profileOffApp.unmount();
      profileOffContainer.remove();
    }

    // 2. 启用多渠道：按 sort ASC, providerKey ASC 排序渲染并附带当前 Origin 动态回调发起授权跳转
    apiMocks.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'social'],
      loginExtensions: [
        {
          id: 'auth-social',
          metadata: {
            providers: [
              {
                displayName: 'Gitee',
                providerKey: 'gitee',
                providerType: 'GITEE',
                sort: 30,
              },
              {
                displayName: 'GitHub',
                providerKey: 'github',
                providerType: 'GITHUB',
                sort: 10,
              },
              {
                displayName: '企业微信',
                providerKey: 'wecom-main',
                providerType: 'WECOM',
                sort: 10,
              },
            ],
          },
        },
      ],
      tenantEnabled: true,
    });

    apiMocks.requestSocialAuthorizeApi.mockResolvedValueOnce({
      authorizeUrl: 'https://github.com/login/oauth/authorize?state=vben1',
    });

    const onCtx = await mountVbenLoginView('/auth/login?redirect=/profile');
    try {
      await vi.waitFor(() => {
        expect(
          onCtx.container.querySelector('[data-testid="login-social-section"]'),
        ).not.toBeNull();
      });
      const buttons = [
        ...onCtx.container.querySelectorAll<HTMLElement>(
          '[data-testid^="login-social-btn-"]',
        ),
      ];
      expect(buttons.map((el) => el.dataset.testid)).toEqual([
        'login-social-btn-github',
        'login-social-btn-wecom-main',
        'login-social-btn-gitee',
      ]);

      await setInputValue(onCtx.container, 'login-tenant-input', 'tenant_v');
      await clickTestId(onCtx.container, 'login-social-btn-github');

      await vi.waitFor(() => {
        expect(apiMocks.requestSocialAuthorizeApi).toHaveBeenCalledWith({
          mode: 'login',
          postLoginRedirect: '/profile',
          providerKey: 'github',
          redirectUri: `${window.location.origin}/auth/social/callback`,
          tenantCode: 'tenant_v',
        });
        expect(apiMocks.redirectBrowserToAuthorizeUrl).toHaveBeenCalledWith(
          'https://github.com/login/oauth/authorize?state=vben1',
        );
      });
    } finally {
      onCtx.cleanup();
    }
  });

  it('activates SolidLoginOverlay, locks tenantCode, merges extras for password & OTP logins without cross-module coupling, and auto-clears on targeted error codes', async () => {
    const loginConfig: LoginConfigVO = {
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'sms', 'social'],
      loginExtensions: [
        { id: 'auth-otp', metadata: { emailEnabled: false, smsEnabled: true } },
        {
          id: 'auth-social',
          metadata: {
            providers: [
              {
                displayName: 'GitHub',
                providerKey: 'github',
                providerType: 'GITHUB',
                sort: 1,
              },
            ],
          },
        },
      ],
      tenantEnabled: true,
    };
    apiMocks.getLoginConfigApi.mockResolvedValue(loginConfig);
    apiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());

    // 1. sessionStorage 待绑定激活覆盖层：锁定租户框、保留 101001 错误下的覆盖层、账密登录合并 socialBindTicket 并清空缓存
    savePendingSocialBind({
      bindTicket: 'vben-bind-pw-1',
      expiresAt: Date.now() + 300_000,
      providerKey: 'github',
      providerType: 'GITHUB',
      socialPreview: {
        nickname: 'OctocatVben',
        providerKey: 'github',
        providerType: 'GITHUB',
      },
      tenantCode: '10086',
    });

    apiMocks.loginApi
      .mockRejectedValueOnce(
        new AdminApiError({ code: 101_001, msg: '账号或密码错误' }),
      )
      .mockResolvedValueOnce({
        expireIn: 7200,
        tenantId: '10086',
        tenantName: '测试租户',
        tokenName: 'satoken-admin',
        tokenValue: 'tok-vben-bound',
      });

    const pwCtx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          pwCtx.container.querySelector('[data-testid="login-overlay-banner"]'),
        ).not.toBeNull();
      });
      expect(
        pwCtx.container.querySelector('[data-testid="login-overlay-banner"]')
          ?.textContent,
      ).toContain('OctocatVben');
      const tenantEl = findInputElement(pwCtx.container, 'login-tenant-input');
      expect(tenantEl.value).toBe('10086');
      expect(tenantEl.readOnly).toBe(true);
      expect(tenantEl.disabled).toBe(true);

      await setInputValue(pwCtx.container, 'login-username-input', 'alice');
      await setInputValue(pwCtx.container, 'login-password-input', 'Wrong@123');
      await clickTestId(pwCtx.container, 'login-submit-btn');

      await vi.waitFor(() => {
        expect(
          pwCtx.container.querySelector('[data-testid="login-error-alert"]')
            ?.textContent,
        ).toContain('账号或密码错误');
      });
      expect(
        pwCtx.container.querySelector('[data-testid="login-overlay-banner"]'),
      ).not.toBeNull();
      expect(readPendingSocialBind()).not.toBeNull();

      await setInputValue(pwCtx.container, 'login-password-input', 'Right@123');
      await clickTestId(pwCtx.container, 'login-submit-btn');

      await vi.waitFor(() => {
        expect(pwCtx.router.currentRoute.value.path).toBe('/dashboard');
      });
      expect(apiMocks.loginApi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          extras: { socialBindTicket: 'vben-bind-pw-1' },
          grantType: 'password',
          tenantCode: '10086',
          username: 'alice',
        }),
      );
      expect(readPendingSocialBind()).toBeNull();
    } finally {
      pwCtx.cleanup();
    }

    // 2. OTP 登录页签协同：经宿主覆盖层自动合入 socialBindTicket，命中 113006 自动清理覆盖层与缓存但保留错误提示
    savePendingSocialBind({
      bindTicket: 'vben-bind-otp-2',
      expiresAt: Date.now() + 300_000,
      providerKey: 'github',
      providerType: 'GITHUB',
      tenantCode: '10088',
    });
    apiMocks.loginApi.mockRejectedValueOnce(
      new AdminApiError({
        code: 113_006,
        msg: '该第三方账号已被其他后台账号绑定',
      }),
    );

    const otpCtx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          otpCtx.container.querySelector('[data-testid="login-tab-sms"]'),
        ).not.toBeNull();
        expect(
          otpCtx.container.querySelector(
            '[data-testid="login-overlay-banner"]',
          ),
        ).not.toBeNull();
      });
      await clickTestId(otpCtx.container, 'login-tab-sms');
      await vi.waitFor(() => {
        expect(
          otpCtx.container.querySelector(
            '[data-testid="login-otp-target-input"]',
          ),
        ).not.toBeNull();
      });

      await setInputValue(
        otpCtx.container,
        'login-otp-target-input',
        '13800138000',
      );
      await setInputValue(otpCtx.container, 'login-otp-code-input', '654321');
      await clickTestId(otpCtx.container, 'login-otp-submit-btn');

      await vi.waitFor(() => {
        expect(apiMocks.loginApi).toHaveBeenLastCalledWith({
          extras: {
            code: '654321',
            socialBindTicket: 'vben-bind-otp-2',
            target: '13800138000',
          },
          grantType: 'sms',
          tenantCode: '10088',
        });
        expect(
          otpCtx.container.querySelector('[data-testid="login-error-alert"]')
            ?.textContent,
        ).toContain('该第三方账号已被其他后台账号绑定');
      });
      expect(
        otpCtx.container.querySelector('[data-testid="login-overlay-banner"]'),
      ).toBeNull();
      expect(readPendingSocialBind()).toBeNull();
    } finally {
      otpCtx.cleanup();
    }

    // 3. 点击“取消绑定”：撤回覆盖层、解锁租户输入并清理 sessionStorage
    savePendingSocialBind({
      bindTicket: 'vben-bind-cancel-3',
      expiresAt: Date.now() + 300_000,
      providerKey: 'github',
      providerType: 'GITHUB',
      tenantCode: '20001',
    });
    const cancelCtx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          cancelCtx.container.querySelector(
            '[data-testid="login-overlay-cancel-btn"]',
          ),
        ).not.toBeNull();
      });
      await clickTestId(cancelCtx.container, 'login-overlay-cancel-btn');

      expect(
        cancelCtx.container.querySelector(
          '[data-testid="login-overlay-banner"]',
        ),
      ).toBeNull();
      expect(readPendingSocialBind()).toBeNull();
      const unlockedTenant = findInputElement(
        cancelCtx.container,
        'login-tenant-input',
      );
      expect(unlockedTenant.disabled).toBe(false);
      expect(unlockedTenant.readOnly).toBe(false);
    } finally {
      cancelCtx.cleanup();
    }
  });

  it('allows /auth/social/callback through VBen guard even with stale token and completes 4 callback flows and rollback', async () => {
    // 1. 携带过期残余 Token 进入 /auth/social/callback：VBen 守卫直接放行，命中 BIND_REQUIRED 清残余会话写入 sessionStorage 回 /auth/login
    const appStub = defineComponent({ render: () => h('div') });
    const guardRouter = createRouter({
      history: createMemoryHistory(),
      routes: cloneDeep(appRoutes),
    });
    const guardApp = createApp(appStub);
    const guardPinia = await initStores(guardApp, {
      namespace: `vben-callback-guard-${Date.now()}`,
    });
    guardApp.use(guardRouter);
    createRouterGuard(guardRouter);

    useAccessStore().setAccessToken('expired-stale-vben-token');
    await guardRouter.push('/auth/social/callback?state=st-bind&code=c1');
    await guardRouter.isReady();
    expect(guardRouter.currentRoute.value.path).toBe('/auth/social/callback');
    expect(guardRouter.currentRoute.value.name).toBe('ExtAuthSocialCallback');
    expect(apiMocks.getAuthInfoApi).not.toHaveBeenCalled();

    apiMocks.submitSocialCallbackApi.mockResolvedValueOnce({
      bindTicket: 'vben-bind-ticket-xyz',
      expireSeconds: 600,
      mode: 'login',
      postLoginRedirect: '/system/overview',
      socialPreview: {
        nickname: 'VbenAlice',
        providerKey: 'github',
        providerType: 'GITHUB',
        username: 'vben_alice',
      },
      status: 'BIND_REQUIRED',
      tenantCode: 'tenant_x',
    });

    const bindContainer = document.createElement('div');
    document.body.append(bindContainer);
    const sharedBindApp = createApp(SocialCallbackView);
    sharedBindApp.use(guardPinia);
    sharedBindApp.use(guardRouter);
    sharedBindApp.mount(bindContainer);
    try {
      await vi.waitFor(
        () => {
          expect(guardRouter.currentRoute.value.path).toBe('/auth/login');
        },
        { timeout: 10_000 },
      );
      expect(guardRouter.currentRoute.value.fullPath).not.toContain(
        'bindTicket',
      );
      expect(guardRouter.currentRoute.value.query.redirect).toBe(
        '/system/overview',
      );
      expect(useAccessStore().accessToken).toBeNull();
      const storedBind = JSON.parse(
        sessionStorage.getItem(SOCIAL_PENDING_BIND_STORAGE_KEY) ?? '{}',
      );
      expect(storedBind.bindTicket).toBe('vben-bind-ticket-xyz');
      expect(localStorage.getItem(SOCIAL_PENDING_BIND_STORAGE_KEY)).toBeNull();
    } finally {
      sharedBindApp.unmount();
      bindContainer.remove();
    }

    // 2. CANCELLED (mode=bind) 返回 /profile?tab=social & BOUND 直接跳转 /profile?tab=social
    const mountCallback = async (
      fullPath: string,
      mockResult?: Promise<SocialCallbackVO>,
    ) => {
      const EmptyStub = defineComponent({ render: () => h('div') });
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { component: SocialCallbackView, path: '/auth/social/callback' },
          { component: EmptyStub, path: '/auth/login' },
          { component: EmptyStub, path: '/dashboard' },
          { component: EmptyStub, path: '/profile' },
          { component: EmptyStub, path: '/system/overview' },
        ],
      });
      if (mockResult) {
        apiMocks.submitSocialCallbackApi.mockReturnValueOnce(mockResult);
      }
      await router.push(fullPath);
      await router.isReady();
      const container = document.createElement('div');
      document.body.append(container);
      const app = createApp(SocialCallbackView);
      await initStores(app, {
        namespace: `vben-cb-${Date.now()}-${Math.random()}`,
      });
      app.use(router);
      app.mount(container);
      await flushUi();
      return {
        cleanup: () => {
          app.unmount();
          container.remove();
        },
        container,
        router,
      };
    };

    const cancelCtx = await mountCallback(
      '/auth/social/callback?state=st-cancel&error=access_denied',
      Promise.resolve({
        message: '已取消绑定授权',
        mode: 'bind',
        status: 'CANCELLED',
      }),
    );
    try {
      await vi.waitFor(() => {
        expect(
          cancelCtx.container.querySelector(
            '[data-testid="social-callback-status"]',
          )?.textContent,
        ).toContain('已取消绑定授权');
      });
      await clickTestId(cancelCtx.container, 'social-callback-back-btn');
      await vi.waitFor(() => {
        expect(cancelCtx.router.currentRoute.value.fullPath).toBe(
          '/profile?tab=social',
        );
      });
    } finally {
      cancelCtx.cleanup();
    }

    const boundCtx = await mountCallback(
      '/auth/social/callback?state=st-bound&code=ok',
      Promise.resolve({ mode: 'bind', status: 'BOUND' }),
    );
    try {
      await vi.waitFor(() => {
        expect(boundCtx.router.currentRoute.value.fullPath).toBe(
          '/profile?tab=social',
        );
      });
    } finally {
      boundCtx.cleanup();
    }

    // 3. LOGIN_READY：透传钉钉 authCode，调用内置拉取 userInfo 的 authStore.login，并重置 isAccessChecked 交由守卫生成路由跳转
    apiMocks.loginApi.mockResolvedValueOnce({
      expireIn: 7200,
      tenantId: '0',
      tenantName: '平台默认租户',
      tokenName: 'satoken-admin',
      tokenValue: 'tok-vben-ding',
    });
    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({ enabledExtensions: ['auth-social', 'notice'] }),
    );
    const loginReadyCtx = await mountCallback(
      '/auth/social/callback?state=st-ding&authCode=ding-code-1',
      Promise.resolve({
        expireSeconds: 60,
        loginTicket: 'login-tkt-vben-ding',
        mode: 'login',
        postLoginRedirect: '/system/overview',
        socialPreview: {
          nickname: '钉钉Vben用户',
          providerKey: 'dingtalk',
          providerType: 'DINGTALK',
        },
        status: 'LOGIN_READY',
        tenantCode: '000000',
      }),
    );
    try {
      await vi.waitFor(() => {
        expect(loginReadyCtx.router.currentRoute.value.path).toBe(
          '/system/overview',
        );
      });
      expect(apiMocks.submitSocialCallbackApi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          authCode: 'ding-code-1',
          state: 'st-ding',
        }),
      );
      expect(apiMocks.loginApi).toHaveBeenCalledWith({
        extras: { ticket: 'login-tkt-vben-ding' },
        grantType: 'social',
        tenantCode: '000000',
      });
      expect(useAuthStore().isInitialized).toBe(true);
      expect(useAccessStore().isAccessChecked).toBe(false);
    } finally {
      loginReadyCtx.cleanup();
    }

    // 4. LOGIN_READY 内部 fetchUserInfo 失败：VBen authStore.login 自动回滚清理令牌与会话并展示错误引导
    apiMocks.loginApi.mockResolvedValueOnce({
      expireIn: 7200,
      tenantId: '0',
      tenantName: '平台默认租户',
      tokenName: 'satoken-admin',
      tokenValue: 'tok-vben-half',
    });
    apiMocks.getAuthInfoApi.mockRejectedValueOnce(
      new AdminApiError({ code: 500, msg: '拉取用户信息异常' }),
    );
    const failCtx = await mountCallback(
      '/auth/social/callback?state=st-fail&code=c2',
      Promise.resolve({
        expireSeconds: 60,
        loginTicket: 'login-tkt-fail',
        mode: 'login',
        status: 'LOGIN_READY',
        tenantCode: '000000',
      }),
    );
    try {
      await vi.waitFor(() => {
        expect(
          failCtx.container.querySelector(
            '[data-testid="social-callback-error"]',
          ),
        ).not.toBeNull();
      });
      expect(useAccessStore().accessToken).toBeNull();
      expect(useAuthStore().isAuthenticated).toBe(false);
      expect(
        failCtx.container.querySelector(
          '[data-testid="social-callback-back-btn"]',
        ),
      ).not.toBeNull();
    } finally {
      failCtx.cleanup();
    }
  }, 15_000);

  it('renders bindings, disabled legacy bindings, cross-tenant observation hint, and bind/unbind actions in ProfileView social tab', async () => {
    const EmptyStub = defineComponent({ render: () => h('div') });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ProfileView, name: 'Profile', path: '/profile' },
        { component: EmptyStub, name: 'Dashboard', path: '/dashboard' },
      ],
    });
    await router.push('/profile?tab=social');
    await router.isReady();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ProfileView);
    await initStores(app, { namespace: `vben-profile-social-${Date.now()}` });
    app.use(router);
    registerAuthNavigation(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();

    apiMocks.getAuthInfoApi.mockResolvedValue(
      createSampleProfile({
        enabledExtensions: ['auth-social'],
        roles: ['super_admin'],
        tenantEnabled: true,
        tenantId: '0',
      }),
    );
    apiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile({ tenantId: '0' }),
    );
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'social'],
      loginExtensions: [
        {
          id: 'auth-social',
          metadata: {
            providers: [
              {
                displayName: 'GitHub',
                providerKey: 'github',
                providerType: 'GITHUB',
                sort: 10,
              },
              {
                displayName: 'Gitee',
                providerKey: 'gitee',
                providerType: 'GITEE',
                sort: 20,
              },
            ],
          },
        },
      ],
      tenantEnabled: true,
    });
    apiMocks.getAuthRoutesApi.mockResolvedValue(createSampleMenus());

    apiMocks.getSocialBindingsApi
      .mockResolvedValueOnce([
        {
          boundTime: '2026-12-08 09:00:00',
          externalNickname: 'AtengVben',
          externalUsername: 'atengk',
          providerKey: 'github',
          providerType: 'GITHUB',
        },
        {
          boundTime: '2026-11-01 12:00:00',
          externalNickname: '停用飞书旧账号',
          providerKey: 'feishu-legacy',
          providerType: 'FEISHU',
        },
      ] as SocialBindingVO[])
      .mockResolvedValueOnce([
        {
          boundTime: '2026-12-08 09:00:00',
          externalNickname: 'AtengVben',
          externalUsername: 'atengk',
          providerKey: 'github',
          providerType: 'GITHUB',
        },
      ] as SocialBindingVO[]);

    accessStore.setAccessToken('tok-vben-profile');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    await authStore.fetchUserInfo();
    // 切换至租户 2001 模拟平台超管跨租户观察态
    await tenantStore.switchTenant('2001', router);
    // 单测未注册 routeController，切换结束后显式恢复路由就绪标记以贴合真实 reloadAccessRoutes 闭环
    accessStore.setIsAccessChecked(true);
    expect(tenantStore.isObservingTenant).toBe(true);

    app.mount(container);
    try {
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="profile-social-list"]'),
        ).not.toBeNull();
      });

      expect(
        container.querySelector(
          '[data-testid="profile-social-observation-hint"]',
        ),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="profile-social-item-github"]')
          ?.textContent,
      ).toContain('AtengVben');
      expect(
        container.querySelector('[data-testid="profile-social-unbind-github"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="profile-social-bind-gitee"]'),
      ).not.toBeNull();
      expect(
        container.querySelector(
          '[data-testid="profile-social-item-feishu-legacy"]',
        )?.textContent,
      ).toContain('渠道已停用 · 仅支持解绑');

      // 1. 去绑定发起 mode=bind 授权
      apiMocks.requestSocialAuthorizeApi.mockResolvedValueOnce({
        authorizeUrl: 'https://gitee.com/oauth/authorize?state=vben-bind-1',
      });

      await clickTestId(container, 'profile-social-bind-gitee');
      await vi.waitFor(() => {
        expect(apiMocks.requestSocialAuthorizeApi).toHaveBeenCalledWith({
          mode: 'bind',
          postLoginRedirect: '/profile?tab=social',
          providerKey: 'gitee',
          redirectUri: `${window.location.origin}/auth/social/callback`,
        });
        expect(apiMocks.redirectBrowserToAuthorizeUrl).toHaveBeenCalledWith(
          'https://gitee.com/oauth/authorize?state=vben-bind-1',
        );
      });

      // 2. Modal.confirm 二次确认解绑并刷新清单
      apiMocks.unbindSocialAccountApi.mockResolvedValueOnce();
      vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
        void config.onOk?.();
        return {
          destroy: vi.fn(),
          update: vi.fn(),
        };
      });

      await clickTestId(container, 'profile-social-unbind-feishu-legacy');

      await vi.waitFor(() => {
        expect(apiMocks.unbindSocialAccountApi).toHaveBeenCalledWith(
          'feishu-legacy',
        );
        expect(apiMocks.getSocialBindingsApi).toHaveBeenCalledTimes(2);
        expect(
          container.querySelector(
            '[data-testid="profile-social-item-feishu-legacy"]',
          ),
        ).toBeNull();
      });

      // 3. 验证 sessionStorage 过期后自动清理
      savePendingSocialBind({
        bindTicket: 'expired-vben-tkt',
        expiresAt: 1000,
        providerKey: 'github',
        providerType: 'GITHUB',
      });
      expect(readPendingSocialBind(2000)).toBeNull();
      expect(
        sessionStorage.getItem(SOCIAL_PENDING_BIND_STORAGE_KEY),
      ).toBeNull();
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('enforces pure VBen module boundaries without cross-extension imports or legacy design tokens', async () => {
    // 校验 requestClient 调用约定
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValueOnce({ authorizeUrl: 'https://example.com/auth' });
    const actualSocialApi =
      await vi.importActual<typeof import('../api')>('../api');
    const authRes = await actualSocialApi.requestSocialAuthorizeApi({
      mode: 'login',
      providerKey: 'github',
      redirectUri: 'http://localhost:28001/auth/social/callback',
    });
    expect(authRes.authorizeUrl).toBe('https://example.com/auth');
    expect(postSpy).toHaveBeenCalledWith(
      '/admin/ext/auth-social/authorize',
      expect.objectContaining({ mode: 'login', providerKey: 'github' }),
      expect.objectContaining({ silentError: true, skipAuthHeader: true }),
    );
    postSpy.mockRestore();

    const moduleDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const files = collectModuleFiles(moduleDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenScopeToken = ['@', 'atengk/'].join('');
    const forbiddenLegacyUiPkg = ['ant', 'design', 'vue'].join('-');
    const forbiddenCrossExtToken = ['ext', 'auth', 'otp'].join('-');
    const forbiddenPackagePattern = new RegExp(
      `(?:${forbiddenScopeToken}|['"]${forbiddenLegacyUiPkg}['"]|${forbiddenCrossExtToken})`,
    );
    const forbiddenLegacyPrefix = ['solid', 'ext'].join('-');
    const forbiddenLegacyTokenPattern = new RegExp(
      `(?<![-.\\w])${forbiddenLegacyPrefix}-[a-z0-9-]+(?![-.\\w])`,
      'i',
    );
    const violations: string[] = [];

    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(moduleDir, filePath).replaceAll('\\', '/');
      if (forbiddenPackagePattern.test(content)) {
        violations.push(`${rel}: forbidden stack or cross-ext reference`);
      }
      if (forbiddenLegacyTokenPattern.test(content)) {
        violations.push(`${rel}: forbidden residual token`);
      }
    }

    expect(violations).toEqual([]);
  });
});
