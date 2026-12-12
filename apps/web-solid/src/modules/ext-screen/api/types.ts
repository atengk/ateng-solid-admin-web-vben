import type { PageQuery } from '#/api';

/**
 * VBen 实时数据大屏管理端与公开投屏端强类型契约定义（1:1 对齐后端 `ext-screen` 协议与 `ScreenSchema v1`）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/** 大屏生命周期状态 */
export type ScreenStatus = 'DRAFT' | 'OFFLINE' | 'PUBLISHED';

/** 大屏标准卡片视觉形态（小写枚举） */
export type ScreenCardType = 'bar' | 'gauge' | 'kpi' | 'line' | 'pie' | 'rank';

/** 指标数据规范形态（对齐后端 MetricDataShape） */
export type MetricDataShape =
  | 'CATEGORY_PROPORTION'
  | 'GAUGE'
  | 'KPI'
  | 'RANK'
  | 'TIME_SERIES';

/** 大屏自适应缩放模式 */
export type ScreenScaleMode = 'fill' | 'fit' | 'width';

/** 大屏画布主题编码 */
export type ScreenThemeCode =
  | 'ateng-dark'
  | 'ateng-light'
  | 'ateng-screen-dark';

/** 大屏运行态视角模式 */
export type ScreenRuntimeMode = 'draft' | 'published';

/** KPI 数字指标载荷 */
export interface KpiMetricData {
  delta?: null | number | string;
  subtitle?: null | string;
  target?: null | number | string;
  trend?: null | string;
  unit?: null | string;
  value: number | string;
}

/** 时序折线/柱状图单个序列 */
export interface TimeSeriesItem {
  name: string;
  values: Array<number | string>;
}

/** 时序指标载荷 */
export interface TimeSeriesMetricData {
  categories: string[];
  series: TimeSeriesItem[];
  unit?: null | string;
}

/** 分类占比单个条目 */
export interface CategoryProportionItem {
  name: string;
  value: number | string;
}

/** 分类占比指标载荷 */
export interface CategoryProportionMetricData {
  items: CategoryProportionItem[];
  unit?: null | string;
}

/** 仪表盘进度指标载荷 */
export interface GaugeMetricData {
  max?: null | number | string;
  min?: null | number | string;
  unit?: null | string;
  value: number | string;
}

/** 排行榜单个条目 */
export interface RankMetricItem {
  extra?: null | string;
  label: string;
  unit?: null | string;
  value: number | string;
}

/** 排行榜指标载荷 */
export interface RankMetricData {
  items: RankMetricItem[];
  unit?: null | string;
}

/** 卡片白名单视觉配置 */
export interface ScreenWidgetVisualConfig {
  accentColor?: null | string;
  areaStyle?: boolean | null;
  colors?: null | string[];
  decimals?: null | number;
  maxPoints?: null | number;
  showLegend?: boolean | null;
  showSubtitle?: boolean | null;
  showTrend?: boolean | null;
  smooth?: boolean | null;
  thresholdDanger?: null | number;
  thresholdWarn?: null | number;
  topN?: null | number;
  unit?: null | string;
}

/** 大屏卡片业务与指标绑定载荷 */
export interface ScreenWidgetData {
  cardType: ScreenCardType;
  metricCode: string;
  params: Record<string, boolean | number | string>;
  refreshIntervalSec: number;
  title: string;
  visualConfig: ScreenWidgetVisualConfig;
}

/** 大屏网格卡片配置节点（兼容只读 24 列 CSS Grid） */
export interface ScreenWidgetConfig {
  data: ScreenWidgetData;
  h: number;
  id: string;
  locked?: boolean;
  minH?: number;
  minW?: number;
  w: number;
  x: number;
  y: number;
}

/** 大屏画布几何与主题配置 */
export interface ScreenCanvasConfig {
  backgroundColor: string;
  columns: 24;
  gap: number;
  height: number;
  rowHeight: number;
  scaleMode: ScreenScaleMode;
  showHeader: boolean;
  subtitle?: null | string;
  theme: ScreenThemeCode;
  width: number;
}

/** ScreenSchema v1 画布顶层结构 */
export interface ScreenSchema {
  canvas: ScreenCanvasConfig;
  version: 1;
  widgets: ScreenWidgetConfig[];
}

/** 大屏分页筛选参数 */
export interface ScreenPageQuery extends PageQuery {
  screenCode?: string;
  screenName?: string;
  status?: ScreenStatus;
}

/** 大屏列表分页条目视图 */
export interface ScreenPageItemVO {
  activeShareCount: number;
  canvasHeight: number;
  canvasWidth: number;
  createTime: string;
  description?: null | string;
  draftVersion: number;
  hasUnpublishedChanges: boolean;
  id: string;
  onlineViewerCount: number;
  publishedTime?: null | string;
  publishedVersion: number;
  screenCode: string;
  screenName: string;
  status: ScreenStatus;
  themeCode: ScreenThemeCode;
  updateTime: string;
  version: number;
}

/** 大屏详情视图（含物理隔离的草稿与已发布双画布） */
export interface ScreenDetailVO extends ScreenPageItemVO {
  draftSchema: null | ScreenSchema;
  publishedSchema: null | ScreenSchema;
}

/** 新建大屏请求体 */
export interface ScreenCreateRequest {
  applyDefaultTemplate?: boolean;
  canvasHeight?: number;
  canvasWidth?: number;
  description?: string;
  draftSchema?: ScreenSchema;
  screenCode: string;
  screenName: string;
  themeCode?: ScreenThemeCode;
}

/** 编辑大屏元信息请求体 */
export interface ScreenUpdateRequest {
  canvasHeight?: number;
  canvasWidth?: number;
  description?: string;
  screenName: string;
  themeCode?: ScreenThemeCode;
  version?: number;
}

/** 发布/下线/放弃草稿版本动作请求体 */
export interface ScreenVersionActionRequest {
  version?: number;
}

/** 导入脱敏大屏 JSON 请求体 */
export interface ScreenImportRequest {
  description?: string;
  format?: string;
  mode: 'CREATE' | 'OVERWRITE_DRAFT';
  schema: ScreenSchema;
  screenCode?: string;
  screenName?: string;
  targetScreenId?: string;
  version?: number;
}

/** 脱敏可移植大屏 JSON 导出视图 */
export interface ScreenExportVO {
  description?: null | string;
  exportedAt: string;
  format: string;
  schema: ScreenSchema;
  schemaVersion: number;
  screenCode: string;
  screenName: string;
}

/** 单张大屏卡片指标采样结果项 */
export interface ScreenWidgetMetricResultVO {
  data?: unknown;
  dataShape?: MetricDataShape | null;
  errorMsg?: null | string;
  metricCode: string;
  sampledAt?: null | string;
  widgetKey: string;
}

/** 管理端运行态元信息与画布响应视图 */
export interface ScreenRuntimeVO {
  groupId: string;
  mode: ScreenRuntimeMode;
  realtimeEnabled: boolean;
  schema: ScreenSchema;
  screenId: string;
  screenName: string;
  status: ScreenStatus;
  version: number;
  wsPath: string;
}

/** 整屏指标快照响应视图 */
export interface ScreenSnapshotVO {
  items: ScreenWidgetMetricResultVO[];
  mode: ScreenRuntimeMode;
  sampledAt: string;
  screenId: string;
  version: number;
}

/** 管理端签发 WS 短票据请求体 */
export interface ScreenWsTicketRequest {
  mode?: ScreenRuntimeMode;
  screenId?: string;
}

/** 一次性 WS 握手短票据响应视图 */
export interface ScreenWsTicketVO {
  endpointId: string;
  expiresInSeconds: number;
  ticket: string;
  wsPath: string;
}

/** 大屏投屏分享脱敏列表项视图 */
export interface ScreenShareVO {
  createTime: string;
  expireTime?: null | string;
  id: string;
  lastAccessTime?: null | string;
  onlineCount: number;
  passcodeRequired: boolean;
  revoked: boolean;
  screenId: string;
  shareName: string;
  tokenPrefix: string;
}

/** 新建投屏分享请求体 */
export interface ScreenShareCreateRequest {
  expireTime?: null | string;
  passcode?: string;
  shareName: string;
}

/** 新建投屏分享一次性明文响应视图 */
export interface ScreenShareCreatedVO extends ScreenShareVO {
  sharePath: string;
  shareToken: string;
}

/** 公开免登录投屏前置元数据视图（未解锁前不含画布与指标） */
export interface PublicScreenMetaVO {
  canvasHeight: number;
  canvasWidth: number;
  passcodeRequired: boolean;
  screenName: string;
  shareName: string;
  themeCode: ScreenThemeCode;
}

/** 公开免登录投屏解锁请求体 */
export interface PublicScreenUnlockRequest {
  passcode?: string;
}

/** 公开免登录投屏解锁响应视图 */
export interface PublicScreenUnlockVO {
  accessExpiresInSeconds: number;
  groupId: string;
  publishedVersion: number;
  realtimeEnabled: boolean;
  schema: ScreenSchema;
  screenId: string;
  screenName: string;
  shareAccessToken: string;
  wsPath: string;
  wsTicket?: null | string;
}

/** WS 下行指标帧载荷（event: screen:metrics） */
export interface ScreenMetricsFramePayload {
  items: ScreenWidgetMetricResultVO[];
  mode: ScreenRuntimeMode;
  screenId: string;
}

/** WS 下行大屏发布刷新帧载荷（event: screen:published） */
export interface ScreenPublishedFramePayload {
  publishedAt?: string;
  publishedVersion?: number;
  screenId: string;
  status: string;
}

/** WS 下行大屏下线帧载荷（event: screen:offline） */
export interface ScreenOfflineFramePayload {
  offlineAt?: string;
  screenId: string;
  status: string;
}
