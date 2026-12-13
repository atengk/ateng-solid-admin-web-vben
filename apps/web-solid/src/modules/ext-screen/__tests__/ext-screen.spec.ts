import type {
  PublicScreenMetaVO,
  PublicScreenUnlockVO,
  ScreenCreateRequest,
  ScreenDetailVO,
  ScreenExportVO,
  ScreenImportRequest,
  ScreenPageItemVO,
  ScreenPageQuery,
  ScreenRuntimeMode,
  ScreenRuntimeVO,
  ScreenSchema,
  ScreenShareCreatedVO,
  ScreenShareCreateRequest,
  ScreenShareVO,
  ScreenSnapshotVO,
  ScreenUpdateRequest,
  ScreenVersionActionRequest,
  ScreenWsTicketRequest,
  ScreenWsTicketVO,
} from '../api/types';

import type { PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, effectScope, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError, createPageResult, requestClient } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import { publicScreenClient, SHARE_ACCESS_HEADER } from '../api/screen-public';
import { useScreenLiveStream } from '../composables/use-screen-live-stream';
import extScreenDescriptor from '../index';
import { createScreenColumns } from '../screen-config';
import {
  computeReadonlyGridContainerStyle,
  computeReadonlyGridItemStyle,
  computeScaleBoxMetrics,
  extractRankRows,
  parseImportedScreenJson,
  resolveWebSocketUrl,
  sanitizeReadonlyLayout,
  SCREEN_ERROR_CODES,
  SCREEN_PERMS,
  WS_CLOSE_KICKED_OUT,
} from '../screen-helper';
import ExtScreenIndexView from '../views/index.vue';
import ExtScreenPublicShareView from '../views/share.vue';
import ExtScreenViewerView from '../views/viewer.vue';

/**
 * VBen 端 `ext-screen` 依赖架构守卫、像素级同构 CSS Grid/ScaleBox 公式、
 * 管理列表与一次性分享清零、及 `@vueuse/core` WS + 可见性降级轮询单测（#218）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

const ALL_SCREEN_PERMS = [
  SCREEN_PERMS.LIST,
  SCREEN_PERMS.CREATE,
  SCREEN_PERMS.UPDATE,
  SCREEN_PERMS.DESIGN,
  SCREEN_PERMS.PUBLISH,
  SCREEN_PERMS.DELETE,
  SCREEN_PERMS.SHARE,
];

const screenAdminMocks = vi.hoisted(() => ({
  createScreenApi:
    vi.fn<(data: ScreenCreateRequest) => Promise<ScreenDetailVO>>(),
  createScreenShareApi:
    vi.fn<
      (
        screenId: string,
        data: ScreenShareCreateRequest,
      ) => Promise<ScreenShareCreatedVO>
    >(),
  deleteScreenApi: vi.fn<(id: string) => Promise<void>>(),
  deleteScreenShareApi: vi.fn<(shareId: string) => Promise<void>>(),
  discardScreenDraftApi:
    vi.fn<
      (id: string, data?: ScreenVersionActionRequest) => Promise<ScreenDetailVO>
    >(),
  exportScreenApi: vi.fn<(id: string) => Promise<ScreenExportVO>>(),
  getScreenDetailApi: vi.fn<(id: string) => Promise<ScreenDetailVO>>(),
  getScreenPageApi:
    vi.fn<
      (params?: ScreenPageQuery) => Promise<PageResult<ScreenPageItemVO>>
    >(),
  getScreenRuntimeApi:
    vi.fn<(id: string, mode?: ScreenRuntimeMode) => Promise<ScreenRuntimeVO>>(),
  getScreenSharesApi: vi.fn<(screenId: string) => Promise<ScreenShareVO[]>>(),
  getScreenSnapshotApi:
    vi.fn<
      (id: string, mode?: ScreenRuntimeMode) => Promise<ScreenSnapshotVO>
    >(),
  importScreenApi:
    vi.fn<(data: ScreenImportRequest) => Promise<ScreenDetailVO>>(),
  issueAdminScreenWsTicketApi:
    vi.fn<(data?: ScreenWsTicketRequest) => Promise<ScreenWsTicketVO>>(),
  offlineScreenApi:
    vi.fn<
      (id: string, data?: ScreenVersionActionRequest) => Promise<ScreenDetailVO>
    >(),
  publishScreenApi:
    vi.fn<
      (id: string, data?: ScreenVersionActionRequest) => Promise<ScreenDetailVO>
    >(),
  revokeScreenShareApi: vi.fn<(shareId: string) => Promise<void>>(),
  updateScreenApi:
    vi.fn<(id: string, data: ScreenUpdateRequest) => Promise<ScreenDetailVO>>(),
}));

const echartsStubState = vi.hoisted(() => ({
  initCalls: [] as Array<{ theme: unknown }>,
  setOptionCalls: [] as unknown[],
}));

vi.mock('@vben/plugins/echarts', async () => {
  const actual = await vi.importActual<typeof import('@vben/plugins/echarts')>(
    '@vben/plugins/echarts',
  );
  return {
    ...actual,
    echarts: {
      ...actual.echarts,
      init: (_el: unknown, theme?: unknown) => {
        echartsStubState.initCalls.push({ theme });
        return {
          dispose: vi.fn(),
          resize: vi.fn(),
          setOption: (option: unknown) => {
            echartsStubState.setOptionCalls.push(option);
          },
        };
      },
    },
  };
});

vi.mock('../api/screen-admin', async () => {
  const actual = await vi.importActual<typeof import('../api/screen-admin')>(
    '../api/screen-admin',
  );
  return {
    ...actual,
    createScreenApi: screenAdminMocks.createScreenApi,
    createScreenShareApi: screenAdminMocks.createScreenShareApi,
    deleteScreenApi: screenAdminMocks.deleteScreenApi,
    deleteScreenShareApi: screenAdminMocks.deleteScreenShareApi,
    discardScreenDraftApi: screenAdminMocks.discardScreenDraftApi,
    exportScreenApi: screenAdminMocks.exportScreenApi,
    getScreenDetailApi: screenAdminMocks.getScreenDetailApi,
    getScreenPageApi: screenAdminMocks.getScreenPageApi,
    getScreenRuntimeApi: screenAdminMocks.getScreenRuntimeApi,
    getScreenSharesApi: screenAdminMocks.getScreenSharesApi,
    getScreenSnapshotApi: screenAdminMocks.getScreenSnapshotApi,
    importScreenApi: screenAdminMocks.importScreenApi,
    issueAdminScreenWsTicketApi: screenAdminMocks.issueAdminScreenWsTicketApi,
    offlineScreenApi: screenAdminMocks.offlineScreenApi,
    publishScreenApi: screenAdminMocks.publishScreenApi,
    revokeScreenShareApi: screenAdminMocks.revokeScreenShareApi,
    updateScreenApi: screenAdminMocks.updateScreenApi,
  };
});

class MockWebSocket {
  static readonly CLOSED = 3;
  static readonly CLOSING = 2;
  static readonly CONNECTING = 0;
  static instances: MockWebSocket[] = [];
  static readonly OPEN = 1;

  binaryType: BinaryType = 'blob';
  bufferedAmount = 0;
  closeCalls: Array<{ code?: number; reason?: string }> = [];
  readonly CLOSED = 3;
  readonly CLOSING = 2;
  readonly CONNECTING = 0;
  extensions = '';
  onclose: ((this: WebSocket, ev: CloseEvent) => unknown) | null = null;
  onerror: ((this: WebSocket, ev: Event) => unknown) | null = null;
  onmessage: ((this: WebSocket, ev: MessageEvent) => unknown) | null = null;
  onopen: ((this: WebSocket, ev: Event) => unknown) | null = null;
  readonly OPEN = 1;
  protocol = '';
  readonly protocols?: string | string[];
  readyState = MockWebSocket.CONNECTING;
  sent: string[] = [];
  readonly url: string;

  constructor(url: string, protocols?: string | string[]) {
    this.url = url;
    this.protocols = protocols;
    MockWebSocket.instances.push(this);
  }

  addEventListener(): void {}

  close(code?: number, reason?: string): void {
    this.closeCalls.push({ code, reason });
    if (this.readyState === MockWebSocket.CLOSED) {
      return;
    }
    this.readyState = MockWebSocket.CLOSED;
    const ev = {
      code: code ?? 1000,
      reason: reason ?? '',
      wasClean: true,
    } as CloseEvent;
    this.onclose?.call(this as unknown as WebSocket, ev);
  }

  dispatchEvent(): boolean {
    return true;
  }

  emitClose(code: number, reason = ''): void {
    this.readyState = MockWebSocket.CLOSED;
    const ev = { code, reason, wasClean: code === 1000 } as CloseEvent;
    this.onclose?.call(this as unknown as WebSocket, ev);
  }

  emitMessage(payload: unknown): void {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    this.onmessage?.call(
      this as unknown as WebSocket,
      new MessageEvent('message', { data: raw }),
    );
  }

  emitOpen(): void {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }

  removeEventListener(): void {}

  send(data: ArrayBufferLike | ArrayBufferView | Blob | string): void {
    this.sent.push(typeof data === 'string' ? data : '[binary]');
  }
}

function collectSourceFiles(dirPath: string, excludeTests = true): string[] {
  const collected: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (excludeTests && entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collected.push(...collectSourceFiles(fullPath, excludeTests));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      collected.push(fullPath);
    }
  }
  return collected;
}

function createSampleSchema(): ScreenSchema {
  return {
    canvas: {
      backgroundColor: '#070b14',
      columns: 24,
      gap: 16,
      height: 1080,
      rowHeight: 40,
      scaleMode: 'fit',
      showHeader: true,
      subtitle: '实时运营监测大屏',
      theme: 'ateng-screen-dark',
      width: 1920,
    },
    version: 1,
    widgets: [
      {
        data: {
          cardType: 'kpi',
          metricCode: 'demo.realtime_kpi',
          params: {},
          refreshIntervalSec: 5,
          title: '实时在线用户',
          visualConfig: { showSubtitle: true, showTrend: true, unit: '人' },
        },
        h: 4,
        id: 'w-kpi-1',
        locked: false,
        minH: 4,
        minW: 4,
        w: 6,
        x: 0,
        y: 0,
      },
      {
        data: {
          cardType: 'gauge',
          metricCode: 'demo.system_load',
          params: {},
          refreshIntervalSec: 5,
          title: '系统负载',
          visualConfig: { thresholdDanger: 90, thresholdWarn: 70, unit: '%' },
        },
        h: 8,
        id: 'w-gauge-1',
        locked: false,
        minH: 4,
        minW: 4,
        w: 8,
        x: 6,
        y: 0,
      },
    ],
  };
}

function buildSampleScreenItem(
  overrides: Partial<ScreenPageItemVO> = {},
): ScreenPageItemVO {
  return {
    activeShareCount: 1,
    canvasHeight: 1080,
    canvasWidth: 1920,
    createTime: '2026-12-12 08:00:00',
    description: '核心业务运行态势',
    draftVersion: 2,
    hasUnpublishedChanges: false,
    id: '1001',
    onlineViewerCount: 2,
    publishedTime: '2026-12-12 09:30:00',
    publishedVersion: 2,
    screenCode: 'ops_cockpit_01',
    screenName: '生产运维驾驶舱',
    status: 'PUBLISHED',
    themeCode: 'ateng-screen-dark',
    updateTime: '2026-12-12 09:30:00',
    version: 3,
    ...overrides,
  };
}

function buildSampleScreenDetail(
  overrides: Partial<ScreenDetailVO> = {},
): ScreenDetailVO {
  const schema = createSampleSchema();
  return {
    ...buildSampleScreenItem(),
    draftSchema: schema,
    publishedSchema: schema,
    ...overrides,
  };
}

function buildSampleSnapshot(screenId = '1001'): ScreenSnapshotVO {
  return {
    items: [
      {
        data: {
          delta: '+6.4%',
          subtitle: '活跃会话',
          trend: 'up',
          unit: '人',
          value: 1850,
        },
        dataShape: 'KPI',
        metricCode: 'demo.realtime_kpi',
        sampledAt: '2026-12-12 10:00:00',
        widgetKey: 'w-kpi-1',
      },
      {
        data: { max: 100, min: 0, unit: '%', value: 42 },
        dataShape: 'GAUGE',
        metricCode: 'demo.system_load',
        sampledAt: '2026-12-12 10:00:00',
        widgetKey: 'w-gauge-1',
      },
    ],
    mode: 'published',
    sampledAt: '2026-12-12 10:00:00',
    screenId,
    version: 2,
  };
}

async function flushUi(waitMs = 35): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, waitMs));
  await nextTick();
}

async function flushMicrotasks(rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
    await nextTick();
  }
}

async function mountTestComponent(
  component: Parameters<typeof createApp>[0],
  options: {
    accessCodes?: string[];
    initialPath?: string;
    props?: Record<string, unknown>;
  } = {},
) {
  const EmptyStub = defineComponent({ render: () => h('div') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: EmptyStub, name: 'Dashboard', path: '/dashboard' },
      { component: ExtScreenIndexView, name: 'ExtScreen', path: '/ext/screen' },
      {
        component: ExtScreenViewerView,
        name: 'ExtScreenViewer',
        path: '/ext/screen/view/:id',
      },
      {
        component: ExtScreenPublicShareView,
        name: 'ExtScreenPublicShare',
        path: '/screen/share/:shareToken',
      },
    ],
  });
  await router.push(options.initialPath ?? '/ext/screen');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp(component, options.props ?? {});
  await initStores(app, {
    namespace: `vben-ext-screen-${Date.now()}-${Math.random()}`,
  });
  useAccessStore().setAccessCodes(options.accessCodes ?? ALL_SCREEN_PERMS);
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
    router,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

function setInputValueByTestId(
  root: ParentNode,
  testId: string,
  value: string,
  tag: 'input' | 'textarea' = 'input',
): void {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  const input =
    host instanceof HTMLInputElement || host instanceof HTMLTextAreaElement
      ? host
      : host?.querySelector(tag);
  expect(input).not.toBeNull();
  if (!input) {
    throw new Error(`Input not found for data-testid="${testId}"`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('blur', { bubbles: true }));
}

describe('ext-screen VBen module, pixel-aligned CSS Grid & realtime streams (#218)', () => {
  const currentFileDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentFileDir, '..');
  const appRoot = resolve(moduleRoot, '../../..');
  const repoRoot = resolve(appRoot, '../..');

  beforeEach(() => {
    vi.clearAllMocks();
    MockWebSocket.instances = [];
    echartsStubState.initCalls = [];
    echartsStubState.setOptionCalls = [];
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(message, 'success').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'error').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'warning').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'info').mockImplementation((() => () => {}) as never);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Modal.destroyAll();
  });

  it('enforces ADR-0010 zero legacy UI pkg, zero gridstack, no designer route, 1440px budget & EXT:SCREEN_PROXY fence', () => {
    expect(extScreenDescriptor.id).toBe('screen');
    expect(extScreenDescriptor.protectedRoutes).toHaveLength(1);
    expect(extScreenDescriptor.protectedRoutes?.[0]?.name).toBe(
      'ExtScreenViewer',
    );
    expect(extScreenDescriptor.protectedRoutes?.[0]?.path).toBe(
      '/ext/screen/view/:id',
    );
    expect(extScreenDescriptor.protectedRoutes?.[0]?.meta?.noBasicLayout).toBe(
      true,
    );
    expect(
      extScreenDescriptor.protectedRoutes?.some((route) =>
        route.path.includes('designer'),
      ),
    ).toBe(false);

    expect(extScreenDescriptor.publicRoutes).toHaveLength(1);
    expect(extScreenDescriptor.publicRoutes?.[0]?.name).toBe(
      'ExtScreenPublicShare',
    );
    expect(extScreenDescriptor.publicRoutes?.[0]?.path).toBe(
      '/screen/share/:shareToken',
    );
    expect(extScreenDescriptor.publicRoutes?.[0]?.meta?.ignoreAccess).toBe(
      true,
    );

    expect(normalizeViewComponentPath('ext/screen/index')).toBe(
      '/ext/screen/index.vue',
    );

    const legacyAtengkScope = ['@at', 'engk/'].join('');
    const forbiddenPkgPattern = new RegExp(
      `(?:from|import|require)\\s*\\(?[^;\\n]*['"](?:${legacyAtengkScope}|gridstack(?:\\/[^'"]*)?|ant-design-vue(?:\\/[^'"]*)?)['"]`,
      'i',
    );
    const appPkg = readFileSync(resolve(appRoot, 'package.json'), 'utf8');
    expect(appPkg).not.toContain('"gridstack"');
    expect(appPkg).not.toContain(`"${legacyAtengkScope}`);

    const files = collectSourceFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(16);
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(moduleRoot, filePath).replaceAll('\\', '/');
      expect(
        content,
        `${rel} 严禁导入 ${legacyAtengkScope}*、gridstack 或 ant-design-vue`,
      ).not.toMatch(forbiddenPkgPattern);
      expect(
        content,
        `${rel} 严禁使用 #/modules/ext-screen 自引用`,
      ).not.toMatch(/#\/modules\/ext-screen/);
      expect(content, `${rel} 严禁含 solid-ext-* 残留`).not.toMatch(
        /(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i,
      );
      expect(content, `${rel} 严禁裸 any 或 @ts-expect-error`).not.toMatch(
        /\bas\s+any\b|@ts-expect-error/,
      );
    }

    // 验证 1440px 主表格可见列宽总和 <= 1146px
    const cols = createScreenColumns();
    let visibleWidthSum = 0;
    for (const col of cols) {
      if (col.visible === false) {
        continue;
      }
      visibleWidthSum += Number(col.width ?? col.minWidth ?? 0);
    }
    expect(visibleWidthSum).toBeLessThanOrEqual(1146);

    // 验证 vite.config.ts 与 default.conf.template 中 EXT:SCREEN_PROXY 围栏早于 /admin
    const viteSource = readFileSync(resolve(appRoot, 'vite.config.ts'), 'utf8');
    const viteStart = viteSource.indexOf('// === EXT:SCREEN_PROXY:START ===');
    const viteEnd = viteSource.indexOf('// === EXT:SCREEN_PROXY:END ===');
    const viteAdmin = viteSource.indexOf("'/admin': {");
    expect(viteStart).toBeGreaterThan(-1);
    expect(viteEnd).toBeGreaterThan(viteStart);
    expect(viteEnd).toBeLessThan(viteAdmin);
    expect(viteSource).toContain("'/admin/ext/screen/ws'");
    expect(viteSource).toContain("'/public/ext/screen/ws'");
    expect(viteSource).toContain("'/public/ext/screen'");

    const nginxSource = readFileSync(
      resolve(repoRoot, 'deploy/docker/default.conf.template'),
      'utf8',
    );
    const nginxStart = nginxSource.indexOf('# === EXT:SCREEN_PROXY:START ===');
    const nginxEnd = nginxSource.indexOf('# === EXT:SCREEN_PROXY:END ===');
    const nginxAdmin = nginxSource.indexOf('location ^~ /admin/');
    expect(nginxStart).toBeGreaterThan(-1);
    expect(nginxEnd).toBeGreaterThan(nginxStart);
    expect(nginxEnd).toBeLessThan(nginxAdmin);
    expect(nginxSource).toContain('location = /admin/ext/screen/ws');
    expect(nginxSource).toContain('location = /public/ext/screen/ws');
    expect(nginxSource).toContain('location ^~ /public/ext/screen/');
  });

  it('matches pixel-identical CSS Grid (margin = gap / 2) & ScaleBox 3-mode geometry formulas', () => {
    // 1. ScaleBox: fit / width / fill / disabled 四态数学精确匹配 AtengScaleBox
    expect(
      computeScaleBoxMetrics({
        containerHeight: 720,
        containerWidth: 1920,
        height: 1080,
        mode: 'fit',
        width: 1920,
      }),
    ).toEqual({
      offsetX: 320,
      offsetY: 0,
      scale: 720 / 1080,
      scaleX: 720 / 1080,
      scaleY: 720 / 1080,
    });

    expect(
      computeScaleBoxMetrics({
        containerHeight: 720,
        containerWidth: 960,
        height: 1080,
        mode: 'width',
        width: 1920,
      }),
    ).toEqual({
      offsetX: 0,
      offsetY: 0,
      scale: 0.5,
      scaleX: 0.5,
      scaleY: 0.5,
    });

    expect(
      computeScaleBoxMetrics({
        containerHeight: 540,
        containerWidth: 960,
        height: 1080,
        mode: 'fill',
        width: 1920,
      }),
    ).toEqual({
      offsetX: 0,
      offsetY: 0,
      scale: 0.5,
      scaleX: 0.5,
      scaleY: 0.5,
    });

    expect(
      computeScaleBoxMetrics({
        containerHeight: 540,
        containerWidth: 960,
        disabled: true,
        height: 1080,
        mode: 'fit',
        width: 1920,
      }),
    ).toEqual({
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
    });

    // 2. ScreenReadonlyGrid: alignMode=gridstack margin = gap / 2, gridAutoRows = cellHeight - gap
    expect(
      computeReadonlyGridContainerStyle({
        alignMode: 'gridstack',
        cellHeight: 40,
        column: 24,
        gap: 16,
      }),
    ).toMatchObject({
      display: 'grid',
      gap: '16px',
      gridAutoRows: '24px',
      gridTemplateColumns: 'repeat(24, minmax(0, 1fr))',
      padding: '8px',
    });

    expect(
      computeReadonlyGridItemStyle({ h: 8, w: 12, x: 6, y: 4 }),
    ).toMatchObject({
      gridColumn: '7 / span 12',
      gridRow: '5 / span 8',
    });

    const [sampleW1, sampleW2] = createSampleSchema().widgets;
    if (!sampleW1 || !sampleW2) {
      throw new Error('Sample schema widgets missing');
    }
    const sanitized = sanitizeReadonlyLayout(
      [
        { ...sampleW1, w: 12, x: 20, y: 0 },
        { ...sampleW2, w: 12, x: 12, y: 0 },
        { ...sampleW2, id: 'w-overlap-3', w: 12, x: 12, y: 0 },
      ],
      24,
    );
    expect(sanitized[0]?.x).toBe(12);
    expect(sanitized[0]?.y).toBe(0);
    expect(sanitized[1]?.x).toBe(0);
    expect(sanitized[1]?.y).toBe(0);
    expect(sanitized[2]?.y).toBeGreaterThanOrEqual(4);

    // 3. 纯函数：WS 地址拼装、排行榜截取与导出 JSON 校验
    const wsUrl = resolveWebSocketUrl('/admin/ext/screen/ws', 'rtkt_vben_001');
    expect(wsUrl).toContain('/admin/ext/screen/ws?ticket=rtkt_vben_001');
    expect(wsUrl).not.toContain('satoken-admin');

    expect(
      extractRankRows(
        {
          metricCode: 'demo.rank',
          data: {
            items: [
              { label: 'B', value: 60 },
              { label: 'A', value: 120 },
            ],
            unit: '笔',
          },
          widgetKey: 'r1',
        },
        { topN: 1 },
      ),
    ).toEqual([
      { extra: null, label: 'A', ratio: 100, unit: '笔', value: 120 },
    ]);

    const parsed = parseImportedScreenJson(
      JSON.stringify({
        format: 'ateng-solid-screen',
        schema: createSampleSchema(),
        screenCode: 'imported_vben_01',
        screenName: '导入演示屏',
      }),
    );
    expect(parsed.screenCode).toBe('imported_vben_01');
    expect(parsed.schema.widgets).toHaveLength(2);
  });

  it('supports screen list actions, create with template, publish/offline, import, share once-url zeroing & revoke', async () => {
    const confirmConfigs: Array<{ content?: unknown; onOk?: () => unknown }> =
      [];
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      confirmConfigs.push({
        content: config?.content,
        onOk: config?.onOk as (() => unknown) | undefined,
      });
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const sampleRow = buildSampleScreenItem({
      hasUnpublishedChanges: true,
      id: '1001',
      status: 'PUBLISHED',
    });
    screenAdminMocks.getScreenPageApi.mockResolvedValue(
      createPageResult([sampleRow], 1),
    );
    screenAdminMocks.createScreenApi.mockResolvedValue(
      buildSampleScreenDetail({ id: '1002', screenCode: 'new_vben_01' }),
    );
    screenAdminMocks.publishScreenApi.mockResolvedValue(
      buildSampleScreenDetail({ id: '1001', publishedVersion: 3 }),
    );
    screenAdminMocks.offlineScreenApi.mockResolvedValue(
      buildSampleScreenDetail({ id: '1001', status: 'OFFLINE' }),
    );
    screenAdminMocks.importScreenApi.mockResolvedValue(
      buildSampleScreenDetail({ id: '1003', screenCode: 'imported_01' }),
    );
    screenAdminMocks.getScreenSharesApi.mockResolvedValue([
      {
        createTime: '2026-12-12 09:00:00',
        expireTime: null,
        id: '8801',
        lastAccessTime: null,
        onlineCount: 3,
        passcodeRequired: false,
        revoked: false,
        screenId: '1001',
        shareName: '既有分享入口',
        tokenPrefix: 'shr_abc',
      },
    ]);
    screenAdminMocks.createScreenShareApi.mockResolvedValue({
      createTime: '2026-12-12 10:05:00',
      expireTime: null,
      id: '8802',
      lastAccessTime: null,
      onlineCount: 0,
      passcodeRequired: false,
      revoked: false,
      screenId: '1001',
      shareName: '展厅大屏入口',
      sharePath: '/screen/share/shr_vben_once_plaintext_001',
      shareToken: 'shr_vben_once_plaintext_001',
      tokenPrefix: 'shr_vben',
    });
    screenAdminMocks.revokeScreenShareApi.mockResolvedValue();

    // 验证仅列表权限时隐藏新建/发布/分享按钮
    const listOnly = await mountTestComponent(ExtScreenIndexView, {
      accessCodes: [SCREEN_PERMS.LIST],
    });
    try {
      expect(
        listOnly.container.querySelector('[data-testid="screen-create-btn"]'),
      ).toBeNull();
      expect(
        listOnly.container.querySelector(
          '[data-testid="screen-publish-btn-1001"]',
        ),
      ).toBeNull();
      expect(
        listOnly.container.querySelector(
          '[data-testid="screen-view-btn-1001"]',
        ),
      ).not.toBeNull();
    } finally {
      listOnly.unmount();
    }

    // 完整权限挂载
    const mounted = await mountTestComponent(ExtScreenIndexView);
    try {
      expect(mounted.container.textContent).toContain('生产运维驾驶舱');
      // 严禁向用户暴露设计器按钮
      expect(
        mounted.container.querySelector('[data-testid^="screen-design-btn"]'),
      ).toBeNull();

      // 1. 打开新建大屏弹窗并勾选默认模板提交
      (
        mounted.container.querySelector(
          '[data-testid="screen-create-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(
        document.body.querySelector('[data-testid="screen-form-dialog"]'),
      ).not.toBeNull();

      setInputValueByTestId(
        document.body,
        'screen-form-name-input',
        'VBen 实时态势屏',
      );
      setInputValueByTestId(
        document.body,
        'screen-form-code-input',
        'new_vben_01',
      );
      (
        document.body.querySelector(
          '[data-testid="screen-form-submit"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();

      expect(screenAdminMocks.createScreenApi).toHaveBeenCalledWith(
        expect.objectContaining({
          applyDefaultTemplate: true,
          screenCode: 'new_vben_01',
          screenName: 'VBen 实时态势屏',
        }),
      );

      // 2. 发布大屏
      (
        mounted.container.querySelector(
          '[data-testid="screen-publish-btn-1001"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      await confirmConfigs[confirmConfigs.length - 1]?.onOk?.();
      await flushUi();
      expect(screenAdminMocks.publishScreenApi).toHaveBeenCalledWith('1001', {
        version: 3,
      });

      // 3. 导入脱敏 JSON
      (
        mounted.container.querySelector(
          '[data-testid="screen-import-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      setInputValueByTestId(
        document.body,
        'screen-import-json-input',
        JSON.stringify({
          format: 'ateng-solid-screen',
          schema: createSampleSchema(),
          screenCode: 'imported_01',
          screenName: '导入示例屏',
        }),
        'textarea',
      );
      (
        document.body.querySelector(
          '[data-testid="screen-import-submit"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(screenAdminMocks.importScreenApi).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'CREATE',
          screenCode: 'imported_01',
        }),
      );

      // 4. 打开分享治理抽屉 -> 创建分享 -> 弹出一次性完整链接弹窗 -> 确认立即清零明文 -> 撤销分享
      (
        mounted.container.querySelector(
          '[data-testid="screen-share-btn-1001"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(
        document.body.querySelector('[data-testid="screen-share-drawer"]'),
      ).not.toBeNull();

      setInputValueByTestId(
        document.body,
        'screen-share-name-input',
        '展厅大屏入口',
      );
      (
        document.body.querySelector(
          '[data-testid="screen-share-create-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();

      const onceUrlNode = document.body.querySelector(
        '[data-testid="screen-share-once-url"]',
      );
      expect(onceUrlNode?.textContent).toContain(
        '/screen/share/shr_vben_once_plaintext_001',
      );

      (
        document.body.querySelector(
          '[data-testid="screen-share-once-confirm-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(
        document.body.querySelector('[data-testid="screen-share-once-url"]'),
      ).toBeNull();
      expect(document.body.textContent).not.toContain(
        'shr_vben_once_plaintext_001',
      );

      (
        document.body.querySelector(
          '[data-testid="screen-share-revoke-btn-8801"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      await confirmConfigs[confirmConfigs.length - 1]?.onOk?.();
      await flushUi();
      expect(screenAdminMocks.revokeScreenShareApi).toHaveBeenCalledWith(
        '8801',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('verifies snapshot-first WS, $subscribe reconnect, rAF batching, visibility polling, viewer tenant redirect & public share two-step unlock', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket);
    vi.useFakeTimers();

    // Part A: useScreenLiveStream 状态机（@vueuse/core useWebSocket）
    const fetchSnapshotMock = vi
      .fn<() => Promise<ScreenSnapshotVO>>()
      .mockResolvedValue(buildSampleSnapshot('1001'));
    const issueWsTicketMock = vi
      .fn<() => Promise<ScreenWsTicketVO>>()
      .mockResolvedValue({
        endpointId: 'default',
        expiresInSeconds: 15,
        ticket: 'rtkt_reconnect_002',
        wsPath: '/admin/ext/screen/ws',
      });

    const scope = effectScope();
    const stream = scope.run(() => useScreenLiveStream());
    expect(stream).toBeDefined();
    if (!stream) {
      throw new Error('useScreenLiveStream failed inside effectScope');
    }

    try {
      await stream.start({
        fetchSnapshot: fetchSnapshotMock,
        groupId: 'screen:0:1001:published',
        initialWsTicket: 'rtkt_init_001',
        issueWsTicket: issueWsTicketMock,
        pollIntervalMs: 3000,
        realtimeEnabled: true,
        wsPath: '/admin/ext/screen/ws',
      });

      expect(stream.snapshotLoaded.value).toBe(true);
      expect(stream.metricsByWidgetKey.value['w-kpi-1']?.metricCode).toBe(
        'demo.realtime_kpi',
      );
      expect(MockWebSocket.instances).toHaveLength(1);
      const ws1 = MockWebSocket.instances[0];
      expect(ws1?.url).toContain('/admin/ext/screen/ws?ticket=rtkt_init_001');
      expect(ws1?.url).not.toContain('satoken-admin');

      // 建连后发送 $subscribe，并接收 screen:metrics 帧经 rAF 批刷
      ws1?.emitOpen();
      await nextTick();
      expect(stream.connectionState.value).toBe('live');
      expect(
        ws1?.sent.some(
          (msg) =>
            msg.includes('$subscribe') &&
            msg.includes('screen:0:1001:published'),
        ),
      ).toBe(true);

      ws1?.emitMessage({
        data: {
          items: [
            {
              data: { unit: '人', value: 4200 },
              dataShape: 'KPI',
              metricCode: 'demo.realtime_kpi',
              sampledAt: '2026-12-12 10:00:05',
              widgetKey: 'w-kpi-1',
            },
          ],
          mode: 'published',
          screenId: '1001',
        },
        event: 'screen:metrics',
      });
      await vi.advanceTimersByTimeAsync(25);
      await nextTick();
      expect(
        (stream.metricsByWidgetKey.value['w-kpi-1']?.data as { value?: number })
          ?.value,
      ).toBe(4200);

      // 断线 -> 切入受 visibilitychange 控制的降级轮询 -> 退避重连换票并再次发送 $subscribe
      ws1?.emitClose(1006, 'network_drop');
      await nextTick();
      expect(stream.connectionState.value).toBe('reconnecting');

      fetchSnapshotMock.mockClear();
      await vi.advanceTimersByTimeAsync(3100);
      expect(fetchSnapshotMock).toHaveBeenCalled();

      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      fetchSnapshotMock.mockClear();
      await vi.advanceTimersByTimeAsync(20_000);
      expect(fetchSnapshotMock).not.toHaveBeenCalled();

      // 重连器已在退避窗口内换取新票据并建连，发射 emitOpen 校验二次 $subscribe
      expect(issueWsTicketMock).toHaveBeenCalledTimes(1);
      expect(MockWebSocket.instances).toHaveLength(2);
      const ws2 = MockWebSocket.instances[1];
      expect(ws2?.url).toContain('ticket=rtkt_reconnect_002');
      ws2?.emitOpen();
      await nextTick();
      expect(stream.connectionState.value).toBe('live');
      expect(
        ws2?.sent.some(
          (msg) =>
            msg.includes('$subscribe') &&
            msg.includes('screen:0:1001:published'),
        ),
      ).toBe(true);

      // 收到 4002 踢断 -> 停重连切 unavailable
      ws2?.emitClose(WS_CLOSE_KICKED_OUT, 'kicked');
      await nextTick();
      expect(stream.connectionState.value).toBe('unavailable');
      const countAfterKick = MockWebSocket.instances.length;
      await vi.advanceTimersByTimeAsync(15_000);
      expect(MockWebSocket.instances).toHaveLength(countAfterKick);

      // realtimeEnabled = false -> 保持轮询不建连 WS
      MockWebSocket.instances = [];
      await stream.start({
        fetchSnapshot: fetchSnapshotMock,
        groupId: 'screen:0:1001:published',
        issueWsTicket: issueWsTicketMock,
        pollIntervalMs: 3000,
        realtimeEnabled: false,
        wsPath: '/admin/ext/screen/ws',
      });
      expect(stream.connectionState.value).toBe('polling');
      expect(MockWebSocket.instances).toHaveLength(0);

      // 恢复 visible 以便后续组件挂载用例执行
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
    } finally {
      scope.stop();
    }

    vi.useRealTimers();

    // Part B: ExtScreenViewer（超管切租户停止 WS 并回跳 /ext/screen）
    MockWebSocket.instances = [];
    screenAdminMocks.getScreenRuntimeApi.mockResolvedValue({
      groupId: 'screen:0:1001:published',
      mode: 'published',
      realtimeEnabled: true,
      schema: createSampleSchema(),
      screenId: '1001',
      screenName: '生产运维驾驶舱',
      status: 'PUBLISHED',
      version: 2,
      wsPath: '/admin/ext/screen/ws',
    });
    screenAdminMocks.getScreenSnapshotApi.mockResolvedValue(
      buildSampleSnapshot('1001'),
    );
    screenAdminMocks.issueAdminScreenWsTicketApi.mockResolvedValue({
      endpointId: 'default',
      expiresInSeconds: 15,
      ticket: 'rtkt_viewer_001',
      wsPath: '/admin/ext/screen/ws',
    });

    const viewerMounted = await mountTestComponent(ExtScreenViewerView, {
      initialPath: '/ext/screen/view/1001',
    });
    try {
      expect(
        viewerMounted.container.querySelector(
          '[data-testid="screen-runtime-stage"]',
        ),
      ).not.toBeNull();
      expect(
        viewerMounted.container.querySelector(
          '[data-testid="screen-runtime-scale-box"]',
        ),
      ).not.toBeNull();
      expect(
        viewerMounted.container.querySelector(
          '[data-testid="screen-runtime-widget-w-kpi-1"]',
        ),
      ).not.toBeNull();
      expect(
        viewerMounted.container.querySelector(
          '[data-testid="screen-runtime-widget-w-gauge-1"]',
        ),
      ).not.toBeNull();
      expect(echartsStubState.initCalls[0]?.theme).toBe('ateng-screen-dark');
      expect(MockWebSocket.instances).toHaveLength(1);
      const viewerWs = MockWebSocket.instances[0];
      viewerWs?.emitOpen();
      await flushUi();
      expect(
        viewerMounted.container.querySelector(
          '[data-testid="screen-ws-status-badge"]',
        )?.textContent,
      ).toContain('WS 实时推流');

      const tenantStore = useTenantStore();
      tenantStore.activeTenantId = '2001';
      await flushUi();
      expect(viewerWs?.closeCalls.length).toBeGreaterThanOrEqual(1);
      expect(viewerMounted.router.currentRoute.value.path).toBe('/ext/screen');
    } finally {
      viewerMounted.unmount();
    }

    // Part C: ExtScreenPublicShare（仅用 publicScreenClient，零 requestClient，两步解锁与 429 锁定）
    MockWebSocket.instances = [];
    const adminReqGetSpy = vi.spyOn(requestClient, 'get');
    const adminReqPostSpy = vi.spyOn(requestClient, 'post');

    const publicGetSpy = vi.spyOn(publicScreenClient, 'get').mockResolvedValue({
      canvasHeight: 1080,
      canvasWidth: 1920,
      passcodeRequired: true,
      screenName: '公开展示驾驶舱',
      shareName: '展厅大屏入口',
      themeCode: 'ateng-screen-dark',
    } satisfies PublicScreenMetaVO);

    const publicPostSpy = vi
      .spyOn(publicScreenClient, 'post')
      .mockImplementation(async (url: string, data?: unknown) => {
        if (url === '/public/ext/screen/shares/shr_vben_01/unlock') {
          const body = data as undefined | { passcode?: string };
          if (body?.passcode === 'bad1') {
            throw new AdminApiError({
              code: SCREEN_ERROR_CODES.PASSCODE_INVALID,
              msg: '查看口令错误',
              status: 401,
            });
          }
          if (body?.passcode === 'bad_lock') {
            throw new AdminApiError({
              code: SCREEN_ERROR_CODES.PASSCODE_LOCKED,
              msg: '连续输错口令已锁定，请 120 秒后再试',
              status: 429,
            });
          }
          return {
            accessExpiresInSeconds: 7200,
            groupId: 'screen:0:1001:published',
            publishedVersion: 2,
            realtimeEnabled: true,
            schema: createSampleSchema(),
            screenId: '1001',
            screenName: '公开展示驾驶舱',
            shareAccessToken: 'sat_vben_readonly_001',
            wsPath: '/public/ext/screen/ws',
            wsTicket: 'rtkt_public_vben_001',
          } satisfies PublicScreenUnlockVO;
        }
        if (url === '/public/ext/screen/shares/shr_vben_01/metrics/snapshot') {
          return buildSampleSnapshot('1001');
        }
        return null;
      });

    const shareMounted = await mountTestComponent(ExtScreenPublicShareView, {
      initialPath: '/screen/share/shr_vben_01',
    });
    vi.useFakeTimers();
    try {
      expect(publicGetSpy).toHaveBeenCalledWith(
        '/public/ext/screen/shares/shr_vben_01/meta',
      );
      expect(
        shareMounted.container.querySelector(
          '[data-testid="screen-share-passcode-form"]',
        ),
      ).not.toBeNull();
      expect(
        shareMounted.container.querySelector(
          '[data-testid="screen-runtime-stage"]',
        ),
      ).toBeNull();

      // 错误口令 117013
      setInputValueByTestId(
        shareMounted.container,
        'screen-share-passcode-input',
        'bad1',
      );
      await nextTick();
      (
        shareMounted.container.querySelector(
          '[data-testid="screen-share-unlock-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushMicrotasks();
      expect(
        shareMounted.container.querySelector(
          '[data-testid="screen-share-passcode-error"]',
        ),
      ).not.toBeNull();

      // 触发 429/117014 防爆破锁定倒计时
      setInputValueByTestId(
        shareMounted.container,
        'screen-share-passcode-input',
        'bad_lock',
      );
      await nextTick();
      (
        shareMounted.container.querySelector(
          '[data-testid="screen-share-unlock-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushMicrotasks();
      const lockAlert = shareMounted.container.querySelector(
        '[data-testid="screen-share-lockout-alert"]',
      );
      expect(lockAlert).not.toBeNull();
      expect(lockAlert?.textContent).toContain('2 分 00 秒');

      // 锁定到期后正确解锁
      await vi.advanceTimersByTimeAsync(121_000);
      await flushMicrotasks();

      setInputValueByTestId(
        shareMounted.container,
        'screen-share-passcode-input',
        'pass1234',
      );
      await nextTick();
      (
        shareMounted.container.querySelector(
          '[data-testid="screen-share-unlock-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushMicrotasks();

      expect(publicPostSpy).toHaveBeenCalledWith(
        '/public/ext/screen/shares/shr_vben_01/metrics/snapshot',
        undefined,
        {
          headers: {
            [SHARE_ACCESS_HEADER]: 'sat_vben_readonly_001',
          },
        },
      );
      expect(adminReqGetSpy).not.toHaveBeenCalled();
      expect(adminReqPostSpy).not.toHaveBeenCalled();
      expect(
        shareMounted.container.querySelector(
          '[data-testid="screen-runtime-stage"]',
        ),
      ).not.toBeNull();

      // WS 4002 踢断立即进入不可用提示页
      expect(MockWebSocket.instances).toHaveLength(1);
      const shareWs = MockWebSocket.instances[0];
      expect(shareWs?.url).toContain(
        '/public/ext/screen/ws?ticket=rtkt_public_vben_001',
      );
      shareWs?.emitOpen();
      await flushMicrotasks();
      shareWs?.emitClose(WS_CLOSE_KICKED_OUT, 'revoked');
      await flushMicrotasks();
      expect(
        shareMounted.container.querySelector(
          '[data-testid="screen-share-unavailable-state"]',
        ),
      ).not.toBeNull();
    } finally {
      vi.useRealTimers();
      shareMounted.unmount();
    }
  });
});
