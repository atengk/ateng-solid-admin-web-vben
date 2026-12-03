import type { AdminProfileVO, CaptchaVO, LoginConfigVO } from '#/api';

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import {
  buildLoginRedirectQuery,
  resolveSafePostLoginPath,
  sanitizeRedirectTarget,
} from '#/router/redirect';
import { useAuthStore, useTenantStore } from '#/store';

import LoginView from '../login.vue';
import { LOGIN_REMEMBER_STORAGE_KEY, useLoginAuth } from '../use-login-auth';

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  getLoginConfigApi: vi.fn<() => Promise<LoginConfigVO>>(),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getCaptcha: apiMocks.getCaptcha,
    getLoginConfigApi: apiMocks.getLoginConfigApi,
    loginApi: apiMocks.loginApi,
    logoutApi: apiMocks.logoutApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    loginDate: '2026-11-29 19:55:00',
    loginIp: '127.0.0.1',
    nickname: '平台超管',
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

async function mountLoginComponent(
  component: Parameters<typeof createApp>[0],
  redirectQuery?: string,
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        component: { render: () => h('div') },
        name: 'Login',
        path: '/auth/login',
      },
      {
        component: { render: () => h('div') },
        name: 'Dashboard',
        path: '/dashboard',
      },
      {
        component: { render: () => h('div') },
        name: 'Users',
        path: '/system/user',
      },
    ],
  });
  await router.push({
    path: '/auth/login',
    query: redirectQuery ? { redirect: redirectQuery } : undefined,
  });
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(component);
  const pinia = createPinia();
  setActivePinia(pinia);
  app.use(pinia);
  app.use(router);
  app.mount(container);

  await nextTick();
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await nextTick();

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    router,
  };
}

async function mountWithLoginAuth(
  onTenantUnavailable?: () => void,
  redirectQuery?: string,
) {
  let exposed!: ReturnType<typeof useLoginAuth>;
  const Host = defineComponent({
    setup() {
      exposed = useLoginAuth({ onTenantUnavailable });
      return () => h('div');
    },
  });
  const mounted = await mountLoginComponent(Host, redirectQuery);

  return {
    ...mounted,
    exposed,
  };
}

async function mountLoginView(redirectQuery?: string) {
  return mountLoginComponent(LoginView, redirectQuery);
}

describe('redirect safety & authentication login flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('sanitizes redirect targets to block Open Redirect and nested login URLs', () => {
    expect(sanitizeRedirectTarget('/system/user?page=1')).toBe(
      '/system/user?page=1',
    );
    expect(sanitizeRedirectTarget('//evil.com')).toBeUndefined();
    expect(sanitizeRedirectTarget('https://evil.com/phish')).toBeUndefined();
    expect(sanitizeRedirectTarget('/%2Fevil.com')).toBeUndefined();
    expect(
      sanitizeRedirectTarget('/auth/login?redirect=/dashboard'),
    ).toBeUndefined();
    expect(sanitizeRedirectTarget('/login')).toBeUndefined();
    expect(sanitizeRedirectTarget('/403')).toBeUndefined();
    expect(buildLoginRedirectQuery('/auth/login')).toEqual({});
    expect(buildLoginRedirectQuery('/dashboard')).toEqual({});
    expect(buildLoginRedirectQuery('/system/role')).toEqual({
      redirect: '/system/role',
    });
    expect(resolveSafePostLoginPath('//evil.com', '/dashboard')).toBe(
      '/dashboard',
    );
  });

  it('loads captcha, submits login when tenantEnabled=false using 000000, persists only username/tenantCode, and redirects safely', async () => {
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: true,
      enabledGrantTypes: ['password'],
      loginExtensions: [],
      tenantEnabled: false,
    });
    apiMocks.getCaptcha.mockResolvedValue({
      captchaKey: 'ck-1',
      enabled: true,
      expireSeconds: 120,
      imageBase64: 'data:image/png;base64,AAA',
      tenantEnabled: false,
    });
    apiMocks.loginApi.mockResolvedValue({
      expireIn: 7200,
      tenantId: '0',
      tenantName: '平台默认租户',
      tokenName: 'satoken-admin',
      tokenValue: 'tok-999',
    });
    apiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());

    const ctx = await mountWithLoginAuth(undefined, '/system/user');
    try {
      expect(ctx.exposed.captcha.enabled).toBe(true);
      expect(ctx.exposed.captcha.tenantEnabled).toBe(false);

      ctx.exposed.form.username = 'superadmin';
      ctx.exposed.form.password = 'Secret#123';
      ctx.exposed.form.captchaCode = 'ab12';
      ctx.exposed.rememberAccount.value = true;

      await ctx.exposed.handleSubmit();

      expect(apiMocks.loginApi).toHaveBeenCalledWith({
        captchaCode: 'ab12',
        captchaKey: 'ck-1',
        grantType: 'password',
        password: 'Secret#123',
        tenantCode: '000000',
        username: 'superadmin',
      });

      const savedRaw = localStorage.getItem(LOGIN_REMEMBER_STORAGE_KEY) || '';
      expect(savedRaw).toContain('superadmin');
      expect(savedRaw).not.toContain('Secret#123');

      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      expect(authStore.tenantEnabled).toBe(false);
      expect(tenantStore.activeTenantId).toBe('0');
      expect(ctx.router.currentRoute.value.path).toBe('/system/user');
    } finally {
      ctx.cleanup();
    }
  });

  it('refreshes captcha on failure, focuses tenant on 101005, and manages 101004 ACCOUNT vs IP lock countdowns', async () => {
    vi.useFakeTimers();

    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: true,
      enabledGrantTypes: ['password'],
      loginExtensions: [],
      tenantEnabled: true,
    });
    apiMocks.getCaptcha
      .mockResolvedValueOnce({
        captchaKey: 'ck-init',
        enabled: true,
        expireSeconds: 120,
        imageBase64: 'data:image/png;base64,111',
        tenantEnabled: true,
      })
      .mockResolvedValue({
        captchaKey: 'ck-next',
        enabled: true,
        expireSeconds: 120,
        imageBase64: 'data:image/png;base64,222',
        tenantEnabled: true,
      });

    const onTenantUnavailable = vi.fn();
    const ctx = await mountWithLoginAuth(onTenantUnavailable);
    try {
      // 等待首次 mount 拉取 captcha 的微任务落地
      await vi.advanceTimersByTimeAsync(10);

      // 1. 101005 租户停用错误触发聚焦回调与自动刷新验证码
      apiMocks.loginApi.mockRejectedValueOnce(
        new AdminApiError({ code: 101_005, msg: '当前租户已停用' }),
      );
      ctx.exposed.form.tenantCode = 't001';
      ctx.exposed.form.username = 'alice';
      ctx.exposed.form.password = 'Wrong#123';
      ctx.exposed.form.captchaCode = '1111';

      await ctx.exposed.handleSubmit();

      expect(onTenantUnavailable).toHaveBeenCalledTimes(1);
      expect(ctx.exposed.activeErrorText.value).toContain('当前租户已停用');
      expect(ctx.exposed.captcha.captchaKey).toBe('ck-next');
      expect(ctx.exposed.form.captchaCode).toBe('');

      // 2. 101004 ACCOUNT 维度锁定：展示倒计时并锁定提交，修改账号立即解锁
      apiMocks.loginApi.mockRejectedValueOnce(
        new AdminApiError({
          code: 101_004,
          data: { lockType: 'ACCOUNT', remainSeconds: 30 },
          msg: '账号已锁定',
        }),
      );
      ctx.exposed.form.captchaCode = '2222';
      await ctx.exposed.handleSubmit();

      expect(ctx.exposed.submitDisabled.value).toBe(true);
      expect(ctx.exposed.activeErrorText.value).toContain('00分30秒');

      ctx.exposed.form.username = 'bob';
      await nextTick();
      expect(ctx.exposed.submitDisabled.value).toBe(false);

      // 3. 101004 IP 维度锁定：修改账号保持锁定，倒计时归零后自动解除
      apiMocks.loginApi.mockRejectedValueOnce(
        new AdminApiError({
          code: 101_004,
          data: { lockType: 'IP', remainSeconds: 3 },
          msg: 'IP 已锁定',
        }),
      );
      ctx.exposed.form.captchaCode = '3333';
      await ctx.exposed.handleSubmit();

      ctx.exposed.form.username = 'carol';
      await nextTick();
      expect(ctx.exposed.submitDisabled.value).toBe(true);

      await vi.advanceTimersByTimeAsync(3000);
      expect(ctx.exposed.submitDisabled.value).toBe(false);
    } finally {
      ctx.cleanup();
    }
  });

  it('toggles tenant field, remember checkbox label, and mode indicator based on tenantEnabled', async () => {
    apiMocks.getLoginConfigApi
      .mockResolvedValueOnce({
        captchaEnabled: false,
        enabledGrantTypes: ['password'],
        loginExtensions: [],
        tenantEnabled: false,
      })
      .mockResolvedValueOnce({
        captchaEnabled: false,
        enabledGrantTypes: ['password'],
        loginExtensions: [],
        tenantEnabled: true,
      });

    const singleCtx = await mountLoginView();
    try {
      expect(apiMocks.getCaptcha).not.toHaveBeenCalled();
      expect(
        singleCtx.container.querySelector('[data-testid="login-tenant-input"]'),
      ).toBeNull();
      const singleRememberEl = singleCtx.container.querySelector(
        '[data-testid="login-remember-checkbox"]',
      );
      const singleRememberText =
        singleRememberEl?.closest('label')?.textContent?.trim() ??
        singleRememberEl?.textContent?.trim();
      expect(singleRememberText).toBe('记住账号');
      expect(singleRememberText).not.toContain('记住账号与租户');
      expect(singleCtx.container.textContent).toContain('平台单租户模式');
    } finally {
      singleCtx.cleanup();
    }

    const multiCtx = await mountLoginView();
    try {
      expect(apiMocks.getCaptcha).not.toHaveBeenCalled();
      expect(
        multiCtx.container.querySelector('[data-testid="login-tenant-input"]'),
      ).not.toBeNull();
      const multiRememberEl = multiCtx.container.querySelector(
        '[data-testid="login-remember-checkbox"]',
      );
      const multiRememberText =
        multiRememberEl?.closest('label')?.textContent?.trim() ??
        multiRememberEl?.textContent?.trim();
      expect(multiRememberText).toBe('记住账号与租户');
      expect(multiCtx.container.textContent).toContain('SaaS 多租户模式');
    } finally {
      multiCtx.cleanup();
    }
  });
});
