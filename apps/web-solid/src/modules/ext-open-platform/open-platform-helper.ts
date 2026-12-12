import type { Dayjs } from 'dayjs';

import type {
  GracePeriodHours,
  OpenAppStatus,
  OpenCallLogPageQuery,
  OpenPlatformScopeDefinition,
  OpenWebhookDeliveryStatus,
  OpenWebhookEventDefinition,
  OpenWebhookLogPageQuery,
  OpenWebhookLogVO,
  OpenWebhookStatus,
} from './api/open-platform';

import { message } from 'antdv-next';
import dayjs from 'dayjs';

/**
 * VBen 开放平台管理台权限码、标签配色映射、宽限剩余计算、保留头校验与搜索边界归一化辅助函数。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/** 开放平台菜单按钮权限码（对齐服务端 sys_menu 55001 ~ 55007） */
export const OPEN_PLATFORM_PERMS = {
  CREATE: 'ext:open-platform:create',
  DELETE: 'ext:open-platform:delete',
  LIST: 'ext:open-platform:list',
  LOG: 'ext:open-platform:log',
  ROTATE_SECRET: 'ext:open-platform:rotate-secret',
  UPDATE: 'ext:open-platform:update',
  WEBHOOK: 'ext:open-platform:webhook',
} as const;

export const DEFAULT_RATE_LIMIT_PER_MINUTE = 600;
export const DEFAULT_WEBHOOK_TIMEOUT_MS = 5000;
export const MIN_WEBHOOK_TIMEOUT_MS = 1000;
export const MAX_WEBHOOK_TIMEOUT_MS = 30_000;
export const DEFAULT_WEBHOOK_MAX_RETRIES = 5;
export const MAX_CUSTOM_HEADER_COUNT = 20;

export interface SelectOption<T> {
  hint?: string;
  label: string;
  value: T;
}

export type AntTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

export interface TagVisualMeta {
  color: AntTagColor;
  label: string;
}

export interface TimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
}

export const GRACE_PERIOD_OPTIONS: readonly SelectOption<GracePeriodHours>[] = [
  {
    hint: '不保留副密钥，在线对接方会立即切失败',
    label: '0 小时（立即作废旧密钥）',
    value: 0,
  },
  { label: '1 小时', value: 1 },
  { label: '6 小时', value: 6 },
  { label: '24 小时（推荐默认）', value: 24 },
  { label: '72 小时', value: 72 },
];

export const APP_STATUS_OPTIONS: readonly SelectOption<OpenAppStatus>[] = [
  { label: '正常', value: 0 },
  { label: '停用', value: 1 },
];

export const WEBHOOK_STATUS_OPTIONS: readonly SelectOption<OpenWebhookStatus>[] =
  [
    { label: '正常启用', value: 'ACTIVE' },
    { label: '已停用', value: 'DISABLED' },
    { label: '已熔断', value: 'CIRCUIT_OPEN' },
  ];

export const WEBHOOK_DELIVERY_STATUS_OPTIONS: readonly SelectOption<OpenWebhookDeliveryStatus>[] =
  [
    { label: '投递成功', value: 'SUCCESS' },
    { label: '待退避重试', value: 'PENDING_RETRY' },
    { label: '重试投递中', value: 'RETRYING' },
    { label: '死信', value: 'DEAD_LETTER' },
  ];

export const WEBHOOK_LOG_TYPE_OPTIONS: readonly SelectOption<0 | 1>[] = [
  { label: '正式', value: 0 },
  { label: '测试', value: 1 },
];

export const HTTP_METHOD_OPTIONS: readonly string[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
];

/** 禁止用户通过 customHeaders 注入的协议保留头及内部穿透头（全小写） */
export const RESERVED_WEBHOOK_HEADER_NAMES = new Set<string>([
  'authorization',
  'connection',
  'content-length',
  'content-type',
  'cookie',
  'host',
  'proxy-authorization',
  'same-token',
  'satoken-admin',
  'transfer-encoding',
  'user-agent',
  'x-app-key',
  'x-forwarded-for',
  'x-nonce',
  'x-real-ip',
  'x-signature',
  'x-tenant-id',
  'x-timestamp',
  'x-webhook-delivery-id',
  'x-webhook-id',
  'x-webhook-signature',
  'x-webhook-timestamp',
]);

export const RESERVED_WEBHOOK_HEADER_PREFIXES = ['x-webhook-'] as const;

const HEADER_NAME_PATTERN = /^[!#$%&'*+\-.^_`|~0-9A-Z]+$/i;

function hasControlChar(value: string): boolean {
  return value.includes('\r') || value.includes('\n') || value.includes('\0');
}

/**
 * 解析开放应用状态标签样式。
 *
 * @param status 应用状态（0 正常，1 停用）
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveAppStatusMeta(status?: null | number): TagVisualMeta {
  if (status === 1) {
    return { color: 'default', label: '停用' };
  }
  return { color: 'success', label: '正常' };
}

/**
 * 解析出站 Webhook 端点状态标签样式（熔断态显式拼接跳过计数）。
 *
 * @param status       端点运行状态
 * @param skippedCount 熔断期静默跳过计数
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveWebhookStatusMeta(
  status?: null | string,
  skippedCount = 0,
): TagVisualMeta {
  if (status === 'CIRCUIT_OPEN') {
    const safeSkipped = Number.isFinite(skippedCount)
      ? Math.max(0, Math.trunc(skippedCount))
      : 0;
    return {
      color: 'error',
      label: `已熔断 (跳过 ${safeSkipped} 次)`,
    };
  }
  if (status === 'DISABLED') {
    return { color: 'default', label: '已停用' };
  }
  return { color: 'success', label: '正常' };
}

/**
 * 解析 Webhook 投递台账状态标签样式。
 *
 * @param status 投递终态或中间态
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveDeliveryStatusMeta(
  status?: null | string,
): TagVisualMeta {
  switch (status) {
    case 'PENDING_RETRY': {
      return { color: 'warning', label: '待退避重试' };
    }
    case 'RETRYING': {
      return { color: 'processing', label: '重试投递中' };
    }
    case 'SUCCESS': {
      return { color: 'success', label: '投递成功' };
    }
    default: {
      return { color: 'error', label: '死信' };
    }
  }
}

/**
 * 根据 HTTP 响应状态码映射 Tag 语义色。
 *
 * @param code HTTP 状态码
 * @returns antdv-next Tag color
 */
export function resolveHttpStatusTagColor(code?: null | number): AntTagColor {
  if (typeof code !== 'number' || !Number.isFinite(code) || code <= 0) {
    return 'default';
  }
  if (code >= 200 && code < 300) {
    return 'success';
  }
  if (code >= 400 && code < 500) {
    return 'warning';
  }
  if (code >= 500) {
    return 'error';
  }
  return 'default';
}

/**
 * 根据开放平台业务错误码映射 Tag 语义色。
 *
 * @param bizCode 业务结果码
 * @returns antdv-next Tag color
 */
export function resolveBizCodeTagColor(bizCode?: null | number): AntTagColor {
  if (
    typeof bizCode !== 'number' ||
    !Number.isFinite(bizCode) ||
    bizCode <= 0
  ) {
    return 'default';
  }
  return bizCode === 200 ? 'success' : 'error';
}

/**
 * 判断出站 Webhook 投递台账记录是否允许管理员执行不可变重放。
 * 仅允许正式投递（isTest !== 1）且非 SUCCESS、非 RETRYING 状态触发重放。
 *
 * @param row 投递台账摘要
 * @returns 允许重放返回 true
 */
export function canReplayWebhookLog(
  row?: null | Pick<OpenWebhookLogVO, 'deliveryStatus' | 'isTest'>,
): boolean {
  if (!row) {
    return false;
  }
  return (
    row.isTest !== 1 &&
    row.deliveryStatus !== 'SUCCESS' &&
    row.deliveryStatus !== 'RETRYING'
  );
}

/**
 * 计算副密钥宽限期剩余可读时长文案。
 *
 * @param expireTime 过期时间字符串（yyyy-MM-dd HH:mm:ss）
 * @param nowMs      基准时间戳（默认当前系统时间）
 * @returns 人类可读的剩余时长摘要
 */
export function formatSecondaryGraceRemaining(
  expireTime?: null | string,
  nowMs = Date.now(),
): string {
  const raw = expireTime?.trim();
  if (!raw) {
    return '宽限中';
  }
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const expireMs = Date.parse(normalized);
  if (!Number.isFinite(expireMs)) {
    return '宽限中';
  }
  const diffMs = expireMs - nowMs;
  if (diffMs <= 0) {
    return '已过期';
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    return '不足 1 分钟';
  }
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return hours > 0 ? `剩余 ${days} 天 ${hours} 小时` : `剩余 ${days} 天`;
  }
  if (hours > 0) {
    return minutes > 0
      ? `剩余 ${hours} 小时 ${minutes} 分钟`
      : `剩余 ${hours} 小时`;
  }
  return `剩余 ${minutes} 分钟`;
}

/**
 * 格式化毫秒耗时为易读文本。
 *
 * @param durationMs 耗时毫秒数
 * @returns 格式化文本或 '--'
 */
export function formatDurationMs(durationMs?: null | number): string {
  if (
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return '--';
  }
  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }
  return `${(durationMs / 1000).toFixed(2)} s`;
}

/**
 * 安全美化 JSON 字符串（仅用于纯文本 `<pre>` 渲染，解析失败原样返回）。
 *
 * @param raw 原始 JSON 字符串
 * @returns 格式化 JSON 文本
 */
export function formatJsonPretty(raw?: null | string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return raw ?? '';
  }
}

/**
 * 按业务分组归类服务端返回的 Scope 目录。
 *
 * @param scopes 原始 Scope 目录列表
 * @returns 按组聚合的有序清单
 */
export function groupScopesByCategory(
  scopes: readonly OpenPlatformScopeDefinition[],
): Array<{ group: string; items: OpenPlatformScopeDefinition[] }> {
  const map = new Map<string, OpenPlatformScopeDefinition[]>();
  for (const item of scopes) {
    const groupName = item.group?.trim() || '其他能力';
    const bucket = map.get(groupName);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(groupName, [item]);
    }
  }
  return Array.from(map.entries(), ([group, items]) => ({ group, items }));
}

/**
 * 按业务分组归类服务端返回的 Webhook 事件目录。
 *
 * @param events 原始事件目录列表
 * @returns 按组聚合的有序清单
 */
export function groupEventsByCategory(
  events: readonly OpenWebhookEventDefinition[],
): Array<{ group: string; items: OpenWebhookEventDefinition[] }> {
  const map = new Map<string, OpenWebhookEventDefinition[]>();
  for (const item of events) {
    const groupName = item.group?.trim() || '其他事件';
    const bucket = map.get(groupName);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(groupName, [item]);
    }
  }
  return Array.from(map.entries(), ([group, items]) => ({ group, items }));
}

export interface CustomHeaderRow {
  key: string;
  value: string;
}

export interface CustomHeaderValidationResult {
  headers?: Record<string, string>;
  message?: string;
  valid: boolean;
}

/**
 * 校验并归一化表单中的自定义出站请求头键值对，阻止注入系统保留头或换行控制字符。
 *
 * @param entries 键值对表单行集合
 * @returns 校验结果及安全请求头映射
 */
export function validateCustomHeaderEntries(
  entries: readonly CustomHeaderRow[],
): CustomHeaderValidationResult {
  const headers: Record<string, string> = {};
  const seenLowerKeys = new Set<string>();
  let count = 0;

  for (const entry of entries) {
    const rawKey = entry.key.trim();
    const rawValue = entry.value.trim();
    if (!rawKey && !rawValue) {
      continue;
    }
    if (!rawKey || !rawValue) {
      return {
        message: '自定义请求头的键名与键值均不能为空',
        valid: false,
      };
    }
    if (hasControlChar(rawKey) || hasControlChar(rawValue)) {
      return {
        message: `请求头 ${rawKey} 不能包含换行或空字符`,
        valid: false,
      };
    }
    if (!HEADER_NAME_PATTERN.test(rawKey)) {
      return {
        message: `请求头名称 ${rawKey} 格式不合法`,
        valid: false,
      };
    }
    const lowerKey = rawKey.toLowerCase();
    if (
      RESERVED_WEBHOOK_HEADER_NAMES.has(lowerKey) ||
      RESERVED_WEBHOOK_HEADER_PREFIXES.some((prefix) =>
        lowerKey.startsWith(prefix),
      )
    ) {
      return {
        message: `禁止覆盖系统保留或签名请求头：${rawKey}`,
        valid: false,
      };
    }
    if (seenLowerKeys.has(lowerKey)) {
      return {
        message: `存在重复的自定义请求头：${rawKey}`,
        valid: false,
      };
    }
    seenLowerKeys.add(lowerKey);
    count += 1;
    if (count > MAX_CUSTOM_HEADER_COUNT) {
      return {
        message: `自定义请求头数量不能超过 ${MAX_CUSTOM_HEADER_COUNT} 个`,
        valid: false,
      };
    }
    headers[rawKey] = rawValue;
  }

  return { headers, valid: true };
}

/**
 * 将对象格式自定义请求头转换为表单可编辑键值对数组。
 *
 * @param headers 请求头对象
 * @returns 键值对数组
 */
export function toCustomHeaderRows(
  headers?: null | Record<string, string>,
): CustomHeaderRow[] {
  if (!headers || typeof headers !== 'object') {
    return [];
  }
  return Object.entries(headers).map(([key, value]) => ({
    key,
    value: value ?? '',
  }));
}

/**
 * 构造日志时间区间检索快捷预设（今天、最近 7 天、最近 30 天）。
 *
 * @returns 适配 antdv-next RangePicker 的快捷预设列表
 */
export function buildOpenPlatformTimePresets(): TimePresetItem[] {
  const createRange = (daysBack: number): [Dayjs, Dayjs] => [
    dayjs().subtract(daysBack, 'day').startOf('day'),
    dayjs().endOf('day'),
  ];

  return [
    { label: '今天', value: () => createRange(0) },
    { label: '最近 7 天', value: () => createRange(6) },
    { label: '最近 30 天', value: () => createRange(29) },
  ];
}

function formatRangeBoundary(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { format?: (fmt: string) => string }).format === 'function'
  ) {
    return (value as { format: (fmt: string) => string }).format(
      'YYYY-MM-DD HH:mm:ss',
    );
  }
  return undefined;
}

function parseTimeRangePair(rawRange: unknown): {
  beginTime?: string;
  endTime?: string;
} {
  if (!Array.isArray(rawRange) || rawRange.length !== 2) {
    return {};
  }
  return {
    beginTime: formatRangeBoundary(rawRange[0]),
    endTime: formatRangeBoundary(rawRange[1]),
  };
}

function readTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readPositiveInteger(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value > 0 ? value : undefined;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  return undefined;
}

/**
 * 归一化 API 调用日志筛选表单值，拆分 timeRange 为 beginTime / endTime 并清洗整数码字段。
 *
 * @param formValues 表单键值映射
 * @returns 对齐 OpenCallLogPageQuery 的查询筛选参数
 */
export function normalizeCallLogSearchQuery(
  formValues: Record<string, unknown>,
): Omit<OpenCallLogPageQuery, 'current' | 'size' | 'sorts'> {
  const { beginTime, endTime } = parseTimeRangePair(formValues.timeRange);
  return {
    appId: readTrimmedString(formValues.appId),
    appKey: readTrimmedString(formValues.appKey),
    beginTime,
    bizCode: readPositiveInteger(formValues.bizCode),
    endTime,
    httpMethod: readTrimmedString(formValues.httpMethod),
    httpStatus: readPositiveInteger(formValues.httpStatus),
  };
}

/**
 * 归一化 Webhook 投递日志筛选表单值，拆分 timeRange 为 beginTime / endTime。
 *
 * @param formValues 表单键值映射
 * @returns 对齐 OpenWebhookLogPageQuery 的查询筛选参数
 */
export function normalizeWebhookLogSearchQuery(
  formValues: Record<string, unknown>,
): Omit<OpenWebhookLogPageQuery, 'current' | 'size' | 'sorts'> {
  const { beginTime, endTime } = parseTimeRangePair(formValues.timeRange);
  const rawIsTest = formValues.isTest;
  const isTest = rawIsTest === 0 || rawIsTest === 1 ? rawIsTest : undefined;
  return {
    beginTime,
    deliveryStatus: readTrimmedString(
      formValues.deliveryStatus,
    ) as OpenWebhookLogPageQuery['deliveryStatus'],
    endTime,
    eventId: readTrimmedString(formValues.eventId),
    eventType: readTrimmedString(formValues.eventType),
    isTest,
  };
}

/**
 * 安全写入剪贴板并弹出一致的 antdv-next 消息反馈。
 *
 * @param text           待复制纯文本
 * @param successMessage 成功提示文案
 * @returns 写入成功返回 true，不支持或失败返回 false
 */
export async function copyPlainText(
  text: string,
  successMessage: string,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(trimmed);
      message.success(successMessage);
      return true;
    }
    message.warning('当前浏览器环境不支持自动复制，请手动选择复制');
    return false;
  } catch {
    message.warning('剪贴板写入被拒绝，请手动选择复制');
    return false;
  }
}
