import type { AdminProfileVO, CaptchaVO } from '#/api';

import { defineComponent, h, nextTick } from 'vue';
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

import { LOGIN_REMEMBER_STORAGE_KEY, useLoginAuth } from '../use-login-auth';

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getCaptcha: apiMocks.getCaptcha,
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

async function mountWithLoginAuth(
  onTenantUnavailable?: () => void,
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

  let exposed!: ReturnType<typeof useLoginAuth>;
  const { createApp } = await import('vue');
  const Host = defineComponent({
    setup() {
      exposed = useLoginAuth({ onTenantUnavailable });
      return () => h('div');
    },
  });
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(Host);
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
    exposed,
    router,
  };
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
});
