import type { BlobDownloadResult, ImportResultVO } from '#/api';

import { createApp, h, nextTick, ref } from 'vue';

import { initStores } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import { ExcelExportButton, ExcelImportModal } from '#/components';
import { setupI18n } from '#/locales';
import { registerSolidIcons } from '#/utils';

async function waitForCondition(
  assertion: () => void,
  timeout = 2000,
): Promise<void> {
  await vi.waitFor(assertion, { interval: 20, timeout });
}

describe('excelImportModal & excelExportButton components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerSolidIcons();
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'error').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.error>,
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('rejects non-xlsx and oversized files inline, downloads template via controlled action, and emits imported on zero failures', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:template-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const templateBlob = new Blob(['tpl'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const templateAction = vi.fn<() => Promise<BlobDownloadResult>>(
      async () => ({
        blob: templateBlob,
        filename: '用户导入模板_官方.xlsx',
      }),
    );
    const importAction = vi.fn<(file: File) => Promise<ImportResultVO>>(
      async () => ({
        errors: [],
        failCount: 0,
        feedbackToken: null,
        successCount: 3,
        totalCount: 3,
      }),
    );
    const onImported = vi.fn();

    const container = document.createElement('div');
    document.body.append(container);
    const open = ref(true);

    const app = createApp({
      render: () =>
        h(ExcelImportModal, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          feedbackAction: vi.fn(),
          importAction,
          onImported,
          open: open.value,
          templateAction,
          title: '批量导入用户',
        }),
    });
    await initStores(app, { namespace: `excel-import-ok-${Date.now()}` });
    await setupI18n(app);
    app.mount(container);

    try {
      await waitForCondition(() => {
        expect(
          document.body.querySelector(
            '[data-testid="excel-import-template-btn"]',
          ),
        ).not.toBeNull();
      });

      // 1. 点击下载导入模板
      const templateBtn = document.body.querySelector(
        '[data-testid="excel-import-template-btn"]',
      ) as HTMLButtonElement;
      templateBtn.click();
      await waitForCondition(() => {
        expect(templateAction).toHaveBeenCalledTimes(1);
        expect(createObjectUrlSpy).toHaveBeenCalledWith(templateBlob);
      });

      // 2. 校验上传控件不存在裸 action，并测试非法扩展名拦截
      const fileInput = document.body.querySelector(
        '[data-testid="excel-import-upload"] input[type="file"]',
      ) as HTMLInputElement;
      expect(fileInput).not.toBeNull();

      const badCsvFile = new File(['a,b'], 'users.csv', { type: 'text/csv' });
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [badCsvFile],
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await waitForCondition(() => {
        const errBanner = document.body.querySelector(
          '[data-testid="excel-import-error"]',
        );
        expect(errBanner?.textContent).toContain('.xlsx');
      });
      expect(importAction).not.toHaveBeenCalled();

      // 3. 校验超大文件拦截（> 2MB）
      const oversizedFile = new File(
        ['x'.repeat(2 * 1024 * 1024 + 8)],
        'big.xlsx',
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      );
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [oversizedFile],
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await waitForCondition(() => {
        const errBanner = document.body.querySelector(
          '[data-testid="excel-import-error"]',
        );
        expect(errBanner?.textContent).toContain('2MB');
      });
      expect(importAction).not.toHaveBeenCalled();

      // 4. 合法 .xlsx 上传并成功完成
      const validFile = new File(['xlsx-data'], 'valid-users.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [validFile],
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await waitForCondition(() => {
        expect(importAction).toHaveBeenCalledWith(validFile);
        expect(onImported).toHaveBeenCalledTimes(1);
      });
      await nextTick();
      expect(open.value).toBe(false);
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('opens feedback error table on failCount > 0 and downloads annotated xlsx via feedbackAction', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:feedback-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const feedbackBlob = new Blob(['annotated-xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const importAction = vi.fn<(file: File) => Promise<ImportResultVO>>(
      async () => ({
        errors: [
          {
            columnName: '手机号码',
            errorMessage: '手机号格式不正确',
            rawValue: '12345',
            rowNum: 2,
          },
          {
            columnName: '用户账号',
            errorMessage: '账号已存在',
            rawValue: 'zhangsan',
            rowNum: 3,
          },
        ],
        failCount: 2,
        feedbackToken: 'fb-token-xyz',
        successCount: 0,
        totalCount: 5,
      }),
    );
    const feedbackAction = vi
      .fn<(token: string) => Promise<BlobDownloadResult>>()
      .mockRejectedValueOnce(
        new AdminApiError({ code: 404, msg: '批注令牌已过期' }),
      )
      .mockResolvedValueOnce({
        blob: feedbackBlob,
        filename: '标红批注_用户导入.xlsx',
      });

    const container = document.createElement('div');
    document.body.append(container);
    const open = ref(true);

    const app = createApp({
      render: () =>
        h(ExcelImportModal, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          feedbackAction,
          importAction,
          open: open.value,
          title: '批量导入用户',
        }),
    });
    await initStores(app, { namespace: `excel-import-fb-${Date.now()}` });
    await setupI18n(app);
    app.mount(container);

    try {
      await waitForCondition(() => {
        expect(
          document.body.querySelector(
            '[data-testid="excel-import-upload"] input[type="file"]',
          ),
        ).not.toBeNull();
      });

      const fileInput = document.body.querySelector(
        '[data-testid="excel-import-upload"] input[type="file"]',
      ) as HTMLInputElement;
      const validFile = new File(['xlsx-data'], 'bad-rows.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [validFile],
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await waitForCondition(() => {
        const modal = document.body.querySelector(
          '[data-testid="excel-feedback-modal"]',
        );
        expect(modal).not.toBeNull();
        expect(modal?.textContent).toContain('手机号格式不正确');
        expect(modal?.textContent).toContain('账号已存在');
        expect(modal?.textContent).toContain('共解析 5 行');
      });

      const downloadFbBtn = document.body.querySelector(
        '[data-testid="excel-feedback-download-btn"]',
      ) as HTMLButtonElement;
      expect(downloadFbBtn).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="excel-feedback-csv-btn"]'),
      ).toBeNull();

      // 首次下载批注失败应展示内联错误横幅
      downloadFbBtn.click();
      await waitForCondition(() => {
        expect(feedbackAction).toHaveBeenCalledWith('fb-token-xyz');
        const err = document.body.querySelector(
          '[data-testid="excel-feedback-error"]',
        );
        expect(err?.textContent).toContain('批注令牌已过期');
      });

      // 重试下载成功应触发 Blob 落盘
      downloadFbBtn.click();
      await waitForCondition(() => {
        expect(feedbackAction).toHaveBeenCalledTimes(2);
        expect(createObjectUrlSpy).toHaveBeenCalledWith(feedbackBlob);
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('exports current query or selected ids cleanly via ExcelExportButton', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:export-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const exportedBlob = new Blob(['export-xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const exportAction = vi.fn<
      (params: {
        ids?: string[];
        scope: 'all' | 'selected';
      }) => Promise<BlobDownloadResult>
    >(async () => ({
      blob: exportedBlob,
      filename: '用户列表_20261130.xlsx',
    }));

    const selectedIds = ref<string[]>([]);
    const container = document.createElement('div');
    document.body.append(container);

    const app = createApp({
      render: () =>
        h(ExcelExportButton, {
          exportAction,
          selectedIds: selectedIds.value,
          testId: 'user-export',
        }),
    });
    await initStores(app, { namespace: `excel-export-${Date.now()}` });
    await setupI18n(app);
    app.mount(container);

    try {
      const mainBtn = container.querySelector(
        '[data-testid="user-export-btn"]',
      ) as HTMLButtonElement;
      expect(mainBtn).not.toBeNull();

      // 无勾选项时直接导出当前筛选全量
      mainBtn.click();
      await waitForCondition(() => {
        expect(exportAction).toHaveBeenCalledWith({ scope: 'all' });
        expect(createObjectUrlSpy).toHaveBeenCalledWith(exportedBlob);
      });

      // 有勾选项时展示勾选导出与全量导出入口
      selectedIds.value = ['101', '102'];
      await nextTick();
      const selectedBtn = container.querySelector(
        '[data-testid="user-export-selected-btn"]',
      ) as HTMLButtonElement;
      expect(selectedBtn).not.toBeNull();
      selectedBtn.click();

      await waitForCondition(() => {
        expect(exportAction).toHaveBeenCalledWith({
          ids: ['101', '102'],
          scope: 'selected',
        });
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
