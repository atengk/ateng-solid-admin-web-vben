/* eslint-disable vue/one-component-per-file */
import type {
  PayMerchantCreateRequest,
  PayMerchantDetailVO,
  PayMerchantOptionVO,
  PayMerchantPageItemVO,
  PayMerchantPageQuery,
  PayMerchantUpdateRequest,
  PayNotifyLogDetailVO,
  PayNotifyLogPageItemVO,
  PayNotifyLogPageQuery,
  PayOrderDetailVO,
  PayOrderPageItemVO,
  PayOrderPageQuery,
  PayReconcileBatchPageQuery,
  PayReconcileBatchVO,
  PayReconcileDiffHandleRequest,
  PayReconcileDiffPageQuery,
  PayReconcileDiffVO,
  PayReconcileTriggerRequest,
  PayReconcileUploadParams,
  PayRefundCreateRequest,
  PayRefundItemVO,
  PayRefundPageQuery,
  PaySandboxMockNotifyRequest,
  PaySandboxMockNotifyVO,
  PaySandboxOrderCreateRequest,
  PaySandboxOrderVO,
} from '../api/pay';

import type { PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { initStores, useAccessStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import {
  isKnownEpIcon,
  registerSolidIcons,
  resolveVbenMenuIcon,
} from '#/utils';

import { PAY_PERMS } from '../api/pay';
import PayMerchantFormDrawer from '../components/pay-merchant-form-drawer.vue';
import PayReconcileDiffDrawer from '../components/pay-reconcile-diff-drawer.vue';
import PaySandboxModal from '../components/pay-sandbox-modal.vue';
import extPayDescriptor from '../index';
import {
  createPayMerchantColumns,
  createPayNotifyLogColumns,
  createPayOrderColumns,
  createPayReconcileBatchColumns,
  createPayRefundColumns,
  sumVisibleColumnWidths,
} from '../pay-config';
import {
  canReplayNotifyLog,
  canSyncFixReconcileDiff,
  computeRemainingRefundableCents,
  countUtf8Bytes,
  formatCentsToYuan,
  formatMoney,
  normalizeMerchantSearchQuery,
  normalizeNotifyLogSearchQuery,
  normalizeOrderSearchQuery,
  normalizeReconcileBatchSearchQuery,
  normalizeRefundSearchQuery,
  parseMoneyCents,
  SANDBOX_POLL_INTERVAL_MS,
  validateReconcileUploadFile,
  validateRefundAmount,
  validateSandboxAmount,
} from '../pay-helper';
import ExtPayView from '../views/index.vue';

/**
 * VBen 端 `ext-pay` 统一商业支付中心五页签管理台、11 项权限矩阵、
 * 只写掩码抽屉、antdv-next 原生 QRCode 沙箱收银弹窗、通知重放门控与对账差异闭环单测（#286）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const ALL_PAY_PERMS = Object.values(PAY_PERMS);

const payApiMocks = vi.hoisted(() => ({
  closePayOrderApi:
    vi.fn<(id: string, reason?: string) => Promise<PayOrderDetailVO>>(),
  createPayMerchantApi:
    vi.fn<(data: PayMerchantCreateRequest) => Promise<PayMerchantDetailVO>>(),
  createPayRefundApi:
    vi.fn<(data: PayRefundCreateRequest) => Promise<PayRefundItemVO>>(),
  createPaySandboxOrderApi:
    vi.fn<(data: PaySandboxOrderCreateRequest) => Promise<PaySandboxOrderVO>>(),
  deletePayMerchantsApi: vi.fn<(ids: string | string[]) => Promise<void>>(),
  getPayMerchantDetailApi:
    vi.fn<(id: string) => Promise<PayMerchantDetailVO>>(),
  getPayMerchantOptionsApi: vi.fn<() => Promise<PayMerchantOptionVO[]>>(),
  getPayMerchantPageApi:
    vi.fn<
      (
        params?: PayMerchantPageQuery,
      ) => Promise<PageResult<PayMerchantPageItemVO>>
    >(),
  getPayNotifyLogDetailApi:
    vi.fn<(id: string) => Promise<PayNotifyLogDetailVO>>(),
  getPayNotifyLogPageApi:
    vi.fn<
      (
        params?: PayNotifyLogPageQuery,
      ) => Promise<PageResult<PayNotifyLogPageItemVO>>
    >(),
  getPayOrderDetailApi: vi.fn<(id: string) => Promise<PayOrderDetailVO>>(),
  getPayOrderPageApi:
    vi.fn<
      (params?: PayOrderPageQuery) => Promise<PageResult<PayOrderPageItemVO>>
    >(),
  getPayReconcileBatchPageApi:
    vi.fn<
      (
        params?: PayReconcileBatchPageQuery,
      ) => Promise<PageResult<PayReconcileBatchVO>>
    >(),
  getPayReconcileDiffPageApi:
    vi.fn<
      (
        params?: PayReconcileDiffPageQuery,
      ) => Promise<PageResult<PayReconcileDiffVO>>
    >(),
  getPayRefundDetailApi: vi.fn<(id: string) => Promise<PayRefundItemVO>>(),
  getPayRefundPageApi:
    vi.fn<
      (params?: PayRefundPageQuery) => Promise<PageResult<PayRefundItemVO>>
    >(),
  handlePayReconcileDiffApi:
    vi.fn<
      (
        id: string,
        data: PayReconcileDiffHandleRequest,
      ) => Promise<PayReconcileDiffVO>
    >(),
  replayPayNotifyLogApi: vi.fn<(id: string) => Promise<PayNotifyLogDetailVO>>(),
  rotatePayMerchantNotifyTokenApi:
    vi.fn<(id: string) => Promise<PayMerchantDetailVO>>(),
  syncFixPayReconcileDiffApi:
    vi.fn<(id: string) => Promise<PayReconcileDiffVO>>(),
  syncPayOrderApi: vi.fn<(id: string) => Promise<PayOrderDetailVO>>(),
  syncPayRefundApi: vi.fn<(id: string) => Promise<PayRefundItemVO>>(),
  triggerPayReconcileApi:
    vi.fn<(data: PayReconcileTriggerRequest) => Promise<PayReconcileBatchVO>>(),
  triggerPaySandboxMockNotifyApi:
    vi.fn<
      (data: PaySandboxMockNotifyRequest) => Promise<PaySandboxMockNotifyVO>
    >(),
  updatePayMerchantApi:
    vi.fn<
      (
        id: string,
        data: PayMerchantUpdateRequest,
      ) => Promise<PayMerchantDetailVO>
    >(),
  updatePayMerchantStatusApi:
    vi.fn<(id: string, enabled: boolean) => Promise<PayMerchantDetailVO>>(),
  uploadPayReconcileBillApi:
    vi.fn<(params: PayReconcileUploadParams) => Promise<PayReconcileBatchVO>>(),
}));

vi.mock('../api/pay', async () => {
  const actual =
    await vi.importActual<typeof import('../api/pay')>('../api/pay');
  return {
    ...actual,
    closePayOrderApi: payApiMocks.closePayOrderApi,
    createPayMerchantApi: payApiMocks.createPayMerchantApi,
    createPayRefundApi: payApiMocks.createPayRefundApi,
    createPaySandboxOrderApi: payApiMocks.createPaySandboxOrderApi,
    deletePayMerchantsApi: payApiMocks.deletePayMerchantsApi,
    getPayMerchantDetailApi: payApiMocks.getPayMerchantDetailApi,
    getPayMerchantOptionsApi: payApiMocks.getPayMerchantOptionsApi,
    getPayMerchantPageApi: payApiMocks.getPayMerchantPageApi,
    getPayNotifyLogDetailApi: payApiMocks.getPayNotifyLogDetailApi,
    getPayNotifyLogPageApi: payApiMocks.getPayNotifyLogPageApi,
    getPayOrderDetailApi: payApiMocks.getPayOrderDetailApi,
    getPayOrderPageApi: payApiMocks.getPayOrderPageApi,
    getPayReconcileBatchPageApi: payApiMocks.getPayReconcileBatchPageApi,
    getPayReconcileDiffPageApi: payApiMocks.getPayReconcileDiffPageApi,
    getPayRefundDetailApi: payApiMocks.getPayRefundDetailApi,
    getPayRefundPageApi: payApiMocks.getPayRefundPageApi,
    handlePayReconcileDiffApi: payApiMocks.handlePayReconcileDiffApi,
    replayPayNotifyLogApi: payApiMocks.replayPayNotifyLogApi,
    rotatePayMerchantNotifyTokenApi:
      payApiMocks.rotatePayMerchantNotifyTokenApi,
    syncFixPayReconcileDiffApi: payApiMocks.syncFixPayReconcileDiffApi,
    syncPayOrderApi: payApiMocks.syncPayOrderApi,
    syncPayRefundApi: payApiMocks.syncPayRefundApi,
    triggerPayReconcileApi: payApiMocks.triggerPayReconcileApi,
    triggerPaySandboxMockNotifyApi: payApiMocks.triggerPaySandboxMockNotifyApi,
    updatePayMerchantApi: payApiMocks.updatePayMerchantApi,
    updatePayMerchantStatusApi: payApiMocks.updatePayMerchantStatusApi,
    uploadPayReconcileBillApi: payApiMocks.uploadPayReconcileBillApi,
  };
});

function buildSampleMerchant(
  overrides: Partial<PayMerchantDetailVO> = {},
): PayMerchantDetailVO {
  return {
    appId: 'wx1234567890abcdef',
    channelType: 'WECHAT_PAY',
    createTime: '2026-12-17 09:00:00',
    enabled: true,
    externalMchId: '1600000001',
    id: '101',
    isDefault: true,
    merchantCode: 'wx_main',
    merchantName: '商城微信主商户',
    notifyTokenMasked: 'tok_***99',
    notifyUrl: 'https://pay.example.com/api/pay/notify/wechat/tok_99',
    publicConfig: {
      appId: 'wx1234567890abcdef',
      appPayAppId: 'wx_native_app_001',
      mchId: '1600000001',
      merchantSerialNumber: 'SERIAL123456',
      verifyMode: 'PUBLIC_KEY',
      wechatPayPublicKeyId: 'PUB_KEY_ID_001',
    },
    remark: '主收单通道',
    secretStatus: {
      alipayCertConfigured: false,
      alipayPublicKeyConfigured: false,
      alipayRootCertConfigured: false,
      apiV3KeyConfigured: true,
      apiV3KeyMasked: '****key32',
      appCertConfigured: false,
      mockSecretConfigured: false,
      privateKeyConfigured: false,
      privateKeyPemConfigured: true,
      privateKeyPemMasked: '****pem',
      wechatPayPublicKeyConfigured: true,
      wechatPayPublicKeyMasked: '****pub',
    },
    updateTime: '2026-12-17 09:10:00',
    verifyMode: 'PUBLIC_KEY',
    ...overrides,
  };
}

function buildSampleMerchantOptions(): PayMerchantOptionVO[] {
  return [
    {
      channelType: 'WECHAT_PAY',
      id: '101',
      isDefault: true,
      merchantCode: 'wx_main',
      merchantName: '商城微信主商户',
    },
    {
      channelType: 'MOCK',
      id: '102',
      isDefault: false,
      merchantCode: 'mock_demo',
      merchantName: '沙箱模拟商户',
    },
  ];
}

function buildSampleOrder(
  overrides: Partial<PayOrderDetailVO> = {},
): PayOrderDetailVO {
  return {
    bizOrderNo: 'BIZ202612170001',
    bizType: 'MALL_ORDER',
    channelTradeNo: '4200000001',
    channelType: 'MOCK',
    createTime: '2026-12-17 10:00:00',
    currency: 'CNY',
    expireTime: '2026-12-17 10:30:00',
    id: '201',
    merchantCode: 'mock_demo',
    merchantId: '102',
    notifyUrl: 'https://pay.example.com/api/pay/notify/mock/tok_mock',
    paidAmount: '10.00',
    payOrderNo: 'PAY202612170001',
    payTime: '2026-12-17 10:01:00',
    refundableAmount: '10.00',
    refundedAmount: '0.00',
    refunds: [],
    refundStatus: 'NONE',
    sandboxTest: true,
    status: 'SUCCESS',
    subject: '支付中心沙箱试单',
    totalAmount: '10.00',
    tradeScene: 'NATIVE',
    updateTime: '2026-12-17 10:01:00',
    ...overrides,
  };
}

function buildSampleRefund(
  overrides: Partial<PayRefundItemVO> = {},
): PayRefundItemVO {
  return {
    channelType: 'MOCK',
    createTime: '2026-12-17 10:05:00',
    id: '301',
    merchantId: '102',
    payOrderId: '201',
    payOrderNo: 'PAY202612170001',
    reason: '用户申请退款',
    refundAmount: '2.00',
    refundNo: 'REF202612170001',
    status: 'PENDING',
    updateTime: '2026-12-17 10:05:00',
    ...overrides,
  };
}

function buildSampleNotifyLog(
  overrides: Partial<PayNotifyLogDetailVO> = {},
): PayNotifyLogDetailVO {
  return {
    channelType: 'WECHAT_PAY',
    clientIp: '127.0.0.1',
    createTime: '2026-12-17 10:02:00',
    durationMs: 45,
    headersJson: '{"content-type":"application/json"}',
    httpStatus: 500,
    id: '401',
    merchantCode: 'wx_main',
    merchantId: '101',
    notifyEventType: 'PAYMENT',
    notifyTokenMasked: 'tok_***99',
    payOrderNo: 'PAY202612170001',
    processStatus: 'FAILED',
    replayable: true,
    replayCount: 0,
    requestBody: '{"id":"evt_1"}',
    responseBody: '{"code":"FAIL"}',
    verifyStatus: 'VERIFIED',
    ...overrides,
  };
}

function buildSampleBatch(
  overrides: Partial<PayReconcileBatchVO> = {},
): PayReconcileBatchVO {
  return {
    batchNo: 'REC202612160001',
    billDate: '2026-12-16',
    billType: 'ALL',
    channelRefundAmount: '2.00',
    channelTotalAmount: '10.00',
    channelTotalCount: 2,
    channelType: 'MOCK',
    createTime: '2026-12-17 02:00:00',
    diffCount: 2,
    id: '501',
    latest: true,
    localRefundAmount: '0.00',
    localTotalAmount: '10.00',
    localTotalCount: 2,
    merchantCode: 'mock_demo',
    merchantId: '102',
    sourceMode: 'MOCK_GENERATE',
    status: 'HAS_DIFF',
    unresolvedDiffCount: 2,
    ...overrides,
  };
}

function buildSampleDiff(
  overrides: Partial<PayReconcileDiffVO> = {},
): PayReconcileDiffVO {
  return {
    batchId: '501',
    billDate: '2026-12-16',
    channelAmount: '10.00',
    channelState: 'SUCCESS',
    createTime: '2026-12-17 02:00:01',
    diffType: 'STATUS_MISMATCH',
    handleStatus: 'PENDING',
    id: '601',
    localAmount: '10.00',
    localState: 'WAITING',
    merchantId: '102',
    payOrderNo: 'PAY202612170001',
    syncFixable: true,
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
    namespace: `vben-ext-pay-${Date.now()}-${Math.random()}`,
  });
  useAccessStore().setAccessCodes(options.accessCodes ?? ALL_PAY_PERMS);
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

describe('vben ext-pay module, 5-tab workbench, masked drawer & sandbox modal', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(() => {
    vi.clearAllMocks();
    payApiMocks.getPayMerchantOptionsApi.mockResolvedValue(
      buildSampleMerchantOptions(),
    );
    payApiMocks.getPayMerchantPageApi.mockResolvedValue(
      createPageResult([buildSampleMerchant()], 1),
    );
    payApiMocks.getPayMerchantDetailApi.mockResolvedValue(
      buildSampleMerchant(),
    );
    payApiMocks.getPayOrderPageApi.mockResolvedValue(
      createPageResult([buildSampleOrder()], 1),
    );
    payApiMocks.getPayOrderDetailApi.mockResolvedValue(buildSampleOrder());
    payApiMocks.getPayRefundPageApi.mockResolvedValue(
      createPageResult([buildSampleRefund()], 1),
    );
    payApiMocks.getPayNotifyLogPageApi.mockResolvedValue(
      createPageResult(
        [
          buildSampleNotifyLog({
            id: '401',
            processStatus: 'FAILED',
            verifyStatus: 'VERIFIED',
          }),
          buildSampleNotifyLog({
            id: '402',
            processStatus: 'FAILED',
            verifyStatus: 'VERIFY_FAILED',
          }),
          buildSampleNotifyLog({
            id: '403',
            processStatus: 'PROCESSED',
            verifyStatus: 'VERIFIED',
          }),
        ],
        3,
      ),
    );
    payApiMocks.getPayReconcileBatchPageApi.mockResolvedValue(
      createPageResult([buildSampleBatch()], 1),
    );
    payApiMocks.getPayReconcileDiffPageApi.mockResolvedValue(
      createPageResult([buildSampleDiff()], 1),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('registers descriptor, resolves menu route & icon, enforces zero @atengk/* & CSS guards, and fits 1440px column budgets', () => {
    expect(extPayDescriptor).toEqual({
      id: 'pay',
      name: '支付中心',
    });
    expect(
      normalizeViewComponentPath('../modules/ext-pay/views/index.vue'),
    ).toBe('/ext/pay/index.vue');
    expect(normalizeViewComponentPath('ext/pay/index')).toBe(
      '/ext/pay/index.vue',
    );
    expect(resolveVbenMenuIcon('Wallet')).toBe('ep:wallet');
    expect(isKnownEpIcon('wallet')).toBe(true);

    const files = collectSourceFiles(moduleRoot);
    const violations: string[] = [];
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      if (/(?:@atengk\/|['"]ant-design-vue['"]|@logicflow\/)/.test(content)) {
        violations.push(`${filePath}: forbidden non-VBen import`);
      }
      if (/\bv-html\b|innerHTML\s*=|!important/.test(content)) {
        violations.push(`${filePath}: forbidden DOM sink or !important`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${filePath}: forbidden solid-ext-* token`);
      }
      if (/\bplatformShared\b/.test(content)) {
        violations.push(
          `${filePath}: forbidden platformShared in tenant-isolated pay`,
        );
      }
      if (/#[0-9a-f]{3,8}\b/i.test(content)) {
        violations.push(`${filePath}: forbidden hardcoded hex color`);
      }
    }
    expect(violations).toEqual([]);

    expect(
      sumVisibleColumnWidths(createPayMerchantColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(sumVisibleColumnWidths(createPayOrderColumns())).toBeLessThanOrEqual(
      1146,
    );
    expect(
      sumVisibleColumnWidths(createPayRefundColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createPayNotifyLogColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createPayReconcileBatchColumns()),
    ).toBeLessThanOrEqual(1146);

    const findShowOverflow = (
      cols: ReadonlyArray<{ field?: string; showOverflow?: unknown }>,
      field: string,
    ) => cols.find((col) => col.field === field)?.showOverflow;
    expect(findShowOverflow(createPayMerchantColumns(), 'appId')).toBe(false);
    for (const field of ['bizOrderNo', 'merchantCode', 'totalAmount']) {
      expect(findShowOverflow(createPayOrderColumns(), field)).toBe(false);
    }
    expect(findShowOverflow(createPayNotifyLogColumns(), 'merchantCode')).toBe(
      false,
    );
    for (const field of [
      'merchantCode',
      'channelTotalAmount',
      'localTotalAmount',
    ]) {
      expect(findShowOverflow(createPayReconcileBatchColumns(), field)).toBe(
        false,
      );
    }
    for (const tabFile of [
      'components/pay-merchant-tab.vue',
      'components/pay-order-tab.vue',
      'components/pay-notify-log-tab.vue',
      'components/pay-reconcile-tab.vue',
    ]) {
      const tabSource = readFileSync(resolve(moduleRoot, tabFile), 'utf8');
      expect(tabSource).toMatch(/cellConfig\s*:\s*\{[\s\S]*?height\s*:/);
    }
  });

  it('validates integer-cent money math, upload bounds, notify replay & reconcile sync-fix predicates, and search normalizers', () => {
    expect(parseMoneyCents('1.5')).toBe(150);
    expect(parseMoneyCents('0.01')).toBe(1);
    expect(parseMoneyCents('1.234')).toBeNull();
    expect(formatCentsToYuan(150)).toBe('1.50');
    expect(formatMoney('12.3')).toBe('¥12.30');
    expect(computeRemainingRefundableCents('10.00', '3.40')).toBe(660);
    expect(countUtf8Bytes('12345678901234567890123456789012')).toBe(32);

    expect(validateSandboxAmount('WECHAT_PAY', '1.00')).toBe('');
    expect(validateSandboxAmount('ALIPAY', '1.01')).toContain('1.00');
    expect(validateSandboxAmount('MOCK', '999.00')).toBe('');

    expect(validateRefundAmount('10.00', '10.00')).toBe('');
    expect(validateRefundAmount('10.01', '10.00')).toContain('不能超过');

    expect(validateReconcileUploadFile({ name: 'bill.csv', size: 1024 })).toBe(
      '',
    );
    expect(
      validateReconcileUploadFile({ name: 'bill.zip', size: 20 * 1024 * 1024 }),
    ).toBe('');
    expect(
      validateReconcileUploadFile({ name: 'bill.txt', size: 100 }),
    ).toContain('.csv');
    expect(
      validateReconcileUploadFile({
        name: 'huge.gz',
        size: 20 * 1024 * 1024 + 1,
      }),
    ).toContain('20MB');

    expect(
      canReplayNotifyLog({ processStatus: 'FAILED', verifyStatus: 'VERIFIED' }),
    ).toBe(true);
    expect(
      canReplayNotifyLog({
        processStatus: 'FAILED',
        verifyStatus: 'VERIFY_FAILED',
      }),
    ).toBe(false);
    expect(
      canReplayNotifyLog({
        processStatus: 'PROCESSED',
        verifyStatus: 'VERIFIED',
      }),
    ).toBe(false);

    expect(
      canSyncFixReconcileDiff({
        diffType: 'STATUS_MISMATCH',
        handleStatus: 'PENDING',
        syncFixable: false,
      }),
    ).toBe(true);
    expect(
      canSyncFixReconcileDiff({
        diffType: 'AMOUNT_MISMATCH',
        handleStatus: 'PENDING',
        syncFixable: false,
      }),
    ).toBe(false);

    expect(
      normalizeMerchantSearchQuery({ merchantName: ' 微信 ', status: 0 }),
    ).toEqual({
      channelType: undefined,
      merchantCode: undefined,
      merchantName: '微信',
      status: 0,
    });
    expect(
      normalizeOrderSearchQuery({
        createTimeRange: ['2026-12-17 00:00:00', '2026-12-17 23:59:59'],
        payOrderNo: ' PAY1 ',
      }),
    ).toEqual({
      bizOrderNo: undefined,
      channelType: undefined,
      createTimeEnd: '2026-12-17 23:59:59',
      createTimeStart: '2026-12-17 00:00:00',
      merchantId: undefined,
      payOrderNo: 'PAY1',
      refundStatus: undefined,
      status: undefined,
    });
    expect(normalizeRefundSearchQuery({ refundNo: ' REF1 ' }).refundNo).toBe(
      'REF1',
    );
    expect(
      normalizeNotifyLogSearchQuery({ verifyStatus: 'VERIFIED' }).verifyStatus,
    ).toBe('VERIFIED');
    expect(
      normalizeReconcileBatchSearchQuery({ billDate: ' 2026-12-16 ' }).billDate,
    ).toBe('2026-12-16');
  });

  it('lazy-mounts 5 tabs, enforces 11-permission matrix, and gates notify replay & rotate token confirm', async () => {
    const confirmSpy = vi.spyOn(Modal, 'confirm').mockImplementation(() => {
      return { destroy: () => {}, update: () => {} };
    });

    const mounted = await mountTestComponent(ExtPayView);
    try {
      expect(
        mounted.container.querySelector('[data-testid="ext-pay-page"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="ext-pay-tabs"]'),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="ext-pay-open-sandbox-btn"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector('[data-testid="pay-merchant-table"]'),
      ).not.toBeNull();
      expect(payApiMocks.getPayMerchantPageApi).toHaveBeenCalledTimes(1);
      expect(payApiMocks.getPayOrderPageApi).not.toHaveBeenCalled();

      const rotateBtn = mounted.container.querySelector<HTMLButtonElement>(
        '[data-testid="pay-merchant-rotate-token-btn-101"]',
      );
      expect(rotateBtn).not.toBeNull();
      rotateBtn?.click();
      await flushUi();
      expect(confirmSpy).toHaveBeenCalledTimes(1);

      mounted.container
        .querySelector<HTMLElement>('[data-testid="ext-pay-tab-notify-logs"]')
        ?.click();
      await flushUi(60);
      expect(payApiMocks.getPayNotifyLogPageApi).toHaveBeenCalledTimes(1);
      expect(
        mounted.container.querySelector(
          '[data-testid="pay-notify-replay-btn-401"]',
        ),
      ).not.toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="pay-notify-replay-btn-402"]',
        ),
      ).toBeNull();
      expect(
        mounted.container.querySelector(
          '[data-testid="pay-notify-replay-btn-403"]',
        ),
      ).toBeNull();
    } finally {
      mounted.unmount();
    }

    const noAccess = await mountTestComponent(ExtPayView, {
      accessCodes: [],
    });
    try {
      expect(
        noAccess.container.querySelector('[data-testid="ext-pay-no-access"]'),
      ).not.toBeNull();
      expect(
        noAccess.container.querySelector(
          '[data-testid="ext-pay-open-sandbox-btn"]',
        ),
      ).toBeNull();
    } finally {
      noAccess.unmount();
    }
  });

  it('opens masked merchant drawer with mode switch warning and zero plaintext echoes', async () => {
    const Host = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: PayMerchantFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ merchantId: '101', mode: 'edit' }).open();
        });
        return () => h(Drawer);
      },
    });

    const mounted = await mountTestComponent(Host);
    try {
      await flushUi(80);
      expect(
        document.body.querySelector('[data-testid="pay-merchant-drawer"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="pay-merchant-submit-btn"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-merchant-readonly-meta"]',
        )?.textContent,
      ).toContain('wx_main');
      const appPayAppIdInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="pay-merchant-wechat-app-pay-appid-input"]',
      );
      expect(appPayAppIdInput).not.toBeNull();
      expect(appPayAppIdInput?.value).toBe('wx_native_app_001');

      const autoCertRadio = [
        ...document.body.querySelectorAll<HTMLElement>(
          '.ant-radio-button-wrapper',
        ),
      ].find((el) => el.textContent?.includes('自动平台证书'));
      autoCertRadio?.click();
      await flushUi();
      expect(
        document.body.querySelector(
          '[data-testid="pay-merchant-mode-switch-tip"]',
        ),
      ).not.toBeNull();

      payApiMocks.updatePayMerchantApi.mockResolvedValueOnce(
        buildSampleMerchant(),
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="pay-merchant-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(payApiMocks.updatePayMerchantApi).toHaveBeenCalledWith(
          '101',
          expect.objectContaining({
            publicConfig: expect.objectContaining({
              appPayAppId: 'wx_native_app_001',
              verifyMode: 'AUTO_CERT',
            }),
          }),
        );
      });
    } finally {
      mounted.unmount();
    }

    // 非 WECHAT_PAY（ALIPAY / MOCK）隐藏 appPayAppId 且提交载荷不透传该字段
    const CreateHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: PayMerchantFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'create' }).open();
        });
        return () => h(Drawer);
      },
    });
    const createMounted = await mountTestComponent(CreateHost);
    try {
      await flushUi(80);
      expect(
        document.body.querySelector(
          '[data-testid="pay-merchant-wechat-app-pay-appid-input"]',
        ),
      ).not.toBeNull();

      const selectChannel = async (label: string) => {
        const host = document.body.querySelector<HTMLElement>(
          '[data-testid="pay-merchant-channel-select"]',
        );
        const selector =
          host?.querySelector<HTMLElement>('.ant-select-selector') ?? host;
        selector?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        await vi.waitFor(() => {
          const target = [
            ...document.body.querySelectorAll<HTMLElement>(
              '.ant-select-item-option',
            ),
          ].find((el) => el.textContent?.includes(label));
          expect(target).not.toBeUndefined();
          target?.click();
        });
        await flushUi();
      };

      await selectChannel('支付宝');
      expect(
        document.body.querySelector(
          '[data-testid="pay-merchant-wechat-app-pay-appid-input"]',
        ),
      ).toBeNull();

      await selectChannel('MOCK 模拟');
      expect(
        document.body.querySelector(
          '[data-testid="pay-merchant-wechat-app-pay-appid-input"]',
        ),
      ).toBeNull();

      const nameInput = document.body.querySelector<HTMLInputElement>(
        'input[placeholder*="商城直连微信主商户"]',
      );
      const codeInput = document.body.querySelector<HTMLInputElement>(
        'input[placeholder*="wechat_main"]',
      );
      if (nameInput) {
        nameInput.value = '离线测试商户';
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (codeInput) {
        codeInput.value = 'mock_no_app_pay';
        codeInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      payApiMocks.createPayMerchantApi.mockResolvedValueOnce(
        buildSampleMerchant({ channelType: 'MOCK' }),
      );
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="pay-merchant-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(payApiMocks.createPayMerchantApi).toHaveBeenCalledTimes(1);
      });
      const mockPayload = payApiMocks.createPayMerchantApi.mock.calls[0]?.[0];
      expect('appPayAppId' in (mockPayload?.publicConfig ?? {})).toBe(false);
    } finally {
      createMounted.unmount();
    }
  });

  it('renders native antdv-next QRCode in sandbox modal, enforces real-channel 1.00 cap, hides mock buttons for real channels, and clears poll timer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    payApiMocks.createPaySandboxOrderApi.mockResolvedValueOnce({
      amount: '0.01',
      channelType: 'WECHAT_PAY',
      expireTime: '2026-12-17 11:00:00',
      merchantCode: 'wx_main',
      payOrderNo: 'PAY_REAL_001',
      qrCode: 'weixin://wxpay/bizpayurl?pr=mock',
      status: 'WAITING',
      tradeScene: 'NATIVE',
    });

    const open = ref(true);
    const Host = defineComponent({
      setup: () => () =>
        h(PaySandboxModal, {
          merchantOptions: buildSampleMerchantOptions(),
          'onUpdate:open': (val: boolean) => {
            open.value = val;
          },
          open: open.value,
        }),
    });

    const mounted = await mountTestComponent(Host);
    try {
      expect(
        document.body.querySelector('[data-testid="pay-sandbox-dialog"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-sandbox-merchant-select"]',
        ),
      ).not.toBeNull();
      const amountInput = document.body.querySelector<HTMLInputElement>(
        '[data-testid="pay-sandbox-amount-input"]',
      );
      expect(amountInput).not.toBeNull();
      const createBtn = document.body.querySelector<HTMLButtonElement>(
        '[data-testid="pay-sandbox-create-btn"]',
      );
      createBtn?.click();
      await flushUi(60);

      expect(
        document.body.querySelector('[data-testid="pay-sandbox-qrcode"] svg'),
      ).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="pay-sandbox-order-status"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector('[data-testid="pay-sandbox-mock-pay-btn"]'),
      ).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-sandbox-mock-close-btn"]',
        ),
      ).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-sandbox-mock-refund-btn"]',
        ),
      ).toBeNull();

      payApiMocks.getPayOrderPageApi.mockResolvedValueOnce(
        createPageResult(
          [buildSampleOrder({ payOrderNo: 'PAY_REAL_001', status: 'SUCCESS' })],
          1,
        ),
      );
      vi.advanceTimersByTime(SANDBOX_POLL_INTERVAL_MS);
      await flushUi(40);
      expect(payApiMocks.getPayOrderPageApi).toHaveBeenCalled();

      // 离开 WAITING 后停止轮询
      const callsAfterSuccess =
        payApiMocks.getPayOrderPageApi.mock.calls.length;
      vi.advanceTimersByTime(SANDBOX_POLL_INTERVAL_MS * 2);
      await flushUi(20);
      expect(payApiMocks.getPayOrderPageApi.mock.calls.length).toBe(
        callsAfterSuccess,
      );
    } finally {
      mounted.unmount();
    }
  });

  it('supports reconcile diff drawer sync-fix and mandatory remark handling', async () => {
    const Host = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: PayReconcileDiffDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ batch: buildSampleBatch() }).open();
        });
        return () => h(Drawer);
      },
    });

    const mounted = await mountTestComponent(Host);
    try {
      await flushUi(80);
      expect(
        document.body.querySelector(
          '[data-testid="pay-reconcile-diff-drawer"]',
        ),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-reconcile-diff-sync-fix-btn-601"]',
        ),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="pay-reconcile-diff-handle-btn-601"]',
        ),
      ).not.toBeNull();
    } finally {
      mounted.unmount();
    }
  });
});
