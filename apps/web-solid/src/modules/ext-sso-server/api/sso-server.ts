import type { PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * 企业统一身份源（OAuth 2.0 / OIDC 1.0 Core IdP）VBen 端 HTTP API 与强类型契约。
 * 严格对齐服务端 `ext-sso-server-auth` 与 `ext-sso-server-storage` 控制器契约，
 * 全量雪花主键及 `tenantId` 均统一为 `string`。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** OIDC 客户端类型（CONFIDENTIAL=机密客户端，PUBLIC=公开客户端） */
export type SsoClientType = 'CONFIDENTIAL' | 'PUBLIC';

/** 客户端启停状态（0=正常，1=停用） */
export type SsoClientStatus = 0 | 1;

/** 双密钥平滑轮换宽限小时数 */
export type SsoSecretGraceHours = 0 | 1 | 6 | 24 | 72;

/** JWK 签名密钥生命周期状态 */
export type SsoJwkKeyStatus = 'ACTIVE' | 'EXPIRED' | 'RETIRED_VERIFY_ONLY';

/** 两阶段授权探测状态 */
export type SsoAuthorizeInspectStatus =
  | 'CONSENT_REQUIRED'
  | 'REAUTH_REQUIRED'
  | 'REDIRECT';

/** 两阶段授权探测请求体 */
export interface SsoAuthorizeInspectRequest {
  authReqId: string;
}

/** 两阶段授权探测响应视图 */
export interface SsoAuthorizeInspectVO {
  authReqId?: null | string;
  clientId?: null | string;
  clientName?: null | string;
  description?: null | string;
  logoUrl?: null | string;
  redirectTo?: null | string;
  rememberableScopes: string[];
  requestedScopes: string[];
  status: SsoAuthorizeInspectStatus;
  tenantCode?: null | string;
  username?: null | string;
}

/** 两阶段授权确认或拒绝请求体 */
export interface SsoAuthorizeConfirmRequest {
  approved: boolean;
  approvedScopes?: string[];
  authReqId: string;
}

/** 两阶段授权确认响应视图 */
export interface SsoAuthorizeConfirmVO {
  redirectTo: string;
  status: 'REDIRECT';
}

/** 客户端分页检索参数 */
export interface SsoClientPageQuery extends PageQuery {
  clientType?: SsoClientType;
  keyword?: string;
  status?: SsoClientStatus;
}

/** 客户端安全视图（仅含脱敏掩码，绝不含明文密钥或哈希） */
export interface SsoClientVO {
  accessTokenTtlSeconds?: null | number;
  allowCrossTenant: boolean;
  allowedOrigins: string[];
  allowedScopes: string[];
  authorizedGrantTypes: string[];
  autoApprove: boolean;
  clientId: string;
  clientName: string;
  clientType: SsoClientType;
  createTime: string;
  description?: null | string;
  id: string;
  idTokenTtlSeconds?: null | number;
  logoUrl?: null | string;
  postLogoutRedirectUris: string[];
  redirectUris: string[];
  refreshTokenTtlSeconds?: null | number;
  requirePkce: boolean;
  secondarySecretExpireTime?: null | string;
  secondarySecretMask?: null | string;
  secretMask?: null | string;
  status: SsoClientStatus;
  tenantId: string;
  tokenEndpointAuthMethods: string[];
  updateTime: string;
  version: number;
}

/** 新增客户端请求体 */
export interface SsoClientCreateRequest {
  accessTokenTtlSeconds?: null | number;
  allowCrossTenant?: boolean;
  allowedOrigins?: string[];
  allowedScopes: string[];
  authorizedGrantTypes: string[];
  autoApprove?: boolean;
  clientId?: string;
  clientName: string;
  clientType: SsoClientType;
  description?: string;
  idTokenTtlSeconds?: null | number;
  logoUrl?: string;
  postLogoutRedirectUris?: string[];
  redirectUris: string[];
  refreshTokenTtlSeconds?: null | number;
  requirePkce?: boolean;
  tokenEndpointAuthMethods: string[];
}

/** 编辑客户端请求体（锁定 clientId 与 clientType） */
export interface SsoClientUpdateRequest {
  accessTokenTtlSeconds?: null | number;
  allowCrossTenant?: boolean;
  allowedOrigins?: string[];
  allowedScopes: string[];
  authorizedGrantTypes: string[];
  autoApprove?: boolean;
  clientName: string;
  description?: string;
  idTokenTtlSeconds?: null | number;
  logoUrl?: string;
  postLogoutRedirectUris?: string[];
  redirectUris: string[];
  refreshTokenTtlSeconds?: null | number;
  requirePkce?: boolean;
  tokenEndpointAuthMethods: string[];
  version?: number;
}

/** 切换客户端启停状态请求体 */
export interface SsoClientStatusRequest {
  status: SsoClientStatus;
}

/** 客户端密钥轮换请求体 */
export interface SsoClientRotateSecretRequest {
  graceHours?: SsoSecretGraceHours;
}

/** 机密客户端创建或密钥轮换一次性响应视图 */
export interface SsoClientSecretOnceVO {
  client: SsoClientVO;
  plainSecret?: null | string;
}

/** 管理台授权记录分页检索参数 */
export interface SsoGrantPageQuery extends PageQuery {
  clientId?: string;
  userId?: string;
}

/** 管理台授权同意记录视图 */
export interface SsoGrantVO {
  clientId: string;
  clientName?: null | string;
  grantedScopes: string[];
  grantedTime: string;
  id: string;
  logoUrl?: null | string;
  tenantId: string;
  userId: string;
}

/** JWK 签名密钥元信息只读条目（零私钥） */
export interface SsoJwkKeyItemVO {
  activatedTime: string;
  alg: string;
  expireTime?: null | string;
  id: string;
  keySize: number;
  kid: string;
  retiredTime?: null | string;
  status: SsoJwkKeyStatus;
}

/** Discovery 端点与平台 JWKS 公钥集只读总览（零私钥） */
export interface SsoJwkOverviewVO {
  endpoints: Record<string, string>;
  issuer?: null | string;
  keys: SsoJwkKeyItemVO[];
  publicJwks: Array<Record<string, unknown>>;
}

/** 个人中心「已授权应用」只读条目 */
export interface SsoPersonalGrantVO {
  clientId: string;
  clientName?: null | string;
  description?: null | string;
  grantedScopes: string[];
  grantedTime: string;
  id: string;
  logoUrl?: null | string;
}

const ADMIN_SSO_SERVER_BASE = '/admin/ext/sso-server';

function toOptionalStringId(value: unknown): null | string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return null;
}

function toRequiredStringId(value: unknown, fallback = ''): string {
  return toOptionalStringId(value) ?? fallback;
}

function toOptionalNumber(value: unknown): null | number {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toSafeNumber(value: unknown, fallback = 0): number {
  return toOptionalNumber(value) ?? fallback;
}

function toSafeBoolean(value: unknown): boolean {
  return typeof value === 'boolean' ? value : Boolean(value);
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is string =>
      typeof item === 'string' && item.trim().length > 0,
  );
}

function normalizeClientType(value: unknown): SsoClientType {
  return String(value).toUpperCase() === 'PUBLIC' ? 'PUBLIC' : 'CONFIDENTIAL';
}

function normalizeClientStatus(value: unknown): SsoClientStatus {
  return Number(value) === 1 ? 1 : 0;
}

function normalizeJwkStatus(value: unknown): SsoJwkKeyStatus {
  if (value === 'RETIRED_VERIFY_ONLY' || value === 'EXPIRED') {
    return value;
  }
  return 'ACTIVE';
}

function normalizeInspectStatus(value: unknown): SsoAuthorizeInspectStatus {
  if (value === 'REDIRECT' || value === 'REAUTH_REQUIRED') {
    return value;
  }
  return 'CONSENT_REQUIRED';
}

function normalizeSsoClientVO(item: SsoClientVO): SsoClientVO {
  return {
    ...item,
    accessTokenTtlSeconds: toOptionalNumber(item.accessTokenTtlSeconds),
    allowCrossTenant: toSafeBoolean(item.allowCrossTenant),
    allowedOrigins: normalizeStringArray(item.allowedOrigins),
    allowedScopes: normalizeStringArray(item.allowedScopes),
    authorizedGrantTypes: normalizeStringArray(item.authorizedGrantTypes),
    autoApprove: toSafeBoolean(item.autoApprove),
    clientType: normalizeClientType(item.clientType),
    id: toRequiredStringId(item.id),
    idTokenTtlSeconds: toOptionalNumber(item.idTokenTtlSeconds),
    postLogoutRedirectUris: normalizeStringArray(item.postLogoutRedirectUris),
    redirectUris: normalizeStringArray(item.redirectUris),
    refreshTokenTtlSeconds: toOptionalNumber(item.refreshTokenTtlSeconds),
    requirePkce: toSafeBoolean(item.requirePkce),
    status: normalizeClientStatus(item.status),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    tokenEndpointAuthMethods: normalizeStringArray(
      item.tokenEndpointAuthMethods,
    ),
    version: toSafeNumber(item.version, 0),
  };
}

function normalizeSsoGrantVO(item: SsoGrantVO): SsoGrantVO {
  return {
    ...item,
    grantedScopes: normalizeStringArray(item.grantedScopes),
    id: toRequiredStringId(item.id),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    userId: toRequiredStringId(item.userId),
  };
}

function normalizeSsoJwkKeyItemVO(item: SsoJwkKeyItemVO): SsoJwkKeyItemVO {
  return {
    ...item,
    id: toRequiredStringId(item.id),
    keySize: toSafeNumber(item.keySize, 2048),
    status: normalizeJwkStatus(item.status),
  };
}

function normalizeSsoPersonalGrantVO(
  item: SsoPersonalGrantVO,
): SsoPersonalGrantVO {
  return {
    ...item,
    grantedScopes: normalizeStringArray(item.grantedScopes),
    id: toRequiredStringId(item.id),
  };
}

function normalizeEndpointsMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const normalized: Record<string, string> = {};
  for (const [key, val] of Object.entries(value)) {
    if (typeof val === 'string' && val.trim()) {
      normalized[key] = val.trim();
    }
  }
  return normalized;
}

/**
 * 探测并推进待决授权请求（`req1 -> req2`、免同意直跳或触发 `REAUTH_REQUIRED`）。
 *
 * @param data 授权请求句柄参数
 * @returns 授权推进状态与同意页展示元数据
 */
export async function inspectSsoAuthorizeApi(
  data: SsoAuthorizeInspectRequest,
): Promise<SsoAuthorizeInspectVO> {
  const res = await requestClient.post<SsoAuthorizeInspectVO>(
    `${ADMIN_SSO_SERVER_BASE}/authorize/inspect`,
    data,
  );
  return {
    ...res,
    rememberableScopes: normalizeStringArray(res?.rememberableScopes),
    requestedScopes: normalizeStringArray(res?.requestedScopes),
    status: normalizeInspectStatus(res?.status),
  };
}

/**
 * 提交用户对绑定态 `req2` 的批准或拒绝决策并返回客户端回调地址。
 *
 * @param data 授权确认或拒绝参数
 * @returns 包含回调地址的重定向响应
 */
export async function confirmSsoAuthorizeApi(
  data: SsoAuthorizeConfirmRequest,
): Promise<SsoAuthorizeConfirmVO> {
  return await requestClient.post<SsoAuthorizeConfirmVO>(
    `${ADMIN_SSO_SERVER_BASE}/authorize/confirm`,
    data,
  );
}

/**
 * 分页查询当前租户下的 OIDC 客户端应用列表（脱敏视图）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全客户端分页结果
 */
export async function getSsoClientPageApi(
  params?: SsoClientPageQuery,
): Promise<PageResult<SsoClientVO>> {
  const page = await requestClient.get<PageResult<SsoClientVO>>(
    `${ADMIN_SSO_SERVER_BASE}/clients/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeSsoClientVO(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询当前租户下指定 OIDC 客户端应用详情。
 *
 * @param id 客户端主键
 * @returns 客户端安全视图
 */
export async function getSsoClientDetailApi(id: string): Promise<SsoClientVO> {
  const detail = await requestClient.get<SsoClientVO>(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}`,
  );
  return normalizeSsoClientVO(detail);
}

/**
 * 新增 OIDC 客户端应用（机密客户端仅本次响应一次性返回明文密钥）。
 *
 * @param data 新增客户端请求参数
 * @returns 创建结果与可选一次性密钥
 */
export async function createSsoClientApi(
  data: SsoClientCreateRequest,
): Promise<SsoClientSecretOnceVO> {
  const created = await requestClient.post<SsoClientSecretOnceVO>(
    `${ADMIN_SSO_SERVER_BASE}/clients`,
    data,
  );
  return {
    client: normalizeSsoClientVO(created.client),
    plainSecret: created.plainSecret ?? null,
  };
}

/**
 * 编辑当前租户下的 OIDC 客户端配置（锁定 clientId 与 clientType）。
 *
 * @param id 客户端主键
 * @param data 编辑请求参数
 * @returns 更新后的客户端视图
 */
export async function updateSsoClientApi(
  id: string,
  data: SsoClientUpdateRequest,
): Promise<SsoClientVO> {
  const updated = await requestClient.put<SsoClientVO>(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}`,
    data,
  );
  return normalizeSsoClientVO(updated);
}

/**
 * 切换客户端启停状态（停用时级联吊销活跃令牌并刷新 CORS 投影）。
 *
 * @param id 客户端主键
 * @param status 目标状态（0=正常，1=停用）
 */
export async function updateSsoClientStatusApi(
  id: string,
  status: SsoClientStatus,
): Promise<void> {
  await requestClient.put(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}/status`,
    { status } satisfies SsoClientStatusRequest,
  );
}

/**
 * 逻辑删除客户端应用并广播令牌吊销与缓存驱逐。
 *
 * @param id 客户端主键
 */
export async function deleteSsoClientApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 轮换机密客户端密钥并按宽限期保留旧主密钥至副密钥槽位。
 *
 * @param id 客户端主键
 * @param data 宽限期配置
 * @returns 更新后的客户端与一次性新明文密钥
 */
export async function rotateSsoClientSecretApi(
  id: string,
  data?: SsoClientRotateSecretRequest,
): Promise<SsoClientSecretOnceVO> {
  const rotated = await requestClient.post<SsoClientSecretOnceVO>(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}/rotate-secret`,
    data,
  );
  return {
    client: normalizeSsoClientVO(rotated.client),
    plainSecret: rotated.plainSecret ?? null,
  };
}

/**
 * 立即作废机密客户端处于宽限期的副密钥。
 *
 * @param id 客户端主键
 * @returns 更新后的客户端视图
 */
export async function revokeSsoClientSecondarySecretApi(
  id: string,
): Promise<SsoClientVO> {
  const updated = await requestClient.post<SsoClientVO>(
    `${ADMIN_SSO_SERVER_BASE}/clients/${encodeURIComponent(id.trim())}/revoke-secondary-secret`,
  );
  return normalizeSsoClientVO(updated);
}

/**
 * 分页查询当前租户下的用户授权同意记录。
 *
 * @param params 分页与筛选参数
 * @returns 空安全授权记录分页结果
 */
export async function getSsoGrantPageApi(
  params?: SsoGrantPageQuery,
): Promise<PageResult<SsoGrantVO>> {
  const page = await requestClient.get<PageResult<SsoGrantVO>>(
    `${ADMIN_SSO_SERVER_BASE}/grants/page`,
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeSsoGrantVO(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 强制撤销指定用户授权记录并级联吊销活跃令牌家族。
 *
 * @param id 授权记录主键
 */
export async function revokeSsoGrantApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_SSO_SERVER_BASE}/grants/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 获取 Discovery 端点摘要、RSA 签名密钥列表与公开 JWKS 视图（零私钥）。
 *
 * @returns 密钥与端点只读总览
 */
export async function getSsoJwkOverviewApi(): Promise<SsoJwkOverviewVO> {
  const overview = await requestClient.get<SsoJwkOverviewVO>(
    `${ADMIN_SSO_SERVER_BASE}/keys/overview`,
  );
  return {
    endpoints: normalizeEndpointsMap(overview?.endpoints),
    issuer: overview?.issuer ?? null,
    keys: Array.isArray(overview?.keys)
      ? overview.keys.map((item) => normalizeSsoJwkKeyItemVO(item))
      : [],
    publicJwks: Array.isArray(overview?.publicJwks) ? overview.publicJwks : [],
  };
}

/**
 * 平台管理员手动轮换主签名密钥（旧主密钥转入宽限验签态）。
 *
 * @returns 新激活密钥元信息
 */
export async function rotateSsoJwkKeyApi(): Promise<SsoJwkKeyItemVO> {
  const rotated = await requestClient.post<SsoJwkKeyItemVO>(
    `${ADMIN_SSO_SERVER_BASE}/keys/rotate`,
  );
  return normalizeSsoJwkKeyItemVO(rotated);
}

/**
 * 平台管理员提前退役处于宽限验签态的旧签名密钥。
 *
 * @param id 密钥记录主键
 * @returns 更新后的密钥元信息
 */
export async function expireSsoJwkKeyApi(id: string): Promise<SsoJwkKeyItemVO> {
  const expired = await requestClient.post<SsoJwkKeyItemVO>(
    `${ADMIN_SSO_SERVER_BASE}/keys/${encodeURIComponent(id.trim())}/expire`,
  );
  return normalizeSsoJwkKeyItemVO(expired);
}

/**
 * 查询当前登录用户本人（强绑定归属租户）的已授权应用列表。
 *
 * @returns 已授权应用列表（空数组兜底）
 */
export async function getPersonalSsoGrantsApi(): Promise<SsoPersonalGrantVO[]> {
  const list = await requestClient.get<SsoPersonalGrantVO[]>(
    `${ADMIN_SSO_SERVER_BASE}/personal/grants`,
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeSsoPersonalGrantVO(item))
    : [];
}

/**
 * 本人自助撤销指定应用授权并级联吊销活跃令牌家族。
 *
 * @param id 授权记录主键
 */
export async function revokePersonalSsoGrantApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_SSO_SERVER_BASE}/personal/grants/${encodeURIComponent(id.trim())}`,
  );
}
