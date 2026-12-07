/* eslint-disable vue/one-component-per-file */
import type { SendOtpRequest, SendOtpVO } from '../api';

import type { AdminProfileVO, CaptchaVO, LoginConfigVO } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError, requestClient } from '#/api';
import { solidSlotRegistry } from '#/extensions';
import LoginView from '#/views/_core/authentication/login.vue';
import { LOGIN_REMEMBER_STORAGE_KEY } from '#/views/_core/authentication/use-login-auth';

/**
 * VBen 端 `login-tab` 第 4 核心壳位、`tenantEnabled` 透传与 `ext-auth-otp` 模块单元测试：
 * 覆盖纯密码零页签回归、单/双通道排序显隐与上限 3 页签截断、跨页签租户保留、
 * 内联图形验证码流、60s 与 112005 倒计时续接、101004/101005 宿主联动及纯 VBen 栈边界校验。
 *
 * @author Ateng
 * @since 2026-12-07
 */

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  getLoginConfigApi: vi.fn<() => Promise<LoginConfigVO>>(),
  loginApi: vi.fn(),
  logoutApi: vi.fn(),
  sendOtpCodeApi: vi.fn<(data: SendOtpRequest) => Promise<SendOtpVO>>(),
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

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    sendOtpCodeApi: apiMocks.sendOtpCodeApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['auth-otp'],
    nickname: '验证码用户',
    passwordNeedsChange: false,
    permissions: ['system:user:list'],
    roles: ['operator'],
    tenantEnabled: false,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10002',
    username: 'otpuser',
    ...overrides,
  };
}

async function flushUi(): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise<void>((resolve) => queueMicrotask(resolve));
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

async function waitForSelectorWithTimers(
  root: ParentNode,
  selector: string,
): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    if (root.querySelector(selector)) {
      return;
    }
    await vi.advanceTimersByTimeAsync(10);
    await flushUi();
  }
}

async function mountVbenLoginView(redirectQuery?: string) {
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
    ],
  });
  await router.push({
    path: '/auth/login',
    query: redirectQuery ? { redirect: redirectQuery } : undefined,
  });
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

describe('vben login-tab slot & ext-auth-otp module (#172)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    solidSlotRegistry.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
  });

  it('calls /admin/ext/auth-otp/send anonymously with silentError and parses 112005 retryAfterSeconds', async () => {
    const actualOtpApi =
      await vi.importActual<typeof import('../api')>('../api');
    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValueOnce({
      expireSeconds: 300,
      maskedTarget: '138****8000',
      resendCooldownSeconds: 60,
    });

    try {
      const result = await actualOtpApi.sendOtpCodeApi({
        captchaCode: 'ab12',
        captchaKey: 'ck-1',
        channel: 'sms',
        target: '13800138000',
        tenantCode: '000000',
      });
      expect(result.maskedTarget).toBe('138****8000');
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/ext/auth-otp/send',
        {
          captchaCode: 'ab12',
          captchaKey: 'ck-1',
          channel: 'sms',
          target: '13800138000',
          tenantCode: '000000',
        },
        expect.objectContaining({ silentError: true, skipAuthHeader: true }),
      );

      expect(
        actualOtpApi.extractRetryAfterSeconds(
          new AdminApiError({
            code: actualOtpApi.OTP_ERROR_SEND_COOLDOWN,
            data: { retryAfterSeconds: 45 },
            msg: '冷却中',
          }),
        ),
      ).toBe(45);
      expect(
        actualOtpApi.extractRetryAfterSeconds(
          new AdminApiError({ code: 101_001, msg: '图形码失效' }),
        ),
      ).toBeUndefined();
    } finally {
      postSpy.mockRestore();
    }
  });

  it('renders zero tabs in password-only mode and forwards tenantEnabled to login-extra', async () => {
    const extraLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        props: {
          tenantEnabled: { default: false, type: Boolean },
        },
        setup(props) {
          return () =>
            h(
              'div',
              {
                'data-tenant-enabled': String(props.tenantEnabled),
                'data-testid': 'vben-login-extra-probe',
              },
              'extra',
            );
        },
      }),
    });
    solidSlotRegistry.registerModule({
      id: 'social-probe',
      slots: [
        { key: 'probe', loader: extraLoader, order: 10, target: 'login-extra' },
      ],
    });

    apiMocks.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [{ id: 'social-probe', metadata: {} }],
      tenantEnabled: true,
    });

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="vben-login-extra-probe"]'),
        ).not.toBeNull();
      });
      expect(
        ctx.container.querySelector('[data-testid="login-tabs"]'),
      ).toBeNull();
      expect(
        ctx.container.querySelector('[data-testid="login-tab-password"]'),
      ).toBeNull();
      expect(
        ctx.container.querySelector('[data-testid="login-tab-sms"]'),
      ).toBeNull();
      expect(
        ctx.container.querySelector('[data-testid="login-tab-email"]'),
      ).toBeNull();
      const extraProbe = ctx.container.querySelector<HTMLElement>(
        '[data-testid="vben-login-extra-probe"]',
      );
      expect(extraProbe?.dataset.tenantEnabled).toBe('true');
    } finally {
      ctx.cleanup();
    }
  });

  it('renders ordered login-tab items by enabledGrantTypes and caps flat tabs at 3', async () => {
    solidSlotRegistry.registerModule({
      id: 'extra-third',
      slots: [
        {
          key: 'passkey',
          label: '密钥登录',
          loader: async () => ({
            default: defineComponent({ render: () => h('div') }),
          }),
          order: 30,
          target: 'login-tab',
        },
      ],
    });

    apiMocks.getLoginConfigApi.mockResolvedValueOnce({
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'email', 'sms'],
      loginExtensions: [
        { id: 'auth-otp', metadata: { emailEnabled: true, smsEnabled: true } },
        { id: 'extra-third', metadata: {} },
      ],
      tenantEnabled: false,
    });

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-tabs"]'),
        ).not.toBeNull();
      });
      const tabTexts = [
        ...ctx.container.querySelectorAll(
          '[data-testid="login-tabs"] [role="tab"]',
        ),
      ].map((el) => el.textContent?.trim());
      expect(tabTexts).toEqual(['密码登录', '短信登录', '邮箱登录']);
      expect(
        ctx.container.querySelector('[data-testid="login-tab-passkey"]'),
      ).toBeNull();
    } finally {
      ctx.cleanup();
    }
  });

  it('preserves tenantCode across tab switches, runs 60s countdown, and syncs 112005 retryAfterSeconds', async () => {
    let capSeq = 0;
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: true,
      enabledGrantTypes: ['password', 'sms', 'email'],
      loginExtensions: [
        {
          id: 'auth-otp',
          metadata: { codeLength: 6, resendCooldownSeconds: 60 },
        },
      ],
      tenantEnabled: true,
    });
    apiMocks.getCaptcha.mockImplementation(async () => {
      capSeq += 1;
      return {
        captchaKey: `vben-cap-${capSeq}`,
        enabled: true,
        expireSeconds: 120,
        imageBase64: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        tenantEnabled: true,
      };
    });

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-tenant-input"]'),
        ).not.toBeNull();
      });

      await setInputValue(ctx.container, 'login-tenant-input', '10008');
      await clickTestId(ctx.container, 'login-tab-sms');

      await vi.waitFor(
        () => {
          expect(
            ctx.container.querySelector(
              '[data-testid="login-otp-target-input"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 5000 },
      );
      vi.useFakeTimers();
      await flushUi();
      expect(
        ctx.container.querySelector('[data-testid="login-otp-target-input"]'),
      ).not.toBeNull();
      expect(findInputElement(ctx.container, 'login-tenant-input').value).toBe(
        '10008',
      );
      expect(
        ctx.container.querySelector('[data-testid="login-otp-captcha-input"]'),
      ).not.toBeNull();

      // 未填图形码时被客户端校验拦截，零发码请求
      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        '13800138000',
      );
      await clickTestId(ctx.container, 'login-otp-send-btn');
      expect(apiMocks.sendOtpCodeApi).not.toHaveBeenCalled();

      // 发码成功：冷却期间保留图形码输入与已验证禁用态不立即刷新，倒计时归零后自动清空刷新
      apiMocks.sendOtpCodeApi.mockResolvedValueOnce({
        expireSeconds: 300,
        maskedTarget: '138****8000',
        resendCooldownSeconds: 60,
      });
      await setInputValue(ctx.container, 'login-otp-captcha-input', 'wxyz');
      await clickTestId(ctx.container, 'login-otp-send-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();

      expect(apiMocks.sendOtpCodeApi).toHaveBeenCalledWith({
        captchaCode: 'wxyz',
        captchaKey: 'vben-cap-1',
        channel: 'sms',
        target: '13800138000',
        tenantCode: '10008',
      });
      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(1);
      const otpCaptchaEl = findInputElement(
        ctx.container,
        'login-otp-captcha-input',
      );
      expect(otpCaptchaEl.value).toBe('wxyz');
      expect(otpCaptchaEl.disabled).toBe(true);
      expect(
        ctx.container.querySelector(
          '[data-testid="login-otp-captcha-verified-hint"]',
        ),
      ).not.toBeNull();
      expect(
        ctx.container.querySelector('[data-testid="login-otp-sent-notice"]')
          ?.textContent,
      ).toContain(
        '若该手机号已绑定可用账号，验证码已发送至 138****8000，请注意查收',
      );
      const sendBtn = ctx.container.querySelector(
        '[data-testid="login-otp-send-btn"]',
      ) as HTMLButtonElement;
      expect(sendBtn.textContent?.trim()).toBe('60s 后重发');
      expect(sendBtn.disabled).toBe(true);

      // 推进 60 秒后恢复可用并自动清空且刷新图形验证码
      await vi.advanceTimersByTimeAsync(60_000);
      await flushUi();
      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(2);
      const refreshedCaptchaEl = findInputElement(
        ctx.container,
        'login-otp-captcha-input',
      );
      expect(refreshedCaptchaEl.value).toBe('');
      expect(refreshedCaptchaEl.disabled).toBe(false);
      expect(
        ctx.container.querySelector(
          '[data-testid="login-otp-captcha-verified-hint"]',
        ),
      ).toBeNull();
      expect(sendBtn.textContent?.trim()).toBe('获取验证码');
      expect(sendBtn.disabled).toBe(false);

      // 遇 112005 同步续接服务端冷却秒数并立即清空刷新图形码
      apiMocks.sendOtpCodeApi.mockRejectedValueOnce(
        new AdminApiError({
          code: 112_005,
          data: { retryAfterSeconds: 37 },
          msg: '发送过于频繁，请在 37 秒后重试',
        }),
      );
      await setInputValue(ctx.container, 'login-otp-captcha-input', 'efgh');
      await clickTestId(ctx.container, 'login-otp-send-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();

      expect(sendBtn.textContent?.trim()).toBe('37s 后重发');
      expect(
        ctx.container.querySelector('[data-testid="login-error-alert"]')
          ?.textContent,
      ).toContain('37 秒后重试');
      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(3);
      const afterErrorCaptchaEl = findInputElement(
        ctx.container,
        'login-otp-captcha-input',
      );
      expect(afterErrorCaptchaEl.value).toBe('');
      expect(afterErrorCaptchaEl.disabled).toBe(false);
    } finally {
      ctx.cleanup();
    }
  });

  it('handles 101005 focus, 101004 ACCOUNT vs IP lock isolation, OTP login submission, and privacy guard', async () => {
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: false,
      enabledGrantTypes: ['password', 'sms', 'email'],
      loginExtensions: [{ id: 'auth-otp', metadata: {} }],
      tenantEnabled: true,
    });
    apiMocks.loginApi
      .mockRejectedValueOnce(
        new AdminApiError({
          code: 101_004,
          data: { lockType: 'ACCOUNT', remainSeconds: 45 },
          msg: '账号连续失败已锁定',
        }),
      )
      .mockRejectedValueOnce(
        new AdminApiError({
          code: 101_004,
          data: { lockType: 'IP', remainSeconds: 30 },
          msg: 'IP 锁定',
        }),
      )
      .mockResolvedValue({
        expireIn: 7200,
        tenantId: '0',
        tenantName: '平台默认租户',
        tokenName: 'satoken-admin',
        tokenValue: 'tok-vben-otp',
      });
    apiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-tab-sms"]'),
        ).not.toBeNull();
      });

      await clickTestId(ctx.container, 'login-tab-sms');
      await vi.waitFor(
        () => {
          expect(
            ctx.container.querySelector(
              '[data-testid="login-otp-target-input"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 5000 },
      );
      vi.useFakeTimers();
      await flushUi();
      expect(
        ctx.container.querySelector('[data-testid="login-otp-target-input"]'),
      ).not.toBeNull();

      // 1. 发码遇 101005 聚焦租户输入框
      apiMocks.sendOtpCodeApi.mockRejectedValueOnce(
        new AdminApiError({ code: 101_005, msg: '当前租户不可用' }),
      );
      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        '13800138000',
      );
      await clickTestId(ctx.container, 'login-otp-send-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();

      expect(
        ctx.container.querySelector('[data-testid="login-error-alert"]')
          ?.textContent,
      ).toContain('当前租户不可用');
      expect(document.activeElement).toBe(
        findInputElement(ctx.container, 'login-tenant-input'),
      );

      // 2. ACCOUNT 锁定 45s：改手机号立即解锁
      await setInputValue(ctx.container, 'login-otp-code-input', '123456');
      await clickTestId(ctx.container, 'login-otp-submit-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();

      const submitBtn = ctx.container.querySelector(
        '[data-testid="login-otp-submit-btn"]',
      ) as HTMLButtonElement;
      expect(
        ctx.container.querySelector('[data-testid="login-error-alert"]')
          ?.textContent,
      ).toContain('00分45秒');
      expect(submitBtn.disabled).toBe(true);

      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        '13900139000',
      );
      expect(submitBtn.disabled).toBe(false);

      // 3. IP 锁定 30s：改手机号与切到邮箱页签均保持锁定，倒计时归零后恢复
      await clickTestId(ctx.container, 'login-otp-submit-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();
      expect(submitBtn.disabled).toBe(true);

      await clickTestId(ctx.container, 'login-tab-email');
      await waitForSelectorWithTimers(
        ctx.container,
        '[data-testid="login-otp-submit-btn"]',
      );
      expect(
        ctx.container.querySelector('[data-testid="login-otp-submit-btn"]'),
      ).not.toBeNull();
      const emailSubmitBtn = ctx.container.querySelector(
        '[data-testid="login-otp-submit-btn"]',
      ) as HTMLButtonElement;
      expect(emailSubmitBtn.disabled).toBe(true);

      await vi.advanceTimersByTimeAsync(30_000);
      await flushUi();
      expect(emailSubmitBtn.disabled).toBe(false);

      // 4. 邮箱通道登录提交：仅传 grantType=email 与 extras={ target, code }，且禁止写入手机号/邮箱到本地存储
      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        'dev@example.com',
      );
      await setInputValue(ctx.container, 'login-otp-code-input', '654321');
      await clickTestId(ctx.container, 'login-otp-submit-btn');
      await vi.advanceTimersByTimeAsync(10);
      await flushUi();

      expect(apiMocks.loginApi).toHaveBeenLastCalledWith({
        extras: {
          code: '654321',
          target: 'dev@example.com',
        },
        grantType: 'email',
        tenantCode: '000000',
      });
      expect(ctx.router.currentRoute.value.path).toBe('/dashboard');
      const rememberedRaw =
        localStorage.getItem(LOGIN_REMEMBER_STORAGE_KEY) ?? '';
      expect(rememberedRaw).not.toContain('dev@example.com');
      expect(rememberedRaw).not.toContain('13900139000');
    } finally {
      ctx.cleanup();
    }
  });

  it('keeps ext-auth-otp free of disallowed scoped packages, ant-design-vue, and legacy extension tokens', () => {
    const moduleDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const files = collectModuleFiles(moduleDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenScopeToken = ['@', 'atengk/'].join('');
    const forbiddenPackagePattern = new RegExp(
      `(?:${forbiddenScopeToken}|['"]ant-design-vue['"])`,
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
        violations.push(`${rel}: forbidden stack dependency`);
      }
      if (forbiddenLegacyTokenPattern.test(content)) {
        violations.push(`${rel}: forbidden residual token`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('refreshes consumed captcha when switching back to password tab during cooldown and skips extra captcha on OTP login', async () => {
    let capSeq = 0;
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: true,
      enabledGrantTypes: ['password', 'email'],
      loginExtensions: [
        {
          id: 'auth-otp',
          metadata: {
            codeLength: 6,
            emailEnabled: true,
            resendCooldownSeconds: 60,
            smsEnabled: false,
          },
        },
      ],
      tenantEnabled: false,
    });
    apiMocks.getCaptcha.mockImplementation(async () => {
      capSeq += 1;
      return {
        captchaKey: `vben-switch-cap-${capSeq}`,
        enabled: true,
        expireSeconds: 120,
        imageBase64: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        tenantEnabled: false,
      };
    });
    apiMocks.sendOtpCodeApi.mockResolvedValue({
      expireSeconds: 300,
      maskedTarget: 'o***@example.com',
      resendCooldownSeconds: 60,
    });
    apiMocks.loginApi.mockResolvedValue({
      expireIn: 7200,
      tenantId: '0',
      tenantName: '平台默认租户',
      tokenName: 'satoken-admin',
      tokenValue: 'tok-vben-cooldown',
    });
    apiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-tab-email"]'),
        ).not.toBeNull();
      });

      // 1. 邮箱页签发码成功进入冷却期，然后切回密码登录页签：宿主补刷新一次图形验证码
      await clickTestId(ctx.container, 'login-tab-email');
      await vi.waitFor(
        () => {
          expect(
            ctx.container.querySelector(
              '[data-testid="login-otp-captcha-input"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 5000 },
      );
      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        'ops@example.com',
      );
      await setInputValue(ctx.container, 'login-otp-captcha-input', 'abcd');
      await clickTestId(ctx.container, 'login-otp-send-btn');
      await vi.waitFor(() => {
        expect(apiMocks.sendOtpCodeApi).toHaveBeenCalledTimes(1);
      });
      await flushUi();
      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(1);

      await clickTestId(ctx.container, 'login-tab-password');
      await vi.waitFor(() => {
        expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(2);
      });
      await flushUi();

      // 2. 再次切回邮箱页签发码并直接在冷却期内登录成功，不触发多余 getCaptcha
      await clickTestId(ctx.container, 'login-tab-email');
      await vi.waitFor(
        () => {
          expect(
            ctx.container.querySelector(
              '[data-testid="login-otp-captcha-input"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 5000 },
      );
      await setInputValue(
        ctx.container,
        'login-otp-target-input',
        'ops@example.com',
      );
      await setInputValue(ctx.container, 'login-otp-captcha-input', 'efgh');
      await clickTestId(ctx.container, 'login-otp-send-btn');
      await vi.waitFor(() => {
        expect(apiMocks.sendOtpCodeApi).toHaveBeenCalledTimes(2);
      });
      await flushUi();
      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(2);

      await setInputValue(ctx.container, 'login-otp-code-input', '123456');
      await clickTestId(ctx.container, 'login-otp-submit-btn');
      await vi.waitFor(() => {
        expect(apiMocks.loginApi).toHaveBeenCalledTimes(1);
        expect(ctx.router.currentRoute.value.path).toBe('/dashboard');
      });
      await flushUi();

      expect(apiMocks.getCaptcha).toHaveBeenCalledTimes(2);
    } finally {
      ctx.cleanup();
    }
  });
});
