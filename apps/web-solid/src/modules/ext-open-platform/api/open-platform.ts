import type { PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * 对外开放平台与出站 Webhook 管理台 HTTP API 与强类型契约（对齐服务端 OpenPlatform 系列控制器）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/** 开放应用启停状态（0 正常，1 停用） */
export type OpenAppStatus = 0 | 1;

/** 出站 Webhook 订阅端点运行状态 */
export type OpenWebhookStatus = 'ACTIVE' | 'CIRCUIT_OPEN' | 'DISABLED';

/** 允许手动切换的 Webhook 运行状态 */
export type OpenWebhookToggleStatus = 'ACTIVE' | 'DISABLED';

/** 出站 Webhook 投递台账状态 */
export type OpenWebhookDeliveryStatus =
  | 'DEAD_LETTER'
  | 'PENDING_RETRY'
  | 'RETRYING'
  | 'SUCCESS';

/** 双密钥平滑轮换允许的宽限小时数 */
export type GracePeriodHours = 0 | 1 | 6 | 24 | 72;

/** 可授权开放平台 API Scope 目录条目 */
export interface OpenPlatformScopeDefinition {
  description: string;
  group: string;
  label: string;
  scope: string;
}

/** 可订阅出站 Webhook 标准事件目录条目 */
export interface OpenWebhookEventDefinition {
  description: string;
  eventType: string;
  group: string;
  label: string;
  samplePayload: string;
}

/** 开放应用分页检索参数 */
export interface OpenAppPageQuery extends PageQuery {
  appKey?: string;
  appName?: string;
  status?: OpenAppStatus;
}

/** 开放应用脱敏列表与详情视图（不含明文密钥） */
export interface OpenAppVO {
  appKey: string;
  appName: string;
  createBy?: null | string;
  createTime: string;
  expireTime?: null | string;
  hasSecondarySecret: boolean;
  id: string;
  ipWhitelist?: null | string;
  lastCallTime?: null | string;
  rateLimitPerMinute?: null | number;
  remark?: null | string;
  scopes: string[];
  secondarySecretExpireTime?: null | string;
  secretMasked: string;
  signAlgorithm: string;
  status: OpenAppStatus;
  tenantId: string;
  updateTime: string;
}

/** 新增开放应用请求体 */
export interface OpenAppCreateRequest {
  appName: string;
  expireTime?: null | string;
  ipWhitelist?: string;
  rateLimitPerMinute?: null | number;
  remark?: string;
  scopes: string[];
}

/** 编辑开放应用请求体（不支持变更 appKey） */
export interface OpenAppUpdateRequest {
  appName: string;
  expireTime?: null | string;
  ipWhitelist?: string;
  rateLimitPerMinute?: null | number;
  remark?: string;
  scopes: string[];
}

/** 切换开放应用启停状态请求体 */
export interface OpenAppStatusRequest {
  status: OpenAppStatus;
}

/** 双密钥平滑轮换宽限期请求体 */
export interface SecretRotateRequest {
  gracePeriodHours?: GracePeriodHours;
}

/** 创建或轮换开放应用密钥后唯一一次返回明文 appSecret 的响应视图 */
export interface OpenAppSecretCreatedVO {
  appKey: string;
  appName: string;
  appSecret: string;
  createTime: string;
  id: string;
  secondarySecretExpireTime?: null | string;
}

/** 出站 Webhook 订阅端点分页检索参数 */
export interface OpenWebhookPageQuery extends PageQuery {
  appId?: string;
  status?: OpenWebhookStatus;
  webhookName?: string;
}

/** 出站 Webhook 订阅端点脱敏视图（不含签名密钥明文） */
export interface OpenWebhookVO {
  appId?: null | string;
  appName?: null | string;
  circuitOpenedTime?: null | string;
  consecutiveFailures: number;
  createBy?: null | string;
  createTime: string;
  customHeaders: Record<string, string>;
  hasSecondarySecret: boolean;
  id: string;
  lastDeliveryTime?: null | string;
  lastSkippedTime?: null | string;
  maxRetries: number;
  remark?: null | string;
  secondarySecretExpireTime?: null | string;
  secretMasked: string;
  skippedCount: number;
  status: OpenWebhookStatus;
  subscribedEvents: string[];
  targetUrl: string;
  targetUrlMasked: string;
  tenantId: string;
  timeoutMs: number;
  updateTime: string;
  webhookName: string;
}

/** 新增出站 Webhook 订阅请求体 */
export interface OpenWebhookCreateRequest {
  appId?: null | string;
  customHeaders?: Record<string, string>;
  maxRetries?: number;
  remark?: string;
  subscribedEvents: string[];
  targetUrl: string;
  timeoutMs?: number;
  webhookName: string;
}

/** 编辑出站 Webhook 订阅请求体 */
export interface OpenWebhookUpdateRequest {
  appId?: null | string;
  customHeaders?: Record<string, string>;
  maxRetries?: number;
  remark?: string;
  subscribedEvents: string[];
  targetUrl: string;
  timeoutMs?: number;
  webhookName: string;
}

/** 切换 Webhook 订阅启停状态请求体 */
export interface OpenWebhookStatusRequest {
  status: OpenWebhookToggleStatus;
}

/** 创建或轮换 Webhook 签名密钥后唯一一次返回明文 webhookSecret 的响应视图 */
export interface OpenWebhookSecretCreatedVO {
  createTime: string;
  id: string;
  secondarySecretExpireTime?: null | string;
  webhookName: string;
  webhookSecret: string;
}

/** 管理台发起 Webhook 测试推送即时诊断回执视图 */
export interface OpenWebhookTestResultVO {
  deliveryStatus: OpenWebhookDeliveryStatus;
  durationMs: number;
  errorMessage?: null | string;
  eventId: string;
  failureCategory?: null | string;
  httpStatus?: null | number;
  logId: string;
  occurredTime: string;
  resolvedIp?: null | string;
  responseSnippet?: null | string;
  success: boolean;
}

/** 入站开放 API 调用审计日志分页查询参数 */
export interface OpenCallLogPageQuery extends PageQuery {
  appId?: string;
  appKey?: string;
  beginTime?: string;
  bizCode?: number;
  endTime?: string;
  httpMethod?: string;
  httpStatus?: number;
}

/** 入站开放 API 调用审计日志只读视图（不含请求体与签名） */
export interface OpenCallLogVO {
  appId: string;
  appKey: string;
  bizCode: number;
  clientIp: string;
  createTime: string;
  durationMs: number;
  errorMsg?: null | string;
  httpMethod: string;
  httpStatus: number;
  id: string;
  requestPath: string;
  tenantId: string;
  traceId?: null | string;
}

/** 出站 Webhook 投递台账分页查询参数 */
export interface OpenWebhookLogPageQuery extends PageQuery {
  beginTime?: string;
  deliveryStatus?: OpenWebhookDeliveryStatus;
  endTime?: string;
  eventId?: string;
  eventType?: string;
  isTest?: 0 | 1;
  webhookId?: string;
}

/** 出站 Webhook 投递台账与死信重放视图 */
export interface OpenWebhookLogVO {
  createTime: string;
  deliveryStatus: OpenWebhookDeliveryStatus;
  durationMs: number;
  errorMessage?: null | string;
  eventId: string;
  eventType: string;
  failureCategory?: null | string;
  httpStatus?: null | number;
  id: string;
  isTest: 0 | 1;
  lockUntil?: null | string;
  maxRetries: number;
  nextRetryTime?: null | string;
  payloadJson: string;
  replayFromLogId?: null | string;
  resolvedIp?: null | string;
  responseSnippet?: null | string;
  retryCount: number;
  targetUrlMasked: string;
  tenantId: string;
  traceId?: null | string;
  updateTime: string;
  webhookId: string;
}

const ADMIN_OPEN_PLATFORM_BASE = '/admin/ext/open-platform';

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
  return value === true;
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

function normalizeCustomHeaders(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(value)) {
    if (typeof val === 'string') {
      result[key] = val;
    } else if (val !== null && val !== undefined) {
      result[key] = String(val);
    }
  }
  return result;
}

function normalizeAppStatus(value: unknown): OpenAppStatus {
  return Number(value) === 1 ? 1 : 0;
}

function normalizeWebhookStatus(value: unknown): OpenWebhookStatus {
  if (value === 'DISABLED' || value === 'CIRCUIT_OPEN') {
    return value;
  }
  return 'ACTIVE';
}

function normalizeDeliveryStatus(value: unknown): OpenWebhookDeliveryStatus {
  if (
    value === 'SUCCESS' ||
    value === 'PENDING_RETRY' ||
    value === 'RETRYING' ||
    value === 'DEAD_LETTER'
  ) {
    return value;
  }
  return 'DEAD_LETTER';
}

function normalizeOpenAppVO(item: OpenAppVO): OpenAppVO {
  return {
    ...item,
    hasSecondarySecret: toSafeBoolean(item.hasSecondarySecret),
    id: toRequiredStringId(item.id),
    rateLimitPerMinute: toOptionalNumber(item.rateLimitPerMinute),
    scopes: normalizeStringArray(item.scopes),
    status: normalizeAppStatus(item.status),
    tenantId: toRequiredStringId(item.tenantId, '0'),
  };
}

function normalizeOpenWebhookVO(item: OpenWebhookVO): OpenWebhookVO {
  return {
    ...item,
    appId: toOptionalStringId(item.appId),
    consecutiveFailures: toSafeNumber(item.consecutiveFailures, 0),
    customHeaders: normalizeCustomHeaders(item.customHeaders),
    hasSecondarySecret: toSafeBoolean(item.hasSecondarySecret),
    id: toRequiredStringId(item.id),
    maxRetries: toSafeNumber(item.maxRetries, 5),
    skippedCount: toSafeNumber(item.skippedCount, 0),
    status: normalizeWebhookStatus(item.status),
    subscribedEvents: normalizeStringArray(item.subscribedEvents),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    timeoutMs: toSafeNumber(item.timeoutMs, 5000),
  };
}

function normalizeOpenCallLogVO(item: OpenCallLogVO): OpenCallLogVO {
  return {
    ...item,
    appId: toRequiredStringId(item.appId, '0'),
    bizCode: toSafeNumber(item.bizCode, 0),
    durationMs: toSafeNumber(item.durationMs, 0),
    httpStatus: toSafeNumber(item.httpStatus, 0),
    id: toRequiredStringId(item.id),
    tenantId: toRequiredStringId(item.tenantId, '0'),
  };
}

function normalizeOpenWebhookLogVO(item: OpenWebhookLogVO): OpenWebhookLogVO {
  return {
    ...item,
    deliveryStatus: normalizeDeliveryStatus(item.deliveryStatus),
    durationMs: toSafeNumber(item.durationMs, 0),
    httpStatus: toOptionalNumber(item.httpStatus),
    id: toRequiredStringId(item.id),
    isTest: item.isTest === 1 ? 1 : 0,
    maxRetries: toSafeNumber(item.maxRetries, 5),
    replayFromLogId: toOptionalStringId(item.replayFromLogId),
    retryCount: toSafeNumber(item.retryCount, 0),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    webhookId: toRequiredStringId(item.webhookId),
  };
}

/**
 * 获取当前服务端聚合注册的全部开放 API Scope 目录列表。
 *
 * @returns Scope 定义列表（空安全兜底为空数组）
 */
export async function getOpenPlatformScopesApi(): Promise<
  OpenPlatformScopeDefinition[]
> {
  const list = await requestClient.get<OpenPlatformScopeDefinition[]>(
    `${ADMIN_OPEN_PLATFORM_BASE}/scopes`,
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 获取当前服务端聚合注册的全部出站 Webhook 标准事件目录列表。
 *
 * @returns Webhook 事件定义列表（空安全兜底为空数组）
 */
export async function getOpenWebhookEventTypesApi(): Promise<
  OpenWebhookEventDefinition[]
> {
  const list = await requestClient.get<OpenWebhookEventDefinition[]>(
    `${ADMIN_OPEN_PLATFORM_BASE}/event-types`,
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 分页查询当前租户下的开放应用（永久脱敏密钥）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全应用分页结果
 */
export async function getOpenAppPageApi(
  params?: OpenAppPageQuery,
): Promise<PageResult<OpenAppVO>> {
  const page = await requestClient.get<PageResult<OpenAppVO>>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeOpenAppVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单个开放应用脱敏详情（不含密钥明文）。
 *
 * @param id 应用主键
 * @returns 应用脱敏详情视图
 */
export async function getOpenAppDetailApi(id: string): Promise<OpenAppVO> {
  const detail = await requestClient.get<OpenAppVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}`,
  );
  return normalizeOpenAppVO(detail);
}

/**
 * 新增开放应用并签发高熵凭据（仅本次响应一次性返回明文 appSecret）。
 *
 * @param data 新增应用请求参数
 * @returns 包含一次性明文密钥的响应视图
 */
export async function createOpenAppApi(
  data: OpenAppCreateRequest,
): Promise<OpenAppSecretCreatedVO> {
  const created = await requestClient.post<OpenAppSecretCreatedVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps`,
    data,
  );
  return {
    ...created,
    id: toRequiredStringId(created.id),
  };
}

/**
 * 编辑开放应用基础配置（不可变更 appKey）。
 *
 * @param id   应用主键
 * @param data 编辑参数
 */
export async function updateOpenAppApi(
  id: string,
  data: OpenAppUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}`,
    data,
  );
}

/**
 * 切换开放应用启停状态（0 正常 / 1 停用）。
 *
 * @param id     应用主键
 * @param status 目标状态
 */
export async function updateOpenAppStatusApi(
  id: string,
  status: OpenAppStatus,
): Promise<void> {
  const payload: OpenAppStatusRequest = { status };
  await requestClient.put<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
}

/**
 * 逻辑删除开放应用，服务端自动解绑关联 Webhook 订阅的 app_id。
 *
 * @param id 应用主键
 */
export async function deleteOpenAppApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 执行开放应用双密钥平滑轮换并一次性返回新明文主密钥。
 *
 * @param id   应用主键
 * @param data 可选宽限期小时配置
 * @returns 新一次性明文密钥响应视图
 */
export async function rotateOpenAppSecretApi(
  id: string,
  data?: SecretRotateRequest,
): Promise<OpenAppSecretCreatedVO> {
  const rotated = await requestClient.post<OpenAppSecretCreatedVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}/rotate-secret`,
    data ?? {},
  );
  return {
    ...rotated,
    id: toRequiredStringId(rotated.id),
  };
}

/**
 * 立即吊销当前开放应用处于宽限期内的副密钥。
 *
 * @param id 应用主键
 */
export async function revokeOpenAppSecondarySecretApi(
  id: string,
): Promise<void> {
  await requestClient.post<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/apps/${encodeURIComponent(id.trim())}/revoke-secondary-secret`,
  );
}

/**
 * 分页查询当前租户下的出站 Webhook 订阅端点。
 *
 * @param params 分页与筛选参数
 * @returns 空安全订阅分页结果
 */
export async function getOpenWebhookPageApi(
  params?: OpenWebhookPageQuery,
): Promise<PageResult<OpenWebhookVO>> {
  const page = await requestClient.get<PageResult<OpenWebhookVO>>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeOpenWebhookVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单个出站 Webhook 订阅脱敏详情。
 *
 * @param id 订阅端点主键
 * @returns 脱敏订阅详情视图
 */
export async function getOpenWebhookDetailApi(
  id: string,
): Promise<OpenWebhookVO> {
  const detail = await requestClient.get<OpenWebhookVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}`,
  );
  return normalizeOpenWebhookVO(detail);
}

/**
 * 新增出站 Webhook 订阅端点并一次性返回明文 whsec_ 密钥。
 *
 * @param data 新增订阅请求参数
 * @returns 包含一次性明文密钥的响应视图
 */
export async function createOpenWebhookApi(
  data: OpenWebhookCreateRequest,
): Promise<OpenWebhookSecretCreatedVO> {
  const created = await requestClient.post<OpenWebhookSecretCreatedVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks`,
    data,
  );
  return {
    ...created,
    id: toRequiredStringId(created.id),
  };
}

/**
 * 编辑出站 Webhook 订阅配置。
 *
 * @param id   订阅端点主键
 * @param data 编辑参数
 */
export async function updateOpenWebhookApi(
  id: string,
  data: OpenWebhookUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}`,
    data,
  );
}

/**
 * 切换出站 Webhook 订阅启停状态（ACTIVE / DISABLED）。
 *
 * @param id     订阅端点主键
 * @param status 目标运行状态
 */
export async function updateOpenWebhookStatusApi(
  id: string,
  status: OpenWebhookToggleStatus,
): Promise<void> {
  const payload: OpenWebhookStatusRequest = { status };
  await requestClient.put<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
}

/**
 * 逻辑删除出站 Webhook 订阅端点。
 *
 * @param id 订阅端点主键
 */
export async function deleteOpenWebhookApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 执行 Webhook 双密钥平滑轮换并一次性返回新明文 whsec_。
 *
 * @param id   订阅端点主键
 * @param data 可选宽限期小时配置
 * @returns 新一次性明文密钥响应视图
 */
export async function rotateOpenWebhookSecretApi(
  id: string,
  data?: SecretRotateRequest,
): Promise<OpenWebhookSecretCreatedVO> {
  const rotated = await requestClient.post<OpenWebhookSecretCreatedVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}/rotate-secret`,
    data ?? {},
  );
  return {
    ...rotated,
    id: toRequiredStringId(rotated.id),
  };
}

/**
 * 立即吊销处于宽限期内的 Webhook 副密钥。
 *
 * @param id 订阅端点主键
 */
export async function revokeOpenWebhookSecondarySecretApi(
  id: string,
): Promise<void> {
  await requestClient.post<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}/revoke-secondary-secret`,
  );
}

/**
 * 触发管理台同步测试推送（is_test = 1，不影响熔断计数）。
 *
 * @param id 订阅端点主键
 * @returns 测试投递即时诊断结果视图
 */
export async function testOpenWebhookApi(
  id: string,
): Promise<OpenWebhookTestResultVO> {
  const res = await requestClient.post<OpenWebhookTestResultVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}/test`,
  );
  return {
    ...res,
    deliveryStatus: normalizeDeliveryStatus(res.deliveryStatus),
    durationMs: toSafeNumber(res.durationMs, 0),
    httpStatus: toOptionalNumber(res.httpStatus),
    logId: toRequiredStringId(res.logId),
    success: toSafeBoolean(res.success),
  };
}

/**
 * 手动重置处于 CIRCUIT_OPEN 熔断状态的订阅端点。
 *
 * @param id 订阅端点主键
 */
export async function resetOpenWebhookCircuitApi(id: string): Promise<void> {
  await requestClient.post<unknown>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhooks/${encodeURIComponent(id.trim())}/reset-circuit`,
  );
}

/**
 * 分页查询入站开放 API 调用审计日志。
 *
 * @param params 分页与多维筛选参数
 * @returns 空安全调用日志分页结果
 */
export async function getOpenCallLogPageApi(
  params?: OpenCallLogPageQuery,
): Promise<PageResult<OpenCallLogVO>> {
  const page = await requestClient.get<PageResult<OpenCallLogVO>>(
    `${ADMIN_OPEN_PLATFORM_BASE}/call-logs/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeOpenCallLogVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单条入站开放 API 调用审计日志详情。
 *
 * @param id 调用日志主键
 * @returns 调用日志只读详情视图
 */
export async function getOpenCallLogDetailApi(
  id: string,
): Promise<OpenCallLogVO> {
  const detail = await requestClient.get<OpenCallLogVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/call-logs/${encodeURIComponent(id.trim())}`,
  );
  return normalizeOpenCallLogVO(detail);
}

/**
 * 分页查询出站 Webhook 投递台账。
 *
 * @param params 分页与筛选参数
 * @returns 空安全投递台账分页结果
 */
export async function getOpenWebhookLogPageApi(
  params?: OpenWebhookLogPageQuery,
): Promise<PageResult<OpenWebhookLogVO>> {
  const page = await requestClient.get<PageResult<OpenWebhookLogVO>>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhook-logs/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeOpenWebhookLogVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单条出站 Webhook 投递台账完整详情。
 *
 * @param id 投递台账主键
 * @returns 投递台账详情视图
 */
export async function getOpenWebhookLogDetailApi(
  id: string,
): Promise<OpenWebhookLogVO> {
  const detail = await requestClient.get<OpenWebhookLogVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhook-logs/${encodeURIComponent(id.trim())}`,
  );
  return normalizeOpenWebhookLogVO(detail);
}

/**
 * 对非 SUCCESS 且非 RETRYING 的正式投递台账发起不可变重放。
 *
 * @param id 原历史投递台账主键
 * @returns 本次重放新产生的台账详情视图
 */
export async function replayOpenWebhookLogApi(
  id: string,
): Promise<OpenWebhookLogVO> {
  const replayed = await requestClient.post<OpenWebhookLogVO>(
    `${ADMIN_OPEN_PLATFORM_BASE}/webhook-logs/${encodeURIComponent(id.trim())}/replay`,
  );
  return normalizeOpenWebhookLogVO(replayed);
}
