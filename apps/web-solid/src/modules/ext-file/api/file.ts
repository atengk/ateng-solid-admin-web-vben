import type { PageQuery, PageResult } from '#/api';

import {
  AUTH_TOKEN_HEADER,
  createPageResult,
  formatBatchPathIds,
  requestClient,
  TENANT_ID_HEADER,
} from '#/api';

/**
 * 文件与附件管理扩展 VBen HTTP API 与强类型契约（对齐后端 ExtFileController / ExtFileUploadController）。
 *
 * @author Ateng
 * @since 2026-12-04
 */

/** 附件访问级别字面量（PRIVATE=私有，PUBLIC=公开） */
export type FileAccessLevel = 'PRIVATE' | 'PUBLIC';

/** 附件分类字面量（IMAGE / DOCUMENT / TEXT / ARCHIVE / OTHER） */
export type FileCategory = 'ARCHIVE' | 'DOCUMENT' | 'IMAGE' | 'OTHER' | 'TEXT';

/** 附件业务空间域字面量（LEDGER=后台台账，PERSONAL_DROP=个人快传） */
export type FileBizScope = 'LEDGER' | 'PERSONAL_DROP';

/** 受控文件外链状态字面量（ACTIVE=生效中，REVOKED=已撤销） */
export type FileShareStatus = 'ACTIVE' | 'REVOKED';

/** 上传传输协议模式字面量 */
export type ExtFileUploadMode =
  | 'PRESIGNED_MULTIPART'
  | 'PRESIGNED_SINGLE'
  | 'SERVER_PROXY';

/** 附件访问外链类型字面量 */
export type ExtFileUrlType = 'PRESIGNED' | 'PUBLIC_DIRECT';

/** 文件台账分页查询参数 */
export interface ExtFileQuery extends PageQuery {
  accessLevel?: FileAccessLevel;
  beginTime?: string;
  bizScope?: FileBizScope;
  bizType?: string;
  endTime?: string;
  fileCategory?: FileCategory;
  originalName?: string;
  uploadUserName?: string;
}

/** 不可变附件台账列表与详情视图对象 */
export interface ExtFileVO {
  accessLevel: FileAccessLevel;
  bizId?: null | string;
  bizScope?: FileBizScope | null;
  bizType?: null | string;
  contentSha256?: null | string;
  contentType: string;
  createTime: string;
  etag?: null | string;
  fileCategory: FileCategory;
  fileExt: string;
  fileSize: number;
  id: string;
  objectKey: string;
  originalName: string;
  remark?: null | string;
  storageType: string;
  tenantId: string;
  uploadUserId: string;
  uploadUserName: string;
}

/** 文件访问链接响应模型 */
export interface FileAccessUrlVO {
  disposition: string;
  expireAt?: null | string;
  id: string;
  url: string;
  urlType: ExtFileUrlType;
}

/** 纯文本文件安全在线预览响应模型 */
export interface FileTextPreviewVO {
  charset: string;
  content: string;
  contentType: string;
  fileExt: string;
  fileSize: number;
  id: string;
  originalName: string;
}

/** 上传初始化请求参数 */
export interface FileUploadInitRequest {
  accessLevel?: FileAccessLevel;
  bizId?: string;
  bizType?: string;
  contentType?: string;
  fileSize: number;
  originalName: string;
  remark?: string;
}

/** 分片预签名直传地址视图 */
export interface FileUploadPartUrlVO {
  headers?: Record<string, string>;
  partNumber: number;
  uploadUrl: string;
}

/** 上传初始化响应视图 */
export interface FileUploadInitVO {
  expireAt: string;
  objectKey: string;
  partSize: number | string;
  partUrls?: FileUploadPartUrlVO[];
  totalParts: number | string;
  uploadHeaders?: Record<string, string>;
  uploadMode: ExtFileUploadMode;
  uploadToken: string;
  uploadUrl?: null | string;
}

/** 代理上传分片回执视图 */
export interface FileUploadPartVO {
  etag?: null | string;
  partNumber: number;
  uploadedSize: number;
  uploadToken: string;
}

/** 创建受控文件外链分享请求参数（POST /admin/ext/file/shares） */
export interface FileShareCreateRequest {
  expireDays?: number;
  expireTime?: string;
  extractCode?: string;
  fileId: string;
  maxDownloads?: number;
  permanent?: boolean;
}

/** 全租户外链分享治理分页查询参数（GET /admin/ext/file/shares/page） */
export interface FileSharePageQuery extends PageQuery {
  fileId?: string;
  originalName?: string;
  shareCode?: string;
  status?: FileShareStatus;
}

/** 受控文件外链分享列表与创建视图对象（管理列表恒不返回他人明文提取码） */
export interface FileShareVO {
  bizScope?: FileBizScope | null;
  createTime: string;
  creatorUserId: string;
  creatorUserName: string;
  downloadCount: number;
  expireTime?: null | string;
  extractCode?: null | string;
  fileDeleted?: boolean | null;
  fileExt?: null | string;
  fileId: string;
  fileSize?: null | number;
  hasExtractCode: boolean;
  id: string;
  maxDownloads?: null | number;
  originalName?: null | string;
  revokedTime?: null | string;
  shareCode: string;
  status: FileShareStatus;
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
 * 清洗浏览器 S3 预签名直传请求头，强制剥离管理端认证头、租户头与浏览器禁用头。
 *
 * @param rawHeaders 后端下发的签名建议请求头
 * @returns 干净的可透传直传请求头映射
 */
export function sanitizeDirectUploadHeaders(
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

/**
 * 分页查询当前工作租户下的附件台账。
 */
export async function getExtFilePageApi(
  params?: ExtFileQuery,
): Promise<PageResult<ExtFileVO>> {
  const page = await requestClient.get<PageResult<ExtFileVO>>(
    '/admin/ext/file/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单条附件档案详情。
 */
export async function getExtFileDetailApi(id: string): Promise<ExtFileVO> {
  return requestClient.get<ExtFileVO>(
    `/admin/ext/file/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 签发附件访问或下载链接。
 */
export async function getExtFileAccessUrlApi(
  id: string,
  disposition: 'attachment' | 'inline' = 'attachment',
): Promise<FileAccessUrlVO> {
  return requestClient.get<FileAccessUrlVO>(
    `/admin/ext/file/${encodeURIComponent(id.trim())}/access-url`,
    { params: { disposition } },
  );
}

/**
 * 安全读取受控纯文本附件内容用于前端纯文本转义预览。
 */
export async function getExtFileTextPreviewApi(
  id: string,
): Promise<FileTextPreviewVO> {
  return requestClient.get<FileTextPreviewVO>(
    `/admin/ext/file/${encodeURIComponent(id.trim())}/text-preview`,
  );
}

/**
 * 批量删除指定附件台账记录（单次最多 50 条）。
 */
export async function deleteExtFilesApi(
  ids: readonly string[] | string,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`/admin/ext/file/${pathIds}`);
}

/**
 * 初始化上传会话并获取服务端裁决的传输模式。
 */
export async function initExtFileUploadApi(
  data: FileUploadInitRequest,
  signal?: AbortSignal,
): Promise<FileUploadInitVO> {
  return requestClient.post<FileUploadInitVO>(
    '/admin/ext/file/upload/init',
    data,
    {
      signal,
    },
  );
}

/**
 * 使用纯净独立请求客户端向 S3 预签名地址直传二进制块（严禁携带管理端认证/租户请求头与禁用头）。
 */
export async function putPresignedObjectApi(
  uploadUrl: string,
  payload: Blob,
  rawHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<void> {
  const headers = sanitizeDirectUploadHeaders(rawHeaders);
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

/**
 * 经服务端受控代理上传单个二进制分片流（保留管理端鉴权与租户头）。
 */
export async function uploadExtFileProxyPartApi(
  uploadToken: string,
  partNumber: number,
  chunk: Blob,
  options?: {
    onUploadProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<FileUploadPartVO> {
  return requestClient.put<FileUploadPartVO>(
    `/admin/ext/file/upload/proxy/${encodeURIComponent(uploadToken)}/${partNumber}`,
    chunk,
    {
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      onUploadProgress: options?.onUploadProgress
        ? (event) => {
            const total = event.total ?? chunk.size;
            options.onUploadProgress?.(event.loaded, total);
          }
        : undefined,
      signal: options?.signal,
      timeout: 120_000,
    },
  );
}

/**
 * 提交上传完成确认请求，触发服务端四步安全闸校验与入库。
 */
export async function confirmExtFileUploadApi(
  uploadToken: string,
  signal?: AbortSignal,
): Promise<ExtFileVO> {
  return requestClient.post<ExtFileVO>(
    '/admin/ext/file/upload/confirm',
    { uploadToken },
    {
      signal,
      timeout: 120_000,
    },
  );
}

/**
 * 主动中止进行中的上传会话并通知后端清理残留。
 */
export async function abortExtFileUploadApi(
  uploadToken: string,
): Promise<void> {
  if (!uploadToken.trim()) {
    return;
  }
  await requestClient.post('/admin/ext/file/upload/abort', {
    uploadToken,
  });
}

/**
 * 管理台为当前工作租户下指定附件创建受控外链（需要 `ext:file:share:manage` 权限）。
 */
export async function createAdminFileShareApi(
  data: FileShareCreateRequest,
): Promise<FileShareVO> {
  return requestClient.post<FileShareVO>('/admin/ext/file/shares', data);
}

/**
 * 管理台分页查询当前工作租户下全部受控外链分享台账（不含他人明文提取码）。
 */
export async function getAdminFileSharePageApi(
  params?: FileSharePageQuery,
): Promise<PageResult<FileShareVO>> {
  const page = await requestClient.get<PageResult<FileShareVO>>(
    '/admin/ext/file/shares/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 管理台强制撤销指定受控外链分享。
 */
export async function revokeAdminFileShareApi(id: string): Promise<void> {
  const trimmed = id.trim();
  if (!trimmed) {
    return;
  }
  await requestClient.put(
    `/admin/ext/file/shares/${encodeURIComponent(trimmed)}/revoke`,
  );
}
