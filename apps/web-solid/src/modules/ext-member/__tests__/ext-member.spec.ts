import type {
  MemberAdminDetailVO,
  MemberAdminPageItemVO,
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
import MemberClientFormDrawer from '../components/member-client-form-drawer.vue';
import MemberClientQrcodeModal from '../components/member-client-qrcode-modal.vue';
import MemberUserDetailDrawer from '../components/member-user-detail-drawer.vue';
import extMemberDescriptor from '../index';
import {
  createMemberClientColumns,
  createMemberUserColumns,
  sumVisibleColumnWidths,
} from '../member-config';
import {
  buildQrCodeFilename,
  CLIENT_DELETE_BOUND_ALERT,
  EXACT_PHONE_HINT,
  formatMemberPhoneDisplay,
  isClientHasIdentitiesError,
  isPlatformTenantWorkspace,
  MEMBER_DISABLE_CONFIRM_TIP,
  MEMBER_ERROR_CODES,
  MEMBER_PERMS,
  normalizeMemberUserSearchQuery,
  resolveGenderLabel,
  resolveRegisterChannelMeta,
  validateOptionalPublicConfigJson,
  validateQrCodeScene,
} from '../member-helper';
import ExtMemberClientsView from '../views/clients/index.vue';
import ExtMemberUsersView from '../views/users/index.vue';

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

    expect(
      sumVisibleColumnWidths(createMemberUserColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMemberClientColumns()),
    ).toBeLessThanOrEqual(1146);

    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(9);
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

  it('renders 66100 member detail drawer plaintext phone, read-only identities & edit form with permission gating', async () => {
    const detail = createSampleMemberDetail();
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
      expect(
        document.body.querySelector('[data-testid="member-identities-table"]')
          ?.textContent,
      ).toContain('openid_demo_001');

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

  it('enforces 66200 client masked drawer, platformShared tenant gating, 127010 alert & Blob QR preview cleanup', async () => {
    const clientRow = createSampleClientRow();
    vi.spyOn(requestClient, 'get').mockResolvedValue(clientRow);
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(clientRow);
    vi.spyOn(Modal, 'warning').mockImplementation((() => undefined) as never);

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

    // 2. 商家租户 '1001'：严禁渲染 platformShared 开关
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
    } finally {
      merchantCtx.cleanup();
    }

    // 3. 小程序码弹窗：PNG 预览、Blob JSON 错误阻断与卸载释放 ObjectURL
    const createUrlMock = vi.fn(() => 'blob:vben-qrcode-preview');
    const revokeUrlMock = vi.fn();
    URL.createObjectURL = createUrlMock;
    URL.revokeObjectURL = revokeUrlMock;

    const postSpy = vi
      .spyOn(requestClient, 'post')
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
});
