import type { AuditDiffItemVO, AuditDiffPageQuery } from './api/audit-diff';

import { formatAuditOperator } from '#/views/system/log/log-helper';

/**
 * VBen 端数据变更审计扩展纯逻辑辅助与零外部自研组件库字段对比组件契约类型定义。
 * 严格遵循「服务端出参归并与脱敏、前端零重复分组/重脱敏」契约，仅做对称结构化字段对比适配。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 数据变更审计扩展权限与关联操作日志权限标识 */
export const AUDIT_DIFF_PERMS = {
  LIST: 'ext:audit-diff:list',
  OPER_LOG_LIST: 'system:oper-log:list',
} as const;

/** 结构化字段 Diff 展示变更动作字面量（与自研端 U34 1:1 对称） */
export type FieldDiffChangeType =
  | 'ADDED'
  | 'REDACTED'
  | 'REMOVED'
  | 'UNCHANGED'
  | 'UPDATED';

/** 结构化字段 Diff 表格布局模式 */
export type FieldDiffLayout = 'inline' | 'split';

/** 长文本查看模式 */
export type FieldDiffExpandMode = 'dialog' | 'inline';

/** 变更动作标签语义 */
export type FieldDiffTagType =
  | 'danger'
  | 'info'
  | 'primary'
  | 'redacted'
  | 'success'
  | 'warning';

/** 变更动作元信息描述 */
export interface FieldDiffActionMeta {
  label: string;
  tagType: FieldDiffTagType;
}

/** 1:1 对称字段对比单行模型 */
export interface FieldDiffItem {
  addedItems?: readonly string[];
  changeType: FieldDiffChangeType;
  description?: string;
  fieldLabel?: string;
  fieldName: string;
  masked?: boolean;
  newDisplayValue?: null | string;
  newRawValue?: unknown;
  oldDisplayValue?: null | string;
  oldRawValue?: unknown;
  removedItems?: readonly string[];
  truncated?: boolean;
}

/** 字段级变更汇总统计 */
export interface FieldDiffSummaryStats {
  added: number;
  changed: number;
  redacted: number;
  removed: number;
  total: number;
  unchanged: number;
  updated: number;
}

/** 集合字段展示芯片 */
export interface FieldDiffChip {
  kind: 'added' | 'removed';
  label: string;
}

/** 归一化后的字段对比行内部模型 */
export interface NormalizedFieldDiffRow {
  addedItems: string[];
  changeType: FieldDiffChangeType;
  description: string;
  fieldLabel: string;
  fieldName: string;
  isChanged: boolean;
  isMasked: boolean;
  isRedacted: boolean;
  newCopyText: string;
  newDisplayText: string;
  oldCopyText: string;
  oldDisplayText: string;
  raw: FieldDiffItem;
  removedItems: string[];
  rowKey: string;
  showSubtitle: boolean;
  truncated: boolean;
}

const DEFAULT_ACTION_MAP: Record<FieldDiffChangeType, FieldDiffActionMeta> = {
  ADDED: { label: '新增', tagType: 'success' },
  REDACTED: { label: '已脱敏保护', tagType: 'redacted' },
  REMOVED: { label: '移除', tagType: 'danger' },
  UNCHANGED: { label: '未变更', tagType: 'info' },
  UPDATED: { label: '修改', tagType: 'primary' },
};

function readTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readRangeBoundary(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return readTrimmedString(value);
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

function serializeRawText(raw: unknown): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  if (typeof raw === 'string') {
    return raw;
  }
  if (typeof raw === 'number' || typeof raw === 'boolean') {
    return String(raw);
  }
  try {
    return JSON.stringify(raw, null, 2) ?? '';
  } catch {
    return '';
  }
}

function resolveCopyText(
  rawValue: unknown,
  displayText: string,
  chips: readonly string[],
): string {
  if (rawValue !== null && rawValue !== undefined) {
    const rawText = serializeRawText(rawValue);
    if (rawText !== '') {
      return rawText;
    }
  }
  if (displayText !== '') {
    return displayText;
  }
  return chips.length > 0 ? chips.join(', ') : '';
}

function normalizeDisplayString(value: null | string | undefined): string {
  return typeof value === 'string' ? value : '';
}

function normalizeStringList(items?: readonly string[]): string[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  return items
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function resolveMappedChangeType(
  item: AuditDiffItemVO,
  isStrictRedacted: boolean,
): FieldDiffChangeType {
  if (isStrictRedacted) {
    return 'REDACTED';
  }
  if (item.changeType === 'ADDED') {
    return 'ADDED';
  }
  if (item.changeType === 'REMOVED') {
    return 'REMOVED';
  }
  return 'UPDATED';
}

/**
 * 将单条后端 `AuditDiffItemVO` 薄映射为对称 `FieldDiffItem`。
 *
 * @param item 后端返回的字段变更明细条目
 * @returns 结构化字段对比条目
 */
export function mapAuditDiffItemToFieldDiff(
  item: AuditDiffItemVO,
): FieldDiffItem {
  const isStrictRedacted =
    item.protectionMode === 'ENCRYPTED' || item.protectionMode === 'REDACTED';
  const isProtected =
    Boolean(item.masked) ||
    item.protectionMode === 'MASKED' ||
    isStrictRedacted;

  const fieldName =
    item.fieldName?.trim() || item.fieldPath?.trim() || 'unknown';
  const fieldLabel = item.fieldLabel?.trim() || undefined;

  return {
    addedItems: Array.isArray(item.addedItems)
      ? [...item.addedItems]
      : undefined,
    changeType: resolveMappedChangeType(item, isStrictRedacted),
    fieldLabel,
    fieldName,
    masked: isProtected,
    newDisplayValue: item.newDisplayValue ?? undefined,
    newRawValue: isProtected ? undefined : (item.newRawValue ?? undefined),
    oldDisplayValue: item.oldDisplayValue ?? undefined,
    oldRawValue: isProtected ? undefined : (item.oldRawValue ?? undefined),
    removedItems: Array.isArray(item.removedItems)
      ? [...item.removedItems]
      : undefined,
    truncated: Boolean(item.truncated),
  };
}

/**
 * 批量将后端字段对比明细映射为 `FieldDiffItem[]`（空安全）。
 *
 * @param items 后端返回的字段对比明细列表
 * @returns 映射后的对比条目数组
 */
export function mapAuditDiffItemsToFieldDiff(
  items?: null | readonly AuditDiffItemVO[],
): FieldDiffItem[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  return items.map((item) => mapAuditDiffItemToFieldDiff(item));
}

/**
 * 归一化 `FieldDiffItem[]` 为渲染行模型（带防重行键、复制串计算与受保护脱敏兜底）。
 *
 * @param items 原始对比条目列表
 * @returns 归一化行数组
 */
export function normalizeFieldDiffRows(
  items: readonly FieldDiffItem[],
): NormalizedFieldDiffRow[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const seenKeys = new Set<string>();
  const rows: NormalizedFieldDiffRow[] = [];

  for (const [index, item] of items.entries()) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const rawName =
      typeof item.fieldName === 'string' ? item.fieldName.trim() : '';
    const fieldName = rawName || `field_${index}`;
    const rawLabel =
      typeof item.fieldLabel === 'string' ? item.fieldLabel.trim() : '';
    const fieldLabel = rawLabel || fieldName;
    const showSubtitle = Boolean(rawLabel && rawName && rawLabel !== rawName);
    const rowKey = seenKeys.has(fieldName)
      ? `${fieldName}__${index}`
      : fieldName;
    seenKeys.add(rowKey);

    const changeType = item.changeType;
    const isRedacted = changeType === 'REDACTED';
    const isMasked = Boolean(item.masked) || isRedacted;
    const addedItems = normalizeStringList(item.addedItems);
    const removedItems = normalizeStringList(item.removedItems);
    const oldDisplayText = normalizeDisplayString(item.oldDisplayValue);
    const newDisplayText = normalizeDisplayString(item.newDisplayValue);

    const oldCopyText = isMasked
      ? ''
      : resolveCopyText(item.oldRawValue, oldDisplayText, removedItems);
    const newCopyText = isMasked
      ? ''
      : resolveCopyText(item.newRawValue, newDisplayText, addedItems);

    rows.push({
      addedItems,
      changeType,
      description:
        typeof item.description === 'string' ? item.description.trim() : '',
      fieldLabel,
      fieldName,
      isChanged: changeType !== 'UNCHANGED',
      isMasked,
      isRedacted,
      newCopyText,
      newDisplayText,
      oldCopyText,
      oldDisplayText,
      raw: item,
      removedItems,
      rowKey,
      showSubtitle,
      truncated: Boolean(item.truncated),
    });
  }

  return rows;
}

/**
 * 统计字段变更汇总计数。
 *
 * @param rows 归一化后的对比行数组
 * @returns 各类动作分布及总计
 */
export function summarizeFieldDiffRows(
  rows: readonly NormalizedFieldDiffRow[],
): FieldDiffSummaryStats {
  let added = 0;
  let updated = 0;
  let removed = 0;
  let unchanged = 0;
  let redacted = 0;

  for (const row of rows) {
    switch (row.changeType) {
      case 'ADDED': {
        added += 1;
        break;
      }
      case 'REDACTED': {
        redacted += 1;
        break;
      }
      case 'REMOVED': {
        removed += 1;
        break;
      }
      case 'UNCHANGED': {
        unchanged += 1;
        break;
      }
      case 'UPDATED': {
        updated += 1;
        break;
      }
    }
  }

  const total = rows.length;
  return {
    added,
    changed: total - unchanged,
    redacted,
    removed,
    total,
    unchanged,
    updated,
  };
}

/**
 * 解析变更动作标签文案与语义色阶（支持外部覆写）。
 *
 * @param changeType 变更动作类型
 * @param actionMap 可选外部自定义映射
 * @returns 标签文案与语义类型
 */
export function resolveFieldDiffActionMeta(
  changeType: FieldDiffChangeType,
  actionMap?: Partial<
    Record<FieldDiffChangeType, Partial<FieldDiffActionMeta>>
  >,
): FieldDiffActionMeta {
  const base = DEFAULT_ACTION_MAP[changeType];
  const custom = actionMap?.[changeType];
  const label =
    typeof custom?.label === 'string' && custom.label.trim()
      ? custom.label.trim()
      : base.label;
  return {
    label,
    tagType: custom?.tagType ?? base.tagType,
  };
}

/**
 * 判断展示文本是否超过行内预览阈值（字符数 > 120 或行数 > 3）。
 */
export function isLongDiffDisplayText(
  text: string,
  collapseLength = 120,
  collapseLines = 3,
): boolean {
  if (!text) {
    return false;
  }
  if (collapseLength > 0 && text.length > collapseLength) {
    return true;
  }
  return collapseLines > 0 && text.split(/\r?\n/).length > collapseLines;
}

/**
 * 生成超长文本折叠预览文本（截断并追加省略号）。
 */
export function formatDiffCollapsedPreview(
  text: string,
  collapseLength = 120,
  collapseLines = 3,
): string {
  if (!text) {
    return '';
  }
  let clipped = text;
  let hasMore = false;
  if (collapseLines > 0) {
    const lines = text.split(/\r?\n/);
    if (lines.length > collapseLines) {
      clipped = lines.slice(0, collapseLines).join('\n');
      hasMore = true;
    }
  }
  if (collapseLength > 0 && clipped.length > collapseLength) {
    clipped = clipped.slice(0, collapseLength);
    hasMore = true;
  }
  return hasMore ? `${clipped}…` : clipped;
}

/**
 * 格式化详情弹窗内的变更前后对照文本（非受保护 JSON 字符串执行 2 空格缩进美化）。
 */
export function formatFieldDiffPrettyText(
  rawValue: unknown,
  displayValue: string,
  emptyValueText = '--',
  isProtected = false,
  redactedText = '已脱敏保护',
): string {
  if (isProtected) {
    return displayValue || redactedText;
  }
  const candidate =
    rawValue === null || rawValue === undefined
      ? displayValue
      : serializeRawText(rawValue) || displayValue;
  if (!candidate) {
    return emptyValueText;
  }
  const trimmed = candidate.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return candidate;
    }
  }
  return candidate;
}

/**
 * 归一化数据变更审计分页查询条件。
 *
 * @param formValues 表单键值对象
 * @returns 清理空白并拆分时间区间后的 `AuditDiffPageQuery`
 */
export function normalizeAuditDiffSearchQuery(
  formValues: Record<string, unknown>,
): Omit<AuditDiffPageQuery, 'current' | 'size' | 'sorts'> {
  const rawRange = formValues.occurredTimeRange;
  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (Array.isArray(rawRange) && rawRange.length === 2) {
    beginTime = readRangeBoundary(rawRange[0]);
    endTime = readRangeBoundary(rawRange[1]);
  }

  const operateType =
    typeof formValues.operateType === 'number' &&
    Number.isFinite(formValues.operateType)
      ? formValues.operateType
      : undefined;

  return {
    beginTime,
    bizId: readTrimmedString(formValues.bizId),
    bizType: readTrimmedString(formValues.bizType),
    endTime,
    keyword: readTrimmedString(formValues.keyword),
    operateType,
    operatorUserName: readTrimmedString(formValues.operatorUserName),
    traceId: readTrimmedString(formValues.traceId),
  };
}

/**
 * 格式化变更条目计数（截断时展示 `保留数 / 总数`）。
 */
export function formatAuditDiffChangedCount(
  changedCount?: null | number,
  totalChangedCount?: null | number,
  truncated?: boolean | null,
): string {
  const safeChanged = Number.isFinite(Number(changedCount))
    ? Number(changedCount)
    : 0;
  const safeTotal = Number.isFinite(Number(totalChangedCount))
    ? Number(totalChangedCount)
    : safeChanged;
  if (truncated && safeTotal > safeChanged) {
    return `${safeChanged} / ${safeTotal}`;
  }
  return `${safeChanged}`;
}

/**
 * 格式化变更审计操作人员姓名与主键展示文案。
 */
export function formatAuditDiffOperatorLabel(
  operatorUserName?: null | string,
  operatorUserId?: null | string,
): string {
  return formatAuditOperator(operatorUserName, operatorUserId);
}

/**
 * 格式化代理操作标识文案。
 */
export function formatAuditDiffRunAsLabel(
  originalUserId?: null | string,
): string {
  const cleanOriginal = originalUserId?.trim();
  return cleanOriginal ? `代理自 ${cleanOriginal}` : '代理操作';
}
