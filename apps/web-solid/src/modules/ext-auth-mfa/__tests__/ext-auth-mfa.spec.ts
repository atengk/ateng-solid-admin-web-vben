/* eslint-disable vue/one-component-per-file */
import type {
  MfaAdminPageQuery,
  MfaAdminPolicyVO,
  MfaAdminRecordVO,
  MfaBindConfirmRequest,
  MfaBindInitVO,
  MfaRecoveryCodesVO,
  MfaSelfVerifyRequest,
  MfaSetupInitRequest,
  MfaSetupInitVO,
  PersonalMfaStatusVO,
} from '../api';

import type {
  AdminLoginRequest,
  AdminLoginVO,
  AdminProfileVO,
  CaptchaVO,
  LoginConfigVO,
  PageResult,
  PersonalProfileVO,
  RouteMenuVO,
} from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError, createPageResult, requestClient } from '#/api';
import { solidSlotRegistry } from '#/extensions';
import { $t, setupI18n } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';
import LoginView from '#/views/_core/authentication/login.vue';
import ProfileView from '#/views/_core/profile/index.vue';

import MfaLoginChallenge from '../components/MfaLoginChallenge.vue';
import extAuthMfaDescriptor from '../index';
import ExtAuthMfaView from '../views/index.vue';

/**
 * VBen 端通知透传、第 5 核心壳位 `login-challenge`、`authStore.login` 双阶段水合拦截与
 * 纯 `antdv-next` `ext-auth-mfa` 全链路单元测试（#203）。
 *
 * @author Ateng
 * @since 2026-12-11
 */

const apiMocks = vi.hoisted(() => ({
  confirmPersonalMfaBindApi:
    vi.fn<(data: MfaBindConfirmRequest) => Promise<MfaRecoveryCodesVO>>(),
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>().mockResolvedValue([]),
  getCaptcha: vi.fn<() => Promise<CaptchaVO>>(),
  getDictDataByTypeApi: vi.fn().mockResolvedValue([]),
  getLoginConfigApi: vi.fn<() => Promise<LoginConfigVO>>(),
  getMfaAdminPageApi:
    vi.fn<
      (params?: MfaAdminPageQuery) => Promise<PageResult<MfaAdminRecordVO>>
    >(),
  getMfaAdminPolicyApi: vi.fn<() => Promise<MfaAdminPolicyVO>>(),
  getPersonalMfaStatusApi: vi.fn<() => Promise<PersonalMfaStatusVO>>(),
  getPersonalProfileApi: vi.fn<() => Promise<PersonalProfileVO>>(),
  initForcedMfaSetupApi:
    vi.fn<(data: MfaSetupInitRequest) => Promise<MfaSetupInitVO>>(),
  initPersonalMfaBindApi: vi.fn<() => Promise<MfaBindInitVO>>(),
  loginApi: vi.fn<(payload: AdminLoginRequest) => Promise<AdminLoginVO>>(),
  logoutApi: vi.fn<() => Promise<void>>(),
  regeneratePersonalRecoveryCodesApi:
    vi.fn<(data: MfaSelfVerifyRequest) => Promise<MfaRecoveryCodesVO>>(),
  resetUserMfaApi: vi.fn<(userId: string) => Promise<void>>(),
  unbindPersonalMfaApi: vi.fn<(data: MfaSelfVerifyRequest) => Promise<void>>(),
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
    loginApi: apiMocks.loginApi,
    logoutApi: apiMocks.logoutApi,
  };
});

vi.mock('../api', async () => {
  const actual = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...actual,
    confirmPersonalMfaBindApi: apiMocks.confirmPersonalMfaBindApi,
    getMfaAdminPageApi: apiMocks.getMfaAdminPageApi,
    getMfaAdminPolicyApi: apiMocks.getMfaAdminPolicyApi,
    getPersonalMfaStatusApi: apiMocks.getPersonalMfaStatusApi,
    initForcedMfaSetupApi: apiMocks.initForcedMfaSetupApi,
    initPersonalMfaBindApi: apiMocks.initPersonalMfaBindApi,
    regeneratePersonalRecoveryCodesApi:
      apiMocks.regeneratePersonalRecoveryCodesApi,
    resetUserMfaApi: apiMocks.resetUserMfaApi,
    unbindPersonalMfaApi: apiMocks.unbindPersonalMfaApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['auth-mfa'],
    nickname: 'MFA 测试管理员',
    passwordNeedsChange: false,
    permissions: ['*:*:*', 'ext:auth-mfa:list', 'ext:auth-mfa:reset'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10099',
    username: 'mfa_vben_admin',
    ...overrides,
  };
}

function createSamplePersonalProfile(
  overrides: Partial<PersonalProfileVO> = {},
): PersonalProfileVO {
  return {
    avatar: '',
    createTime: '2026-12-01 09:00:00',
    deptName: '安全运维中心',
    email: 'mfa@example.com',
    gender: '0',
    nickname: 'MFA 测试管理员',
    passwordNeedsChange: false,
    phone: '13800138000',
    postNames: ['安全架构师'],
    roles: ['super_admin'],
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10099',
    username: 'mfa_vben_admin',
    ...overrides,
  };
}

const SAMPLE_RECOVERY_CODES = [
  'REC10-A0001',
  'REC10-B0002',
  'REC10-C0003',
  'REC10-D0004',
  'REC10-E0005',
  'REC10-F0006',
  'REC10-G0007',
  'REC10-H0008',
];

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

async function setOtpInputs(
  root: ParentNode,
  testId: string,
  code: string,
): Promise<void> {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`OTP host [data-testid="${testId}"] not found`);
  }
  const inputs = [...host.querySelectorAll('input')];
  if (inputs.length === 0) {
    throw new Error(`No <input> cells inside [data-testid="${testId}"]`);
  }
  for (const [index, cell] of inputs.entries()) {
    const ch = code.charAt(index);
    cell.value = ch;
    cell.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const lastCell = inputs[Math.min(code.length - 1, inputs.length - 1)];
  lastCell?.dispatchEvent(new Event('change', { bubbles: true }));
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

async function mountVbenLoginView() {
  const EmptyStub = defineComponent({ render: () => h('div') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: EmptyStub, name: 'Login', path: '/auth/login' },
      { component: EmptyStub, name: 'Dashboard', path: '/dashboard' },
    ],
  });
  await router.push('/auth/login');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(LoginView);
  await initStores(app, { namespace: `vben-mfa-login-${Date.now()}` });
  app.use(router);
  await setupI18n(app);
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

describe('vben login-challenge slot & ext-auth-mfa module (#203)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
  });

  it('calls anonymous /setup/init with skipAuthHeader and handles metadata/backup helpers cleanly', async () => {
    const actualMfaApi =
      await vi.importActual<typeof import('../api')>('../api');
    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValueOnce({
      account: 'mfa_vben_admin@000000',
      digits: 6,
      expireSeconds: 600,
      issuer: 'ateng-solid',
      otpauthUri:
        'otpauth://totp/ateng-solid:mfa_vben_admin?secret=JBSWY3DPEHPK3PXP&issuer=ateng-solid',
      period: 30,
      secret: 'JBSWY3DPEHPK3PXP',
    });

    try {
      const setup = await actualMfaApi.initForcedMfaSetupApi({
        challengeToken: 'mfa-setup-tkt-1',
      });
      expect(setup.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(postSpy).toHaveBeenCalledWith(
        '/admin/ext/auth-mfa/setup/init',
        { challengeToken: 'mfa-setup-tkt-1' },
        expect.objectContaining({ silentError: true, skipAuthHeader: true }),
      );

      expect(actualMfaApi.normalizeEnforcePolicy('all_users')).toBe(
        'ALL_USERS',
      );
      expect(actualMfaApi.normalizeEnforcePolicy('unknown')).toBe('OPTIONAL');
      expect(
        actualMfaApi.formatEnforcePolicyMeta('SUPER_ADMIN_ONLY').tagColor,
      ).toBe('orange');

      const parsedMeta = actualMfaApi.parseMfaLoginMetadata({
        enforcePolicy: 'SUPER_ADMIN_ONLY',
        totpDigits: 8,
        totpPeriodSeconds: 45,
      });
      expect(parsedMeta).toEqual({
        enforcePolicy: 'SUPER_ADMIN_ONLY',
        totpDigits: 8,
        totpPeriodSeconds: 45,
      });

      const backupText = actualMfaApi.buildRecoveryCodesBackupText(
        ['AAA-111', 'BBB-222'],
        'admin@000000',
      );
      expect(backupText).toContain('绑定账号：admin@000000');
      expect(backupText).toContain('01. AAA-111');
      expect(backupText).toContain('02. BBB-222');
    } finally {
      postSpy.mockRestore();
    }
  });

  it('respects ext=off zero residual and passes reportNotice / clearNotice symmetrically to login slots', async () => {
    const mfaLoaderSpy = vi.fn().mockResolvedValue({
      default: MfaLoginChallenge,
    });
    const extraNoticeStub = defineComponent({
      props: {
        clearNotice: { default: undefined, type: Function },
        reportNotice: { default: undefined, type: Function },
      },
      setup(props) {
        return () =>
          h('div', [
            h(
              'button',
              {
                'data-testid': 'test-trigger-notice-btn',
                type: 'button',
                onClick: () =>
                  props.reportNotice?.({
                    message: '扩展通道通知已触发',
                    testId: 'custom-login-notice',
                  }),
              },
              '发送提示',
            ),
            h(
              'button',
              {
                'data-testid': 'test-clear-notice-btn',
                type: 'button',
                onClick: () => props.clearNotice?.(),
              },
              '清理提示',
            ),
          ]);
      },
    });

    solidSlotRegistry.registerModule({
      id: 'auth-mfa',
      slots: [
        {
          isAvailable: (ctx) => ctx.hasExtension('auth-mfa'),
          key: 'mfa',
          loader: mfaLoaderSpy,
          order: 10,
          target: 'login-challenge',
        },
      ],
    });
    solidSlotRegistry.registerModule({
      id: 'notice-demo',
      slots: [
        {
          key: 'notice-trigger',
          loader: async () => ({ default: extraNoticeStub }),
          order: 10,
          target: 'login-extra',
        },
      ],
    });

    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [{ id: 'notice-demo', metadata: {} }],
      tenantEnabled: false,
    });

    const ctx = await mountVbenLoginView();
    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector(
            '[data-testid="test-trigger-notice-btn"]',
          ),
        ).not.toBeNull();
      });

      // ext=off：未启用 auth-mfa 时绝不触发 login-challenge loader
      expect(mfaLoaderSpy).not.toHaveBeenCalled();
      expect(
        ctx.container.querySelector('[data-testid="login-challenge-panel"]'),
      ).toBeNull();

      // reportNotice 透传至宿主顶部通知横幅，clearNotice 准确清理
      await clickTestId(ctx.container, 'test-trigger-notice-btn');
      expect(
        ctx.container.querySelector('[data-testid="custom-login-notice"]')
          ?.textContent,
      ).toContain('扩展通道通知已触发');

      await clickTestId(ctx.container, 'test-clear-notice-btn');
      expect(
        ctx.container.querySelector('[data-testid="custom-login-notice"]'),
      ).toBeNull();
    } finally {
      ctx.cleanup();
    }
  });

  it('intercepts mfaRequired VERIFY flow without storing token, switches totp/recovery_code, handles 101004 lock, and supports cancelChallenge', async () => {
    solidSlotRegistry.registerModule(extAuthMfaDescriptor);
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [
        {
          id: 'auth-mfa',
          metadata: {
            enforcePolicy: 'OPTIONAL',
            totpDigits: 6,
            totpPeriodSeconds: 30,
          },
        },
      ],
      tenantEnabled: true,
    });

    const ctx = await mountVbenLoginView();
    const accessStore = useAccessStore();

    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-submit-btn"]'),
        ).not.toBeNull();
      });

      await setInputValue(ctx.container, 'login-tenant-input', '000000');
      await setInputValue(ctx.container, 'login-username-input', 'mfauser');
      await setInputValue(
        ctx.container,
        'login-password-input',
        'PassWord#1234',
      );

      // 一阶段返回 mfaRequired=true（无 tokenValue）：严禁写入 accessToken 且严禁调用 getAuthInfoApi
      apiMocks.loginApi.mockResolvedValueOnce({
        expireIn: 0,
        mfaChallengeExpireSeconds: 300,
        mfaChallengeToken: 'mfa-verify-tkt-1',
        mfaMethods: ['totp', 'recovery_code'],
        mfaRequired: true,
        mfaSetupRequired: false,
        tenantId: '0',
        tenantName: '平台默认租户',
        tokenName: null,
        tokenValue: null,
      });

      await clickTestId(ctx.container, 'login-submit-btn');

      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector(
            '[data-testid="mfa-challenge-otp-input"]',
          ),
        ).not.toBeNull();
      });
      expect(accessStore.accessToken).toBeNull();
      expect(apiMocks.getAuthInfoApi).not.toHaveBeenCalled();

      // 切换至一次性恢复码并模拟 101004 锁定提示
      await clickTestId(ctx.container, 'mfa-challenge-method-switch');
      expect(
        ctx.container.querySelector(
          '[data-testid="mfa-challenge-recovery-input"]',
        ),
      ).not.toBeNull();

      apiMocks.loginApi.mockRejectedValueOnce(
        new AdminApiError({
          code: 101_004,
          data: { lockType: 'ACCOUNT', remainSeconds: 30 },
          msg: '连续验证失败已锁定',
        }),
      );
      await setInputValue(
        ctx.container,
        'mfa-challenge-recovery-input',
        'REC10-A0001',
      );
      await clickTestId(ctx.container, 'mfa-challenge-submit-btn');

      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-error-alert"]')
            ?.textContent,
        ).toContain('当前账号已锁定');
      });

      // 点击返回重新登录：退出二阶段挑战并解除账号维度倒计时
      await clickTestId(ctx.container, 'mfa-challenge-cancel-btn');
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-challenge-panel"]'),
        ).toBeNull();
        expect(
          ctx.container.querySelector('[data-testid="login-username-input"]'),
        ).not.toBeNull();
      });

      // 重新登录进入 VERIFY 并以恢复码成功完成二阶段登录后跳转
      apiMocks.loginApi
        .mockResolvedValueOnce({
          expireIn: 0,
          mfaChallengeExpireSeconds: 300,
          mfaChallengeToken: 'mfa-verify-tkt-2',
          mfaMethods: ['totp', 'recovery_code'],
          mfaRequired: true,
          mfaSetupRequired: false,
          tenantId: '0',
          tenantName: '平台默认租户',
        })
        .mockResolvedValueOnce({
          expireIn: 7200,
          tenantId: '0',
          tenantName: '平台默认租户',
          tokenName: 'satoken-admin',
          tokenValue: 'tok-vben-mfa-verified',
        });
      apiMocks.getAuthInfoApi.mockResolvedValueOnce(createSampleProfile());

      await clickTestId(ctx.container, 'login-submit-btn');
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector(
            '[data-testid="mfa-challenge-otp-input"]',
          ),
        ).not.toBeNull();
      });
      await clickTestId(ctx.container, 'mfa-challenge-method-switch');
      await setInputValue(
        ctx.container,
        'mfa-challenge-recovery-input',
        'REC10-B0002',
      );
      await clickTestId(ctx.container, 'mfa-challenge-submit-btn');

      await vi.waitFor(() => {
        expect(ctx.router.currentRoute.value.path).toBe('/dashboard');
      });
      expect(apiMocks.loginApi).toHaveBeenLastCalledWith({
        extras: {
          challengeToken: 'mfa-verify-tkt-2',
          code: 'REC10-B0002',
          method: 'recovery_code',
        },
        grantType: 'mfa',
        tenantCode: '000000',
      });
      expect(accessStore.accessToken).toBe('tok-vben-mfa-verified');
    } finally {
      ctx.cleanup();
    }
  });

  it('holds navigation on forced SETUP MfaRecoveryCodesPanel until user clicks confirm', async () => {
    solidSlotRegistry.registerModule(extAuthMfaDescriptor);
    apiMocks.getLoginConfigApi.mockResolvedValue({
      captchaEnabled: false,
      enabledGrantTypes: ['password'],
      loginExtensions: [
        {
          id: 'auth-mfa',
          metadata: {
            enforcePolicy: 'ALL_USERS',
            totpDigits: 6,
            totpPeriodSeconds: 30,
          },
        },
      ],
      tenantEnabled: false,
    });
    apiMocks.initForcedMfaSetupApi.mockResolvedValueOnce({
      account: 'forced_admin@000000',
      digits: 6,
      expireSeconds: 600,
      issuer: 'ateng-solid',
      otpauthUri:
        'otpauth://totp/ateng-solid:forced_admin?secret=MFRGGZDFMZTWQ2LK&issuer=ateng-solid',
      period: 30,
      secret: 'MFRGGZDFMZTWQ2LK',
    });

    const ctx = await mountVbenLoginView();
    const accessStore = useAccessStore();

    try {
      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="login-submit-btn"]'),
        ).not.toBeNull();
      });

      await setInputValue(
        ctx.container,
        'login-username-input',
        'forced_admin',
      );
      await setInputValue(
        ctx.container,
        'login-password-input',
        'PassWord#1234',
      );

      apiMocks.loginApi.mockResolvedValueOnce({
        expireIn: 0,
        mfaChallengeExpireSeconds: 600,
        mfaChallengeToken: 'mfa-setup-tkt-1',
        mfaMethods: ['totp'],
        mfaRequired: true,
        mfaSetupRequired: true,
        tenantId: '0',
        tenantName: '平台默认租户',
      });

      await clickTestId(ctx.container, 'login-submit-btn');

      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector('[data-testid="mfa-setup-qrcode"]'),
        ).not.toBeNull();
        expect(
          ctx.container.querySelector('[data-testid="mfa-setup-secret-text"]')
            ?.textContent,
        ).toContain('MFRGGZDFMZTWQ2LK');
      });
      expect(accessStore.accessToken).toBeNull();
      expect(apiMocks.getAuthInfoApi).not.toHaveBeenCalled();

      // 输入 6 位动态码激活后返回 token + mfaRecoveryCodes：写 token 但停留在恢复码确认面板不跳转亦不提前拉 /info
      apiMocks.loginApi.mockResolvedValueOnce({
        expireIn: 7200,
        mfaRecoveryCodes: SAMPLE_RECOVERY_CODES,
        tenantId: '0',
        tenantName: '平台默认租户',
        tokenName: 'satoken-admin',
        tokenValue: 'tok-vben-setup-done',
      });
      await setOtpInputs(ctx.container, 'mfa-challenge-otp-input', '654321');

      await vi.waitFor(() => {
        expect(
          ctx.container.querySelector(
            '[data-testid="mfa-recovery-codes-panel"]',
          ),
        ).not.toBeNull();
      });
      expect(accessStore.accessToken).toBe('tok-vben-setup-done');
      expect(apiMocks.getAuthInfoApi).not.toHaveBeenCalled();
      expect(ctx.router.currentRoute.value.path).toBe('/auth/login');

      // 用户确认已保存后：拉取 /admin/auth/info 并跳转进入工作台
      apiMocks.getAuthInfoApi.mockResolvedValueOnce(createSampleProfile());
      await clickTestId(ctx.container, 'mfa-recovery-confirm-enter-btn');

      await vi.waitFor(() => {
        expect(apiMocks.getAuthInfoApi).toHaveBeenCalledTimes(1);
        expect(ctx.router.currentRoute.value.path).toBe('/dashboard');
      });
    } finally {
      ctx.cleanup();
    }
  });

  it('supports MfaProfileTab cross-tenant observation hint, two-step bind, low-recovery alert, forced unbind guard, and secondary verification', async () => {
    solidSlotRegistry.registerModule(extAuthMfaDescriptor);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ProfileView, name: 'Profile', path: '/profile' },
        {
          component: { render: () => h('div') },
          name: 'Login',
          path: '/login',
        },
      ],
    });
    await router.push('/profile?tab=mfa');
    await router.isReady();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ProfileView);
    await initStores(app, { namespace: `vben-mfa-profile-${Date.now()}` });
    app.use(router);
    await setupI18n(app);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();

    apiMocks.getAuthInfoApi.mockResolvedValue(
      createSampleProfile({
        enabledExtensions: ['auth-mfa'],
        roles: ['super_admin'],
        tenantEnabled: true,
        tenantId: '0',
      }),
    );
    apiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile({ tenantId: '0' }),
    );
    apiMocks.getPersonalMfaStatusApi
      .mockResolvedValueOnce({
        canSelfUnbind: true,
        enabled: false,
        enforceRequired: false,
        remainingRecoveryCodes: 0,
      })
      .mockResolvedValueOnce({
        boundTime: '2026-12-11 10:00:00',
        canSelfUnbind: false,
        enabled: true,
        enforceRequired: true,
        remainingRecoveryCodes: 2,
      })
      .mockResolvedValueOnce({
        boundTime: '2026-12-11 10:00:00',
        canSelfUnbind: true,
        enabled: true,
        enforceRequired: false,
        remainingRecoveryCodes: 8,
      })
      .mockResolvedValueOnce({
        canSelfUnbind: true,
        enabled: false,
        enforceRequired: false,
        remainingRecoveryCodes: 0,
      });
    apiMocks.initPersonalMfaBindApi.mockResolvedValueOnce({
      account: 'mfa_vben_admin@000000',
      bindToken: 'bind-tkt-1',
      digits: 6,
      expireSeconds: 300,
      issuer: 'ateng-solid',
      otpauthUri:
        'otpauth://totp/ateng-solid:mfa_vben_admin?secret=KRSXG5CTMVRXEZLU&issuer=ateng-solid',
      period: 30,
      secret: 'KRSXG5CTMVRXEZLU',
    });
    apiMocks.confirmPersonalMfaBindApi.mockResolvedValueOnce({
      recoveryCodes: SAMPLE_RECOVERY_CODES,
    });
    apiMocks.regeneratePersonalRecoveryCodesApi.mockResolvedValueOnce({
      recoveryCodes: SAMPLE_RECOVERY_CODES,
    });
    apiMocks.unbindPersonalMfaApi.mockResolvedValueOnce();

    accessStore.setAccessToken('tok-vben-profile');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    await authStore.fetchUserInfo();
    apiMocks.getAuthRoutesApi.mockResolvedValueOnce([]);
    await tenantStore.switchTenant('2001', router);
    accessStore.setIsAccessChecked(true);

    app.mount(container);
    try {
      // 1. 跨租户观察态提示 + 未启用态立即启用按钮
      await vi.waitFor(() => {
        expect(
          container.querySelector(
            '[data-testid="profile-mfa-observation-hint"]',
          ),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="profile-mfa-bind-btn"]'),
        ).not.toBeNull();
      });

      // 2. 两步绑定弹窗（QR + 密钥 -> 6 位码激活 -> 8 组恢复码面板）
      await clickTestId(container, 'profile-mfa-bind-btn');
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="profile-mfa-bind-secret-text"]',
          )?.textContent,
        ).toContain('KRSXG5CTMVRXEZLU');
      });
      await setOtpInputs(document.body, 'profile-mfa-bind-otp-input', '123456');
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mfa-recovery-codes-panel"]',
          ),
        ).not.toBeNull();
      });
      await clickTestId(document.body, 'mfa-recovery-confirm-enter-btn');

      // 3. 已启用且剩余 <= 2 告警 + 策略强制禁解绑按钮
      await vi.waitFor(() => {
        expect(
          container.querySelector(
            '[data-testid="profile-mfa-remaining-warning"]',
          ),
        ).not.toBeNull();
      });
      const disabledUnbindBtn = container.querySelector(
        '[data-testid="profile-mfa-unbind-btn"]',
      ) as HTMLButtonElement;
      expect(disabledUnbindBtn.disabled).toBe(true);

      // 4. 二选一高敏验证（密码重生成恢复码 -> 恢复 8 组恢复后可解绑）
      await clickTestId(container, 'profile-mfa-regenerate-btn');
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="profile-mfa-verify-dialog"]',
          ),
        ).not.toBeNull();
      });
      const modeSelect = document.body.querySelector(
        '[data-testid="profile-mfa-verify-mode-select"]',
      );
      const passwordLabel = [
        ...(modeSelect?.querySelectorAll('label') ?? []),
      ].find((el) => el.textContent?.includes('当前登录密码'));
      const passwordRadio = passwordLabel?.querySelector(
        'input[type="radio"]',
      ) as HTMLInputElement | null;
      if (!passwordRadio) {
        throw new Error('Password radio input not found');
      }
      passwordRadio.checked = true;
      passwordRadio.dispatchEvent(new Event('change', { bubbles: true }));
      passwordRadio.click();
      await flushUi();
      await setInputValue(
        document.body,
        'profile-mfa-verify-password-input',
        'CurrentPwd#1234',
      );
      await clickTestId(document.body, 'profile-mfa-verify-submit-btn');

      await vi.waitFor(() => {
        expect(
          apiMocks.regeneratePersonalRecoveryCodesApi,
        ).toHaveBeenCalledWith({
          verifyCode: 'CurrentPwd#1234',
          verifyMode: 'password',
        });
        expect(
          document.body.querySelector(
            '[data-testid="mfa-recovery-codes-panel"]',
          ),
        ).not.toBeNull();
      });
      await clickTestId(document.body, 'mfa-recovery-confirm-enter-btn');

      // 5. 允许自助解绑时使用动态口令完成解绑
      await vi.waitFor(() => {
        const unbindBtn = container.querySelector(
          '[data-testid="profile-mfa-unbind-btn"]',
        ) as HTMLButtonElement;
        expect(unbindBtn.disabled).toBe(false);
      });
      await clickTestId(container, 'profile-mfa-unbind-btn');
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="profile-mfa-verify-otp-input"]',
          ),
        ).not.toBeNull();
      });
      await setOtpInputs(
        document.body,
        'profile-mfa-verify-otp-input',
        '778899',
      );
      await vi.waitFor(() => {
        expect(apiMocks.unbindPersonalMfaApi).toHaveBeenCalledWith({
          verifyCode: '778899',
          verifyMode: 'totp',
        });
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('renders ExtAuthMfa 54000 admin view, guards self reset, and confirms resetting another user', async () => {
    registerSolidIcons();
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ExtAuthMfaView, path: '/ext/auth-mfa' },
        { component: { render: () => h('div') }, path: '/' },
      ],
    });
    await router.push('/ext/auth-mfa');
    await router.isReady();

    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({ userId: '10099' }),
    );
    apiMocks.getMfaAdminPolicyApi.mockResolvedValue({
      enforcePolicy: 'SUPER_ADMIN_ONLY',
      exemptGrantTypes: ['social'],
    });
    apiMocks.getMfaAdminPageApi.mockResolvedValue(
      createPageResult(
        [
          {
            boundTime: '2026-12-10 08:00:00',
            deptName: '安全运维中心',
            lastVerifiedTime: '2026-12-11 09:00:00',
            nickname: '当前超管',
            remainingRecoveryCodes: 6,
            userId: '10099',
            username: 'mfa_vben_admin',
          },
          {
            boundTime: '2026-12-09 10:00:00',
            deptName: '财务部',
            lastVerifiedTime: '2026-12-10 14:00:00',
            nickname: '财务专员',
            remainingRecoveryCodes: 1,
            userId: '20088',
            username: 'finance_op',
          },
        ],
        2,
      ),
    );
    apiMocks.resetUserMfaApi.mockResolvedValueOnce();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ExtAuthMfaView);
    await initStores(app, { namespace: `vben-mfa-admin-${Date.now()}` });
    app.use(router);
    await setupI18n(app);
    registerAccessDirective(app);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    accessStore.setAccessToken('tok-vben-mfa-admin');
    accessStore.setAccessCodes(['ext:auth-mfa:list', 'ext:auth-mfa:reset']);
    await authStore.fetchUserInfo();

    const confirmSpy = vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg.onOk?.();
      return {
        destroy: vi.fn(),
        update: vi.fn(),
      };
    });

    app.mount(container);
    try {
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="mfa-admin-policy-tag"]')
            ?.textContent,
        ).toContain('仅超级管理员强制');
        expect(
          container.querySelector('[data-testid="mfa-admin-reset-btn-10099"]'),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="mfa-admin-reset-btn-20088"]'),
        ).not.toBeNull();
      });

      const selfResetBtn = container.querySelector(
        '[data-testid="mfa-admin-reset-btn-10099"]',
      ) as HTMLButtonElement;
      const otherResetBtn = container.querySelector(
        '[data-testid="mfa-admin-reset-btn-20088"]',
      ) as HTMLButtonElement;
      expect(selfResetBtn.disabled).toBe(true);
      expect(otherResetBtn.disabled).toBe(false);

      otherResetBtn.click();
      await vi.waitFor(() => {
        expect(confirmSpy).toHaveBeenCalledTimes(1);
        expect(apiMocks.resetUserMfaApi).toHaveBeenCalledWith('20088');
      });

      // 确保未引用缺失 i18n key
      expect($t('common.ok')).toBeDefined();
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('enforces pure VBen stack boundaries with zero disallowed scoped packages, ant-design-vue, or legacy ext tokens', () => {
    const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const files = collectModuleFiles(moduleRoot);
    expect(files.length).toBe(6);

    const forbiddenScopeToken = ['@', 'atengk/'].join('');
    const forbiddenPackagePattern = new RegExp(
      `(?:${forbiddenScopeToken}|['"]ant-design-vue['"])`,
    );
    const violations: string[] = [];
    for (const filePath of files) {
      const rel = relative(moduleRoot, filePath).replaceAll('\\', '/');
      const content = readFileSync(filePath, 'utf8');
      if (forbiddenPackagePattern.test(content)) {
        violations.push(`${rel}: imports forbidden UI stack`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${rel}: contains forbidden solid-ext-* token`);
      }
    }
    expect(violations).toEqual([]);
  });
});
