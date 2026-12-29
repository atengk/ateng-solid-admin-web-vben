import type {
  MemberAdminDetailVO,
  MemberAdminPageItemVO,
  MemberAppVersionVO,
  MemberClientVO,
} from '../api/member';

import type { AdminProfileVO } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError, createPageResult, requestClient } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import { generateMemberClientQrCodeApi } from '../api/member';
import MemberAppVersionFormModal from '../components/member-app-version-form-modal.vue';
import MemberClientFormDrawer from '../components/member-client-form-drawer.vue';
import MemberClientQrcodeModal from '../components/member-client-qrcode-modal.vue';
import MemberUserDetailDrawer from '../components/member-user-detail-drawer.vue';
import extMemberDescriptor from '../index';
import {
  createMemberAppVersionColumns,
  createMemberClientColumns,
  createMemberUserColumns,
  sumVisibleColumnWidths,
} from '../member-config';
import {
  APP_VERSION_PUBLISHED_DELETE_TIP,
  buildQrCodeFilename,
  CLIENT_DELETE_BOUND_ALERT,
  EXACT_PHONE_HINT,
  formatMemberPhoneDisplay,
  isAppleClientChannel,
  isClientHasIdentitiesError,
  isMobileAppClientChannel,
  isPlatformTenantWorkspace,
  isVersionPublishedDeleteError,
  isWechatMpClientChannel,
  isWechatSecretClientChannel,
  MEMBER_CLIENT_CHANNEL_OPTIONS,
  MEMBER_DISABLE_CONFIRM_TIP,
  MEMBER_ERROR_CODES,
  MEMBER_PERMS,
  MEMBER_REGISTER_CHANNEL_OPTIONS,
  normalizeMemberAppVersionSearchQuery,
  normalizeMemberUserSearchQuery,
  resolveAppPlatformMeta,
  resolveAppVersionStatusMeta,
  resolveClientChannelMeta,
  resolveGenderLabel,
  resolveRegisterChannelMeta,
  validateAppDownloadUrl,
  validateAppleCredentialGroup,
  validateAppVersionCodes,
  validateOptionalPublicConfigJson,
  validateQrCodeScene,
} from '../member-helper';
import ExtMemberClientsView from '../views/clients/index.vue';
import ExtMemberUsersView from '../views/users/index.vue';
import ExtMemberVersionsView from '../views/versions/index.vue';

/**
 * VBen 端 `ext-member` 66000 会员中心双页面、只写掩码抽屉、Blob 双态异常嗅探与零 `@atengk/*` 架构守卫单测（#324）。
 *
 * @author Ateng
 * @since 2026-12-24
 */

const ALL_MEMBER_PERMS = Object.values(MEMBER_PERMS);

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['member'],
    nickname: '测试管理员',
    passwordNeedsChange: false,
    permissions: ALL_MEMBER_PERMS,
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function createSampleMemberRow(
  overrides: Partial<MemberAdminPageItemVO> = {},
): MemberAdminPageItemVO {
  return {
    avatarUrl: null,
    createTime: '2026-12-20 10:00:00',
    gender: 1,
    id: '90071992547410001',
    lastLoginIp: '10.20.30.40',
    lastLoginTime: '2026-12-24 08:30:00',
    memberNo: 'M90071992547410001',
    nickname: '微信用户_1024',
    phone: '138****5678',
    registerChannel: 'WECHAT_MP',
    remark: '高活跃测试会员',
    status: 0,
    tenantId: '0',
    ...overrides,
  };
}

function createSampleMemberDetail(
  overrides: Partial<MemberAdminDetailVO> = {},
): MemberAdminDetailVO {
  return {
    ...createSampleMemberRow({ phone: '13812345678' }),
    identities: [
      {
        appId: 'wx_demo_app_001',
        boundTime: '2026-12-20 10:00:00',
        channelType: 'WECHAT_MP',
        id: '90071992547420001',
        lastLoginTime: '2026-12-24 08:30:00',
        memberId: '90071992547410001',
        openId: 'openid_demo_001',
        tenantId: '0',
        unionId: 'unionid_demo_001',
      },
    ],
    updateTime: '2026-12-24 08:35:00',
    ...overrides,
  };
}

function createSampleClientRow(
  overrides: Partial<MemberClientVO> = {},
): MemberClientVO {
  return {
    appId: 'wx_demo_app_001',
    appleKeyId: null,
    appleTeamId: null,
    channelType: 'WECHAT_MP',
    clientName: '官方商城小程序',
    createTime: '2026-12-20 09:00:00',
    id: '90071992547430001',
    isDefault: 0,
    platformShared: 0,
    publicConfigJson: '{}',
    remark: '演示门店端',
    secretMasked: 'ab12****ef89',
    status: 0,
    tenantId: '0',
    updateTime: '2026-12-24 08:00:00',
    ...overrides,
  };
}

function createSampleVersionRow(
  overrides: Partial<MemberAppVersionVO> = {},
): MemberAppVersionVO {
  return {
    createTime: '2026-12-28 09:30:00',
    downloadUrl: 'https://apps.example.com/solid/android-1.2.0.apk',
    id: '90071992547440001',
    minSupportedCode: 100,
    platform: 'ANDROID',
    publishTime: '2026-12-28 10:00:00',
    remark: '正式版',
    status: 0,
    tenantId: '0',
    updateLog: '优化首页加载速度并修复已知问题',
    updateTime: '2026-12-28 10:00:00',
    versionCode: 120,
    versionName: '1.2.0',
    ...overrides,
  };
}

async function selectDropdownOption(
  testId: string,
  optionLabel: string,
): Promise<void> {
  const host = document.body.querySelector<HTMLElement>(
    `[data-testid="${testId}"]`,
  );
  expect(host).not.toBeNull();
  const selector =
    host?.querySelector<HTMLElement>('.ant-select-selector') ?? host;
  selector?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  await vi.waitFor(() => {
    const options = [
      ...document.body.querySelectorAll<HTMLElement>('.ant-select-item-option'),
    ];
    const target = options.find((el) => el.textContent?.includes(optionLabel));
    expect(target).not.toBeUndefined();
    target?.click();
  });
  await nextTick();
}

function setTextInputValue(testId: string, value: string): void {
  const el = document.body.querySelector<HTMLInputElement>(
    `[data-testid="${testId}"]`,
  );
  expect(el).not.toBeNull();
  if (el) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
}

function collectFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === '__tests__' || entry === 'dist') {
        continue;
      }
      result.push(...collectFiles(full));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(full);
    }
  }
  return result;
}

async function mountWithVben(
  rootComponent: Parameters<typeof createApp>[0],
  options: {
    enabledExtensions?: string[];
    permissions?: string[];
    props?: Record<string, unknown>;
    tenantId?: string;
  } = {},
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: { render: () => h('div') }, path: '/' }],
  });
  await router.push('/');
  await router.isReady();

  const app = createApp(rootComponent, options.props);
  await initStores(app, {
    namespace: `ext-member-${Date.now()}-${Math.random()}`,
  });
  await setupI18n(app);
  app.use(router);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  accessStore.setAccessCodes(options.permissions ?? ALL_MEMBER_PERMS);
  accessStore.setAccessToken('valid-token');

  const authStore = useAuthStore();
  authStore.profile = createProfile({
    enabledExtensions: options.enabledExtensions ?? ['member'],
    permissions: options.permissions ?? ALL_MEMBER_PERMS,
    tenantId: options.tenantId ?? '0',
  });

  const tenantStore = useTenantStore();
  tenantStore.activeTenantId = options.tenantId ?? '0';

  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    tenantStore,
  };
}

describe('vben ext-member 66000 dual views, masked drawer, Blob QR preview & zero @atengk/* (#324)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const originalCreateObjectUrlDesc = Object.getOwnPropertyDescriptor(
    URL,
    'createObjectURL',
  );
  const originalRevokeObjectUrlDesc = Object.getOwnPropertyDescriptor(
    URL,
    'revokeObjectURL',
  );

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    registerSolidIcons();
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();
    vi.spyOn(message, 'success').mockImplementation((() => undefined) as never);
    vi.spyOn(message, 'warning').mockImplementation((() => undefined) as never);
    vi.spyOn(message, 'error').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    if (originalCreateObjectUrlDesc) {
      Object.defineProperty(
        URL,
        'createObjectURL',
        originalCreateObjectUrlDesc,
      );
    }
    if (originalRevokeObjectUrlDesc) {
      Object.defineProperty(
        URL,
        'revokeObjectURL',
        originalRevokeObjectUrlDesc,
      );
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('registers member descriptor, view paths, 1440px column budgets, helper guards & zero @atengk/* boundary', () => {
    expect(extMemberDescriptor).toEqual({ id: 'member', name: '会员中心' });
    expect(normalizeViewComponentPath('ext/member/users/index')).toBe(
      '/ext/member/users/index.vue',
    );
    expect(normalizeViewComponentPath('ext/member/clients/index')).toBe(
      '/ext/member/clients/index.vue',
    );
    expect(normalizeViewComponentPath('ext/member/versions/index')).toBe(
      '/ext/member/versions/index.vue',
    );

    expect(
      sumVisibleColumnWidths(createMemberUserColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMemberClientColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMemberAppVersionColumns()),
    ).toBeLessThanOrEqual(1146);

    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(11);
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const code = content.replaceAll(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
      expect(code).not.toMatch(
        /@atengk\/|['"]ant-design-vue['"]|@logicflow\/|['"](?:katex|mermaid|prismjs)['"]/,
      );
      expect(code).not.toMatch(
        /\bas\s+any\b|@ts-expect-error|\bv-html\b|innerHTML|!important/,
      );
      expect(code).not.toMatch(/#\/modules\/ext-member/);
      expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }

    expect(isPlatformTenantWorkspace('0')).toBe(true);
    expect(isPlatformTenantWorkspace('1001')).toBe(false);
    expect(
      isClientHasIdentitiesError(
        new AdminApiError({
          code: MEMBER_ERROR_CODES.CLIENT_HAS_IDENTITIES,
          msg: '已绑定',
        }),
      ),
    ).toBe(true);
    expect(validateQrCodeScene('')).toContain('scene');
    expect(validateQrCodeScene('a'.repeat(33))).toContain('32');
    expect(validateQrCodeScene('t=1001')).toBe('');
    expect(validateOptionalPublicConfigJson('')).toBe('');
    expect(validateOptionalPublicConfigJson('[1]')).toContain('对象');
    expect(validateOptionalPublicConfigJson('{"ok":true}')).toBe('');
    expect(buildQrCodeFilename('wx123', 't=1&s=2')).toBe(
      'wechat-qrcode-wx123-t_1_s_2.png',
    );
    expect(formatMemberPhoneDisplay(null)).toBe('未绑定');
    expect(formatMemberPhoneDisplay('13812345678')).toBe('138****5678');
    expect(resolveGenderLabel(0)).toBe('男');
    expect(resolveRegisterChannelMeta('SMS').label).toBe('短信验证码');
    expect(resolveRegisterChannelMeta('WECHAT_APP').label).toBe('微信 App');
    expect(resolveRegisterChannelMeta('APPLE').label).toBe('Apple 登录');
    expect(resolveClientChannelMeta('WECHAT_APP').label).toBe('微信 App');
    expect(resolveClientChannelMeta('APPLE').label).toBe('Apple 登录');
    expect(resolveClientChannelMeta('MOBILE_APP').label).toBe('原生 App 壳');
    expect(MEMBER_REGISTER_CHANNEL_OPTIONS.map((item) => item.value)).toEqual([
      'WECHAT_MP',
      'WECHAT_APP',
      'APPLE',
      'SMS',
      'MOCK',
    ]);
    expect(MEMBER_CLIENT_CHANNEL_OPTIONS.map((item) => item.value)).toEqual([
      'WECHAT_MP',
      'WECHAT_APP',
      'APPLE',
      'MOBILE_APP',
    ]);
    expect(isWechatMpClientChannel('WECHAT_MP')).toBe(true);
    expect(isWechatMpClientChannel('WECHAT_APP')).toBe(false);
    expect(isWechatSecretClientChannel('WECHAT_APP')).toBe(true);
    expect(isWechatSecretClientChannel('MOBILE_APP')).toBe(false);
    expect(isAppleClientChannel('APPLE')).toBe(true);
    expect(isMobileAppClientChannel('MOBILE_APP')).toBe(true);
    expect(validateAppleCredentialGroup({})).toBe('');
    expect(
      validateAppleCredentialGroup({
        appleKeyId: '',
        applePrivateKeyPem: '',
        appleTeamId: 'TEAM123456',
      }),
    ).toContain('全空或三项全填');
    expect(
      validateAppleCredentialGroup({
        appleKeyId: 'KEY1234567',
        applePrivateKeyPem: '',
        appleTeamId: 'TEAM123456',
        hasExistingPrivateKey: true,
      }),
    ).toBe('');
    expect(resolveAppPlatformMeta('ANDROID').label).toBe('Android');
    expect(resolveAppPlatformMeta('IOS').label).toBe('iOS');
    expect(resolveAppVersionStatusMeta(0).label).toBe('已发布');
    expect(resolveAppVersionStatusMeta(1).label).toBe('草稿/下线');
    expect(validateAppVersionCodes(120, 100)).toBe('');
    expect(validateAppVersionCodes(100, 120)).toContain('不能大于');
    expect(validateAppVersionCodes(0, 1)).toContain('正整数');
    expect(validateAppDownloadUrl('https://apps.example.com/app.apk')).toBe('');
    expect(
      validateAppDownloadUrl('itms-apps://apps.apple.com/app/id123456'),
    ).toBe('');
    expect(
      validateAppDownloadUrl('market://details?id=com.example.solid'),
    ).toBe('');
    expect(
      validateAppDownloadUrl('http://insecure.example.com/app.apk'),
    ).toContain('白名单协议');
    expect(validateAppDownloadUrl('javascript:alert(1)')).toContain(
      '白名单协议',
    );
    expect(
      isVersionPublishedDeleteError(
        new AdminApiError({
          code: MEMBER_ERROR_CODES.VERSION_PUBLISHED_CANNOT_DELETE,
          msg: '已发布禁删',
        }),
      ),
    ).toBe(true);
    expect(
      normalizeMemberAppVersionSearchQuery({
        keyword: ' 1.2 ',
        platform: ' ANDROID ',
        status: 0,
      }),
    ).toEqual({
      keyword: '1.2',
      platform: 'ANDROID',
      status: 0,
    });
    expect(
      normalizeMemberUserSearchQuery({
        createTimeRange: [' 2026-12-01 00:00:00 ', '2026-12-24 23:59:59'],
        phone: ' 13812345678 ',
        status: 0,
      }),
    ).toMatchObject({
      createTimeEnd: '2026-12-24 23:59:59',
      createTimeStart: '2026-12-01 00:00:00',
      phone: '13812345678',
      status: 0,
    });
  });

  it('renders zero DOM and issues zero requests when member extension is disabled', async () => {
    const getSpy = vi
      .spyOn(requestClient, 'get')
      .mockResolvedValue(createPageResult([], 0));

    for (const [comp, testId] of [
      [ExtMemberUsersView, 'ext-member-users-page'],
      [ExtMemberClientsView, 'ext-member-clients-page'],
      [ExtMemberVersionsView, 'ext-member-versions-page'],
    ] as const) {
      const ctx = await mountWithVben(comp, { enabledExtensions: [] });
      await nextTick();
      expect(
        ctx.container.querySelector(`[data-testid="${testId}"]`),
      ).toBeNull();
      ctx.cleanup();
    }

    expect(getSpy).not.toHaveBeenCalled();
  });

  it('handles dual-state Blob JSON error sniffing in generateMemberClientQrCodeApi', async () => {
    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], {
      type: 'image/png',
    });
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockClear()
      .mockResolvedValueOnce(pngBlob)
      .mockResolvedValueOnce(
        new Blob(
          [JSON.stringify({ code: 127_016, msg: '微信二维码配额已用尽' })],
          {
            type: 'application/json',
          },
        ),
      );

    const okBlob = await generateMemberClientQrCodeApi('9001', {
      envVersion: 'release',
      scene: 't=0',
    });
    expect(okBlob).toBe(pngBlob);
    expect(postSpy).toHaveBeenCalledWith(
      '/admin/ext/member/clients/9001/qrcode',
      { envVersion: 'release', scene: 't=0' },
      { responseType: 'blob', silentError: true },
    );

    await expect(
      generateMemberClientQrCodeApi('9001', { scene: 't=0' }),
    ).rejects.toMatchObject({
      code: 127_016,
      msg: '微信二维码配额已用尽',
    });
  });

  it('renders 66100 member detail drawer plaintext phone, read-only 4-channel identities & edit form with permission gating', async () => {
    const detail = createSampleMemberDetail({
      identities: [
        {
          appId: 'wx_demo_app_001',
          boundTime: '2026-12-20 10:00:00',
          channelType: 'WECHAT_MP',
          id: '90071992547420001',
          lastLoginTime: '2026-12-24 08:30:00',
          memberId: '90071992547410001',
          openId: 'openid_demo_001',
          tenantId: '0',
          unionId: 'unionid_demo_001',
        },
        {
          appId: 'wx_open_app_001',
          boundTime: '2026-12-26 11:00:00',
          channelType: 'WECHAT_APP',
          id: '90071992547420002',
          lastLoginTime: '2026-12-28 08:00:00',
          memberId: '90071992547410001',
          openId: 'openid_app_001',
          tenantId: '0',
          unionId: 'unionid_demo_001',
        },
        {
          appId: 'com.example.solid.app',
          boundTime: '2026-12-27 12:00:00',
          channelType: 'APPLE',
          id: '90071992547420003',
          lastLoginTime: '2026-12-28 08:30:00',
          memberId: '90071992547410001',
          openId: 'apple_sub_001',
          tenantId: '0',
          unionId: null,
        },
      ],
    });
    const getSpy = vi.spyOn(requestClient, 'get').mockResolvedValue(detail);
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(detail);

    const ctx = await mountWithVben(MemberUserDetailDrawer, {
      props: {
        memberId: detail.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="member-detail-phone"]')
            ?.textContent,
        ).toContain('13812345678');
      });
      expect(getSpy).toHaveBeenCalledWith(
        `/admin/ext/member/users/${detail.id}`,
        { silentError: true },
      );
      const identitiesText =
        document.body.querySelector('[data-testid="member-identities-table"]')
          ?.textContent ?? '';
      expect(identitiesText).toContain('openid_demo_001');
      expect(identitiesText).toContain('微信 App');
      expect(identitiesText).toContain('Apple 登录');

      const nickInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="member-detail-nickname-input"]',
      );
      if (nickInput) {
        nickInput.value = '回访更新昵称';
        nickInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const saveBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-testid="member-detail-save-btn"]',
      );
      saveBtn?.click();

      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/member/users/${detail.id}`,
          expect.objectContaining({ nickname: '回访更新昵称' }),
          { silentError: true },
        );
      });
    } finally {
      ctx.cleanup();
    }

    // 缺少 USER_UPDATE 权限时隐藏保存表单
    const readOnlyCtx = await mountWithVben(MemberUserDetailDrawer, {
      permissions: [MEMBER_PERMS.USER_LIST, MEMBER_PERMS.USER_QUERY],
      props: {
        memberId: detail.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="member-detail-phone"]'),
        ).not.toBeNull();
      });
      expect(
        document.body.querySelector('[data-testid="member-detail-save-btn"]'),
      ).toBeNull();
    } finally {
      readOnlyCtx.cleanup();
    }

    // 校验 66100 页面提示与禁增/禁删边界文案
    const usersPageSource = readFileSync(
      resolve(moduleRoot, 'views/users/index.vue'),
      'utf8',
    );
    expect(usersPageSource).toContain('EXACT_PHONE_HINT');
    expect(usersPageSource).toContain('MEMBER_DISABLE_CONFIRM_TIP');
    expect(EXACT_PHONE_HINT).toContain('11 位手机号精确查询');
    expect(MEMBER_DISABLE_CONFIRM_TIP).toContain(
      '停用将立即踢除全部端在线会话',
    );
  });

  it('enforces 66200 client 4-channel drawer, Apple triad guard, WECHAT_MP-only probe/qrcode, platformShared gating, 127010 alert & Blob QR preview cleanup', async () => {
    const clientRow = createSampleClientRow();
    const wxAppClient = createSampleClientRow({
      appId: 'wx_open_app_001',
      channelType: 'WECHAT_APP',
      clientName: '官方移动应用微信登录',
      id: '90071992547430002',
    });
    const appleClient = createSampleClientRow({
      appId: 'com.example.solid.app',
      appleKeyId: 'KEY1234567',
      appleTeamId: 'TEAM123456',
      channelType: 'APPLE',
      clientName: '官方 iOS Apple 登录',
      id: '90071992547430003',
      secretMasked: 'P8****已配置',
    });
    const mobileShellClient = createSampleClientRow({
      appId: 'solid-mobile-main',
      channelType: 'MOBILE_APP',
      clientName: '官方品牌原生外壳',
      id: '90071992547430004',
      secretMasked: null,
    });

    vi.spyOn(requestClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/ext/member/clients/page') {
        return createPageResult(
          [clientRow, wxAppClient, appleClient, mobileShellClient],
          4,
        );
      }
      if (url === `/admin/ext/member/clients/${appleClient.id}`) {
        return appleClient;
      }
      return clientRow;
    });
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(clientRow);
    const createClientPostSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue(mobileShellClient);
    vi.spyOn(Modal, 'warning').mockImplementation((() => undefined) as never);

    // 0. 列表页：探活与小程序码按钮仅对 WECHAT_MP 行展示
    const listCtx = await mountWithVben(ExtMemberClientsView);
    try {
      await vi.waitFor(() => {
        expect(
          listCtx.container.querySelector(
            `[data-testid="member-client-probe-btn-${clientRow.id}"]`,
          ),
        ).not.toBeNull();
      });
      expect(
        listCtx.container.querySelector(
          `[data-testid="member-client-qrcode-btn-${clientRow.id}"]`,
        ),
      ).not.toBeNull();
      for (const nonMp of [wxAppClient, appleClient, mobileShellClient]) {
        expect(
          listCtx.container.querySelector(
            `[data-testid="member-client-probe-btn-${nonMp.id}"]`,
          ),
        ).toBeNull();
        expect(
          listCtx.container.querySelector(
            `[data-testid="member-client-qrcode-btn-${nonMp.id}"]`,
          ),
        ).toBeNull();
      }
    } finally {
      listCtx.cleanup();
    }

    // 1. 平台租户 '0'：展示 platformShared、锁定 AppID、展示掩码且留空提交省略 appSecret
    const platformCtx = await mountWithVben(MemberClientFormDrawer, {
      props: {
        clientId: clientRow.id,
        mode: 'edit',
        open: true,
        'onUpdate:open': () => undefined,
      },
      tenantId: '0',
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="member-client-secret-masked"]',
          )?.textContent,
        ).toContain('ab12****ef89');
      });
      expect(
        document.body.querySelector(
          '[data-testid="member-client-platform-shared-item"]',
        ),
      ).not.toBeNull();
      const appIdInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="member-client-appid-input"]',
      );
      expect(appIdInput?.disabled).toBe(true);

      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-client-submit-btn"]',
        )
        ?.click();

      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledTimes(1);
      });
      const payload = putSpy.mock.calls[0]?.[1] as Record<string, unknown>;
      expect('appSecret' in payload).toBe(false);
      expect('channelType' in payload).toBe(false);
      expect('appId' in payload).toBe(false);
    } finally {
      platformCtx.cleanup();
    }

    // 2. 商家租户 '1001'：严禁渲染 platformShared，并验证 Apple 半成品拦截与 MOBILE_APP 零密钥创建
    const merchantCtx = await mountWithVben(MemberClientFormDrawer, {
      props: {
        mode: 'create',
        open: true,
        'onUpdate:open': () => undefined,
      },
      tenantId: '1001',
    });
    try {
      await nextTick();
      expect(
        document.body.querySelector(
          '[data-testid="member-client-platform-shared-item"]',
        ),
      ).toBeNull();

      await selectDropdownOption('member-client-channel-select', 'Apple 登录');
      expect(
        document.body.querySelector(
          '[data-testid="member-client-secret-input"]',
        ),
      ).toBeNull();
      expect(
        document.body.querySelector('[data-testid="member-client-apple-hint"]')
          ?.textContent,
      ).toContain('无法向 Apple 吊销授权令牌');

      setTextInputValue('member-client-name-input', 'iOS 登录应用');
      setTextInputValue('member-client-appid-input', 'com.example.solid.ios');
      setTextInputValue('member-client-apple-team-id-input', 'TEAM123456');

      createClientPostSpy.mockClear();
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-client-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(createClientPostSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector('[data-testid="member-client-form-error"]')
          ?.textContent,
      ).toContain('全空或三项全填');

      await selectDropdownOption('member-client-channel-select', '原生 App 壳');
      expect(
        document.body.querySelector(
          '[data-testid="member-client-secret-input"]',
        ),
      ).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="member-client-apple-pem-input"]',
        ),
      ).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="member-client-mobile-app-hint"]',
        ),
      ).not.toBeNull();

      setTextInputValue('member-client-name-input', '品牌原生外壳');
      setTextInputValue('member-client-appid-input', 'solid-brand-shell');
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-client-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(createClientPostSpy).toHaveBeenCalledTimes(1);
      });
      const mobilePayload = createClientPostSpy.mock.calls[0]?.[1] as Record<
        string,
        unknown
      >;
      expect(mobilePayload.channelType).toBe('MOBILE_APP');
      expect('appSecret' in mobilePayload).toBe(false);
      expect('applePrivateKeyPem' in mobilePayload).toBe(false);
    } finally {
      merchantCtx.cleanup();
    }

    // 2.5 Apple 编辑态回显 Team/Key、展示私钥掩码且留空 PEM 不覆盖原私钥
    const appleEditCtx = await mountWithVben(MemberClientFormDrawer, {
      props: {
        clientId: appleClient.id,
        mode: 'edit',
        open: true,
        'onUpdate:open': () => undefined,
      },
      tenantId: '0',
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="member-client-apple-pem-masked"]',
          )?.textContent,
        ).toContain('P8****已配置');
      });
      putSpy.mockClear();
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-client-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/member/clients/${appleClient.id}`,
          expect.objectContaining({
            appleKeyId: 'KEY1234567',
            appleTeamId: 'TEAM123456',
          }),
          { silentError: true },
        );
      });
      const appleEditPayload = putSpy.mock.calls[0]?.[1] as Record<
        string,
        unknown
      >;
      expect('applePrivateKeyPem' in appleEditPayload).toBe(false);
      expect('appSecret' in appleEditPayload).toBe(false);
    } finally {
      appleEditCtx.cleanup();
    }

    // 3. 小程序码弹窗：PNG 预览、Blob JSON 错误阻断与卸载释放 ObjectURL
    const createUrlMock = vi.fn(() => 'blob:vben-qrcode-preview');
    const revokeUrlMock = vi.fn();
    URL.createObjectURL = createUrlMock;
    URL.revokeObjectURL = revokeUrlMock;

    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockClear()
      .mockResolvedValueOnce(
        new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
      )
      .mockResolvedValueOnce(
        new Blob(
          [JSON.stringify({ code: 127_016, msg: '二维码生成失败测试' })],
          {
            type: 'application/json',
          },
        ),
      );

    const qrCtx = await mountWithVben(MemberClientQrcodeModal, {
      props: {
        client: clientRow,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      const sceneInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="member-qrcode-scene-input"]',
      );
      if (sceneInput) {
        sceneInput.value = 't=0&s=home';
        sceneInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-qrcode-generate-btn"]',
        )
        ?.click();

      await vi.waitFor(() => {
        expect(
          document.body
            .querySelector('[data-testid="member-qrcode-preview-img"]')
            ?.getAttribute('src'),
        ).toBe('blob:vben-qrcode-preview');
      });
      expect(postSpy).toHaveBeenCalledTimes(1);

      // 第二次返回 JSON 错误 Blob：释放旧 URL、移除预览图并展示错误横幅
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-qrcode-generate-btn"]',
        )
        ?.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="member-qrcode-error"]')
            ?.textContent,
        ).toContain('二维码生成失败测试');
      });
      expect(revokeUrlMock).toHaveBeenCalledWith('blob:vben-qrcode-preview');
      expect(
        document.body.querySelector(
          '[data-testid="member-qrcode-preview-img"]',
        ),
      ).toBeNull();
    } finally {
      qrCtx.cleanup();
    }

    // 确认客户端页面保留 127010 禁删提示语
    const clientsPageSource = readFileSync(
      resolve(moduleRoot, 'views/clients/index.vue'),
      'utf8',
    );
    expect(clientsPageSource).toContain('CLIENT_DELETE_BOUND_ALERT');
    expect(CLIENT_DELETE_BOUND_ALERT).toContain('停用');
  });

  it('supports 66300 app version CRUD, publish/offline toggle, published delete guard & modal validation', async () => {
    const publishedVersion = createSampleVersionRow();
    const draftVersion = createSampleVersionRow({
      downloadUrl: 'itms-apps://apps.apple.com/app/id123456',
      id: '90071992547440002',
      minSupportedCode: 110,
      platform: 'IOS',
      publishTime: null,
      status: 1,
      versionCode: 130,
      versionName: '1.3.0',
    });

    vi.spyOn(requestClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/ext/member/versions/page') {
        return createPageResult([publishedVersion, draftVersion], 2);
      }
      return draftVersion;
    });
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue(draftVersion);
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue({ ...draftVersion, status: 0 });
    const deleteSpy = vi
      .spyOn(requestClient, 'delete')
      .mockResolvedValue(undefined);
    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((options) => {
        if (typeof options.onOk === 'function') {
          void options.onOk();
        }
        return { destroy: () => undefined, update: () => undefined };
      });

    const listCtx = await mountWithVben(ExtMemberVersionsView);
    try {
      await vi.waitFor(() => {
        expect(
          listCtx.container.querySelector(
            `[data-testid="member-version-delete-btn-${publishedVersion.id}"]`,
          ),
        ).not.toBeNull();
      });

      const publishedDeleteBtn =
        listCtx.container.querySelector<HTMLButtonElement>(
          `[data-testid="member-version-delete-btn-${publishedVersion.id}"]`,
        );
      const draftDeleteBtn = listCtx.container.querySelector<HTMLButtonElement>(
        `[data-testid="member-version-delete-btn-${draftVersion.id}"]`,
      );
      expect(publishedDeleteBtn?.disabled).toBe(true);
      expect(draftDeleteBtn?.disabled).toBe(false);
      expect(APP_VERSION_PUBLISHED_DELETE_TIP).toContain('请先下线');

      listCtx.container
        .querySelector<HTMLButtonElement>(
          `[data-testid="member-version-publish-btn-${draftVersion.id}"]`,
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/member/versions/${draftVersion.id}/status`,
          { status: 0 },
          { silentError: true },
        );
      });
      expect(confirmSpy).toHaveBeenCalled();

      // 切换前草稿行允许删除
      draftVersion.status = 1;
      draftDeleteBtn?.click();
      await vi.waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith(
          `/admin/ext/member/versions/${draftVersion.id}`,
          { silentError: true },
        );
      });
    } finally {
      listCtx.cleanup();
    }

    const modalCtx = await mountWithVben(MemberAppVersionFormModal, {
      props: {
        mode: 'create',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      setTextInputValue('member-version-name-input', '2.0.0');
      setTextInputValue('member-version-code-input', '200');
      setTextInputValue('member-version-min-code-input', '250');
      setTextInputValue(
        'member-version-url-input',
        'https://apps.example.com/solid-2.0.0.apk',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-version-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(postSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector('[data-testid="member-version-form-error"]')
          ?.textContent,
      ).toContain('不能大于');

      setTextInputValue('member-version-min-code-input', '180');
      setTextInputValue(
        'member-version-url-input',
        'http://insecure.example.com/solid-2.0.0.apk',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-version-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(postSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector('[data-testid="member-version-form-error"]')
          ?.textContent,
      ).toContain('白名单协议');

      setTextInputValue(
        'member-version-url-input',
        'market://details?id=com.example.solid',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="member-version-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          '/admin/ext/member/versions',
          expect.objectContaining({
            downloadUrl: 'market://details?id=com.example.solid',
            minSupportedCode: 180,
            platform: 'ANDROID',
            status: 1,
            versionCode: 200,
            versionName: '2.0.0',
          }),
          { silentError: true },
        );
      });
    } finally {
      modalCtx.cleanup();
    }
  });
});
