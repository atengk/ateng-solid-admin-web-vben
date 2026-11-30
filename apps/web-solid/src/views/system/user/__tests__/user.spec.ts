import type {
  BlobDownloadResult,
  DeptTreeVO,
  DictDataOptionVO,
  ImportResultVO,
  OptionItem,
  PageResult,
  PostOptionVO,
  RoleOptionVO,
  UserCreateRequest,
  UserDetailVO,
  UserExportRequest,
  UserQuery,
  UserResetPasswordRequest,
  UserUpdateRequest,
  UserVO,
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

import SysUserView from '../index.vue';
import {
  buildAssignablePostOptions,
  buildUserDeptTreeOptions,
  buildUserDrawerPayload,
  buildUserExportPayload,
  canSelectUserRow,
  filterAssignableRoles,
  normalizeUserSearchQuery,
  PHONE_QUERY_PLACEHOLDER,
  resolveUserRowProtection,
  validateUserPhoneQuery,
} from '../user-helper';

const userApiMocks = vi.hoisted(() => ({
  createUserApi: vi.fn<(data: UserCreateRequest) => Promise<string>>(),
  deleteUsersApi: vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  downloadImportFeedbackApi:
    vi.fn<(token: string) => Promise<BlobDownloadResult>>(),
  downloadUserImportTemplateApi: vi.fn<() => Promise<BlobDownloadResult>>(),
  exportUsersApi:
    vi.fn<(data?: UserExportRequest) => Promise<BlobDownloadResult>>(),
  getConfigByKeyApi: vi.fn<(key: string) => Promise<null | string>>(),
  getDeptOptionsApi: vi.fn<() => Promise<DeptTreeVO[]>>(),
  getDictDataByTypeApi:
    vi.fn<(type: string) => Promise<Partial<DictDataOptionVO>[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getPostOptionsApi: vi.fn<() => Promise<PostOptionVO[]>>(),
  getRoleOptionsApi: vi.fn<() => Promise<RoleOptionVO[]>>(),
  getUserDetailApi: vi.fn<(id: string) => Promise<UserDetailVO>>(),
  getUserPageApi: vi.fn<(params?: UserQuery) => Promise<PageResult<UserVO>>>(),
  importUsersApi: vi.fn<(file: File) => Promise<ImportResultVO>>(),
  resetUserPasswordApi:
    vi.fn<(id: string, data?: UserResetPasswordRequest) => Promise<void>>(),
  updateUserApi: vi.fn<(data: UserUpdateRequest) => Promise<void>>(),
  updateUserStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createUserApi: userApiMocks.createUserApi,
    deleteUsersApi: userApiMocks.deleteUsersApi,
    downloadImportFeedbackApi: userApiMocks.downloadImportFeedbackApi,
    downloadUserImportTemplateApi: userApiMocks.downloadUserImportTemplateApi,
    exportUsersApi: userApiMocks.exportUsersApi,
    getConfigByKeyApi: userApiMocks.getConfigByKeyApi,
    getDeptOptionsApi: userApiMocks.getDeptOptionsApi,
    getDictDataByTypeApi: userApiMocks.getDictDataByTypeApi,
    getEnumByNameApi: userApiMocks.getEnumByNameApi,
    getEnumsBatchApi: userApiMocks.getEnumsBatchApi,
    getPostOptionsApi: userApiMocks.getPostOptionsApi,
    getRoleOptionsApi: userApiMocks.getRoleOptionsApi,
    getUserDetailApi: userApiMocks.getUserDetailApi,
    getUserPageApi: userApiMocks.getUserPageApi,
    importUsersApi: userApiMocks.importUsersApi,
    resetUserPasswordApi: userApiMocks.resetUserPasswordApi,
    updateUserApi: userApiMocks.updateUserApi,
    updateUserStatusApi: userApiMocks.updateUserStatusApi,
  };
});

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
          deptName: '市场部',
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

function createSampleUsers(): UserVO[] {
  return [
    {
      avatar: null,
      builtinSuperAdmin: true,
      createTime: '2026-11-30 09:00:00',
      deptId: '100',
      deptName: '阿腾科技',
      email: 'su***@example.com',
      gender: '0',
      id: '1',
      nickname: '超级管理员',
      phone: '138****8000',
      status: 0,
      tenantId: '0',
      username: 'super',
    },
    {
      avatar: null,
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:05:00',
      deptId: '101',
      deptName: '研发部',
      email: 'self@example.com',
      gender: '0',
      id: '1001',
      nickname: '当前操作员',
      phone: '13912345678',
      status: 0,
      tenantId: '0',
      username: 'operator',
    },
    {
      avatar: null,
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:10:00',
      deptId: '101',
      deptName: '研发部',
      email: 'li***@example.com',
      gender: '1',
      id: '1002',
      nickname: '李四',
      phone: '137****9000',
      status: 0,
      tenantId: '0',
      username: 'lisi',
    },
  ];
}

async function mountUserPage(options: {
  activeTenantId?: string;
  currentUserId?: string;
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysUserView) });
  await initStores(app, { namespace: `user-test-${Date.now()}` });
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
    realName: 'Tester',
    roles: options.roles ?? [],
    userId: options.currentUserId ?? '1001',
    username: 'operator',
  });
  sessionStore.setTenantEnabled(true);
  tenantStore.initForUser({
    nickname: 'Tester',
    passwordNeedsChange: false,
    permissions: options.permissions ?? [],
    roles: options.roles ?? [],
    tenantId: options.activeTenantId ?? '0',
    tenantName: '平台默认租户',
    userId: options.currentUserId ?? '1001',
    username: 'operator',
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

describe('/system/user split layout & RBAC user management', () => {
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
    userApiMocks.getDeptOptionsApi.mockResolvedValue(createSampleDeptTree());
    userApiMocks.getPostOptionsApi.mockResolvedValue([
      { id: '301', postCode: 'DEV', postName: '开发工程师', status: 0 },
    ]);
    userApiMocks.getRoleOptionsApi.mockResolvedValue([
      { id: '1', roleKey: 'super_admin', roleName: '超级管理员' },
      { id: '2', roleKey: 'dept_manager', roleName: '部门主管' },
    ]);
    userApiMocks.getConfigByKeyApi.mockResolvedValue('InitPwd!123');
    userApiMocks.getDictDataByTypeApi.mockResolvedValue([
      { dictLabel: '男', dictValue: '0', isDefault: 0, sort: 1, status: 0 },
      { dictLabel: '女', dictValue: '1', isDefault: 0, sort: 2, status: 0 },
      { dictLabel: '未知', dictValue: '2', isDefault: 1, sort: 3, status: 0 },
    ]);
    userApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
    });
    userApiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('user-helper enforces super/self protection, disabled fallback options, role filtering, phone validation, and export payload', () => {
    const superRow = { builtinSuperAdmin: true, id: '1' };
    const selfRow = { builtinSuperAdmin: false, id: '1001' };
    const normalRow = { builtinSuperAdmin: false, id: '1002' };

    expect(resolveUserRowProtection(superRow, '1001', false)).toMatchObject({
      canEdit: false,
      canResetPassword: false,
      mutableStatusOrDelete: false,
    });
    expect(resolveUserRowProtection(superRow, '1001', true).canEdit).toBe(true);
    expect(resolveUserRowProtection(selfRow, '1001', true)).toMatchObject({
      canEdit: true,
      canResetPassword: true,
      isProtectedSelf: true,
      mutableStatusOrDelete: false,
    });
    expect(canSelectUserRow(superRow, '1001')).toBe(false);
    expect(canSelectUserRow(selfRow, '1001')).toBe(false);
    expect(canSelectUserRow(normalRow, '1001')).toBe(true);

    // 停用原归属部门与岗位回显兜底
    const deptOpts = buildUserDeptTreeOptions(
      createSampleDeptTree(),
      '999',
      '已撤并部门',
    );
    expect(deptOpts[0]?.id).toBe('999');
    expect(deptOpts[0]?.status).toBe(1);

    const postOpts = buildAssignablePostOptions(
      [{ id: '301', postCode: 'DEV', postName: '开发', status: 0 }],
      ['301', '399'],
    );
    expect(postOpts.find((p) => p.id === '399')).toMatchObject({
      disabled: true,
      status: 1,
    });

    // 非平台超管过滤 super_admin 角色；编辑超管时锁定 super_admin 选项
    const filtered = filterAssignableRoles(
      [
        { id: '1', roleKey: 'super_admin', roleName: '超管' },
        { id: '2', roleKey: 'ops', roleName: '运维' },
      ],
      false,
      [],
      false,
    );
    expect(filtered.map((r) => r.id)).toEqual(['2']);
    const lockedSuper = filterAssignableRoles(
      [{ id: '1', roleKey: 'super_admin', roleName: '超管' }],
      true,
      ['1'],
      true,
    );
    expect(lockedSuper[0]?.disabled).toBe(true);

    expect(validateUserPhoneQuery('13800')).toContain('11 位');
    expect(validateUserPhoneQuery('13800138000')).toBeNull();
    expect(validateUserPhoneQuery('')).toBeNull();
    expect(PHONE_QUERY_PLACEHOLDER).toBe('请输入 11 位手机号');

    expect(
      buildUserExportPayload(
        { ids: ['1002'], scope: 'selected' },
        { username: 'li' },
      ),
    ).toEqual({ ids: ['1002'] });
    expect(
      buildUserExportPayload(
        { scope: 'all' },
        { deptId: '101', phone: '13800138000', username: ' li ' },
      ),
    ).toEqual({
      beginTime: undefined,
      deptId: '101',
      endTime: undefined,
      phone: '13800138000',
      status: undefined,
      username: 'li',
    });

    expect(
      normalizeUserSearchQuery({
        createTimeRange: ['2026-11-01 00:00:00', '2026-11-30 23:59:59'],
        phone: ' 13800138000 ',
        username: ' lisi ',
      }),
    ).toEqual({
      beginTime: '2026-11-01 00:00:00',
      endTime: '2026-11-30 23:59:59',
      phone: '13800138000',
      status: undefined,
      username: 'lisi',
    });
  });

  it('renders masked contacts and protects super_admin and current user rows', async () => {
    userApiMocks.getUserPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleUsers(),
      size: 10,
      total: 3,
    });

    const { cleanup, container } = await mountUserPage({
      currentUserId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('超级管理员');
        expect(container.textContent).toContain('当前操作员');
        expect(container.textContent).toContain('李四');
      });

      // 敏感手机号列表脱敏展示，禁止泄漏明文 13912345678
      expect(container.textContent).toContain('139****5678');
      expect(container.textContent).not.toContain('13912345678');

      const superSwitch = container.querySelector(
        '[data-testid="user-status-switch-1"]',
      ) as HTMLButtonElement;
      const selfSwitch = container.querySelector(
        '[data-testid="user-status-switch-1001"]',
      ) as HTMLButtonElement;
      const normalSwitch = container.querySelector(
        '[data-testid="user-status-switch-1002"]',
      ) as HTMLButtonElement;
      expect(superSwitch.disabled).toBe(true);
      expect(selfSwitch.disabled).toBe(true);
      expect(normalSwitch.disabled).toBe(false);

      const superDelete = container.querySelector(
        '[data-testid="user-delete-btn-1"]',
      ) as HTMLButtonElement;
      const selfDelete = container.querySelector(
        '[data-testid="user-delete-btn-1001"]',
      ) as HTMLButtonElement;
      const normalDelete = container.querySelector(
        '[data-testid="user-delete-btn-1002"]',
      ) as HTMLButtonElement;
      expect(superDelete.disabled).toBe(true);
      expect(selfDelete.disabled).toBe(true);
      expect(normalDelete.disabled).toBe(false);
    } finally {
      cleanup();
    }
  });

  it('filters right user table by left dept tree click/reset and validates 11-digit exact phone query', async () => {
    userApiMocks.getUserPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleUsers(),
      size: 10,
      total: 3,
    });

    const { cleanup, container } = await mountUserPage({
      currentUserId: '1001',
      permissions: ['system:user:list'],
      roles: ['viewer'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('阿腾科技');
        expect(container.textContent).toContain('研发部');
      });

      // 点击左侧部门树节点筛选
      const deptNode = [
        ...container.querySelectorAll(
          '[data-testid="user-dept-tree"] .ant-tree-node-content-wrapper',
        ),
      ].find((el) => el.textContent?.includes('研发部')) as HTMLElement;
      expect(deptNode).toBeDefined();
      deptNode.click();

      await vi.waitFor(() => {
        expect(userApiMocks.getUserPageApi).toHaveBeenCalledWith(
          expect.objectContaining({ deptId: '101' }),
        );
        expect(
          container.querySelector('[data-testid="user-active-dept-capsule"]')
            ?.textContent,
        ).toContain('研发部');
      });

      // 重置部门筛选
      const resetBtn = container.querySelector(
        '[data-testid="user-dept-reset-btn"]',
      ) as HTMLButtonElement;
      resetBtn.click();
      await vi.waitFor(() => {
        const lastCall = userApiMocks.getUserPageApi.mock.calls.at(-1)?.[0];
        expect(lastCall?.deptId).toBeUndefined();
      });

      // 非 11 位残缺手机号触发精确查询提示校验并拦截查询
      const prevCalls = userApiMocks.getUserPageApi.mock.calls.length;
      setFieldInput(container, 'user-query-phone', '13800');
      const searchBtn = [
        ...(container.querySelector('form')?.querySelectorAll('button') ?? []),
      ].find((b) => {
        const label = b.textContent?.replaceAll(/\s+/g, '') ?? '';
        return label.includes('搜索') || label.includes('Search');
      }) as HTMLButtonElement;
      expect(searchBtn).toBeDefined();
      searchBtn.click();

      await vi.waitFor(() => {
        expect(container.textContent).toContain('11 位');
      });
      expect(userApiMocks.getUserPageApi.mock.calls.length).toBe(prevCalls);
    } finally {
      cleanup();
    }
  });

  it('supports create with initPassword policy, plaintext edit with self-role lock, password reset, and Excel import/export', async () => {
    userApiMocks.getUserPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleUsers(),
      size: 10,
      total: 3,
    });
    userApiMocks.createUserApi.mockResolvedValue('1099');
    userApiMocks.getUserDetailApi.mockResolvedValue({
      avatar: null,
      builtinSuperAdmin: false,
      createTime: '2026-11-30 09:05:00',
      deptId: '101',
      deptName: '研发部',
      email: 'self@example.com',
      gender: '0',
      id: '1001',
      nickname: '当前操作员',
      phone: '13912345678',
      postIds: ['301'],
      remark: '本人',
      roleIds: ['2'],
      status: 0,
      tenantId: '0',
      username: 'operator',
    });
    userApiMocks.updateUserApi.mockResolvedValue(undefined);
    userApiMocks.resetUserPasswordApi.mockResolvedValue(undefined);
    userApiMocks.importUsersApi.mockResolvedValue({
      errors: [
        {
          columnName: '用户账号',
          errorMessage: '账号已存在',
          rawValue: 'lisi',
          rowNum: 2,
        },
      ],
      failCount: 1,
      feedbackToken: 'fb-user-123',
      successCount: 0,
      totalCount: 1,
    });
    const feedbackBlob = new Blob(['annotated'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    userApiMocks.downloadImportFeedbackApi.mockResolvedValue({
      blob: feedbackBlob,
      filename: '用户批注.xlsx',
    });
    const exportBlob = new Blob(['exported'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    userApiMocks.exportUsersApi.mockResolvedValue({
      blob: exportBlob,
      filename: '用户数据.xlsx',
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(Modal, 'confirm').mockImplementation((cfg: any) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountUserPage({
      currentUserId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('李四');
      });

      // 1. 新增用户预填初始密码并保存
      const addBtn = container.querySelector(
        '[data-testid="user-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector('[data-testid="user-form-drawer"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      setFieldInput(document.body, 'user-form-username', 'wangwu');
      setFieldInput(document.body, 'user-form-nickname', '王五');
      await nextTick();

      const saveUserBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存用户'),
      ) as HTMLButtonElement;
      saveUserBtn.click();

      await vi.waitFor(() => {
        expect(userApiMocks.createUserApi).toHaveBeenCalledWith(
          expect.objectContaining({
            nickname: '王五',
            password: 'InitPwd!123',
            username: 'wangwu',
          }),
          expect.anything(),
        );
      });

      // 2. 编辑当前本人账号（1001）：详情真明文回显且角色选择锁定
      const editSelfBtn = container.querySelector(
        '[data-testid="user-edit-btn-1001"]',
      ) as HTMLButtonElement;
      editSelfBtn.click();

      await vi.waitFor(() => {
        expect(userApiMocks.getUserDetailApi).toHaveBeenCalledWith('1001');
        expect(
          document.body.querySelector(
            '[data-testid="user-self-role-lock-hint"]',
          ),
        ).not.toBeNull();
      });
      const phoneInput = document.body.querySelector(
        '[data-testid="user-form-phone"]',
      ) as HTMLInputElement;
      expect(phoneInput.value).toBe('13912345678');

      // 岗位与角色下拉通过 :options 正常映射展示名称，避免回显原始数字 ID
      const postsSelect = document.body.querySelector(
        '[data-testid="user-form-posts"]',
      );
      const rolesSelect = document.body.querySelector(
        '[data-testid="user-form-roles"]',
      );
      expect(postsSelect?.textContent).toContain('开发工程师');
      expect(rolesSelect?.textContent).toContain('部门主管');
      expect(rolesSelect?.textContent?.trim()).not.toBe('2');

      const deptSelect = document.body.querySelector(
        '[data-testid="user-form-dept"]',
      ) as HTMLElement | null;
      expect(deptSelect).not.toBeNull();
      const deptInput = deptSelect?.querySelector<HTMLInputElement>('input');
      deptInput?.focus();
      deptInput?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await nextTick();
      const deptLiveRegion = deptSelect?.parentElement?.querySelector(
        '[aria-live="polite"]',
      );
      expect(deptLiveRegion?.textContent).toContain('研发部');
      expect(deptLiveRegion?.textContent).not.toContain('[object Object]');

      const closeEditBtn = [...document.body.querySelectorAll('button')].find(
        (b) => {
          const label = b.textContent?.replaceAll(/\s+/g, '') ?? '';
          return label.includes('取消') || label.includes('Cancel');
        },
      ) as HTMLButtonElement;
      expect(closeEditBtn).toBeDefined();
      closeEditBtn.click();

      // 3. 重置密码弹窗提交
      const resetPwdBtn = container.querySelector(
        '[data-testid="user-reset-pwd-btn-1002"]',
      ) as HTMLButtonElement;
      resetPwdBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="user-reset-pwd-modal"]'),
        ).not.toBeNull();
      });

      const confirmResetBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((b) => b.textContent?.includes('确认重置')) as HTMLButtonElement;
      confirmResetBtn.click();

      await vi.waitFor(() => {
        expect(userApiMocks.resetUserPasswordApi).toHaveBeenCalledWith(
          '1002',
          { password: 'InitPwd!123' },
          { silentError: true },
        );
      });
    } finally {
      cleanup();
    }
  }, 15_000);

  it('supports user Excel import error feedback, annotated download, and export', async () => {
    userApiMocks.getDeptOptionsApi.mockResolvedValue(createSampleDeptTree());
    userApiMocks.getUserPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleUsers(),
      size: 10,
      total: 3,
    });
    userApiMocks.importUsersApi.mockResolvedValue({
      errors: [
        {
          columnName: '用户账号',
          errorMessage: '账号已存在',
          rawValue: 'lisi',
          rowNum: 2,
        },
      ],
      failCount: 1,
      feedbackToken: 'fb-user-123',
      successCount: 0,
      totalCount: 1,
    });
    const feedbackBlob = new Blob(['annotated'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    userApiMocks.downloadImportFeedbackApi.mockResolvedValue({
      blob: feedbackBlob,
      filename: '用户批注.xlsx',
    });
    const exportBlob = new Blob(['exported'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    userApiMocks.exportUsersApi.mockResolvedValue({
      blob: exportBlob,
      filename: '用户数据.xlsx',
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const { cleanup, container } = await mountUserPage({
      currentUserId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('李四');
      });

      const importBtn = container.querySelector(
        '[data-testid="user-import-btn"]',
      ) as HTMLButtonElement;
      importBtn.click();

      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector(
              '[data-testid="excel-import-upload"] input[type="file"]',
            ),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      const fileInput = document.body.querySelector(
        '[data-testid="excel-import-upload"] input[type="file"]',
      ) as HTMLInputElement;
      const xlsxFile = new File(['xlsx'], 'import.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [xlsxFile],
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="excel-feedback-modal"]')
            ?.textContent,
        ).toContain('账号已存在');
      });

      const fbDownloadBtn = document.body.querySelector(
        '[data-testid="excel-feedback-download-btn"]',
      ) as HTMLButtonElement;
      fbDownloadBtn.click();
      await vi.waitFor(() => {
        expect(userApiMocks.downloadImportFeedbackApi).toHaveBeenCalledWith(
          'fb-user-123',
        );
      });

      const exportBtn = container.querySelector(
        '[data-testid="user-export-btn"]',
      ) as HTMLButtonElement;
      exportBtn.click();
      await vi.waitFor(() => {
        expect(userApiMocks.exportUsersApi).toHaveBeenCalled();
      });
    } finally {
      cleanup();
    }
  });

  it('allows empty create password fallback to null, blocks whitespace password, and clears query cache on reset', async () => {
    userApiMocks.getDeptOptionsApi.mockResolvedValue(createSampleDeptTree());
    userApiMocks.getPostOptionsApi.mockResolvedValue([
      { id: '301', postCode: 'dev', postName: '研发工程师', status: 0 },
    ]);
    userApiMocks.getRoleOptionsApi.mockResolvedValue([
      { id: '2', roleKey: 'dept_mgr', roleName: '部门主管' },
    ]);
    userApiMocks.getUserPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleUsers(),
      size: 10,
      total: 3,
    });
    userApiMocks.getConfigByKeyApi.mockResolvedValue('InitPwd!123');
    userApiMocks.createUserApi.mockResolvedValue('1099');
    userApiMocks.exportUsersApi.mockResolvedValue({
      blob: new Blob(['exported'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      filename: '用户数据.xlsx',
    });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const emptyPwdResult = buildUserDrawerPayload('create', {
      email: '',
      gender: '2',
      nickname: '空密码用户',
      password: '',
      phone: '',
      postIds: [],
      remark: '',
      roleIds: [],
      status: 0,
      username: 'emptypwd',
    });
    expect(emptyPwdResult).toMatchObject({
      data: { password: null },
      mode: 'create',
    });

    const { cleanup, container } = await mountUserPage({
      currentUserId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('李四');
      });

      const addBtn = container.querySelector(
        '[data-testid="user-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="user-form-password"]'),
        ).not.toBeNull();
      });

      setFieldInput(document.body, 'user-form-username', 'emptypwd_ui');
      setFieldInput(document.body, 'user-form-nickname', '留空密码用户');
      setFieldInput(document.body, 'user-form-password', '   ');
      await nextTick();

      const saveEmptyBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存用户'),
      ) as HTMLButtonElement;
      saveEmptyBtn.click();
      await nextTick();
      await new Promise((r) => setTimeout(r, 40));
      expect(userApiMocks.createUserApi).not.toHaveBeenCalled();

      setFieldInput(document.body, 'user-form-password', '');
      await nextTick();
      saveEmptyBtn.click();
      await vi.waitFor(() => {
        expect(userApiMocks.createUserApi).toHaveBeenCalledWith(
          expect.objectContaining({
            nickname: '留空密码用户',
            password: null,
            username: 'emptypwd_ui',
          }),
          expect.anything(),
        );
      });

      setFieldInput(container, 'user-query-username', 'lisi');
      const searchBtn = [
        ...(container.querySelector('form')?.querySelectorAll('button') ?? []),
      ].find((b) => {
        const label = b.textContent?.replaceAll(/\s+/g, '') ?? '';
        return label.includes('搜索') || label.includes('Search');
      }) as HTMLButtonElement;
      searchBtn.click();
      await vi.waitFor(() => {
        expect(userApiMocks.getUserPageApi).toHaveBeenCalledWith(
          expect.objectContaining({ username: 'lisi' }),
        );
      });

      const resetSearchBtn = [
        ...(container.querySelector('form')?.querySelectorAll('button') ?? []),
      ].find((b) => {
        const label = b.textContent?.replaceAll(/\s+/g, '') ?? '';
        return label.includes('重置') || label.includes('Reset');
      }) as HTMLButtonElement;
      expect(resetSearchBtn).toBeDefined();
      resetSearchBtn.click();

      await vi.waitFor(() => {
        const lastQuery = userApiMocks.getUserPageApi.mock.calls.at(-1)?.[0];
        expect(lastQuery?.username).toBeUndefined();
      });

      const exportBtn = container.querySelector(
        '[data-testid="user-export-btn"]',
      ) as HTMLButtonElement;
      exportBtn.click();
      await vi.waitFor(() => {
        expect(userApiMocks.exportUsersApi).toHaveBeenCalledTimes(1);
      });
      const lastExportPayload =
        userApiMocks.exportUsersApi.mock.calls.at(-1)?.[0];
      expect(lastExportPayload?.username).toBeUndefined();
    } finally {
      cleanup();
    }
  }, 15_000);
});
