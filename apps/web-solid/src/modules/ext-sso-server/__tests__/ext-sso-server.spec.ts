/* eslint-disable vue/one-component-per-file */
import type {
  SsoAuthorizeConfirmRequest,
  SsoAuthorizeConfirmVO,
  SsoAuthorizeInspectRequest,
  SsoAuthorizeInspectVO,
  SsoClientCreateRequest,
  SsoClientPageQuery,
  SsoClientRotateSecretRequest,
  SsoClientSecretOnceVO,
  SsoClientStatus,
  SsoClientUpdateRequest,
  SsoClientVO,
  SsoGrantPageQuery,
  SsoGrantVO,
  SsoJwkKeyItemVO,
  SsoJwkOverviewVO,
  SsoPersonalGrantVO,
} from '../api/sso-server';

import type {
  AdminProfileVO,
  PageResult,
  PersonalProfileVO,
  RouteMenuVO,
} from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { initStores, useAccessStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { solidSlotRegistry, useResolvedExtensionSlots } from '#/extensions';
import { setupI18n } from '#/locales';
import { reloadAccessRoutes } from '#/router/access';
import { createRouterGuard } from '#/router/guard';
import { sanitizeRedirectTarget } from '#/router/redirect';
import { routes } from '#/router/routes';
import { registerAuthNavigation, useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';
import ProfileView from '#/views/_core/profile/index.vue';

import ProfileSsoGrantsTab from '../components/profile-sso-grants-tab.vue';
import SsoClientFormDrawer from '../components/sso-client-form-drawer.vue';
import SsoKeyTab from '../components/sso-key-tab.vue';
import SsoSecretOnceModal from '../components/sso-secret-once-modal.vue';
import extSsoServerDescriptor from '../index';
import { createSsoGrantColumns } from '../sso-server-config';
import {
  browserNavigation,
  buildClientIntegrationSnippet,
  buildJwksDocument,
  hasActiveSecondarySecret,
  mergeClientAllowedScopes,
  resolveSafeExternalRedirectUrl,
  SSO_SERVER_PERMS,
  validateExactUriList,
  validateLogoUrl,
  validateOriginList,
} from '../sso-server-helper';
import SsoConsentView from '../views/consent.vue';
import ExtSsoServerView from '../views/index.vue';

/**
 * VBen 端 `ext-sso-server` 零菜单认证豁免、Open Redirect 清洗、两阶段授权确认、
 * 3-Tab 管理台、61007 平台视角双门禁、一次性密钥清零、个人已授权应用与架构围栏离线单元测试（#259）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const ALL_SSO_PERMS = [
  SSO_SERVER_PERMS.LIST,
  SSO_SERVER_PERMS.CREATE,
  SSO_SERVER_PERMS.UPDATE,
  SSO_SERVER_PERMS.DELETE,
  SSO_SERVER_PERMS.ROTATE_SECRET,
  SSO_SERVER_PERMS.REVOKE_GRANT,
  SSO_SERVER_PERMS.ROTATE_KEY,
];

const TENANT_SSO_PERMS = [
  SSO_SERVER_PERMS.LIST,
  SSO_SERVER_PERMS.CREATE,
  SSO_SERVER_PERMS.UPDATE,
  SSO_SERVER_PERMS.DELETE,
  SSO_SERVER_PERMS.ROTATE_SECRET,
  SSO_SERVER_PERMS.REVOKE_GRANT,
];

const coreApiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getDictDataByTypeApi: vi.fn().mockResolvedValue([]),
  getPersonalProfileApi: vi.fn<() => Promise<PersonalProfileVO>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
  logoutApi: vi.fn<() => Promise<void>>(),
}));

const ssoApiMocks = vi.hoisted(() => ({
  confirmSsoAuthorizeApi:
    vi.fn<
      (data: SsoAuthorizeConfirmRequest) => Promise<SsoAuthorizeConfirmVO>
    >(),
  createSsoClientApi:
    vi.fn<(data: SsoClientCreateRequest) => Promise<SsoClientSecretOnceVO>>(),
  deleteSsoClientApi: vi.fn<(id: string) => Promise<void>>(),
  expireSsoJwkKeyApi: vi.fn<(id: string) => Promise<SsoJwkKeyItemVO>>(),
  getPersonalSsoGrantsApi: vi.fn<() => Promise<SsoPersonalGrantVO[]>>(),
  getSsoClientDetailApi: vi.fn<(id: string) => Promise<SsoClientVO>>(),
  getSsoClientPageApi:
    vi.fn<(params?: SsoClientPageQuery) => Promise<PageResult<SsoClientVO>>>(),
  getSsoGrantPageApi:
    vi.fn<(params?: SsoGrantPageQuery) => Promise<PageResult<SsoGrantVO>>>(),
  getSsoJwkOverviewApi: vi.fn<() => Promise<SsoJwkOverviewVO>>(),
  inspectSsoAuthorizeApi:
    vi.fn<
      (data: SsoAuthorizeInspectRequest) => Promise<SsoAuthorizeInspectVO>
    >(),
  revokePersonalSsoGrantApi: vi.fn<(id: string) => Promise<void>>(),
  revokeSsoClientSecondarySecretApi:
    vi.fn<(id: string) => Promise<SsoClientVO>>(),
  revokeSsoGrantApi: vi.fn<(id: string) => Promise<void>>(),
  rotateSsoClientSecretApi:
    vi.fn<
      (
        id: string,
        data?: SsoClientRotateSecretRequest,
      ) => Promise<SsoClientSecretOnceVO>
    >(),
  rotateSsoJwkKeyApi: vi.fn<() => Promise<SsoJwkKeyItemVO>>(),
  updateSsoClientApi:
    vi.fn<(id: string, data: SsoClientUpdateRequest) => Promise<SsoClientVO>>(),
  updateSsoClientStatusApi:
    vi.fn<(id: string, status: SsoClientStatus) => Promise<void>>(),
}));

vi.mock('#/layouts', () => ({
  BasicLayout: defineComponent({ render: () => h('div') }),
  IFrameView: defineComponent({ render: () => h('div') }),
}));

vi.mock('#/layouts/basic.vue', () => ({
  default: defineComponent({ render: () => h('div') }),
}));

vi.mock('#/layouts/auth.vue', () => ({
  default: defineComponent({ render: () => h('div') }),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: coreApiMocks.getAuthInfoApi,
    getAuthRoutesApi: coreApiMocks.getAuthRoutesApi,
    getDictDataByTypeApi: coreApiMocks.getDictDataByTypeApi,
    getPersonalProfileApi: coreApiMocks.getPersonalProfileApi,
    getTenantOptionsApi: coreApiMocks.getTenantOptionsApi,
    logoutApi: coreApiMocks.logoutApi,
  };
});

vi.mock('../api/sso-server', async () => {
  const actual =
    await vi.importActual<typeof import('../api/sso-server')>(
      '../api/sso-server',
    );
  return {
    ...actual,
    confirmSsoAuthorizeApi: ssoApiMocks.confirmSsoAuthorizeApi,
    createSsoClientApi: ssoApiMocks.createSsoClientApi,
    deleteSsoClientApi: ssoApiMocks.deleteSsoClientApi,
    expireSsoJwkKeyApi: ssoApiMocks.expireSsoJwkKeyApi,
    getPersonalSsoGrantsApi: ssoApiMocks.getPersonalSsoGrantsApi,
    getSsoClientDetailApi: ssoApiMocks.getSsoClientDetailApi,
    getSsoClientPageApi: ssoApiMocks.getSsoClientPageApi,
    getSsoGrantPageApi: ssoApiMocks.getSsoGrantPageApi,
    getSsoJwkOverviewApi: ssoApiMocks.getSsoJwkOverviewApi,
    inspectSsoAuthorizeApi: ssoApiMocks.inspectSsoAuthorizeApi,
    revokePersonalSsoGrantApi: ssoApiMocks.revokePersonalSsoGrantApi,
    revokeSsoClientSecondarySecretApi:
      ssoApiMocks.revokeSsoClientSecondarySecretApi,
    revokeSsoGrantApi: ssoApiMocks.revokeSsoGrantApi,
    rotateSsoClientSecretApi: ssoApiMocks.rotateSsoClientSecretApi,
    rotateSsoJwkKeyApi: ssoApiMocks.rotateSsoJwkKeyApi,
    updateSsoClientApi: ssoApiMocks.updateSsoClientApi,
    updateSsoClientStatusApi: ssoApiMocks.updateSsoClientStatusApi,
  };
});

function buildSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['sso-server'],
    nickname: '零菜单员工',
    passwordNeedsChange: false,
    permissions: [],
    roles: [],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '20001',
    username: 'sso_employee',
    ...overrides,
  };
}

function buildSamplePersonalProfile(
  overrides: Partial<PersonalProfileVO> = {},
): PersonalProfileVO {
  return {
    avatar: '',
    createTime: '2026-12-15 09:00:00',
    deptName: '研发中心',
    email: 'employee@example.com',
    gender: '0',
    loginDate: '2026-12-15 10:00:00',
    loginIp: '127.0.0.1',
    nickname: '零菜单员工',
    passwordNeedsChange: false,
    phone: '13800138000',
    postNames: ['工程师'],
    roles: [],
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '20001',
    username: 'sso_employee',
    ...overrides,
  };
}

function buildSampleClient(overrides: Partial<SsoClientVO> = {}): SsoClientVO {
  return {
    accessTokenTtlSeconds: 3600,
    allowCrossTenant: false,
    allowedOrigins: ['https://portal.example.com'],
    allowedScopes: ['openid', 'profile', 'email'],
    authorizedGrantTypes: ['authorization_code', 'refresh_token'],
    autoApprove: false,
    clientId: 'ssocli_portal_demo',
    clientName: '研发协作门户',
    clientType: 'CONFIDENTIAL',
    createTime: '2026-12-15 09:00:00',
    description: '研发协作单点登录接入应用',
    id: '1001',
    idTokenTtlSeconds: 3600,
    logoUrl: null,
    postLogoutRedirectUris: ['https://portal.example.com/logout-cb'],
    redirectUris: ['https://portal.example.com/oidc/callback'],
    refreshTokenTtlSeconds: 604_800,
    requirePkce: true,
    secondarySecretExpireTime: '2099-01-01 00:00:00',
    secondarySecretMask: 'ssosec_****old9',
    secretMask: 'ssosec_****new1',
    status: 0,
    tenantId: '0',
    tokenEndpointAuthMethods: ['client_secret_basic', 'client_secret_post'],
    updateTime: '2026-12-15 09:30:00',
    version: 3,
    ...overrides,
  };
}

function buildSampleGrant(overrides: Partial<SsoGrantVO> = {}): SsoGrantVO {
  return {
    clientId: 'ssocli_portal_demo',
    clientName: '研发协作门户',
    grantedScopes: ['openid', 'profile'],
    grantedTime: '2026-12-15 09:40:00',
    id: '3001',
    logoUrl: null,
    tenantId: '0',
    userId: '20001',
    ...overrides,
  };
}

function buildSampleJwkOverview(): SsoJwkOverviewVO {
  return {
    endpoints: {
      authorize: 'https://sso.example.com/oauth2/authorize',
      discovery: 'https://sso.example.com/.well-known/openid-configuration',
      jwks: 'https://sso.example.com/.well-known/jwks.json',
      logout: 'https://sso.example.com/oauth2/logout',
      revoke: 'https://sso.example.com/oauth2/revoke',
      token: 'https://sso.example.com/oauth2/token',
      userinfo: 'https://sso.example.com/oauth2/userinfo',
    },
    issuer: 'https://sso.example.com',
    keys: [
      {
        activatedTime: '2026-12-15 08:00:00',
        alg: 'RS256',
        expireTime: null,
        id: '4001',
        keySize: 2048,
        kid: 'solid-kid-active-1',
        retiredTime: null,
        status: 'ACTIVE',
      },
      {
        activatedTime: '2026-12-01 08:00:00',
        alg: 'RS256',
        expireTime: '2026-12-22 08:00:00',
        id: '4002',
        keySize: 2048,
        kid: 'solid-kid-retired-2',
        retiredTime: '2026-12-15 08:00:00',
        status: 'RETIRED_VERIFY_ONLY',
      },
    ],
    publicJwks: [
      {
        alg: 'RS256',
        kid: 'solid-kid-active-1',
        kty: 'RSA',
        use: 'sig',
      },
    ],
  };
}

function collectSourceFiles(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      result.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(fullPath);
    }
  }
  return result;
}

async function flushUi(waitMs = 30): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, waitMs));
  await nextTick();
}

async function mountTestComponent(
  component: Parameters<typeof createApp>[0],
  options: {
    accessCodes?: string[];
    accessToken?: string;
    hasAccessibleMenus?: boolean;
    initialPath?: string;
    isAccessChecked?: boolean;
    isInitialized?: boolean;
    profile?: AdminProfileVO;
    props?: Record<string, unknown>;
    roles?: string[];
    withGuard?: boolean;
  } = {},
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        component: { render: () => h('div') },
        meta: { ignoreAccess: true, title: '登录' },
        name: 'Login',
        path: '/auth/login',
      },
      {
        component: { render: () => h('div') },
        meta: { allowZeroMenuAuth: true, title: '个人中心' },
        name: 'Profile',
        path: '/profile',
      },
      {
        component: { render: () => h('div') },
        meta: {
          allowZeroMenuAuth: true,
          noBasicLayout: true,
          title: '授权确认',
        },
        name: 'ExtSsoServerConsent',
        path: '/sso/consent',
      },
      {
        component: { render: () => h('div') },
        name: 'Dashboard',
        path: '/dashboard',
      },
      {
        component: { render: () => h('div') },
        name: 'Forbidden',
        path: '/403',
      },
    ],
  });
  if (options.withGuard) {
    createRouterGuard(router);
  }
  await router.push(options.initialPath ?? '/');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp(component, options.props ?? {});
  await initStores(app, {
    namespace: `vben-sso-server-${Date.now()}-${Math.random()}`,
  });
  const accessStore = useAccessStore();
  accessStore.setAccessCodes(options.accessCodes ?? ALL_SSO_PERMS);
  if (options.accessToken !== undefined) {
    accessStore.setAccessToken(options.accessToken);
  }
  if (options.isAccessChecked !== undefined) {
    accessStore.setIsAccessChecked(options.isAccessChecked);
  }
  const authStore = useAuthStore();
  if (options.profile) {
    authStore.profile = options.profile;
  }
  if (options.isInitialized !== undefined) {
    authStore.isInitialized = options.isInitialized;
  }
  if (options.hasAccessibleMenus !== undefined) {
    authStore.setHasAccessibleMenus(options.hasAccessibleMenus);
  }
  app.use(router);
  registerAuthNavigation(router);
  await setupI18n(app);
  registerAccessDirective(app);
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();
  registerSolidIcons();
  app.mount(container);
  await flushUi(50);

  return {
    container,
    router,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('vben ext-sso-server zero-menu exemption, consent flow, 3-tab console & architecture guard', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const repoRoot = resolve(currentDir, '../../../../../..');
  const webSolidRoot = resolve(currentDir, '../../../..');

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    solidSlotRegistry.reset();
    registerSolidIcons();
  });

  afterEach(() => {
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('allows zero-menu users onto /sso/consent and /profile while preserving query redirects & blocking unexempt slots and routes', async () => {
    const regularSlotLoader = vi.fn().mockResolvedValue({
      default: defineComponent({
        render: () => h('div', 'regular-profile-tab'),
      }),
    });
    const headerLoader = vi.fn().mockResolvedValue({
      default: defineComponent({ render: () => h('span', 'header-badge') }),
    });

    solidSlotRegistry.registerModule({
      id: 'demo-regular',
      protectedRoutes: [
        {
          component: defineComponent({ render: () => h('div') }),
          meta: { title: '普通受保护路由' },
          name: 'DemoRegularProtected',
          path: '/ext/demo-regular/page',
        },
      ],
      slots: [
        {
          key: 'regular-tab',
          label: '常规页签',
          loader: regularSlotLoader,
          target: 'profile-tab',
        },
        {
          key: 'badge',
          loader: headerLoader,
          target: 'header-right',
        },
      ],
    });

    const router = createRouter({
      history: createMemoryHistory(),
      routes: cloneDeep(routes),
    });
    createRouterGuard(router);

    const app = createApp({ render: () => h('div') });
    const pinia = await initStores(app, {
      namespace: `sso-zero-menu-${Date.now()}`,
    });
    app.use(router);
    registerAuthNavigation(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    accessStore.setAccessToken('tok-zero-employee');
    coreApiMocks.getAuthInfoApi.mockResolvedValue(buildSampleProfile());
    coreApiMocks.getAuthRoutesApi.mockResolvedValue([]);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      // 1. 零菜单账号访问启用中的 /sso/consent?auth_req_id=req1 -> 自动挂载并保留 query 放行
      await router.push('/sso/consent?auth_req_id=req1');
      await router.isReady();
      expect(authStore.hasAccessibleMenus).toBe(false);
      expect(router.currentRoute.value.fullPath).toBe(
        '/sso/consent?auth_req_id=req1',
      );
      expect(router.hasRoute('ExtSsoServerConsent')).toBe(true);
      expect(router.hasRoute('DemoRegularProtected')).toBe(false);

      // 2. 零菜单账号访问 /profile?tab=sso-grants -> 放行，仅渲染 allowZeroMenuAuth: true 的插槽，其余插槽保持 Fail-Closed
      await router.push('/profile?tab=sso-grants');
      expect(router.currentRoute.value.path).toBe('/profile');
      expect(router.currentRoute.value.query.tab).toBe('sso-grants');

      let profileSlotKeys: string[] = [];
      let headerSlotKeys: string[] = [];
      const slotProbe = defineComponent({
        setup() {
          const { resolvedSlots: profileSlots } =
            useResolvedExtensionSlots('profile-tab');
          const { resolvedSlots: headerSlots } =
            useResolvedExtensionSlots('header-right');
          return () => {
            profileSlotKeys = profileSlots.value.map(
              (slot) => `${slot.moduleId}:${slot.key}`,
            );
            headerSlotKeys = headerSlots.value.map(
              (slot) => `${slot.moduleId}:${slot.key}`,
            );
            return h('div');
          };
        },
      });
      const probeContainer = document.createElement('div');
      document.body.append(probeContainer);
      const probeApp = createApp(slotProbe);
      probeApp.use(pinia);
      probeApp.mount(probeContainer);
      await nextTick();
      expect(profileSlotKeys).toEqual(['sso-server:sso-grants']);
      expect(headerSlotKeys).toEqual([]);
      expect(regularSlotLoader).not.toHaveBeenCalled();
      expect(headerLoader).not.toHaveBeenCalled();
      probeApp.unmount();
      probeContainer.remove();

      // 3. 已登录零菜单账号经由 /login?redirect=/sso/consent?auth_req_id=req_login -> LoginAlias 保留 query 并放行至目标页
      await router.push(
        '/login?redirect=%2Fsso%2Fconsent%3Fauth_req_id%3Dreq_login',
      );
      expect(router.currentRoute.value.path).toBe('/sso/consent');
      expect(router.currentRoute.value.query.auth_req_id).toBe('req_login');

      // 4. Open Redirect 攻击载荷一律被拦截并回落至 /403
      expect(sanitizeRedirectTarget('//evil.com')).toBeUndefined();
      expect(sanitizeRedirectTarget('https://evil.com/steal')).toBeUndefined();
      expect(sanitizeRedirectTarget('javascript:alert(1)')).toBeUndefined();
      expect(sanitizeRedirectTarget('/%2f%2fevil.com')).toBeUndefined();
      expect(sanitizeRedirectTarget(String.raw`/\evil.com`)).toBeUndefined();

      await router.push('/login?redirect=%2F%2Fevil.com');
      expect(router.currentRoute.value.path).toBe('/403');

      // 5. 零菜单账号访问 /dashboard 或未授权管理台路由仍严格锁死至 /403
      await router.push('/dashboard');
      expect(router.currentRoute.value.path).toBe('/403');
      await router.push('/system/user');
      expect(router.currentRoute.value.path).toBe('/403');

      // 6. 停用 sso-server 扩展后：/sso/consent 路由卸载并拦截至 /403
      authStore.profile = buildSampleProfile({ enabledExtensions: [] });
      coreApiMocks.getAuthRoutesApi.mockResolvedValueOnce([]);
      await reloadAccessRoutes(router);
      expect(router.hasRoute('ExtSsoServerConsent')).toBe(false);
      await router.push('/sso/consent?auth_req_id=req_disabled');
      expect(router.currentRoute.value.path).toBe('/403');
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('validates URI/Origin/Logo/Redirect/Scope rules and integration/JWKS builders', () => {
    expect(
      validateExactUriList(
        ['https://app.example.com/cb', 'http://127.0.0.1:3000/cb'],
        {
          label: '回调地址',
          required: true,
        },
      ),
    ).toBeUndefined();
    expect(
      validateExactUriList(['https://app.example.com/*'], {
        label: '回调地址',
        required: true,
      }),
    ).toContain('通配符');
    expect(
      validateExactUriList(['http://partner.example.com/cb'], {
        label: '回调地址',
        required: true,
      }),
    ).toContain('https://');

    expect(
      validateOriginList(['https://app.example.com', 'http://localhost:5173']),
    ).toBeUndefined();
    expect(validateOriginList(['https://app.example.com/path'])).toContain(
      '业务路径',
    );
    expect(validateOriginList(['https://user:pass@app.example.com'])).toContain(
      '认证用户信息',
    );

    expect(validateLogoUrl('/assets/logo.png')).toBeUndefined();
    expect(validateLogoUrl('https://cdn.example.com/logo.png')).toBeUndefined();
    expect(validateLogoUrl('javascript:alert(1)')).toContain('仅允许');

    expect(
      resolveSafeExternalRedirectUrl('https://app.example.com/cb?code=1'),
    ).toBe('https://app.example.com/cb?code=1');
    expect(resolveSafeExternalRedirectUrl('javascript:alert(1)')).toBeNull();
    expect(
      resolveSafeExternalRedirectUrl('data:text/html,<script>1</script>'),
    ).toBeNull();

    expect(
      mergeClientAllowedScopes(
        ['openid', 'profile'],
        'dept:read openid, api:sync',
      ),
    ).toEqual(['openid', 'profile', 'dept:read', 'api:sync']);

    expect(hasActiveSecondarySecret(buildSampleClient())).toBe(true);
    expect(
      hasActiveSecondarySecret(
        buildSampleClient({ secondarySecretExpireTime: '2020-01-01 00:00:00' }),
      ),
    ).toBe(false);

    const snippet = buildClientIntegrationSnippet(
      buildSampleClient(),
      buildSampleJwkOverview(),
    );
    expect(snippet.discoveryUrl).toBe(
      'https://sso.example.com/.well-known/openid-configuration',
    );
    expect(snippet.jwksUri).toBe(
      'https://sso.example.com/.well-known/jwks.json',
    );
    expect(buildJwksDocument([{ kid: 'k1' }])).toEqual({
      keys: [{ kid: 'k1' }],
    });
  });

  it('handles consent inspect (req1->req2 idempotent, REDIRECT, REAUTH_REQUIRED local clear) and decision callback', async () => {
    const assignSpy = vi
      .spyOn(browserNavigation, 'assign')
      .mockImplementation(() => {});

    // 1. CONSENT_REQUIRED: req1 -> req2 replace 幂等且不重复触发 inspect；openid 不可取消；点击同意安全外跳
    ssoApiMocks.inspectSsoAuthorizeApi.mockResolvedValueOnce({
      authReqId: 'req2_bound',
      clientId: 'ssocli_portal_demo',
      clientName: '研发协作门户',
      description: '单点登录确认',
      rememberableScopes: ['openid', 'profile'],
      requestedScopes: ['openid', 'profile', 'email'],
      status: 'CONSENT_REQUIRED',
      tenantCode: '000000',
      username: 'sso_employee',
    });
    ssoApiMocks.confirmSsoAuthorizeApi.mockResolvedValueOnce({
      redirectTo: 'https://portal.example.com/oidc/callback?code=abc&state=xyz',
      status: 'REDIRECT',
    });

    const mounted = await mountTestComponent(SsoConsentView, {
      initialPath: '/sso/consent?auth_req_id=req1_initial',
      profile: buildSampleProfile(),
    });
    try {
      await flushUi(50);
      expect(ssoApiMocks.inspectSsoAuthorizeApi).toHaveBeenCalledTimes(1);
      expect(ssoApiMocks.inspectSsoAuthorizeApi).toHaveBeenCalledWith({
        authReqId: 'req1_initial',
      });
      expect(mounted.router.currentRoute.value.query.auth_req_id).toBe(
        'req2_bound',
      );

      const openidCheckbox = mounted.container.querySelector(
        '[data-testid="sso-consent-scope-openid"] input[type="checkbox"]',
      ) as HTMLInputElement | null;
      const emailCheckbox = mounted.container.querySelector(
        '[data-testid="sso-consent-scope-email"] input[type="checkbox"]',
      ) as HTMLInputElement | null;
      expect(openidCheckbox?.checked).toBe(true);
      expect(openidCheckbox?.disabled).toBe(true);
      expect(emailCheckbox?.checked).toBe(true);

      emailCheckbox?.click();
      await nextTick();

      const approveBtn = mounted.container.querySelector(
        '[data-testid="sso-consent-approve-btn"]',
      ) as HTMLButtonElement;
      approveBtn.click();
      await flushUi(40);

      expect(ssoApiMocks.confirmSsoAuthorizeApi).toHaveBeenCalledWith({
        approved: true,
        approvedScopes: ['openid', 'profile'],
        authReqId: 'req2_bound',
      });
      expect(assignSpy).toHaveBeenCalledWith(
        'https://portal.example.com/oidc/callback?code=abc&state=xyz',
      );
    } finally {
      mounted.unmount();
    }

    // 2. REAUTH_REQUIRED: 仅清理本地会话不触发远程 /logout，回跳 /auth/login 保留 auth_req_id
    vi.clearAllMocks();
    ssoApiMocks.inspectSsoAuthorizeApi.mockResolvedValueOnce({
      authReqId: 'req1_prompt_login',
      requestedScopes: [],
      rememberableScopes: [],
      status: 'REAUTH_REQUIRED',
    });
    const reauthMounted = await mountTestComponent(SsoConsentView, {
      accessToken: 'tok-stale',
      initialPath: '/sso/consent?auth_req_id=req1_prompt_login',
      profile: buildSampleProfile(),
    });
    try {
      await flushUi(50);
      expect(coreApiMocks.logoutApi).not.toHaveBeenCalled();
      expect(useAccessStore().accessToken).toBeNull();
      expect(reauthMounted.router.currentRoute.value.path).toBe('/auth/login');
      expect(reauthMounted.router.currentRoute.value.query.redirect).toBe(
        '/sso/consent?auth_req_id=req1_prompt_login',
      );
    } finally {
      reauthMounted.unmount();
    }

    // 3. REDIRECT 非法伪协议拦截
    vi.clearAllMocks();
    ssoApiMocks.inspectSsoAuthorizeApi.mockResolvedValueOnce({
      redirectTo: 'javascript:alert(document.cookie)',
      requestedScopes: [],
      rememberableScopes: [],
      status: 'REDIRECT',
    });
    const badRedirectMounted = await mountTestComponent(SsoConsentView, {
      initialPath: '/sso/consent?auth_req_id=req1_bad',
      profile: buildSampleProfile(),
    });
    try {
      await flushUi(50);
      expect(assignSpy).not.toHaveBeenCalled();
      expect(
        badRedirectMounted.container.querySelector(
          '[data-testid="sso-consent-error"]',
        )?.textContent,
      ).toContain('非法');
    } finally {
      badRedirectMounted.unmount();
    }
  });

  it('gates 3-tab console properly (61007 platform-only dual gate) and validates client drawer, one-time secret zeroing, grants & keys', async () => {
    const confirmConfigs: Array<{ content?: unknown; onOk?: () => unknown }> =
      [];
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      confirmConfigs.push({
        content: config?.content,
        onOk: config?.onOk as (() => unknown) | undefined,
      });
      return { destroy: vi.fn(), update: vi.fn() };
    });

    ssoApiMocks.getSsoClientPageApi.mockResolvedValue(
      createPageResult([buildSampleClient()], 1),
    );
    ssoApiMocks.getSsoGrantPageApi.mockResolvedValue(
      createPageResult([buildSampleGrant()], 1),
    );
    ssoApiMocks.getSsoJwkOverviewApi.mockResolvedValue(
      buildSampleJwkOverview(),
    );
    ssoApiMocks.rotateSsoJwkKeyApi.mockResolvedValue({
      activatedTime: '2026-12-15 08:00:00',
      alg: 'RS256',
      expireTime: null,
      id: '4001',
      keySize: 2048,
      kid: 'solid-kid-active-1',
      retiredTime: null,
      status: 'ACTIVE',
    });
    ssoApiMocks.expireSsoJwkKeyApi.mockResolvedValue({
      activatedTime: '2026-12-01 08:00:00',
      alg: 'RS256',
      expireTime: '2026-12-22 08:00:00',
      id: '4002',
      keySize: 2048,
      kid: 'solid-kid-retired-2',
      retiredTime: '2026-12-15 08:00:00',
      status: 'EXPIRED',
    });

    // 1. 平台视角持有全量权限（含 61007）：渲染全部三 Tab
    const platformMounted = await mountTestComponent(ExtSsoServerView, {
      accessCodes: ALL_SSO_PERMS,
      profile: buildSampleProfile({
        permissions: ALL_SSO_PERMS,
        roles: ['super_admin'],
        tenantId: '0',
      }),
    });
    try {
      expect(
        platformMounted.container.querySelector(
          '[data-testid="sso-server-tab-clients"]',
        ),
      ).not.toBeNull();
      expect(
        platformMounted.container.querySelector(
          '[data-testid="sso-server-tab-grants"]',
        ),
      ).not.toBeNull();
      expect(
        platformMounted.container.querySelector(
          '[data-testid="sso-server-tab-keys"]',
        ),
      ).not.toBeNull();
      expect(ssoApiMocks.getSsoClientPageApi).toHaveBeenCalledTimes(1);

      // 在客户端应用 Tab 打开只读「接入」弹窗并验证展示 JWKS JSON（不含 PKCE 调试器）
      const integrationBtn = platformMounted.container.querySelector(
        '[data-testid="sso-client-integration-btn-1001"]',
      ) as HTMLButtonElement | null;
      integrationBtn?.click();
      await flushUi(50);
      expect(
        document.body.querySelector('[data-testid="sso-integration-dialog"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="sso-integration-jwks-code"]')
          ?.textContent,
      ).toContain('solid-kid-active-1');

      // 切换授权记录 Tab 懒加载分页列表
      (
        platformMounted.container.querySelector(
          '[data-testid="sso-server-tab-grants"]',
        ) as HTMLElement
      ).click();
      await flushUi(50);
      expect(ssoApiMocks.getSsoGrantPageApi).toHaveBeenCalledTimes(1);

      // 切换密钥管理 Tab 加载 JWK 总览并触发提前退役确认（前置联调弹窗已调用 1 次）
      (
        platformMounted.container.querySelector(
          '[data-testid="sso-server-tab-keys"]',
        ) as HTMLElement
      ).click();
      await flushUi(50);
      expect(ssoApiMocks.getSsoJwkOverviewApi).toHaveBeenCalledTimes(2);

      const expireBtn = platformMounted.container.querySelector(
        '[data-testid="sso-key-expire-btn-4002"]',
      ) as HTMLButtonElement | null;
      expect(expireBtn).not.toBeNull();
      expireBtn?.click();
      await nextTick();
      await confirmConfigs.at(-1)?.onOk?.();
      expect(ssoApiMocks.expireSsoJwkKeyApi).toHaveBeenCalledWith('4002');
    } finally {
      platformMounted.unmount();
    }

    // 2. 租户视角或无 61007 权限：严格隐藏 Tab 3 密钥管理
    const tenantMounted = await mountTestComponent(ExtSsoServerView, {
      accessCodes: TENANT_SSO_PERMS,
      profile: buildSampleProfile({
        permissions: TENANT_SSO_PERMS,
        tenantId: '1001',
      }),
    });
    try {
      expect(
        tenantMounted.container.querySelector(
          '[data-testid="sso-server-tab-clients"]',
        ),
      ).not.toBeNull();
      expect(
        tenantMounted.container.querySelector(
          '[data-testid="sso-server-tab-grants"]',
        ),
      ).not.toBeNull();
      expect(
        tenantMounted.container.querySelector(
          '[data-testid="sso-server-tab-keys"]',
        ),
      ).toBeNull();
    } finally {
      tenantMounted.unmount();
    }

    // 3. 一次性密钥弹窗确认后立即从 DOM 与内存清零 ssosec_
    const SecretHost = defineComponent({
      setup() {
        const [OnceModal, onceModalApi] = useVbenModal({
          connectedComponent: SsoSecretOnceModal,
        });
        onMounted(() => {
          onceModalApi
            .setData({
              action: 'create',
              clientId: 'ssocli_once_01',
              clientName: '一次性测试应用',
              secret: 'ssosec_super_secret_plain_once',
            })
            .open();
        });
        return () => h(OnceModal);
      },
    });
    const secretMounted = await mountTestComponent(SecretHost);
    try {
      expect(
        document.body.querySelector('[data-testid="sso-secret-once-plaintext"]')
          ?.textContent,
      ).toContain('ssosec_super_secret_plain_once');

      (
        document.body.querySelector(
          '[data-testid="sso-secret-once-confirm-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(
        document.body.querySelector(
          '[data-testid="sso-secret-once-plaintext"]',
        ),
      ).toBeNull();
      expect(document.body.textContent).not.toContain(
        'ssosec_super_secret_plain_once',
      );
    } finally {
      secretMounted.unmount();
    }

    // 4. SsoClientFormDrawer 公开端与机密端强联动校验
    ssoApiMocks.createSsoClientApi.mockResolvedValueOnce({
      client: buildSampleClient({
        clientId: 'ssocli_spa_pub',
        clientType: 'PUBLIC',
        secretMask: null,
        tokenEndpointAuthMethods: ['none'],
      }),
      plainSecret: null,
    });
    const DrawerHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: SsoClientFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'create' }).open();
        });
        return () => h(Drawer);
      },
    });
    const drawerMounted = await mountTestComponent(DrawerHost);
    try {
      const publicRadio = document.body.querySelector(
        '[data-testid="sso-client-form-type-PUBLIC"] input',
      ) as HTMLInputElement | null;
      publicRadio?.click();
      await flushUi(40);
      expect(
        document.body.querySelector(
          '[data-testid="sso-client-form-auth-locked"]',
        ),
      ).not.toBeNull();
      const clientCredCheckbox = document.body.querySelector(
        '[data-testid="sso-client-form-grant-client_credentials"] input',
      ) as HTMLInputElement | null;
      expect(clientCredCheckbox?.disabled).toBe(true);
    } finally {
      drawerMounted.unmount();
    }

    // 5. SsoKeyTab 轮换签名密钥触发 API 并刷新总览
    const keyTabMounted = await mountTestComponent(SsoKeyTab, {
      accessCodes: ALL_SSO_PERMS,
    });
    try {
      const rotateBtn = keyTabMounted.container.querySelector(
        '[data-testid="sso-key-rotate-btn"]',
      ) as HTMLButtonElement | null;
      rotateBtn?.click();
      await nextTick();
      await confirmConfigs.at(-1)?.onOk?.();
      expect(ssoApiMocks.rotateSsoJwkKeyApi).toHaveBeenCalledTimes(1);
    } finally {
      keyTabMounted.unmount();
    }
  });

  it('renders profile sso-grants tab for zero-menu users with cross-tenant observation banner and self-revoke', async () => {
    const confirmConfigs: Array<{ onOk?: () => unknown }> = [];
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      confirmConfigs.push({
        onOk: config?.onOk as (() => unknown) | undefined,
      });
      return { destroy: vi.fn(), update: vi.fn() };
    });

    ssoApiMocks.getPersonalSsoGrantsApi
      .mockResolvedValueOnce([
        {
          clientId: 'ssocli_portal_demo',
          clientName: '研发协作门户',
          description: '研发一体化工作平台',
          grantedScopes: ['openid', 'profile'],
          grantedTime: '2026-12-15 09:00:00',
          id: '5001',
          logoUrl: null,
        },
      ])
      .mockResolvedValueOnce([]);
    ssoApiMocks.revokePersonalSsoGrantApi.mockResolvedValueOnce();

    const mounted = await mountTestComponent(ProfileSsoGrantsTab, {
      props: {
        profile: buildSamplePersonalProfile({ tenantId: '0' }),
      },
    });
    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      authStore.setTenantEnabled(true);
      tenantStore.activeTenantId = '2001';
      await nextTick();

      expect(
        mounted.container.querySelector(
          '[data-testid="profile-sso-grants-observation-hint"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="profile-sso-grant-card-5001"]',
        ),
      ).not.toBeNull();

      const revokeBtn = mounted.container.querySelector(
        '[data-testid="profile-sso-grant-revoke-btn-5001"]',
      ) as HTMLButtonElement;
      revokeBtn.click();
      await nextTick();
      await confirmConfigs.at(-1)?.onOk?.();
      await flushUi(30);

      expect(ssoApiMocks.revokePersonalSsoGrantApi).toHaveBeenCalledWith(
        '5001',
      );
      expect(
        mounted.container.querySelector(
          '[data-testid="profile-sso-grants-empty"]',
        ),
      ).not.toBeNull();
    } finally {
      mounted.unmount();
    }

    // 验证 /profile 宿主页面在零菜单态仍激活并展示「已授权应用」页签
    solidSlotRegistry.registerModule(extSsoServerDescriptor);
    coreApiMocks.getPersonalProfileApi.mockResolvedValue(
      buildSamplePersonalProfile(),
    );
    ssoApiMocks.getPersonalSsoGrantsApi.mockResolvedValue([]);
    const profileHost = await mountTestComponent(ProfileView, {
      accessToken: 'tok-zero',
      hasAccessibleMenus: false,
      initialPath: '/profile?tab=sso-grants',
      isAccessChecked: true,
      isInitialized: true,
      profile: buildSampleProfile(),
    });
    try {
      await flushUi(50);

      const tabs = [
        ...profileHost.container.querySelectorAll('[role="tab"]'),
      ].map((el) => el.textContent?.trim());
      expect(tabs).toContain('已授权应用');
    } finally {
      profileHost.unmount();
    }
  });

  it('enforces Vite/Nginx EXT:SSO_SERVER_PROXY fences and zero-@atengk / zero-PKCE-debugger module boundaries', () => {
    // 1. 验证 Vite 与 Nginx 代理围栏仅代理 /.well-known 与 /oauth2，绝不代理 /sso/consent
    const viteConfig = readFileSync(
      resolve(webSolidRoot, 'vite.config.ts'),
      'utf8',
    );
    const viteFenceMatch =
      /\/\/ === EXT:SSO_SERVER_PROXY:START ===([\s\S]*?)\/\/ === EXT:SSO_SERVER_PROXY:END ===/.exec(
        viteConfig,
      );
    expect(viteFenceMatch).not.toBeNull();
    const viteFence = viteFenceMatch?.[1] ?? '';
    expect(viteFence).toContain("'/.well-known'");
    expect(viteFence).toContain("'/oauth2'");
    expect(viteFence).not.toContain('/sso/consent');

    const nginxConfig = readFileSync(
      resolve(repoRoot, 'deploy/docker/default.conf.template'),
      'utf8',
    );
    const nginxFenceMatch =
      /# === EXT:SSO_SERVER_PROXY:START ===([\s\S]*?)# === EXT:SSO_SERVER_PROXY:END ===/.exec(
        nginxConfig,
      );
    expect(nginxFenceMatch).not.toBeNull();
    const nginxFence = nginxFenceMatch?.[1] ?? '';
    expect(nginxFence).toContain('location ^~ /.well-known/');
    expect(nginxFence).toContain('location ^~ /oauth2/');
    const nginxDirectives = nginxFence
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('#'))
      .join('\n');
    expect(nginxDirectives).not.toContain('/sso/consent');

    // 2. 扫描模块源码严禁 @atengk/*、ant-design-vue、element-plus、solid-ext-* 及在线 PKCE 调试器
    const files = collectSourceFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(10);
    const violations: string[] = [];
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(moduleRoot, filePath).replaceAll('\\', '/');
      if (
        /(?:@atengk\/|['"]ant-design-vue['"]|['"]element-plus['"]|@element-plus\/icons-vue)/.test(
          content,
        )
      ) {
        violations.push(`${rel}: forbidden cross-stack dependency`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${rel}: forbidden solid-ext-* token`);
      }
      if (
        /code_challenge|code_verifier|pkce.*debug|在线.*PKCE/i.test(content)
      ) {
        violations.push(`${rel}: forbidden interactive PKCE debugger`);
      }
    }
    expect(violations).toEqual([]);
    expect(extSsoServerDescriptor.id).toBe('sso-server');

    const grantColumns = createSsoGrantColumns(true);
    const clientNameColumn = grantColumns.find(
      (col) => col.field === 'clientName',
    );
    expect(clientNameColumn?.showOverflow).toBe(false);
  });
});
