import type {
  MenuQuery,
  MenuTreeVO,
  OptionItem,
  PageResult,
  TenantPackageDetailVO,
  TenantPackageQuery,
  TenantPackageSaveRequest,
  TenantPackageShrinkPreviewRequest,
  TenantPackageShrinkPreviewVO,
  TenantPackageVO,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { setupI18n } from '#/locales';
import { useAuthSessionStore, useTenantStore } from '#/store';
import { clearDictCache, registerSolidIcons } from '#/utils';

import SysTenantPackageView from '../index.vue';
import {
  buildTenantPackageSavePayload,
  filterPackageAssignableMenus,
  hasRemovedMenuIds,
} from '../tenant-package-helper';

const pkgApiMocks = vi.hoisted(() => ({
  createTenantPackageApi:
    vi.fn<(data: TenantPackageSaveRequest) => Promise<string>>(),
  deleteTenantPackagesApi:
    vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getMenuTreeApi: vi.fn<(params?: MenuQuery) => Promise<MenuTreeVO[]>>(),
  getTenantPackageDetailApi:
    vi.fn<(id: string) => Promise<TenantPackageDetailVO>>(),
  getTenantPackagePageApi:
    vi.fn<
      (params?: TenantPackageQuery) => Promise<PageResult<TenantPackageVO>>
    >(),
  previewPackageShrinkApi:
    vi.fn<
      (
        data: TenantPackageShrinkPreviewRequest,
      ) => Promise<TenantPackageShrinkPreviewVO>
    >(),
  updateTenantPackageApi:
    vi.fn<(data: TenantPackageSaveRequest) => Promise<void>>(),
  updateTenantPackageStatusApi:
    vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createTenantPackageApi: pkgApiMocks.createTenantPackageApi,
    deleteTenantPackagesApi: pkgApiMocks.deleteTenantPackagesApi,
    getEnumByNameApi: pkgApiMocks.getEnumByNameApi,
    getEnumsBatchApi: pkgApiMocks.getEnumsBatchApi,
    getMenuTreeApi: pkgApiMocks.getMenuTreeApi,
    getTenantPackageDetailApi: pkgApiMocks.getTenantPackageDetailApi,
    getTenantPackagePageApi: pkgApiMocks.getTenantPackagePageApi,
    previewPackageShrinkApi: pkgApiMocks.previewPackageShrinkApi,
    updateTenantPackageApi: pkgApiMocks.updateTenantPackageApi,
    updateTenantPackageStatusApi: pkgApiMocks.updateTenantPackageStatusApi,
  };
});

function createRawMenuTreeWithPlatformNodes(): MenuTreeVO[] {
  return [
    {
      children: [
        {
          children: [],
          component: 'system/user/index',
          createTime: '2026-11-30 09:00:00',
          icon: 'User',
          id: '1100',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysUser',
          parentId: '1000',
          path: '/system/user',
          perms: 'system:user:list',
          platformOnly: false,
          redirect: null,
          sort: 1,
          status: 0,
          title: '用户管理',
          visible: 0,
        },
        {
          children: [],
          component: 'system/post/index',
          createTime: '2026-11-30 09:00:00',
          icon: 'Postcard',
          id: '1200',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysPost',
          parentId: '1000',
          path: '/system/post',
          perms: 'system:post:list',
          platformOnly: false,
          redirect: null,
          sort: 2,
          status: 0,
          title: '岗位管理',
          visible: 0,
        },
        {
          children: [],
          component: 'system/tenant/index',
          createTime: '2026-11-30 09:00:00',
          icon: 'Suitcase',
          id: '3100',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysTenant',
          parentId: '1000',
          path: '/system/tenant',
          perms: 'system:tenant:list',
          platformOnly: true,
          redirect: null,
          sort: 3,
          status: 0,
          title: '租户管理',
          visible: 0,
        },
        {
          children: [],
          component: 'system/legacy/index',
          createTime: '2026-11-30 09:00:00',
          icon: 'Tools',
          id: '3200',
          isExternal: false,
          keepAlive: false,
          menuType: 'C',
          name: 'SysLegacy',
          parentId: '1000',
          path: '/system/legacy',
          perms: 'system:legacy:list',
          platformOnly: false,
          redirect: null,
          sort: 4,
          status: 1,
          title: '已停用模块',
          visible: 0,
        },
      ],
      component: '',
      createTime: '2026-11-30 09:00:00',
      icon: 'Setting',
      id: '1000',
      isExternal: false,
      keepAlive: false,
      menuType: 'M',
      name: 'SystemDir',
      parentId: '0',
      path: '/system',
      perms: null,
      platformOnly: false,
      redirect: '/system/user',
      sort: 1,
      status: 0,
      title: '系统管理',
      visible: 0,
    },
  ];
}

function createSamplePackages(): TenantPackageVO[] {
  return [
    {
      createTime: '2026-11-30 09:00:00',
      id: '501',
      menuCheckStrictly: true,
      menuCount: 2,
      packageName: '企业标准版',
      remark: '默认商业租户套餐',
      status: 0,
      tenantCount: 2,
    },
  ];
}

async function mountPackagePage(options: {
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

  const app = createApp({ render: () => h(SysTenantPackageView) });
  await initStores(app, { namespace: `pkg-test-${Date.now()}` });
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
  if (
    options.tenantEnabled !== false &&
    activeTenantId !== '0' &&
    typeof localStorage !== 'undefined'
  ) {
    localStorage.setItem('solid-vben-active-tenant-id', activeTenantId);
    tenantStore.initForUser({
      nickname: 'PlatformAdmin',
      passwordNeedsChange: false,
      permissions: options.permissions ?? [],
      roles: options.roles ?? [],
      tenantEnabled: true,
      tenantId: activeTenantId,
      tenantName: '观察租户',
      userId: '1',
      username: 'admin',
    });
  }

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

describe('/system/tenant-package platform governance & shrink-preview', () => {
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
    pkgApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
    });
    pkgApiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('tenant-package-helper excludes platformOnly and inactive menus and detects menu removal', () => {
    const assignable = filterPackageAssignableMenus(
      createRawMenuTreeWithPlatformNodes(),
    );
    expect(assignable).toHaveLength(1);
    expect(assignable[0]?.children.map((item) => item.id)).toEqual([
      '1100',
      '1200',
    ]);

    expect(hasRemovedMenuIds(['1000', '1100', '1200'], ['1000', '1100'])).toBe(
      true,
    );
    expect(hasRemovedMenuIds(['1000', '1100'], ['1000', '1100', '1200'])).toBe(
      false,
    );

    expect(
      buildTenantPackageSavePayload(
        'create',
        {
          menuCheckStrictly: true,
          packageName: ' 商业旗舰版 ',
          remark: ' ',
          status: 0,
        },
        ['1000', '1100', '1100'],
      ),
    ).toEqual({
      id: undefined,
      menuCheckStrictly: true,
      menuIds: ['1000', '1100'],
      packageName: '商业旗舰版',
      remark: null,
      status: 0,
    });
  });

  it('renders platform guard when multi-tenant disabled and hides mutations without write permissions', async () => {
    pkgApiMocks.getTenantPackagePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSamplePackages(),
      size: 10,
      total: 1,
    });

    const disabledHarness = await mountPackagePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: false,
    });
    try {
      await vi.waitFor(() => {
        expect(
          disabledHarness.container.querySelector(
            '[data-testid="pkg-platform-guard"]',
          ),
        ).not.toBeNull();
      });
      expect(
        disabledHarness.container.querySelector('[data-testid="pkg-add-btn"]'),
      ).toBeNull();
    } finally {
      disabledHarness.cleanup();
    }

    const viewerHarness = await mountPackagePage({
      permissions: ['system:tenant-package:list'],
      roles: ['viewer'],
      tenantEnabled: true,
    });
    try {
      await vi.waitFor(() => {
        expect(viewerHarness.container.textContent).toContain('企业标准版');
        expect(viewerHarness.container.textContent).toContain('2 个租户');
      });
      expect(
        viewerHarness.container.querySelector('[data-testid="pkg-add-btn"]'),
      ).toBeNull();
      expect(
        viewerHarness.container.querySelector(
          '[data-testid="pkg-edit-btn-501"]',
        ),
      ).toBeNull();
    } finally {
      viewerHarness.cleanup();
    }
  });

  it('excludes platformOnly menus when creating package, triggers shrink-preview on menu removal, and updates only after confirmation', async () => {
    pkgApiMocks.getTenantPackagePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSamplePackages(),
      size: 10,
      total: 1,
    });
    pkgApiMocks.getMenuTreeApi.mockResolvedValue(
      createRawMenuTreeWithPlatformNodes(),
    );
    pkgApiMocks.createTenantPackageApi.mockResolvedValue('502');
    pkgApiMocks.getTenantPackageDetailApi.mockResolvedValue({
      createTime: '2026-11-30 09:00:00',
      id: '501',
      menuCheckStrictly: true,
      menuIds: ['1000', '1100', '1200'],
      packageName: '企业标准版',
      remark: '默认商业租户套餐',
      status: 0,
    });
    pkgApiMocks.previewPackageShrinkApi.mockResolvedValue({
      affectedTenantCount: 1,
      affectedTenants: [
        { id: '1001', tenantCode: 'T1001', tenantName: '华东示例租户' },
      ],
      removedMenuIds: ['1200'],
      removedMenuTitles: ['岗位管理'],
    });
    pkgApiMocks.updateTenantPackageApi
      .mockRejectedValueOnce(new Error('套餐缓存同步繁忙，请重试'))
      .mockResolvedValue(undefined);
    pkgApiMocks.updateTenantPackageStatusApi.mockResolvedValue(undefined);
    pkgApiMocks.deleteTenantPackagesApi.mockResolvedValue(undefined);

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountPackagePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('企业标准版');
      });

      // 1. 新增套餐：验证平台专属(3100)及停用节点(3200)被双防线过滤排除
      const addBtn = container.querySelector(
        '[data-testid="pkg-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector('[data-testid="pkg-form-menu-tree"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      expect(pkgApiMocks.getMenuTreeApi).toHaveBeenCalledWith({
        platformOnly: false,
        status: 0,
      });
      const treeText =
        document.body.querySelector('[data-testid="pkg-form-menu-tree"]')
          ?.textContent ?? '';
      expect(treeText).toContain('用户管理');
      expect(treeText).toContain('岗位管理');
      expect(treeText).not.toContain('租户管理');
      expect(treeText).not.toContain('已停用模块');

      setFieldInput(document.body, 'pkg-form-name', '轻量入门版');
      const selectAllBtn = document.body.querySelector(
        '[data-testid="pkg-menu-select-all-btn"]',
      ) as HTMLButtonElement;
      selectAllBtn.click();
      await nextTick();

      const saveBtn = [...document.body.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('保存套餐'),
      ) as HTMLButtonElement;
      saveBtn.click();

      await vi.waitFor(() => {
        expect(pkgApiMocks.createTenantPackageApi).toHaveBeenCalledWith(
          expect.objectContaining({
            menuIds: expect.arrayContaining(['1000', '1100', '1200']),
            packageName: '轻量入门版',
          }),
          { silentError: true },
        );
      });

      // 2. 编辑缩减套餐菜单（取消勾选 1200 岗位管理）：触发 shrink-preview 弹窗，确认后提交保存
      const editBtn = container.querySelector(
        '[data-testid="pkg-edit-btn-501"]',
      ) as HTMLButtonElement;
      editBtn.click();

      await vi.waitFor(
        () => {
          expect(pkgApiMocks.getTenantPackageDetailApi).toHaveBeenCalledWith(
            '501',
          );
          expect(
            document.body.querySelectorAll(
              '[data-testid="pkg-form-menu-tree"] .ant-tree-checkbox-checked',
            ).length,
          ).toBeGreaterThanOrEqual(2);
        },
        { timeout: 3000 },
      );

      // 取消勾选“岗位管理”节点
      const postNodeWrapper = document.body.querySelector(
        '[data-testid="pkg-menu-node-1200"]',
      );
      const postCheckbox = postNodeWrapper
        ?.closest('.ant-tree-treenode')
        ?.querySelector('.ant-tree-checkbox') as HTMLElement;
      expect(postCheckbox).not.toBeNull();
      postCheckbox.click();
      await nextTick();

      const saveEditBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存套餐'),
      ) as HTMLButtonElement;
      saveEditBtn.click();

      await vi.waitFor(() => {
        expect(pkgApiMocks.previewPackageShrinkApi).toHaveBeenCalledWith(
          {
            newMenuIds: ['1100', '1000'],
            packageId: '501',
          },
          { silentError: true },
        );
        const shrinkModal = document.body.querySelector(
          '[data-testid="pkg-shrink-confirm-modal"]',
        );
        expect(shrinkModal).not.toBeNull();
        expect(shrinkModal?.textContent).toContain('岗位管理');
        expect(shrinkModal?.textContent).toContain('华东示例租户');
      });
      expect(pkgApiMocks.updateTenantPackageApi).not.toHaveBeenCalled();

      const confirmShrinkBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((b) =>
        b.textContent?.includes('确认缩减并裁剪权限'),
      ) as HTMLButtonElement;
      confirmShrinkBtn.click();

      // 首次提交失败应关闭确认窗、保留抽屉错误横幅并支持重新发起保存确认
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="pkg-shrink-confirm-modal"]',
          ),
        ).toBeNull();
        expect(
          document.body.querySelector('[data-testid="pkg-form-error"]')
            ?.textContent,
        ).toContain('套餐缓存同步繁忙');
      });

      const retrySaveBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存套餐'),
      ) as HTMLButtonElement;
      retrySaveBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="pkg-shrink-confirm-modal"]',
          ),
        ).not.toBeNull();
      });
      const confirmRetryBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((b) =>
        b.textContent?.includes('确认缩减并裁剪权限'),
      ) as HTMLButtonElement;
      confirmRetryBtn.click();

      await vi.waitFor(() => {
        expect(pkgApiMocks.updateTenantPackageApi).toHaveBeenCalledWith(
          expect.objectContaining({
            id: '501',
            menuIds: ['1100', '1000'],
          }),
          { silentError: true },
        );
        expect(
          document.body.querySelector('[data-testid="pkg-form-drawer"]'),
        ).toBeNull();
      });

      // 3. 停用切换与删除
      const statusSwitch = container.querySelector(
        '[data-testid="pkg-status-switch-501"]',
      ) as HTMLButtonElement;
      statusSwitch.click();
      await vi.waitFor(() => {
        expect(pkgApiMocks.updateTenantPackageStatusApi).toHaveBeenCalledWith(
          '501',
          1,
        );
      });

      const deleteBtn = container.querySelector(
        '[data-testid="pkg-delete-btn-501"]',
      ) as HTMLButtonElement;
      deleteBtn.click();
      await vi.waitFor(() => {
        expect(pkgApiMocks.deleteTenantPackagesApi).toHaveBeenCalledWith('501');
      });
    } finally {
      cleanup();
    }
  }, 15_000);
});
