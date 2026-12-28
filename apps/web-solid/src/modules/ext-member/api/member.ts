import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import { AdminApiError, createPageResult, requestClient } from '#/api';

/**
 * VBen C 端会员中心管理台 HTTP API 与强类型契约（1:1 对齐 `/admin/ext/member/**` 20 个运营端点）。
 *
 * @author Ateng
 * @since 2026-12-24
 */

/** 通用二进制开关标记（0 否 / 1 是）。 */
export type MemberBinaryFlag = 0 | 1;

/** 会员或终端应用状态（0 正常/启用，1 停用）。 */
export type MemberStatusValue = 0 | 1;

/** 会员性别编码（0 男，1 女，2 未知）。 */
export type MemberGenderValue = 0 | 1 | 2;

/** 会员注册渠道类型。 */
export type MemberRegisterChannel =
  | 'APPLE'
  | 'MOCK'
  | 'SMS'
  | 'WECHAT_APP'
  | 'WECHAT_MP';

/** 终端应用渠道类型（支持 WECHAT_MP / WECHAT_APP / APPLE / MOBILE_APP）。 */
export type MemberClientChannelType =
  | 'APPLE'
  | 'MOBILE_APP'
  | 'WECHAT_APP'
  | 'WECHAT_MP';

/** 原生 App 运行平台类型。 */
export type MemberAppPlatform = 'ANDROID' | 'IOS';

/** 原生 App 版本发布状态（0 已发布 / 1 草稿或下线）。 */
export type MemberAppVersionStatus = 0 | 1;

/** 微信小程序码版本标识。 */
export type MemberQrCodeEnvVersion = 'develop' | 'release' | 'trial';

/** 后台会员分页查询参数（phone 仅支持完整 11 位精确等值匹配）。 */
export interface MemberUserPageQuery extends PageQuery {
  createTimeEnd?: string;
  createTimeStart?: string;
  memberNo?: string;
  nickname?: string;
  phone?: string;
  registerChannel?: MemberRegisterChannel;
  status?: MemberStatusValue;
}

/** 会员外部渠道身份绑定视图对象（不含瞬时 session_key）。 */
export interface MemberIdentityVO {
  appId: string;
  boundTime: string;
  channelType: string;
  id: string;
  lastLoginTime?: null | string;
  memberId: string;
  openId: string;
  tenantId: string;
  unionId?: null | string;
}

/** 后台会员分页列表项视图对象（phone 经服务端脱敏）。 */
export interface MemberAdminPageItemVO {
  avatarUrl?: null | string;
  createTime: string;
  gender: MemberGenderValue;
  id: string;
  lastLoginIp?: null | string;
  lastLoginTime?: null | string;
  memberNo: string;
  nickname: string;
  phone?: null | string;
  registerChannel: string;
  remark?: null | string;
  status: MemberStatusValue;
  tenantId: string;
}

/** 后台会员详情视图对象（遵循 ADR-0007 返回明文手机号与渠道身份列表）。 */
export interface MemberAdminDetailVO extends MemberAdminPageItemVO {
  identities: MemberIdentityVO[];
  updateTime?: null | string;
}

/** 后台编辑会员资料请求参数（仅开放昵称与客服备注）。 */
export interface MemberUserUpdateRequest {
  nickname: string;
  remark?: null | string;
}

/** 后台切换会员或终端应用启停状态请求参数。 */
export interface MemberStatusUpdateRequest {
  status: MemberStatusValue;
}

/** 后台终端应用分页查询参数。 */
export interface MemberClientPageQuery extends PageQuery {
  appId?: string;
  channelType?: MemberClientChannelType;
  clientName?: string;
  status?: MemberStatusValue;
}

/** 后台终端应用配置视图对象（仅暴露不可逆 secretMasked 掩码）。 */
export interface MemberClientVO {
  appId: string;
  appleKeyId?: null | string;
  appleTeamId?: null | string;
  channelType: string;
  clientName: string;
  createTime: string;
  id: string;
  isDefault: MemberBinaryFlag;
  platformShared: MemberBinaryFlag;
  publicConfigJson: string;
  remark?: null | string;
  secretMasked?: null | string;
  status: MemberStatusValue;
  tenantId: string;
  updateTime: string;
}

/** 后台新增终端应用配置请求参数。 */
export interface MemberClientCreateRequest {
  appId: string;
  appleKeyId?: null | string;
  applePrivateKeyPem?: null | string;
  appleTeamId?: null | string;
  appSecret?: string;
  channelType: MemberClientChannelType;
  clientName: string;
  isDefault?: MemberBinaryFlag;
  platformShared?: MemberBinaryFlag;
  publicConfigJson?: null | string;
  remark?: null | string;
  status?: MemberStatusValue;
}

/** 后台编辑终端应用配置请求参数（锁定渠道与 AppID，密钥留空不传保留原密文）。 */
export interface MemberClientUpdateRequest {
  appId?: string;
  appleKeyId?: null | string;
  applePrivateKeyPem?: null | string;
  appleTeamId?: null | string;
  appSecret?: string;
  channelType?: MemberClientChannelType;
  clientName: string;
  isDefault?: MemberBinaryFlag;
  platformShared?: MemberBinaryFlag;
  publicConfigJson?: null | string;
  remark?: null | string;
}

/** 终端应用连通性探活结果视图对象（脱敏摘要）。 */
export interface MemberClientProbeVO {
  latencyMs: number;
  message: string;
  success: boolean;
}

/** 实时生成微信小程序码请求参数。 */
export interface MemberClientQrCodeRequest {
  envVersion?: MemberQrCodeEnvVersion;
  page?: null | string;
  scene: string;
  width?: number;
}

/** 后台原生 App 版本分页查询参数。 */
export interface MemberAppVersionPageQuery extends PageQuery {
  keyword?: string;
  platform?: MemberAppPlatform;
  status?: MemberAppVersionStatus;
}

/** 后台原生 App 版本发布视图对象。 */
export interface MemberAppVersionVO {
  createTime: string;
  downloadUrl: string;
  id: string;
  minSupportedCode: number;
  platform: string;
  publishTime?: null | string;
  remark?: null | string;
  status: MemberAppVersionStatus;
  tenantId: string;
  updateLog?: null | string;
  updateTime: string;
  versionCode: number;
  versionName: string;
}

/** 后台新增原生 App 版本请求参数。 */
export interface MemberAppVersionCreateRequest {
  downloadUrl: string;
  minSupportedCode: number;
  platform: MemberAppPlatform;
  remark?: null | string;
  status?: MemberAppVersionStatus;
  updateLog?: null | string;
  versionCode: number;
  versionName: string;
}

/** 后台编辑原生 App 版本请求参数。 */
export interface MemberAppVersionUpdateRequest {
  downloadUrl: string;
  minSupportedCode: number;
  platform?: MemberAppPlatform;
  remark?: null | string;
  status?: MemberAppVersionStatus;
  updateLog?: null | string;
  versionCode: number;
  versionName: string;
}

const ADMIN_MEMBER_USERS_BASE = '/admin/ext/member/users';
const ADMIN_MEMBER_CLIENTS_BASE = '/admin/ext/member/clients';
const ADMIN_MEMBER_VERSIONS_BASE = '/admin/ext/member/versions';
const QRCODE_EMPTY_ERROR_CODE = 127_016;

const SILENT_ERROR_CONFIG: AdminRequestConfig = { silentError: true };
const BLOB_SILENT_ERROR_CONFIG: AdminRequestConfig<Blob> = {
  responseType: 'blob',
  silentError: true,
};

function toStringId(value: unknown): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  return '';
}

function toStatusValue(value: unknown): MemberStatusValue {
  return Number(value) === 1 ? 1 : 0;
}

function toBinaryFlag(value: unknown): MemberBinaryFlag {
  return Number(value) === 1 ? 1 : 0;
}

function toGenderValue(value: unknown): MemberGenderValue {
  const num = Number(value);
  if (num === 0 || num === 1) {
    return num;
  }
  return 2;
}

function encodeIdSegment(id: string): string {
  return encodeURIComponent(id.trim());
}

function normalizeIdentity(item: MemberIdentityVO): MemberIdentityVO {
  return {
    ...item,
    appId: item.appId ?? '',
    boundTime: item.boundTime ?? '',
    channelType: item.channelType ?? '',
    id: toStringId(item.id),
    lastLoginTime: item.lastLoginTime ?? null,
    memberId: toStringId(item.memberId),
    openId: item.openId ?? '',
    tenantId: toStringId(item.tenantId),
    unionId: item.unionId ?? null,
  };
}

function normalizeMemberPageItem(
  item: MemberAdminPageItemVO,
): MemberAdminPageItemVO {
  return {
    ...item,
    avatarUrl: item.avatarUrl ?? null,
    createTime: item.createTime ?? '',
    gender: toGenderValue(item.gender),
    id: toStringId(item.id),
    lastLoginIp: item.lastLoginIp ?? null,
    lastLoginTime: item.lastLoginTime ?? null,
    memberNo: item.memberNo ?? '',
    nickname: item.nickname ?? '',
    phone: item.phone ?? null,
    registerChannel: item.registerChannel ?? '',
    remark: item.remark ?? null,
    status: toStatusValue(item.status),
    tenantId: toStringId(item.tenantId),
  };
}

function normalizeMemberDetail(item: MemberAdminDetailVO): MemberAdminDetailVO {
  return {
    ...normalizeMemberPageItem(item),
    identities: Array.isArray(item.identities)
      ? item.identities.map((entry) => normalizeIdentity(entry))
      : [],
    updateTime: item.updateTime ?? null,
  };
}

function normalizeMemberClient(item: MemberClientVO): MemberClientVO {
  return {
    ...item,
    appId: item.appId ?? '',
    appleKeyId: item.appleKeyId ?? null,
    appleTeamId: item.appleTeamId ?? null,
    channelType: item.channelType ?? 'WECHAT_MP',
    clientName: item.clientName ?? '',
    createTime: item.createTime ?? '',
    id: toStringId(item.id),
    isDefault: toBinaryFlag(item.isDefault),
    platformShared: toBinaryFlag(item.platformShared),
    publicConfigJson: item.publicConfigJson ?? '{}',
    remark: item.remark ?? null,
    secretMasked: item.secretMasked ?? null,
    status: toStatusValue(item.status),
    tenantId: toStringId(item.tenantId),
    updateTime: item.updateTime ?? '',
  };
}

function normalizeMemberAppVersion(
  item: MemberAppVersionVO,
): MemberAppVersionVO {
  return {
    ...item,
    createTime: item.createTime ?? '',
    downloadUrl: item.downloadUrl ?? '',
    id: toStringId(item.id),
    minSupportedCode: Number.isFinite(item.minSupportedCode)
      ? item.minSupportedCode
      : 0,
    platform: item.platform ?? 'ANDROID',
    publishTime: item.publishTime ?? null,
    remark: item.remark ?? null,
    status: toStatusValue(item.status),
    tenantId: toStringId(item.tenantId),
    updateLog: item.updateLog ?? null,
    updateTime: item.updateTime ?? '',
    versionCode: Number.isFinite(item.versionCode) ? item.versionCode : 0,
    versionName: item.versionName ?? '',
  };
}

async function sniffBlobJsonError(payload: unknown): Promise<void> {
  if (typeof Blob === 'undefined' || !(payload instanceof Blob)) {
    return;
  }
  const mime = payload.type.toLowerCase();
  if (
    !mime.includes('application/json') &&
    !mime.includes('application/problem+json')
  ) {
    return;
  }
  let rawText: string;
  try {
    rawText = await payload.text();
  } catch {
    return;
  }
  const text = rawText.trim();
  if (!text) {
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return;
  }
  if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    const numericCode = Number(record.code);
    const code = Number.isFinite(numericCode)
      ? numericCode
      : QRCODE_EMPTY_ERROR_CODE;
    let msg = '服务端返回业务错误，已阻止预览损坏图片';
    if (typeof record.msg === 'string' && record.msg.trim()) {
      msg = record.msg.trim();
    } else if (typeof record.message === 'string' && record.message.trim()) {
      msg = record.message.trim();
    }
    const traceId =
      typeof record.traceId === 'string' ? record.traceId : undefined;
    throw new AdminApiError({
      cause: record,
      code,
      msg,
      traceId,
    });
  }
}

/** 1. 分页查询当前租户会员列表（手机号仅支持完整 11 位精确匹配，出参脱敏）。 */
export async function getMemberUserPageApi(
  params?: MemberUserPageQuery,
): Promise<PageResult<MemberAdminPageItemVO>> {
  const page = await requestClient.get<PageResult<MemberAdminPageItemVO>>(
    `${ADMIN_MEMBER_USERS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeMemberPageItem(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 2. 查询会员详情（含 ADR-0007 明文手机号与已绑定渠道身份列表）。 */
export async function getMemberUserDetailApi(
  id: string,
): Promise<MemberAdminDetailVO> {
  const detail = await requestClient.get<MemberAdminDetailVO>(
    `${ADMIN_MEMBER_USERS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberDetail(detail);
}

/** 3. 编辑会员昵称与客服备注（禁止改号或改编号）。 */
export async function updateMemberUserApi(
  id: string,
  data: MemberUserUpdateRequest,
): Promise<MemberAdminDetailVO> {
  const detail = await requestClient.put<MemberAdminDetailVO>(
    `${ADMIN_MEMBER_USERS_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberDetail(detail);
}

/** 4. 切换会员启停状态（停用时服务端立即强退该会员全部端在线会话）。 */
export async function updateMemberUserStatusApi(
  id: string,
  status: MemberStatusValue,
): Promise<MemberAdminDetailVO> {
  const detail = await requestClient.put<MemberAdminDetailVO>(
    `${ADMIN_MEMBER_USERS_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies MemberStatusUpdateRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberDetail(detail);
}

/** 5. 主动强退会员全部 C 端设备在线会话。 */
export async function kickoutMemberUserApi(id: string): Promise<void> {
  await requestClient.post(
    `${ADMIN_MEMBER_USERS_BASE}/${encodeIdSegment(id)}/kickout`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
}

/** 6. 分页查询当前租户终端应用配置列表（仅含脱敏密钥掩码）。 */
export async function getMemberClientPageApi(
  params?: MemberClientPageQuery,
): Promise<PageResult<MemberClientVO>> {
  const page = await requestClient.get<PageResult<MemberClientVO>>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeMemberClient(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 7. 查询终端应用配置详情（不含明文或密文密钥）。 */
export async function getMemberClientDetailApi(
  id: string,
): Promise<MemberClientVO> {
  const detail = await requestClient.get<MemberClientVO>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberClient(detail);
}

/** 8. 新增终端应用配置。 */
export async function createMemberClientApi(
  data: MemberClientCreateRequest,
): Promise<MemberClientVO> {
  const created = await requestClient.post<MemberClientVO>(
    ADMIN_MEMBER_CLIENTS_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberClient(created);
}

/** 9. 编辑终端应用配置（锁定渠道与 AppID，密钥留空保留原密文）。 */
export async function updateMemberClientApi(
  id: string,
  data: MemberClientUpdateRequest,
): Promise<MemberClientVO> {
  const updated = await requestClient.put<MemberClientVO>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberClient(updated);
}

/** 10. 逻辑删除未绑定会员身份的终端应用（已绑定会抛出 127010）。 */
export async function deleteMemberClientApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}

/** 11. 切换终端应用启停状态并触发集群热驱逐。 */
export async function updateMemberClientStatusApi(
  id: string,
  status: MemberStatusValue,
): Promise<MemberClientVO> {
  const updated = await requestClient.put<MemberClientVO>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies MemberStatusUpdateRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberClient(updated);
}

/** 12. 将指定应用设为当前租户同渠道默认应用（事务内互斥清旧默认）。 */
export async function setDefaultMemberClientApi(
  id: string,
): Promise<MemberClientVO> {
  const updated = await requestClient.put<MemberClientVO>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}/default`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberClient(updated);
}

/** 13. 强制刷新微信令牌执行连通性探活（仅返回脱敏耗时摘要）。 */
export async function probeMemberClientApi(
  id: string,
): Promise<MemberClientProbeVO> {
  const res = await requestClient.post<MemberClientProbeVO>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}/probe`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
  const latency = res?.latencyMs;
  const success = res?.success ?? false;
  return {
    latencyMs:
      typeof latency === 'number' && Number.isFinite(latency) ? latency : 0,
    message: res?.message ?? (success ? '连通性探活成功' : '连通性探活未通过'),
    success,
  };
}

/** 14. 实时生成不落库微信小程序码 PNG 字节流（内置双态 JSON 异常嗅探）。 */
export async function generateMemberClientQrCodeApi(
  id: string,
  data: MemberClientQrCodeRequest,
): Promise<Blob> {
  const payload = await requestClient.post<unknown>(
    `${ADMIN_MEMBER_CLIENTS_BASE}/${encodeIdSegment(id)}/qrcode`,
    data,
    BLOB_SILENT_ERROR_CONFIG,
  );
  await sniffBlobJsonError(payload);
  if (
    typeof Blob === 'undefined' ||
    !(payload instanceof Blob) ||
    payload.size === 0
  ) {
    throw new AdminApiError({
      code: QRCODE_EMPTY_ERROR_CODE,
      msg: '生成小程序码失败，返回图片为空',
    });
  }
  return payload;
}

/** 15. 分页查询当前租户原生 App 版本发布列表。 */
export async function getMemberAppVersionPageApi(
  params?: MemberAppVersionPageQuery,
): Promise<PageResult<MemberAppVersionVO>> {
  const page = await requestClient.get<PageResult<MemberAppVersionVO>>(
    `${ADMIN_MEMBER_VERSIONS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeMemberAppVersion(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 16. 查询单条原生 App 版本详情。 */
export async function getMemberAppVersionDetailApi(
  id: string,
): Promise<MemberAppVersionVO> {
  const detail = await requestClient.get<MemberAppVersionVO>(
    `${ADMIN_MEMBER_VERSIONS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberAppVersion(detail);
}

/** 17. 新增原生 App 版本记录（默认草稿态，传 0 可直接发布并写入 publishTime）。 */
export async function createMemberAppVersionApi(
  data: MemberAppVersionCreateRequest,
): Promise<MemberAppVersionVO> {
  const created = await requestClient.post<MemberAppVersionVO>(
    ADMIN_MEMBER_VERSIONS_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberAppVersion(created);
}

/** 18. 编辑原生 App 版本记录。 */
export async function updateMemberAppVersionApi(
  id: string,
  data: MemberAppVersionUpdateRequest,
): Promise<MemberAppVersionVO> {
  const updated = await requestClient.put<MemberAppVersionVO>(
    `${ADMIN_MEMBER_VERSIONS_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberAppVersion(updated);
}

/** 19. 切换原生 App 版本发布（0）或下线（1）状态。 */
export async function updateMemberAppVersionStatusApi(
  id: string,
  status: MemberAppVersionStatus,
): Promise<MemberAppVersionVO> {
  const updated = await requestClient.put<MemberAppVersionVO>(
    `${ADMIN_MEMBER_VERSIONS_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies MemberStatusUpdateRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeMemberAppVersion(updated);
}

/** 20. 逻辑删除草稿或下线态原生 App 版本（已发布态将返回 127029）。 */
export async function deleteMemberAppVersionApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_MEMBER_VERSIONS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}
