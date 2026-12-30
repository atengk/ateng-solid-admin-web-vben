/* eslint-disable vue/one-component-per-file */
import type {
  DocCapabilitiesVO,
  DocRecordDetailVO,
  DocRecordPageItemVO,
  DocRecordPageQuery,
  DocSealOptionVO,
  DocSealPageItemVO,
  DocSealPageQuery,
  DocTemplateDetailVO,
  DocTemplatePageItemVO,
  DocTemplatePageQuery,
  DocTemplateUpdateRequest,
} from '../api/document';

import type { PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { initStores, useAccessStore } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import { DOC_PERMS } from '../api/document';
import DocGovernDecryptModal from '../components/doc-govern-decrypt-modal.vue';
import DocRecordDetailDrawer from '../components/doc-record-detail-drawer.vue';
import DocRecordPreviewModal from '../components/doc-record-preview-modal.vue';
import DocTemplateBatchModal from '../components/doc-template-batch-modal.vue';
import DocTemplateFormDrawer from '../components/doc-template-form-drawer.vue';
import {
  createDocRecordColumns,
  createDocSealColumns,
  createDocTemplateColumns,
  sumVisibleColumnWidths,
} from '../document-config';
import {
  computePdfPagePtDimensions,
  convertCanvasPointToPdfCoord,
  convertCanvasRectToPdfRedactArea,
  DEFAULT_DOC_CAPABILITIES,
  DOC_RESULT_CODE_MESSAGES,
  formatDocFileSize,
  formatDocPrintPresetSummary,
  isPdfPreviewRecord,
  isValidPdfBlob,
  normalizeDocPrintPreset,
  parsePageNumbersInput,
  validateBatchDataFile,
  validatePdfUploadFile,
  validateSealUploadFile,
  validateTemplateUploadFile,
} from '../document-helper';
import extDocumentDescriptor from '../index';
import ExtDocumentView from '../views/index.vue';

/**
 * VBen 端 `ext-document` 63000 文档中心四页签、底图坐标拾取、权限门控、
 * 异步批量禁口令、独立去密、原生 Blob iframe 预览打印与零自研依赖架构守卫单测（#295）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const ALL_DOC_PERMS = Object.values(DOC_PERMS);

const docApiMocks = vi.hoisted(() => ({
  createDocTemplateApi:
    vi.fn<(formData: FormData) => Promise<DocTemplateDetailVO>>(),
  fetchDocRecordPreviewBlobApi:
    vi.fn<(id: string, signal?: AbortSignal) => Promise<Blob>>(),
  fetchDocSealImageBlobApi:
    vi.fn<(id: string, signal?: AbortSignal) => Promise<Blob>>(),
  getAvailableDocSealsApi: vi.fn<() => Promise<DocSealOptionVO[]>>(),
  getDocCapabilitiesApi: vi.fn<() => Promise<DocCapabilitiesVO>>(),
  getDocRecordDetailApi: vi.fn<(id: string) => Promise<DocRecordDetailVO>>(),
  getDocRecordPageApi:
    vi.fn<
      (params?: DocRecordPageQuery) => Promise<PageResult<DocRecordPageItemVO>>
    >(),
  getDocSealPageApi:
    vi.fn<
      (params?: DocSealPageQuery) => Promise<PageResult<DocSealPageItemVO>>
    >(),
  getDocTemplateDetailApi:
    vi.fn<(id: string) => Promise<DocTemplateDetailVO>>(),
  getDocTemplatePageApi:
    vi.fn<
      (
        params?: DocTemplatePageQuery,
      ) => Promise<PageResult<DocTemplatePageItemVO>>
    >(),
  updateDocTemplateApi:
    vi.fn<
      (
        id: string,
        payload: DocTemplateUpdateRequest,
      ) => Promise<DocTemplateDetailVO>
    >(),
}));

vi.mock('../api/document', async () => {
  const actual =
    await vi.importActual<typeof import('../api/document')>('../api/document');
  return {
    ...actual,
    createDocTemplateApi: docApiMocks.createDocTemplateApi,
    fetchDocRecordPreviewBlobApi: docApiMocks.fetchDocRecordPreviewBlobApi,
    fetchDocSealImageBlobApi: docApiMocks.fetchDocSealImageBlobApi,
    getAvailableDocSealsApi: docApiMocks.getAvailableDocSealsApi,
    getDocCapabilitiesApi: docApiMocks.getDocCapabilitiesApi,
    getDocRecordDetailApi: docApiMocks.getDocRecordDetailApi,
    getDocRecordPageApi: docApiMocks.getDocRecordPageApi,
    getDocSealPageApi: docApiMocks.getDocSealPageApi,
    getDocTemplateDetailApi: docApiMocks.getDocTemplateDetailApi,
    getDocTemplatePageApi: docApiMocks.getDocTemplatePageApi,
    updateDocTemplateApi: docApiMocks.updateDocTemplateApi,
  };
});

function createCapabilities(
  overrides: Partial<DocCapabilitiesVO> = {},
): DocCapabilitiesVO {
  return {
    ...DEFAULT_DOC_CAPABILITIES,
    ...overrides,
  };
}

function createTemplateItem(
  overrides: Partial<DocTemplatePageItemVO> = {},
): DocTemplatePageItemVO {
  return {
    canManage: true,
    category: '合同',
    createTime: '2026-12-17 08:00:00',
    defaultRetentionPolicy: 'STANDARD',
    description: '标准销售协议',
    enabled: true,
    fileSha256: 'abc123def456',
    fileSize: 20_480,
    id: '90071992547410001',
    isShared: true,
    originalFilename: 'contract.docx',
    platformShared: true,
    status: 0,
    templateCode: 'contract_demo',
    templateName: '销售合同标准模板',
    templateRevision: 2,
    templateType: 'WORD_DOCX',
    tenantId: '0',
    updateTime: '2026-12-17 09:00:00',
    version: 1,
    ...overrides,
  };
}

function createTemplateDetail(
  overrides: Partial<DocTemplateDetailVO> = {},
): DocTemplateDetailVO {
  return {
    ...createTemplateItem(),
    fieldSchema: [
      {
        label: '客户名称',
        name: 'customerName',
        renderKind: 'TEXT',
        required: true,
      },
      {
        label: '公司公章',
        name: 'seal',
        renderKind: 'FLOATING_SEAL',
        required: false,
      },
    ],
    ...overrides,
  };
}

function createSealItem(
  overrides: Partial<DocSealPageItemVO> = {},
): DocSealPageItemVO {
  return {
    canManage: true,
    contentType: 'image/png',
    defaultHeightPt: 119,
    defaultWidthPt: 119,
    enabled: true,
    fileSha256: 'sealsha256',
    fileSize: 4096,
    id: '90071992547410101',
    imageHeight: 300,
    imageUrl: '/admin/ext/document/seals/90071992547410101/image',
    imageWidth: 300,
    ownerUserId: '0',
    remark: '测试公章',
    sealCode: 'official_seal',
    sealName: '企业公章',
    sealScope: 'TENANT_PUBLIC',
    status: 0,
    tenantId: '0',
    version: 0,
    visualSealDisclaimer: DEFAULT_DOC_CAPABILITIES.visualSealDisclaimer,
    ...overrides,
  };
}

function createSealOption(): DocSealOptionVO {
  return {
    contentType: 'image/png',
    defaultHeightPt: 119,
    defaultWidthPt: 119,
    id: '90071992547410101',
    imageHeight: 300,
    imageUrl: '/admin/ext/document/seals/90071992547410101/image',
    imageWidth: 300,
    sealCode: 'official_seal',
    sealName: '企业公章',
    sealScope: 'TENANT_PUBLIC',
  };
}

function createRecordItem(
  overrides: Partial<DocRecordPageItemVO> = {},
): DocRecordPageItemVO {
  return {
    artifactCleaned: false,
    artifactContentType: 'application/pdf',
    artifactExpireTime: '2026-12-24 09:00:00',
    artifactFilename: 'governed.pdf',
    artifactFileSize: 102_400,
    artifactSha256: '11223344556677889900',
    canDownload: true,
    canPreview: true,
    canRegovern: true,
    createTime: '2026-12-17 09:00:00',
    durationMs: 320,
    id: '90071992547410201',
    lastPrintedAt: '2026-12-30 09:30:00',
    lastPrintedBy: 'docadmin',
    operationType: 'PDF_GOVERN',
    operatorUserId: '100',
    operatorUsername: 'docadmin',
    pageCount: 3,
    printCount: 3,
    recordNo: 'DOC202612170001',
    retentionPolicy: 'STANDARD',
    status: 'SUCCESS',
    traceId: 'trace-001',
    ...overrides,
  };
}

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

async function flushUi(waitMs = 30): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, waitMs));
  await nextTick();
}

async function mountTestComponent(
  component: Parameters<typeof createApp>[0],
  options: {
    accessCodes?: string[];
    props?: Record<string, unknown>;
  } = {},
) {
  const EmptyStub = defineComponent({ render: () => h('div') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: EmptyStub, path: '/' }],
  });
  await router.push('/');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp(component, options.props ?? {});
  await initStores(app, {
    namespace: `vben-ext-document-${Date.now()}-${Math.random()}`,
  });
  useAccessStore().setAccessCodes(options.accessCodes ?? ALL_DOC_PERMS);
  app.use(router);
  await setupI18n(app);
  registerAccessDirective(app);
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();
  registerSolidIcons();
  app.mount(container);
  await flushUi(50);

  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('vben ext-document 63000 workbench, blob iframe preview & pure vben guards (#295)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const vbenRepoRoot = resolve(currentDir, '../../../../../..');
  const webSolidRoot = resolve(currentDir, '../../../..');

  beforeEach(() => {
    vi.clearAllMocks();
    docApiMocks.getDocCapabilitiesApi.mockResolvedValue(createCapabilities());
    docApiMocks.getDocTemplatePageApi.mockResolvedValue(
      createPageResult([createTemplateItem()], 1),
    );
    docApiMocks.getDocTemplateDetailApi.mockResolvedValue(
      createTemplateDetail({ templateType: 'PDF_FORM' }),
    );
    docApiMocks.getDocSealPageApi.mockResolvedValue(
      createPageResult([createSealItem()], 1),
    );
    docApiMocks.getAvailableDocSealsApi.mockResolvedValue([createSealOption()]);
    docApiMocks.fetchDocSealImageBlobApi.mockResolvedValue(
      new Blob(['png'], { type: 'image/png' }),
    );
    docApiMocks.getDocRecordPageApi.mockResolvedValue(
      createPageResult([createRecordItem()], 1),
    );
    docApiMocks.fetchDocRecordPreviewBlobApi.mockResolvedValue(
      new Blob(['%PDF-1.7 mock'], { type: 'application/pdf' }),
    );
    docApiMocks.createDocTemplateApi.mockResolvedValue(createTemplateDetail());
    docApiMocks.updateDocTemplateApi.mockResolvedValue(createTemplateDetail());
    docApiMocks.getDocRecordDetailApi.mockResolvedValue({
      ...createRecordItem(),
      paramsSnapshotJson: '{}',
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('registers descriptor, enforces zero external custom deps, strict static guards & 1440px column budgets', () => {
    expect(extDocumentDescriptor.id).toBe('document');
    expect(
      normalizeViewComponentPath('../modules/ext-document/views/index.vue'),
    ).toBe('/ext/document/index.vue');
    expect(normalizeViewComponentPath('ext/document/index')).toBe(
      '/ext/document/index.vue',
    );

    const rootPkg = readFileSync(resolve(vbenRepoRoot, 'package.json'), 'utf8');
    const appPkg = readFileSync(resolve(webSolidRoot, 'package.json'), 'utf8');
    expect(rootPkg).not.toMatch(/@atengk\//);
    expect(appPkg).not.toMatch(/@atengk\//);

    const sourceFiles = collectSourceFiles(moduleRoot);
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(content).not.toMatch(
        /(?:@atengk\/|['"]ant-design-vue['"]|@logicflow\/|\bas\s+any\b|@ts-expect-error|\bv-html\b|innerHTML|!important|#[0-9a-fA-F]{3,8}\b)/,
      );
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }

    const apiContent = readFileSync(
      resolve(moduleRoot, 'api/document.ts'),
      'utf8',
    );
    expect(apiContent).toContain('DOC_HEAVY_REQUEST_TIMEOUT_MS = 60_000');
    expect(apiContent).toContain("'X-Pdf-Password'");
    expect(apiContent).not.toMatch(/params:[^}]*sourcePassword/);

    expect(
      sumVisibleColumnWidths(createDocTemplateColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(sumVisibleColumnWidths(createDocSealColumns())).toBeLessThanOrEqual(
      1146,
    );
    expect(
      sumVisibleColumnWidths(createDocRecordColumns(true)),
    ).toBeLessThanOrEqual(1146);
  });

  it('validates document-helper codes, upload guards, page ranges, PDF coords & blob magic check', async () => {
    expect(Object.keys(DOC_RESULT_CODE_MESSAGES)).toHaveLength(25);
    expect(DOC_RESULT_CODE_MESSAGES[124_001]).toBeDefined();
    expect(DOC_RESULT_CODE_MESSAGES[124_022]).toBeDefined();
    expect(DOC_RESULT_CODE_MESSAGES[124_023]).toBeDefined();
    expect(DOC_RESULT_CODE_MESSAGES[124_024]).toBeDefined();
    expect(DOC_RESULT_CODE_MESSAGES[124_025]).toBeDefined();
    expect(
      normalizeDocPrintPreset({
        defaultCopies: 2,
        marginTopMm: 5,
        maxPrintCount: 10,
        orientation: 'LANDSCAPE',
        paperSize: 'THERMAL_80MM',
      }),
    ).toEqual({
      defaultCopies: 2,
      marginBottomMm: 10,
      marginLeftMm: 10,
      marginRightMm: 10,
      marginTopMm: 5,
      maxPrintCount: 10,
      orientation: 'LANDSCAPE',
      paperSize: 'THERMAL_80MM',
    });
    expect(
      formatDocPrintPresetSummary({
        defaultCopies: 2,
        marginBottomMm: 8,
        marginLeftMm: 8,
        marginRightMm: 8,
        marginTopMm: 8,
        maxPrintCount: 5,
        orientation: 'LANDSCAPE',
        paperSize: 'A5',
      }),
    ).toBe('A5 · 横向 · 默认 2 份 · 上限 5 次');
    expect(formatDocFileSize(1536)).toBe('1.5 KB');
    expect(formatDocFileSize('2603')).toBe('2.5 KB');
    expect(formatDocFileSize('')).toBe('--');
    expect(validateTemplateUploadFile({ name: 'a.docx', size: 100 })).toBe('');
    expect(validateTemplateUploadFile({ name: 'a.txt', size: 100 })).toContain(
      '.docx',
    );
    expect(validateSealUploadFile({ name: 's.svg', size: 100 })).toContain(
      'SVG',
    );
    expect(validateSealUploadFile({ name: 's.png', size: 100 })).toBe('');
    expect(validatePdfUploadFile({ name: 'd.pdf', size: 100 })).toBe('');
    expect(validateBatchDataFile({ name: 'r.csv', size: 100 })).toBe('');
    expect(parsePageNumbersInput('1, 3-5, 3, 99', 10)).toEqual([1, 3, 4, 5]);

    const dims = computePdfPagePtDimensions(1240, 1754, 150);
    expect(dims.widthPt).toBeCloseTo(595.2, 1);
    expect(dims.heightPt).toBeCloseTo(841.92, 1);

    const pt = convertCanvasPointToPdfCoord({
      displayHeight: 800,
      displayWidth: 1000,
      offsetX: 500,
      offsetY: 400,
      pageHeightPt: 800,
      pageWidthPt: 600,
      stampHeightPt: 100,
      stampWidthPt: 100,
    });
    expect(pt).toEqual({ x: 250, y: 350 });

    const area = convertCanvasRectToPdfRedactArea({
      displayHeight: 800,
      displayWidth: 1000,
      height: 100,
      left: 100,
      pageHeightPt: 400,
      pageNo: 2,
      pageWidthPt: 500,
      top: 100,
      width: 200,
    });
    expect(area).toEqual({ height: 50, pageNo: 2, width: 100, x: 50, y: 300 });

    expect(isPdfPreviewRecord(createRecordItem())).toBe(true);
    expect(
      isPdfPreviewRecord(
        createRecordItem({
          artifactContentType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          artifactFilename: 'result.docx',
        }),
      ),
    ).toBe(false);
    expect(
      await isValidPdfBlob(
        new Blob(['%PDF-1.7 body'], { type: 'application/pdf' }),
      ),
    ).toBe(true);
    expect(
      await isValidPdfBlob(
        new Blob(['{"code":500}'], { type: 'application/json' }),
      ),
    ).toBe(false);
  });

  it('renders 4-tab console lazily with symmetric data-testid markers and gates decrypt action', async () => {
    docApiMocks.getDocTemplatePageApi.mockResolvedValueOnce(
      createPageResult(
        [
          createTemplateItem(),
          createTemplateItem({
            enabled: false,
            id: '90071992547410002',
            status: 1,
            templateCode: 'contract_disabled',
          }),
        ],
        2,
      ),
    );
    const mounted = await mountTestComponent(ExtDocumentView);
    try {
      expect(
        mounted.container.querySelector('[data-testid="ext-document-page"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="ext-document-tabs"]'),
      ).not.toBeNull();
      expect(
        mounted.container
          .querySelector('[data-testid="ext-document-gotenberg-badge"]')
          ?.textContent?.includes('未连接 Gotenberg'),
      ).toBe(true);
      expect(
        mounted.container.querySelector('[data-testid="doc-tpl-table"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="doc-tpl-add-btn"]'),
      ).not.toBeNull();
      expect(
        mounted.container
          .querySelector<HTMLButtonElement>(
            '[data-testid="doc-tpl-clone-btn-90071992547410001"]',
          )
          ?.hasAttribute('disabled'),
      ).toBe(false);
      expect(
        mounted.container
          .querySelector<HTMLButtonElement>(
            '[data-testid="doc-tpl-clone-btn-90071992547410002"]',
          )
          ?.hasAttribute('disabled'),
      ).toBe(true);

      mounted.container
        .querySelector<HTMLElement>('[data-testid="ext-document-tab-seals"]')
        ?.click();
      await flushUi(60);
      expect(
        mounted.container
          .querySelector('[data-testid="doc-seal-disclaimer"]')
          ?.textContent?.includes('不具备《电子签名法》'),
      ).toBe(true);
      expect(
        mounted.container.querySelector('[data-testid="doc-seal-scope-tabs"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="doc-seal-table"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="doc-seal-add-btn"]'),
      ).not.toBeNull();

      mounted.container
        .querySelector<HTMLElement>('[data-testid="ext-document-tab-govern"]')
        ?.click();
      await flushUi(60);
      expect(
        mounted.container.querySelector('[data-testid="doc-govern-workbench"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-govern-source-tabs"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-govern-upload-input"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-govern-page-canvas"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-govern-execute-btn"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-govern-open-decrypt-btn"]',
        ),
      ).not.toBeNull();

      mounted.container
        .querySelector<HTMLElement>('[data-testid="ext-document-tab-records"]')
        ?.click();
      await flushUi(60);
      expect(
        mounted.container.querySelector('[data-testid="doc-record-table"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-record-print-count-90071992547410201"]',
        )?.textContent,
      ).toContain('3 次');
      expect(
        mounted.container.querySelector(
          '[data-testid="doc-record-last-printed-at-90071992547410201"]',
        )?.textContent,
      ).toContain('2026-12-30 09:30:00');
    } finally {
      mounted.unmount();
    }

    const limited = await mountTestComponent(ExtDocumentView, {
      accessCodes: [DOC_PERMS.GOVERN_EXECUTE],
    });
    try {
      expect(
        limited.container.querySelector(
          '[data-testid="doc-govern-open-decrypt-btn"]',
        ),
      ).toBeNull();
    } finally {
      limited.unmount();
    }
  });

  it('disables passwords in async batch mode and renders mandatory decrypt warning', async () => {
    const batchOpen = ref(true);
    const batchRef = ref<null | {
      asyncEnabled: boolean;
      ownerPassword: string;
    }>(null);
    const BatchHost = defineComponent({
      setup: () => () =>
        h(DocTemplateBatchModal, {
          capabilities: createCapabilities({
            asyncBatchAvailable: true,
            pdfConvertAvailable: true,
          }),
          'onUpdate:open': (val: boolean) => {
            batchOpen.value = val;
          },
          open: batchOpen.value,
          ref: batchRef,
          templateItem: createTemplateItem({ templateType: 'PDF_FORM' }),
        }),
    });
    const batchMounted = await mountTestComponent(BatchHost);
    try {
      await flushUi(60);
      expect(
        document.body.querySelector('[data-testid="doc-batch-dialog"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="doc-batch-async-switch"]'),
      ).not.toBeNull();
      if (batchRef.value) {
        batchRef.value.ownerPassword = 'secret';
        batchRef.value.asyncEnabled = true;
      }
      await flushUi(40);
      expect(batchRef.value?.ownerPassword).toBe('');
      expect(
        document.body
          .querySelector('[data-testid="doc-batch-dialog"]')
          ?.textContent?.includes('异步模式已强制禁用口令输入'),
      ).toBe(true);
    } finally {
      batchMounted.unmount();
    }

    const decryptOpen = ref(true);
    const DecryptHost = defineComponent({
      setup: () => () =>
        h(DocGovernDecryptModal, {
          'onUpdate:open': (val: boolean) => {
            decryptOpen.value = val;
          },
          open: decryptOpen.value,
          sourceLabel: 'locked.pdf',
          sourceRecordId: '90071992547410201',
        }),
    });
    const decryptMounted = await mountTestComponent(DecryptHost);
    try {
      await flushUi(60);
      expect(
        document.body
          .querySelector('[data-testid="doc-govern-decrypt-dialog"]')
          ?.textContent?.includes('不可篡改台账'),
      ).toBe(true);
    } finally {
      decryptMounted.unmount();
    }
  });

  it('previews PDF via blob object URL iframe, revokes on close/unmount, and shows download guide for docx/zip', async () => {
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:http://localhost/pdf-preview-1');
    const revokeUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    const open = ref(true);
    const record = ref<DocRecordPageItemVO>(createRecordItem());
    const Host = defineComponent({
      setup: () => () =>
        h(DocRecordPreviewModal, {
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          open: open.value,
          record: record.value,
        }),
    });

    const mounted = await mountTestComponent(Host);
    try {
      await flushUi(80);
      expect(docApiMocks.fetchDocRecordPreviewBlobApi).toHaveBeenCalledWith(
        '90071992547410201',
        expect.anything(),
      );
      expect(createUrlSpy).toHaveBeenCalledTimes(1);
      const iframe = document.body.querySelector<HTMLIFrameElement>(
        '[data-testid="doc-preview-pdf-iframe"]',
      );
      expect(iframe?.getAttribute('src')).toBe(
        'blob:http://localhost/pdf-preview-1',
      );

      // 关闭弹窗后必须立即释放对象 URL
      open.value = false;
      await flushUi(40);
      expect(revokeUrlSpy).toHaveBeenCalledWith(
        'blob:http://localhost/pdf-preview-1',
      );

      // 切换为 .docx 产物时不拉取 preview 流，展示下载引导视图
      docApiMocks.fetchDocRecordPreviewBlobApi.mockClear();
      record.value = createRecordItem({
        artifactContentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        artifactFilename: 'report.docx',
        canRegovern: false,
        id: '90071992547410202',
      });
      open.value = true;
      await flushUi(60);
      expect(docApiMocks.fetchDocRecordPreviewBlobApi).not.toHaveBeenCalled();
      expect(
        document.body.querySelector(
          '[data-testid="doc-preview-download-guide"]',
        ),
      ).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });

  it('aligns printPreset collapsible section, fixes activeTenantId platformShared & null clearing, and shows print stats in DocRecordDetailDrawer', async () => {
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );

    docApiMocks.getDocTemplateDetailApi.mockResolvedValueOnce(
      createTemplateDetail({
        category: '旧分类',
        description: '旧说明',
        printPreset: {
          defaultCopies: 2,
          marginBottomMm: 12,
          marginLeftMm: 12,
          marginRightMm: 12,
          marginTopMm: 12,
          maxPrintCount: 10,
          orientation: 'LANDSCAPE',
          paperSize: 'A5',
        },
      }),
    );
    docApiMocks.getDocRecordDetailApi.mockResolvedValueOnce({
      ...createRecordItem({
        lastPrintedAt: '2026-12-30 10:15:00',
        lastPrintedBy: 'alice',
        printCount: 4,
        printPreset: {
          defaultCopies: 1,
          marginBottomMm: 10,
          marginLeftMm: 10,
          marginRightMm: 10,
          marginTopMm: 10,
          maxPrintCount: 5,
          orientation: 'PORTRAIT',
          paperSize: 'A4',
        },
      }),
      paramsSnapshotJson: '{}',
    });

    // 1. 宿主挂载 DocTemplateFormDrawer：验证跨租户观察态隐藏 platformShared、默认折叠 printPreset 与编辑清空提交 null
    const exposedTemplateDrawerApi = ref<
      null | ReturnType<typeof useVbenDrawer>[1]
    >(null);
    const exposedRecordDrawerApi = ref<
      null | ReturnType<typeof useVbenDrawer>[1]
    >(null);
    const DrawerHost = defineComponent({
      setup() {
        const [TemplateDrawer, templateDrawerApi] = useVbenDrawer({
          connectedComponent: DocTemplateFormDrawer,
        });
        const [RecordDrawer, recordDrawerApi] = useVbenDrawer({
          connectedComponent: DocRecordDetailDrawer,
        });
        exposedTemplateDrawerApi.value = templateDrawerApi;
        exposedRecordDrawerApi.value = recordDrawerApi;
        return () => h('div', [h(TemplateDrawer), h(RecordDrawer)]);
      },
    });

    const mounted = await mountTestComponent(DrawerHost);
    try {
      const tenantStore = useTenantStore();
      // 跨租户观察态（activeTenantId !== '0'）不得显示 platformShared 开关
      tenantStore.activeTenantId = '100';
      exposedTemplateDrawerApi.value
        ?.setData({
          capabilities: createCapabilities(),
          mode: 'create',
        })
        .open();
      await flushUi(60);

      expect(
        document.body.querySelector(
          '[data-testid="doc-tpl-platform-shared-field"]',
        ),
      ).toBeNull();
      const createPresetSection = document.body.querySelector(
        '[data-testid="doc-tpl-print-preset-section"]',
      );
      expect(createPresetSection).not.toBeNull();
      expect(createPresetSection?.hasAttribute('open')).toBe(false);

      // 切回平台租户 '0' 并展开打印预设提交新建 printPresetJson
      tenantStore.activeTenantId = '0';
      await flushUi(20);
      expect(
        document.body.querySelector(
          '[data-testid="doc-tpl-platform-shared-field"]',
        ),
      ).not.toBeNull();

      document.body
        .querySelector<HTMLElement>(
          '[data-testid="doc-tpl-print-preset-toggle"]',
        )
        ?.click();
      await flushUi(20);
      expect(createPresetSection?.hasAttribute('open')).toBe(true);

      document.body
        .querySelector<HTMLElement>(
          '[data-testid="doc-tpl-print-preset-enabled"]',
        )
        ?.click();
      await flushUi(20);

      const codeInput =
        document.body.querySelector<HTMLInputElement>('#tpl-code');
      const nameInput =
        document.body.querySelector<HTMLInputElement>('#tpl-name');
      if (codeInput) {
        codeInput.value = 'receipt_preset_v1';
        codeInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (nameInput) {
        nameInput.value = '带预设模板';
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const fileInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="doc-tpl-file-input"]',
      );
      if (fileInput) {
        const mockFile = new File(['docx-bytes'], 'preset.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
        Object.defineProperty(fileInput, 'files', {
          configurable: true,
          value: [mockFile],
        });
        fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      await flushUi(20);

      exposedTemplateDrawerApi.value?.onConfirm();
      await flushUi(40);
      expect(docApiMocks.createDocTemplateApi).toHaveBeenCalledTimes(1);
      const submittedFd = docApiMocks.createDocTemplateApi.mock
        .calls[0]?.[0] as FormData;
      const rawPresetJson = submittedFd.get('printPresetJson');
      expect(typeof rawPresetJson).toBe('string');
      expect(JSON.parse(rawPresetJson as string)).toEqual({
        defaultCopies: 1,
        marginBottomMm: 10,
        marginLeftMm: 10,
        marginRightMm: 10,
        marginTopMm: 10,
        maxPrintCount: null,
        orientation: 'PORTRAIT',
        paperSize: 'A4',
      });

      // 2. 编辑模式：默认折叠并回显摘要，清空 category/description 提交 null 及强类型 printPreset
      await exposedTemplateDrawerApi.value?.close();
      await flushUi(30);
      exposedTemplateDrawerApi.value
        ?.setData({
          capabilities: createCapabilities(),
          mode: 'edit',
          templateId: '90071992547410001',
        })
        .open();
      await flushUi(60);

      const editPresetSection = document.body.querySelector(
        '[data-testid="doc-tpl-print-preset-section"]',
      );
      expect(editPresetSection?.hasAttribute('open')).toBe(false);
      expect(
        document.body.querySelector(
          '[data-testid="doc-tpl-print-preset-badge"]',
        )?.textContent,
      ).toContain('A5 · 横向 · 默认 2 份 · 上限 10 次');

      const catInput =
        document.body.querySelector<HTMLInputElement>('#tpl-cat');
      const descInput =
        document.body.querySelector<HTMLTextAreaElement>('#tpl-desc');
      if (catInput) {
        catInput.value = '   ';
        catInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (descInput) {
        descInput.value = '';
        descInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await flushUi(20);

      exposedTemplateDrawerApi.value?.onConfirm();
      await flushUi(40);
      expect(docApiMocks.updateDocTemplateApi).toHaveBeenCalledWith(
        '90071992547410001',
        expect.objectContaining({
          category: null,
          description: null,
          printPreset: {
            defaultCopies: 2,
            marginBottomMm: 12,
            marginLeftMm: 12,
            marginRightMm: 12,
            marginTopMm: 12,
            maxPrintCount: 10,
            orientation: 'LANDSCAPE',
            paperSize: 'A5',
          },
        }),
      );

      // 3. 记录详情抽屉展示打印次数、上限与末次打印时间
      exposedRecordDrawerApi.value
        ?.setData({ recordId: '90071992547410201' })
        .open();
      await flushUi(60);
      expect(
        document.body.querySelector(
          '[data-testid="doc-record-detail-print-count"]',
        )?.textContent,
      ).toContain('4 次');
      expect(
        document.body.querySelector(
          '[data-testid="doc-record-detail-print-count"]',
        )?.textContent,
      ).toContain('上限 5 次');
      expect(
        document.body.querySelector(
          '[data-testid="doc-record-detail-last-printed-at"]',
        )?.textContent,
      ).toContain('2026-12-30 10:15:00（alice）');
    } finally {
      mounted.unmount();
    }
  });
});
