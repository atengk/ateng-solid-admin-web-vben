import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * VBen 跨平台桌面端发版与终端治理管理台 HTTP API 与强类型契约
 * （1:1 对齐服务端 `/admin/ext/desktop/releases/**` 与 `/admin/ext/desktop/devices/**`）。
 *
 * @author Ateng
 * @since 2026-12-30
 */

/** 桌面端更新发布通道（stable 正式版 / beta 测试版）。 */
export type DesktopChannel = 'beta' | 'stable';

/** Tauri 目标操作系统标识（windows / darwin / linux）。 */
export type DesktopTarget = 'darwin' | 'linux' | 'windows';

/** Tauri 目标 CPU 架构标识（x86_64 / aarch64）。 */
export type DesktopArch = 'aarch64' | 'x86_64';

/** 桌面版本发布状态（0 已发布 / 1 草稿或下线）。 */
export type DesktopReleaseStatus = 0 | 1;

/** 桌面终端操作系统类型枚举值。 */
export type DesktopOsType = 'LINUX' | 'MACOS' | 'WINDOWS';

/** 桌面终端 4 态信任与远程擦除状态。 */
export type DesktopDeviceTrustStatus =
  | 'ACTIVE'
  | 'REVOKED'
  | 'WIPE_PENDING'
  | 'WIPED';

/** 平台桌面版本发布分页查询参数。 */
export interface DesktopReleasePageQuery extends PageQuery {
  arch?: DesktopArch;
  channel?: DesktopChannel;
  keyword?: string;
  status?: DesktopReleaseStatus;
  target?: DesktopTarget;
}

/** 平台桌面版本发布视图对象（64 位主键统一 string）。 */
export interface DesktopReleaseVO {
  arch: string;
  channel: string;
  createBy?: null | string;
  createTime?: null | string;
  downloadUrl: string;
  id: string;
  minSupportedVersion?: null | string;
  publishTime?: null | string;
  releaseNotes?: null | string;
  remark?: null | string;
  signature: string;
  status: DesktopReleaseStatus;
  target: string;
  updateBy?: null | string;
  updateTime?: null | string;
  version: string;
}

/** 新增平台桌面版本发布请求参数。 */
export interface DesktopReleaseCreateRequest {
  arch: DesktopArch;
  channel: DesktopChannel;
  downloadUrl: string;
  minSupportedVersion?: null | string;
  releaseNotes?: null | string;
  remark?: null | string;
  signature: string;
  status?: DesktopReleaseStatus;
  target: DesktopTarget;
  version: string;
}

/** 编辑平台桌面版本发布请求参数（清空可选文本字段规范提交 null）。 */
export interface DesktopReleaseUpdateRequest {
  arch?: DesktopArch;
  channel?: DesktopChannel;
  downloadUrl: string;
  minSupportedVersion?: null | string;
  releaseNotes?: null | string;
  remark?: null | string;
  signature: string;
  status?: DesktopReleaseStatus;
  target?: DesktopTarget;
  version: string;
}

/** 切换桌面版本发布/下线状态请求参数。 */
export interface DesktopReleaseStatusRequest {
  status: DesktopReleaseStatus;
}

/** 租户桌面终端信任台账分页查询参数。 */
export interface DesktopDevicePageQuery extends PageQuery {
  keyword?: string;
  osType?: DesktopOsType;
  trustStatus?: DesktopDeviceTrustStatus;
}

/** 桌面终端信任与远程擦除审计台账视图对象（不含任何防伪密钥字段）。 */
export interface DesktopDeviceVO {
  appVersion: string;
  arch?: null | string;
  channel: string;
  createTime?: null | string;
  currentDevice?: boolean | null;
  deviceId: string;
  deviceName?: null | string;
  id: string;
  lastHeartbeatTime: string;
  lastIp?: null | string;
  osType: string;
  osVersion?: null | string;
  revokedBy?: null | string;
  revokedTime?: null | string;
  revokeReason?: null | string;
  trustStatus: string;
  updateTime?: null | string;
  userId: string;
  username: string;
  wipedAt?: null | string;
  wipeRequestedBy?: null | string;
  wipeRequestedTime?: null | string;
}

/** 桌面终端吊销或发起远程安全擦除请求参数。 */
export interface DesktopDeviceActionRequest {
  reason?: null | string;
}

const ADMIN_DESKTOP_RELEASES_BASE = '/admin/ext/desktop/releases';
const ADMIN_DESKTOP_DEVICES_BASE = '/admin/ext/desktop/devices';
const SILENT_ERROR_CONFIG: AdminRequestConfig = { silentError: true };

function toStringId(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return '';
}

function toReleaseStatus(value: unknown): DesktopReleaseStatus {
  return Number(value) === 0 ? 0 : 1;
}

function encodeIdSegment(id: string): string {
  return encodeURIComponent(id.trim());
}

function normalizeDesktopRelease(item: DesktopReleaseVO): DesktopReleaseVO {
  return {
    ...item,
    arch: item.arch ?? 'x86_64',
    channel: item.channel ?? 'stable',
    createBy: item.createBy ?? null,
    createTime: item.createTime ?? null,
    downloadUrl: item.downloadUrl ?? '',
    id: toStringId(item.id),
    minSupportedVersion: item.minSupportedVersion ?? null,
    publishTime: item.publishTime ?? null,
    releaseNotes: item.releaseNotes ?? null,
    remark: item.remark ?? null,
    signature: item.signature ?? '',
    status: toReleaseStatus(item.status),
    target: item.target ?? 'windows',
    updateBy: item.updateBy ?? null,
    updateTime: item.updateTime ?? null,
    version: item.version ?? '',
  };
}

function normalizeDesktopDevice(item: DesktopDeviceVO): DesktopDeviceVO {
  return {
    ...item,
    appVersion: item.appVersion ?? '',
    arch: item.arch ?? null,
    channel: item.channel ?? 'stable',
    createTime: item.createTime ?? null,
    currentDevice: item.currentDevice ?? false,
    deviceId: item.deviceId ?? '',
    deviceName: item.deviceName ?? null,
    id: toStringId(item.id),
    lastHeartbeatTime: item.lastHeartbeatTime ?? '',
    lastIp: item.lastIp ?? null,
    osType: item.osType ?? 'WINDOWS',
    osVersion: item.osVersion ?? null,
    revokedBy: item.revokedBy ?? null,
    revokedTime: item.revokedTime ?? null,
    revokeReason: item.revokeReason ?? null,
    trustStatus: item.trustStatus ?? 'ACTIVE',
    updateTime: item.updateTime ?? null,
    userId: toStringId(item.userId),
    username: item.username ?? '',
    wipedAt: item.wipedAt ?? null,
    wipeRequestedBy: item.wipeRequestedBy ?? null,
    wipeRequestedTime: item.wipeRequestedTime ?? null,
  };
}

// ==================== 1. 平台版本发布管理（菜单 68100） ====================

/** 分页查询平台桌面版本发布列表。 */
export async function getDesktopReleasePageApi(
  params?: DesktopReleasePageQuery,
): Promise<PageResult<DesktopReleaseVO>> {
  const page = await requestClient.get<PageResult<DesktopReleaseVO>>(
    `${ADMIN_DESKTOP_RELEASES_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeDesktopRelease(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询单条桌面版本发布详情。 */
export async function getDesktopReleaseDetailApi(
  id: string,
): Promise<DesktopReleaseVO> {
  const detail = await requestClient.get<DesktopReleaseVO>(
    `${ADMIN_DESKTOP_RELEASES_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopRelease(detail);
}

/** 新增桌面版本发布记录（缺省为草稿态 status=1，显式传 0 可直接发布）。 */
export async function createDesktopReleaseApi(
  data: DesktopReleaseCreateRequest,
): Promise<DesktopReleaseVO> {
  const created = await requestClient.post<DesktopReleaseVO>(
    ADMIN_DESKTOP_RELEASES_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopRelease(created);
}

/** 编辑桌面版本发布记录。 */
export async function updateDesktopReleaseApi(
  id: string,
  data: DesktopReleaseUpdateRequest,
): Promise<DesktopReleaseVO> {
  const updated = await requestClient.put<DesktopReleaseVO>(
    `${ADMIN_DESKTOP_RELEASES_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopRelease(updated);
}

/** 切换桌面版本发布（0）或下线（1）状态。 */
export async function updateDesktopReleaseStatusApi(
  id: string,
  status: DesktopReleaseStatus,
): Promise<DesktopReleaseVO> {
  const updated = await requestClient.put<DesktopReleaseVO>(
    `${ADMIN_DESKTOP_RELEASES_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies DesktopReleaseStatusRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopRelease(updated);
}

/** 逻辑删除草稿或下线态桌面版本（已发布版本将返回业务错码 129004）。 */
export async function deleteDesktopReleaseApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_DESKTOP_RELEASES_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}

// ==================== 2. 租户桌面终端治理（菜单 68200） ====================

/** 分页查询当前生效工作租户的桌面终端信任台账。 */
export async function getDesktopDevicePageApi(
  params?: DesktopDevicePageQuery,
): Promise<PageResult<DesktopDeviceVO>> {
  const page = await requestClient.get<PageResult<DesktopDeviceVO>>(
    `${ADMIN_DESKTOP_DEVICES_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeDesktopDevice(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询单条桌面终端审计详情。 */
export async function getDesktopDeviceDetailApi(
  id: string,
): Promise<DesktopDeviceVO> {
  const detail = await requestClient.get<DesktopDeviceVO>(
    `${ADMIN_DESKTOP_DEVICES_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopDevice(detail);
}

/** 管理端仅吊销终端信任（ACTIVE -> REVOKED）并强退该终端会话。 */
export async function revokeDesktopDeviceApi(
  id: string,
  data?: DesktopDeviceActionRequest,
): Promise<DesktopDeviceVO> {
  const updated = await requestClient.post<DesktopDeviceVO>(
    `${ADMIN_DESKTOP_DEVICES_BASE}/${encodeIdSegment(id)}/revoke`,
    data ?? {},
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopDevice(updated);
}

/** 管理端发起桌面终端远程安全擦除（ACTIVE|REVOKED -> WIPE_PENDING）并强退会话。 */
export async function wipeDesktopDeviceApi(
  id: string,
  data?: DesktopDeviceActionRequest,
): Promise<DesktopDeviceVO> {
  const updated = await requestClient.post<DesktopDeviceVO>(
    `${ADMIN_DESKTOP_DEVICES_BASE}/${encodeIdSegment(id)}/wipe`,
    data ?? {},
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopDevice(updated);
}

/** 管理端恢复桌面终端信任（REVOKED|WIPED -> ACTIVE）并清空旧密钥触发强制轮换。 */
export async function trustDesktopDeviceApi(
  id: string,
): Promise<DesktopDeviceVO> {
  const updated = await requestClient.put<DesktopDeviceVO>(
    `${ADMIN_DESKTOP_DEVICES_BASE}/${encodeIdSegment(id)}/trust`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
  return normalizeDesktopDevice(updated);
}
