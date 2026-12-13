import type {
  AdminProfileVO,
  MenuQuery,
  MenuSaveRequest,
  MenuTreeVO,
  MenuVO,
  OptionItem,
  RouteMenuVO,
} from '#/api';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { addCollection } from '@vben/icons';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';
import { cloneDeep } from '@vben/utils';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { setupI18n } from '#/locales';
import { routes } from '#/router/routes';
import { clearDictCache, registerSolidIcons } from '#/utils';

import SysMenuView from '../index.vue';

const menuApiMocks = vi.hoisted(() => ({
  createMenuApi: vi.fn<(data: MenuSaveRequest) => Promise<string>>(),
  deleteMenuApi: vi.fn<(id: string) => Promise<void>>(),
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getMenuDetailApi: vi.fn<(id: string) => Promise<MenuVO>>(),
  getMenuTreeApi: vi.fn<(params?: MenuQuery) => Promise<MenuTreeVO[]>>(),
  updateMenuApi: vi.fn<(data: MenuSaveRequest) => Promise<void>>(),
  updateMenuStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/layouts', () => ({
  BasicLayout: { render: () => h('div') },
  IFrameView: { render: () => h('div') },
}));

vi.mock('#/layouts/basic.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/layouts/auth.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/dashboard/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/profile/index.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/authentication/login.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/coming-soon.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/forbidden.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/views/_core/fallback/not-found.vue', () => ({
  default: { render: () => h('div') },
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createMenuApi: menuApiMocks.createMenuApi,
    deleteMenuApi: menuApiMocks.deleteMenuApi,
    getAuthInfoApi: menuApiMocks.getAuthInfoApi,
    getAuthRoutesApi: menuApiMocks.getAuthRoutesApi,
    getEnumByNameApi: menuApiMocks.getEnumByNameApi,
    getEnumsBatchApi: menuApiMocks.getEnumsBatchApi,
    getMenuDetailApi: menuApiMocks.getMenuDetailApi,
    getMenuTreeApi: menuApiMocks.getMenuTreeApi,
    updateMenuApi: menuApiMocks.updateMenuApi,
    updateMenuStatusApi: menuApiMocks.updateMenuStatusApi,
  };
});

function createSampleMenuTree(): MenuTreeVO[] {
  return [
    {
      children: [
        {
          children: [
            {
              children: [],
              component: null,
              createTime: '2026-11-29 09:05:00',
              icon: null,
              id: '1101',
              isExternal: false,
              keepAlive: false,
              menuType: 'F',
              name: null,
              parentId: '1100',
              path: null,
              perms: 'system:user:create',
              platformOnly: false,
              redirect: null,
              sort: 1,
              status: 0,
              title: '新增用户',
              visible: 0,
            },
          ],
          component: 'system/user/index',
          createTime: '2026-11-29 09:02:00',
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
          component: 'system/tenant/index',
          createTime: '2026-11-29 09:03:00',
          icon: 'lucide:shield',
          id: '1200',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysTenant',
          parentId: '1000',
          path: '/system/tenant',
          perms: 'system:tenant:list',
          platformOnly: true,
          redirect: null,
          sort: 2,
          status: 0,
          title: '租户管理',
          visible: 0,
        },
      ],
      component: '',
      createTime: '2026-11-29 09:00:00',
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
    {
      children: [],
      component: '',
      createTime: '2026-11-29 09:10:00',
      icon: 'Monitor',
      id: '2000',
      isExternal: false,
      keepAlive: false,
      menuType: 'M',
      name: 'PlatformDir',
      parentId: '0',
      path: '/platform',
      perms: null,
      platformOnly: true,
      redirect: null,
      sort: 2,
      status: 0,
      title: '平台治理',
      visible: 0,
    },
  ];
}

function createSampleRoutes(showHiddenReport: boolean): RouteMenuVO[] {
  const children: RouteMenuVO[] = [
    {
      children: [],
      component: 'system/menu/index',
      icon: 'Menu',
      id: '1300',
      keepAlive: true,
      menuType: 'C',
      name: 'SysMenu',
      parentId: '1000',
      path: '/system/menu',
      sort: 1,
      title: '菜单管理',
      visible: 0,
    },
    {
      children: [],
      component: 'system/user/index',
      icon: 'User',
      id: '1100',
      keepAlive: true,
      menuType: 'C',
      name: 'SysUser',
      parentId: '1000',
      path: '/system/user',
      sort: 2,
      title: '用户管理',
      visible: showHiddenReport ? 0 : 1,
    },
  ];
  return [
    {
      children,
      component: '',
      icon: 'Setting',
      id: '1000',
      menuType: 'M',
      name: 'SystemDir',
      parentId: '0',
      path: '/system',
      redirect: '/system/menu',
      sort: 1,
      title: '系统管理',
      visible: 0,
    },
  ];
}

function createSampleProfile(permissions = ['*:*:*']): AdminProfileVO {
  return {
    avatar: '',
    nickname: '管理员',
    passwordNeedsChange: false,
    permissions,
    roles: ['super_admin'],
    tenantEnabled: false,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1',
    username: 'admin',
  };
}

async function mountMenuPage(options: {
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  addCollection({
    icons: {
      shield: {
        body: '<path d="M12 2L4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3z"/>',
      },
    },
    prefix: 'lucide',
  });
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const testRouter = createRouter({
    history: createMemoryHistory(),
    routes: cloneDeep(routes),
  });

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysMenuView) });
  await initStores(app, { namespace: `menu-test-${Date.now()}` });
  app.use(testRouter);
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  accessStore.setAccessCodes(options.permissions ?? []);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Tester',
    roles: options.roles ?? [],
    userId: '1',
    username: 'tester',
  });

  app.mount(container);

  return {
    accessStore,
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    testRouter,
  };
}

function getFieldInput(
  root: ParentNode,
  testId: string,
): HTMLInputElement | HTMLTextAreaElement {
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
  return input;
}

function setFieldInput(root: ParentNode, testId: string, value: string): void {
  const input = getFieldInput(root, testId);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('/system/menu tree CRUD view, bidirectional icons & live route rebuild', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    message.destroy();
    Modal.destroyAll();
    document.body.innerHTML = '';
    vi.spyOn(message, 'success').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'error').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'warning').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'info').mockImplementation((() => () => {}) as never);
    menuApiMocks.getEnumByNameApi.mockImplementation(async (name) => {
      if (name === 'visibleStatus') {
        return [
          { code: 0, label: '显示' },
          { code: 1, label: '隐藏' },
        ];
      }
      return [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ];
    });
    menuApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
      visibleStatus: [
        { code: 0, label: '显示' },
        { code: 1, label: '隐藏' },
      ],
    });
    menuApiMocks.getAuthInfoApi.mockResolvedValue(createSampleProfile());
    menuApiMocks.getAuthRoutesApi.mockResolvedValue(createSampleRoutes(true));
  });

  afterEach(() => {
    message.destroy();
    Modal.destroyAll();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders M/C/F tree, bidirectional icons, platformOnly tags, and permission directives', async () => {
    menuApiMocks.getMenuTreeApi.mockResolvedValue(createSampleMenuTree());

    const { cleanup, container } = await mountMenuPage({
      permissions: ['system:menu:list'],
      roles: ['viewer'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('系统管理');
        expect(container.textContent).toContain('用户管理');
        expect(container.textContent).toContain('新增用户');
        expect(container.textContent).toContain('租户管理');
      });

      // 双向图标兼容渲染：Setting -> ep:setting，lucide:shield 原样透传
      expect(
        container.querySelector('[data-resolved-icon="ep:setting"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-resolved-icon="ep:user"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-resolved-icon="lucide:shield"]'),
      ).not.toBeNull();

      // 平台专属 Tag 标记且按钮权限 F 不展示显隐标签与新增子级按钮
      expect(container.textContent).toContain('平台专属');
      expect(
        container.querySelector('[data-testid="menu-add-btn"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="menu-edit-btn-1100"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="menu-delete-btn-1100"]'),
      ).toBeNull();
      const switchEl = container.querySelector(
        '[data-testid="menu-status-switch-1100"]',
      ) as HTMLButtonElement | null;
      expect(switchEl?.disabled).toBe(true);
    } finally {
      cleanup();
    }
  });

  it('supports create drawer validation, platformOnly inheritance lock, compatible icon writeback, and instant sidebar rebuild', async () => {
    menuApiMocks.getMenuTreeApi.mockResolvedValue(createSampleMenuTree());
    menuApiMocks.createMenuApi.mockResolvedValue('1999');

    const { accessStore, cleanup, container } = await mountMenuPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('平台治理');
      });

      // 从平台专属目录「平台治理」(2000) 点新增子节点：默认 C 菜单且继承平台专属并锁定开关
      const addUnderPlatformBtn = container.querySelector(
        '[data-testid="menu-add-child-btn-2000"]',
      ) as HTMLButtonElement;
      expect(addUnderPlatformBtn).not.toBeNull();
      // 按钮节点 1101 不展示新增按钮
      expect(
        container.querySelector('[data-testid="menu-add-child-btn-1101"]'),
      ).toBeNull();

      addUnderPlatformBtn.click();
      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector('[data-testid="menu-form-drawer"]'),
          ).not.toBeNull();
          expect(
            document.body.querySelector(
              '[data-testid="menu-platform-locked-hint"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      // 上级菜单 TreeSelect 聚焦时 aria-live 无障碍文本应读取真实节点标签而非 [object Object]
      const parentSelect = document.body.querySelector(
        '[data-testid="menu-form-parent"]',
      ) as HTMLElement | null;
      expect(parentSelect).not.toBeNull();
      const parentInput =
        parentSelect?.querySelector<HTMLInputElement>('input');
      parentInput?.focus();
      parentInput?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await nextTick();
      const parentLiveRegion = parentSelect?.parentElement?.querySelector(
        '[aria-live="polite"]',
      );
      expect(parentLiveRegion?.textContent).toContain('平台治理');
      expect(parentLiveRegion?.textContent).not.toContain('[object Object]');

      // 外链菜单与页面缓存开关不继承 w-full 拉伸样式
      const externalSwitch = document.body.querySelector(
        '[data-testid="menu-form-external"]',
      );
      const keepAliveSwitch = document.body.querySelector(
        '[data-testid="menu-form-keep-alive"]',
      );
      expect(externalSwitch?.className).not.toContain('w-full');
      expect(keepAliveSwitch?.className).not.toContain('w-full');

      // 选择双向图标（从离线列表选 UserFilled），填写菜单表单并提交
      setFieldInput(document.body, 'menu-form-title', '租户审计');
      setFieldInput(document.body, 'menu-form-path', '/platform/audit');
      setFieldInput(document.body, 'menu-form-name', 'PlatformAudit');
      setFieldInput(
        document.body,
        'menu-form-component',
        'system/oper-log/index',
      );
      setFieldInput(document.body, 'menu-form-perms', 'platform:audit:list');

      const iconHost = document.body.querySelector(
        '[data-testid="menu-form-drawer"] [data-testid="menu-icon-input"]',
      ) as HTMLElement;
      iconHost.click();
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="menu-icon-popover"]'),
        ).not.toBeNull();
      });
      const userFilledBtn = document.body.querySelector(
        '[data-testid="menu-icon-option-user-filled"]',
      ) as HTMLButtonElement;
      userFilledBtn.click();
      await nextTick();

      menuApiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        createSampleRoutes(true),
      );
      const saveBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存菜单'),
      );
      saveBtn?.click();

      await vi.waitFor(() => {
        expect(menuApiMocks.createMenuApi).toHaveBeenCalledWith(
          expect.objectContaining({
            component: 'system/oper-log/index',
            icon: 'UserFilled',
            menuType: 'C',
            name: 'PlatformAudit',
            parentId: '2000',
            path: '/platform/audit',
            perms: 'platform:audit:list',
            platformOnly: true,
            title: '租户审计',
          }),
          { silentError: true },
        );
        // 保存成功即刻重建 accessMenus（侧栏可见「用户管理」）
        const dir = accessStore.accessMenus.find((m) => m.path === '/system');
        expect(dir?.children?.map((c) => c.name)).toContain('用户管理');
        expect(
          document.body.querySelector('[data-testid="menu-form-drawer"]'),
        ).toBeNull();
      });
    } finally {
      cleanup();
    }
  }, 15_000);

  it('enforces node type lock on edit, preserves legacy icon, and syncs sidebar on toggle and delete', async () => {
    menuApiMocks.getMenuTreeApi.mockResolvedValue(createSampleMenuTree());
    menuApiMocks.getMenuDetailApi.mockResolvedValue({
      component: 'system/user/index',
      createTime: '2026-11-29 09:02:00',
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
    });
    menuApiMocks.updateMenuApi.mockResolvedValue(undefined);
    menuApiMocks.updateMenuStatusApi.mockResolvedValue(undefined);
    menuApiMocks.deleteMenuApi.mockResolvedValue(undefined);

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg: any) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { accessStore, cleanup, container } = await mountMenuPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('用户管理');
      });

      // 1. 编辑既有菜单 1100（带按钮子节点，且图标为无前缀 'User'）：类型仅允许 'C'、未改图标原样保留 'User'
      const editBtn = container.querySelector(
        '[data-testid="menu-edit-btn-1100"]',
      ) as HTMLButtonElement;
      editBtn.click();

      await vi.waitFor(() => {
        expect(menuApiMocks.getMenuDetailApi).toHaveBeenCalledWith('1100');
        expect(
          document.body.querySelector('[data-testid="menu-form-drawer"]'),
        ).not.toBeNull();
      });

      // 含有按钮子节点时，降级切换目录 M / 按钮 F 被禁用
      const radioM = document.body.querySelector(
        '[data-testid="menu-form-type-M"] input',
      ) as HTMLInputElement | null;
      const radioF = document.body.querySelector(
        '[data-testid="menu-form-type-F"] input',
      ) as HTMLInputElement | null;
      expect(radioM?.disabled).toBe(true);
      expect(radioF?.disabled).toBe(true);

      menuApiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        createSampleRoutes(false),
      );
      const saveEditBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存菜单'),
      );
      saveEditBtn?.click();

      await vi.waitFor(() => {
        expect(menuApiMocks.updateMenuApi).toHaveBeenCalledWith(
          expect.objectContaining({
            icon: 'User',
            id: '1100',
            menuType: 'C',
            title: '用户管理',
          }),
          { silentError: true },
        );
        // 当路由变为 visible=1（隐藏）时，侧栏菜单即刻同步隐藏「用户管理」
        const dir = accessStore.accessMenus.find((m) => m.path === '/system');
        expect(dir?.children?.map((c) => c.name)).not.toContain('用户管理');
      });

      // 2. 启停状态切换后即时同步侧栏与权限
      menuApiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        createSampleRoutes(true),
      );
      const switchBtn = container.querySelector(
        '[data-testid="menu-status-switch-1100"]',
      ) as HTMLButtonElement;
      switchBtn.click();

      await vi.waitFor(() => {
        expect(menuApiMocks.updateMenuStatusApi).toHaveBeenCalledWith(
          '1100',
          1,
        );
        const dir = accessStore.accessMenus.find((m) => m.path === '/system');
        expect(dir?.children?.map((c) => c.name)).toContain('用户管理');
      });

      // 3. 删除节点后同样触发即时同步
      menuApiMocks.getAuthRoutesApi.mockResolvedValueOnce(
        createSampleRoutes(false),
      );
      const deleteBtn = container.querySelector(
        '[data-testid="menu-delete-btn-1101"]',
      ) as HTMLButtonElement;
      deleteBtn.click();

      await vi.waitFor(() => {
        expect(menuApiMocks.deleteMenuApi).toHaveBeenCalledWith('1101');
        expect(menuApiMocks.getAuthInfoApi).toHaveBeenCalledTimes(3);
      });
    } finally {
      cleanup();
    }
  });

  it('disables row child creation button when menu directory or page is inactive', async () => {
    const baseTree = createSampleMenuTree();
    baseTree.push({
      children: [
        {
          children: [],
          component: 'system/notice/index',
          createTime: '2026-11-29 09:20:00',
          icon: 'Bell',
          id: '3100',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysNotice',
          parentId: '3000',
          path: '/system/notice',
          perms: 'system:notice:list',
          platformOnly: false,
          redirect: null,
          sort: 1,
          status: 1,
          title: '停用公告菜单',
          visible: 0,
        },
      ],
      component: '',
      createTime: '2026-11-29 09:15:00',
      icon: 'Folder',
      id: '3000',
      isExternal: false,
      keepAlive: false,
      menuType: 'M',
      name: 'DisabledDir',
      parentId: '0',
      path: '/disabled-dir',
      perms: null,
      platformOnly: false,
      redirect: null,
      sort: 3,
      status: 1,
      title: '停用目录',
      visible: 0,
    });
    menuApiMocks.getMenuTreeApi.mockResolvedValue(baseTree);

    const { cleanup, container } = await mountMenuPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('停用目录');
        expect(container.textContent).toContain('停用公告菜单');
      });

      const activeAddBtn = container.querySelector(
        '[data-testid="menu-add-child-btn-2000"]',
      ) as HTMLButtonElement | null;
      expect(activeAddBtn?.disabled).toBe(false);

      const disabledDirAddBtn = container.querySelector(
        '[data-testid="menu-add-child-btn-3000"]',
      ) as HTMLButtonElement | null;
      const disabledPageAddBtn = container.querySelector(
        '[data-testid="menu-add-child-btn-3100"]',
      ) as HTMLButtonElement | null;
      expect(disabledDirAddBtn).not.toBeNull();
      expect(disabledDirAddBtn?.disabled).toBe(true);
      expect(disabledPageAddBtn).not.toBeNull();
      expect(disabledPageAddBtn?.disabled).toBe(true);

      disabledDirAddBtn?.click();
      await nextTick();
      expect(
        document.body.querySelector('[data-testid="menu-form-drawer"]'),
      ).toBeNull();
    } finally {
      cleanup();
    }
  });
});
