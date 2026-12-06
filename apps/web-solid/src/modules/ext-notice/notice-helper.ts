import type { Dayjs } from 'dayjs';

import type {
  ExtNoticeQuery,
  ExtNoticeVO,
  NoticeInboxQuery,
  NoticeLevel,
  NoticeSseEnvelopeVO,
  NoticeStatus,
  NoticeTargetType,
  NoticeType,
} from './api/notice';

import dayjs from 'dayjs';

/**
 * VBen 通知公告与站内信扩展共享常量、防外链路由校验、状态机判断与增量 SSE 帧解析工具。
 *
 * @author Ateng
 * @since 2026-12-05
 */

/** 单次批量删除最大允许勾选数量 */
export const MAX_BATCH_DELETE_COUNT = 50;

/** 顶栏铃铛抽屉展示的最近通知数量上限 */
export const RECENT_INBOX_LIMIT = 8;

/** 通知 SSE 实时通道相对路径 */
export const NOTICE_SSE_STREAM_PATH = '/admin/ext/notice/stream';

/** 未启用实时或断线降级时的未读计数轮询周期（60s） */
export const NOTICE_POLL_INTERVAL_MS = 60_000;

/** 通知实时通道未启用或无权访问业务错误码 */
export const NOTICE_REALTIME_FORBIDDEN_CODE = 111_009;

/** 站内跳转路由最大长度 */
export const MAX_BIZ_URL_LENGTH = 255;

export type NoticeBadgeColor =
  | 'blue'
  | 'cyan'
  | 'default'
  | 'error'
  | 'geekblue'
  | 'orange'
  | 'processing'
  | 'purple'
  | 'red'
  | 'success'
  | 'warning';

export interface NoticeEnumMeta {
  color: NoticeBadgeColor;
  label: string;
}

const NOTICE_TYPE_META: Record<NoticeType, NoticeEnumMeta> = {
  ANNOUNCEMENT: { color: 'blue', label: '公告' },
  MESSAGE: { color: 'cyan', label: '站内信' },
};

const NOTICE_LEVEL_META: Record<NoticeLevel, NoticeEnumMeta> = {
  IMPORTANT: { color: 'orange', label: '重要' },
  NORMAL: { color: 'default', label: '普通' },
  URGENT: { color: 'red', label: '紧急' },
};

const NOTICE_STATUS_META: Record<NoticeStatus, NoticeEnumMeta> = {
  DRAFT: { color: 'default', label: '草稿' },
  PUBLISHED: { color: 'success', label: '已发布' },
  REVOKED: { color: 'error', label: '已撤回' },
  SCHEDULED: { color: 'warning', label: '待发布' },
};

const NOTICE_TARGET_TYPE_META: Record<NoticeTargetType, NoticeEnumMeta> = {
  ALL: { color: 'geekblue', label: '全员' },
  DEPT: { color: 'cyan', label: '指定部门' },
  ROLE: { color: 'purple', label: '指定角色' },
  USER: { color: 'default', label: '指定人员' },
};

export interface NoticeTimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
}

export interface BizUrlValidationResult {
  message?: string;
  normalized: null | string;
  valid: boolean;
}

export interface ParsedSseEvent {
  data: string;
  event: string;
}

const ASCII_CONTROL_MAX = 31;
const ASCII_DEL_CODE = 127;

function hasWhitespaceOrControlChar(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.codePointAt(index) ?? 0;
    const ch = value[index] ?? '';
    if (code <= ASCII_CONTROL_MAX || code === ASCII_DEL_CODE || /\s/.test(ch)) {
      return true;
    }
  }
  return false;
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

function readTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

/**
 * 校验并归一化站内跳转路径（与后端同源约束）：
 * 仅允许单斜杠开头的站内相对路由，禁止外链协议头、双斜杠、路径穿越、查询串、片段或控制空白符。
 */
export function validateNoticeBizUrl(
  rawBizUrl?: null | string,
): BizUrlValidationResult {
  const trimmed = typeof rawBizUrl === 'string' ? rawBizUrl.trim() : '';
  if (!trimmed) {
    return { normalized: null, valid: true };
  }
  if (trimmed.length > MAX_BIZ_URL_LENGTH) {
    return {
      message: `站内跳转路径长度不能超过 ${MAX_BIZ_URL_LENGTH} 个字符`,
      normalized: null,
      valid: false,
    };
  }
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('?') ||
    trimmed.includes(':') ||
    trimmed.includes('#') ||
    hasWhitespaceOrControlChar(trimmed)
  ) {
    return {
      message:
        '仅允许以单斜杠开头的合法站内路由（如 /system/user），禁止外链、参数或特殊符号',
      normalized: null,
      valid: false,
    };
  }
  return { normalized: trimmed, valid: true };
}

/**
 * 判断通知是否携带安全可跳转的站内相对路由。
 */
export function canNavigateNoticeBizUrl(
  bizUrl?: null | string,
): bizUrl is string {
  const result = validateNoticeBizUrl(bizUrl);
  return result.valid && Boolean(result.normalized);
}

/**
 * 解析兼容 Jackson Long 字符串的计数值。
 */
export function resolveNoticeCount(
  value?: null | number | string,
): null | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : null;
  }
  return null;
}

/**
 * 格式化管理端列表已读统计展示文案。
 */
export function formatNoticeReadSummary(
  row: Pick<
    ExtNoticeVO,
    'readCount' | 'snapshotRecipientCount' | 'status' | 'targetType'
  >,
): string {
  if (row.status === 'DRAFT' || row.status === 'SCHEDULED') {
    return '--';
  }
  const readCount = resolveNoticeCount(row.readCount) ?? 0;
  if (row.targetType === 'ALL') {
    return `${readCount} (全员)`;
  }
  const snapshot = resolveNoticeCount(row.snapshotRecipientCount) ?? 0;
  return `${readCount} / ${snapshot}`;
}

export function canEditNotice(status?: null | string): boolean {
  return status === 'DRAFT' || status === 'SCHEDULED';
}

export function canPublishNotice(status?: null | string): boolean {
  return status === 'DRAFT';
}

export function canCancelScheduleNotice(status?: null | string): boolean {
  return status === 'SCHEDULED';
}

export function canRevokeNotice(status?: null | string): boolean {
  return status === 'PUBLISHED';
}

export function canDeleteNotice(status?: null | string): boolean {
  return status === 'DRAFT' || status === 'REVOKED';
}

export function canViewReceiptsNotice(status?: null | string): boolean {
  return status === 'PUBLISHED' || status === 'REVOKED';
}

export function resolveNoticeTypeMeta(code?: null | string): NoticeEnumMeta {
  const key = (code ?? '').trim().toUpperCase() as NoticeType;
  return NOTICE_TYPE_META[key] ?? { color: 'default', label: code || '--' };
}

export function resolveNoticeLevelMeta(code?: null | string): NoticeEnumMeta {
  const key = (code ?? '').trim().toUpperCase() as NoticeLevel;
  return NOTICE_LEVEL_META[key] ?? { color: 'default', label: code || '--' };
}

export function resolveNoticeStatusMeta(code?: null | string): NoticeEnumMeta {
  const key = (code ?? '').trim().toUpperCase() as NoticeStatus;
  return NOTICE_STATUS_META[key] ?? { color: 'default', label: code || '--' };
}

export function resolveNoticeTargetTypeMeta(
  code?: null | string,
): NoticeEnumMeta {
  const key = (code ?? '').trim().toUpperCase() as NoticeTargetType;
  return (
    NOTICE_TARGET_TYPE_META[key] ?? { color: 'default', label: code || '--' }
  );
}

/**
 * 校验本地选择的定时发布时间是否严格晚于当前时刻。
 */
export function isFutureScheduleTime(
  rawTime?: null | string,
  nowMs = Date.now(),
): boolean {
  const trimmed = rawTime?.trim();
  if (!trimmed) {
    return false;
  }
  const normalized = trimmed.includes('T')
    ? trimmed
    : trimmed.replace(' ', 'T');
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) && timestamp > nowMs;
}

/**
 * 构造创建时间区间检索快捷预设项。
 */
export function buildNoticeTimePresets(): NoticeTimePresetItem[] {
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
 * 归一化管理列表检索表单参数（拆解 `createTimeRange` 为 `beginTime`/`endTime`）。
 */
export function normalizeNoticeSearchQuery(
  formValues: Record<string, unknown>,
): Omit<ExtNoticeQuery, 'current' | 'size' | 'sorts'> {
  const rawRange = formValues.createTimeRange;
  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (Array.isArray(rawRange) && rawRange.length === 2) {
    beginTime = formatRangeBoundary(rawRange[0]);
    endTime = formatRangeBoundary(rawRange[1]);
  }

  return {
    beginTime,
    endTime,
    level: readTrimmedString(formValues.level) as NoticeLevel | undefined,
    noticeType: readTrimmedString(formValues.noticeType) as
      | NoticeType
      | undefined,
    status: readTrimmedString(formValues.status) as NoticeStatus | undefined,
    targetType: readTrimmedString(formValues.targetType) as
      | NoticeTargetType
      | undefined,
    title: readTrimmedString(formValues.title),
  };
}

/**
 * 归一化个人收件箱检索表单参数。
 */
export function normalizeInboxSearchQuery(
  formValues: Record<string, unknown>,
): Omit<NoticeInboxQuery, 'current' | 'size' | 'sorts'> {
  const rawRead = formValues.isRead;
  let isRead: 0 | 1 | undefined;
  if (rawRead === 0 || rawRead === '0') {
    isRead = 0;
  } else if (rawRead === 1 || rawRead === '1') {
    isRead = 1;
  }

  return {
    isRead,
    level: readTrimmedString(formValues.level) as NoticeLevel | undefined,
    noticeType: readTrimmedString(formValues.noticeType) as
      | NoticeType
      | undefined,
    title: readTrimmedString(formValues.title),
  };
}

/**
 * 解析 `event: notice` 的 JSON 载荷为轻量通知信封对象。
 */
export function parseNoticeSseEnvelope(
  rawData: string,
): NoticeSseEnvelopeVO | null {
  const trimmed = rawData.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed) as null | Partial<NoticeSseEnvelopeVO>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const noticeId =
      typeof parsed.noticeId === 'string' ? parsed.noticeId.trim() : '';
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : '';
    if (!noticeId || !title) {
      return null;
    }
    return {
      bizUrl: typeof parsed.bizUrl === 'string' ? parsed.bizUrl : null,
      level:
        parsed.level === 'IMPORTANT' || parsed.level === 'URGENT'
          ? parsed.level
          : 'NORMAL',
      noticeId,
      noticeType:
        parsed.noticeType === 'ANNOUNCEMENT' ? 'ANNOUNCEMENT' : 'MESSAGE',
      publishTime:
        typeof parsed.publishTime === 'string' ? parsed.publishTime : null,
      title,
    };
  } catch {
    return null;
  }
}

/**
 * 创建增量 SSE 文本帧解析器，自动忽略 `:keepalive` 注释行并兼容 `\r\n`/`\n` 分隔符。
 */
export function createSseFrameParser(onEvent: (event: ParsedSseEvent) => void) {
  let buffer = '';
  let currentEvent = 'message';
  let dataLines: string[] = [];

  function dispatchPending(): void {
    if (dataLines.length === 0) {
      currentEvent = 'message';
      return;
    }
    onEvent({
      data: dataLines.join('\n'),
      event: currentEvent,
    });
    currentEvent = 'message';
    dataLines = [];
  }

  function processLine(rawLine: string): void {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      dispatchPending();
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    const colonIndex = line.indexOf(':');
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

    if (field === 'event') {
      currentEvent = value.trim() || 'message';
    } else if (field === 'data') {
      dataLines.push(value);
    }
  }

  return {
    feed(chunk: string): void {
      buffer += chunk;
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        processLine(line);
        newlineIndex = buffer.indexOf('\n');
      }
    },
    flush(): void {
      if (buffer.length > 0) {
        processLine(buffer);
        buffer = '';
      }
      dispatchPending();
    },
  };
}
