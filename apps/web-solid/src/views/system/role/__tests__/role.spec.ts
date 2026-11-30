import type {
  DeptTreeVO,
  MenuTreeVO,
  OptionItem,
  PageResult,
  RoleDataScopeRequest,
  RoleDetailVO,
  RoleQuery,
  RoleSaveRequest,
  RoleVO,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError } from '#/api';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import SysRoleView from '../index.vue';
import {
  collectSubmittedMenuIds,
  isProtectedRole,
  resolveInitialCheckedMenuKeys,
  validateCustomDataScope,
} from '../role-helper';

const roleApiMocks = vi.hoisted(() => ({
  createRoleApi: vi.fn<(data: RoleSaveRequest) => Promise<string>>(),
  deleteRolesApi: vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getDeptOptionsApi: vi.fn<() => Promise<DeptTreeVO[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getRoleDetailApi: vi.fn<(id: string) => Promise<RoleDetailVO>>(),
  getRoleGrantableMenuTreeApi: vi.fn<() => Promise<MenuTreeVO[]>>(),
  getRolePageApi: vi.fn<(params?: RoleQuery) => Promise<PageResult<RoleVO>>>(),
  updateRoleApi: vi.fn<(data: RoleSaveRequest) => Promise<void>>(),
  updateRoleDataScopeApi:
    vi.fn<(id: string, data: RoleDataScopeRequest) => Promise<void>>(),
  updateRoleStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createRoleApi: roleApiMocks.createRoleApi,
    deleteRolesApi: roleApiMocks.deleteRolesApi,
    getDeptOptionsApi: roleApiMocks.getDeptOptionsApi,
    getEnumByNameApi: roleApiMocks.getEnumByNameApi,
    getEnumsBatchApi: roleApiMocks.getEnumsBatchApi,
    getRoleDetailApi: roleApiMocks.getRoleDetailApi,
    getRoleGrantableMenuTreeApi: roleApiMocks.getRoleGrantableMenuTreeApi,
    getRolePageApi: roleApiMocks.getRolePageApi,
    updateRoleApi: roleApiMocks.updateRoleApi,
    updateRoleDataScopeApi: roleApiMocks.updateRoleDataScopeApi,
    updateRoleStatusApi: roleApiMocks.updateRoleStatusApi,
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
              createTime: '2026-11-30 09:00:00',
              icon: null,
              id: '1101',
              isExternal: false,
              keepAlive: false,
              menuType: 'F',
              name: null,
              parentId: '1100',
              path: null,
              perms: 'system:user:list',
              platformOnly: false,
              redirect: null,
              sort: 1,
              status: 0,
              title: '用户查询',
              visible: 0,
            },
            {
              children: [],
              component: null,
              createTime: '2026-11-30 09:00:00',
              icon: null,
              id: '1102',
              isExternal: false,
              keepAlive: false,
              menuType: 'F',
              name: null,
              parentId: '1100',
              path: null,
              perms: 'system:user:create',
              platformOnly: false,
              redirect: null,
              sort: 2,
              status: 0,
              title: '用户新增',
              visible: 0,
            },
          ],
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
          component: 'system/role/index',
          createTime: '2026-11-30 09:00:00',
          icon: 'UserFilled',
          id: '1200',
          isExternal: false,
          keepAlive: true,
          menuType: 'C',
          name: 'SysRole',
          parentId: '1000',
          path: '/system/role',
          perms: 'system:role:list',
          platformOnly: false,
          redirect: null,
          sort: 2,
          status: 0,
          title: '角色管理',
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
      title: '组织权限',
      visible: 0,
    },
  ];
}

function createSampleDeptTree(): DeptTreeVO[] {
  return [
    {
      ancestors: '0',
      children: [
        {
          ancestors: '0,100',
          children: [],
          createTime: '2026-11-30 09:00:00',
          deptName: '研发部',
          email: null,
          id: '101',
          leaderNickname: null,
          leaderUserId: null,
          leaderUsername: null,
          parentId: '100',
          phone: null,
          sort: 1,
          status: 0,
        },
        {
          ancestors: '0,100',
          children: [],
          createTime: '2026-11-30 09:00:00',
          deptName: '运维部',
          email: null,
          id: '102',
          leaderNickname: null,
          leaderUserId: null,
          leaderUsername: null,
          parentId: '100',
          phone: null,
          sort: 2,
          status: 0,
        },
      ],
      createTime: '2026-11-30 09:00:00',
      deptName: '阿腾科技',
      email: null,
      id: '100',
      leaderNickname: null,
      leaderUserId: null,
      leaderUsername: null,
      parentId: '0',
      phone: null,
      sort: 1,
      status: 0,
    },
  ];
}

function createSampleRoles(): RoleVO[] {
  return [
    {
      builtinSuperAdmin: true,
      createTime: '2026-11-30 09:00:00',
      dataScope: 1,
      deptCheckStrictly: false,
      id: '1',
      menuCheckStrictly: true,
      remark: '平台内置超级管理员',
      roleKey: 'super_admin',
      roleName: '超级管理员',
      sort: 1,
      status: 0,
    },
    {
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:10:00',
      dataScope: 3,
      deptCheckStrictly: false,
      id: '2001',
      menuCheckStrictly: true,
      remark: '部门主管',
      roleKey: 'dept_manager',
      roleName: '部门主管',
      sort: 2,
      status: 0,
    },
  ];
}

async function mountRolePage(options: {
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysRoleView) });
  await initStores(app, { namespace: `role-test-${Date.now()}` });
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
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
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

describe('/system/role RBAC & @DataScope', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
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
    roleApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
      dataScopeType: [
        { code: 1, label: '全部数据权限' },
        { code: 2, label: '自定数据权限' },
        { code: 3, label: '本部门数据权限' },
        { code: 4, label: '本部门及以下数据权限' },
        { code: 5, label: '仅本人数据权限' },
      ],
    });
    roleApiMocks.getEnumByNameApi.mockImplementation(async (name: string) => {
      if (name === 'dataScopeType') {
        return [
          { code: 1, label: '全部数据权限' },
          { code: 2, label: '自定数据权限' },
          { code: 3, label: '本部门数据权限' },
          { code: 4, label: '本部门及以下数据权限' },
          { code: 5, label: '仅本人数据权限' },
        ];
      }
      return [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ];
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('role-helper handles leaf-only linked menu initialization, half-checked merge, protected role, and CUSTOM data scope check', () => {
    const tree = createSampleMenuTree();

    expect(
      isProtectedRole({ builtinSuperAdmin: false, roleKey: 'super_admin' }),
    ).toBe(true);
    expect(
      isProtectedRole({ builtinSuperAdmin: false, roleKey: 'tenant_admin' }),
    ).toBe(false);

    // 联动态仅保留叶子 1101，避免父目录 1000/1100 导致 1102/1200 被误全选
    expect(
      resolveInitialCheckedMenuKeys(tree, ['1000', '1100', '1101'], true),
    ).toEqual(['1101']);

    // 非联动态保留全量已选主键
    expect(
      resolveInitialCheckedMenuKeys(tree, ['1000', '1100', '1101'], false),
    ).toEqual(['1000', '1100', '1101']);

    // 联动态提交时合并半选与祖先目录，独立态仅保留显式勾选节点
    expect(collectSubmittedMenuIds(tree, ['1101'], ['1100'], true)).toEqual([
      '1101',
      '1100',
      '1000',
    ]);
    expect(collectSubmittedMenuIds(tree, ['1101'], ['1100'], false)).toEqual([
      '1101',
    ]);

    expect(validateCustomDataScope(2, [])).toContain('至少需勾选 1 个部门');
    expect(validateCustomDataScope(2, ['101'])).toBeNull();
    expect(validateCustomDataScope(1, [])).toBeNull();
  });

  it('protects super_admin row and hides mutation controls without write permissions', async () => {
    roleApiMocks.getRolePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleRoles(),
      size: 10,
      total: 2,
    });

    const viewer = await mountRolePage({
      permissions: ['system:role:list'],
      roles: ['viewer'],
    });
    try {
      await vi.waitFor(() => {
        expect(viewer.container.textContent).toContain('超级管理员');
        expect(viewer.container.textContent).toContain('部门主管');
        expect(viewer.container.textContent).toContain('全部数据权限');
        expect(viewer.container.textContent).toContain('本部门数据权限');
      });

      expect(
        viewer.container.querySelector('[data-testid="role-add-btn"]'),
      ).toBeNull();
      expect(
        viewer.container.querySelector('[data-testid="role-edit-btn-2001"]'),
      ).toBeNull();
      expect(
        viewer.container.querySelector('[data-testid="role-scope-btn-2001"]'),
      ).toBeNull();
      expect(
        viewer.container.querySelector('[data-testid="role-delete-btn-2001"]'),
      ).toBeNull();

      const switch2001 = viewer.container.querySelector(
        '[data-testid="role-status-switch-2001"]',
      ) as HTMLButtonElement | null;
      expect(switch2001?.disabled).toBe(true);
    } finally {
      viewer.cleanup();
    }

    // 超管视图下 super_admin 行仍全部受保护禁用
    const admin = await mountRolePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });
    try {
      await vi.waitFor(() => {
        expect(admin.container.textContent).toContain('超级管理员');
      });

      const superEdit = admin.container.querySelector(
        '[data-testid="role-edit-btn-1"]',
      ) as HTMLButtonElement | null;
      const superScope = admin.container.querySelector(
        '[data-testid="role-scope-btn-1"]',
      ) as HTMLButtonElement | null;
      const superDelete = admin.container.querySelector(
        '[data-testid="role-delete-btn-1"]',
      ) as HTMLButtonElement | null;
      const superSwitch = admin.container.querySelector(
        '[data-testid="role-status-switch-1"]',
      ) as HTMLButtonElement | null;

      expect(superEdit?.disabled).toBe(true);
      expect(superScope?.disabled).toBe(true);
      expect(superDelete?.disabled).toBe(true);
      expect(superSwitch?.disabled).toBe(true);
      expect(
        admin.container.querySelector('[data-testid="role-builtin-badge-1"]'),
      ).not.toBeNull();
    } finally {
      admin.cleanup();
    }
  });

  it('supports create validation blocking reserved roleKey, edit leaf-only echo without auto-checking siblings, and status/delete', async () => {
    roleApiMocks.getRolePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleRoles(),
      size: 10,
      total: 2,
    });
    roleApiMocks.getRoleGrantableMenuTreeApi.mockResolvedValue(
      createSampleMenuTree(),
    );
    roleApiMocks.getRoleDetailApi.mockResolvedValue({
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:10:00',
      dataScope: 3,
      deptCheckStrictly: false,
      deptIds: [],
      id: '2001',
      menuCheckStrictly: true,
      menuIds: ['1000', '1100', '1101'],
      remark: '部门主管',
      roleKey: 'dept_manager',
      roleName: '部门主管',
      sort: 2,
      status: 0,
    });
    roleApiMocks.createRoleApi.mockResolvedValue('2099');
    roleApiMocks.updateRoleApi
      .mockRejectedValueOnce(
        new AdminApiError({ code: 102_002, msg: '角色编码已存在' }),
      )
      .mockResolvedValueOnce(undefined);
    roleApiMocks.updateRoleStatusApi.mockResolvedValue(undefined);
    roleApiMocks.deleteRolesApi.mockResolvedValue(undefined);

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg: any) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountRolePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('部门主管');
      });

      // 1. 新增角色拦截保留编码 admin，修正后保存成功
      const addBtn = container.querySelector(
        '[data-testid="role-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="role-form-drawer"]'),
        ).not.toBeNull();
      });

      setFieldInput(document.body, 'role-form-name', '审计专员');
      setFieldInput(document.body, 'role-form-key', 'admin');
      await nextTick();

      const confirmCreateBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((b) => b.textContent?.includes('保存角色')) as HTMLButtonElement;
      confirmCreateBtn.click();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain('super_admin');
      });
      expect(roleApiMocks.createRoleApi).not.toHaveBeenCalled();

      setFieldInput(document.body, 'role-form-key', 'auditor');
      await nextTick();
      confirmCreateBtn.click();

      await vi.waitFor(() => {
        expect(roleApiMocks.createRoleApi).toHaveBeenCalledWith(
          expect.objectContaining({
            roleKey: 'auditor',
            roleName: '审计专员',
          }),
          expect.anything(),
        );
      });

      // 2. 编辑角色验证半选回显（不误全选兄弟 1102 / 1200）及保留上级目录提交
      const editBtn = container.querySelector(
        '[data-testid="role-edit-btn-2001"]',
      ) as HTMLButtonElement;
      editBtn.click();

      await vi.waitFor(() => {
        expect(roleApiMocks.getRoleDetailApi).toHaveBeenCalledWith('2001');
        expect(
          document.body.querySelector('[data-testid="role-form-menu-tree"]'),
        ).not.toBeNull();
      });

      // 验证仅有叶子 1101 被全选，1200 未被误全选
      await vi.waitFor(() => {
        const checkedNodes = document.body.querySelectorAll(
          '[data-testid="role-form-menu-tree"] .ant-tree-checkbox-checked',
        );
        expect(checkedNodes.length).toBe(1);
      });

      const confirmEditBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存角色'),
      ) as HTMLButtonElement;

      // 首次提交遇 102002 内联报错，保留草稿并二次提交成功
      confirmEditBtn.click();
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="role-form-error"]')
            ?.textContent,
        ).toContain('角色编码已存在');
      });

      confirmEditBtn.click();
      await vi.waitFor(() => {
        expect(roleApiMocks.updateRoleApi).toHaveBeenCalledTimes(2);
      });
      const secondCallPayload = roleApiMocks.updateRoleApi.mock.calls[1]?.[0];
      expect(secondCallPayload?.menuIds).toEqual(
        expect.arrayContaining(['1000', '1100', '1101']),
      );
      expect(secondCallPayload?.menuIds).not.toContain('1200');
      expect(secondCallPayload?.menuIds).not.toContain('1102');

      // 3. 状态切换与删除
      const statusSwitch = container.querySelector(
        '[data-testid="role-status-switch-2001"]',
      ) as HTMLButtonElement;
      statusSwitch.click();
      await vi.waitFor(() => {
        expect(roleApiMocks.updateRoleStatusApi).toHaveBeenCalledWith(
          '2001',
          1,
        );
      });

      const deleteBtn = container.querySelector(
        '[data-testid="role-delete-btn-2001"]',
      ) as HTMLButtonElement;
      deleteBtn.click();
      await vi.waitFor(() => {
        expect(roleApiMocks.deleteRolesApi).toHaveBeenCalledWith('2001');
      });
    } finally {
      cleanup();
    }
  }, 15_000);

  it('opens @DataScope modal, enforces non-empty dept selection for CUSTOM scope (2), and saves selected depts', async () => {
    roleApiMocks.getRolePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleRoles(),
      size: 10,
      total: 2,
    });
    roleApiMocks.getDeptOptionsApi.mockResolvedValue(createSampleDeptTree());
    roleApiMocks.getRoleDetailApi.mockResolvedValue({
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:10:00',
      dataScope: 2,
      deptCheckStrictly: false,
      deptIds: [],
      id: '2001',
      menuCheckStrictly: true,
      menuIds: [],
      remark: '部门主管',
      roleKey: 'dept_manager',
      roleName: '部门主管',
      sort: 2,
      status: 0,
    });
    roleApiMocks.updateRoleDataScopeApi.mockResolvedValue(undefined);

    const { cleanup, container } = await mountRolePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('部门主管');
      });

      const scopeBtn = container.querySelector(
        '[data-testid="role-scope-btn-2001"]',
      ) as HTMLButtonElement;
      scopeBtn.click();

      await vi.waitFor(() => {
        expect(roleApiMocks.getDeptOptionsApi).toHaveBeenCalled();
        expect(roleApiMocks.getRoleDetailApi).toHaveBeenCalledWith('2001');
        expect(
          document.body.querySelector(
            '[data-testid="role-data-scope-dept-tree"]',
          ),
        ).not.toBeNull();
      });

      // CUSTOM 范围未勾选部门直接保存 -> 强校验阻断
      const saveScopeBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存权限'),
      ) as HTMLButtonElement;
      saveScopeBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="role-data-scope-error"]')
            ?.textContent,
        ).toContain('至少需勾选 1 个部门');
      });
      expect(roleApiMocks.updateRoleDataScopeApi).not.toHaveBeenCalled();

      // 点击工具栏全选后保存成功
      const selectAllBtn = document.body.querySelector(
        '[data-testid="role-dept-select-all-btn"]',
      ) as HTMLButtonElement;
      selectAllBtn.click();
      await nextTick();

      saveScopeBtn.click();
      await vi.waitFor(() => {
        expect(roleApiMocks.updateRoleDataScopeApi).toHaveBeenCalledWith(
          '2001',
          {
            dataScope: 2,
            deptCheckStrictly: false,
            deptIds: expect.arrayContaining(['100', '101', '102']),
          },
          { silentError: true },
        );
      });
    } finally {
      cleanup();
    }
  });

  it('handles linked @DataScope mode (deptCheckStrictly: true) without sibling over-selection and syncs strict toggle', async () => {
    roleApiMocks.getRolePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleRoles(),
      size: 10,
      total: 2,
    });
    roleApiMocks.getDeptOptionsApi.mockResolvedValue(createSampleDeptTree());
    roleApiMocks.getRoleDetailApi.mockResolvedValue({
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:10:00',
      dataScope: 2,
      deptCheckStrictly: true,
      deptIds: ['100', '101'],
      id: '2001',
      menuCheckStrictly: true,
      menuIds: [],
      remark: '部门主管',
      roleKey: 'dept_manager',
      roleName: '部门主管',
      sort: 2,
      status: 0,
    });
    roleApiMocks.updateRoleDataScopeApi.mockResolvedValue(undefined);

    const { cleanup, container } = await mountRolePage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('部门主管');
      });

      const scopeBtn = container.querySelector(
        '[data-testid="role-scope-btn-2001"]',
      ) as HTMLButtonElement;
      scopeBtn.click();

      await vi.waitFor(() => {
        const checkedNodes = document.body.querySelectorAll(
          '[data-testid="role-data-scope-dept-tree"] .ant-tree-checkbox-checked',
        );
        expect(checkedNodes.length).toBe(1);
      });

      const strictlyControl = document.body.querySelector(
        '[data-testid="role-dept-strictly"]',
      ) as HTMLElement;
      expect(strictlyControl).not.toBeNull();
      const strictlyInput =
        strictlyControl.querySelector('input') ?? strictlyControl;
      // 切换父子联动为独立后再切回联动，仍保留叶子 101 而不会扩展兄弟 102
      strictlyInput.click();
      await nextTick();
      strictlyInput.click();
      await nextTick();

      const checkedAfterToggle = document.body.querySelectorAll(
        '[data-testid="role-data-scope-dept-tree"] .ant-tree-checkbox-checked',
      );
      expect(checkedAfterToggle.length).toBe(1);

      const saveScopeBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存权限'),
      ) as HTMLButtonElement;
      saveScopeBtn.click();

      await vi.waitFor(() => {
        expect(roleApiMocks.updateRoleDataScopeApi).toHaveBeenCalledWith(
          '2001',
          {
            dataScope: 2,
            deptCheckStrictly: true,
            deptIds: ['101'],
          },
          { silentError: true },
        );
      });
    } finally {
      cleanup();
    }
  });
});
