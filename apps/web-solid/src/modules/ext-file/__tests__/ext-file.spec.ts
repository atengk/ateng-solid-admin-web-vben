import type {
  ExtFileQuery,
  ExtFileVO,
  FileAccessUrlVO,
  FileShareCreateRequest,
  FileSharePageQuery,
  FileShareVO,
} from '../api/file';

import type { OptionItem, PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import {
  createExtFileColumns,
  createExtFileShareColumns,
  sumVisibleExtFileColumnWidths,
} from '../ext-file-config';
import {
  buildPublicFileShareUrl,
  formatCopyAccessUrlMessage,
  formatFileSize,
  isFilePreviewSupported,
  MAX_BATCH_DELETE_COUNT,
  normalizeFileSearchQuery,
  normalizeFileShareSearchQuery,
  resolveBizScopeMeta,
  resolveFilePreviewKind,
  resolveShareDisplayStatus,
  TEXT_PREVIEW_MAX_BYTES,
  validateShareExtractCode,
} from '../file-helper';
import ExtFileView from '../views/index.vue';

/**
 * 文件与附件管理 VBen 视图及辅助纯函数单元测试。
 *
 * @author Ateng
 * @since 2026-12-04
 */

const fileApiMocks = vi.hoisted(() => ({
  createAdminFileShareApi:
    vi.fn<(data: FileShareCreateRequest) => Promise<FileShareVO>>(),
  deleteExtFilesApi:
    vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getAdminFileSharePageApi:
    vi.fn<(params?: FileSharePageQuery) => Promise<PageResult<FileShareVO>>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getExtFileAccessUrlApi:
    vi.fn<
      (
        id: string,
        disposition?: 'attachment' | 'inline',
      ) => Promise<FileAccessUrlVO>
    >(),
  getExtFileDetailApi: vi.fn<(id: string) => Promise<ExtFileVO>>(),
  getExtFilePageApi:
    vi.fn<(params?: ExtFileQuery) => Promise<PageResult<ExtFileVO>>>(),
  revokeAdminFileShareApi: vi.fn<(id: string) => Promise<void>>(),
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
    createAdminFileShareApi: fileApiMocks.createAdminFileShareApi,
    deleteExtFilesApi: fileApiMocks.deleteExtFilesApi,
    getAdminFileSharePageApi: fileApiMocks.getAdminFileSharePageApi,
    getExtFileAccessUrlApi: fileApiMocks.getExtFileAccessUrlApi,
    getExtFileDetailApi: fileApiMocks.getExtFileDetailApi,
    getExtFilePageApi: fileApiMocks.getExtFilePageApi,
    revokeAdminFileShareApi: fileApiMocks.revokeAdminFileShareApi,
  };
});

function collectSourceFiles(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      result.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(fullPath);
    }
  }
  return result;
}

function createSampleFile(overrides: Partial<ExtFileVO> = {}): ExtFileVO {
  return {
    accessLevel: 'PRIVATE',
    bizScope: 'LEDGER',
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

function createSampleShare(overrides: Partial<FileShareVO> = {}): FileShareVO {
  return {
    bizScope: 'LEDGER',
    createTime: '2026-12-30 10:00:00',
    creatorUserId: '1',
    creatorUserName: 'admin',
    downloadCount: 2,
    expireTime: '2099-12-31 23:59:59',
    extractCode: null,
    fileDeleted: false,
    fileExt: 'png',
    fileId: '1',
    fileSize: 2048,
    hasExtractCode: true,
    id: '501',
    maxDownloads: 10,
    originalName: 'banner.png',
    revokedTime: null,
    shareCode: 'ShareCode123',
    status: 'ACTIVE',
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
    fileApiMocks.getAdminFileSharePageApi.mockResolvedValue(
      createPageResult([createSampleShare()], 1),
    );
    fileApiMocks.createAdminFileShareApi.mockResolvedValue(
      createSampleShare({
        extractCode: 'Ab88',
        id: '503',
        shareCode: 'NewCode98765',
      }),
    );
    fileApiMocks.revokeAdminFileShareApi.mockResolvedValue();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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

  it('查询参数归一化正确拆解 uploadTimeRange、bizScope 且复制文案区分链接类型', () => {
    const query = normalizeFileSearchQuery({
      accessLevel: ' PUBLIC ',
      bizScope: ' PERSONAL_DROP ',
      originalName: ' report ',
      uploadTimeRange: ['2026-12-01 00:00:00', '2026-12-04 23:59:59'],
    });
    expect(query).toEqual({
      accessLevel: 'PUBLIC',
      beginTime: '2026-12-01 00:00:00',
      bizScope: 'PERSONAL_DROP',
      bizType: undefined,
      endTime: '2026-12-04 23:59:59',
      fileCategory: undefined,
      originalName: 'report',
      uploadUserName: undefined,
    });
    expect(
      normalizeFileShareSearchQuery({
        originalName: ' contract ',
        shareCode: ' AbCd1234EfGh ',
        status: ' ACTIVE ',
      }),
    ).toEqual({
      originalName: 'contract',
      shareCode: 'AbCd1234EfGh',
      status: 'ACTIVE',
    });
    expect(resolveBizScopeMeta('LEDGER').label).toBe('后台台账');
    expect(resolveBizScopeMeta('PERSONAL_DROP').label).toBe('个人快传');
    expect(validateShareExtractCode('Ab12')).toBe('');
    expect(validateShareExtractCode('12')).toContain('4 ~ 8');
    expect(
      resolveShareDisplayStatus(createSampleShare({ status: 'REVOKED' })).label,
    ).toBe('已撤销');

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

  it('权限门禁隐藏无权按钮（含补齐预览与复制链接的 canDownload 门控及外链管理门控）', async () => {
    // 1. 仅具备 ext:file:list 时：隐藏预览、复制链接、下载、分享外链按钮与外链分享 Tab
    const readonlyPage = await mountExtFilePage(['ext:file:list']);
    expect(
      readonlyPage.container.querySelectorAll(
        '[data-testid="ext-file-row-preview"]',
      ).length,
    ).toBe(0);
    expect(
      readonlyPage.container.querySelectorAll(
        '[data-testid="ext-file-row-copy"]',
      ).length,
    ).toBe(0);
    expect(
      readonlyPage.container.querySelectorAll(
        '[data-testid="ext-file-row-download"]',
      ).length,
    ).toBe(0);
    expect(
      readonlyPage.container.querySelectorAll(
        '[data-testid="ext-file-row-share"]',
      ).length,
    ).toBe(0);
    expect(
      readonlyPage.container.querySelector(
        '[data-testid="ext-file-tab-shares"]',
      ),
    ).toBeNull();
    readonlyPage.unmount();

    // 2. 赋予 ext:file:download（仍无 share:manage）：展示预览/复制/下载并禁用不支持预览的文件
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
      container.querySelector('[data-testid="ext-file-tab-shares"]'),
    ).toBeNull();
    expect(
      container.querySelectorAll('[data-testid="ext-file-row-copy"]').length,
    ).toBe(2);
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

  it('双 Tab 外链治理闭环：展示来源标签、创建外链并复制、外链列表零明文提取码与一键撤销', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    fileApiMocks.getExtFilePageApi.mockResolvedValue(
      createPageResult(
        [
          createSampleFile({
            bizScope: 'LEDGER',
            id: '101',
            originalName: 'contract.pdf',
          }),
          createSampleFile({
            bizScope: 'PERSONAL_DROP',
            id: '102',
            originalName: 'clip.png',
          }),
        ],
        2,
      ),
    );
    fileApiMocks.getAdminFileSharePageApi.mockResolvedValue(
      createPageResult(
        [
          createSampleShare({
            downloadCount: 3,
            extractCode: null,
            fileId: '101',
            hasExtractCode: true,
            id: '501',
            maxDownloads: 10,
            originalName: 'contract.pdf',
            shareCode: 'ShareCode123',
            status: 'ACTIVE',
          }),
          createSampleShare({
            downloadCount: 1,
            extractCode: null,
            fileId: '102',
            hasExtractCode: false,
            id: '502',
            maxDownloads: null,
            originalName: 'clip.png',
            shareCode: 'RevokedCode9',
            status: 'REVOKED',
          }),
        ],
        2,
      ),
    );

    const { container, unmount } = await mountExtFilePage([
      'ext:file:list',
      'ext:file:share:manage',
    ]);
    try {
      expect(container.textContent).toContain('后台台账');
      expect(container.textContent).toContain('个人快传');
      expect(
        container.querySelector('[data-testid="ext-file-tab-shares"]'),
      ).not.toBeNull();

      // 1. 点击分享外链按钮打开创建弹窗并提交
      const shareBtns = container.querySelectorAll<HTMLButtonElement>(
        '[data-testid="ext-file-row-share"]',
      );
      expect(shareBtns.length).toBe(2);
      shareBtns[0]?.click();
      await nextTick();
      await new Promise((r) => setTimeout(r, 40));

      const codeInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="ext-file-share-extract-code-input"]',
      );
      expect(codeInput).not.toBeNull();
      if (codeInput) {
        codeInput.value = 'Ab88';
        codeInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await nextTick();

      const confirmBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.replaceAll(/\s+/g, '') === '生成外链',
      );
      expect(confirmBtn).toBeDefined();
      confirmBtn?.click();
      await vi.waitFor(() => {
        expect(fileApiMocks.createAdminFileShareApi).toHaveBeenCalledWith(
          expect.objectContaining({
            expireDays: 7,
            extractCode: 'Ab88',
            fileId: '101',
          }),
        );
      });

      let copyAllBtn: HTMLButtonElement | null = null;
      await vi.waitFor(() => {
        copyAllBtn = document.body.querySelector<HTMLButtonElement>(
          '[data-testid="ext-file-share-copy-all-btn"]',
        );
        expect(copyAllBtn).not.toBeNull();
      });
      if (copyAllBtn) {
        (copyAllBtn as HTMLButtonElement).click();
      }
      await vi.waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith(
          expect.stringContaining(buildPublicFileShareUrl('NewCode98765')),
        );
        expect(writeTextMock).toHaveBeenCalledWith(
          expect.stringContaining('Ab88'),
        );
      });

      // 2. 切换至 Tab 2「外链分享」校验零明文提取码、复制链接与一键撤销
      container
        .querySelector<HTMLElement>('[data-testid="ext-file-tab-shares"]')
        ?.click();
      await vi.waitFor(() => {
        expect(fileApiMocks.getAdminFileSharePageApi).toHaveBeenCalled();
        const shareTable = container.querySelector(
          '[data-testid="ext-file-share-table"]',
        );
        expect(shareTable?.textContent).toContain('ShareCode123');
        expect(shareTable?.textContent).toContain('需提取码');
        expect(shareTable?.textContent).toContain('免提取码');
        expect(shareTable?.textContent).toContain('3 / 10');
        expect(shareTable?.textContent).toContain('1 / 不限');
        expect(shareTable?.textContent).not.toContain('Ab88');
      });

      const copyBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="ext-file-share-copy-btn-501"]',
      );
      copyBtn?.click();
      await vi.waitFor(() => {
        expect(writeTextMock).toHaveBeenLastCalledWith(
          buildPublicFileShareUrl('ShareCode123'),
        );
      });

      const revokedBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="ext-file-share-revoke-btn-502"]',
      );
      expect(revokedBtn?.disabled).toBe(true);

      const activeRevokeBtn = container.querySelector<HTMLButtonElement>(
        '[data-testid="ext-file-share-revoke-btn-501"]',
      );
      activeRevokeBtn?.click();
      await vi.waitFor(() => {
        expect(fileApiMocks.revokeAdminFileShareApi).toHaveBeenCalledWith(
          '501',
        );
      });
    } finally {
      unmount();
    }
  });

  it('守住纯 VBen 零外部自研依赖静态红线与 1440px 双表列宽预算', () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const moduleRoot = resolve(currentDir, '..');
    const sourceFiles = collectSourceFiles(moduleRoot);
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(content).not.toMatch(
        /(?:@atengk\/|['"]ant-design-vue['"]|\bas\s+any\b|@ts-expect-error|\bv-html\b|innerHTML|!important|#[0-9a-fA-F]{3,8}\b)/,
      );
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }
    expect(
      sumVisibleExtFileColumnWidths(createExtFileColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleExtFileColumnWidths(createExtFileShareColumns()),
    ).toBeLessThanOrEqual(1146);
  });
});
