import type { ExtFileQuery, ExtFileVO, FileAccessUrlVO } from '../api/file';

import type { OptionItem, PageResult } from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import {
  formatCopyAccessUrlMessage,
  formatFileSize,
  isFilePreviewSupported,
  MAX_BATCH_DELETE_COUNT,
  normalizeFileSearchQuery,
  resolveFilePreviewKind,
  TEXT_PREVIEW_MAX_BYTES,
} from '../file-helper';
import ExtFileView from '../views/index.vue';

/**
 * 文件与附件管理 VBen 视图及辅助纯函数单元测试。
 *
 * @author Ateng
 * @since 2026-12-04
 */

const fileApiMocks = vi.hoisted(() => ({
  deleteExtFilesApi:
    vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getExtFileAccessUrlApi:
    vi.fn<
      (
        id: string,
        options?: { disposition?: 'attachment' | 'inline' },
      ) => Promise<FileAccessUrlVO>
    >(),
  getExtFileDetailApi: vi.fn<(id: string) => Promise<ExtFileVO>>(),
  getExtFilePageApi:
    vi.fn<(params?: ExtFileQuery) => Promise<PageResult<ExtFileVO>>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getEnumByNameApi: fileApiMocks.getEnumByNameApi,
    getEnumsBatchApi: fileApiMocks.getEnumsBatchApi,
  };
});

vi.mock('../api/file', async () => {
  const actual =
    await vi.importActual<typeof import('../api/file')>('../api/file');
  return {
    ...actual,
    deleteExtFilesApi: fileApiMocks.deleteExtFilesApi,
    getExtFileAccessUrlApi: fileApiMocks.getExtFileAccessUrlApi,
    getExtFileDetailApi: fileApiMocks.getExtFileDetailApi,
    getExtFilePageApi: fileApiMocks.getExtFilePageApi,
  };
});

function createSampleFile(overrides: Partial<ExtFileVO> = {}): ExtFileVO {
  return {
    accessLevel: 'PRIVATE',
    bizType: 'contract',
    contentType: 'image/png',
    createTime: '2026-12-04 10:00:00',
    fileCategory: 'IMAGE',
    fileExt: 'png',
    fileSize: 2048,
    id: '9001001',
    objectKey: 'tenant-1/demo.png',
    originalName: 'demo.png',
    storageType: 'LOCAL',
    tenantId: '1',
    uploadUserId: '1',
    uploadUserName: 'admin',
    ...overrides,
  };
}

async function mountExtFilePage(permissions: string[] = ['ext:file:list']) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(ExtFileView) });
  await initStores(app, { namespace: `ext-file-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  accessStore.setAccessCodes(permissions);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Tester',
    roles: [],
    userId: '1',
    username: 'tester',
  });

  app.mount(container);
  await nextTick();
  await new Promise((r) => setTimeout(r, 30));

  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('ext-file helpers & view', () => {
  beforeEach(() => {
    clearDictCache();
    fileApiMocks.getEnumByNameApi.mockResolvedValue([]);
    fileApiMocks.getEnumsBatchApi.mockResolvedValue({
      fileAccessLevel: [
        { code: 'PRIVATE', label: '私有' },
        { code: 'PUBLIC', label: '公开' },
      ],
      fileCategory: [
        { code: 'IMAGE', label: '图片' },
        { code: 'DOCUMENT', label: '文档' },
        { code: 'TEXT', label: '文本' },
        { code: 'ARCHIVE', label: '压缩包' },
        { code: 'OTHER', label: '其他' },
      ],
    });
    fileApiMocks.getExtFilePageApi.mockResolvedValue(
      createPageResult(
        [
          createSampleFile({ id: '1', originalName: 'banner.png' }),
          createSampleFile({
            contentType: 'application/zip',
            fileCategory: 'ARCHIVE',
            fileExt: 'zip',
            id: '2',
            originalName: 'bundle.zip',
          }),
        ],
        2,
      ),
    );
    fileApiMocks.deleteExtFilesApi.mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearDictCache();
    document.body.innerHTML = '';
  });

  it('预览类型识别与文本 2MB 上限门禁正确', () => {
    expect(
      resolveFilePreviewKind({
        contentType: 'image/png',
        fileCategory: 'IMAGE',
        fileExt: 'png',
        fileSize: 100,
      }),
    ).toBe('image');
    expect(
      resolveFilePreviewKind({
        contentType: 'application/pdf',
        fileCategory: 'DOCUMENT',
        fileExt: 'pdf',
        fileSize: 100,
      }),
    ).toBe('pdf');
    expect(
      resolveFilePreviewKind({
        contentType: 'text/plain',
        fileCategory: 'TEXT',
        fileExt: 'txt',
        fileSize: TEXT_PREVIEW_MAX_BYTES,
      }),
    ).toBe('text');
    expect(
      resolveFilePreviewKind({
        contentType: 'text/plain',
        fileCategory: 'TEXT',
        fileExt: 'txt',
        fileSize: TEXT_PREVIEW_MAX_BYTES + 1,
      }),
    ).toBe('unsupported');
    expect(
      isFilePreviewSupported({
        contentType: 'application/zip',
        fileCategory: 'ARCHIVE',
        fileExt: 'zip',
        fileSize: 1024,
      }),
    ).toBe(false);
  });

  it('查询参数归一化正确拆解 uploadTimeRange 且复制文案区分链接类型', () => {
    const query = normalizeFileSearchQuery({
      accessLevel: ' PUBLIC ',
      originalName: ' report ',
      uploadTimeRange: ['2026-12-01 00:00:00', '2026-12-04 23:59:59'],
    });
    expect(query).toEqual({
      accessLevel: 'PUBLIC',
      beginTime: '2026-12-01 00:00:00',
      bizType: undefined,
      endTime: '2026-12-04 23:59:59',
      fileCategory: undefined,
      originalName: 'report',
      uploadUserName: undefined,
    });

    expect(
      formatCopyAccessUrlMessage({
        urlType: 'PUBLIC_DIRECT',
      }),
    ).toContain('公开直链');

    expect(
      formatCopyAccessUrlMessage({
        expireAt: '2026-12-04 12:00:00',
        urlType: 'PRESIGNED',
      }),
    ).toContain('2026-12-04 12:00:00');
  });

  it('权限门禁隐藏无权按钮且不支持预览的文件禁用预览按钮', async () => {
    const { container, unmount } = await mountExtFilePage([
      'ext:file:list',
      'ext:file:download',
    ]);

    expect(
      container.querySelector('[data-testid="ext-file-upload-btn"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="ext-file-batch-delete-btn"]'),
    ).toBeNull();
    expect(
      container.querySelectorAll('[data-testid="ext-file-row-download"]')
        .length,
    ).toBe(2);
    expect(
      container.querySelectorAll('[data-testid="ext-file-row-delete"]').length,
    ).toBe(0);

    const previewBtns = container.querySelectorAll<HTMLButtonElement>(
      '[data-testid="ext-file-row-preview"]',
    );
    expect(previewBtns[0]?.disabled).toBe(false);
    expect(previewBtns[1]?.disabled).toBe(true);
    unmount();
  });

  it('批量删除超过 50 个文件前即阻断，不触发 Modal.confirm 与删除接口', async () => {
    const records = Array.from(
      { length: MAX_BATCH_DELETE_COUNT + 1 },
      (_, idx) =>
        createSampleFile({ id: `${idx + 1}`, originalName: `f-${idx}.png` }),
    );
    fileApiMocks.getExtFilePageApi.mockResolvedValue(
      createPageResult(records, records.length),
    );

    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation(() => ({ destroy: vi.fn(), update: vi.fn() }));

    const { container, unmount } = await mountExtFilePage([
      'ext:file:list',
      'ext:file:delete',
    ]);

    const headerCheckbox = container.querySelector<HTMLInputElement>(
      '.vxe-header--column .vxe-checkbox--input',
    );
    if (headerCheckbox) {
      headerCheckbox.click();
      await nextTick();
    }

    const batchBtn = container.querySelector<HTMLButtonElement>(
      '[data-testid="ext-file-batch-delete-btn"]',
    );
    expect(batchBtn).not.toBeNull();
    batchBtn?.click();
    await nextTick();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(fileApiMocks.deleteExtFilesApi).not.toHaveBeenCalled();
    unmount();
  });

  it('formatFileSize 兼容后端 Jackson 字符串化 Long 字节数与非法边界值', () => {
    expect(formatFileSize(1024)).toBe('1.00 KB');
    expect(formatFileSize('11162')).toBe('10.9 KB');
    expect(formatFileSize('0')).toBe('0 B');
    expect(formatFileSize('')).toBe('--');
    expect(formatFileSize('-1')).toBe('--');
    expect(formatFileSize(null)).toBe('--');
  });
});
