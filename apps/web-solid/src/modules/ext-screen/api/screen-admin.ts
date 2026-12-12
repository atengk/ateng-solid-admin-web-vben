import type {
  ScreenCreateRequest,
  ScreenDetailVO,
  ScreenExportVO,
  ScreenImportRequest,
  ScreenPageItemVO,
  ScreenPageQuery,
  ScreenRuntimeMode,
  ScreenRuntimeVO,
  ScreenShareCreatedVO,
  ScreenShareCreateRequest,
  ScreenShareVO,
  ScreenSnapshotVO,
  ScreenStatus,
  ScreenThemeCode,
  ScreenUpdateRequest,
  ScreenVersionActionRequest,
  ScreenWsTicketRequest,
  ScreenWsTicketVO,
} from './types';

import type { AdminRequestConfig, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * VBen 实时数据大屏管理端受保护 HTTP API 封装（`/admin/ext/screen/**`）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

const ADMIN_SCREEN_BASE = '/admin/ext/screen';

function toRequiredId(value: unknown, fallback = ''): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint'
  ) {
    const trimmed = String(value).trim();
    return trimmed || fallback;
  }
  return fallback;
}

function toSafeNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeStatus(value: unknown): ScreenStatus {
  if (value === 'PUBLISHED' || value === 'OFFLINE') {
    return value;
  }
  return 'DRAFT';
}

function normalizeTheme(value: unknown): ScreenThemeCode {
  if (value === 'ateng-dark' || value === 'ateng-light') {
    return value;
  }
  return 'ateng-screen-dark';
}

function normalizeRuntimeMode(value: unknown): ScreenRuntimeMode {
  return value === 'draft' ? 'draft' : 'published';
}

function normalizePageItem(item: ScreenPageItemVO): ScreenPageItemVO {
  return {
    ...item,
    activeShareCount: toSafeNumber(item.activeShareCount, 0),
    canvasHeight: toSafeNumber(item.canvasHeight, 1080),
    canvasWidth: toSafeNumber(item.canvasWidth, 1920),
    draftVersion: toSafeNumber(item.draftVersion, 1),
    hasUnpublishedChanges: item.hasUnpublishedChanges ?? false,
    id: toRequiredId(item.id),
    onlineViewerCount: toSafeNumber(item.onlineViewerCount, 0),
    publishedVersion: toSafeNumber(item.publishedVersion, 0),
    status: normalizeStatus(item.status),
    themeCode: normalizeTheme(item.themeCode),
    version: toSafeNumber(item.version, 0),
  };
}

function normalizeDetail(item: ScreenDetailVO): ScreenDetailVO {
  return {
    ...normalizePageItem(item),
    draftSchema: item.draftSchema ?? null,
    publishedSchema: item.publishedSchema ?? null,
  };
}

function normalizeShareVO(item: ScreenShareVO): ScreenShareVO {
  return {
    ...item,
    id: toRequiredId(item.id),
    onlineCount: toSafeNumber(item.onlineCount, 0),
    passcodeRequired: item.passcodeRequired ?? false,
    revoked: item.revoked ?? false,
    screenId: toRequiredId(item.screenId),
  };
}

/**
 * 分页查询当前工作租户下的大屏列表。
 */
export async function getScreenPageApi(
  params?: ScreenPageQuery,
): Promise<PageResult<ScreenPageItemVO>> {
  const page = await requestClient.get<PageResult<ScreenPageItemVO>>(
    `${ADMIN_SCREEN_BASE}/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizePageItem(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询单个大屏详情（含草稿与已发布双版本结构）。
 */
export async function getScreenDetailApi(id: string): Promise<ScreenDetailVO> {
  const detail = await requestClient.get<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}`,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return normalizeDetail(detail);
}

/**
 * 新建实时数据大屏（支持勾选一键套用开箱示例模板）。
 */
export async function createScreenApi(
  data: ScreenCreateRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.post<ScreenDetailVO>(
    ADMIN_SCREEN_BASE,
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return normalizeDetail(detail);
}

/**
 * 编辑大屏基础元信息。
 */
export async function updateScreenApi(
  id: string,
  data: ScreenUpdateRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.put<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}`,
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return normalizeDetail(detail);
}

/**
 * 逻辑删除大屏并级联软删关联投屏分享。
 */
export async function deleteScreenApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 放弃未发布草稿修改并还原为最近一次已发布快照。
 */
export async function discardScreenDraftApi(
  id: string,
  data?: ScreenVersionActionRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.post<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/draft/discard`,
    data,
  );
  return normalizeDetail(detail);
}

/**
 * 发布或重新发布大屏快照。
 */
export async function publishScreenApi(
  id: string,
  data?: ScreenVersionActionRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.post<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/publish`,
    data,
  );
  return normalizeDetail(detail);
}

/**
 * 下线已发布大屏并即时踢断关联投屏在线连接。
 */
export async function offlineScreenApi(
  id: string,
  data?: ScreenVersionActionRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.post<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/offline`,
    data,
  );
  return normalizeDetail(detail);
}

/**
 * 导入脱敏大屏 JSON 载体（新建或覆盖已有草稿）。
 */
export async function importScreenApi(
  data: ScreenImportRequest,
): Promise<ScreenDetailVO> {
  const detail = await requestClient.post<ScreenDetailVO>(
    `${ADMIN_SCREEN_BASE}/import`,
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return normalizeDetail(detail);
}

/**
 * 导出脱敏可移植的大屏 JSON 载体。
 */
export async function exportScreenApi(id: string): Promise<ScreenExportVO> {
  return await requestClient.get<ScreenExportVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/export`,
  );
}

/**
 * 获取管理端运行态元信息与画布结构。
 */
export async function getScreenRuntimeApi(
  id: string,
  mode: ScreenRuntimeMode = 'published',
): Promise<ScreenRuntimeVO> {
  const runtime = await requestClient.get<ScreenRuntimeVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/runtime`,
    {
      params: { mode },
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    ...runtime,
    mode: normalizeRuntimeMode(runtime.mode),
    realtimeEnabled: runtime.realtimeEnabled ?? false,
    screenId: toRequiredId(runtime.screenId),
    status: normalizeStatus(runtime.status),
    version: toSafeNumber(runtime.version, 1),
  };
}

/**
 * 批量采集运行态整屏首帧或降级轮询指标快照。
 */
export async function getScreenSnapshotApi(
  id: string,
  mode: ScreenRuntimeMode = 'published',
): Promise<ScreenSnapshotVO> {
  const snapshot = await requestClient.post<ScreenSnapshotVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(id.trim())}/metrics/snapshot`,
    undefined,
    {
      params: { mode },
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    ...snapshot,
    items: Array.isArray(snapshot.items) ? snapshot.items : [],
    mode: normalizeRuntimeMode(snapshot.mode),
    screenId: toRequiredId(snapshot.screenId),
    version: toSafeNumber(snapshot.version, 1),
  };
}

/**
 * 基于当前管理端会话与工作租户签发 15 秒一次性 rtkt_ WS 握手短票据。
 */
export async function issueAdminScreenWsTicketApi(
  data?: ScreenWsTicketRequest,
): Promise<ScreenWsTicketVO> {
  return await requestClient.post<ScreenWsTicketVO>(
    `${ADMIN_SCREEN_BASE}/ws-ticket`,
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 列出指定大屏关联的脱敏投屏分享记录。
 */
export async function getScreenSharesApi(
  screenId: string,
): Promise<ScreenShareVO[]> {
  const shares = await requestClient.get<ScreenShareVO[]>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(screenId.trim())}/shares`,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return Array.isArray(shares)
    ? shares.map((row) => normalizeShareVO(row))
    : [];
}

/**
 * 创建受控免登录投屏分享（仅本次返回一次性明文 shareToken 与 sharePath）。
 */
export async function createScreenShareApi(
  screenId: string,
  data: ScreenShareCreateRequest,
): Promise<ScreenShareCreatedVO> {
  const created = await requestClient.post<ScreenShareCreatedVO>(
    `${ADMIN_SCREEN_BASE}/${encodeURIComponent(screenId.trim())}/shares`,
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    ...normalizeShareVO(created),
    sharePath: created.sharePath,
    shareToken: created.shareToken,
  };
}

/**
 * 手动撤销指定投屏分享并即时踢断全部在线投屏连接。
 */
export async function revokeScreenShareApi(shareId: string): Promise<void> {
  await requestClient.post<unknown>(
    `${ADMIN_SCREEN_BASE}/shares/${encodeURIComponent(shareId.trim())}/revoke`,
  );
}

/**
 * 逻辑删除指定投屏分享并即时清理在线连接与访问凭证。
 */
export async function deleteScreenShareApi(shareId: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_SCREEN_BASE}/shares/${encodeURIComponent(shareId.trim())}`,
  );
}
