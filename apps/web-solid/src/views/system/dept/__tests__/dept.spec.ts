import type {
  DeptQuery,
  DeptSaveRequest,
  DeptTreeVO,
  DeptVO,
  OptionItem,
  UserOptionVO,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError } from '#/api';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import SysDeptView from '../index.vue';

const deptApiMocks = vi.hoisted(() => ({
  createDeptApi: vi.fn<(data: DeptSaveRequest) => Promise<string>>(),
  deleteDeptApi: vi.fn<(id: string) => Promise<void>>(),
  getDeptDetailApi: vi.fn<(id: string) => Promise<DeptVO>>(),
  getDeptTreeApi: vi.fn<(params?: DeptQuery) => Promise<DeptTreeVO[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getUserOptionsApi: vi.fn<(keyword?: string) => Promise<UserOptionVO[]>>(),
  updateDeptApi: vi.fn<(data: DeptSaveRequest) => Promise<void>>(),
  updateDeptStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createDeptApi: deptApiMocks.createDeptApi,
    deleteDeptApi: deptApiMocks.deleteDeptApi,
    getDeptDetailApi: deptApiMocks.getDeptDetailApi,
    getDeptTreeApi: deptApiMocks.getDeptTreeApi,
    getEnumByNameApi: deptApiMocks.getEnumByNameApi,
    getEnumsBatchApi: deptApiMocks.getEnumsBatchApi,
    getUserOptionsApi: deptApiMocks.getUserOptionsApi,
    updateDeptApi: deptApiMocks.updateDeptApi,
    updateDeptStatusApi: deptApiMocks.updateDeptStatusApi,
  };
});

function createDeferred<T>() {
  let resolveFn!: (value: T) => void;
  let rejectFn!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  return { promise, reject: rejectFn, resolve: resolveFn };
}

function createSampleDeptTree(): DeptTreeVO[] {
  return [
    {
      ancestors: '0',
      children: [
        {
          ancestors: '0,100',
          children: [
            {
              ancestors: '0,100,101',
              children: [],
              createTime: '2026-11-29 09:30:00',
              deptName: '平台架构组',
              email: 'arch@example.com',
              id: '1011',
              leaderNickname: '李四',
              leaderUserId: '2002',
              leaderUsername: 'lisi',
              parentId: '101',
              phone: '13912345678',
              sort: 1,
              status: 0,
            },
          ],
          createTime: '2026-11-29 09:10:00',
          deptName: '研发部',
          email: 'rd***@example.com',
          id: '101',
          leaderNickname: '张三',
          leaderUserId: '2001',
          leaderUsername: 'zhangsan',
          parentId: '100',
          phone: '138****8000',
          sort: 1,
          status: 0,
        },
        {
          ancestors: '0,100',
          children: [],
          createTime: '2026-11-29 09:20:00',
          deptName: '历史测试部',
          email: null,
          id: '102',
          leaderNickname: null,
          leaderUserId: null,
          leaderUsername: null,
          parentId: '100',
          phone: null,
          sort: 2,
          status: 1,
        },
      ],
      createTime: '2026-11-29 09:00:00',
      deptName: '阿腾科技',
      email: 'hq***@example.com',
      id: '100',
      leaderNickname: '阿腾',
      leaderUserId: '1',
      leaderUsername: 'admin',
      parentId: '0',
      phone: '137****9000',
      sort: 1,
      status: 0,
    },
  ];
}

async function mountDeptPage(options: {
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysDeptView) });
  await initStores(app, { namespace: `dept-test-${Date.now()}` });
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

describe('/system/dept tree CRUD view', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    deptApiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
    deptApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders masked phones safely, enforces permission directives, and disables child add on inactive dept', async () => {
    deptApiMocks.getDeptTreeApi.mockResolvedValue(createSampleDeptTree());

    const viewer = await mountDeptPage({
      permissions: ['system:dept:list'],
      roles: ['viewer'],
    });
    try {
      await vi.waitFor(() => {
        expect(viewer.container.textContent).toContain('阿腾科技');
        expect(viewer.container.textContent).toContain('研发部');
        expect(viewer.container.textContent).toContain('平台架构组');
      });

      // 已脱敏与兜底脱敏手机/邮箱展示正确
      expect(viewer.container.textContent).toContain('138****8000');
      expect(viewer.container.textContent).toContain('139****5678');
      expect(viewer.container.textContent).not.toContain('13912345678');
      expect(viewer.container.textContent).toContain('rd***@example.com');
      expect(viewer.container.textContent).toContain('ar***@example.com');
      expect(viewer.container.textContent).not.toContain('arch@example.com');

      // 仅查询权限时，操作按钮被指令移除且状态开关禁用
      expect(
        viewer.container.querySelector('[data-testid="dept-add-btn"]'),
      ).toBeNull();
      expect(
        viewer.container.querySelector('[data-testid="dept-edit-btn-101"]'),
      ).toBeNull();
      expect(
        viewer.container.querySelector('[data-testid="dept-delete-btn-101"]'),
      ).toBeNull();
      const switchEl = viewer.container.querySelector(
        '[data-testid="dept-status-switch-101"]',
      ) as HTMLButtonElement | null;
      expect(switchEl?.disabled).toBe(true);
    } finally {
      viewer.cleanup();
    }

    // 超管权限下验证停用部门（102）禁用“新增下级”及展开折叠切换
    const admin = await mountDeptPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });
    try {
      await vi.waitFor(() => {
        expect(admin.container.textContent).toContain('历史测试部');
      });

      const inactiveAddChildBtn = admin.container.querySelector(
        '[data-testid="dept-add-child-btn-102"]',
      ) as HTMLButtonElement | null;
      expect(inactiveAddChildBtn).not.toBeNull();
      expect(inactiveAddChildBtn?.disabled).toBe(true);

      const expandBtn = admin.container.querySelector(
        '[data-testid="dept-expand-toggle-btn"]',
      ) as HTMLButtonElement;
      expect(expandBtn.textContent).toContain('折叠全部');
      expandBtn.click();
      await nextTick();
      expect(expandBtn.textContent).toContain('展开全部');
    } finally {
      admin.cleanup();
    }
  });

  it('validates create modal fields, preserves draft on 102002 error, and closes after save', async () => {
    deptApiMocks.getDeptTreeApi.mockResolvedValue(createSampleDeptTree());
    deptApiMocks.getUserOptionsApi.mockResolvedValue([
      { nickname: '阿腾', userId: '1', username: 'admin' },
    ]);
    deptApiMocks.createDeptApi
      .mockRejectedValueOnce(
        new AdminApiError({ code: 102_002, msg: '同级部门下已存在同名部门' }),
      )
      .mockResolvedValueOnce('1099');

    const { cleanup, container } = await mountDeptPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('研发部');
      });

      const addChildBtn = container.querySelector(
        '[data-testid="dept-add-child-btn-100"]',
      ) as HTMLButtonElement;
      addChildBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="dept-form-modal"]'),
        ).not.toBeNull();
      });

      setFieldInput(document.body, 'dept-form-name', '短');
      setFieldInput(document.body, 'dept-form-email', 'bad-email');
      const saveBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存部门'),
      );
      expect(saveBtn).toBeDefined();
      saveBtn?.click();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain(
          '部门名称长度须在 2~50 个字符之间',
        );
        expect(document.body.textContent).toContain(
          '请输入合法电子邮箱（64 字符内）',
        );
      });
      expect(deptApiMocks.createDeptApi).not.toHaveBeenCalled();

      setFieldInput(document.body, 'dept-form-name', '研发/一组');
      saveBtn?.click();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain(
          '部门名称不能包含路径分隔符 /',
        );
      });
      expect(deptApiMocks.createDeptApi).not.toHaveBeenCalled();

      setFieldInput(document.body, 'dept-form-name', '产品设计部');
      setFieldInput(document.body, 'dept-form-phone', '13611112222');
      setFieldInput(document.body, 'dept-form-email', 'design@example.com');
      saveBtn?.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="dept-form-error"]')
            ?.textContent,
        ).toContain('同级部门下已存在同名部门');
      });

      saveBtn?.click();
      await vi.waitFor(() => {
        expect(deptApiMocks.createDeptApi).toHaveBeenCalledTimes(2);
        expect(deptApiMocks.createDeptApi).toHaveBeenLastCalledWith(
          expect.objectContaining({
            deptName: '产品设计部',
            email: 'design@example.com',
            parentId: '100',
            phone: '13611112222',
          }),
          { silentError: true },
        );
        expect(
          document.body.querySelector('[data-testid="dept-form-modal"]'),
        ).toBeNull();
      });
    } finally {
      cleanup();
    }
  });

  it('loads plaintext detail on edit, prevents subtree self-cycles, guards leader search race, and supports toggle/delete', async () => {
    deptApiMocks.getDeptTreeApi.mockResolvedValue(createSampleDeptTree());
    deptApiMocks.getUserOptionsApi.mockResolvedValue([
      { nickname: '阿腾', userId: '1', username: 'admin' },
    ]);
    deptApiMocks.getDeptDetailApi.mockResolvedValue({
      ancestors: '0,100',
      createTime: '2026-11-29 09:10:00',
      deptName: '研发部',
      email: 'rd@example.com',
      id: '101',
      leaderNickname: '张三',
      leaderUserId: '2001',
      leaderUsername: 'zhangsan',
      parentId: '100',
      phone: '13800138000',
      sort: 1,
      status: 0,
    });
    deptApiMocks.updateDeptApi.mockResolvedValue(undefined);
    deptApiMocks.updateDeptStatusApi.mockResolvedValue(undefined);
    deptApiMocks.deleteDeptApi.mockResolvedValue(undefined);

    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((cfg: any) => {
        void cfg?.onOk?.();
        return { destroy: vi.fn(), update: vi.fn() };
      });

    const { cleanup, container } = await mountDeptPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('研发部');
      });

      // 编辑部门：调用 GET /{id} 回填内存真明文，验证防自环禁选自身(101)与子孙(1011)，验证负责人异步检索防竞态
      const editBtn = container.querySelector(
        '[data-testid="dept-edit-btn-101"]',
      ) as HTMLButtonElement;
      editBtn.click();

      await vi.waitFor(() => {
        expect(deptApiMocks.getDeptDetailApi).toHaveBeenCalledWith('101');
        expect(
          document.body.querySelector('[data-testid="dept-form-modal"]'),
        ).not.toBeNull();
        expect(getFieldInput(document.body, 'dept-form-phone').value).toBe(
          '13800138000',
        );
        expect(getFieldInput(document.body, 'dept-form-email').value).toBe(
          'rd@example.com',
        );
      });

      // 打开上级部门树，确认自身「研发部」和子孙「平台架构组」均已禁用
      const treeSelectHost = document.body.querySelector(
        '[data-testid="dept-tree-select"]',
      ) as HTMLElement;
      const selectorEl =
        treeSelectHost.querySelector<HTMLElement>('.ant-select-selector') ??
        treeSelectHost;
      selectorEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      await vi.waitFor(() => {
        const disabledNodes = [
          ...document.body.querySelectorAll(
            '.ant-select-tree-treenode-disabled',
          ),
        ];
        expect(
          disabledNodes.some((node) => node.textContent?.includes('研发部')),
        ).toBe(true);
        expect(
          disabledNodes.some((node) =>
            node.textContent?.includes('平台架构组'),
          ),
        ).toBe(true);
      });

      // 负责人异步检索：先发慢请求 'z'，后发快请求 'wang' 并先返回，随后慢请求到达时必须丢弃
      const slowDeferred = createDeferred<UserOptionVO[]>();
      const fastDeferred = createDeferred<UserOptionVO[]>();
      deptApiMocks.getUserOptionsApi
        .mockReturnValueOnce(slowDeferred.promise)
        .mockReturnValueOnce(fastDeferred.promise);

      const leaderHost = document.body.querySelector(
        '[data-testid="dept-form-leader"]',
      ) as HTMLElement;
      const leaderSelector =
        leaderHost.querySelector<HTMLElement>('.ant-select-selector') ??
        leaderHost;
      leaderSelector.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true }),
      );
      await nextTick();
      const leaderSearchInput =
        leaderHost.querySelector<HTMLInputElement>('input');
      expect(leaderSearchInput).not.toBeNull();

      if (leaderSearchInput) {
        leaderSearchInput.value = 'z';
        leaderSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
        await nextTick();
        leaderSearchInput.value = 'wang';
        leaderSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      await vi.waitFor(() => {
        expect(deptApiMocks.getUserOptionsApi).toHaveBeenCalledWith('z');
        expect(deptApiMocks.getUserOptionsApi).toHaveBeenCalledWith('wang');
      });

      fastDeferred.resolve([
        { nickname: '王五', userId: '3003', username: 'wangwu' },
      ]);
      await nextTick();
      await vi.waitFor(() => {
        expect(document.body.textContent).toContain('王五 (wangwu)');
      });

      slowDeferred.resolve([
        { nickname: '过期用户', userId: '9999', username: 'stale' },
      ]);
      await nextTick();
      await nextTick();
      expect(document.body.textContent).not.toContain('过期用户');

      // 保存修改
      const saveEditBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存部门'),
      );
      saveEditBtn?.click();

      await vi.waitFor(() => {
        expect(deptApiMocks.updateDeptApi).toHaveBeenCalledWith(
          expect.objectContaining({
            deptName: '研发部',
            email: 'rd@example.com',
            id: '101',
            leaderUserId: '2001',
            parentId: '100',
            phone: '13800138000',
          }),
          { silentError: true },
        );
        expect(
          document.body.querySelector('[data-testid="dept-form-modal"]'),
        ).toBeNull();
      });

      // 3. 切换状态与删除部门
      const switchBtn = container.querySelector(
        '[data-testid="dept-status-switch-101"]',
      ) as HTMLButtonElement;
      switchBtn.click();
      await vi.waitFor(() => {
        expect(confirmSpy).toHaveBeenCalled();
        expect(deptApiMocks.updateDeptStatusApi).toHaveBeenCalledWith('101', 1);
      });

      const deleteBtn = container.querySelector(
        '[data-testid="dept-delete-btn-102"]',
      ) as HTMLButtonElement;
      deleteBtn.click();
      await vi.waitFor(() => {
        expect(deptApiMocks.deleteDeptApi).toHaveBeenCalledWith('102');
      });
    } finally {
      cleanup();
    }
  });
});
