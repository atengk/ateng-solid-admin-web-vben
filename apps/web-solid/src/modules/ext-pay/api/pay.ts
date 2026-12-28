import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import { createPageResult, formatBatchPathIds, requestClient } from '#/api';

/**
 * VBen 统一商业支付中心管理台 HTTP API 与强类型契约
 * （1:1 对齐服务端 `/admin/ext/pay/**` 27 个端点与 DTO/VO，零明文回显）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** 支付中心 11 项细粒度权限标识（精确对齐服务端 sys_menu 65001 ~ 65011）。 */
export const PAY_PERMS = {
  MERCHANT_MANAGE: 'ext:pay:merchant:manage',
  MERCHANT_QUERY: 'ext:pay:merchant:query',
  NOTIFY_QUERY: 'ext:pay:notify:query',
  NOTIFY_REPLAY: 'ext:pay:notify:replay',
  ORDER_OPERATE: 'ext:pay:order:operate',
  ORDER_QUERY: 'ext:pay:order:query',
  RECONCILE_OPERATE: 'ext:pay:reconcile:operate',
  RECONCILE_QUERY: 'ext:pay:reconcile:query',
  REFUND_CREATE: 'ext:pay:refund:create',
  REFUND_QUERY: 'ext:pay:refund:query',
  SANDBOX_TEST: 'ext:pay:sandbox:test',
} as const;

/** 支付渠道类型枚举。 */
export type PayChannelType = 'ALIPAY' | 'MOCK' | 'WECHAT_PAY';

/** 统一支付交易场景类型枚举。 */
export type PayTradeScene = 'APP' | 'H5' | 'JSAPI' | 'NATIVE' | 'PC_PAGE';

/** 支付订单主生命周期状态枚举。 */
export type PayOrderStatus = 'CLOSED' | 'EXPIRED' | 'SUCCESS' | 'WAITING';

/** 支付订单正交退款聚合状态枚举。 */
export type PayOrderRefundStatus = 'FULL' | 'NONE' | 'PARTIAL';

/** 单笔退款单生命周期状态枚举。 */
export type PayRefundStatus = 'FAILED' | 'PENDING' | 'SUCCESS';

/** 异步通知业务事件类型枚举。 */
export type PayNotifyEventType =
  | 'ORDER_CLOSED'
  | 'PAYMENT'
  | 'REFUND'
  | 'UNKNOWN';

/** 异步通知验签结果枚举。 */
export type PayNotifyVerifyStatus = 'REJECTED' | 'VERIFIED' | 'VERIFY_FAILED';

/** 异步通知处理结果枚举。 */
export type PayNotifyProcessStatus =
  | 'FAILED'
  | 'IGNORED_DUPLICATE'
  | 'PROCESSED';

/** 日终对账账单类型枚举。 */
export type PayReconcileBillType = 'ALL' | 'REFUND' | 'SUCCESS';

/** 日终对账来源方式枚举。 */
export type PayReconcileSourceMode =
  | 'CHANNEL_DOWNLOAD'
  | 'MANUAL_UPLOAD'
  | 'MOCK_GENERATE';

/** 日终对账批次状态枚举。 */
export type PayReconcileBatchStatus =
  | 'FAILED'
  | 'HAS_DIFF'
  | 'MATCHED'
  | 'RUNNING';

/** 日终对账差异分类枚举。 */
export type PayReconcileDiffType =
  | 'AMOUNT_MISMATCH'
  | 'CHANNEL_ONLY'
  | 'LOCAL_ONLY'
  | 'REFUND_MISMATCH'
  | 'STATUS_MISMATCH';

/** 日终对账差异处置状态枚举。 */
export type PayReconcileHandleStatus =
  | 'AUTO_FIXED'
  | 'HANDLED'
  | 'IGNORED'
  | 'PENDING';

/** 微信支付验签模式枚举。 */
export type PayWechatVerifyMode = 'AUTO_CERT' | 'PUBLIC_KEY';

/** 可显式清除的商户敏感凭据字段名枚举。 */
export type PaySecretFieldName =
  | 'alipayCertContent'
  | 'alipayPublicKey'
  | 'alipayRootCertContent'
  | 'apiV3Key'
  | 'appCertContent'
  | 'mockSecret'
  | 'privateKey'
  | 'privateKeyPem'
  | 'wechatPayPublicKey';

/** 沙箱 MOCK 回调模拟事件类型枚举。 */
export type PaySandboxMockEventType = 'ORDER_CLOSED' | 'PAYMENT' | 'REFUND';

/** 支付商户非敏感公开配置模型。 */
export interface PayMerchantPublicConfig {
  appId?: null | string;
  /** 微信 App 支付附加 AppId（仅 WECHAT_PAY 有效，留空回退主 appId）。 */
  appPayAppId?: null | string;
  certMode?: boolean | null;
  defaultExpireMinutes?: null | number;
  mchId?: null | string;
  merchantSerialNumber?: null | string;
  notifyBaseUrl?: null | string;
  returnUrl?: null | string;
  serverUrl?: null | string;
  signType?: null | string;
  verifyMode?: null | PayWechatVerifyMode;
  wechatPayPublicKeyId?: null | string;
}

/** 支付商户敏感凭据写入模型（仅上行提交，服务端永不回显明文）。 */
export interface PayMerchantSecretConfig {
  alipayCertContent?: null | string;
  alipayPublicKey?: null | string;
  alipayRootCertContent?: null | string;
  apiV3Key?: null | string;
  appCertContent?: null | string;
  mockSecret?: null | string;
  privateKey?: null | string;
  privateKeyPem?: null | string;
  wechatPayPublicKey?: null | string;
}

/** 支付商户敏感凭据脱敏配置状态与不可逆摘要视图。 */
export interface PayMerchantSecretStatusVO {
  alipayCertConfigured: boolean;
  alipayPublicKeyConfigured: boolean;
  alipayPublicKeyMasked?: null | string;
  alipayRootCertConfigured: boolean;
  apiV3KeyConfigured: boolean;
  apiV3KeyMasked?: null | string;
  appCertConfigured: boolean;
  mockSecretConfigured: boolean;
  mockSecretMasked?: null | string;
  privateKeyConfigured: boolean;
  privateKeyMasked?: null | string;
  privateKeyPemConfigured: boolean;
  privateKeyPemMasked?: null | string;
  wechatPayPublicKeyConfigured: boolean;
  wechatPayPublicKeyMasked?: null | string;
}

/** 支付商户分页查询参数（status: 0=启用，1=停用）。 */
export interface PayMerchantPageQuery extends PageQuery {
  channelType?: PayChannelType;
  merchantCode?: string;
  merchantName?: string;
  status?: 0 | 1;
}

/** 支付商户列表项视图。 */
export interface PayMerchantPageItemVO {
  appId?: null | string;
  channelType: PayChannelType;
  createTime: string;
  enabled: boolean;
  externalMchId?: null | string;
  id: string;
  isDefault: boolean;
  merchantCode: string;
  merchantName: string;
  notifyTokenMasked: string;
  notifyUrl: string;
  remark?: null | string;
  secretStatus: PayMerchantSecretStatusVO;
  updateTime: string;
  verifyMode: string;
}

/** 支付商户详情视图。 */
export interface PayMerchantDetailVO extends PayMerchantPageItemVO {
  publicConfig: PayMerchantPublicConfig;
}

/** 启用态支付商户精简下拉选项视图。 */
export interface PayMerchantOptionVO {
  channelType: PayChannelType;
  id: string;
  isDefault: boolean;
  merchantCode: string;
  merchantName: string;
}

/** 新增支付商户请求参数。 */
export interface PayMerchantCreateRequest {
  channelType: PayChannelType;
  enabled?: boolean;
  isDefault?: boolean;
  merchantCode: string;
  merchantName: string;
  publicConfig?: PayMerchantPublicConfig;
  remark?: null | string;
  secretConfig?: PayMerchantSecretConfig;
}

/** 编辑支付商户请求参数（编码与渠道不可变，凭据留空保持原值）。 */
export interface PayMerchantUpdateRequest {
  clearSecretFields?: PaySecretFieldName[];
  isDefault?: boolean;
  merchantName: string;
  publicConfig?: PayMerchantPublicConfig;
  remark?: null | string;
  secretConfig?: PayMerchantSecretConfig;
}

/** 支付订单分页查询参数。 */
export interface PayOrderPageQuery extends PageQuery {
  bizOrderNo?: string;
  bizType?: string;
  channelType?: PayChannelType;
  createTimeEnd?: string;
  createTimeStart?: string;
  isSandboxTest?: 0 | 1;
  merchantCode?: string;
  merchantId?: string;
  payOrderNo?: string;
  refundStatus?: PayOrderRefundStatus;
  status?: PayOrderStatus;
}

/** 支付订单分页列表项视图（金额以两位小数字符串表达防浮点偏差）。 */
export interface PayOrderPageItemVO {
  bizOrderNo: string;
  bizType: string;
  channelTradeNo?: null | string;
  channelType: PayChannelType;
  closeTime?: null | string;
  createTime: string;
  currency: string;
  expireTime: string;
  id: string;
  merchantCode: string;
  merchantId: string;
  paidAmount: string;
  payOrderNo: string;
  payTime?: null | string;
  refundedAmount: string;
  refundStatus: PayOrderRefundStatus;
  sandboxTest: boolean;
  status: PayOrderStatus;
  subject: string;
  totalAmount: string;
  tradeScene: PayTradeScene;
}

/** 退款单台账视图。 */
export interface PayRefundItemVO {
  channelRefundNo?: null | string;
  channelType: PayChannelType;
  createTime: string;
  failReason?: null | string;
  id: string;
  merchantId: string;
  outRefundBizNo?: null | string;
  payOrderId: string;
  payOrderNo: string;
  reason?: null | string;
  refundAmount: string;
  refundNo: string;
  refundTime?: null | string;
  status: PayRefundStatus;
  updateTime: string;
  userReceivedAccount?: null | string;
}

/** 支付订单详情视图（含关联退款单列表与可退余额）。 */
export interface PayOrderDetailVO extends PayOrderPageItemVO {
  attach?: null | string;
  clientIp?: null | string;
  closeReason?: null | string;
  description?: null | string;
  idempotencyKey?: null | string;
  notifyUrl: string;
  payerIdentity?: null | string;
  payPayloadJson?: null | string;
  refundableAmount: string;
  refunds: PayRefundItemVO[];
  updateTime: string;
}

/** 退款单分页查询参数。 */
export interface PayRefundPageQuery extends PageQuery {
  channelType?: PayChannelType;
  createTimeEnd?: string;
  createTimeStart?: string;
  merchantId?: string;
  outRefundBizNo?: string;
  payOrderNo?: string;
  refundNo?: string;
  status?: PayRefundStatus;
}

/** 发起原路退款请求参数。 */
export interface PayRefundCreateRequest {
  outRefundBizNo?: null | string;
  payOrderNo: string;
  reason?: null | string;
  refundAmount: number | string;
}

/** 异步回调通知日志分页查询参数。 */
export interface PayNotifyLogPageQuery extends PageQuery {
  channelType?: PayChannelType;
  createTimeEnd?: string;
  createTimeStart?: string;
  merchantId?: string;
  notifyEventType?: PayNotifyEventType;
  payOrderNo?: string;
  processStatus?: PayNotifyProcessStatus;
  refundNo?: string;
  verifyStatus?: PayNotifyVerifyStatus;
}

/** 异步回调通知日志分页列表项视图。 */
export interface PayNotifyLogPageItemVO {
  channelTradeNo?: null | string;
  channelType: PayChannelType;
  clientIp?: null | string;
  createTime: string;
  durationMs: number;
  errorMessage?: null | string;
  httpStatus: number;
  id: string;
  merchantCode?: null | string;
  merchantId: null | string;
  notifyEventType: PayNotifyEventType;
  notifyTokenMasked: string;
  payOrderNo?: null | string;
  processStatus: PayNotifyProcessStatus;
  refundNo?: null | string;
  replayable: boolean;
  replayCount: number;
  verifyStatus: PayNotifyVerifyStatus;
}

/** 异步回调通知日志详情视图（含白名单请求头与截断原始报文快照）。 */
export interface PayNotifyLogDetailVO extends PayNotifyLogPageItemVO {
  headersJson?: null | string;
  requestBody?: null | string;
  responseBody?: null | string;
}

/** 日终对账批次分页查询参数。 */
export interface PayReconcileBatchPageQuery extends PageQuery {
  batchNo?: string;
  billDate?: string;
  billType?: PayReconcileBillType;
  channelType?: PayChannelType;
  latestOnly?: boolean;
  merchantId?: string;
  sourceMode?: PayReconcileSourceMode;
  status?: PayReconcileBatchStatus;
}

/** 日终对账不可变批次视图。 */
export interface PayReconcileBatchVO {
  batchNo: string;
  billDate: string;
  billType: PayReconcileBillType;
  channelRefundAmount: string;
  channelTotalAmount: string;
  channelTotalCount: number;
  channelType: PayChannelType;
  createBy?: null | string;
  createTime: string;
  diffCount: number;
  errorMessage?: null | string;
  finishTime?: null | string;
  id: string;
  latest: boolean;
  localRefundAmount: string;
  localTotalAmount: string;
  localTotalCount: number;
  merchantCode: string;
  merchantId: string;
  sourceMode: PayReconcileSourceMode;
  status: PayReconcileBatchStatus;
  unresolvedDiffCount: number;
}

/** 手动触发日终对账请求参数（MOCK 商户支持可选差异注入开关）。 */
export interface PayReconcileTriggerRequest {
  billDate: string;
  billType?: PayReconcileBillType;
  injectAmountMismatch?: boolean;
  injectChannelOnly?: boolean;
  injectDropLocal?: boolean;
  injectRefundMismatch?: boolean;
  injectStatusMismatch?: boolean;
  merchantId: string;
}

/** 上传离线对账单文件参数。 */
export interface PayReconcileUploadParams {
  billDate: string;
  billType?: PayReconcileBillType;
  file: File;
  merchantId: string;
}

/** 对账差异明细分页查询参数。 */
export interface PayReconcileDiffPageQuery extends PageQuery {
  batchId?: string;
  billDate?: string;
  diffType?: PayReconcileDiffType;
  handleStatus?: PayReconcileHandleStatus;
  merchantId?: string;
  payOrderNo?: string;
  refundNo?: string;
}

/** 对账差异明细视图。 */
export interface PayReconcileDiffVO {
  batchId: string;
  billDate: string;
  channelAmount: null | string;
  channelState?: null | string;
  channelTradeNo?: null | string;
  createTime: string;
  diffType: PayReconcileDiffType;
  handledBy?: null | string;
  handledTime?: null | string;
  handleRemark?: null | string;
  handleStatus: PayReconcileHandleStatus;
  id: string;
  localAmount: null | string;
  localState?: null | string;
  merchantId: string;
  payOrderNo?: null | string;
  rawLineJson?: null | string;
  refundNo?: null | string;
  syncFixable: boolean;
}

/** 人工核销或忽略对账差异请求参数。 */
export interface PayReconcileDiffHandleRequest {
  handleRemark: string;
  handleStatus: 'HANDLED' | 'IGNORED';
}

/** 沙箱收银测试下单请求参数。 */
export interface PaySandboxOrderCreateRequest {
  amount: number | string;
  buyerId?: null | string;
  description?: null | string;
  expireMinutes?: number;
  merchantId: string;
  openid?: null | string;
  returnUrl?: null | string;
  subject?: null | string;
  tradeScene: PayTradeScene;
}

/** 沙箱收银测试下单响应视图。 */
export interface PaySandboxOrderVO {
  amount: string;
  appParamsJson?: null | string;
  channelType: PayChannelType;
  expireTime: string;
  formHtml?: null | string;
  jsapiParamsJson?: null | string;
  merchantCode: string;
  orderString?: null | string;
  payOrderNo: string;
  payUrl?: null | string;
  prepayId?: null | string;
  qrCode?: null | string;
  status: PayOrderStatus;
  tradeScene: PayTradeScene;
}

/** 沙箱 MOCK 回调触发请求参数。 */
export interface PaySandboxMockNotifyRequest {
  eventType: PaySandboxMockEventType;
  payOrderNo: string;
  reason?: null | string;
  refundAmount?: null | number | string;
  refundNo?: null | string;
}

/** 沙箱 MOCK 回调触发结果视图。 */
export interface PaySandboxMockNotifyVO {
  eventType: PaySandboxMockEventType;
  notifyHttpStatus: number;
  notifyResponseBody?: null | string;
  orderRefundStatus: PayOrderRefundStatus;
  orderStatus: PayOrderStatus;
  payOrderNo: string;
  refundNo?: null | string;
}

const ADMIN_PAY_BASE = '/admin/ext/pay';
const UPLOAD_TIMEOUT_MS = 120_000;

function toOptionalStringId(value: unknown): null | string {
  if (typeof value === 'string') {
    return value === '' ? null : value;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return null;
}

function toRequiredStringId(value: unknown, fallback = ''): string {
  return toOptionalStringId(value) ?? fallback;
}

function toSafeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toMoneyString(value: unknown, fallback = '0.00'): string {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value.toFixed(2) : fallback;
  }
  if (typeof value !== 'string' && typeof value !== 'bigint') {
    return fallback;
  }
  const trimmed = String(value).trim();
  if (!trimmed) {
    return fallback;
  }
  const match = /^(-?\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  const intPart = match[1] ?? '0';
  const fracPart = match[2] ?? '';
  if (fracPart.length === 0) {
    return `${intPart}.00`;
  }
  if (fracPart.length === 1) {
    return `${intPart}.${fracPart}0`;
  }
  return trimmed;
}

function toOptionalMoneyString(value: unknown): null | string {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return toMoneyString(value, '');
}

function normalizeChannelType(value: unknown): PayChannelType {
  switch (value) {
    case 'ALIPAY':
    case 'MOCK':
    case 'WECHAT_PAY': {
      return value;
    }
    default: {
      return 'MOCK';
    }
  }
}

function normalizeTradeScene(value: unknown): PayTradeScene {
  switch (value) {
    case 'APP':
    case 'H5':
    case 'JSAPI':
    case 'NATIVE':
    case 'PC_PAGE': {
      return value;
    }
    default: {
      return 'NATIVE';
    }
  }
}

function normalizeOrderStatus(value: unknown): PayOrderStatus {
  switch (value) {
    case 'CLOSED':
    case 'EXPIRED':
    case 'SUCCESS':
    case 'WAITING': {
      return value;
    }
    default: {
      return 'WAITING';
    }
  }
}

function normalizeOrderRefundStatus(value: unknown): PayOrderRefundStatus {
  switch (value) {
    case 'FULL':
    case 'NONE':
    case 'PARTIAL': {
      return value;
    }
    default: {
      return 'NONE';
    }
  }
}

function normalizeRefundStatus(value: unknown): PayRefundStatus {
  switch (value) {
    case 'FAILED':
    case 'PENDING':
    case 'SUCCESS': {
      return value;
    }
    default: {
      return 'PENDING';
    }
  }
}

function normalizeNotifyEventType(value: unknown): PayNotifyEventType {
  switch (value) {
    case 'ORDER_CLOSED':
    case 'PAYMENT':
    case 'REFUND':
    case 'UNKNOWN': {
      return value;
    }
    default: {
      return 'UNKNOWN';
    }
  }
}

function normalizeNotifyVerifyStatus(value: unknown): PayNotifyVerifyStatus {
  switch (value) {
    case 'REJECTED':
    case 'VERIFIED':
    case 'VERIFY_FAILED': {
      return value;
    }
    default: {
      return 'REJECTED';
    }
  }
}

function normalizeNotifyProcessStatus(value: unknown): PayNotifyProcessStatus {
  switch (value) {
    case 'FAILED':
    case 'IGNORED_DUPLICATE':
    case 'PROCESSED': {
      return value;
    }
    default: {
      return 'FAILED';
    }
  }
}

function normalizeBillType(value: unknown): PayReconcileBillType {
  switch (value) {
    case 'ALL':
    case 'REFUND':
    case 'SUCCESS': {
      return value;
    }
    default: {
      return 'ALL';
    }
  }
}

function normalizeSourceMode(value: unknown): PayReconcileSourceMode {
  switch (value) {
    case 'CHANNEL_DOWNLOAD':
    case 'MANUAL_UPLOAD':
    case 'MOCK_GENERATE': {
      return value;
    }
    default: {
      return 'CHANNEL_DOWNLOAD';
    }
  }
}

function normalizeBatchStatus(value: unknown): PayReconcileBatchStatus {
  switch (value) {
    case 'FAILED':
    case 'HAS_DIFF':
    case 'MATCHED':
    case 'RUNNING': {
      return value;
    }
    default: {
      return 'RUNNING';
    }
  }
}

function normalizeDiffType(value: unknown): PayReconcileDiffType {
  switch (value) {
    case 'AMOUNT_MISMATCH':
    case 'CHANNEL_ONLY':
    case 'LOCAL_ONLY':
    case 'REFUND_MISMATCH':
    case 'STATUS_MISMATCH': {
      return value;
    }
    default: {
      return 'STATUS_MISMATCH';
    }
  }
}

function normalizeHandleStatus(value: unknown): PayReconcileHandleStatus {
  switch (value) {
    case 'AUTO_FIXED':
    case 'HANDLED':
    case 'IGNORED':
    case 'PENDING': {
      return value;
    }
    default: {
      return 'PENDING';
    }
  }
}

function normalizeSecretStatus(
  status?: null | Partial<PayMerchantSecretStatusVO>,
): PayMerchantSecretStatusVO {
  return {
    alipayCertConfigured: Boolean(status?.alipayCertConfigured),
    alipayPublicKeyConfigured: Boolean(status?.alipayPublicKeyConfigured),
    alipayPublicKeyMasked: status?.alipayPublicKeyMasked ?? null,
    alipayRootCertConfigured: Boolean(status?.alipayRootCertConfigured),
    apiV3KeyConfigured: Boolean(status?.apiV3KeyConfigured),
    apiV3KeyMasked: status?.apiV3KeyMasked ?? null,
    appCertConfigured: Boolean(status?.appCertConfigured),
    mockSecretConfigured: Boolean(status?.mockSecretConfigured),
    mockSecretMasked: status?.mockSecretMasked ?? null,
    privateKeyConfigured: Boolean(status?.privateKeyConfigured),
    privateKeyMasked: status?.privateKeyMasked ?? null,
    privateKeyPemConfigured: Boolean(status?.privateKeyPemConfigured),
    privateKeyPemMasked: status?.privateKeyPemMasked ?? null,
    wechatPayPublicKeyConfigured: Boolean(status?.wechatPayPublicKeyConfigured),
    wechatPayPublicKeyMasked: status?.wechatPayPublicKeyMasked ?? null,
  };
}

function normalizeMerchantPageItem(
  item: PayMerchantPageItemVO,
): PayMerchantPageItemVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    createTime: item.createTime ?? '',
    enabled: item.enabled,
    id: toRequiredStringId(item.id),
    isDefault: item.isDefault,
    notifyTokenMasked: item.notifyTokenMasked ?? '',
    notifyUrl: item.notifyUrl ?? '',
    secretStatus: normalizeSecretStatus(item.secretStatus),
    updateTime: item.updateTime ?? '',
    verifyMode: item.verifyMode ?? '',
  };
}

function normalizeMerchantDetail(
  item: PayMerchantDetailVO,
): PayMerchantDetailVO {
  return {
    ...normalizeMerchantPageItem(item),
    publicConfig: item.publicConfig ? { ...item.publicConfig } : {},
  };
}

function normalizeMerchantOption(
  item: PayMerchantOptionVO,
): PayMerchantOptionVO {
  return {
    channelType: normalizeChannelType(item.channelType),
    id: toRequiredStringId(item.id),
    isDefault: item.isDefault,
    merchantCode: item.merchantCode ?? '',
    merchantName: item.merchantName ?? '',
  };
}

function normalizeRefundItem(item: PayRefundItemVO): PayRefundItemVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    createTime: item.createTime ?? '',
    id: toRequiredStringId(item.id),
    merchantId: toRequiredStringId(item.merchantId),
    payOrderId: toRequiredStringId(item.payOrderId),
    refundAmount: toMoneyString(item.refundAmount),
    status: normalizeRefundStatus(item.status),
    updateTime: item.updateTime ?? '',
  };
}

function normalizeOrderPageItem(item: PayOrderPageItemVO): PayOrderPageItemVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    createTime: item.createTime ?? '',
    currency: item.currency || 'CNY',
    expireTime: item.expireTime ?? '',
    id: toRequiredStringId(item.id),
    merchantId: toRequiredStringId(item.merchantId),
    paidAmount: toMoneyString(item.paidAmount),
    refundedAmount: toMoneyString(item.refundedAmount),
    refundStatus: normalizeOrderRefundStatus(item.refundStatus),
    sandboxTest: item.sandboxTest,
    status: normalizeOrderStatus(item.status),
    totalAmount: toMoneyString(item.totalAmount),
    tradeScene: normalizeTradeScene(item.tradeScene),
  };
}

function normalizeOrderDetail(item: PayOrderDetailVO): PayOrderDetailVO {
  return {
    ...normalizeOrderPageItem(item),
    notifyUrl: item.notifyUrl ?? '',
    refundableAmount: toMoneyString(item.refundableAmount),
    refunds: Array.isArray(item.refunds)
      ? item.refunds.map(normalizeRefundItem)
      : [],
    updateTime: item.updateTime ?? '',
  };
}

function normalizeNotifyLogItem(
  item: PayNotifyLogPageItemVO,
): PayNotifyLogPageItemVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    createTime: item.createTime ?? '',
    durationMs: toSafeNumber(item.durationMs, 0),
    httpStatus: toSafeNumber(item.httpStatus, 0),
    id: toRequiredStringId(item.id),
    merchantId: toOptionalStringId(item.merchantId),
    notifyEventType: normalizeNotifyEventType(item.notifyEventType),
    processStatus: normalizeNotifyProcessStatus(item.processStatus),
    replayable: item.replayable,
    replayCount: toSafeNumber(item.replayCount, 0),
    verifyStatus: normalizeNotifyVerifyStatus(item.verifyStatus),
  };
}

function normalizeNotifyLogDetail(
  item: PayNotifyLogDetailVO,
): PayNotifyLogDetailVO {
  return {
    ...normalizeNotifyLogItem(item),
    headersJson: item.headersJson ?? null,
    requestBody: item.requestBody ?? null,
    responseBody: item.responseBody ?? null,
  };
}

function normalizeReconcileBatch(
  item: PayReconcileBatchVO,
): PayReconcileBatchVO {
  return {
    ...item,
    billType: normalizeBillType(item.billType),
    channelRefundAmount: toMoneyString(item.channelRefundAmount),
    channelTotalAmount: toMoneyString(item.channelTotalAmount),
    channelTotalCount: toSafeNumber(item.channelTotalCount, 0),
    channelType: normalizeChannelType(item.channelType),
    createTime: item.createTime ?? '',
    diffCount: toSafeNumber(item.diffCount, 0),
    id: toRequiredStringId(item.id),
    latest: item.latest,
    localRefundAmount: toMoneyString(item.localRefundAmount),
    localTotalAmount: toMoneyString(item.localTotalAmount),
    localTotalCount: toSafeNumber(item.localTotalCount, 0),
    merchantId: toRequiredStringId(item.merchantId),
    sourceMode: normalizeSourceMode(item.sourceMode),
    status: normalizeBatchStatus(item.status),
    unresolvedDiffCount: toSafeNumber(item.unresolvedDiffCount, 0),
  };
}

function normalizeReconcileDiff(item: PayReconcileDiffVO): PayReconcileDiffVO {
  return {
    ...item,
    batchId: toRequiredStringId(item.batchId),
    channelAmount: toOptionalMoneyString(item.channelAmount),
    createTime: item.createTime ?? '',
    diffType: normalizeDiffType(item.diffType),
    handleStatus: normalizeHandleStatus(item.handleStatus),
    id: toRequiredStringId(item.id),
    localAmount: toOptionalMoneyString(item.localAmount),
    merchantId: toRequiredStringId(item.merchantId),
    syncFixable: item.syncFixable,
  };
}

function normalizeSandboxOrder(item: PaySandboxOrderVO): PaySandboxOrderVO {
  return {
    ...item,
    amount: toMoneyString(item.amount),
    channelType: normalizeChannelType(item.channelType),
    expireTime: item.expireTime ?? '',
    status: normalizeOrderStatus(item.status),
    tradeScene: normalizeTradeScene(item.tradeScene),
  };
}

function normalizeSandboxMockNotify(
  item: PaySandboxMockNotifyVO,
): PaySandboxMockNotifyVO {
  return {
    ...item,
    notifyHttpStatus: toSafeNumber(item.notifyHttpStatus, 0),
    orderRefundStatus: normalizeOrderRefundStatus(item.orderRefundStatus),
    orderStatus: normalizeOrderStatus(item.orderStatus),
  };
}

/**
 * 分页查询当前租户支付商户列表（仅返脱敏配置状态与只读回调地址）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全商户分页结果
 */
export async function getPayMerchantPageApi(
  params?: PayMerchantPageQuery,
): Promise<PageResult<PayMerchantPageItemVO>> {
  const page = await requestClient.get<PageResult<PayMerchantPageItemVO>>(
    `${ADMIN_PAY_BASE}/merchants/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeMerchantPageItem(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 获取当前租户启用态支付商户精简下拉选项。
 *
 * @param channelType 可选支付渠道过滤
 * @returns 启用态商户选项数组
 */
export async function getPayMerchantOptionsApi(
  channelType?: PayChannelType,
): Promise<PayMerchantOptionVO[]> {
  const list = await requestClient.get<PayMerchantOptionVO[]>(
    `${ADMIN_PAY_BASE}/merchants/options`,
    { params: channelType ? { channelType } : undefined },
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeMerchantOption(item))
    : [];
}

/**
 * 查询指定支付商户详情（含公开配置、脱敏状态与只读回调 URL）。
 *
 * @param id 商户主键
 * @returns 商户详情视图
 */
export async function getPayMerchantDetailApi(
  id: string,
): Promise<PayMerchantDetailVO> {
  const detail = await requestClient.get<PayMerchantDetailVO>(
    `${ADMIN_PAY_BASE}/merchants/${encodeURIComponent(id.trim())}`,
  );
  return normalizeMerchantDetail(detail);
}

/**
 * 新增支付商户配置。
 *
 * @param data 新增请求参数
 * @returns 创建后的商户详情视图
 */
export async function createPayMerchantApi(
  data: PayMerchantCreateRequest,
): Promise<PayMerchantDetailVO> {
  const detail = await requestClient.post<PayMerchantDetailVO>(
    `${ADMIN_PAY_BASE}/merchants`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeMerchantDetail(detail);
}

/**
 * 编辑支付商户配置（编码与渠道不可变，敏感凭据留空保留原值）。
 *
 * @param id 商户主键
 * @param data 编辑请求参数
 * @returns 更新后的商户详情视图
 */
export async function updatePayMerchantApi(
  id: string,
  data: PayMerchantUpdateRequest,
): Promise<PayMerchantDetailVO> {
  const detail = await requestClient.put<PayMerchantDetailVO>(
    `${ADMIN_PAY_BASE}/merchants/${encodeURIComponent(id.trim())}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeMerchantDetail(detail);
}

/**
 * 切换支付商户启停状态（停用仅拦截新收单，放行在途回调与退款）。
 *
 * @param id 商户主键
 * @param enabled true 启用，false 停用
 * @returns 更新后的商户详情视图
 */
export async function updatePayMerchantStatusApi(
  id: string,
  enabled: boolean,
): Promise<PayMerchantDetailVO> {
  const detail = await requestClient.put<PayMerchantDetailVO>(
    `${ADMIN_PAY_BASE}/merchants/${encodeURIComponent(id.trim())}/status`,
    { enabled },
  );
  return normalizeMerchantDetail(detail);
}

/**
 * 独立轮换 24 位防伪回调令牌并即时失效旧回调地址。
 *
 * @param id 商户主键
 * @returns 更新后的商户详情视图
 */
export async function rotatePayMerchantNotifyTokenApi(
  id: string,
): Promise<PayMerchantDetailVO> {
  const detail = await requestClient.post<PayMerchantDetailVO>(
    `${ADMIN_PAY_BASE}/merchants/${encodeURIComponent(id.trim())}/rotate-notify-token`,
  );
  return normalizeMerchantDetail(detail);
}

/**
 * 软删无历史订单或退款单的支付商户（支持单个或逗号分隔批量 ID）。
 *
 * @param ids 商户主键或主键列表
 */
export async function deletePayMerchantsApi(
  ids: string | string[],
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`${ADMIN_PAY_BASE}/merchants/${pathIds}`);
}

/**
 * 分页查询当前租户支付订单台账。
 *
 * @param params 分页与多维筛选参数
 * @returns 空安全订单分页结果
 */
export async function getPayOrderPageApi(
  params?: PayOrderPageQuery,
): Promise<PageResult<PayOrderPageItemVO>> {
  const page = await requestClient.get<PageResult<PayOrderPageItemVO>>(
    `${ADMIN_PAY_BASE}/orders/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeOrderPageItem(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询支付订单详情（含关联退款单列表与可退余额）。
 *
 * @param id 订单主键
 * @returns 订单详情视图
 */
export async function getPayOrderDetailApi(
  id: string,
): Promise<PayOrderDetailVO> {
  const detail = await requestClient.get<PayOrderDetailVO>(
    `${ADMIN_PAY_BASE}/orders/${encodeURIComponent(id.trim())}`,
  );
  return normalizeOrderDetail(detail);
}

/**
 * 主动向支付渠道查单并同步最新状态。
 *
 * @param id 订单主键
 * @returns 同步后的订单详情视图
 */
export async function syncPayOrderApi(id: string): Promise<PayOrderDetailVO> {
  const detail = await requestClient.post<PayOrderDetailVO>(
    `${ADMIN_PAY_BASE}/orders/${encodeURIComponent(id.trim())}/sync`,
  );
  return normalizeOrderDetail(detail);
}

/**
 * 手动关闭 WAITING 状态支付订单。
 *
 * @param id 订单主键
 * @param reason 可选关单原因
 * @returns 关单后的订单详情视图
 */
export async function closePayOrderApi(
  id: string,
  reason?: string,
): Promise<PayOrderDetailVO> {
  const detail = await requestClient.post<PayOrderDetailVO>(
    `${ADMIN_PAY_BASE}/orders/${encodeURIComponent(id.trim())}/close`,
    reason ? { reason } : {},
  );
  return normalizeOrderDetail(detail);
}

/**
 * 分页查询当前租户退款单台账。
 *
 * @param params 分页与筛选参数
 * @returns 空安全退款单分页结果
 */
export async function getPayRefundPageApi(
  params?: PayRefundPageQuery,
): Promise<PageResult<PayRefundItemVO>> {
  const page = await requestClient.get<PageResult<PayRefundItemVO>>(
    `${ADMIN_PAY_BASE}/refunds/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeRefundItem(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询指定退款单详情。
 *
 * @param id 退款单主键
 * @returns 退款单详情视图
 */
export async function getPayRefundDetailApi(
  id: string,
): Promise<PayRefundItemVO> {
  const detail = await requestClient.get<PayRefundItemVO>(
    `${ADMIN_PAY_BASE}/refunds/${encodeURIComponent(id.trim())}`,
  );
  return normalizeRefundItem(detail);
}

/**
 * 发起原路退款申请。
 *
 * @param data 退款申请参数
 * @returns 退款单视图
 */
export async function createPayRefundApi(
  data: PayRefundCreateRequest,
): Promise<PayRefundItemVO> {
  const detail = await requestClient.post<PayRefundItemVO>(
    `${ADMIN_PAY_BASE}/refunds`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeRefundItem(detail);
}

/**
 * 主动向支付渠道查询并同步 PENDING 退款单终态。
 *
 * @param id 退款单主键
 * @returns 同步后的退款单视图
 */
export async function syncPayRefundApi(id: string): Promise<PayRefundItemVO> {
  const detail = await requestClient.post<PayRefundItemVO>(
    `${ADMIN_PAY_BASE}/refunds/${encodeURIComponent(id.trim())}/sync`,
  );
  return normalizeRefundItem(detail);
}

/**
 * 分页查询当前租户异步回调通知日志（只读）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全通知日志分页结果
 */
export async function getPayNotifyLogPageApi(
  params?: PayNotifyLogPageQuery,
): Promise<PageResult<PayNotifyLogPageItemVO>> {
  const page = await requestClient.get<PageResult<PayNotifyLogPageItemVO>>(
    `${ADMIN_PAY_BASE}/notify-logs/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeNotifyLogItem(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询异步回调通知日志详情（含白名单头与截断原始报文快照）。
 *
 * @param id 日志主键
 * @returns 通知日志详情视图
 */
export async function getPayNotifyLogDetailApi(
  id: string,
): Promise<PayNotifyLogDetailVO> {
  const detail = await requestClient.get<PayNotifyLogDetailVO>(
    `${ADMIN_PAY_BASE}/notify-logs/${encodeURIComponent(id.trim())}`,
  );
  return normalizeNotifyLogDetail(detail);
}

/**
 * 受控重放已验签但处理失败（VERIFIED + FAILED）的异步回调通知记录。
 *
 * @param id 日志主键
 * @returns 重放后的日志详情视图
 */
export async function replayPayNotifyLogApi(
  id: string,
): Promise<PayNotifyLogDetailVO> {
  const detail = await requestClient.post<PayNotifyLogDetailVO>(
    `${ADMIN_PAY_BASE}/notify-logs/${encodeURIComponent(id.trim())}/replay`,
  );
  return normalizeNotifyLogDetail(detail);
}

/**
 * 分页查询日终对账不可变批次列表。
 *
 * @param params 分页与筛选参数
 * @returns 空安全批次分页结果
 */
export async function getPayReconcileBatchPageApi(
  params?: PayReconcileBatchPageQuery,
): Promise<PageResult<PayReconcileBatchVO>> {
  const page = await requestClient.get<PageResult<PayReconcileBatchVO>>(
    `${ADMIN_PAY_BASE}/reconcile/batches/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeReconcileBatch(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 手动触发指定商户与日期的日终对账。
 *
 * @param data 触发对账参数
 * @returns 新建的对账批次视图
 */
export async function triggerPayReconcileApi(
  data: PayReconcileTriggerRequest,
): Promise<PayReconcileBatchVO> {
  const batch = await requestClient.post<PayReconcileBatchVO>(
    `${ADMIN_PAY_BASE}/reconcile/batches/trigger`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeReconcileBatch(batch);
}

/**
 * 上传本地 CSV / ZIP / GZIP 离线对账单文件并执行流式核对（上限 20MB，超时 120s）。
 *
 * @param params 商户、日期、账单类型与文件对象
 * @returns 新建的对账批次视图
 */
export async function uploadPayReconcileBillApi(
  params: PayReconcileUploadParams,
): Promise<PayReconcileBatchVO> {
  const formData = new FormData();
  formData.append('merchantId', params.merchantId.trim());
  formData.append('billDate', params.billDate.trim());
  formData.append('billType', params.billType ?? 'ALL');
  formData.append('file', params.file);

  const batch = await requestClient.post<PayReconcileBatchVO>(
    `${ADMIN_PAY_BASE}/reconcile/batches/upload`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      silentError: true,
      timeout: UPLOAD_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return normalizeReconcileBatch(batch);
}

/**
 * 分页查询对账差异明细。
 *
 * @param params 分页与筛选参数
 * @returns 空安全差异明细分页结果
 */
export async function getPayReconcileDiffPageApi(
  params?: PayReconcileDiffPageQuery,
): Promise<PageResult<PayReconcileDiffVO>> {
  const page = await requestClient.get<PageResult<PayReconcileDiffVO>>(
    `${ADMIN_PAY_BASE}/reconcile/diffs/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeReconcileDiff(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 对 STATUS_MISMATCH 或 REFUND_MISMATCH 差异发起渠道实时复核自动补账。
 *
 * @param id 差异明细主键
 * @returns 更新后的差异视图
 */
export async function syncFixPayReconcileDiffApi(
  id: string,
): Promise<PayReconcileDiffVO> {
  const diff = await requestClient.post<PayReconcileDiffVO>(
    `${ADMIN_PAY_BASE}/reconcile/diffs/${encodeURIComponent(id.trim())}/sync-fix`,
  );
  return normalizeReconcileDiff(diff);
}

/**
 * 人工核销或忽略对账差异（强制非空备注）。
 *
 * @param id 差异明细主键
 * @param data 处置状态与备注
 * @returns 更新后的差异视图
 */
export async function handlePayReconcileDiffApi(
  id: string,
  data: PayReconcileDiffHandleRequest,
): Promise<PayReconcileDiffVO> {
  const diff = await requestClient.post<PayReconcileDiffVO>(
    `${ADMIN_PAY_BASE}/reconcile/diffs/${encodeURIComponent(id.trim())}/handle`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeReconcileDiff(diff);
}

/**
 * 发起沙箱收银测试试单（真实微信/支付宝通道单笔上限 1.00 元）。
 *
 * @param data 沙箱试单参数
 * @returns 试单凭据视图
 */
export async function createPaySandboxOrderApi(
  data: PaySandboxOrderCreateRequest,
): Promise<PaySandboxOrderVO> {
  const order = await requestClient.post<PaySandboxOrderVO>(
    `${ADMIN_PAY_BASE}/sandbox/create-order`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeSandboxOrder(order);
}

/**
 * 仅限 MOCK 商户订单由后端代签触发模拟异步回调闭环。
 *
 * @param data 模拟事件参数
 * @returns 回调结果与订单最新状态
 */
export async function triggerPaySandboxMockNotifyApi(
  data: PaySandboxMockNotifyRequest,
): Promise<PaySandboxMockNotifyVO> {
  const result = await requestClient.post<PaySandboxMockNotifyVO>(
    `${ADMIN_PAY_BASE}/sandbox/mock-notify`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeSandboxMockNotify(result);
}
