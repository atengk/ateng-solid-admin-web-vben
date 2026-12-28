import type {
  PayChannelType,
  PayMerchantPageQuery,
  PayNotifyEventType,
  PayNotifyLogPageItemVO,
  PayNotifyLogPageQuery,
  PayNotifyProcessStatus,
  PayNotifyVerifyStatus,
  PayOrderPageQuery,
  PayOrderRefundStatus,
  PayOrderStatus,
  PayReconcileBatchPageQuery,
  PayReconcileBatchStatus,
  PayReconcileBillType,
  PayReconcileDiffType,
  PayReconcileDiffVO,
  PayReconcileHandleStatus,
  PayReconcileSourceMode,
  PayRefundPageQuery,
  PayRefundStatus,
  PayTradeScene,
} from './api/pay';

/**
 * VBen 统一商业支付中心共享常量、Antdv 语义色彩元数据、精确分单位金额校验与查询参数归一化工具。
 *
 * @author Ateng
 * @since 2026-12-17
 */

export type PayTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

export interface PayOptionMeta<T extends number | string = string> {
  color: PayTagColor;
  label: string;
  value: T;
}

export const MERCHANT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const APP_PAY_APP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export const SANDBOX_REAL_CHANNEL_MAX_AMOUNT = 1;
export const SANDBOX_REAL_CHANNEL_MAX_CENTS = 100;
export const SANDBOX_POLL_INTERVAL_MS = 2000;
export const RECONCILE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
export const RECONCILE_UPLOAD_ALLOWED_EXTS = [
  '.csv',
  '.zip',
  '.gz',
  '.gzip',
] as const;
export const ALIPAY_PROD_GATEWAY_URL = 'https://openapi.alipay.com/gateway.do';
export const ALIPAY_SANDBOX_GATEWAY_URL =
  'https://openapi-sandbox.dl.alipaydev.com/gateway.do';

const MONEY_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

export const PAY_CHANNEL_OPTIONS: ReadonlyArray<PayOptionMeta<PayChannelType>> =
  [
    { color: 'success', label: '微信支付', value: 'WECHAT_PAY' },
    { color: 'processing', label: '支付宝', value: 'ALIPAY' },
    { color: 'warning', label: 'MOCK 模拟', value: 'MOCK' },
  ];

export const PAY_TRADE_SCENE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PayTradeScene;
}> = [
  { label: '扫码支付 (NATIVE)', value: 'NATIVE' },
  { label: 'PC 网页 (PC_PAGE)', value: 'PC_PAGE' },
  { label: 'H5 手机网页', value: 'H5' },
  { label: '公众号/小程序 (JSAPI)', value: 'JSAPI' },
  { label: '移动 App 支付', value: 'APP' },
];

export const MERCHANT_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: 0 | 1;
}> = [
  { label: '启用', value: 0 },
  { label: '停用', value: 1 },
];

export const PAY_ORDER_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayOrderStatus>
> = [
  { color: 'warning', label: '待支付', value: 'WAITING' },
  { color: 'success', label: '已支付', value: 'SUCCESS' },
  { color: 'default', label: '已关闭', value: 'CLOSED' },
  { color: 'default', label: '已过期', value: 'EXPIRED' },
];

export const PAY_ORDER_REFUND_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayOrderRefundStatus>
> = [
  { color: 'default', label: '未退款', value: 'NONE' },
  { color: 'warning', label: '部分退款', value: 'PARTIAL' },
  { color: 'error', label: '全额退款', value: 'FULL' },
];

export const PAY_REFUND_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayRefundStatus>
> = [
  { color: 'warning', label: '退款中', value: 'PENDING' },
  { color: 'success', label: '退款成功', value: 'SUCCESS' },
  { color: 'error', label: '退款失败', value: 'FAILED' },
];

export const NOTIFY_EVENT_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PayNotifyEventType;
}> = [
  { label: '支付结果', value: 'PAYMENT' },
  { label: '退款结果', value: 'REFUND' },
  { label: '订单关闭', value: 'ORDER_CLOSED' },
  { label: '未知事件', value: 'UNKNOWN' },
];

export const NOTIFY_VERIFY_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayNotifyVerifyStatus>
> = [
  { color: 'success', label: '验签通过', value: 'VERIFIED' },
  { color: 'error', label: '验签失败', value: 'VERIFY_FAILED' },
  { color: 'warning', label: '令牌拒收', value: 'REJECTED' },
];

export const NOTIFY_PROCESS_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayNotifyProcessStatus>
> = [
  { color: 'success', label: '已处理', value: 'PROCESSED' },
  { color: 'default', label: '幂等忽略', value: 'IGNORED_DUPLICATE' },
  { color: 'error', label: '处理失败', value: 'FAILED' },
];

export const RECONCILE_BILL_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PayReconcileBillType;
}> = [
  { label: '全部账单 (ALL)', value: 'ALL' },
  { label: '支付成功单 (SUCCESS)', value: 'SUCCESS' },
  { label: '退款单 (REFUND)', value: 'REFUND' },
];

export const RECONCILE_SOURCE_MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: PayReconcileSourceMode;
}> = [
  { label: '渠道下载', value: 'CHANNEL_DOWNLOAD' },
  { label: '模拟生成', value: 'MOCK_GENERATE' },
  { label: '人工上传', value: 'MANUAL_UPLOAD' },
];

export const RECONCILE_BATCH_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayReconcileBatchStatus>
> = [
  { color: 'processing', label: '执行中', value: 'RUNNING' },
  { color: 'success', label: '账实相符', value: 'MATCHED' },
  { color: 'warning', label: '存在差异', value: 'HAS_DIFF' },
  { color: 'error', label: '执行失败', value: 'FAILED' },
];

export const RECONCILE_DIFF_TYPE_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayReconcileDiffType>
> = [
  { color: 'warning', label: '渠道单边', value: 'CHANNEL_ONLY' },
  { color: 'warning', label: '本地单边', value: 'LOCAL_ONLY' },
  { color: 'error', label: '金额不符', value: 'AMOUNT_MISMATCH' },
  { color: 'processing', label: '状态不符', value: 'STATUS_MISMATCH' },
  { color: 'error', label: '退款不符', value: 'REFUND_MISMATCH' },
];

export const RECONCILE_HANDLE_STATUS_OPTIONS: ReadonlyArray<
  PayOptionMeta<PayReconcileHandleStatus>
> = [
  { color: 'warning', label: '待处置', value: 'PENDING' },
  { color: 'success', label: '已自动补账', value: 'AUTO_FIXED' },
  { color: 'processing', label: '已人工核销', value: 'HANDLED' },
  { color: 'default', label: '已忽略', value: 'IGNORED' },
];

const CHANNEL_META_MAP = new Map<string, PayOptionMeta<PayChannelType>>(
  PAY_CHANNEL_OPTIONS.map((item) => [item.value, item]),
);
const ORDER_STATUS_META_MAP = new Map<string, PayOptionMeta<PayOrderStatus>>(
  PAY_ORDER_STATUS_OPTIONS.map((item) => [item.value, item]),
);
const ORDER_REFUND_META_MAP = new Map<
  string,
  PayOptionMeta<PayOrderRefundStatus>
>(PAY_ORDER_REFUND_STATUS_OPTIONS.map((item) => [item.value, item]));
const REFUND_STATUS_META_MAP = new Map<string, PayOptionMeta<PayRefundStatus>>(
  PAY_REFUND_STATUS_OPTIONS.map((item) => [item.value, item]),
);
const VERIFY_STATUS_META_MAP = new Map<
  string,
  PayOptionMeta<PayNotifyVerifyStatus>
>(NOTIFY_VERIFY_STATUS_OPTIONS.map((item) => [item.value, item]));
const PROCESS_STATUS_META_MAP = new Map<
  string,
  PayOptionMeta<PayNotifyProcessStatus>
>(NOTIFY_PROCESS_STATUS_OPTIONS.map((item) => [item.value, item]));
const BATCH_STATUS_META_MAP = new Map<
  string,
  PayOptionMeta<PayReconcileBatchStatus>
>(RECONCILE_BATCH_STATUS_OPTIONS.map((item) => [item.value, item]));
const DIFF_TYPE_META_MAP = new Map<string, PayOptionMeta<PayReconcileDiffType>>(
  RECONCILE_DIFF_TYPE_OPTIONS.map((item) => [item.value, item]),
);
const HANDLE_STATUS_META_MAP = new Map<
  string,
  PayOptionMeta<PayReconcileHandleStatus>
>(RECONCILE_HANDLE_STATUS_OPTIONS.map((item) => [item.value, item]));

function fallbackMeta<T extends string>(value: T): PayOptionMeta<T> {
  return { color: 'default', label: value || '--', value };
}

export function resolvePayChannelMeta(
  channel: PayChannelType,
): PayOptionMeta<PayChannelType> {
  return CHANNEL_META_MAP.get(channel) ?? fallbackMeta(channel);
}

export function resolveTradeSceneLabel(scene: PayTradeScene): string {
  const matched = PAY_TRADE_SCENE_OPTIONS.find((item) => item.value === scene);
  return matched?.label ?? (scene || '--');
}

export function resolveOrderStatusMeta(
  status: PayOrderStatus,
): PayOptionMeta<PayOrderStatus> {
  return ORDER_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveOrderRefundStatusMeta(
  status: PayOrderRefundStatus,
): PayOptionMeta<PayOrderRefundStatus> {
  return ORDER_REFUND_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveRefundStatusMeta(
  status: PayRefundStatus,
): PayOptionMeta<PayRefundStatus> {
  return REFUND_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveNotifyEventLabel(eventType: PayNotifyEventType): string {
  const matched = NOTIFY_EVENT_TYPE_OPTIONS.find(
    (item) => item.value === eventType,
  );
  return matched?.label ?? (eventType || '--');
}

export function resolveVerifyStatusMeta(
  status: PayNotifyVerifyStatus,
): PayOptionMeta<PayNotifyVerifyStatus> {
  return VERIFY_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveProcessStatusMeta(
  status: PayNotifyProcessStatus,
): PayOptionMeta<PayNotifyProcessStatus> {
  return PROCESS_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveReconcileSourceLabel(
  sourceMode: PayReconcileSourceMode,
): string {
  const matched = RECONCILE_SOURCE_MODE_OPTIONS.find(
    (item) => item.value === sourceMode,
  );
  return matched?.label ?? (sourceMode || '--');
}

export function resolveReconcileBatchStatusMeta(
  status: PayReconcileBatchStatus,
): PayOptionMeta<PayReconcileBatchStatus> {
  return BATCH_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveReconcileDiffTypeMeta(
  diffType: PayReconcileDiffType,
): PayOptionMeta<PayReconcileDiffType> {
  return DIFF_TYPE_META_MAP.get(diffType) ?? fallbackMeta(diffType);
}

export function resolveReconcileHandleStatusMeta(
  status: PayReconcileHandleStatus,
): PayOptionMeta<PayReconcileHandleStatus> {
  return HANDLE_STATUS_META_MAP.get(status) ?? fallbackMeta(status);
}

export function resolveVerifyModeLabel(
  channelType: PayChannelType,
  verifyMode?: string,
): string {
  if (channelType === 'WECHAT_PAY') {
    return verifyMode === 'AUTO_CERT' ? '自动平台证书' : '平台公钥';
  }
  if (channelType === 'ALIPAY') {
    return verifyMode === 'CERT' ? '公钥证书' : '普通公钥';
  }
  return 'HMAC 模拟';
}

/**
 * 将元单位金额文本或数字无误差转换为整数分；非法格式或超过两位小数返回 null。
 *
 * @param value 金额输入值
 * @returns 非负整数分或 null
 */
export function parseMoneyCents(value?: null | number | string): null | number {
  if (value === null || value === undefined) {
    return null;
  }
  let raw: string;
  if (typeof value === 'number') {
    raw = Number.isFinite(value) ? String(value) : '';
  } else {
    raw = value;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const matched = MONEY_PATTERN.exec(trimmed);
  if (!matched) {
    return null;
  }
  const intPart = Number(matched[1] ?? '0');
  const fracRaw = matched[2] ?? '';
  const fracPart = Number(fracRaw.padEnd(2, '0'));
  if (!Number.isSafeInteger(intPart) || !Number.isSafeInteger(fracPart)) {
    return null;
  }
  const cents = intPart * 100 + fracPart;
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * 将整数分安全格式化为两位小数元字符串。
 *
 * @param cents 整数分
 * @returns 元单位字符串（如 `1.50`）
 */
export function formatCentsToYuan(cents: number): string {
  const safe = Math.max(0, Math.trunc(cents));
  const yuan = Math.floor(safe / 100);
  const remain = safe % 100;
  return `${yuan}.${String(remain).padStart(2, '0')}`;
}

/**
 * 格式化展示金额（等宽表格列使用）。
 *
 * @param value 金额文本或数值
 * @param prefix 货币符号，默认 `¥`
 * @returns 格式化展示串；为空返回 `--`
 */
export function formatMoney(
  value?: null | number | string,
  prefix = '¥',
): string {
  if (value === null || value === undefined || value === '') {
    return '--';
  }
  const cents = parseMoneyCents(value);
  if (cents !== null) {
    return `${prefix}${formatCentsToYuan(cents)}`;
  }
  return `${prefix}${String(value).trim()}`;
}

/**
 * 计算订单剩余可退金额（整数分）。
 *
 * @param paidAmount 实付金额（元）
 * @param refundedAmount 已退金额（元）
 * @returns 剩余可退金额（分，最小为 0）
 */
export function computeRemainingRefundableCents(
  paidAmount?: null | number | string,
  refundedAmount?: null | number | string,
): number {
  const paidCents = parseMoneyCents(paidAmount) ?? 0;
  const refundedCents = parseMoneyCents(refundedAmount) ?? 0;
  return Math.max(0, paidCents - refundedCents);
}

/**
 * 校验沙箱试单金额（正数、最多两位小数，真实微信/支付宝通道上限 1.00 元）。
 *
 * @param channelType 所选商户支付渠道类型
 * @param amount 输入金额文本或数值
 * @returns 错误提示文案；校验通过返回空字符串
 */
export function validateSandboxAmount(
  channelType: PayChannelType | undefined,
  amount: null | number | string | undefined,
): string {
  const cents = parseMoneyCents(amount);
  if (cents === null || cents <= 0) {
    return '请输入大于 0 且最多 2 位小数的金额';
  }
  if (
    channelType &&
    channelType !== 'MOCK' &&
    cents > SANDBOX_REAL_CHANNEL_MAX_CENTS
  ) {
    return '真实微信/支付宝渠道沙箱试单单笔上限为 1.00 元';
  }
  return '';
}

/**
 * 校验发起原路退款金额（正数、最多两位小数，不得超过订单剩余可退余额）。
 *
 * @param refundAmount 申请退款金额
 * @param refundableAmount 订单剩余可退余额
 * @returns 错误提示文案；校验通过返回空字符串
 */
export function validateRefundAmount(
  refundAmount: null | number | string | undefined,
  refundableAmount: null | number | string | undefined,
): string {
  const refundCents = parseMoneyCents(refundAmount);
  if (refundCents === null || refundCents <= 0) {
    return '请输入大于 0 且最多 2 位小数的退款金额';
  }
  const maxCents = parseMoneyCents(refundableAmount) ?? 0;
  if (refundCents > maxCents) {
    return `退款金额不能超过剩余可退余额 ¥${formatCentsToYuan(maxCents)}`;
  }
  return '';
}

/**
 * 校验离线对账单上传文件格式与大小（仅限 .csv / .zip / .gz / .gzip 且不超过 20MB）。
 *
 * @param file 待上传文件对象
 * @returns 错误提示文案；校验通过返回空字符串
 */
export function validateReconcileUploadFile(
  file: null | Pick<File, 'name' | 'size'> | undefined,
): string {
  if (!file) {
    return '请先选择需要上传的对账单文件';
  }
  const lowerName = file.name.trim().toLowerCase();
  const matchedExt = RECONCILE_UPLOAD_ALLOWED_EXTS.some((ext) =>
    lowerName.endsWith(ext),
  );
  if (!matchedExt) {
    return '仅支持上传 .csv、.zip、.gz 或 .gzip 格式的对账单文件';
  }
  if (file.size <= 0) {
    return '对账单文件内容为空，请重新选择';
  }
  if (file.size > RECONCILE_UPLOAD_MAX_BYTES) {
    return '对账单文件大小不能超过 20MB';
  }
  return '';
}

/**
 * 判断异步通知记录是否允许人工幂等重放（严格限定 VERIFIED + FAILED）。
 *
 * @param row 异步通知日志行
 * @returns 可重放返回 true
 */
export function canReplayNotifyLog(
  row: Pick<PayNotifyLogPageItemVO, 'processStatus' | 'verifyStatus'>,
): boolean {
  return row.verifyStatus === 'VERIFIED' && row.processStatus === 'FAILED';
}

/**
 * 判断对账差异记录是否支持「实时复核补账」。
 *
 * @param row 对账差异明细行
 * @returns 支持自动补账返回 true
 */
export function canSyncFixReconcileDiff(
  row: Pick<PayReconcileDiffVO, 'diffType' | 'handleStatus' | 'syncFixable'>,
): boolean {
  return (
    row.handleStatus === 'PENDING' &&
    (row.diffType === 'STATUS_MISMATCH' || row.syncFixable)
  );
}

/**
 * 安全美化 JSON 字符串（非 JSON 文本原样返回）。
 *
 * @param raw 原始字符串
 * @returns 缩进后的 JSON 或原文本
 */
export function formatPrettyJson(raw?: null | string): string {
  if (!raw) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(raw) as unknown, null, 2);
  } catch {
    return raw;
  }
}

/**
 * 格式化耗时毫秒数为可读短文案。
 *
 * @param durationMs 耗时毫秒数
 * @returns 可读耗时文本
 */
export function formatDurationMs(durationMs?: null | number): string {
  if (
    durationMs === null ||
    durationMs === undefined ||
    !Number.isFinite(durationMs)
  ) {
    return '--';
  }
  const safe = Math.max(0, durationMs);
  if (safe < 1000) {
    return `${Math.round(safe)} ms`;
  }
  return `${(safe / 1000).toFixed(2)} s`;
}

/**
 * 计算字符串的 UTF-8 字节长度（供微信 APIv3 密钥 32 字节实时校验展示）。
 *
 * @param text 原始字符串
 * @returns UTF-8 字节数
 */
export function countUtf8Bytes(text: string): number {
  if (!text) {
    return 0;
  }
  return new TextEncoder().encode(text).length;
}

/**
 * 生成默认 T-1 昨日账单日期字符串（yyyy-MM-dd）。
 *
 * @param now 可选基准时间
 * @returns 昨日日期文本
 */
export function getYesterdayDateString(now: Date = new Date()): string {
  const target = new Date(now);
  target.setDate(target.getDate() - 1);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 格式化文件字节数为易读体积文本。
 *
 * @param bytes 文件字节数
 * @returns 体积描述串
 */
export function formatFileSize(bytes?: null | number | string): string {
  if (bytes === undefined || bytes === null || bytes === '') {
    return '0 B';
  }
  const numeric = typeof bytes === 'number' ? bytes : Number(bytes.trim());
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return '0 B';
  }
  if (numeric < 1024) {
    return `${numeric} B`;
  }
  if (numeric < 1024 * 1024) {
    return `${(numeric / 1024).toFixed(1)} KB`;
  }
  return `${(numeric / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * 复制文本至系统剪贴板（兼容无 Clipboard API 环境）。
 *
 * @param text 待复制文本
 * @returns 复制成功返回 true
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) {
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 剪贴板权限受限时返回 false 由调用方提示手动复制
  }
  return false;
}

function trimToUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function toTimeRangeBounds(value: unknown): {
  createTimeEnd?: string;
  createTimeStart?: string;
} {
  if (!Array.isArray(value) || value.length !== 2) {
    return {};
  }
  return {
    createTimeEnd: trimToUndefined(value[1]),
    createTimeStart: trimToUndefined(value[0]),
  };
}

/** 归一化商户分页检索参数。 */
export function normalizeMerchantSearchQuery(
  values: Record<string, unknown>,
): Omit<PayMerchantPageQuery, 'current' | 'size'> {
  return {
    channelType: trimToUndefined(values.channelType) as
      | PayChannelType
      | undefined,
    merchantCode: trimToUndefined(values.merchantCode),
    merchantName: trimToUndefined(values.merchantName),
    status:
      values.status === 0 || values.status === 1 ? values.status : undefined,
  };
}

/** 归一化支付订单分页检索参数（映射 createTimeRange 至双端时间字段）。 */
export function normalizeOrderSearchQuery(
  values: Record<string, unknown>,
): Omit<PayOrderPageQuery, 'current' | 'size'> {
  const { createTimeEnd, createTimeStart } = toTimeRangeBounds(
    values.createTimeRange,
  );
  return {
    bizOrderNo: trimToUndefined(values.bizOrderNo),
    channelType: trimToUndefined(values.channelType) as
      | PayChannelType
      | undefined,
    createTimeEnd,
    createTimeStart,
    merchantId: trimToUndefined(values.merchantId),
    payOrderNo: trimToUndefined(values.payOrderNo),
    refundStatus: trimToUndefined(values.refundStatus) as
      | PayOrderRefundStatus
      | undefined,
    status: trimToUndefined(values.status) as PayOrderStatus | undefined,
  };
}

/** 归一化退款单分页检索参数（映射 createTimeRange 至双端时间字段）。 */
export function normalizeRefundSearchQuery(
  values: Record<string, unknown>,
): Omit<PayRefundPageQuery, 'current' | 'size'> {
  const { createTimeEnd, createTimeStart } = toTimeRangeBounds(
    values.createTimeRange,
  );
  return {
    channelType: trimToUndefined(values.channelType) as
      | PayChannelType
      | undefined,
    createTimeEnd,
    createTimeStart,
    merchantId: trimToUndefined(values.merchantId),
    outRefundBizNo: trimToUndefined(values.outRefundBizNo),
    payOrderNo: trimToUndefined(values.payOrderNo),
    refundNo: trimToUndefined(values.refundNo),
    status: trimToUndefined(values.status) as PayRefundStatus | undefined,
  };
}

/** 归一化异步通知日志分页检索参数（映射 createTimeRange 至双端时间字段）。 */
export function normalizeNotifyLogSearchQuery(
  values: Record<string, unknown>,
): Omit<PayNotifyLogPageQuery, 'current' | 'size'> {
  const { createTimeEnd, createTimeStart } = toTimeRangeBounds(
    values.createTimeRange,
  );
  return {
    channelType: trimToUndefined(values.channelType) as
      | PayChannelType
      | undefined,
    createTimeEnd,
    createTimeStart,
    merchantId: trimToUndefined(values.merchantId),
    payOrderNo: trimToUndefined(values.payOrderNo),
    processStatus: trimToUndefined(values.processStatus) as
      | PayNotifyProcessStatus
      | undefined,
    verifyStatus: trimToUndefined(values.verifyStatus) as
      | PayNotifyVerifyStatus
      | undefined,
  };
}

/** 归一化日终对账批次分页检索参数。 */
export function normalizeReconcileBatchSearchQuery(
  values: Record<string, unknown>,
): Omit<PayReconcileBatchPageQuery, 'current' | 'size'> {
  return {
    billDate: trimToUndefined(values.billDate),
    channelType: trimToUndefined(values.channelType) as
      | PayChannelType
      | undefined,
    merchantId: trimToUndefined(values.merchantId),
    sourceMode: trimToUndefined(values.sourceMode) as
      | PayReconcileSourceMode
      | undefined,
    status: trimToUndefined(values.status) as
      | PayReconcileBatchStatus
      | undefined,
  };
}
