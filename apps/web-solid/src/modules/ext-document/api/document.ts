import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import {
  AUTH_TOKEN_HEADER,
  createPageResult,
  formatBatchPathIds,
  requestBlobDownload,
  requestClient,
  saveBlobDownload,
  TENANT_ID_HEADER,
} from '#/api';

/**
 * VBen 文档中心管理台 HTTP API 与强类型契约
 * （1:1 对齐后端 DocCapability / DocTemplate / DocSeal / DocGovern / DocRecord 5 个控制器，
 * 全部雪花主外键 ID 全程保持 string；重型套打、转换、批量打包与 PDF 治理显式覆写 60s 超时；
 * 单页栅格定位底图口令仅通过请求头 `X-Pdf-Password` 传递，严禁写入 URL Query）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/**
 * 文档套打、转换、批量打包与 PDF 治理接口局部超时（对齐网关 60000ms）。
 */
export const DOC_HEAVY_REQUEST_TIMEOUT_MS = 60_000;

/**
 * 与后端 sys_menu 63001 ~ 63012 严格对齐的 12 项权限编码。
 */
export const DOC_PERMS = {
  GOVERN_DECRYPT: 'ext:document:govern:decrypt',
  GOVERN_EXECUTE: 'ext:document:govern:execute',
  RECORD_DOWNLOAD_ANY: 'ext:document:record:download-any',
  RECORD_LIST_ALL: 'ext:document:record:list-all',
  RECORD_PERMANENT: 'ext:document:record:permanent',
  RECORD_QUERY: 'ext:document:record:query',
  SEAL_MANAGE: 'ext:document:seal:manage',
  SEAL_PERSONAL: 'ext:document:seal:personal',
  SEAL_QUERY: 'ext:document:seal:query',
  TEMPLATE_MANAGE: 'ext:document:template:manage',
  TEMPLATE_QUERY: 'ext:document:template:query',
  TEMPLATE_RENDER: 'ext:document:template:render',
} as const;

export type DocumentTemplateType = 'PDF_FORM' | 'WORD_DOCX';
export type DocumentFieldRenderKind =
  | 'CONDITION'
  | 'FLOATING_SEAL'
  | 'IMAGE'
  | 'LOOP_COLUMN'
  | 'LOOP_ROW'
  | 'TEXT';
export type DocumentSealScope = 'PERSONAL' | 'TENANT_PUBLIC';
export type DocumentRetentionPolicy = 'PERMANENT' | 'STANDARD' | 'TRIAL_TEMP';
export type DocumentOutputFormat = 'ORIGINAL' | 'PDF';
export type DocumentOperationType =
  | 'BATCH_RENDER'
  | 'DOCX_TO_PDF'
  | 'PDF_DECRYPT'
  | 'PDF_GOVERN'
  | 'TEMPLATE_RENDER'
  | 'TEMPLATE_TRIAL';
export type DocumentWatermarkLayer = 'OVERLAY' | 'UNDERLAY';
export type DocumentSealPositionMode = 'COORDINATE' | 'CROSS_PAGE' | 'KEYWORD';
export type DocumentSealMatchMode = 'ALL' | 'FIRST' | 'LAST';
export type DocGovernUploadMode =
  | 'PRESIGNED_MULTIPART'
  | 'PRESIGNED_SINGLE'
  | 'SERVER_PROXY';
export type DocTemplateSourceScope = 'ALL' | 'PLATFORM_SHARED' | 'TENANT';
export type DocRecordStatus = 'FAILED' | 'SUCCESS';
export type DocumentPrintPaperSize = 'A4' | 'A5' | 'LETTER' | 'THERMAL_80MM';
export type DocumentPrintOrientation = 'LANDSCAPE' | 'PORTRAIT';

/** 模板级本机原生打印预设模型（对齐后端 DocPrintPresetDTO） */
export interface DocPrintPresetDTO {
  defaultCopies: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  maxPrintCount?: null | number;
  orientation: DocumentPrintOrientation;
  paperSize: DocumentPrintPaperSize;
}

export interface DocCapabilitiesVO {
  asyncBatchAvailable: boolean;
  asyncBatchMaxCount: number;
  maxPdfInputBytes: number;
  maxPdfPages: number;
  maxSealBytes: number;
  maxTemplateBytes: number;
  maxWatermarkTextLength: number;
  pdfConvertAvailable: boolean;
  previewImageMaxDpi: number;
  standardRetentionDays: number;
  syncBatchMaxCount: number;
  trialRetentionHours: number;
  uploadMode: 'AUTO' | 'SERVER_PROXY';
  visualSealDisclaimer: string;
}

export interface DocTemplateFieldSchema {
  childFields?: DocTemplateFieldSchema[] | null;
  defaultValue?: null | string;
  exampleValue?: null | string;
  label?: null | string;
  name: string;
  renderKind?: DocumentFieldRenderKind | null;
  required?: boolean | null;
}

export interface DocTemplatePageQuery extends PageQuery {
  category?: string;
  sourceScope?: DocTemplateSourceScope;
  status?: number;
  templateCode?: string;
  templateName?: string;
  templateType?: DocumentTemplateType;
}

export interface DocTemplatePageItemVO {
  canManage: boolean;
  category?: null | string;
  createBy?: null | string;
  createTime?: null | string;
  defaultRetentionPolicy: DocumentRetentionPolicy;
  description?: null | string;
  enabled: boolean;
  fileSha256: string;
  fileSize: number;
  id: string;
  isShared: boolean;
  originalFilename: string;
  platformShared: boolean;
  printPreset?: DocPrintPresetDTO | null;
  status: number;
  templateCode: string;
  templateName: string;
  templateRevision: number;
  templateType: DocumentTemplateType;
  tenantId: string;
  updateTime?: null | string;
  version: number;
}

export interface DocTemplateDetailVO extends DocTemplatePageItemVO {
  fieldSchema: DocTemplateFieldSchema[];
}

export interface DocTemplateOptionVO {
  category?: null | string;
  defaultRetentionPolicy: DocumentRetentionPolicy;
  fieldSchema: DocTemplateFieldSchema[];
  id: string;
  isShared: boolean;
  templateCode: string;
  templateName: string;
  templateRevision: number;
  templateType: DocumentTemplateType;
  tenantId: string;
}

export interface DocTemplateUpdateRequest {
  category?: null | string;
  defaultRetentionPolicy?: DocumentRetentionPolicy;
  description?: null | string;
  fieldSchema?: DocTemplateFieldSchema[];
  platformShared?: boolean;
  printPreset?: DocPrintPresetDTO | null;
  templateName: string;
  version?: number;
}

export interface DocTemplateCloneRequest {
  category?: string;
  templateCode?: string;
  templateName?: string;
}

export interface DocumentWatermarkSpec {
  colorHex?: string;
  fontSize?: number;
  imageSealId?: null | string;
  layer?: DocumentWatermarkLayer;
  opacity?: number;
  rotation?: number;
  skipPages?: number[];
  targetPages?: number[];
  text?: null | string;
}

export interface DocumentSealSpec {
  heightPt?: number;
  ignoreCase?: boolean;
  keyword?: string;
  matchMode?: DocumentSealMatchMode;
  offsetX?: number;
  offsetY?: number;
  pageNo?: number;
  positionMode: DocumentSealPositionMode;
  sealId: string;
  targetPages?: number[];
  widthPt?: number;
  x?: number;
  y?: number;
}

export interface DocumentRedactAreaSpec {
  height: number;
  pageNo: number;
  width: number;
  x: number;
  y: number;
}

export interface DocumentRedactSpec {
  areas?: DocumentRedactAreaSpec[];
  ignoreCase?: boolean;
  keywords?: string[];
  stripMetadata?: boolean;
}

export interface DocumentSecuritySpec {
  allowCopy?: boolean;
  allowModify?: boolean;
  allowPrint?: boolean;
  ownerPassword?: null | string;
  userPassword?: null | string;
}

export interface DocumentGovernanceSpec {
  flattenForms?: boolean;
  redact?: DocumentRedactSpec | null;
  seals?: DocumentSealSpec[];
  security?: DocumentSecuritySpec | null;
  sourcePassword?: null | string;
  watermark?: DocumentWatermarkSpec | null;
}

export interface DocTemplateRenderRequest {
  bizNo?: string;
  bizType?: string;
  governance?: DocumentGovernanceSpec | null;
  outputFormat?: DocumentOutputFormat;
  retentionPolicy?: DocumentRetentionPolicy;
  sealBindings?: Record<string, string>;
  trial?: boolean;
  variables?: Record<string, unknown>;
}

export interface DocBatchRenderRequest {
  async?: boolean;
  bizNo?: string;
  bizType?: string;
  governance?: DocumentGovernanceSpec | null;
  outputFormat?: DocumentOutputFormat;
  retentionPolicy?: DocumentRetentionPolicy;
  rows: Record<string, unknown>[];
  sealBindings?: Record<string, string>;
}

export interface DocOperationResultVO {
  artifactExpireTime?: null | string;
  contentType: string;
  filename: string;
  fileSize: number;
  operationType: DocumentOperationType;
  pageCount: number;
  previewUrl: string;
  recordId: string;
  recordNo: string;
  retentionPolicy: DocumentRetentionPolicy;
  sha256: string;
}

export interface DocBatchRenderResultVO {
  asyncSubmitted: boolean;
  asyncTaskId?: null | string;
  record?: DocOperationResultVO | null;
  totalCount: number;
}

export interface DocSealPageQuery extends PageQuery {
  sealCode?: string;
  sealName?: string;
  sealScope?: DocumentSealScope;
  status?: number;
}

export interface DocSealPageItemVO {
  canManage: boolean;
  contentType: string;
  createBy?: null | string;
  createTime?: null | string;
  defaultHeightPt: number;
  defaultWidthPt: number;
  enabled: boolean;
  fileSha256: string;
  fileSize: number;
  id: string;
  imageHeight: number;
  imageUrl: string;
  imageWidth: number;
  ownerUserId: string;
  remark?: null | string;
  sealCode: string;
  sealName: string;
  sealScope: DocumentSealScope;
  status: number;
  tenantId: string;
  updateTime?: null | string;
  version: number;
  visualSealDisclaimer?: null | string;
}

export interface DocSealOptionVO {
  contentType: string;
  defaultHeightPt: number;
  defaultWidthPt: number;
  id: string;
  imageHeight: number;
  imageUrl: string;
  imageWidth: number;
  sealCode: string;
  sealName: string;
  sealScope: DocumentSealScope;
  visualSealDisclaimer?: null | string;
}

export interface DocSealUpdateRequest {
  defaultHeightPt?: number;
  defaultWidthPt?: number;
  remark?: null | string;
  sealName: string;
  version?: number;
}

export interface DocGovernUploadInitRequest {
  contentType?: string;
  filename: string;
  fileSize: number;
}

export interface DocGovernUploadPartUrlVO {
  partNumber: number;
  uploadUrl: string;
}

export interface DocGovernUploadInitVO {
  expireAt: string;
  partSize: number;
  partUrls?: DocGovernUploadPartUrlVO[];
  totalParts: number;
  uploadHeaders?: Record<string, string>;
  uploadMode: DocGovernUploadMode;
  uploadToken: string;
  uploadUrl?: null | string;
}

export interface DocGovernUploadPartVO {
  partNumber: number;
  partSize: number;
  uploadToken: string;
}

export interface DocGovernExecuteRequest {
  bizNo?: string;
  bizType?: string;
  governance: DocumentGovernanceSpec;
  retentionPolicy?: DocumentRetentionPolicy;
  sourceRecordId?: string;
  uploadToken?: string;
}

export interface DocGovernDecryptRequest {
  bizNo?: string;
  bizType?: string;
  retentionPolicy?: DocumentRetentionPolicy;
  sourcePassword: string;
  sourceRecordId?: string;
  uploadToken?: string;
}

export interface DocRecordPageQuery extends PageQuery {
  artifactCleaned?: number;
  beginTime?: string;
  endTime?: string;
  keyword?: string;
  operationType?: DocumentOperationType;
  recordNo?: string;
  retentionPolicy?: DocumentRetentionPolicy;
  status?: DocRecordStatus;
}

export interface DocRecordPageItemVO {
  artifactCleaned: boolean;
  artifactContentType?: null | string;
  artifactExpireTime?: null | string;
  artifactFilename?: null | string;
  artifactFileSize: number;
  artifactSha256?: null | string;
  bizNo?: null | string;
  bizType?: null | string;
  canDownload: boolean;
  canPreview: boolean;
  canRegovern: boolean;
  createTime: string;
  durationMs: number;
  errorMessage?: null | string;
  id: string;
  lastPrintedAt?: null | string;
  lastPrintedBy?: null | string;
  operationType: DocumentOperationType;
  operatorUserId: string;
  operatorUsername: string;
  pageCount: number;
  printCount?: null | number;
  printPreset?: DocPrintPresetDTO | null;
  recordNo: string;
  retentionPolicy: DocumentRetentionPolicy;
  sourceFilename?: null | string;
  sourceFileSize?: null | number;
  sourceRecordId?: null | string;
  sourceSha256?: null | string;
  status: DocRecordStatus;
  templateCode?: null | string;
  templateId?: null | string;
  templateName?: null | string;
  templateRevision?: null | number;
  traceId?: null | string;
}

export interface DocRecordDetailVO extends DocRecordPageItemVO {
  paramsSnapshotJson?: null | string;
  previewUrl?: null | string;
}

export interface DocRecordDownloadUrlVO {
  downloadUrl: string;
  expireAt: string;
  filename: string;
  recordId: string;
}

export interface DocPageImageFetchOptions {
  dpi?: number;
  signal?: AbortSignal;
  sourcePassword?: string;
}

const DIRECT_FORBIDDEN_HEADER_NAMES = new Set([
  AUTH_TOKEN_HEADER.toLowerCase(),
  'authorization',
  'connection',
  'content-length',
  'host',
  TENANT_ID_HEADER.toLowerCase(),
]);

/**
 * 清洗 S3 预签名直传请求头，强制剥离管理端认证头、租户头与浏览器禁止覆写头。
 */
export function sanitizeDocDirectUploadHeaders(
  rawHeaders?: Readonly<Record<string, string>>,
): Record<string, string> {
  if (!rawHeaders) {
    return {};
  }
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    const cleanKey = key.trim();
    if (
      !cleanKey ||
      DIRECT_FORBIDDEN_HEADER_NAMES.has(cleanKey.toLowerCase())
    ) {
      continue;
    }
    if (typeof value === 'string' && value.length > 0) {
      sanitized[cleanKey] = value;
    }
  }
  return sanitized;
}

function buildPdfPasswordHeaders(
  sourcePassword?: string,
): Record<string, string> | undefined {
  const trimmed = sourcePassword?.trim();
  if (!trimmed) {
    return undefined;
  }
  return { 'X-Pdf-Password': trimmed };
}

function triggerExternalUrlDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

function toSafeDocNumber(value: unknown, fallback: number): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : fallback;
}

/** 探测当前运行环境的 Gotenberg 转 PDF 可用性、异步批量开关与安全限制阈值。 */
export async function getDocCapabilitiesApi(): Promise<DocCapabilitiesVO> {
  const raw = await requestClient.get<DocCapabilitiesVO>(
    '/admin/ext/document/capabilities',
  );
  return {
    ...raw,
    asyncBatchMaxCount: toSafeDocNumber(raw?.asyncBatchMaxCount, 200),
    maxPdfInputBytes: toSafeDocNumber(raw?.maxPdfInputBytes, 20 * 1024 * 1024),
    maxPdfPages: toSafeDocNumber(raw?.maxPdfPages, 100),
    maxSealBytes: toSafeDocNumber(raw?.maxSealBytes, 2 * 1024 * 1024),
    maxTemplateBytes: toSafeDocNumber(raw?.maxTemplateBytes, 5 * 1024 * 1024),
    maxWatermarkTextLength: toSafeDocNumber(raw?.maxWatermarkTextLength, 120),
    previewImageMaxDpi: toSafeDocNumber(raw?.previewImageMaxDpi, 150),
    standardRetentionDays: toSafeDocNumber(raw?.standardRetentionDays, 7),
    syncBatchMaxCount: toSafeDocNumber(raw?.syncBatchMaxCount, 20),
    trialRetentionHours: toSafeDocNumber(raw?.trialRetentionHours, 24),
  };
}

/** 分页查询可见文档模板（含本租户模板及平台共享只读模板）。 */
export async function getDocTemplatePageApi(
  params?: DocTemplatePageQuery,
): Promise<PageResult<DocTemplatePageItemVO>> {
  const page = await requestClient.get<PageResult<DocTemplatePageItemVO>>(
    '/admin/ext/document/templates/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询本租户及平台共享启用模板下拉选项。 */
export async function getDocTemplateOptionsApi(
  templateType?: DocumentTemplateType,
): Promise<DocTemplateOptionVO[]> {
  const list = await requestClient.get<DocTemplateOptionVO[]>(
    '/admin/ext/document/templates/options',
    { params: templateType ? { templateType } : undefined },
  );
  return Array.isArray(list) ? list : [];
}

/** 查询单个文档模板详情（含结构化变量 Schema）。 */
export async function getDocTemplateDetailApi(
  id: string,
): Promise<DocTemplateDetailVO> {
  return requestClient.get<DocTemplateDetailVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}`,
  );
}

/** Multipart 上传新建文档模板（≤ 5MB）。 */
export async function createDocTemplateApi(
  formData: FormData,
): Promise<DocTemplateDetailVO> {
  return requestClient.post<DocTemplateDetailVO>(
    '/admin/ext/document/templates',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

/** 更新文档模板元数据与变量 Schema。 */
export async function updateDocTemplateApi(
  id: string,
  payload: DocTemplateUpdateRequest,
): Promise<DocTemplateDetailVO> {
  return requestClient.put<DocTemplateDetailVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

/** Multipart 覆写上传模板文件，递增修订号并保留已有变量中文配置。 */
export async function overwriteDocTemplateFileApi(
  id: string,
  file: File,
): Promise<DocTemplateDetailVO> {
  const formData = new FormData();
  formData.append('file', file);
  return requestClient.post<DocTemplateDetailVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/file`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

/** 一键克隆平台共享或已有模板至当前工作租户。 */
export async function cloneDocTemplateApi(
  id: string,
  payload: DocTemplateCloneRequest = {},
): Promise<DocTemplateDetailVO> {
  return requestClient.post<DocTemplateDetailVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/clone`,
    payload,
  );
}

/** 切换文档模板启用/停用状态。 */
export async function updateDocTemplateStatusApi(
  id: string,
  enabled: boolean,
): Promise<DocTemplateDetailVO> {
  return requestClient.put<DocTemplateDetailVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/status`,
    { enabled, status: enabled ? 0 : 1 },
  );
}

/** 批量软删除文档模板（严禁删除平台共享模板）。 */
export async function deleteDocTemplatesApi(
  ids: string | string[],
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/ext/document/templates/${pathIds}`,
  );
}

/** 执行单份模板试渲染或正式套打（局部 60s 超时）。 */
export async function renderDocTemplateApi(
  id: string,
  payload: DocTemplateRenderRequest,
): Promise<DocOperationResultVO> {
  return requestClient.post<DocOperationResultVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/render`,
    payload,
    { timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/** 执行 JSON 行数组批量套打打包 ZIP（局部 60s 超时）。 */
export async function batchRenderDocTemplateApi(
  id: string,
  payload: DocBatchRenderRequest,
): Promise<DocBatchRenderResultVO> {
  return requestClient.post<DocBatchRenderResultVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/batch-render`,
    payload,
    { timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/** 执行 `.xlsx` / `.csv` 数据文件批量套打打包 ZIP（局部 60s 超时）。 */
export async function batchRenderDocTemplateFileApi(
  id: string,
  formData: FormData,
): Promise<DocBatchRenderResultVO> {
  return requestClient.post<DocBatchRenderResultVO>(
    `/admin/ext/document/templates/${encodeURIComponent(id.trim())}/batch-render-file`,
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

/** 分页查询当前租户公章及本人个人签名章。 */
export async function getDocSealPageApi(
  params?: DocSealPageQuery,
): Promise<PageResult<DocSealPageItemVO>> {
  const page = await requestClient.get<PageResult<DocSealPageItemVO>>(
    '/admin/ext/document/seals/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询套打与盖章下拉可用的启用态视觉印章列表。 */
export async function getAvailableDocSealsApi(): Promise<DocSealOptionVO[]> {
  const list = await requestClient.get<DocSealOptionVO[]>(
    '/admin/ext/document/seals/available',
  );
  return Array.isArray(list) ? list : [];
}

/** 同源鉴权拉取视觉印章 PNG / WEBP 二进制 Blob。 */
export async function fetchDocSealImageBlobApi(
  id: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return requestClient.get<Blob>(
    `/admin/ext/document/seals/${encodeURIComponent(id.trim())}/image`,
    {
      responseType: 'blob',
      signal,
      silentError: true,
    } as AdminRequestConfig<Blob>,
  );
}

/** Multipart 上传新增视觉印章（≤ 2MB PNG/WEBP）。 */
export async function createDocSealApi(
  formData: FormData,
): Promise<DocSealPageItemVO> {
  return requestClient.post<DocSealPageItemVO>(
    '/admin/ext/document/seals',
    formData,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

/** 更新视觉印章名称、默认尺寸与备注。 */
export async function updateDocSealApi(
  id: string,
  payload: DocSealUpdateRequest,
): Promise<DocSealPageItemVO> {
  return requestClient.put<DocSealPageItemVO>(
    `/admin/ext/document/seals/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

/** 切换视觉印章启用/停用状态。 */
export async function updateDocSealStatusApi(
  id: string,
  enabled: boolean,
): Promise<DocSealPageItemVO> {
  return requestClient.put<DocSealPageItemVO>(
    `/admin/ext/document/seals/${encodeURIComponent(id.trim())}/status`,
    { enabled, status: enabled ? 0 : 1 },
  );
}

/** 批量软删除视觉印章。 */
export async function deleteDocSealsApi(ids: string | string[]): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/ext/document/seals/${pathIds}`);
}

/** 初始化待治理大 PDF（≤ 20MB）上传会话。 */
export async function initDocGovernUploadApi(
  payload: DocGovernUploadInitRequest,
  signal?: AbortSignal,
): Promise<DocGovernUploadInitVO> {
  return requestClient.post<DocGovernUploadInitVO>(
    '/admin/ext/document/govern/upload-init',
    payload,
    { signal },
  );
}

/** 纯净请求向 S3 预签名地址直传二进制数据块（剥离管理端鉴权头）。 */
export async function putDocPresignedChunkApi(
  uploadUrl: string,
  payload: Blob,
  rawHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<void> {
  const headers = sanitizeDocDirectUploadHeaders(rawHeaders);
  const response = await fetch(uploadUrl, {
    body: payload,
    credentials: 'omit',
    headers,
    method: 'PUT',
    signal,
  });
  if (!response.ok) {
    throw new Error(`对象存储直传失败（HTTP ${response.status}）`);
  }
}

/** 经服务端原始二进制代理通道上传单个分片（≤ 4MB）。 */
export async function uploadDocGovernProxyPartApi(
  uploadToken: string,
  partNumber: number,
  chunk: Blob,
  options?: {
    onUploadProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<DocGovernUploadPartVO> {
  return requestClient.put<DocGovernUploadPartVO>(
    `/admin/ext/document/govern/upload-parts/${encodeURIComponent(uploadToken.trim())}/${partNumber}`,
    chunk,
    {
      headers: { 'Content-Type': 'application/octet-stream' },
      onUploadProgress: options?.onUploadProgress
        ? (event) => {
            const total = event.total ?? chunk.size;
            options.onUploadProgress?.(event.loaded, total);
          }
        : undefined,
      signal: options?.signal,
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

/** 拉取待治理上传会话指定页（1-based）PNG 定位底图（可选源口令仅走请求头 X-Pdf-Password）。 */
export async function fetchUploadSessionPageImageBlobApi(
  uploadToken: string,
  pageNo: number,
  options: DocPageImageFetchOptions = {},
): Promise<Blob> {
  return requestClient.get<Blob>(
    `/admin/ext/document/govern/upload-sessions/${encodeURIComponent(uploadToken.trim())}/pages/${pageNo}/image`,
    {
      headers: buildPdfPasswordHeaders(options.sourcePassword),
      params: options.dpi ? { dpi: options.dpi } : undefined,
      responseType: 'blob',
      signal: options.signal,
      silentError: true,
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    } as AdminRequestConfig<Blob>,
  );
}

/** 执行固定 6 步安全治理管道（局部 60s 超时）。 */
export async function executeDocGovernanceApi(
  payload: DocGovernExecuteRequest,
): Promise<DocOperationResultVO> {
  return requestClient.post<DocOperationResultVO>(
    '/admin/ext/document/govern/execute',
    payload,
    { timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/** 执行独立高危 PDF 去密导出（局部 60s 超时）。 */
export async function decryptDocPdfApi(
  payload: DocGovernDecryptRequest,
): Promise<DocOperationResultVO> {
  return requestClient.post<DocOperationResultVO>(
    '/admin/ext/document/govern/decrypt',
    payload,
    { timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/** 分页查询文档处理与治理只读归档台账。 */
export async function getDocRecordPageApi(
  params?: DocRecordPageQuery,
): Promise<PageResult<DocRecordPageItemVO>> {
  const page = await requestClient.get<PageResult<DocRecordPageItemVO>>(
    '/admin/ext/document/records/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询单条文档归档台账详情（含脱敏参数快照）。 */
export async function getDocRecordDetailApi(
  id: string,
): Promise<DocRecordDetailVO> {
  return requestClient.get<DocRecordDetailVO>(
    `/admin/ext/document/records/${encodeURIComponent(id.trim())}`,
  );
}

/** 拉取既有 PDF 归档记录指定页（1-based）PNG 定位底图（可选源口令仅走请求头 X-Pdf-Password）。 */
export async function fetchRecordPageImageBlobApi(
  id: string,
  pageNo: number,
  options: DocPageImageFetchOptions = {},
): Promise<Blob> {
  return requestClient.get<Blob>(
    `/admin/ext/document/records/${encodeURIComponent(id.trim())}/pages/${pageNo}/image`,
    {
      headers: buildPdfPasswordHeaders(options.sourcePassword),
      params: options.dpi ? { dpi: options.dpi } : undefined,
      responseType: 'blob',
      signal: options.signal,
      silentError: true,
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    } as AdminRequestConfig<Blob>,
  );
}

/**
 * 同源零凭据直链方式拉取归档记录预览流（经 requestClient 自动注入鉴权头与双态 JSON 错误嗅探）。
 */
export async function fetchDocRecordPreviewBlobApi(
  id: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return requestClient.get<Blob>(
    `/admin/ext/document/records/${encodeURIComponent(id.trim())}/preview`,
    {
      responseType: 'blob',
      signal,
      silentError: true,
      timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS,
    } as AdminRequestConfig<Blob>,
  );
}

/** 现签 5 分钟短 TTL attachment 下载链接。 */
export async function getDocRecordDownloadUrlApi(
  id: string,
): Promise<DocRecordDownloadUrlVO> {
  return requestClient.get<DocRecordDownloadUrlVO>(
    `/admin/ext/document/records/${encodeURIComponent(id.trim())}/download-url`,
  );
}

/** 获取短链并触发下载：本地回退 `/admin/...` 端点走受控 Blob 下载，跨源预签名外链走原生直链下载。 */
export async function downloadDocRecordArtifactApi(
  recordId: string,
  fallbackFilename?: null | string,
): Promise<DocRecordDownloadUrlVO> {
  const issued = await getDocRecordDownloadUrlApi(recordId);
  const targetFilename =
    issued.filename || fallbackFilename || `document-${recordId}`;
  const url = issued.downloadUrl?.trim();
  if (!url) {
    throw new Error('服务端未返回有效下载地址');
  }
  if (url.startsWith('/admin/')) {
    const result = await requestBlobDownload('GET', url, targetFilename, {
      config: { timeout: DOC_HEAVY_REQUEST_TIMEOUT_MS },
    });
    saveBlobDownload(result, targetFilename);
  } else {
    triggerExternalUrlDownload(url, targetFilename);
  }
  return issued;
}
