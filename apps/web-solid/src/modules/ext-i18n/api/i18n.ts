import type { AxiosResponse } from '@vben/request';

import type {
  I18nExcelExportMode,
  I18nExportScope,
  I18nImportConflictStrategy,
  I18nJsonExportFormat,
  I18nMessageCategory,
  I18nMessageSource,
} from '../i18n-helper';

import type {
  AdminRequestConfig,
  BlobDownloadResult,
  CommonStatus,
  PageQuery,
  PageResult,
  Result,
} from '#/api';

import {
  AdminApiError,
  createPageResult,
  formatBatchPathIds,
  requestBlobDownload,
  requestClient,
  saveBlobDownload,
  SUCCESS_CODE,
} from '#/api';

/**
 * 企业动态多语言治理扩展（ext-i18n）VBen 端强类型 API 契约与接口封装。
 * 对齐后端 2 个公开运行态端点与 20 个管理台端点；所有雪花主外键与 `tenantId` 均统一声明为 `string`。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const I18N_IMPORT_TIMEOUT_MS = 120_000;

/** 平台全局语种视图模型（GET /admin/ext/i18n/languages） */
export interface I18nLanguageVO {
  createTime?: null | string;
  displayName: string;
  englishName?: null | string;
  id: string;
  isDefault: boolean;
  localeCode: string;
  remark?: null | string;
  sort: number;
  status: CommonStatus;
  updateTime?: null | string;
}

/** 公开启用语种清单响应模型（GET /public/ext/i18n/languages） */
export interface I18nPublicLanguagesVO {
  defaultLocale: string;
  languages: I18nLanguageVO[];
  resolvedLocale: string;
}

/** 公开 UI 语言包响应模型（GET /public/ext/i18n/bundle） */
export interface I18nBundleVO {
  defaultLocale: string;
  etag: string;
  locale: string;
  messages: Record<string, string>;
  tenantId: string;
}

/** 公开 UI 语言包抓取结果（区分 HTTP 304 复用与 200 全新快照） */
export type FetchPublicBundleResult =
  | { bundle: I18nBundleVO; status: 'ok' }
  | { status: 'not-modified' };

/** 新增平台语种请求载荷（POST /admin/ext/i18n/languages） */
export interface I18nLanguageCreateRequest {
  displayName: string;
  englishName?: null | string;
  isDefault?: boolean;
  localeCode: string;
  remark?: null | string;
  sort?: number;
  status?: CommonStatus;
}

/** 修改平台语种请求载荷（PUT /admin/ext/i18n/languages/{id}） */
export interface I18nLanguageUpdateRequest {
  displayName: string;
  englishName?: null | string;
  remark?: null | string;
  sort?: number;
}

/** 词条双视角合并分页查询参数（GET /admin/ext/i18n/messages/page） */
export interface I18nMessagePageQuery extends PageQuery {
  baseLocale?: string;
  category?: I18nMessageCategory;
  keyword?: string;
  missingOnly?: boolean;
  source?: I18nMessageSource;
  status?: CommonStatus;
  targetLocale?: string;
}

/** 词条双视角合并分页行视图模型 */
export interface I18nMessageMergedVO {
  baselineValue?: null | string;
  baseLocale: string;
  canEdit: boolean;
  canRestoreBaseline: boolean;
  category: I18nMessageCategory;
  effectiveValue?: null | string;
  id?: null | string;
  localeCode: string;
  messageKey: string;
  missing: boolean;
  overrideMessageId?: null | string;
  overrideValue?: null | string;
  platformMessageId?: null | string;
  platformValue?: null | string;
  remark?: null | string;
  source: I18nMessageSource;
  status?: CommonStatus | null;
  tenantId: string;
  updateTime?: null | string;
}

/** 单条词条物理记录详情模型（GET /admin/ext/i18n/messages/{id}） */
export interface I18nMessageDetailVO {
  category: I18nMessageCategory;
  createBy?: null | string;
  createTime?: null | string;
  id: string;
  localeCode: string;
  messageKey: string;
  messageValue: string;
  remark?: null | string;
  status: CommonStatus;
  tenantId: string;
  updateBy?: null | string;
  updateTime?: null | string;
}

/** 缺失译文统计摘要视图模型（GET /admin/ext/i18n/messages/missing-summary） */
export interface I18nMissingSummaryVO {
  baseLocale: string;
  byCategory: Record<string, number>;
  targetLocale: string;
  totalMissing: number;
}

/** 新增词条请求载荷（POST /admin/ext/i18n/messages） */
export interface I18nMessageCreateRequest {
  category: I18nMessageCategory;
  localeCode: string;
  messageKey: string;
  messageValue: string;
  remark?: null | string;
  status?: CommonStatus;
}

/** 修改词条请求载荷（PUT /admin/ext/i18n/messages/{id}） */
export interface I18nMessageUpdateRequest {
  messageValue: string;
  remark?: null | string;
  status?: CommonStatus;
}

/** 行内补译或租户一键覆写幂等保存请求载荷（PUT /admin/ext/i18n/messages/upsert） */
export interface I18nMessageUpsertRequest {
  category: I18nMessageCategory;
  localeCode: string;
  messageKey: string;
  messageValue: string;
  remark?: null | string;
  status?: CommonStatus;
}

/** JSON 导入请求体载荷（POST /admin/ext/i18n/messages/import/json） */
export interface I18nJsonImportRequest {
  category: I18nMessageCategory;
  conflictStrategy: I18nImportConflictStrategy;
  localeCode: string;
  payload?: Record<string, unknown>;
  rawJson?: string;
}

/** 单条批量导入校验失败明细模型 */
export interface I18nImportErrorVO {
  columnName?: null | string;
  errorCode?: null | number;
  errorMessage: string;
  keyPath?: null | string;
  rawValue?: null | string;
  rowNum?: null | number;
}

/** 原子批量导入汇总响应模型 */
export interface I18nImportResultVO {
  createdCount: number;
  errors: I18nImportErrorVO[];
  failCount: number;
  feedbackToken?: null | string;
  skippedCount: number;
  successCount: number;
  totalCount: number;
  updatedCount: number;
}

/** JSON 导出筛选与展开参数（GET /admin/ext/i18n/messages/export/json） */
export interface I18nJsonExportQuery {
  category?: I18nMessageCategory;
  format?: I18nJsonExportFormat;
  localeCode: string;
  scope?: I18nExportScope;
}

/** Excel 导出筛选与模板模式参数（GET /admin/ext/i18n/messages/export/excel） */
export interface I18nExcelExportQuery {
  baseLocale?: string;
  category?: I18nMessageCategory;
  keyword?: string;
  mode?: I18nExcelExportMode;
  source?: I18nMessageSource;
  targetLocale?: string;
}

/** L2 缓存预热刷新与广播结果模型（POST /admin/ext/i18n/cache/refresh） */
export interface I18nCacheRefreshVO {
  l2Writable: boolean;
  localeCode?: null | string;
  refreshedAt?: null | string;
  refreshedBuckets: number;
  refreshedLanguages: number;
  refreshedTenants: number;
}

function normalizeImportResult(raw: I18nImportResultVO): I18nImportResultVO {
  return {
    createdCount: raw?.createdCount ?? 0,
    errors: Array.isArray(raw?.errors) ? raw.errors : [],
    failCount: raw?.failCount ?? 0,
    feedbackToken: raw?.feedbackToken ?? null,
    skippedCount: raw?.skippedCount ?? 0,
    successCount: raw?.successCount ?? 0,
    totalCount: raw?.totalCount ?? 0,
    updatedCount: raw?.updatedCount ?? 0,
  };
}

function isWrappedResultEnvelope(
  value: unknown,
): value is Result<I18nBundleVO | null | undefined> {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    'code' in (value as Record<string, unknown>) &&
    typeof (value as { code?: unknown }).code === 'number'
  );
}

/**
 * 拉取公开启用态语种清单与当前协商语种（支持通过 `loginExtensions` 元数据路径覆写）。
 */
export async function getPublicI18nLanguagesApi(
  params?: { lang?: string },
  endpointPath = '/public/ext/i18n/languages',
): Promise<I18nPublicLanguagesVO> {
  const data = await requestClient.get<I18nPublicLanguagesVO>(endpointPath, {
    params: params?.lang ? { lang: params.lang } : undefined,
    silentError: true,
    skipAuthHeader: true,
  } as AdminRequestConfig);
  return {
    defaultLocale: data?.defaultLocale ?? 'zh-CN',
    languages: Array.isArray(data?.languages) ? data.languages : [],
    resolvedLocale: data?.resolvedLocale ?? 'zh-CN',
  };
}

/**
 * 拉取公开 `UI` 语言包，内置强 `ETag` (`If-None-Match`) 与 HTTP `304 Not Modified` 识别。
 * 登录态请求自动携带认证头与 `X-Tenant-Id` 以获取当前租户覆写合并层。
 */
export async function fetchPublicI18nBundleApi(options?: {
  endpointPath?: string;
  ifNoneMatch?: string;
  lang?: string;
}): Promise<FetchPublicBundleResult> {
  const endpointPath = options?.endpointPath || '/public/ext/i18n/bundle';
  const headers: Record<string, string> = {};
  if (options?.ifNoneMatch) {
    headers['If-None-Match'] = options.ifNoneMatch;
  }
  if (options?.lang) {
    headers['X-Locale'] = options.lang;
  }

  const response = await requestClient.get<
    AxiosResponse<I18nBundleVO | Result<I18nBundleVO> | string>
  >(endpointPath, {
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    params: options?.lang ? { lang: options.lang } : undefined,
    responseReturn: 'raw',
    silentError: true,
    validateStatus: (status: number) =>
      (status >= 200 && status < 300) || status === 304,
  } as AdminRequestConfig);

  if (response?.status === 304) {
    return { status: 'not-modified' };
  }

  const rawBody = response?.data as unknown;
  let bundleCandidate: null | Partial<I18nBundleVO> | undefined;
  if (isWrappedResultEnvelope(rawBody)) {
    if (rawBody.code !== SUCCESS_CODE) {
      throw new AdminApiError({
        code: rawBody.code,
        data: rawBody.data,
        msg: rawBody.msg || '获取多语言包失败',
        status: response?.status,
        traceId: rawBody.traceId,
      });
    }
    bundleCandidate = rawBody.data;
  } else if (rawBody && typeof rawBody === 'object') {
    bundleCandidate = rawBody;
  }

  if (
    !bundleCandidate ||
    typeof bundleCandidate !== 'object' ||
    typeof bundleCandidate.locale !== 'string'
  ) {
    return { status: 'not-modified' };
  }

  return {
    bundle: {
      defaultLocale: bundleCandidate.defaultLocale ?? 'zh-CN',
      etag: bundleCandidate.etag ?? '',
      locale: bundleCandidate.locale,
      messages: bundleCandidate.messages ?? {},
      tenantId: bundleCandidate.tenantId ?? '0',
    },
    status: 'ok',
  };
}

/** 查询全部平台语种列表（含启停状态与默认标记） */
export async function listI18nLanguagesApi(): Promise<I18nLanguageVO[]> {
  const list = await requestClient.get<I18nLanguageVO[]>(
    '/admin/ext/i18n/languages',
  );
  return Array.isArray(list) ? list : [];
}

/** 查询单个平台语种详情 */
export async function getI18nLanguageDetailApi(
  id: string,
): Promise<I18nLanguageVO> {
  return await requestClient.get<I18nLanguageVO>(
    `/admin/ext/i18n/languages/${encodeURIComponent(id.trim())}`,
  );
}

/** 新增平台全局语种 */
export async function createI18nLanguageApi(
  data: I18nLanguageCreateRequest,
): Promise<string> {
  return await requestClient.post<string>('/admin/ext/i18n/languages', data, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 修改平台全局语种基础展示信息 */
export async function updateI18nLanguageApi(
  id: string,
  data: I18nLanguageUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/ext/i18n/languages/${encodeURIComponent(id.trim())}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 切换平台语种启停状态 */
export async function updateI18nLanguageStatusApi(
  id: string,
  status: CommonStatus,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/ext/i18n/languages/${encodeURIComponent(id.trim())}/status`,
    { status },
    { silentError: true } as AdminRequestConfig,
  );
}

/** 将指定启用态语种切换为系统默认语种 */
export async function setDefaultI18nLanguageApi(id: string): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/ext/i18n/languages/${encodeURIComponent(id.trim())}/default`,
    undefined,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 物理删除无词条引用的非默认语种 */
export async function deleteI18nLanguageApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/ext/i18n/languages/${encodeURIComponent(id.trim())}`,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 分页查询目标语种词条的双视角合并视图 */
export async function getI18nMessagePageApi(
  params?: I18nMessagePageQuery,
): Promise<PageResult<I18nMessageMergedVO>> {
  const page = await requestClient.get<PageResult<I18nMessageMergedVO>>(
    '/admin/ext/i18n/messages/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 统计目标语种相对基准对照语种的未译摘要计数 */
export async function getI18nMissingSummaryApi(params?: {
  baseLocale?: string;
  targetLocale?: string;
}): Promise<I18nMissingSummaryVO> {
  const summary = await requestClient.get<I18nMissingSummaryVO>(
    '/admin/ext/i18n/messages/missing-summary',
    { params },
  );
  return {
    baseLocale: summary?.baseLocale ?? '',
    byCategory: summary?.byCategory ?? {},
    targetLocale: summary?.targetLocale ?? '',
    totalMissing: summary?.totalMissing ?? 0,
  };
}

/** 查询单条词条物理记录详情 */
export async function getI18nMessageDetailApi(
  id: string,
): Promise<I18nMessageDetailVO> {
  return await requestClient.get<I18nMessageDetailVO>(
    `/admin/ext/i18n/messages/${encodeURIComponent(id.trim())}`,
  );
}

/** 新增多语言词条 */
export async function createI18nMessageApi(
  data: I18nMessageCreateRequest,
): Promise<string> {
  return await requestClient.post<string>('/admin/ext/i18n/messages', data, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 按物理主键修改词条译文、状态与备注 */
export async function updateI18nMessageApi(
  id: string,
  data: I18nMessageUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/ext/i18n/messages/${encodeURIComponent(id.trim())}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 行内补译或租户一键覆写幂等 Upsert 保存 */
export async function upsertI18nMessageApi(
  data: I18nMessageUpsertRequest,
): Promise<string> {
  return await requestClient.put<string>(
    '/admin/ext/i18n/messages/upsert',
    data,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 批量物理删除词条或还原租户覆写记录至平台基线 */
export async function deleteI18nMessagesApi(
  ids: string | string[],
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/ext/i18n/messages/${pathIds}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 通过文件上传整批原子校验导入 JSON 语言包 */
export async function importI18nJsonFileApi(
  file: File,
  options: {
    category: I18nMessageCategory;
    conflictStrategy: I18nImportConflictStrategy;
    localeCode: string;
  },
): Promise<I18nImportResultVO> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('localeCode', options.localeCode);
  formData.append('category', options.category);
  formData.append('conflictStrategy', options.conflictStrategy);
  const result = await requestClient.post<I18nImportResultVO>(
    '/admin/ext/i18n/messages/import/json',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      silentError: true,
      timeout: I18N_IMPORT_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return normalizeImportResult(result);
}

/** 通过 JSON 文本或对象请求体执行整批原子校验导入 */
export async function importI18nJsonPayloadApi(
  data: I18nJsonImportRequest,
): Promise<I18nImportResultVO> {
  const result = await requestClient.post<I18nImportResultVO>(
    '/admin/ext/i18n/messages/import/json',
    data,
    {
      silentError: true,
      timeout: I18N_IMPORT_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return normalizeImportResult(result);
}

/** 导出 JSON 语言包并触发浏览器下载 */
export async function exportI18nJsonApi(
  params: I18nJsonExportQuery,
): Promise<string> {
  const fallbackName = `i18n-${params.localeCode}.json`;
  const result = await requestBlobDownload(
    'GET',
    '/admin/ext/i18n/messages/export/json',
    fallbackName,
    { config: { params } },
  );
  return saveBlobDownload(result, fallbackName);
}

/** 上传 Excel 工作簿（`.xlsx` <= 5MB / <= 5,000 行）执行整批原子校验导入 */
export async function importI18nExcelApi(
  file: File,
  options?: {
    conflictStrategy?: I18nImportConflictStrategy;
    defaultLocale?: string;
  },
): Promise<I18nImportResultVO> {
  const formData = new FormData();
  formData.append('file', file);
  if (options?.defaultLocale) {
    formData.append('defaultLocale', options.defaultLocale);
  }
  if (options?.conflictStrategy) {
    formData.append('conflictStrategy', options.conflictStrategy);
  }
  const result = await requestClient.post<I18nImportResultVO>(
    '/admin/ext/i18n/messages/import/excel',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      silentError: true,
      timeout: I18N_IMPORT_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return normalizeImportResult(result);
}

/** 流式导出 Excel 词条台账或缺失待补译对照模板工作簿 */
export async function exportI18nExcelApi(
  params?: I18nExcelExportQuery,
): Promise<string> {
  const defaultName =
    params?.mode === 'MISSING_TEMPLATE'
      ? `i18n-missing-${params.targetLocale || 'template'}.xlsx`
      : `i18n-messages-${params?.targetLocale || 'all'}.xlsx`;
  const result = await requestBlobDownload(
    'GET',
    '/admin/ext/i18n/messages/export/excel',
    defaultName,
    { config: { params } },
  );
  return saveBlobDownload(result, defaultName);
}

/** 按令牌下载 Excel 导入标红批注纠错工作簿 */
export async function downloadI18nImportFeedbackApi(
  feedbackToken: string,
): Promise<BlobDownloadResult> {
  return await requestBlobDownload(
    'GET',
    `/admin/ext/i18n/messages/import/feedback/${encodeURIComponent(feedbackToken.trim())}`,
    '多语言词条导入批注反馈.xlsx',
  );
}

/** 手动刷新预热多语言 L2 缓存并广播集群失效 */
export async function refreshI18nCacheApi(
  localeCode?: string,
): Promise<I18nCacheRefreshVO> {
  const trimmed = localeCode?.trim();
  return await requestClient.post<I18nCacheRefreshVO>(
    '/admin/ext/i18n/cache/refresh',
    trimmed ? { localeCode: trimmed } : {},
    { silentError: true } as AdminRequestConfig,
  );
}
