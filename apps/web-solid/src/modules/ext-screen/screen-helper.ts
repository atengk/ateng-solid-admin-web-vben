import type { CSSProperties } from 'vue';

import type { ECOption } from '@vben/plugins/echarts';

import type {
  CategoryProportionMetricData,
  GaugeMetricData,
  KpiMetricData,
  RankMetricData,
  ScreenCanvasConfig,
  ScreenCardType,
  ScreenScaleMode,
  ScreenSchema,
  ScreenStatus,
  ScreenThemeCode,
  ScreenWidgetConfig,
  ScreenWidgetMetricResultVO,
  ScreenWidgetVisualConfig,
  TimeSeriesMetricData,
} from './api/types';

import { echarts } from '@vben/plugins/echarts';

import { message } from 'antdv-next';

import { isAdminApiError } from '#/api';

/**
 * VBen 实时数据大屏权限码、错误码映射、同公式像素级 CSS Grid/ScaleBox 几何计算、
 * ECharts 主题注册与配置组装纯函数（严守 ADR-0010 纯 VBen 生态与零 `gridstack`）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/** 大屏菜单与按钮权限编码（对齐服务端 `sys_menu` `56000 ~ 56007`） */
export const SCREEN_PERMS = {
  CREATE: 'ext:screen:create',
  DELETE: 'ext:screen:delete',
  DESIGN: 'ext:screen:design',
  LIST: 'ext:screen:list',
  PUBLISH: 'ext:screen:publish',
  SHARE: 'ext:screen:share',
  UPDATE: 'ext:screen:update',
} as const;

/** 大屏后端业务错误码分段（`117001 ~ 117020`） */
export const SCREEN_ERROR_CODES = {
  ACCESS_TOKEN_INVALID: 117_015,
  CODE_EXISTS: 117_005,
  DRAFT_DISCARD_FORBIDDEN: 117_018,
  EXTENSION_DISABLED: 117_001,
  IMPORT_INVALID: 117_019,
  METRIC_NOT_ALLOWED: 117_007,
  METRIC_QUERY_FAILED: 117_008,
  NOT_PUBLISHED: 117_003,
  OFFLINE: 117_004,
  PASSCODE_INVALID: 117_013,
  PASSCODE_LOCKED: 117_014,
  REALTIME_DISABLED: 117_017,
  SCHEMA_INVALID: 117_006,
  SCREEN_NOT_FOUND: 117_002,
  SHARE_EXPIRED: 117_012,
  SHARE_LIMIT_EXCEEDED: 117_009,
  SHARE_NOT_FOUND: 117_010,
  SHARE_REVOKED: 117_011,
  TENANT_UNAVAILABLE: 117_016,
  VERSION_CONFLICT: 117_020,
} as const;

/** WebSocket 服务端主动踢断关闭码（分享撤销 / 大屏下线 / 删除） */
export const WS_CLOSE_KICKED_OUT = 4002;
export const DEFAULT_PASSCODE_LOCK_SECONDS = 900;
export const FIXED_GRID_COLUMNS = 24;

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

export const SCREEN_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: ScreenStatus;
}> = [
  { label: '草稿', value: 'DRAFT' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '已下线', value: 'OFFLINE' },
];

export const SCREEN_THEME_OPTIONS: ReadonlyArray<{
  label: string;
  value: ScreenThemeCode;
}> = [
  { label: '深空看板暗色 (ateng-screen-dark)', value: 'ateng-screen-dark' },
  { label: '标准暗色 (ateng-dark)', value: 'ateng-dark' },
  { label: '标准浅色 (ateng-light)', value: 'ateng-light' },
];

export const SCREEN_SCALE_MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: ScreenScaleMode;
}> = [
  { label: '等比居中留边 (fit)', value: 'fit' },
  { label: '按宽度铺满可滚动 (width)', value: 'width' },
  { label: '双向拉伸铺满 (fill)', value: 'fill' },
];

export const SCREEN_DEFAULT_PALETTE = [
  '#38bdf8',
  '#22c55e',
  '#a855f7',
  '#f59e0b',
  '#f43f5e',
  '#2dd4bf',
] as const;

const UNAVAILABLE_CODES = new Set<number>([
  SCREEN_ERROR_CODES.ACCESS_TOKEN_INVALID,
  SCREEN_ERROR_CODES.EXTENSION_DISABLED,
  SCREEN_ERROR_CODES.NOT_PUBLISHED,
  SCREEN_ERROR_CODES.OFFLINE,
  SCREEN_ERROR_CODES.SCREEN_NOT_FOUND,
  SCREEN_ERROR_CODES.SHARE_EXPIRED,
  SCREEN_ERROR_CODES.SHARE_NOT_FOUND,
  SCREEN_ERROR_CODES.SHARE_REVOKED,
  SCREEN_ERROR_CODES.TENANT_UNAVAILABLE,
]);

const UNAVAILABLE_MESSAGES: Readonly<Record<number, string>> = {
  [SCREEN_ERROR_CODES.ACCESS_TOKEN_INVALID]:
    '投屏访问凭证已失效或被管理员强制撤销，请重新验证解锁',
  [SCREEN_ERROR_CODES.EXTENSION_DISABLED]: '实时数据大屏扩展模块当前未启用',
  [SCREEN_ERROR_CODES.NOT_PUBLISHED]:
    '该大屏尚未发布，当前仅支持已发布版本展示',
  [SCREEN_ERROR_CODES.OFFLINE]: '当前大屏已被管理员下线，暂停公开展示',
  [SCREEN_ERROR_CODES.SCREEN_NOT_FOUND]: '目标大屏不存在或已被删除',
  [SCREEN_ERROR_CODES.SHARE_EXPIRED]: '该投屏分享链接已超过有效期',
  [SCREEN_ERROR_CODES.SHARE_NOT_FOUND]: '投屏分享链接无效或已被删除',
  [SCREEN_ERROR_CODES.SHARE_REVOKED]: '该投屏分享链接已被管理员手动撤销',
  [SCREEN_ERROR_CODES.TENANT_UNAVAILABLE]: '当前大屏所属租户已停用或不可访问',
};

let echartsThemesRegistered = false;

/**
 * 幂等注册 VBen 端大屏深色透明底及明暗对比 ECharts 主题（对齐自研端 ECharts 主题预设）。
 */
export function ensureScreenEChartsThemes(): void {
  if (echartsThemesRegistered) {
    return;
  }
  echartsThemesRegistered = true;

  echarts.registerTheme('ateng-screen-dark', {
    backgroundColor: 'transparent',
    bar: {
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    },
    categoryAxis: {
      axisLabel: { color: '#94a3b8' },
      axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.24)' } },
      axisTick: { lineStyle: { color: 'rgba(148, 163, 184, 0.24)' } },
      splitLine: {
        lineStyle: { color: 'rgba(148, 163, 184, 0.12)' },
        show: false,
      },
    },
    color: [...SCREEN_DEFAULT_PALETTE],
    legend: {
      inactiveColor: '#475569',
      textStyle: { color: '#e2e8f0' },
    },
    line: {
      itemStyle: { borderWidth: 2 },
      lineStyle: { width: 2.5 },
      smooth: true,
    },
    textStyle: { color: '#e2e8f0' },
    title: {
      subtextStyle: { color: '#94a3b8' },
      textStyle: { color: '#e2e8f0' },
    },
    tooltip: {
      backgroundColor: 'rgba(9, 17, 32, 0.92)',
      borderColor: 'rgba(0, 229, 255, 0.35)',
      borderWidth: 1,
      extraCssText:
        'box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5), 0 0 12px rgba(0, 229, 255, 0.14); border-radius: 6px;',
      textStyle: { color: '#f1f5f9' },
    },
    valueAxis: {
      axisLabel: { color: '#94a3b8' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: {
        lineStyle: { color: 'rgba(148, 163, 184, 0.12)', type: 'dashed' },
        show: true,
      },
    },
  });

  echarts.registerTheme('ateng-dark', {
    backgroundColor: 'transparent',
    bar: {
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    },
    categoryAxis: {
      axisLabel: { color: '#e5eaf3' },
      axisLine: { lineStyle: { color: '#4c4d4f' } },
      axisTick: { lineStyle: { color: '#4c4d4f' } },
      splitLine: { lineStyle: { color: '#363637' }, show: false },
    },
    color: [...SCREEN_DEFAULT_PALETTE],
    line: {
      itemStyle: { borderWidth: 2 },
      lineStyle: { width: 2 },
      smooth: true,
    },
    textStyle: { color: '#e5eaf3' },
    tooltip: {
      backgroundColor: 'rgba(29, 30, 31, 0.95)',
      borderColor: '#414243',
      borderWidth: 1,
      textStyle: { color: '#e5eaf3' },
    },
    valueAxis: {
      axisLabel: { color: '#a3a6ad' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#363637' }, show: true },
    },
  });

  echarts.registerTheme('ateng-light', {
    backgroundColor: 'transparent',
    bar: {
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    },
    categoryAxis: {
      axisLabel: { color: '#303133' },
      axisLine: { lineStyle: { color: '#dcdfe6' } },
      axisTick: { lineStyle: { color: '#dcdfe6' } },
      splitLine: { lineStyle: { color: '#ebeef5' }, show: false },
    },
    color: [...SCREEN_DEFAULT_PALETTE],
    line: {
      itemStyle: { borderWidth: 2 },
      lineStyle: { width: 2 },
      smooth: true,
    },
    textStyle: { color: '#303133' },
    tooltip: {
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: '#e4e7ed',
      borderWidth: 1,
      textStyle: { color: '#303133' },
    },
    valueAxis: {
      axisLabel: { color: '#909399' },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: '#ebeef5' }, show: true },
    },
  });
}

/**
 * 解析大屏发布状态标签色阶与文案。
 */
export function resolveScreenStatusMeta(status?: null | string): TagVisualMeta {
  if (status === 'PUBLISHED') {
    return { color: 'success', label: '已发布' };
  }
  if (status === 'OFFLINE') {
    return { color: 'default', label: '已下线' };
  }
  return { color: 'warning', label: '草稿' };
}

/**
 * 提取未知异常中的数字状态码或业务错误码。
 */
export function extractErrorCode(error: unknown): number | undefined {
  if (isAdminApiError(error)) {
    return error.code;
  }
  if (error && typeof error === 'object') {
    const record = error as {
      code?: unknown;
      response?: { status?: unknown };
      status?: unknown;
    };
    if (typeof record.code === 'number' && Number.isFinite(record.code)) {
      return record.code;
    }
    if (typeof record.status === 'number' && Number.isFinite(record.status)) {
      return record.status;
    }
    if (typeof record.response?.status === 'number') {
      return record.response.status;
    }
  }
  return undefined;
}

/**
 * 判断错误码是否属于大屏停播、撤销、过期或不可访问终态。
 */
export function isScreenUnavailableCode(code?: number): boolean {
  return typeof code === 'number' && UNAVAILABLE_CODES.has(code);
}

/**
 * 根据停播/失效错误码解析面向观众的清晰提示文案。
 */
export function resolveScreenUnavailableMessage(
  code?: number,
  fallback?: string,
): string {
  if (typeof code === 'number' && UNAVAILABLE_MESSAGES[code]) {
    return UNAVAILABLE_MESSAGES[code];
  }
  return fallback?.trim() || '当前大屏暂不可访问';
}

/**
 * 从防爆破锁定异常消息中解析倒计时秒数（缺省回退 900 秒）。
 */
export function extractLockoutSeconds(
  error: unknown,
  defaultSeconds = DEFAULT_PASSCODE_LOCK_SECONDS,
): number {
  let rawMessage = '';
  if (isAdminApiError(error)) {
    rawMessage = error.msg;
  } else if (error instanceof Error) {
    rawMessage = error.message;
  } else if (typeof error === 'string') {
    rawMessage = error;
  }
  const secMatch = rawMessage.match(/(\d+)\s*秒/);
  if (secMatch?.[1]) {
    const parsed = Number(secMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  const minMatch = rawMessage.match(/(\d+)\s*分钟/);
  if (minMatch?.[1]) {
    const parsed = Number(minMatch[1]) * 60;
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return defaultSeconds;
}

/**
 * 归一化后端/表单卡片形态标识为小写合法枚举。
 */
export function normalizeCardType(raw?: null | string): ScreenCardType {
  const lowered = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (
    lowered === 'kpi' ||
    lowered === 'line' ||
    lowered === 'bar' ||
    lowered === 'pie' ||
    lowered === 'gauge' ||
    lowered === 'rank'
  ) {
    return lowered;
  }
  return 'kpi';
}

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampScaleNumber(
  raw: number,
  minScale?: number,
  maxScale?: number,
): number {
  if (!Number.isFinite(raw) || raw <= 0) {
    return 1;
  }
  let value = raw;
  if (minScale !== undefined && Number.isFinite(minScale) && minScale > 0) {
    value = Math.max(minScale, value);
  }
  if (maxScale !== undefined && Number.isFinite(maxScale) && maxScale > 0) {
    value = Math.min(maxScale, value);
  }
  return Math.max(0.01, value);
}

export interface ScaleBoxCalcInput {
  containerHeight: number;
  containerWidth: number;
  disabled?: boolean;
  height?: number;
  maxScale?: number;
  minScale?: number;
  mode?: ScreenScaleMode;
  width?: number;
}

export interface ScaleBoxMetrics {
  offsetX: number;
  offsetY: number;
  scale: number;
  scaleX: number;
  scaleY: number;
}

/**
 * 严格对齐自研端 `AtengScaleBox` 的 `fit` / `width` / `fill` 三态缩放与偏移计算公式。
 */
export function computeScaleBoxMetrics(
  input: ScaleBoxCalcInput,
): ScaleBoxMetrics {
  const designWidth = Math.max(
    1,
    Number.isFinite(input.width) ? (input.width ?? 1920) : 1920,
  );
  const designHeight = Math.max(
    1,
    Number.isFinite(input.height) ? (input.height ?? 1080) : 1080,
  );
  const containerW = input.containerWidth;
  const containerH = input.containerHeight;
  const mode = input.mode ?? 'fit';

  if (input.disabled || containerW <= 0 || containerH <= 0) {
    return {
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
    };
  }

  const ratioX = containerW / designWidth;
  const ratioY = containerH / designHeight;

  if (mode === 'fill') {
    const scaleX = clampScaleNumber(ratioX, input.minScale, input.maxScale);
    const scaleY = clampScaleNumber(ratioY, input.minScale, input.maxScale);
    return {
      offsetX: 0,
      offsetY: 0,
      scale: Math.min(scaleX, scaleY),
      scaleX,
      scaleY,
    };
  }

  if (mode === 'width') {
    const scale = clampScaleNumber(ratioX, input.minScale, input.maxScale);
    return {
      offsetX: 0,
      offsetY: 0,
      scale,
      scaleX: scale,
      scaleY: scale,
    };
  }

  const scale = clampScaleNumber(
    Math.min(ratioX, ratioY),
    input.minScale,
    input.maxScale,
  );
  return {
    offsetX: Math.max(0, (containerW - designWidth * scale) / 2),
    offsetY: Math.max(0, (containerH - designHeight * scale) / 2),
    scale,
    scaleX: scale,
    scaleY: scale,
  };
}

export interface ReadonlyGridStyleOptions {
  alignMode?: 'css-grid' | 'gridstack';
  cellHeight?: number;
  column?: number;
  gap?: number;
  margin?: number;
  rowHeight?: number;
}

/**
 * 严格对齐自研端 `AtengGridReadonlyRenderer` 的 24 列 CSS Grid 容器样式计算公式（`margin = gap / 2`）。
 */
export function computeReadonlyGridContainerStyle(
  options: ReadonlyGridStyleOptions = {},
): CSSProperties {
  const columns = Math.max(1, Math.floor(options.column ?? FIXED_GRID_COLUMNS));
  const rawCellHeight = options.cellHeight ?? options.rowHeight ?? 80;
  const cellHeight = Math.max(
    1,
    Number.isFinite(rawCellHeight) ? rawCellHeight : 80,
  );
  const alignMode = options.alignMode ?? 'gridstack';

  if (alignMode === 'css-grid') {
    const rawGap = options.gap ?? options.margin ?? 12;
    const effectiveGap = Math.max(0, Number.isFinite(rawGap) ? rawGap : 12);
    return {
      boxSizing: 'border-box',
      display: 'grid',
      gap: `${effectiveGap}px`,
      gridAutoRows: `${cellHeight}px`,
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      padding: '0px',
      width: '100%',
    };
  }

  let effectiveMargin = 10;
  let effectiveGap = 20;
  if (options.margin !== undefined && Number.isFinite(options.margin)) {
    effectiveMargin = Math.max(0, options.margin);
    effectiveGap = effectiveMargin * 2;
  } else if (options.gap !== undefined && Number.isFinite(options.gap)) {
    effectiveGap = Math.max(0, options.gap);
    effectiveMargin = effectiveGap / 2;
  }

  const autoRowHeight = Math.max(1, cellHeight - effectiveGap);
  return {
    boxSizing: 'border-box',
    display: 'grid',
    gap: `${effectiveGap}px`,
    gridAutoRows: `${autoRowHeight}px`,
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    padding: `${effectiveMargin}px`,
    width: '100%',
  };
}

/**
 * 严格对齐自研端 `ReadonlyGridCell` 的 `grid-column` / `grid-row` 定位样式计算公式。
 */
export function computeReadonlyGridItemStyle(
  item: Pick<ScreenWidgetConfig, 'h' | 'w' | 'x' | 'y'>,
): CSSProperties {
  const x = Math.max(0, Math.floor(item.x ?? 0));
  const y = Math.max(0, Math.floor(item.y ?? 0));
  const w = Math.max(1, Math.floor(item.w ?? 1));
  const h = Math.max(1, Math.floor(item.h ?? 1));
  return {
    borderRadius: 'var(--at-grid-border-radius, 8px)',
    boxSizing: 'border-box',
    gridColumn: `${x + 1} / span ${w}`,
    gridRow: `${y + 1} / span ${h}`,
    minHeight: 0,
    minWidth: 0,
    overflow: 'hidden',
    position: 'relative',
  };
}

function rectsOverlap(
  left: { h: number; w: number; x: number; y: number },
  right: { h: number; w: number; x: number; y: number },
): boolean {
  return (
    left.x < right.x + right.w &&
    left.x + left.w > right.x &&
    left.y < right.y + right.h &&
    left.y + left.h > right.y
  );
}

function findFirstAvailableSlot(
  occupied: ReadonlyArray<{ h: number; w: number; x: number; y: number }>,
  w: number,
  h: number,
  columns = FIXED_GRID_COLUMNS,
): { x: number; y: number } {
  const cols = columns > 0 ? columns : FIXED_GRID_COLUMNS;
  const clampedW = Math.max(1, Math.min(w, cols));
  const clampedH = Math.max(1, h);
  if (occupied.length === 0) {
    return { x: 0, y: 0 };
  }

  const canPlaceAt = (candidateX: number, candidateY: number): boolean => {
    if (candidateX + clampedW > cols) {
      return false;
    }
    const rect = { h: clampedH, w: clampedW, x: candidateX, y: candidateY };
    return !occupied.some((entry) => rectsOverlap(rect, entry));
  };

  for (let row = 0; row < 1000; row += 1) {
    for (let col = 0; col <= cols - clampedW; col += 1) {
      if (canPlaceAt(col, row)) {
        return { x: col, y: row };
      }
    }
  }
  return { x: 0, y: 0 };
}

/**
 * 复刻 `AtengGridReadonlyRenderer` 布局清洗与越界碰撞自动寻空兜底。
 */
export function sanitizeReadonlyLayout(
  items: readonly ScreenWidgetConfig[],
  columns = FIXED_GRID_COLUMNS,
): ScreenWidgetConfig[] {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const cols = Math.max(1, Math.floor(columns));
  const placed: ScreenWidgetConfig[] = [];

  for (const item of items) {
    if (!item || !item.id) {
      continue;
    }
    const w = clampInt(item.w, 1, cols, 6);
    const h = clampInt(item.h, 1, 200, 4);
    let x = Number.isFinite(item.x) && item.x >= 0 ? Math.floor(item.x) : -1;
    let y = Number.isFinite(item.y) && item.y >= 0 ? Math.floor(item.y) : -1;

    if (x < 0 || y < 0) {
      const slot = findFirstAvailableSlot(placed, w, h, cols);
      x = slot.x;
      y = slot.y;
    } else {
      if (x + w > cols) {
        x = Math.max(0, cols - w);
      }
      const candidate = { h, w, x, y };
      if (placed.some((entry) => rectsOverlap(candidate, entry))) {
        const slot = findFirstAvailableSlot(placed, w, h, cols);
        x = slot.x;
        y = slot.y;
      }
    }

    placed.push({
      ...item,
      h,
      w,
      x,
      y,
    });
  }

  return placed;
}

/**
 * 生成默认空 `ScreenSchema v1` 画布结构。
 */
export function createEmptyScreenSchema(
  width = 1920,
  height = 1080,
  theme: ScreenThemeCode = 'ateng-screen-dark',
): ScreenSchema {
  const safeTheme: ScreenThemeCode =
    theme === 'ateng-dark' || theme === 'ateng-light'
      ? theme
      : 'ateng-screen-dark';
  return {
    canvas: {
      backgroundColor: safeTheme === 'ateng-light' ? '#f8fafc' : '#070b14',
      columns: FIXED_GRID_COLUMNS,
      gap: 16,
      height,
      rowHeight: 40,
      scaleMode: 'fit',
      showHeader: true,
      subtitle: '实时数据运营监控大屏',
      theme: safeTheme,
      width,
    },
    version: 1,
    widgets: [],
  };
}

function sanitizeVisualConfig(
  raw?: null | ScreenWidgetVisualConfig,
): ScreenWidgetVisualConfig {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const clean: ScreenWidgetVisualConfig = {};
  if (typeof raw.unit === 'string' && raw.unit.trim()) {
    clean.unit = raw.unit.trim();
  }
  if (typeof raw.decimals === 'number' && Number.isFinite(raw.decimals)) {
    clean.decimals = clampInt(raw.decimals, 0, 6, 0);
  }
  if (typeof raw.accentColor === 'string' && raw.accentColor.trim()) {
    clean.accentColor = raw.accentColor.trim();
  }
  if (Array.isArray(raw.colors)) {
    const validColors = raw.colors.filter(
      (item): item is string =>
        typeof item === 'string' && item.trim().length > 0,
    );
    if (validColors.length > 0) {
      clean.colors = validColors;
    }
  }
  if (typeof raw.smooth === 'boolean') {
    clean.smooth = raw.smooth;
  }
  if (typeof raw.areaStyle === 'boolean') {
    clean.areaStyle = raw.areaStyle;
  }
  if (typeof raw.showLegend === 'boolean') {
    clean.showLegend = raw.showLegend;
  }
  if (typeof raw.maxPoints === 'number' && Number.isFinite(raw.maxPoints)) {
    clean.maxPoints = clampInt(raw.maxPoints, 5, 240, 30);
  }
  if (
    typeof raw.thresholdWarn === 'number' &&
    Number.isFinite(raw.thresholdWarn)
  ) {
    clean.thresholdWarn = raw.thresholdWarn;
  }
  if (
    typeof raw.thresholdDanger === 'number' &&
    Number.isFinite(raw.thresholdDanger)
  ) {
    clean.thresholdDanger = raw.thresholdDanger;
  }
  if (typeof raw.showTrend === 'boolean') {
    clean.showTrend = raw.showTrend;
  }
  if (typeof raw.showSubtitle === 'boolean') {
    clean.showSubtitle = raw.showSubtitle;
  }
  if (typeof raw.topN === 'number' && Number.isFinite(raw.topN)) {
    clean.topN = clampInt(raw.topN, 1, 50, 5);
  }
  return clean;
}

/**
 * 归一化从后端拉取或导入的 `ScreenSchema`，兜底缺省属性并修正列边界。
 */
export function normalizeScreenSchema(
  raw?: null | Partial<ScreenSchema>,
): ScreenSchema {
  const defaults = createEmptyScreenSchema();
  const rawCanvas: Partial<ScreenCanvasConfig> = raw?.canvas ?? {};
  const theme: ScreenThemeCode =
    rawCanvas.theme === 'ateng-dark' || rawCanvas.theme === 'ateng-light'
      ? rawCanvas.theme
      : 'ateng-screen-dark';
  const defaultBg = theme === 'ateng-light' ? '#f8fafc' : '#070b14';
  const rawBg =
    typeof rawCanvas.backgroundColor === 'string'
      ? rawCanvas.backgroundColor.trim()
      : '';
  const resolvedBg =
    !rawBg || (theme === 'ateng-light' && rawBg.toLowerCase() === '#070b14')
      ? defaultBg
      : rawBg;

  const canvas: ScreenCanvasConfig = {
    backgroundColor: resolvedBg,
    columns: FIXED_GRID_COLUMNS,
    gap: clampInt(rawCanvas.gap, 0, 64, defaults.canvas.gap),
    height: clampInt(rawCanvas.height, 480, 4320, defaults.canvas.height),
    rowHeight: clampInt(
      rawCanvas.rowHeight,
      16,
      160,
      defaults.canvas.rowHeight,
    ),
    scaleMode:
      rawCanvas.scaleMode === 'width' || rawCanvas.scaleMode === 'fill'
        ? rawCanvas.scaleMode
        : 'fit',
    showHeader: rawCanvas.showHeader ?? true,
    subtitle:
      typeof rawCanvas.subtitle === 'string'
        ? rawCanvas.subtitle
        : defaults.canvas.subtitle,
    theme,
    width: clampInt(rawCanvas.width, 640, 7680, defaults.canvas.width),
  };

  const widgets: ScreenWidgetConfig[] = Array.isArray(raw?.widgets)
    ? raw.widgets
        .filter(
          (item): item is ScreenWidgetConfig =>
            Boolean(item) && typeof item === 'object',
        )
        .map((item, idx) => {
          const w = clampInt(item.w, 1, FIXED_GRID_COLUMNS, 6);
          const h = clampInt(item.h, 1, 200, 4);
          const x = clampInt(item.x, 0, Math.max(0, FIXED_GRID_COLUMNS - w), 0);
          const y = clampInt(item.y, 0, 1000, 0);
          const rawData =
            item.data ?? ({} as Partial<ScreenWidgetConfig['data']>);
          const params: Record<string, boolean | number | string> = {};
          if (rawData.params && typeof rawData.params === 'object') {
            for (const [k, v] of Object.entries(rawData.params)) {
              if (
                typeof v === 'string' ||
                typeof v === 'number' ||
                typeof v === 'boolean'
              ) {
                params[k] = v;
              }
            }
          }
          return {
            data: {
              cardType: normalizeCardType(rawData.cardType),
              metricCode: rawData.metricCode ?? '',
              params,
              refreshIntervalSec: clampInt(
                rawData.refreshIntervalSec,
                1,
                3600,
                5,
              ),
              title: rawData.title ?? `卡片 ${idx + 1}`,
              visualConfig: sanitizeVisualConfig(rawData.visualConfig),
            },
            h,
            id: item.id || `widget-${idx + 1}`,
            locked: Boolean(item.locked),
            minH: clampInt(item.minH, 1, 200, 2),
            minW: clampInt(item.minW, 1, FIXED_GRID_COLUMNS, 2),
            w,
            x,
            y,
          };
        })
    : [];

  return {
    canvas,
    version: 1,
    widgets,
  };
}

/**
 * 计算当前画布降级轮询间隔（取所有卡片最小刷新周期并钳制在 `2000ms ~ 15000ms`）。
 */
export function computeScreenPollIntervalMs(
  schema?: null | ScreenSchema,
): number {
  const widgets = schema?.widgets ?? [];
  if (widgets.length === 0) {
    return 5000;
  }
  let minSec = 15;
  for (const widget of widgets) {
    const sec = widget.data?.refreshIntervalSec;
    if (typeof sec === 'number' && Number.isFinite(sec) && sec > 0) {
      minSec = Math.min(minSec, sec);
    }
  }
  return Math.max(2000, Math.min(15_000, minSec * 1000));
}

/**
 * 拼装带一次性 `rtkt_` 短票据的 WebSocket 绝对地址（严禁附带 `satoken-admin` 或 `tenantId`）。
 */
export function resolveWebSocketUrl(wsPath: string, ticket: string): string {
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const encodedTicket = encodeURIComponent(ticket);
  if (typeof window === 'undefined' || !window.location?.host) {
    return `ws://127.0.0.1${cleanPath}?ticket=${encodedTicket}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${cleanPath}?ticket=${encodedTicket}`;
}

/**
 * 将后端返回的相对投屏路径拼接为完整浏览器绝对 URL。
 */
export function buildAbsoluteShareUrl(sharePath: string): string {
  const cleanPath = sharePath.startsWith('/') ? sharePath : `/${sharePath}`;
  if (typeof window === 'undefined' || !window.location?.origin) {
    return cleanPath;
  }
  return `${window.location.origin}${cleanPath}`;
}

/**
 * 触发浏览器下载脱敏 JSON 文件。
 */
export function downloadJsonFile(filename: string, data: unknown): void {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }
  const content = JSON.stringify(data, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    if (typeof URL.revokeObjectURL === 'function') {
      queueMicrotask(() => {
        URL.revokeObjectURL(objectUrl);
      });
    }
  }
}

export interface ParsedImportedScreen {
  description?: string;
  format?: string;
  schema: ScreenSchema;
  screenCode?: string;
  screenName?: string;
}

function isPartialScreenSchemaV1(
  value: unknown,
): value is Partial<ScreenSchema> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  return 'version' in value && value.version === 1;
}

/**
 * 解析导入的大屏脱敏 JSON 文本，校验基本版本与结构完整性。
 */
export function parseImportedScreenJson(rawText: string): ParsedImportedScreen {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('请先粘贴或选择大屏 JSON 内容');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('JSON 语法解析失败，请检查文件完整性');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('导入文件顶层必须为 JSON 对象');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== undefined && obj.format !== 'ateng-solid-screen') {
    const formatText =
      typeof obj.format === 'string' ||
      typeof obj.format === 'number' ||
      typeof obj.format === 'boolean'
        ? String(obj.format)
        : 'unknown';
    throw new Error(`不支持的导入格式标识: ${formatText}`);
  }
  let rawCandidate: unknown = null;
  if (obj.schema !== undefined && obj.schema !== null) {
    rawCandidate = obj.schema;
  } else if (obj.version === 1) {
    rawCandidate = obj;
  }
  if (!isPartialScreenSchemaV1(rawCandidate)) {
    throw new Error('缺少合法的 ScreenSchema v1 画布结构');
  }
  return {
    description:
      typeof obj.description === 'string' ? obj.description : undefined,
    format: typeof obj.format === 'string' ? obj.format : undefined,
    schema: normalizeScreenSchema(rawCandidate),
    screenCode: typeof obj.screenCode === 'string' ? obj.screenCode : undefined,
    screenName: typeof obj.screenName === 'string' ? obj.screenName : undefined,
  };
}

function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }
  const previousFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.top = '0';
  field.style.left = '-9999px';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  try {
    return typeof document.execCommand === 'function'
      ? document.execCommand('copy')
      : false;
  } finally {
    field.remove();
    if (
      previousFocus instanceof HTMLElement &&
      typeof previousFocus.focus === 'function'
    ) {
      previousFocus.focus({ preventScroll: true });
    }
  }
}

/**
 * 安全写入剪贴板并弹出一致反馈提示。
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
  } catch {
    // 非 HTTPS / 沙箱权限下回退 legacy 复制逻辑
  }
  const copied = legacyCopyText(trimmed);
  if (copied) {
    message.success(successMessage);
    return true;
  }
  message.warning('当前环境不支持自动复制，请手动复制');
  return false;
}

/**
 * 格式化展示数值（支持自定义小数位与千分位）。
 */
export function formatMetricNumber(
  value: unknown,
  decimals?: null | number,
): string {
  if (value === null || value === undefined || value === '') {
    return '--';
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return typeof value === 'string' || typeof value === 'bigint'
      ? String(value)
      : '--';
  }
  const digits =
    typeof decimals === 'number' && Number.isFinite(decimals) && decimals >= 0
      ? Math.min(6, Math.trunc(decimals))
      : undefined;
  return num.toLocaleString('zh-CN', {
    maximumFractionDigits: digits ?? 2,
    minimumFractionDigits: digits,
  });
}

/**
 * 将后端 ISO/时间字符串统一格式化为本地 `HH:mm:ss` 短时间展示。
 */
export function formatScreenTimestamp(raw?: null | string): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return '';
  }
  const parsed = Date.parse(trimmed);
  if (Number.isFinite(parsed)) {
    const dt = new Date(parsed);
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    const ss = String(dt.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return trimmed.length >= 19 ? trimmed.slice(11, 19) : trimmed;
}

/**
 * 从采样载荷中提取排行榜条目（原生兼容 `RANK` 与 `CATEGORY_PROPORTION` 并按降序截取 `topN`）。
 */
export function extractRankRows(
  result?: null | ScreenWidgetMetricResultVO,
  visualConfig?: null | ScreenWidgetVisualConfig,
): Array<{
  extra?: null | string;
  label: string;
  ratio: number;
  unit: string;
  value: number;
}> {
  const payload = result?.data;
  if (!payload || typeof payload !== 'object') {
    return [];
  }
  const topN = clampInt(visualConfig?.topN, 1, 50, 5);
  const rawRecord = payload as Record<string, unknown>;
  const defaultUnit =
    visualConfig?.unit?.trim() ||
    (typeof rawRecord.unit === 'string' ? rawRecord.unit : '');
  let entries: Array<{
    extra?: null | string;
    label: string;
    unit: string;
    value: number;
  }> = [];

  if (
    result?.dataShape === 'RANK' ||
    (Array.isArray(rawRecord.items) &&
      rawRecord.items[0] &&
      typeof rawRecord.items[0] === 'object' &&
      'label' in rawRecord.items[0])
  ) {
    const rankData = payload as RankMetricData;
    entries = (rankData.items ?? []).map((item) => ({
      extra: item.extra ?? null,
      label: item.label,
      unit: item.unit?.trim() || defaultUnit,
      value: Number(item.value) || 0,
    }));
  } else if (Array.isArray(rawRecord.items)) {
    const propData = payload as CategoryProportionMetricData;
    entries = (propData.items ?? []).map((item) => ({
      label: item.name,
      unit: defaultUnit,
      value: Number(item.value) || 0,
    }));
  }

  const sorted = entries.toSorted((a, b) => b.value - a.value).slice(0, topN);
  let maxVal = 0;
  for (const item of sorted) {
    maxVal = Math.max(maxVal, Math.abs(item.value));
  }
  return sorted.map((item) => ({
    ...item,
    ratio:
      maxVal > 0
        ? Math.max(
            4,
            Math.min(100, Math.round((Math.abs(item.value) / maxVal) * 100)),
          )
        : 0,
  }));
}

/**
 * 提取 KPI 指标结构（仅当存在 `value` 字段时返回）。
 */
export function extractKpiData(
  result?: null | ScreenWidgetMetricResultVO,
): KpiMetricData | null {
  const data = result?.data;
  if (!data || typeof data !== 'object' || !('value' in data)) {
    return null;
  }
  return data as KpiMetricData;
}

/**
 * 根据卡片视觉形态与标准化结果构建安全的 ECharts 配置（`line` / `bar` / `pie` / `gauge`）。
 */
export function buildWidgetChartOption(
  cardType: ScreenCardType,
  visualConfig: ScreenWidgetVisualConfig,
  result: null | ScreenWidgetMetricResultVO | undefined,
  theme: ScreenThemeCode,
  streamWindow?: null | {
    categories: string[];
    series: Array<{ data: number[]; name: string }>;
  },
): ECOption {
  const isLight = theme === 'ateng-light';
  let palette: string[];
  if (visualConfig.colors && visualConfig.colors.length > 0) {
    palette = visualConfig.colors;
  } else if (visualConfig.accentColor) {
    const accent = visualConfig.accentColor;
    palette = [accent, ...SCREEN_DEFAULT_PALETTE.filter((c) => c !== accent)];
  } else {
    palette = [...SCREEN_DEFAULT_PALETTE];
  }
  const textColor = isLight ? '#334155' : '#cbd5e1';
  const primaryText = isLight ? '#0f172a' : '#f1f5f9';
  const splitLineColor = isLight
    ? 'rgba(15, 23, 42, 0.08)'
    : 'rgba(148, 163, 184, 0.14)';

  if (cardType === 'line' || cardType === 'bar') {
    const isBar = cardType === 'bar';
    const rawSeriesData =
      result?.data &&
      typeof result.data === 'object' &&
      'categories' in result.data
        ? (result.data as TimeSeriesMetricData)
        : null;
    const propFallback =
      !rawSeriesData &&
      result?.data &&
      typeof result.data === 'object' &&
      'items' in result.data
        ? (result.data as CategoryProportionMetricData)
        : null;

    let categories: string[] = [];
    if (streamWindow) {
      categories = streamWindow.categories;
    } else if (rawSeriesData) {
      categories = rawSeriesData.categories ?? [];
    } else if (propFallback?.items) {
      categories = propFallback.items.map((item) => item.name);
    }

    const resolveSeriesOption = (
      name: string,
      data: number[],
      idx: number,
    ) => ({
      areaStyle:
        !isBar && visualConfig.areaStyle ? { opacity: 0.18 } : undefined,
      barMaxWidth: isBar ? 22 : undefined,
      // 实时流场景为柱状图绑定稳定槽位 id，防止时间刻度滚动时 ECharts 误判为新增柱条并从 0 重新生长
      data:
        isBar && streamWindow
          ? data.map((val, pointIdx) => ({
              id: `slot-${pointIdx}`,
              value: val,
            }))
          : data,
      itemStyle: {
        borderRadius: isBar ? [4, 4, 0, 0] : undefined,
        color: palette[idx % palette.length],
      },
      name,
      showSymbol: false,
      smooth: isBar ? undefined : visualConfig.smooth !== false,
      type: cardType,
    });

    let seriesList: ReturnType<typeof resolveSeriesOption>[];
    if (streamWindow) {
      seriesList = streamWindow.series.map((s, idx) =>
        resolveSeriesOption(s.name, s.data, idx),
      );
    } else if (rawSeriesData) {
      seriesList = (rawSeriesData.series ?? []).map((s, idx) =>
        resolveSeriesOption(
          s.name,
          (s.values ?? []).map((v) => Number(v) || 0),
          idx,
        ),
      );
    } else {
      seriesList = [
        resolveSeriesOption(
          '数值',
          (propFallback?.items ?? []).map((item) => Number(item.value) || 0),
          0,
        ),
      ];
    }

    const unit =
      visualConfig.unit?.trim() ||
      rawSeriesData?.unit ||
      propFallback?.unit ||
      '';

    return {
      animationDuration: streamWindow ? 320 : 400,
      animationDurationUpdate: 320,
      animationEasingUpdate: 'cubicOut',
      color: palette,
      grid: {
        bottom: 22,
        containLabel: true,
        left: 16,
        right: 24,
        top:
          seriesList.length > 1 && visualConfig.showLegend !== false ? 30 : 18,
      },
      legend:
        visualConfig.showLegend === false || seriesList.length <= 1
          ? undefined
          : {
              right: 8,
              textStyle: { color: textColor, fontSize: 11 },
              top: 0,
            },
      series: seriesList,
      tooltip: {
        trigger: 'axis',
      },
      xAxis: {
        axisLabel: { color: textColor, fontSize: 11 },
        axisLine: { lineStyle: { color: splitLineColor } },
        boundaryGap: isBar,
        data: categories,
        type: 'category',
      },
      yAxis: {
        axisLabel: { color: textColor, fontSize: 11 },
        name: unit,
        nameTextStyle: { color: textColor, fontSize: 11 },
        splitLine: { lineStyle: { color: splitLineColor } },
        type: 'value',
      },
    };
  }

  if (cardType === 'pie') {
    const propData =
      result?.data && typeof result.data === 'object' && 'items' in result.data
        ? (result.data as CategoryProportionMetricData)
        : null;
    const unit = visualConfig.unit?.trim() || propData?.unit || '';
    const pieData = (propData?.items ?? []).map((item) => ({
      name: item.name,
      value: Number(item.value) || 0,
    }));

    return {
      animationDuration: 400,
      animationDurationUpdate: 320,
      animationEasingUpdate: 'cubicOut',
      color: palette,
      legend:
        visualConfig.showLegend === false
          ? undefined
          : {
              bottom: 4,
              textStyle: { color: textColor, fontSize: 11 },
            },
      series: [
        {
          center: ['50%', visualConfig.showLegend === false ? '52%' : '45%'],
          data: pieData,
          itemStyle: {
            borderColor: isLight ? '#ffffff' : '#0f172a',
            borderRadius: 5,
            borderWidth: 2,
          },
          label: {
            color: primaryText,
            fontSize: 11,
            formatter: '{b}: {d}%',
          },
          radius: ['44%', '72%'],
          type: 'pie',
        },
      ],
      tooltip: {
        formatter: unit ? `{b}: {c}${unit} ({d}%)` : '{b}: {c} ({d}%)',
        trigger: 'item',
      },
    };
  }

  if (cardType === 'gauge') {
    const gaugeData =
      result?.data && typeof result.data === 'object' && 'value' in result.data
        ? (result.data as GaugeMetricData)
        : null;
    const val = Number(gaugeData?.value ?? 0) || 0;
    const min = Number(gaugeData?.min ?? 0) || 0;
    const max = Number(gaugeData?.max ?? 100) || 100;
    const unit = visualConfig.unit?.trim() || gaugeData?.unit || '%';
    const warn = visualConfig.thresholdWarn ?? 70;
    const danger = visualConfig.thresholdDanger ?? 90;
    let activeColor = visualConfig.accentColor || '#38bdf8';
    if (val >= danger) {
      activeColor = '#f43f5e';
    } else if (val >= warn) {
      activeColor = '#f59e0b';
    }

    return {
      animationDuration: 400,
      animationDurationUpdate: 320,
      animationEasingUpdate: 'cubicOut',
      series: [
        {
          axisLabel: { color: textColor, distance: 16, fontSize: 10 },
          axisLine: {
            lineStyle: {
              color: [[1, splitLineColor]],
              width: 12,
            },
          },
          axisTick: { show: false },
          data: [
            {
              value: Number(
                val.toFixed(clampInt(visualConfig.decimals, 0, 6, 1)),
              ),
            },
          ],
          detail: {
            color: isLight ? '#0f172a' : '#f8fafc',
            fontSize: 22,
            fontWeight: 600,
            formatter: `{value}${unit}`,
            offsetCenter: [0, '8%'],
            valueAnimation: true,
          },
          max,
          min,
          pointer: { show: false },
          progress: {
            itemStyle: { color: activeColor },
            show: true,
            width: 12,
          },
          splitLine: { length: 8, lineStyle: { color: textColor, width: 1.5 } },
          type: 'gauge',
        },
      ],
    };
  }

  return {};
}
