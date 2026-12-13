/* eslint-disable vue/one-component-per-file */
import type {
  OpenAppCreateRequest,
  OpenAppPageQuery,
  OpenAppSecretCreatedVO,
  OpenAppStatusRequest,
  OpenAppUpdateRequest,
  OpenAppVO,
  OpenCallLogPageQuery,
  OpenCallLogVO,
  OpenPlatformScopeDefinition,
  OpenWebhookCreateRequest,
  OpenWebhookEventDefinition,
  OpenWebhookLogPageQuery,
  OpenWebhookLogVO,
  OpenWebhookPageQuery,
  OpenWebhookSecretCreatedVO,
  OpenWebhookStatusRequest,
  OpenWebhookTestResultVO,
  OpenWebhookUpdateRequest,
  OpenWebhookVO,
  SecretRotateRequest,
} from '../api/open-platform';

import type { PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { initStores, useAccessStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult, requestClient } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { registerSolidIcons } from '#/utils';

import OpenAppFormDrawer from '../components/open-app-form-drawer.vue';
import OpenSecretOnceModal from '../components/open-secret-once-modal.vue';
import OpenWebhookFormDrawer from '../components/open-webhook-form-drawer.vue';
import OpenWebhookTab from '../components/open-webhook-tab.vue';
import OpenWebhookTestDrawer from '../components/open-webhook-test-drawer.vue';
import extOpenPlatformDescriptor from '../index';
import {
  createOpenAppColumns,
  createOpenCallLogColumns,
  createOpenWebhookColumns,
  createOpenWebhookLogColumns,
} from '../open-platform-config';
import {
  canReplayWebhookLog,
  formatDurationMs,
  formatJsonPretty,
  formatSecondaryGraceRemaining,
  groupEventsByCategory,
  groupScopesByCategory,
  normalizeCallLogSearchQuery,
  normalizeWebhookLogSearchQuery,
  OPEN_PLATFORM_PERMS,
  validateCustomHeaderEntries,
} from '../open-platform-helper';
import ExtOpenPlatformView from '../views/index.vue';

/**
 * VBen 端 `ext-open-platform` 四 Tab 工作台、7 权限矩阵、一次明文清零、
 * 双密钥轮换、Webhook 熔断/测试/投递重放与架构边界离线单元测试（#210）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

const ALL_OPEN_PLATFORM_PERMS = [
  OPEN_PLATFORM_PERMS.LIST,
  OPEN_PLATFORM_PERMS.CREATE,
  OPEN_PLATFORM_PERMS.UPDATE,
  OPEN_PLATFORM_PERMS.DELETE,
  OPEN_PLATFORM_PERMS.ROTATE_SECRET,
  OPEN_PLATFORM_PERMS.WEBHOOK,
  OPEN_PLATFORM_PERMS.LOG,
];

const openPlatformApiMocks = vi.hoisted(() => ({
  createOpenAppApi:
    vi.fn<(data: OpenAppCreateRequest) => Promise<OpenAppSecretCreatedVO>>(),
  createOpenWebhookApi:
    vi.fn<
      (data: OpenWebhookCreateRequest) => Promise<OpenWebhookSecretCreatedVO>
    >(),
  deleteOpenAppApi: vi.fn<(id: string) => Promise<void>>(),
  deleteOpenWebhookApi: vi.fn<(id: string) => Promise<void>>(),
  getOpenAppDetailApi: vi.fn<(id: string) => Promise<OpenAppVO>>(),
  getOpenAppPageApi:
    vi.fn<(params?: OpenAppPageQuery) => Promise<PageResult<OpenAppVO>>>(),
  getOpenCallLogDetailApi: vi.fn<(id: string) => Promise<OpenCallLogVO>>(),
  getOpenCallLogPageApi:
    vi.fn<
      (params?: OpenCallLogPageQuery) => Promise<PageResult<OpenCallLogVO>>
    >(),
  getOpenPlatformScopesApi:
    vi.fn<() => Promise<OpenPlatformScopeDefinition[]>>(),
  getOpenWebhookDetailApi: vi.fn<(id: string) => Promise<OpenWebhookVO>>(),
  getOpenWebhookEventTypesApi:
    vi.fn<() => Promise<OpenWebhookEventDefinition[]>>(),
  getOpenWebhookLogDetailApi:
    vi.fn<(id: string) => Promise<OpenWebhookLogVO>>(),
  getOpenWebhookLogPageApi:
    vi.fn<
      (
        params?: OpenWebhookLogPageQuery,
      ) => Promise<PageResult<OpenWebhookLogVO>>
    >(),
  getOpenWebhookPageApi:
    vi.fn<
      (params?: OpenWebhookPageQuery) => Promise<PageResult<OpenWebhookVO>>
    >(),
  replayOpenWebhookLogApi: vi.fn<(id: string) => Promise<void>>(),
  resetOpenWebhookCircuitApi: vi.fn<(id: string) => Promise<void>>(),
  revokeOpenAppSecondarySecretApi: vi.fn<(id: string) => Promise<void>>(),
  revokeOpenWebhookSecondarySecretApi: vi.fn<(id: string) => Promise<void>>(),
  rotateOpenAppSecretApi:
    vi.fn<
      (
        id: string,
        data?: SecretRotateRequest,
      ) => Promise<OpenAppSecretCreatedVO>
    >(),
  rotateOpenWebhookSecretApi:
    vi.fn<
      (
        id: string,
        data?: SecretRotateRequest,
      ) => Promise<OpenWebhookSecretCreatedVO>
    >(),
  testOpenWebhookApi: vi.fn<(id: string) => Promise<OpenWebhookTestResultVO>>(),
  updateOpenAppApi:
    vi.fn<(id: string, data: OpenAppUpdateRequest) => Promise<void>>(),
  updateOpenAppStatusApi:
    vi.fn<
      (id: string, status: OpenAppStatusRequest['status']) => Promise<void>
    >(),
  updateOpenWebhookApi:
    vi.fn<(id: string, data: OpenWebhookUpdateRequest) => Promise<void>>(),
  updateOpenWebhookStatusApi:
    vi.fn<
      (id: string, status: OpenWebhookStatusRequest['status']) => Promise<void>
    >(),
}));

vi.mock('../api/open-platform', async () => {
  const actual = await vi.importActual<typeof import('../api/open-platform')>(
    '../api/open-platform',
  );
  return {
    ...actual,
    createOpenAppApi: openPlatformApiMocks.createOpenAppApi,
    createOpenWebhookApi: openPlatformApiMocks.createOpenWebhookApi,
    deleteOpenAppApi: openPlatformApiMocks.deleteOpenAppApi,
    deleteOpenWebhookApi: openPlatformApiMocks.deleteOpenWebhookApi,
    getOpenAppDetailApi: openPlatformApiMocks.getOpenAppDetailApi,
    getOpenAppPageApi: openPlatformApiMocks.getOpenAppPageApi,
    getOpenCallLogDetailApi: openPlatformApiMocks.getOpenCallLogDetailApi,
    getOpenCallLogPageApi: openPlatformApiMocks.getOpenCallLogPageApi,
    getOpenPlatformScopesApi: openPlatformApiMocks.getOpenPlatformScopesApi,
    getOpenWebhookDetailApi: openPlatformApiMocks.getOpenWebhookDetailApi,
    getOpenWebhookEventTypesApi:
      openPlatformApiMocks.getOpenWebhookEventTypesApi,
    getOpenWebhookLogDetailApi: openPlatformApiMocks.getOpenWebhookLogDetailApi,
    getOpenWebhookLogPageApi: openPlatformApiMocks.getOpenWebhookLogPageApi,
    getOpenWebhookPageApi: openPlatformApiMocks.getOpenWebhookPageApi,
    replayOpenWebhookLogApi: openPlatformApiMocks.replayOpenWebhookLogApi,
    resetOpenWebhookCircuitApi: openPlatformApiMocks.resetOpenWebhookCircuitApi,
    revokeOpenAppSecondarySecretApi:
      openPlatformApiMocks.revokeOpenAppSecondarySecretApi,
    revokeOpenWebhookSecondarySecretApi:
      openPlatformApiMocks.revokeOpenWebhookSecondarySecretApi,
    rotateOpenAppSecretApi: openPlatformApiMocks.rotateOpenAppSecretApi,
    rotateOpenWebhookSecretApi: openPlatformApiMocks.rotateOpenWebhookSecretApi,
    testOpenWebhookApi: openPlatformApiMocks.testOpenWebhookApi,
    updateOpenAppApi: openPlatformApiMocks.updateOpenAppApi,
    updateOpenAppStatusApi: openPlatformApiMocks.updateOpenAppStatusApi,
    updateOpenWebhookApi: openPlatformApiMocks.updateOpenWebhookApi,
    updateOpenWebhookStatusApi: openPlatformApiMocks.updateOpenWebhookStatusApi,
  };
});

const SAMPLE_SCOPES: OpenPlatformScopeDefinition[] = [
  {
    description: '读取租户用户基础资料',
    group: 'USER',
    label: '读取用户',
    scope: 'user:read',
  },
  {
    description: '读取组织部门树结构',
    group: 'DEPT',
    label: '读取部门',
    scope: 'dept:read',
  },
];

const SAMPLE_EVENTS: OpenWebhookEventDefinition[] = [
  {
    description: '用户创建后推送回调通知',
    eventType: 'user.created',
    group: 'USER',
    label: '用户创建事件',
    samplePayload: '{"event":"user.created","data":{"userId":"10001"}}',
  },
  {
    description: '订单支付完成后推送回调通知',
    eventType: 'order.paid',
    group: 'ORDER',
    label: '订单支付事件',
    samplePayload: '{"event":"order.paid","data":{"orderNo":"ORD-001"}}',
  },
];

function buildSampleApp(overrides: Partial<OpenAppVO> = {}): OpenAppVO {
  return {
    appKey: 'ak_partner_demo_001',
    appName: '伙伴订单接入应用',
    createTime: '2026-12-10 09:00:00',
    expireTime: '2027-12-31 23:59:59',
    hasSecondarySecret: true,
    id: '101',
    ipWhitelist: '10.0.0.0/8',
    lastCallTime: '2026-12-12 09:10:00',
    rateLimitPerMinute: 120,
    remark: 'ERP 同步对接',
    scopes: ['user:read', 'dept:read'],
    secondarySecretExpireTime: '2099-01-01 00:00:00',
    secretMasked: '****9f2a',
    signAlgorithm: 'HMAC-SHA256',
    status: 0,
    tenantId: '0',
    updateTime: '2026-12-12 09:10:00',
    ...overrides,
  };
}

function buildSampleWebhook(
  overrides: Partial<OpenWebhookVO> = {},
): OpenWebhookVO {
  return {
    appId: null,
    appName: null,
    consecutiveFailures: 5,
    createTime: '2026-12-10 09:30:00',
    customHeaders: { 'X-Partner-Env': 'prod' },
    hasSecondarySecret: false,
    id: '201',
    lastDeliveryTime: '2026-12-12 09:20:00',
    maxRetries: 5,
    remark: '租户级全局事件回调',
    secondarySecretExpireTime: null,
    secretMasked: '****c81e',
    skippedCount: 12,
    status: 'CIRCUIT_OPEN',
    subscribedEvents: ['user.created'],
    targetUrl: 'https://partner.example.com/webhooks/solid',
    targetUrlMasked: 'https://partner.example.com/***',
    tenantId: '0',
    timeoutMs: 5000,
    updateTime: '2026-12-12 09:20:00',
    webhookName: '主订单事件订阅',
    ...overrides,
  };
}

function buildSampleCallLog(
  overrides: Partial<OpenCallLogVO> = {},
): OpenCallLogVO {
  return {
    appId: '101',
    appKey: 'ak_partner_demo_001',
    bizCode: 200,
    clientIp: '203.0.113.10',
    createTime: '2026-12-12 09:40:00',
    durationMs: 42,
    errorMsg: null,
    httpMethod: 'GET',
    httpStatus: 200,
    id: '601',
    requestPath: '/open/v1/users',
    tenantId: '0',
    traceId: 'trace-open-601',
    ...overrides,
  };
}

function buildSampleWebhookLog(
  overrides: Partial<OpenWebhookLogVO> = {},
): OpenWebhookLogVO {
  return {
    createTime: '2026-12-12 09:50:00',
    deliveryStatus: 'DEAD_LETTER',
    durationMs: 5020,
    errorMessage: 'Connect timed out',
    eventId: 'wh_evt_701',
    eventType: 'user.created',
    httpStatus: 504,
    id: '701',
    isTest: 0,
    maxRetries: 5,
    nextRetryTime: null,
    payloadJson: '{"event":"user.created","note":"<script>alert(1)</script>"}',
    responseSnippet: '<html><script>alert(2)</script>gateway timeout</html>',
    retryCount: 3,
    targetUrlMasked: 'https://partner.example.com/***',
    tenantId: '0',
    updateTime: '2026-12-12 09:50:00',
    webhookId: '201',
    ...overrides,
  };
}

function collectSourceFiles(dirPath: string, excludeTests = true): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (excludeTests && entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      result.push(...collectSourceFiles(fullPath, excludeTests));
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
  options: { accessCodes?: string[]; props?: Record<string, unknown> } = {},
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
    namespace: `vben-open-platform-${Date.now()}-${Math.random()}`,
  });
  useAccessStore().setAccessCodes(
    options.accessCodes ?? ALL_OPEN_PLATFORM_PERMS,
  );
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

function setInputValueByTestId(
  root: ParentNode,
  testId: string,
  value: string,
): void {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  const input =
    host instanceof HTMLInputElement ? host : host?.querySelector('input');
  expect(input).not.toBeNull();
  if (!input) {
    throw new Error(`Input element not found for data-testid="${testId}"`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function findCheckboxInputByCode(
  root: ParentNode,
  groupTestId: string,
  code: string,
): HTMLInputElement | null {
  const labels = root.querySelectorAll(`[data-testid="${groupTestId}"] label`);
  for (const label of labels) {
    if (label.textContent?.includes(code)) {
      return label.querySelector('input[type="checkbox"]');
    }
  }
  return null;
}

describe('ext-open-platform module (#210)', () => {
  const currentFileDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentFileDir, '..');
  const appSrcRoot = resolve(moduleRoot, '../..');

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    message.destroy();
    Modal.destroyAll();
    document.body.innerHTML = '';
    vi.spyOn(message, 'success').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'error').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'warning').mockImplementation((() => () => {}) as never);
    vi.spyOn(message, 'info').mockImplementation((() => () => {}) as never);

    openPlatformApiMocks.getOpenPlatformScopesApi.mockResolvedValue(
      SAMPLE_SCOPES,
    );
    openPlatformApiMocks.getOpenWebhookEventTypesApi.mockResolvedValue(
      SAMPLE_EVENTS,
    );
    openPlatformApiMocks.getOpenAppPageApi.mockResolvedValue(
      createPageResult([buildSampleApp()], 1),
    );
    openPlatformApiMocks.getOpenWebhookPageApi.mockResolvedValue(
      createPageResult([buildSampleWebhook()], 1),
    );
    openPlatformApiMocks.getOpenCallLogPageApi.mockResolvedValue(
      createPageResult([buildSampleCallLog()], 1),
    );
    openPlatformApiMocks.getOpenWebhookLogPageApi.mockResolvedValue(
      createPageResult([buildSampleWebhookLog()], 1),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    message.destroy();
    Modal.destroyAll();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('registers descriptor, resolves ext/open-platform view path, and enforces ADR-0010 pure VBen & zero-legacy boundaries', async () => {
    expect(extOpenPlatformDescriptor).toEqual({
      id: 'open-platform',
      name: '开放平台',
    });
    expect(normalizeViewComponentPath('ext/open-platform/index')).toBe(
      '/ext/open-platform/index.vue',
    );

    const legacyUiPkg = ['@at', 'engk/'].join('');
    const legacyAntPkg = ['ant', 'design', 'vue'].join('-');
    const legacyCssToken = `${['solid', 'ext'].join('-')}-`;
    const legacyOpenToken = ['Open', 'Api'].join('');
    const forbiddenHtmlDirective = ['v', 'html'].join('-');
    const forbiddenCssOverride = ['!', 'important'].join('');

    for (const filePath of collectSourceFiles(moduleRoot, true)) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(moduleRoot, filePath);
      expect(content, `${rel} must not reference legacy UI lib`).not.toContain(
        legacyUiPkg,
      );
      expect(
        content,
        `${rel} must not reference legacy ant package`,
      ).not.toContain(legacyAntPkg);
      expect(
        content,
        `${rel} must not reference legacy CSS prefix`,
      ).not.toContain(legacyCssToken);
      expect(
        content,
        `${rel} must use OpenApp naming instead of legacy naming`,
      ).not.toContain(legacyOpenToken);
      expect(
        content,
        `${rel} must not render raw HTML directive`,
      ).not.toContain(forbiddenHtmlDirective);
      expect(
        content,
        `${rel} must not override with highest CSS specificity`,
      ).not.toContain(forbiddenCssOverride);
      expect(content, `${rel} must not use unsafe any cast`).not.toMatch(
        /\bas\s+any\b/,
      );
    }

    // 核心壳代码不得静态依赖业务扩展目录 ext-open-platform
    for (const filePath of collectSourceFiles(appSrcRoot, true)) {
      if (filePath.includes(`${resolve(appSrcRoot, 'modules')}`)) {
        continue;
      }
      const content = readFileSync(filePath, 'utf8');
      expect(content).not.toContain('ext-open-platform');
    }

    // 校验真实 API 模块接口路径与传参
    const actualApi = await vi.importActual<
      typeof import('../api/open-platform')
    >('../api/open-platform');
    const getSpy = vi.spyOn(requestClient, 'get').mockResolvedValueOnce([]);
    await actualApi.getOpenPlatformScopesApi();
    expect(getSpy).toHaveBeenCalledWith('/admin/ext/open-platform/scopes');

    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValueOnce({
      deliveryStatus: 'SUCCESS',
      durationMs: 25,
      eventId: 'evt-1',
      httpStatus: 200,
      logId: '801',
      occurredTime: '2026-12-12 10:00:00',
      success: true,
    } satisfies OpenWebhookTestResultVO);
    await actualApi.testOpenWebhookApi('201');
    expect(postSpy).toHaveBeenCalledWith(
      '/admin/ext/open-platform/webhooks/201/test',
    );
  });

  it('enforces 1440px column width budgets and validates pure helper utilities cleanly', () => {
    for (const columns of [
      createOpenAppColumns(),
      createOpenWebhookColumns(),
      createOpenCallLogColumns(),
      createOpenWebhookLogColumns(),
    ]) {
      const visibleWidthSum = columns
        .filter((col) => col.visible !== false)
        .reduce((sum, col) => sum + Number(col.width ?? col.minWidth ?? 0), 0);
      expect(visibleWidthSum).toBeLessThanOrEqual(1146);
    }

    expect(formatDurationMs(null)).toBe('--');
    expect(formatDurationMs(320)).toBe('320 ms');
    expect(formatDurationMs(2450)).toBe('2.45 s');
    expect(formatJsonPretty('{"a":1}')).toContain('"a": 1');
    expect(formatJsonPretty('{invalid')).toBe('{invalid');
    expect(formatSecondaryGraceRemaining(null)).toBe('宽限中');
    expect(formatSecondaryGraceRemaining('2000-01-01 00:00:00')).toBe('已过期');

    expect(
      canReplayWebhookLog({ deliveryStatus: 'DEAD_LETTER', isTest: 0 }),
    ).toBe(true);
    expect(
      canReplayWebhookLog({ deliveryStatus: 'PENDING_RETRY', isTest: 0 }),
    ).toBe(true);
    expect(
      canReplayWebhookLog({ deliveryStatus: 'DEAD_LETTER', isTest: 1 }),
    ).toBe(false);
    expect(canReplayWebhookLog({ deliveryStatus: 'RETRYING', isTest: 0 })).toBe(
      false,
    );
    expect(canReplayWebhookLog({ deliveryStatus: 'SUCCESS', isTest: 0 })).toBe(
      false,
    );

    expect(groupScopesByCategory(SAMPLE_SCOPES)).toHaveLength(2);
    expect(groupEventsByCategory(SAMPLE_EVENTS)).toHaveLength(2);

    const reservedValidation = validateCustomHeaderEntries([
      { key: 'X-Signature', value: 'bad' },
    ]);
    expect(reservedValidation.valid).toBe(false);
    expect(reservedValidation.message).toContain('X-Signature');

    const tooManyHeaders = Array.from({ length: 21 }, (_, idx) => ({
      key: `X-Custom-${idx}`,
      value: 'v',
    }));
    expect(validateCustomHeaderEntries(tooManyHeaders).valid).toBe(false);

    const validHeaders = validateCustomHeaderEntries([
      { key: 'X-Partner-Env', value: 'prod' },
    ]);
    expect(validHeaders).toEqual({
      headers: { 'X-Partner-Env': 'prod' },
      valid: true,
    });

    expect(
      normalizeCallLogSearchQuery({
        appId: '101',
        bizCode: 200,
        httpStatus: 500,
        timeRange: ['2026-12-01 00:00:00', '2026-12-12 23:59:59'],
      }),
    ).toEqual({
      appId: '101',
      appKey: undefined,
      beginTime: '2026-12-01 00:00:00',
      bizCode: 200,
      endTime: '2026-12-12 23:59:59',
      httpMethod: undefined,
      httpStatus: 500,
    });

    expect(
      normalizeWebhookLogSearchQuery({
        deliveryStatus: 'DEAD_LETTER',
        eventType: 'user.created',
        isTest: 0,
      }),
    ).toEqual({
      beginTime: undefined,
      deliveryStatus: 'DEAD_LETTER',
      endTime: undefined,
      eventId: undefined,
      eventType: 'user.created',
      isTest: 0,
    });
  });

  it('lazy-mounts four tabs, caches metadata requests, and enforces the 7-permission matrix', async () => {
    const fullMounted = await mountTestComponent(ExtOpenPlatformView);
    try {
      expect(
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tabs"]',
        ),
      ).not.toBeNull();
      expect(
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-apps"]',
        ),
      ).not.toBeNull();
      expect(
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-webhooks"]',
        ),
      ).not.toBeNull();
      expect(
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-call-logs"]',
        ),
      ).not.toBeNull();
      expect(
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-webhook-logs"]',
        ),
      ).not.toBeNull();

      // 默认仅加载 Tab 1（apps + scopes + appOptions），其余 Tab 懒加载不提前发请求
      expect(openPlatformApiMocks.getOpenAppPageApi).toHaveBeenCalled();
      expect(
        openPlatformApiMocks.getOpenPlatformScopesApi,
      ).toHaveBeenCalledTimes(1);
      expect(openPlatformApiMocks.getOpenWebhookPageApi).not.toHaveBeenCalled();
      expect(
        openPlatformApiMocks.getOpenWebhookEventTypesApi,
      ).not.toHaveBeenCalled();
      expect(openPlatformApiMocks.getOpenCallLogPageApi).not.toHaveBeenCalled();
      expect(
        openPlatformApiMocks.getOpenWebhookLogPageApi,
      ).not.toHaveBeenCalled();

      (
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-webhooks"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);
      expect(openPlatformApiMocks.getOpenWebhookPageApi).toHaveBeenCalledTimes(
        1,
      );
      expect(
        openPlatformApiMocks.getOpenWebhookEventTypesApi,
      ).toHaveBeenCalledTimes(1);

      (
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-call-logs"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);
      expect(openPlatformApiMocks.getOpenCallLogPageApi).toHaveBeenCalledTimes(
        1,
      );

      (
        fullMounted.container.querySelector(
          '[data-testid="open-platform-tab-webhook-logs"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);
      expect(
        openPlatformApiMocks.getOpenWebhookLogPageApi,
      ).toHaveBeenCalledTimes(1);
      // events 元数据已在 webhooks tab 加载过，切换至 webhook-logs 时不再重复请求
      expect(
        openPlatformApiMocks.getOpenWebhookEventTypesApi,
      ).toHaveBeenCalledTimes(1);
    } finally {
      fullMounted.unmount();
    }

    vi.clearAllMocks();
    openPlatformApiMocks.getOpenCallLogPageApi.mockResolvedValue(
      createPageResult([buildSampleCallLog()], 1),
    );
    openPlatformApiMocks.getOpenWebhookLogPageApi.mockResolvedValue(
      createPageResult([buildSampleWebhookLog()], 1),
    );
    openPlatformApiMocks.getOpenWebhookEventTypesApi.mockResolvedValue(
      SAMPLE_EVENTS,
    );

    // 仅授予 ext:open-platform:log 权限：隐藏前两个管理 Tab，直接落点 call-logs
    const logOnlyMounted = await mountTestComponent(ExtOpenPlatformView, {
      accessCodes: [OPEN_PLATFORM_PERMS.LOG],
    });
    try {
      expect(
        logOnlyMounted.container.querySelector(
          '[data-testid="open-platform-tab-apps"]',
        ),
      ).toBeNull();
      expect(
        logOnlyMounted.container.querySelector(
          '[data-testid="open-platform-tab-webhooks"]',
        ),
      ).toBeNull();
      expect(
        logOnlyMounted.container.querySelector(
          '[data-testid="open-platform-tab-call-logs"]',
        ),
      ).not.toBeNull();
      expect(openPlatformApiMocks.getOpenAppPageApi).not.toHaveBeenCalled();
      expect(openPlatformApiMocks.getOpenCallLogPageApi).toHaveBeenCalledTimes(
        1,
      );
    } finally {
      logOnlyMounted.unmount();
    }

    // 仅授予 ext:open-platform:list 只读权限：不展示日志 Tab 与写操作按钮
    vi.clearAllMocks();
    openPlatformApiMocks.getOpenAppPageApi.mockResolvedValue(
      createPageResult([buildSampleApp()], 1),
    );
    openPlatformApiMocks.getOpenPlatformScopesApi.mockResolvedValue(
      SAMPLE_SCOPES,
    );
    const listOnlyMounted = await mountTestComponent(ExtOpenPlatformView, {
      accessCodes: [OPEN_PLATFORM_PERMS.LIST],
    });
    try {
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-platform-tab-call-logs"]',
        ),
      ).toBeNull();
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-app-create-btn"]',
        ),
      ).toBeNull();
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-app-edit-btn-101"]',
        ),
      ).toBeNull();
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-app-rotate-btn-101"]',
        ),
      ).toBeNull();
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-app-delete-btn-101"]',
        ),
      ).toBeNull();
      expect(
        listOnlyMounted.container.querySelector(
          '[data-testid="open-app-revoke-secondary-btn-101"]',
        ),
      ).toBeNull();
    } finally {
      listOnlyMounted.unmount();
    }

    // 无任何权限：显示空权限提示
    const emptyPermMounted = await mountTestComponent(ExtOpenPlatformView, {
      accessCodes: [],
    });
    try {
      expect(
        emptyPermMounted.container.querySelector(
          '[data-testid="open-platform-no-access"]',
        ),
      ).not.toBeNull();
    } finally {
      emptyPermMounted.unmount();
    }
  });

  it('supports App one-time secret zeroing, dual-key rotation, revoke secondary, status rollback, and unbind delete confirm', async () => {
    const confirmConfigs: Array<{ content?: unknown; onOk?: () => unknown }> =
      [];
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      confirmConfigs.push({
        content: config?.content,
        onOk: config?.onOk as (() => unknown) | undefined,
      });
      return { destroy: vi.fn(), update: vi.fn() };
    });

    openPlatformApiMocks.createOpenAppApi.mockResolvedValue({
      appKey: 'ak_new_002',
      appName: '新建测试应用',
      appSecret: 'sk_live_one_time_secret_999',
      createTime: '2026-12-12 10:00:00',
      id: '102',
    });
    openPlatformApiMocks.rotateOpenAppSecretApi.mockResolvedValue({
      appKey: 'ak_partner_demo_001',
      appName: '伙伴订单接入应用',
      appSecret: 'sk_live_rotated_888',
      createTime: '2026-12-12 10:05:00',
      id: '101',
    });
    openPlatformApiMocks.revokeOpenAppSecondarySecretApi.mockResolvedValue();
    openPlatformApiMocks.updateOpenAppStatusApi.mockRejectedValue(
      new Error('status denied'),
    );
    openPlatformApiMocks.deleteOpenAppApi.mockResolvedValue();

    // 1. 一次明文凭证弹窗：确认关闭后内存与 DOM 清零
    const SecretHost = defineComponent({
      setup() {
        const [SecretModal, secretApi] = useVbenModal({
          connectedComponent: OpenSecretOnceModal,
        });
        onMounted(() => {
          secretApi
            .setData({
              action: 'create',
              appKey: 'ak_new_002',
              kind: 'app',
              secret: 'sk_live_one_time_secret_999',
              targetName: '新建测试应用',
            })
            .open();
        });
        return () => h(SecretModal);
      },
    });
    const secretMounted = await mountTestComponent(SecretHost);
    try {
      const secretNode = document.body.querySelector(
        '[data-testid="open-secret-once-plaintext"]',
      );
      expect(secretNode?.textContent).toContain('sk_live_one_time_secret_999');

      (
        document.body.querySelector(
          '[data-testid="open-secret-once-confirm-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(
        document.body.querySelector(
          '[data-testid="open-secret-once-plaintext"]',
        ),
      ).toBeNull();
      expect(document.body.textContent).not.toContain(
        'sk_live_one_time_secret_999',
      );
    } finally {
      secretMounted.unmount();
    }

    // 2. 创建应用表单提交流程
    const CreateAppHost = defineComponent({
      props: {
        onCreated: { required: true, type: Function },
      },
      setup(props) {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: OpenAppFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'create' }).open();
        });
        return () =>
          h(Drawer, {
            onCreated: (res: OpenAppSecretCreatedVO) => props.onCreated(res),
            scopes: SAMPLE_SCOPES,
          });
      },
    });
    const onCreatedSpy = vi.fn();
    const createMounted = await mountTestComponent(CreateAppHost, {
      props: { onCreated: onCreatedSpy },
    });
    try {
      setInputValueByTestId(
        document.body,
        'open-app-name-input',
        '新建测试应用',
      );

      const scopeCheckbox = findCheckboxInputByCode(
        document.body,
        'open-app-scopes-group',
        'user:read',
      );
      expect(scopeCheckbox).not.toBeNull();
      scopeCheckbox?.click();
      await flushUi();

      (
        document.body.querySelector(
          '[data-testid="open-app-form-submit"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(openPlatformApiMocks.createOpenAppApi).toHaveBeenCalledWith(
        expect.objectContaining({
          appName: '新建测试应用',
          scopes: ['user:read'],
        }),
      );
      expect(onCreatedSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          appSecret: 'sk_live_one_time_secret_999',
        }),
      );
    } finally {
      createMounted.unmount();
    }

    // 3. 主表格交互：轮换密钥（0h 立即失效）、吊销副密钥、状态失败回滚、删除解绑确认
    const appRow = buildSampleApp({ status: 0 });
    openPlatformApiMocks.getOpenAppPageApi.mockResolvedValue(
      createPageResult([appRow], 1),
    );
    const viewMounted = await mountTestComponent(ExtOpenPlatformView);
    try {
      // 轮换密钥
      (
        viewMounted.container.querySelector(
          '[data-testid="open-app-rotate-btn-101"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      const graceZero = document.body.querySelector(
        '[data-testid="open-secret-rotate-grace-0"]',
      ) as HTMLElement | null;
      const graceZeroControl =
        (graceZero?.querySelector('input') as HTMLElement | null) ?? graceZero;
      graceZeroControl?.click();
      await flushUi();

      (
        document.body.querySelector(
          '[data-testid="open-secret-rotate-confirm-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(openPlatformApiMocks.rotateOpenAppSecretApi).toHaveBeenCalledWith(
        '101',
        { gracePeriodHours: 0 },
      );
      expect(
        document.body.querySelector(
          '[data-testid="open-secret-once-plaintext"]',
        )?.textContent,
      ).toContain('sk_live_rotated_888');
      (
        document.body.querySelector(
          '[data-testid="open-secret-once-confirm-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();

      // 吊销副密钥
      (
        viewMounted.container.querySelector(
          '[data-testid="open-app-revoke-secondary-btn-101"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      await confirmConfigs.at(-1)?.onOk?.();
      expect(
        openPlatformApiMocks.revokeOpenAppSecondarySecretApi,
      ).toHaveBeenCalledWith('101');

      // 状态开关失败回滚
      const statusSwitch = viewMounted.container.querySelector(
        '[data-testid="open-app-status-switch-101"]',
      ) as HTMLElement | null;
      statusSwitch?.click();
      await flushUi(60);
      expect(openPlatformApiMocks.updateOpenAppStatusApi).toHaveBeenCalledWith(
        '101',
        1,
      );
      expect(appRow.status).toBe(0);

      // 删除应用：确认文案需提及 Webhook 解绑保留，确认后调用删除 API
      (
        viewMounted.container.querySelector(
          '[data-testid="open-app-delete-btn-101"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      const deleteContent = confirmConfigs.at(-1)?.content;
      expect(typeof deleteContent === 'string' ? deleteContent : '').toContain(
        '解除应用绑定',
      );
      await confirmConfigs.at(-1)?.onOk?.();
      expect(openPlatformApiMocks.deleteOpenAppApi).toHaveBeenCalledWith('101');
    } finally {
      viewMounted.unmount();
    }
  });

  it('supports Webhook nullable appId, reserved header guard, samplePayload preview, test drawer, and CIRCUIT_OPEN reset', async () => {
    openPlatformApiMocks.createOpenWebhookApi.mockResolvedValue({
      createTime: '2026-12-12 10:00:00',
      id: '202',
      webhookName: '租户全局订阅',
      webhookSecret: 'whsec_test_created_001',
    });
    openPlatformApiMocks.testOpenWebhookApi.mockResolvedValue({
      deliveryStatus: 'SUCCESS',
      durationMs: 95,
      errorMessage: null,
      eventId: 'evt_test_01',
      httpStatus: 200,
      logId: '801',
      occurredTime: '2026-12-12 10:00:00',
      responseSnippet: '{"received":true}',
      success: true,
    });
    openPlatformApiMocks.resetOpenWebhookCircuitApi.mockResolvedValue();

    // 1. Webhook 创建抽屉：appId=null、保留头阻断、samplePayload 预览
    const CreateWebhookHost = defineComponent({
      props: {
        onCreated: { required: true, type: Function },
      },
      setup(props) {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: OpenWebhookFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'create' }).open();
        });
        return () =>
          h(Drawer, {
            appOptions: [buildSampleApp()],
            eventTypes: SAMPLE_EVENTS,
            onCreated: (res: OpenWebhookSecretCreatedVO) =>
              props.onCreated(res),
          });
      },
    });

    const webhookCreatedSpy = vi.fn();
    const webhookCreateMounted = await mountTestComponent(CreateWebhookHost, {
      props: { onCreated: webhookCreatedSpy },
    });
    try {
      const samplePreview = document.body.querySelector(
        '[data-testid="open-webhook-event-sample-preview"]',
      );
      expect(samplePreview?.textContent).toContain('user.created');

      setInputValueByTestId(
        document.body,
        'open-webhook-name-input',
        '租户全局订阅',
      );
      setInputValueByTestId(
        document.body,
        'open-webhook-url-input',
        'https://partner.example.com/hook',
      );

      const eventCheckbox = findCheckboxInputByCode(
        document.body,
        'open-webhook-events-group',
        'user.created',
      );
      expect(eventCheckbox).not.toBeNull();
      if (eventCheckbox && !eventCheckbox.checked) {
        eventCheckbox.click();
        await flushUi();
      }

      // 输入保留请求头 X-Signature -> 前端阻断并弹出 error alert
      (
        document.body.querySelector(
          '[data-testid="open-webhook-add-header-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();

      setInputValueByTestId(
        document.body,
        'open-webhook-header-key-0',
        'X-Signature',
      );
      setInputValueByTestId(
        document.body,
        'open-webhook-header-value-0',
        'tamper',
      );

      (
        document.body.querySelector(
          '[data-testid="open-webhook-form-submit"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(
        document.body.querySelector('[data-testid="open-webhook-form-error"]')
          ?.textContent,
      ).toContain('X-Signature');
      expect(openPlatformApiMocks.createOpenWebhookApi).not.toHaveBeenCalled();

      // 改用合法自定义请求头 -> 提交成功（appId 默认 null）
      setInputValueByTestId(
        document.body,
        'open-webhook-header-key-0',
        'X-Partner-Env',
      );
      setInputValueByTestId(
        document.body,
        'open-webhook-header-value-0',
        'staging',
      );
      (
        document.body.querySelector(
          '[data-testid="open-webhook-form-submit"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(openPlatformApiMocks.createOpenWebhookApi).toHaveBeenCalledWith(
        expect.objectContaining({
          appId: null,
          customHeaders: { 'X-Partner-Env': 'staging' },
          subscribedEvents: ['user.created'],
          targetUrl: 'https://partner.example.com/hook',
          webhookName: '租户全局订阅',
        }),
      );
      expect(webhookCreatedSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: '202',
          webhookSecret: 'whsec_test_created_001',
        }),
      );
    } finally {
      webhookCreateMounted.unmount();
    }

    // 2. Webhook 列表 CIRCUIT_OPEN 徽章、手动重置熔断、以及测试抽屉
    const circuitOpenRow = buildSampleWebhook({
      id: '201',
      skippedCount: 12,
      status: 'CIRCUIT_OPEN',
    });
    const activeRow = buildSampleWebhook({
      id: '202',
      skippedCount: 0,
      status: 'ACTIVE',
    });
    openPlatformApiMocks.getOpenWebhookPageApi.mockResolvedValue(
      createPageResult([circuitOpenRow, activeRow], 2),
    );

    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      void (config as { onOk?: () => unknown })?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const webhookTabMounted = await mountTestComponent(OpenWebhookTab, {
      props: {
        appOptions: [buildSampleApp()],
        eventTypes: SAMPLE_EVENTS,
      },
    });
    try {
      const badge = webhookTabMounted.container.querySelector(
        '[data-testid="open-webhook-status-tag-201"]',
      );
      expect(badge?.textContent).toContain('已熔断 (跳过 12 次)');

      const resetBtn = webhookTabMounted.container.querySelector(
        '[data-testid="open-webhook-reset-circuit-btn-201"]',
      ) as HTMLButtonElement | null;
      expect(resetBtn).not.toBeNull();
      expect(
        webhookTabMounted.container.querySelector(
          '[data-testid="open-webhook-reset-circuit-btn-202"]',
        ),
      ).toBeNull();

      resetBtn?.click();
      await flushUi(50);
      expect(
        openPlatformApiMocks.resetOpenWebhookCircuitApi,
      ).toHaveBeenCalledWith('201');
    } finally {
      webhookTabMounted.unmount();
    }

    // 3. 测试投递抽屉直接触发 testOpenWebhookApi
    const TestHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: OpenWebhookTestDrawer,
        });
        onMounted(() => {
          drawerApi
            .setData({
              webhookId: circuitOpenRow.id,
              webhookName: circuitOpenRow.webhookName,
            })
            .open();
        });
        return () => h(Drawer);
      },
    });
    const testMounted = await mountTestComponent(TestHost);
    try {
      expect(openPlatformApiMocks.testOpenWebhookApi).toHaveBeenCalledWith(
        '201',
      );
      expect(
        document.body.querySelector(
          '[data-testid="open-webhook-test-result-tag"]',
        )?.textContent,
      ).toContain('送达成功');
      expect(
        document.body.querySelector(
          '[data-testid="open-webhook-test-response-snippet"]',
        )?.textContent,
      ).toContain('received');
    } finally {
      testMounted.unmount();
    }
  });

  it('renders CallLog read-only detail without body/signature, gates WebhookLog replay, and neutralizes XSS payloads in <pre>', async () => {
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      void (config as { onOk?: () => unknown })?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    openPlatformApiMocks.getOpenCallLogDetailApi.mockResolvedValue(
      buildSampleCallLog({ id: '601' }),
    );
    openPlatformApiMocks.getOpenWebhookLogPageApi.mockResolvedValue(
      createPageResult(
        [
          buildSampleWebhookLog({
            deliveryStatus: 'DEAD_LETTER',
            id: '701',
          }),
          buildSampleWebhookLog({
            deliveryStatus: 'SUCCESS',
            id: '702',
          }),
        ],
        2,
      ),
    );
    openPlatformApiMocks.getOpenWebhookLogDetailApi.mockResolvedValue(
      buildSampleWebhookLog({ id: '701' }),
    );
    openPlatformApiMocks.replayOpenWebhookLogApi.mockResolvedValue();

    const mounted = await mountTestComponent(ExtOpenPlatformView);
    try {
      // 1. CallLog Tab 与只读详情
      (
        mounted.container.querySelector(
          '[data-testid="open-platform-tab-call-logs"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);

      (
        mounted.container.querySelector(
          '[data-testid="open-call-log-detail-btn-601"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(60);

      const callDetail = document.body.querySelector(
        '[data-testid="open-call-log-detail-drawer"]',
      );
      expect(callDetail?.textContent).toContain('/open/v1/users');
      expect(callDetail?.textContent).toContain('trace-open-601');
      expect(callDetail?.textContent).not.toContain('X-Signature');
      expect(callDetail?.textContent).not.toContain('requestBody');

      // 2. WebhookLog Tab：DEAD_LETTER 显示重放，SUCCESS 不显示，详情 <pre> 安全转义 XSS
      (
        mounted.container.querySelector(
          '[data-testid="open-platform-tab-webhook-logs"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);

      const replayDeadLetter = mounted.container.querySelector(
        '[data-testid="open-webhook-log-replay-btn-701"]',
      ) as HTMLButtonElement | null;
      const replaySuccess = mounted.container.querySelector(
        '[data-testid="open-webhook-log-replay-btn-702"]',
      );
      expect(replayDeadLetter).not.toBeNull();
      expect(replaySuccess).toBeNull();

      replayDeadLetter?.click();
      await flushUi(60);
      expect(openPlatformApiMocks.replayOpenWebhookLogApi).toHaveBeenCalledWith(
        '701',
      );

      (
        mounted.container.querySelector(
          '[data-testid="open-webhook-log-detail-btn-701"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(60);

      const whDetail = document.body.querySelector(
        '[data-testid="open-webhook-log-detail-drawer"]',
      );
      expect(whDetail?.querySelector('script')).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="open-webhook-log-detail-payload"]',
        )?.textContent,
      ).toContain('<script>alert(1)</script>');
      expect(
        document.body.querySelector(
          '[data-testid="open-webhook-log-detail-response"]',
        )?.textContent,
      ).toContain('<script>alert(2)</script>');
    } finally {
      mounted.unmount();
    }
  });
});
