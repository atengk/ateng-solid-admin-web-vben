import type {
  CreateTenantVO,
  OptionItem,
  PageResult,
  TenantCreateRequest,
  TenantOptionVO,
  TenantPackageOptionVO,
  TenantQuery,
  TenantUpdateRequest,
  TenantVO,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { INIT_PASSWORD_CONFIG_KEY } from '#/api';
import { setupI18n } from '#/locales';
import { useAuthSessionStore, useTenantStore } from '#/store';
import { clearDictCache, registerSolidIcons } from '#/utils';

import SysTenantView from '../index.vue';
import {
  buildSelectablePackageOptions,
  buildTenantCreatePayload,
  buildTenantInitCopyText,
  buildTenantUpdatePayload,
  formatTenantQuotaSummary,
  generateRandomTenantCode,
  isProtectedPlatformTenant,
  resolveTenantExpireStatus,
} from '../tenant-helper';

const tenantViewApiMocks = vi.hoisted(() => ({
  createTenantApi:
    vi.fn<(data: TenantCreateRequest) => Promise<CreateTenantVO>>(),
  deleteTenantsApi: vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getConfigByKeyApi: vi.fn<(key: string) => Promise<null | string>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getTenantDetailApi: vi.fn<(id: string) => Promise<TenantVO>>(),
  getTenantOptionsApi: vi.fn<() => Promise<TenantOptionVO[]>>(),
  getTenantPackageOptionsApi: vi.fn<() => Promise<TenantPackageOptionVO[]>>(),
  getTenantPageApi:
    vi.fn<(params?: TenantQuery) => Promise<PageResult<TenantVO>>>(),
  updateTenantApi: vi.fn<(data: TenantUpdateRequest) => Promise<void>>(),
  updateTenantStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createTenantApi: tenantViewApiMocks.createTenantApi,
    deleteTenantsApi: tenantViewApiMocks.deleteTenantsApi,
    getConfigByKeyApi: tenantViewApiMocks.getConfigByKeyApi,
    getEnumByNameApi: tenantViewApiMocks.getEnumByNameApi,
    getEnumsBatchApi: tenantViewApiMocks.getEnumsBatchApi,
    getTenantDetailApi: tenantViewApiMocks.getTenantDetailApi,
    getTenantOptionsApi: tenantViewApiMocks.getTenantOptionsApi,
    getTenantPackageOptionsApi: tenantViewApiMocks.getTenantPackageOptionsApi,
    getTenantPageApi: tenantViewApiMocks.getTenantPageApi,
    updateTenantApi: tenantViewApiMocks.updateTenantApi,
    updateTenantStatusApi: tenantViewApiMocks.updateTenantStatusApi,
  };
});

function createSampleTenants(): TenantVO[] {
  return [
    {
      accountCount: -1,
      createTime: '2026-11-30 08:00:00',
      expireTime: null,
      expired: false,
      id: '0',
      packageDisabled: false,
      packageId: null,
      packageName: null,
      platformDefault: true,
      remark: '平台内置默认租户',
      status: 0,
      tenantCode: '000000',
      tenantName: '平台默认租户',
      usedAccountCount: 2,
    },
    {
      accountCount: 10,
      createTime: '2026-11-30 09:00:00',
      expireTime: '2099-12-31 23:59:59',
      expired: false,
      id: '1001',
      packageDisabled: false,
      packageId: '501',
      packageName: '企业标准版',
      platformDefault: false,
      remark: '华东核心客户',
      status: 0,
      tenantCode: '100002',
      tenantName: '华东示例租户',
      usedAccountCount: 10,
    },
  ];
}

async function mountTenantPage(options: {
  activeTenantId?: string;
  permissions?: string[];
  roles?: string[];
  tenantEnabled?: boolean;
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysTenantView) });
  await initStores(app, { namespace: `tenant-view-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const sessionStore = useAuthSessionStore();
  const tenantStore = useTenantStore();

  accessStore.setAccessCodes(options.permissions ?? []);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'PlatformAdmin',
    roles: options.roles ?? [],
    userId: '1',
    username: 'admin',
  });

  const activeTenantId = options.activeTenantId ?? '0';
  sessionStore.setTenantEnabled(options.tenantEnabled ?? true);
  if (typeof localStorage !== 'undefined') {
    if (options.tenantEnabled !== false && activeTenantId !== '0') {
      localStorage.setItem('solid-vben-active-tenant-id', activeTenantId);
    } else {
      localStorage.removeItem('solid-vben-active-tenant-id');
    }
  }
  tenantStore.initForUser({
    nickname: 'PlatformAdmin',
    passwordNeedsChange: false,
    permissions: options.permissions ?? [],
    roles: options.roles ?? [],
    tenantEnabled: options.tenantEnabled ?? true,
    tenantId: activeTenantId,
    tenantName: activeTenantId === '0' ? '平台默认租户' : '观察租户',
    userId: '1',
    username: 'admin',
  });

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

function setFieldInput(root: ParentNode, testId: string, value: string): void {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Missing element [data-testid="${testId}"]`);
  }
  const input =
    host instanceof HTMLInputElement || host instanceof HTMLTextAreaElement
      ? host
      : host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          'input, textarea',
        );
  if (!input) {
    throw new Error(`Missing input/textarea inside [data-testid="${testId}"]`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('/system/tenant multi-tenant governance, init credentials & switcher sync', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'error').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.error>,
    );
    vi.spyOn(message, 'warning').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.warning>,
    );
    tenantViewApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
    });
    tenantViewApiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
    tenantViewApiMocks.getTenantPackageOptionsApi.mockResolvedValue([
      { id: '501', packageName: '企业标准版' },
    ]);
    tenantViewApiMocks.getTenantOptionsApi.mockResolvedValue([
      { id: '1001', tenantCode: '100002', tenantName: '华东示例租户' },
    ]);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('tenant-helper handles platform-0 protection, random code, quota/expire states, disabled package fallback, and payload narrowing', () => {
    expect(
      isProtectedPlatformTenant({
        id: '0',
        platformDefault: false,
        tenantCode: 'other',
      }),
    ).toBe(true);
    expect(
      isProtectedPlatformTenant({
        id: '1001',
        platformDefault: false,
        tenantCode: '100002',
      }),
    ).toBe(false);

    const generated = generateRandomTenantCode();
    expect(generated).toMatch(/^\d{6}$/);
    expect(generated).not.toBe('000000');

    expect(formatTenantQuotaSummary(2, -1)).toEqual({
      full: false,
      text: '2 / 不限',
      unlimited: true,
    });
    expect(formatTenantQuotaSummary(10, 10)).toEqual({
      full: true,
      text: '10 / 10',
      unlimited: false,
    });

    const now = new Date('2026-11-30T09:00:00');
    expect(resolveTenantExpireStatus(null, now, false)).toBe('permanent');
    expect(resolveTenantExpireStatus('2026-11-29 09:00:00', now, false)).toBe(
      'expired',
    );
    expect(resolveTenantExpireStatus('2026-12-03 09:00:00', now, false)).toBe(
      'expiring',
    );
    expect(resolveTenantExpireStatus('2027-06-01 09:00:00', now, false)).toBe(
      'normal',
    );

    const pkgOpts = buildSelectablePackageOptions(
      [{ id: '501', packageName: '企业标准版' }],
      { packageId: '599', packageName: '已下线旧套餐' },
    );
    expect(pkgOpts.find((p) => p.id === '599')).toMatchObject({
      disabled: true,
      packageName: '已下线旧套餐 (已停用)',
      status: 1,
    });

    expect(
      buildTenantUpdatePayload(
        {
          accountCount: 10,
          expireTime: '',
          id: '0',
          packageId: '501',
          permanentExpire: true,
          remark: ' 平台总控 ',
          status: 1,
          tenantCode: '000000',
          tenantName: ' 平台默认租户新名 ',
          unlimitedAccount: true,
        },
        true,
      ),
    ).toEqual({
      id: '0',
      remark: '平台总控',
      tenantName: '平台默认租户新名',
    });

    const createPayload = buildTenantCreatePayload({
      accountCount: 20,
      adminPassword: 'InitPwd!123',
      adminUsername: 'hz_admin',
      expireTime: '',
      packageId: '501',
      permanentExpire: true,
      remark: '',
      status: 0,
      tenantCode: '200001',
      tenantName: '华中示例租户',
      unlimitedAccount: true,
    });
    expect(createPayload).toMatchObject({
      accountCount: -1,
      adminUsername: 'hz_admin',
      expireTime: null,
      packageId: '501',
      tenantCode: '200001',
    });

    const copyText = buildTenantInitCopyText({
      adminUsername: 'hz_admin',
      tenantCode: '200001',
      tenantId: '1002',
      tenantName: '华中示例租户',
    });
    expect(copyText).toContain('200001');
    expect(copyText).toContain('hz_admin');
    expect(copyText).not.toContain('InitPwd!123');
  });

  it('protects platform tenant 0 rows, blocks observing tenants and multi-tenant disabled states', async () => {
    tenantViewApiMocks.getTenantPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleTenants(),
      size: 10,
      total: 2,
    });

    const observingHarness = await mountTenantPage({
      activeTenantId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
    });
    try {
      await vi.waitFor(() => {
        expect(
          observingHarness.container.querySelector(
            '[data-testid="tenant-platform-guard"]',
          ),
        ).not.toBeNull();
      });
      expect(
        observingHarness.container.querySelector(
          '[data-testid="tenant-add-btn"]',
        ),
      ).toBeNull();
    } finally {
      observingHarness.cleanup();
    }

    const platformHarness = await mountTenantPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
    });
    try {
      await vi.waitFor(() => {
        expect(platformHarness.container.textContent).toContain('平台默认租户');
        expect(platformHarness.container.textContent).toContain('10 / 10');
        expect(platformHarness.container.textContent).toContain('已满额');
      });

      const switch0 = platformHarness.container.querySelector(
        '[data-testid="tenant-status-switch-0"]',
      ) as HTMLButtonElement;
      const delete0 = platformHarness.container.querySelector(
        '[data-testid="tenant-delete-btn-0"]',
      ) as HTMLButtonElement;
      const delete1001 = platformHarness.container.querySelector(
        '[data-testid="tenant-delete-btn-1001"]',
      ) as HTMLButtonElement;
      expect(switch0.disabled).toBe(true);
      expect(delete0.disabled).toBe(true);
      expect(delete1001.disabled).toBe(false);
    } finally {
      platformHarness.cleanup();
    }
  });

  it('creates tenant with initPassword policy, displays init credentials with copy action, syncs topbar switcher, and handles status/delete', async () => {
    tenantViewApiMocks.getTenantPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleTenants(),
      size: 10,
      total: 2,
    });
    tenantViewApiMocks.getConfigByKeyApi.mockResolvedValue('InitPwd!123');
    tenantViewApiMocks.createTenantApi.mockResolvedValue({
      adminUsername: 'hn_admin',
      tenantCode: '300001',
      tenantId: '1002',
      tenantName: '华南示例租户',
    });
    tenantViewApiMocks.getTenantOptionsApi
      .mockResolvedValueOnce([
        { id: '1001', tenantCode: '100002', tenantName: '华东示例租户' },
        { id: '1002', tenantCode: '300001', tenantName: '华南示例租户' },
      ])
      .mockResolvedValue([
        { id: '1001', tenantCode: '100002', tenantName: '华东示例租户' },
      ]);
    const [firstSampleTenant] = createSampleTenants();
    if (!firstSampleTenant) {
      throw new Error('Missing sample tenant');
    }
    tenantViewApiMocks.getTenantDetailApi.mockResolvedValue(firstSampleTenant);
    tenantViewApiMocks.updateTenantApi.mockResolvedValue(undefined);
    tenantViewApiMocks.updateTenantStatusApi.mockResolvedValue(undefined);
    tenantViewApiMocks.deleteTenantsApi.mockResolvedValue(undefined);

    const writeTextSpy = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });
    vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container, tenantStore } = await mountTenantPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('华东示例租户');
      });

      // 1. 新增租户：读取 initPassword、生成编码、提交建档并弹出凭据回显弹窗 + 刷新顶栏选项
      const addBtn = container.querySelector(
        '[data-testid="tenant-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(
        () => {
          expect(tenantViewApiMocks.getConfigByKeyApi).toHaveBeenCalledWith(
            INIT_PASSWORD_CONFIG_KEY,
          );
          expect(
            document.body.querySelector('[data-testid="tenant-form-drawer"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      const adminLabel = [
        ...document.body.querySelectorAll(
          '[data-testid="tenant-form-drawer"] [data-slot="form-label"]',
        ),
      ].find((el) => el.textContent?.includes('管理员账号')) as
        | HTMLElement
        | undefined;
      expect(adminLabel).toBeDefined();
      expect(adminLabel?.style.width).toBe('108px');
      expect(adminLabel?.classList.contains('gap-0')).toBe(true);

      setFieldInput(document.body, 'tenant-form-code', '300001');
      setFieldInput(document.body, 'tenant-form-name', '华南示例租户');
      setFieldInput(document.body, 'tenant-form-admin-username', 'hn_admin');

      const unlimitedCheckbox = document.body.querySelector(
        '[data-testid="tenant-form-unlimited-account"]',
      ) as HTMLElement;
      const unlimitedInput =
        unlimitedCheckbox.querySelector('input') ?? unlimitedCheckbox;
      unlimitedInput.click();

      const permanentCheckbox = document.body.querySelector(
        '[data-testid="tenant-form-permanent-expire"]',
      ) as HTMLElement;
      const permanentInput =
        permanentCheckbox.querySelector('input') ?? permanentCheckbox;
      permanentInput.click();

      // 选中可用套餐 501
      const pkgSelect = document.body.querySelector(
        '[data-testid="tenant-form-package"]',
      ) as HTMLElement;
      expect(pkgSelect).not.toBeNull();
      const pkgSelector =
        pkgSelect.querySelector<HTMLElement>('.ant-select-selector') ??
        pkgSelect;
      pkgSelector.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await vi.waitFor(() => {
        const option = document.body.querySelector(
          '.ant-select-item-option',
        ) as HTMLElement | null;
        expect(option).not.toBeNull();
        option?.click();
      });

      await nextTick();
      const createConfirmBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((b) => b.textContent?.includes('创建租户')) as HTMLButtonElement;
      createConfirmBtn.click();

      await vi.waitFor(() => {
        expect(tenantViewApiMocks.createTenantApi).toHaveBeenCalledWith(
          expect.objectContaining({
            accountCount: -1,
            adminPassword: 'InitPwd!123',
            adminUsername: 'hn_admin',
            expireTime: null,
            packageId: '501',
            tenantCode: '300001',
            tenantName: '华南示例租户',
          }),
          { silentError: true },
        );
        const credModal = document.body.querySelector(
          '[data-testid="tenant-init-credential-modal"]',
        );
        expect(credModal).not.toBeNull();
        expect(credModal?.textContent).toContain('300001');
        expect(credModal?.textContent).toContain('hn_admin');
        expect(tenantStore.tenantOptions.some((o) => o.id === '1002')).toBe(
          true,
        );
      });

      const copyBtn = document.body.querySelector(
        '[data-testid="tenant-init-copy-btn"]',
      ) as HTMLButtonElement;
      copyBtn.click();
      await vi.waitFor(() => {
        expect(writeTextSpy).toHaveBeenCalledWith(
          expect.stringContaining('hn_admin'),
        );
      });

      const doneCredBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.replaceAll(/\s+/g, '') === '完成',
      ) as HTMLButtonElement;
      doneCredBtn?.click();

      // 2. 编辑 0 号平台默认租户仅提交 id/tenantName/remark
      const edit0Btn = container.querySelector(
        '[data-testid="tenant-edit-btn-0"]',
      ) as HTMLButtonElement;
      edit0Btn.click();

      await vi.waitFor(
        () => {
          expect(tenantViewApiMocks.getTenantDetailApi).toHaveBeenCalledWith(
            '0',
          );
          expect(
            document.body.querySelector('[data-testid="tenant-zero-banner"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      const saveEditBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存租户'),
      ) as HTMLButtonElement;
      saveEditBtn.click();
      await vi.waitFor(() => {
        expect(tenantViewApiMocks.updateTenantApi).toHaveBeenCalledWith(
          {
            id: '0',
            remark: '平台内置默认租户',
            tenantName: '平台默认租户',
          },
          { silentError: true },
        );
      });

      // 3. 状态停用与删除均触发顶栏租户选项实时刷新
      const status1001 = container.querySelector(
        '[data-testid="tenant-status-switch-1001"]',
      ) as HTMLButtonElement;
      status1001.click();
      await vi.waitFor(() => {
        expect(tenantViewApiMocks.updateTenantStatusApi).toHaveBeenCalledWith(
          '1001',
          1,
        );
      });

      const delete1001 = container.querySelector(
        '[data-testid="tenant-delete-btn-1001"]',
      ) as HTMLButtonElement;
      delete1001.click();
      await vi.waitFor(() => {
        expect(tenantViewApiMocks.deleteTenantsApi).toHaveBeenCalledWith(
          '1001',
        );
        expect(tenantViewApiMocks.getTenantOptionsApi).toHaveBeenCalledTimes(4);
      });
    } finally {
      cleanup();
    }
  }, 15_000);
});
