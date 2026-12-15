import type { Dayjs } from 'dayjs';

import type { LoginLogQuery, LogStatus, OperLogQuery } from '#/api';

import { message } from 'antdv-next';
import dayjs from 'dayjs';

/**
 * 审计日志共享纯逻辑工具：JSON 美化缩进、时间区间快捷预设、查询边界归一化与安全剪贴板复制。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 审计报文格式化结果 */
export interface AuditPayloadFormatResult {
  /** 格式化后展示文本（合法 JSON 执行 2 空格美化缩进，否则保持原串） */
  formatted: string;
  /** 是否为合法 JSON 结构 */
  isJson: boolean;
}

/** 审计时间范围快捷预设结构（适配 `antdv-next` `RangePicker`） */
export interface AuditTimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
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

function readLogStatus(value: unknown): LogStatus | undefined {
  return value === 0 || value === 1 ? value : undefined;
}

/**
 * 构造审计日志时间区间检索快捷选项（今天、最近 7 天、最近 30 天）。
 *
 * @returns 适配 `RangePicker` 的快捷预设数组
 */
export function buildAuditTimePresets(): AuditTimePresetItem[] {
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

/**
 * 归一化操作日志搜索表单值（清理空白并拆分 `operateTimeRange` 为 `beginTime` / `endTime`）。
 *
 * @param formValues 原始表单键值对象
 * @returns 对齐 `OperLogQuery` 的检索参数
 */
export function normalizeOperLogSearchQuery(
  formValues: Record<string, unknown>,
): Omit<OperLogQuery, 'current' | 'size' | 'sorts'> {
  const { beginTime, endTime } = parseTimeRangePair(
    formValues.operateTimeRange,
  );
  const operateType =
    typeof formValues.operateType === 'number' &&
    Number.isFinite(formValues.operateType)
      ? formValues.operateType
      : undefined;

  return {
    beginTime,
    endTime,
    module: readTrimmedString(formValues.module),
    operateType,
    status: readLogStatus(formValues.status),
    traceId: readTrimmedString(formValues.traceId),
    userName: readTrimmedString(formValues.userName),
  };
}

/**
 * 归一化登录日志搜索表单值（清理空白并拆分 `loginTimeRange` 为 `beginTime` / `endTime`）。
 *
 * @param formValues 原始表单键值对象
 * @returns 对齐 `LoginLogQuery` 的检索参数
 */
export function normalizeLoginLogSearchQuery(
  formValues: Record<string, unknown>,
): Omit<LoginLogQuery, 'current' | 'size' | 'sorts'> {
  const { beginTime, endTime } = parseTimeRangePair(formValues.loginTimeRange);

  return {
    beginTime,
    clientIp: readTrimmedString(formValues.clientIp),
    endTime,
    status: readLogStatus(formValues.status),
    traceId: readTrimmedString(formValues.traceId),
    username: readTrimmedString(formValues.username),
  };
}

/**
 * 格式化操作日志请求参数与响应报文，仅对合法 JSON 执行 2 空格缩进美化。
 *
 * @param raw 原始报文字符串
 * @returns 格式化结果；为空或纯空白时 `formatted` 为 `'--'`
 */
export function formatAuditPayload(
  raw?: null | string,
): AuditPayloadFormatResult {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return { formatted: '--', isJson: false };
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return {
        formatted: JSON.stringify(parsed, null, 2),
        isJson: true,
      };
    } catch {
      return { formatted: raw ?? '', isJson: false };
    }
  }
  return { formatted: raw ?? '', isJson: false };
}

/**
 * 格式化操作人与用户 ID 组合展示文案，确保姓名缺失但存在 `userId` 时仍保留 ID。
 *
 * @param userName 操作人名称
 * @param userId 操作人主键 ID
 * @returns 组合文案（如 `张敏 (1001)`、`-- (1001)`），全为空时返回 `'--'`
 */
export function formatAuditOperator(
  userName?: null | string,
  userId?: null | string,
): string {
  const cleanName = userName?.trim() ?? '';
  const cleanId = userId?.trim() ?? '';
  if (!cleanName && !cleanId) {
    return '--';
  }
  const displayName = cleanName || '--';
  return cleanId ? `${displayName} (${cleanId})` : displayName;
}

/**
 * 格式化浏览器与操作系统组合展示字符串。
 *
 * @param browser 浏览器名称
 * @param os 操作系统名称
 * @returns 组合文案；均为空时返回 `'--'`
 */
export function formatAuditClientEnv(
  browser?: null | string,
  os?: null | string,
): string {
  const parts = [browser?.trim(), os?.trim()].filter((val): val is string =>
    Boolean(val),
  );
  return parts.length > 0 ? parts.join(' / ') : '--';
}

/**
 * 复制追踪标识或脱敏报文到系统剪贴板。
 *
 * @param text 待复制文本
 * @param label 提示文案前缀（如 `TraceId` 或 `请求参数`）
 */
export async function copyAuditText(
  text?: null | string,
  label = '内容',
): Promise<void> {
  const value = text?.trim() ?? '';
  if (!value) {
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      message.success(`已复制${label}`);
      return;
    }
  } catch {
    // 浏览器未授权剪贴板时回落警告提示，不抛出未捕获 Promise
  }
  message.warning('当前环境不支持自动写入剪贴板，请手动复制');
}

/**
 * 从 Vue Router 查询参数中提取并清洗单值追踪号 `traceId`（多值时仅取首项，空白串视为未提供）。
 *
 * @param raw `route.query.traceId` 原始值
 * @returns 去首尾空白后的非空追踪号；无效或为空时返回 undefined
 */
export function extractRouteTraceId(raw: unknown): string | undefined {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate !== 'string') {
    return undefined;
  }
  const trimmed = candidate.trim();
  return trimmed || undefined;
}
