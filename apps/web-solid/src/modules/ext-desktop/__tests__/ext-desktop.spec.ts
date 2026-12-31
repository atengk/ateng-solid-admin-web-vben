import type { DesktopDeviceVO, DesktopReleaseVO } from '../api/desktop';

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

import DesktopDeviceActionModal from '../components/desktop-device-action-modal.vue';
import DesktopDeviceDetailDrawer from '../components/desktop-device-detail-drawer.vue';
import DesktopReleaseFormModal from '../components/desktop-release-form-modal.vue';
import {
  createDesktopDeviceColumns,
  createDesktopReleaseColumns,
  sumVisibleColumnWidths,
} from '../desktop-config';
import {
  canRevokeDeviceStatus,
  canTrustDeviceStatus,
  canWipeDeviceStatus,
  compareParsedSemVer,
  DESKTOP_DEVICE_TRUST_CONFIRM_TIP,
  DESKTOP_ERROR_CODES,
  DESKTOP_PERMS,
  DESKTOP_RELEASE_PUBLISHED_DELETE_TIP,
  formatDeviceOsSummary,
  formatReleasePlatformArch,
  isDesktopReleasePublishedDeleteError,
  normalizeDesktopDeviceSearchQuery,
  normalizeDesktopReleaseSearchQuery,
  parseSemVer,
  resolveDesktopChannelMeta,
  resolveDesktopOsMeta,
  resolveDesktopReleaseStatusMeta,
  resolveDesktopTrustStatusMeta,
  validateDesktopDownloadUrl,
  validateDeviceActionReason,
  validateEd25519Signature,
  validateMinSupportedVersion,
  validateSemVer,
} from '../desktop-helper';
import extDesktopDescriptor from '../index';
import ExtDesktopDevicesView from '../views/devices/index.vue';
import ExtDesktopReleasesView from '../views/releases/index.vue';

/**
 * VBen 端 `ext-desktop` 68000 桌面工作台双管理页（版本发布 68100、终端治理 68200）
 * 与零 `@atengk/*` 架构守卫单测（#419）。
 *
 * @author Ateng
 * @since 2026-12-30
 */

const ALL_DESKTOP_PERMS = Object.values(DESKTOP_PERMS);
const VALID_BASE64_SIGNATURE =
  'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIGVuY3J5cHRlZCBzZWNyZXQga2V5';

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['desktop'],
    nickname: '测试管理员',
    passwordNeedsChange: false,
    permissions: ALL_DESKTOP_PERMS,
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function createSampleReleaseRow(
  overrides: Partial<DesktopReleaseVO> = {},
): DesktopReleaseVO {
  return {
    arch: 'x86_64',
    channel: 'stable',
    createBy: 'superadmin',
    createTime: '2026-12-30 09:30:00',
    downloadUrl:
      'https://releases.example.com/desktop/1.2.0/solid-desktop-x64.msi.zip',
    id: '90071992547468101',
    minSupportedVersion: '1.0.0',
    publishTime: '2026-12-30 10:00:00',
    releaseNotes: '优化离线同步并加固远程擦除能力',
    remark: 'Windows 正式版',
    signature: VALID_BASE64_SIGNATURE,
    status: 0,
    target: 'windows',
    updateBy: 'superadmin',
    updateTime: '2026-12-30 10:00:00',
    version: '1.2.0',
    ...overrides,
  };
}

function createSampleDeviceRow(
  overrides: Partial<DesktopDeviceVO> = {},
): DesktopDeviceVO {
  return {
    appVersion: '1.2.0',
    arch: 'x86_64',
    channel: 'stable',
    createTime: '2026-12-01 09:00:00',
    currentDevice: false,
    deviceId: 'desktop-win-fp-9a8b7c6d5e4f3a2b1c',
    deviceName: 'ZHANGSAN-WORKSTATION',
    id: '90071992547468201',
    lastHeartbeatTime: '2026-12-30 11:20:00',
    lastIp: '10.20.30.40',
    osType: 'WINDOWS',
    osVersion: 'Windows 11 24H2',
    revokedBy: null,
    revokedTime: null,
    revokeReason: null,
    trustStatus: 'ACTIVE',
    updateTime: '2026-12-30 11:20:00',
    userId: '90071992547400088',
    username: 'zhangsan',
    wipedAt: null,
    wipeRequestedBy: null,
    wipeRequestedTime: null,
    ...overrides,
  };
}

function setFieldInputValue(testId: string, value: string): void {
  const el = document.body.querySelector<
    HTMLInputElement | HTMLTextAreaElement
  >(`[data-testid="${testId}"]`);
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
    namespace: `ext-desktop-${Date.now()}-${Math.random()}`,
  });
  await setupI18n(app);
  app.use(router);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  accessStore.setAccessCodes(options.permissions ?? ALL_DESKTOP_PERMS);
  accessStore.setAccessToken('valid-token');

  const authStore = useAuthStore();
  authStore.profile = createProfile({
    enabledExtensions: options.enabledExtensions ?? ['desktop'],
    permissions: options.permissions ?? ALL_DESKTOP_PERMS,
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
  };
}

describe('vben ext-desktop 68000 dual views, SemVer/HTTPS/Ed25519 validation & device governance (#419)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('registers desktop descriptor, resolves dynamic paths, enforces zero @atengk/* & 1440px column budgets, and validates helpers', () => {
    expect(extDesktopDescriptor.id).toBe('desktop');
    expect(
      normalizeViewComponentPath(
        '../modules/ext-desktop/views/releases/index.vue',
      ),
    ).toBe('/ext/desktop/releases/index.vue');
    expect(
      normalizeViewComponentPath(
        '../modules/ext-desktop/views/devices/index.vue',
      ),
    ).toBe('/ext/desktop/devices/index.vue');

    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      expect(content).not.toMatch(/@atengk\/|['"]ant-design-vue['"]/);
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/);
      expect(content).not.toMatch(/\bv-html\b|innerHTML/);
    }

    expect(
      sumVisibleColumnWidths(createDesktopReleaseColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createDesktopDeviceColumns()),
    ).toBeLessThanOrEqual(1146);

    const v120 = parseSemVer('1.2.0');
    const v1100 = parseSemVer('1.10.0');
    const v120Beta1 = parseSemVer('1.2.0-beta.1');
    const v120Beta2 = parseSemVer('1.2.0-beta.2');
    expect(v120).not.toBeNull();
    expect(v1100).not.toBeNull();
    expect(v120Beta1).not.toBeNull();
    expect(v120Beta2).not.toBeNull();
    if (!v120 || !v1100 || !v120Beta1 || !v120Beta2) {
      throw new Error('Expected valid SemVer fixtures');
    }
    expect(compareParsedSemVer(v1100, v120)).toBeGreaterThan(0);
    expect(compareParsedSemVer(v120, v120Beta2)).toBeGreaterThan(0);
    expect(compareParsedSemVer(v120Beta2, v120Beta1)).toBeGreaterThan(0);
    expect(validateSemVer('v1.2.0')).toContain('SemVer');
    expect(validateMinSupportedVersion('1.1.0', '1.2.0')).toBe('');
    expect(validateMinSupportedVersion('1.3.0', '1.2.0')).toContain('不能大于');
    expect(
      validateDesktopDownloadUrl('https://releases.example.com/app.dmg'),
    ).toBe('');
    expect(
      validateDesktopDownloadUrl('http://releases.example.com/app.dmg'),
    ).toContain('https://');
    expect(validateEd25519Signature(VALID_BASE64_SIGNATURE)).toBe('');
    expect(validateEd25519Signature('bad-base64!!!')).toContain('Base64');
    expect(validateDeviceActionReason('a'.repeat(256))).toContain('255');

    expect(
      normalizeDesktopReleaseSearchQuery({
        arch: 'AARCH64',
        channel: 'BETA',
        keyword: ' 1.2.0 ',
        status: '0',
        target: 'DARWIN',
      }),
    ).toEqual({
      arch: 'aarch64',
      channel: 'beta',
      keyword: '1.2.0',
      status: 0,
      target: 'darwin',
    });
    expect(
      normalizeDesktopDeviceSearchQuery({
        keyword: ' zhangsan ',
        osType: 'macos',
        trustStatus: 'wipe_pending',
      }),
    ).toEqual({
      keyword: 'zhangsan',
      osType: 'MACOS',
      trustStatus: 'WIPE_PENDING',
    });

    expect(resolveDesktopChannelMeta('stable').color).toBe('blue');
    expect(resolveDesktopChannelMeta('beta').color).toBe('orange');
    expect(resolveDesktopReleaseStatusMeta(0).label).toBe('已发布');
    expect(resolveDesktopReleaseStatusMeta(1).label).toBe('草稿/下线');
    expect(formatReleasePlatformArch('darwin', 'aarch64')).toBe(
      'macOS / aarch64',
    );
    expect(resolveDesktopOsMeta('LINUX').label).toBe('Linux');
    expect(formatDeviceOsSummary('WINDOWS', 'Windows 11', 'x86_64')).toBe(
      'Windows · Windows 11 · x86_64',
    );
    expect(resolveDesktopTrustStatusMeta('ACTIVE').color).toBe('success');
    expect(resolveDesktopTrustStatusMeta('REVOKED').color).toBe('warning');
    expect(resolveDesktopTrustStatusMeta('WIPE_PENDING').color).toBe('error');
    expect(resolveDesktopTrustStatusMeta('WIPED').color).toBe('default');
    expect(canRevokeDeviceStatus('ACTIVE')).toBe(true);
    expect(canRevokeDeviceStatus('REVOKED')).toBe(false);
    expect(canWipeDeviceStatus('REVOKED')).toBe(true);
    expect(canWipeDeviceStatus('WIPE_PENDING')).toBe(false);
    expect(canTrustDeviceStatus('WIPED')).toBe(true);
    expect(canTrustDeviceStatus('ACTIVE')).toBe(false);
    expect(
      isDesktopReleasePublishedDeleteError(
        new AdminApiError({
          code: DESKTOP_ERROR_CODES.RELEASE_PUBLISHED_CANNOT_DELETE,
          msg: '已发布禁删',
        }),
      ),
    ).toBe(true);
  });

  it('renders zero DOM and issues zero requests when desktop extension is disabled', async () => {
    const getSpy = vi.spyOn(requestClient, 'get').mockResolvedValue(null);

    const releasesCtx = await mountWithVben(ExtDesktopReleasesView, {
      enabledExtensions: [],
    });
    const devicesCtx = await mountWithVben(ExtDesktopDevicesView, {
      enabledExtensions: [],
    });
    try {
      await nextTick();
      expect(
        releasesCtx.container.querySelector(
          '[data-testid="ext-desktop-releases-page"]',
        ),
      ).toBeNull();
      expect(
        devicesCtx.container.querySelector(
          '[data-testid="ext-desktop-devices-page"]',
        ),
      ).toBeNull();
      expect(getSpy).not.toHaveBeenCalled();
    } finally {
      releasesCtx.cleanup();
      devicesCtx.cleanup();
    }
  });

  it('supports 68100 releases CRUD, SemVer/HTTPS/Base64 validation, publish toggle, published delete guard & edit null clearing', async () => {
    const publishedRelease = createSampleReleaseRow();
    const draftRelease = createSampleReleaseRow({
      arch: 'aarch64',
      channel: 'beta',
      downloadUrl:
        'https://releases.example.com/desktop/1.3.0-beta.1/app-darwin-arm64.tar.gz',
      id: '90071992547468102',
      minSupportedVersion: '1.1.0',
      publishTime: null,
      status: 1,
      target: 'darwin',
      version: '1.3.0-beta.1',
    });

    vi.spyOn(requestClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/ext/desktop/releases/page') {
        return createPageResult([publishedRelease, draftRelease], 2);
      }
      return draftRelease;
    });
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue(draftRelease);
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue({ ...draftRelease, status: 0 });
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

    const listCtx = await mountWithVben(ExtDesktopReleasesView);
    try {
      await vi.waitFor(() => {
        expect(
          listCtx.container.querySelector(
            `[data-testid="desktop-release-delete-btn-${publishedRelease.id}"]`,
          ),
        ).not.toBeNull();
      });

      const publishedDeleteBtn =
        listCtx.container.querySelector<HTMLButtonElement>(
          `[data-testid="desktop-release-delete-btn-${publishedRelease.id}"]`,
        );
      const draftDeleteBtn = listCtx.container.querySelector<HTMLButtonElement>(
        `[data-testid="desktop-release-delete-btn-${draftRelease.id}"]`,
      );
      expect(publishedDeleteBtn?.disabled).toBe(true);
      expect(draftDeleteBtn?.disabled).toBe(false);
      expect(DESKTOP_RELEASE_PUBLISHED_DELETE_TIP).toContain('请先下线');

      listCtx.container
        .querySelector<HTMLButtonElement>(
          `[data-testid="desktop-release-publish-btn-${draftRelease.id}"]`,
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/releases/${draftRelease.id}/status`,
          { status: 0 },
          { silentError: true },
        );
      });
      expect(confirmSpy).toHaveBeenCalled();

      draftRelease.status = 1;
      draftDeleteBtn?.click();
      await vi.waitFor(() => {
        expect(deleteSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/releases/${draftRelease.id}`,
          { silentError: true },
        );
      });
    } finally {
      listCtx.cleanup();
    }

    // 新增弹窗校验 + 合法创建
    const createModalCtx = await mountWithVben(DesktopReleaseFormModal, {
      props: {
        mode: 'create',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      setFieldInputValue('desktop-release-version-input', '1.4.0');
      setFieldInputValue('desktop-release-min-version-input', '1.5.0');
      setFieldInputValue(
        'desktop-release-url-input',
        'https://releases.example.com/desktop/1.4.0/app.msi.zip',
      );
      setFieldInputValue(
        'desktop-release-signature-input',
        VALID_BASE64_SIGNATURE,
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-release-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(postSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector(
          '[data-testid="desktop-release-form-error"]',
        )?.textContent,
      ).toContain('不能大于');

      setFieldInputValue('desktop-release-min-version-input', '1.2.0');
      setFieldInputValue(
        'desktop-release-url-input',
        'http://releases.example.com/insecure.zip',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-release-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(postSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector(
          '[data-testid="desktop-release-form-error"]',
        )?.textContent,
      ).toContain('https://');

      setFieldInputValue(
        'desktop-release-url-input',
        'https://releases.example.com/desktop/1.4.0/app.msi.zip',
      );
      setFieldInputValue('desktop-release-signature-input', 'invalid!!!');
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-release-submit-btn"]',
        )
        ?.click();
      await nextTick();
      expect(postSpy).not.toHaveBeenCalled();
      expect(
        document.body.querySelector(
          '[data-testid="desktop-release-form-error"]',
        )?.textContent,
      ).toContain('Base64');

      setFieldInputValue(
        'desktop-release-signature-input',
        VALID_BASE64_SIGNATURE,
      );
      setFieldInputValue('desktop-release-notes-input', '修复桌面同步竞态');
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-release-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          '/admin/ext/desktop/releases',
          expect.objectContaining({
            arch: 'x86_64',
            channel: 'stable',
            downloadUrl:
              'https://releases.example.com/desktop/1.4.0/app.msi.zip',
            minSupportedVersion: '1.2.0',
            releaseNotes: '修复桌面同步竞态',
            remark: null,
            signature: VALID_BASE64_SIGNATURE,
            status: 1,
            target: 'windows',
            version: '1.4.0',
          }),
          { silentError: true },
        );
      });
    } finally {
      createModalCtx.cleanup();
    }

    // 编辑弹窗清空可选字段时规范提交 null
    putSpy.mockClear();
    const editModalCtx = await mountWithVben(DesktopReleaseFormModal, {
      props: {
        mode: 'edit',
        open: true,
        releaseId: draftRelease.id,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        const versionEl = document.body.querySelector<HTMLInputElement>(
          '[data-testid="desktop-release-version-input"]',
        );
        expect(versionEl?.value).toBe('1.3.0-beta.1');
      });
      setFieldInputValue('desktop-release-min-version-input', '');
      setFieldInputValue('desktop-release-notes-input', '');
      setFieldInputValue('desktop-release-remark-input', '');
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-release-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/releases/${draftRelease.id}`,
          expect.objectContaining({
            minSupportedVersion: null,
            releaseNotes: null,
            remark: null,
          }),
          { silentError: true },
        );
      });
    } finally {
      editModalCtx.cleanup();
    }

    // 仅 release:list 权限时隐藏新增与行写操作按钮
    const readonlyCtx = await mountWithVben(ExtDesktopReleasesView, {
      permissions: [DESKTOP_PERMS.RELEASE_LIST],
    });
    try {
      await vi.waitFor(() => {
        expect(readonlyCtx.container.textContent).toContain('1.2.0');
      });
      expect(
        readonlyCtx.container.querySelector(
          '[data-testid="desktop-release-add-btn"]',
        ),
      ).toBeNull();
      expect(
        readonlyCtx.container.querySelector(
          `[data-testid="desktop-release-edit-btn-${publishedRelease.id}"]`,
        ),
      ).toBeNull();
      expect(
        readonlyCtx.container.querySelector(
          `[data-testid="desktop-release-publish-btn-${publishedRelease.id}"]`,
        ),
      ).toBeNull();
      expect(
        readonlyCtx.container.querySelector(
          `[data-testid="desktop-release-delete-btn-${publishedRelease.id}"]`,
        ),
      ).toBeNull();
    } finally {
      readonlyCtx.cleanup();
    }
  });

  it('supports 68200 devices 4-state badges, deviceId copy, dynamic actions, revoke/wipe modals, trust confirm & audit drawer', async () => {
    const activeDevice = createSampleDeviceRow();
    const revokedDevice = createSampleDeviceRow({
      arch: 'aarch64',
      deviceId: 'desktop-mac-fp-2222333344445555',
      deviceName: 'LISI-MACBOOK-PRO',
      id: '90071992547468202',
      osType: 'MACOS',
      osVersion: 'macOS 15.2',
      revokedBy: 'superadmin',
      revokedTime: '2026-12-30 10:15:00',
      revokeReason: '账号异地登录临时冻结',
      trustStatus: 'REVOKED',
      username: 'lisi',
    });
    const wipePendingDevice = createSampleDeviceRow({
      deviceId: 'desktop-linux-fp-6666777788889999',
      deviceName: 'WANGWU-UBUNTU',
      id: '90071992547468203',
      osType: 'LINUX',
      osVersion: 'Ubuntu 24.04',
      revokeReason: '员工设备遗失',
      trustStatus: 'WIPE_PENDING',
      username: 'wangwu',
      wipeRequestedBy: 'superadmin',
      wipeRequestedTime: '2026-12-30 10:30:00',
    });
    const wipedDevice = createSampleDeviceRow({
      deviceId: 'desktop-win-fp-aaaabbbbccccdddd',
      deviceName: 'ZHAOLIU-THINKPAD',
      id: '90071992547468204',
      revokedBy: 'superadmin',
      revokedTime: '2026-12-29 18:00:00',
      revokeReason: '离职安全清库',
      trustStatus: 'WIPED',
      username: 'zhaoliu',
      wipedAt: '2026-12-29 18:06:12',
      wipeRequestedBy: 'superadmin',
      wipeRequestedTime: '2026-12-29 18:05:00',
    });

    vi.spyOn(requestClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/admin/ext/desktop/devices/page') {
        return createPageResult(
          [activeDevice, revokedDevice, wipePendingDevice, wipedDevice],
          4,
        );
      }
      return wipedDevice;
    });
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue(revokedDevice);
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue({ ...revokedDevice, trustStatus: 'ACTIVE' });
    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((options) => {
        if (typeof options.onOk === 'function') {
          void options.onOk();
        }
        return { destroy: () => undefined, update: () => undefined };
      });
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const listCtx = await mountWithVben(ExtDesktopDevicesView);
    try {
      await vi.waitFor(() => {
        expect(
          listCtx.container.querySelector(
            `[data-testid="desktop-device-status-tag-${wipedDevice.id}"]`,
          ),
        ).not.toBeNull();
      });

      expect(
        listCtx.container
          .querySelector(
            `[data-testid="desktop-device-status-tag-${activeDevice.id}"]`,
          )
          ?.textContent?.trim(),
      ).toBe('正常受信任');
      expect(
        listCtx.container
          .querySelector(
            `[data-testid="desktop-device-status-tag-${revokedDevice.id}"]`,
          )
          ?.textContent?.trim(),
      ).toBe('已吊销');
      expect(
        listCtx.container
          .querySelector(
            `[data-testid="desktop-device-status-tag-${wipePendingDevice.id}"]`,
          )
          ?.textContent?.trim(),
      ).toBe('待远程擦除');
      expect(
        listCtx.container
          .querySelector(
            `[data-testid="desktop-device-status-tag-${wipedDevice.id}"]`,
          )
          ?.textContent?.trim(),
      ).toBe('已擦除');

      // 行操作按 4 态动态显隐
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-revoke-btn-${activeDevice.id}"]`,
        ),
      ).not.toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-wipe-btn-${activeDevice.id}"]`,
        ),
      ).not.toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-trust-btn-${activeDevice.id}"]`,
        ),
      ).toBeNull();

      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-revoke-btn-${revokedDevice.id}"]`,
        ),
      ).toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-wipe-btn-${revokedDevice.id}"]`,
        ),
      ).not.toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-trust-btn-${revokedDevice.id}"]`,
        ),
      ).not.toBeNull();

      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-revoke-btn-${wipePendingDevice.id}"]`,
        ),
      ).toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-wipe-btn-${wipePendingDevice.id}"]`,
        ),
      ).toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-trust-btn-${wipePendingDevice.id}"]`,
        ),
      ).toBeNull();

      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-trust-btn-${wipedDevice.id}"]`,
        ),
      ).not.toBeNull();
      expect(
        listCtx.container.querySelector(
          `[data-testid="desktop-device-wipe-btn-${wipedDevice.id}"]`,
        ),
      ).toBeNull();

      // 一键复制 deviceId
      listCtx.container
        .querySelector<HTMLButtonElement>(
          `[data-testid="desktop-device-copy-btn-${activeDevice.id}"]`,
        )
        ?.click();
      await vi.waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith(activeDevice.deviceId);
      });

      // 恢复信任确认含强制密钥轮换提示
      listCtx.container
        .querySelector<HTMLButtonElement>(
          `[data-testid="desktop-device-trust-btn-${revokedDevice.id}"]`,
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/devices/${revokedDevice.id}/trust`,
          undefined,
          { silentError: true },
        );
      });
      expect(confirmSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.stringContaining(DESKTOP_DEVICE_TRUST_CONFIRM_TIP),
          title: '恢复终端信任确认',
        }),
      );
    } finally {
      listCtx.cleanup();
    }

    // 仅吊销弹窗提交原因调用 POST /revoke
    const revokeModalCtx = await mountWithVben(DesktopDeviceActionModal, {
      props: {
        device: activeDevice,
        mode: 'revoke',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      expect(
        document.body.querySelector(
          '[data-testid="desktop-device-revoke-alert"]',
        ),
      ).not.toBeNull();
      setFieldInputValue(
        'desktop-device-action-reason-input',
        '异常 IP 临时吊销',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-device-action-confirm-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/devices/${activeDevice.id}/revoke`,
          { reason: '异常 IP 临时吊销' },
          { silentError: true },
        );
      });
    } finally {
      revokeModalCtx.cleanup();
    }

    // 高危远程擦除弹窗提交原因调用 POST /wipe
    postSpy.mockClear();
    const wipeModalCtx = await mountWithVben(DesktopDeviceActionModal, {
      props: {
        device: revokedDevice,
        mode: 'wipe',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      expect(
        document.body.querySelector(
          '[data-testid="desktop-device-wipe-alert"]',
        ),
      ).not.toBeNull();
      setFieldInputValue(
        'desktop-device-action-reason-input',
        '设备遗失确认远程清库',
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="desktop-device-action-confirm-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          `/admin/ext/desktop/devices/${revokedDevice.id}/wipe`,
          { reason: '设备遗失确认远程清库' },
          { silentError: true },
        );
      });
    } finally {
      wipeModalCtx.cleanup();
    }

    // 详情抽屉完整回显审计轨迹与 wipedAt 回执时间
    const drawerCtx = await mountWithVben(DesktopDeviceDetailDrawer, {
      props: {
        deviceId: wipedDevice.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="desktop-device-detail-wiped-at"]',
          )?.textContent,
        ).toContain('2026-12-29 18:06:12');
      });
      expect(
        document.body.querySelector(
          '[data-testid="desktop-device-detail-fingerprint"]',
        )?.textContent,
      ).toContain(wipedDevice.deviceId);
      expect(
        document.body.querySelector(
          '[data-testid="desktop-device-detail-reason"]',
        )?.textContent,
      ).toContain('离职安全清库');
      expect(
        document.body.querySelector(
          '[data-testid="desktop-device-audit-descriptions"]',
        )?.textContent,
      ).toContain('2026-12-29 18:05:00');
    } finally {
      drawerCtx.cleanup();
    }
  });
});
