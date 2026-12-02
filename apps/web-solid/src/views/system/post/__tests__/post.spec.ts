import type {
  OptionItem,
  PageResult,
  PostQuery,
  PostSaveRequest,
  PostVO,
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

import SysPostView from '../index.vue';

const postApiMocks = vi.hoisted(() => ({
  createPostApi: vi.fn<(data: PostSaveRequest) => Promise<string>>(),
  deletePostsApi: vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getPostDetailApi: vi.fn<(id: string) => Promise<PostVO>>(),
  getPostPageApi: vi.fn<(params?: PostQuery) => Promise<PageResult<PostVO>>>(),
  updatePostApi: vi.fn<(data: PostSaveRequest) => Promise<void>>(),
  updatePostStatusApi: vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createPostApi: postApiMocks.createPostApi,
    deletePostsApi: postApiMocks.deletePostsApi,
    getEnumByNameApi: postApiMocks.getEnumByNameApi,
    getEnumsBatchApi: postApiMocks.getEnumsBatchApi,
    getPostDetailApi: postApiMocks.getPostDetailApi,
    getPostPageApi: postApiMocks.getPostPageApi,
    updatePostApi: postApiMocks.updatePostApi,
    updatePostStatusApi: postApiMocks.updatePostStatusApi,
  };
});

function createSamplePost(overrides: Partial<PostVO> = {}): PostVO {
  return {
    createTime: '2026-11-29 10:00:00',
    id: '9001001',
    postCode: 'CTO',
    postName: '首席技术官',
    remark: '技术委员会负责人',
    sort: 1,
    status: 0,
    ...overrides,
  };
}

async function mountPostPage(options: {
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysPostView) });
  await initStores(app, { namespace: `post-test-${Date.now()}` });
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

describe('/system/post CRUD view', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    postApiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
    postApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: [
        { code: 0, label: '正常' },
        { code: 1, label: '停用' },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads paginated posts, enforces permission directives, and disables status switch without update permission', async () => {
    postApiMocks.getPostPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: [
        createSamplePost(),
        createSamplePost({
          id: '9001002',
          postCode: 'PM',
          postName: '产品经理',
          sort: 2,
          status: 1,
        }),
      ],
      size: 10,
      total: 2,
    });

    const { cleanup, container } = await mountPostPage({
      permissions: ['system:post:list'],
      roles: ['viewer'],
    });

    try {
      await vi.waitFor(() => {
        expect(postApiMocks.getPostPageApi).toHaveBeenCalled();
        expect(container.textContent).toContain('首席技术官');
        expect(container.textContent).toContain('产品经理');
      });

      // 仅 list 权限时，新增、批量删除、编辑与删除按钮均被指令移除，且行内状态开关禁用
      expect(
        container.querySelector('[data-testid="post-add-btn"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="post-batch-delete-btn"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="post-edit-btn-9001001"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="post-delete-btn-9001001"]'),
      ).toBeNull();

      const switchEl = container.querySelector(
        '[data-testid="post-status-switch-9001001"]',
      ) as HTMLButtonElement | null;
      expect(switchEl).not.toBeNull();
      expect(switchEl?.disabled).toBe(true);
    } finally {
      cleanup();
    }
  });

  it('supports create validation, edit detail preload with 102002 inline error, status toggle, and delete actions', async () => {
    const initialRows = [
      createSamplePost(),
      createSamplePost({
        id: '9001002',
        postCode: 'HR_BP',
        postName: '人力伙伴',
        sort: 2,
        status: 1,
      }),
    ];
    postApiMocks.getPostPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: initialRows,
      size: 10,
      total: 2,
    });
    postApiMocks.createPostApi.mockResolvedValue('9001099');
    postApiMocks.getPostDetailApi.mockResolvedValue(createSamplePost());
    postApiMocks.updatePostApi
      .mockRejectedValueOnce(
        new AdminApiError({ code: 102_002, msg: '岗位编码在当前租户内已存在' }),
      )
      .mockResolvedValueOnce(undefined);
    postApiMocks.updatePostStatusApi.mockResolvedValue(undefined);
    postApiMocks.deletePostsApi.mockResolvedValue(undefined);

    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((cfg: any) => {
        void cfg?.onOk?.();
        return { destroy: vi.fn(), update: vi.fn() };
      });

    const { cleanup, container } = await mountPostPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('首席技术官');
      });

      // 1. 新增弹窗校验与保存
      const addBtn = container.querySelector(
        '[data-testid="post-add-btn"]',
      ) as HTMLButtonElement;
      expect(addBtn).not.toBeNull();
      addBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="post-form-modal"]'),
        ).not.toBeNull();
      });

      // 输入非法岗位编码拦截不发请求
      setFieldInput(document.body, 'post-form-code', '非法编码!');
      setFieldInput(document.body, 'post-form-name', '测试岗位');

      const confirmCreateBtn = [
        ...document.body.querySelectorAll('button'),
      ].find((btn) => btn.textContent?.includes('保存岗位'));
      expect(confirmCreateBtn).toBeDefined();
      confirmCreateBtn?.click();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain(
          '岗位编码须为 2~64 位字母、数字、下划线或短横线',
        );
      });
      expect(postApiMocks.createPostApi).not.toHaveBeenCalled();

      // 修正为合法输入后提交
      setFieldInput(document.body, 'post-form-code', 'ARCH_01');
      setFieldInput(document.body, 'post-form-name', '系统架构师');
      setFieldInput(document.body, 'post-form-remark', '负责核心架构');
      confirmCreateBtn?.click();

      await vi.waitFor(() => {
        expect(postApiMocks.createPostApi).toHaveBeenCalledWith(
          {
            id: undefined,
            postCode: 'ARCH_01',
            postName: '系统架构师',
            remark: '负责核心架构',
            sort: 0,
            status: 0,
          },
          { silentError: true },
        );
      });

      // 等待弹窗关闭
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="post-form-modal"]'),
        ).toBeNull();
      });

      // 2. 编辑弹窗先拉取详情，遇 102002 保留弹窗与草稿并内联提示
      const editBtn = container.querySelector(
        '[data-testid="post-edit-btn-9001001"]',
      ) as HTMLButtonElement;
      expect(editBtn).not.toBeNull();
      editBtn.click();

      await vi.waitFor(() => {
        expect(postApiMocks.getPostDetailApi).toHaveBeenCalledWith('9001001');
        expect(
          document.body.querySelector('[data-testid="post-form-modal"]'),
        ).not.toBeNull();
      });

      const confirmEditBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存岗位'),
      );
      confirmEditBtn?.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="post-form-error"]')
            ?.textContent,
        ).toContain('岗位编码在当前租户内已存在');
      });

      // 再次点击保存成功关闭
      confirmEditBtn?.click();
      await vi.waitFor(() => {
        expect(postApiMocks.updatePostApi).toHaveBeenCalledTimes(2);
        expect(
          document.body.querySelector('[data-testid="post-form-modal"]'),
        ).toBeNull();
      });

      // 3. 状态切换确认后触发 updatePostStatusApi
      const switchBtn = container.querySelector(
        '[data-testid="post-status-switch-9001001"]',
      ) as HTMLButtonElement;
      switchBtn.click();
      await vi.waitFor(() => {
        expect(confirmSpy).toHaveBeenCalled();
        expect(postApiMocks.updatePostStatusApi).toHaveBeenCalledWith(
          '9001001',
          1,
        );
      });

      // 4. 单行删除确认后触发 deletePostsApi
      const deleteBtn = container.querySelector(
        '[data-testid="post-delete-btn-9001002"]',
      ) as HTMLButtonElement;
      deleteBtn.click();
      await vi.waitFor(() => {
        expect(postApiMocks.deletePostsApi).toHaveBeenCalledWith('9001002');
      });

      // 5. 全选批量删除确认后触发 deletePostsApi 数组载荷
      const headerCheckbox = container.querySelector(
        '.vxe-table--header-wrapper .vxe-cell--checkbox',
      ) as HTMLElement | null;
      expect(headerCheckbox).not.toBeNull();
      headerCheckbox?.click();
      await nextTick();
      const batchDeleteBtn = container.querySelector(
        '[data-testid="post-batch-delete-btn"]',
      ) as HTMLButtonElement | null;
      expect(batchDeleteBtn).not.toBeNull();
      expect(batchDeleteBtn?.disabled).toBe(false);
      batchDeleteBtn?.click();
      await vi.waitFor(() => {
        expect(postApiMocks.deletePostsApi).toHaveBeenLastCalledWith([
          '9001001',
          '9001002',
        ]);
      });

      // 6. 条件筛选提交传递后端 PostQuery 契约
      setFieldInput(container, 'post-query-code', 'CTO');
      const formButtons = [
        ...(container.querySelector('form')?.querySelectorAll('button') ?? []),
      ];
      const searchBtn = formButtons.at(-1);
      expect(searchBtn).toBeDefined();
      expect(['搜索', 'Search']).toContain(
        searchBtn?.textContent?.replaceAll(/\s+/g, ''),
      );
      searchBtn?.click();
      await vi.waitFor(() => {
        expect(postApiMocks.getPostPageApi).toHaveBeenLastCalledWith(
          expect.objectContaining({
            current: 1,
            postCode: 'CTO',
            size: 10,
          }),
        );
      });

      await nextTick();
    } finally {
      cleanup();
    }
  });
});
