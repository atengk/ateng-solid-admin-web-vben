import type { PageQuery, PageResult } from '#/api';

import {
  AUTH_TOKEN_HEADER,
  createPageResult,
  requestClient,
  TENANT_ID_HEADER,
} from '#/api';

/**
 * 异步任务中心扩展模块 HTTP API 与强类型契约（零外部自研组件库依赖，
 * 对齐后端 `MyTaskController` / `MyTaskUploadController` / `ManageTaskController`）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 异步任务业务大类 */
export type AsyncTaskType = 'BATCH' | 'EXPORT' | 'IMPORT';

/** 异步任务写入提交模式 */
export type AsyncTaskCommitMode =
  | 'PARTIAL_COMMIT'
  | 'READ_ONLY'
  | 'VALIDATE_ALL_FIRST';

/** 异步任务 6 态执行状态 */
export type AsyncTaskStatus =
  | 'CANCELLED'
  | 'FAILED'
  | 'PARTIAL_SUCCESS'
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCESS';

/** 异步任务导入源文件三模自适应上传传输模式 */
export type TaskUploadMode =
  | 'PRESIGNED_MULTIPART'
  | 'PRESIGNED_SINGLE'
  | 'SERVER_PROXY';

/** 异步任务处理器元数据 */
export interface TaskHandlerMetaVO {
  allowedSourceExtensions: string[];
  commitMode: AsyncTaskCommitMode;
  displayName: string;
  maxRows: number;
  maxSourceFileBytes: number;
  rerunnable: boolean;
  sourceFileRequired: boolean;
  taskCode: string;
  taskType: AsyncTaskType;
}

/** 异步任务导入源文件上传初始化请求 */
export interface TaskUploadInitRequest {
  contentType?: string;
  fileSize: number;
  originalName: string;
  taskCode: string;
}

/** 分片预签名直传地址项 */
export interface TaskUploadPartUrlVO {
  headers?: Record<string, string>;
  partNumber: number;
  uploadUrl: string;
}

/** 异步任务导入源文件上传初始化响应 */
export interface TaskUploadInitVO {
  expireAt: string;
  objectKey: string;
  partSize: number;
  partUrls?: TaskUploadPartUrlVO[];
  totalParts: number;
  uploadHeaders?: Record<string, string>;
  uploadMode: TaskUploadMode;
  uploadToken: string;
  uploadUrl?: null | string;
}

/** 服务端代理分片上传回执 */
export interface TaskUploadPartVO {
  partNumber: number;
  partSize: number;
  uploadToken: string;
}

/** 提交新建异步任务请求参数 */
export interface TaskCreateRequest {
  params?: Record<string, unknown>;
  taskCode: string;
  taskName?: string;
  uploadToken?: string;
}

/** 异步任务提交与重跑回执视图 */
export interface TaskCreateVO {
  message: string;
  status: string;
  taskCode: string;
  taskId: string;
}

/** 异步导入前 200 条截断脱敏纠错预览条目 */
export interface AsyncTaskPreviewError {
  columnName?: null | string;
  errorMessage: string;
  rawValue?: null | string;
  rowNum: number;
}

/** 异步任务结构化结果摘要 */
export interface AsyncTaskResultSummary {
  extra: Record<string, unknown>;
  failCount: number;
  previewErrors: AsyncTaskPreviewError[];
  previewTruncated: boolean;
  processedCount: number;
  successCount: number;
  totalCount: number;
}

/** 异步任务列表行与抽屉摘要视图对象 */
export interface TaskItemVO {
  artifactCleaned: boolean;
  artifactExpireTime?: null | string;
  artifactFilename?: null | string;
  artifactFileSize: number;
  canCancel: boolean;
  canDownload: boolean;
  canRerun: boolean;
  commitMode: AsyncTaskCommitMode;
  createTime: string;
  errorCode?: null | string;
  errorMessage?: null | string;
  failCount: number;
  finishedAt?: null | string;
  hasArtifact: boolean;
  id: string;
  operatorUserId: string;
  operatorUsername: string;
  paramsDisplay: Record<string, unknown>;
  processedCount: number;
  progress: number;
  rerunFromTaskId?: null | string;
  sourceFilename?: null | string;
  sourceFileSize: number;
  stageMessage?: null | string;
  startedAt?: null | string;
  status: AsyncTaskStatus;
  successCount: number;
  taskCode: string;
  taskName: string;
  taskType: AsyncTaskType;
  tenantId: string;
  totalCount: number;
}

/** 异步任务详情抽屉视图对象 */
export interface TaskDetailVO extends TaskItemVO {
  resultSummary?: AsyncTaskResultSummary | null;
  traceId?: null | string;
}

/** 顶栏任务中心近期概览视图 */
export interface TaskRecentOverviewVO {
  items: TaskItemVO[];
  runningCount: number;
}

/** 产物 5 分钟预签名直链下载响应视图 */
export interface TaskDownloadUrlVO {
  expireAt: string;
  filename: string;
  fileSize: number;
  taskId: string;
  url: string;
}

/** 个人任务分页检索查询参数 */
export interface MyTaskPageQuery extends PageQuery {
  beginTime?: string;
  endTime?: string;
  keyword?: string;
  status?: AsyncTaskStatus;
  taskCode?: string;
  taskType?: AsyncTaskType;
}

/** 全租户任务治理分页检索查询参数 */
export interface ManageTaskPageQuery extends PageQuery {
  beginTime?: string;
  endTime?: string;
  operatorUsername?: string;
  status?: AsyncTaskStatus;
  taskCode?: string;
  taskType?: AsyncTaskType;
}

const DIRECT_FORBIDDEN_HEADER_NAMES = new Set([
  AUTH_TOKEN_HEADER.toLowerCase(),
  'authorization',
  'connection',
  'content-length',
  'host',
  TENANT_ID_HEADER.toLowerCase(),
]);

function normalizeNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeTaskItem(
  item: TaskItemVO,
  forceManageReadonly = false,
): TaskItemVO {
  return {
    ...item,
    canCancel: item.canCancel ?? false,
    canDownload: forceManageReadonly ? false : (item.canDownload ?? false),
    canRerun: forceManageReadonly ? false : (item.canRerun ?? false),
    failCount: normalizeNumber(item.failCount),
    paramsDisplay:
      item.paramsDisplay && typeof item.paramsDisplay === 'object'
        ? item.paramsDisplay
        : {},
    processedCount: normalizeNumber(item.processedCount),
    progress: normalizeNumber(item.progress),
    successCount: normalizeNumber(item.successCount),
    totalCount: normalizeNumber(item.totalCount),
  };
}

function normalizeResultSummary(
  summary?: AsyncTaskResultSummary | null,
): AsyncTaskResultSummary | null {
  if (!summary || typeof summary !== 'object') {
    return null;
  }
  return {
    extra:
      summary.extra && typeof summary.extra === 'object' ? summary.extra : {},
    failCount: normalizeNumber(summary.failCount),
    previewErrors: Array.isArray(summary.previewErrors)
      ? summary.previewErrors
      : [],
    previewTruncated: summary.previewTruncated ?? false,
    processedCount: normalizeNumber(summary.processedCount),
    successCount: normalizeNumber(summary.successCount),
    totalCount: normalizeNumber(summary.totalCount),
  };
}

function normalizeTaskDetail(
  detail: TaskDetailVO,
  forceManageReadonly = false,
): TaskDetailVO {
  return {
    ...normalizeTaskItem(detail, forceManageReadonly),
    resultSummary: normalizeResultSummary(detail.resultSummary),
  };
}

/**
 * 清洗浏览器 S3 预签名直传请求头，剥离认证头、租户头与浏览器禁用请求头。
 */
export function sanitizeTaskDirectUploadHeaders(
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
 * 查询当前用户有权限使用的异步任务处理器元数据列表。
 */
export async function getMyTaskHandlersApi(
  signal?: AbortSignal,
): Promise<TaskHandlerMetaVO[]> {
  const list = await requestClient.get<TaskHandlerMetaVO[]>(
    '/admin/ext/task-center/my/handlers',
    { signal },
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 初始化异步导入源文件三模上传会话。
 */
export async function initTaskUploadApi(
  data: TaskUploadInitRequest,
  signal?: AbortSignal,
): Promise<TaskUploadInitVO> {
  return await requestClient.post<TaskUploadInitVO>(
    '/admin/ext/task-center/my/upload/init',
    data,
    { signal },
  );
}

/**
 * 使用纯净无凭证 `fetch(..., { credentials: 'omit' })` 向预签名 URL 直传二进制分片或整文件。
 */
export async function putTaskPresignedObjectApi(
  uploadUrl: string,
  payload: Blob,
  rawHeaders?: Readonly<Record<string, string>>,
  signal?: AbortSignal,
): Promise<void> {
  const headers = sanitizeTaskDirectUploadHeaders(rawHeaders);
  const response = await fetch(uploadUrl, {
    body: payload,
    credentials: 'omit',
    headers,
    method: 'PUT',
    signal,
  });
  if (!response.ok) {
    throw new Error(`对象存储预签名直传失败（HTTP ${response.status}）`);
  }
}

/**
 * 经后端代理上传单个二进制分片流（保留管理端认证与租户请求头）。
 */
export async function uploadTaskProxyPartApi(
  uploadToken: string,
  partNumber: number,
  chunk: Blob,
  options?: {
    onUploadProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<TaskUploadPartVO> {
  return await requestClient.put<TaskUploadPartVO>(
    `/admin/ext/task-center/my/upload/proxy/${encodeURIComponent(uploadToken)}/${partNumber}`,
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
 * 中止未消费的上传会话并通知后端清理存储对象。
 */
export async function abortTaskUploadApi(uploadToken: string): Promise<void> {
  const cleanToken = uploadToken.trim();
  if (!cleanToken) {
    return;
  }
  await requestClient.post('/admin/ext/task-center/my/upload/abort', {
    uploadToken: cleanToken,
  });
}

/**
 * 发起个人异步任务（含可选的一步 `uploadToken` 消费与四步安全闸校验）。
 */
export async function createMyTaskApi(
  data: TaskCreateRequest,
  signal?: AbortSignal,
): Promise<TaskCreateVO> {
  return await requestClient.post<TaskCreateVO>(
    '/admin/ext/task-center/my/tasks',
    data,
    { signal },
  );
}

/**
 * 分页查询当前工作租户下的个人异步任务台账。
 */
export async function getMyTaskPageApi(
  params?: MyTaskPageQuery,
  signal?: AbortSignal,
): Promise<PageResult<TaskItemVO>> {
  const page = await requestClient.get<PageResult<TaskItemVO>>(
    '/admin/ext/task-center/my/tasks/page',
    { params, signal },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeTaskItem(item))
    : [];
  return createPageResult(records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 拉取顶栏任务中心个人近期任务与活跃计数概览（进行中优先 + 创建时间倒序）。
 */
export async function getMyRecentTasksApi(
  limit = 20,
  signal?: AbortSignal,
): Promise<TaskRecentOverviewVO> {
  const overview = await requestClient.get<TaskRecentOverviewVO>(
    '/admin/ext/task-center/my/tasks/recent',
    {
      params: { limit },
      signal,
    },
  );
  return {
    items: Array.isArray(overview?.items)
      ? overview.items.map((item) => normalizeTaskItem(item))
      : [],
    runningCount: normalizeNumber(overview?.runningCount),
  };
}

/**
 * 查询个人名下单个异步任务详情。
 */
export async function getMyTaskDetailApi(
  id: string,
  signal?: AbortSignal,
): Promise<TaskDetailVO> {
  const detail = await requestClient.get<TaskDetailVO>(
    `/admin/ext/task-center/my/tasks/${encodeURIComponent(id.trim())}`,
    { signal },
  );
  return normalizeTaskDetail(detail);
}

/**
 * 取消个人名下进行中的异步任务（DB CAS + Redis + Pub/Sub 跨实例中断）。
 */
export async function cancelMyTaskApi(id: string): Promise<void> {
  await requestClient.post(
    `/admin/ext/task-center/my/tasks/${encodeURIComponent(id.trim())}/cancel`,
  );
}

/**
 * 为个人名下任务产物签发 5 分钟预签名直链下载地址。
 */
export async function getMyTaskDownloadUrlApi(
  id: string,
): Promise<TaskDownloadUrlVO> {
  return await requestClient.get<TaskDownloadUrlVO>(
    `/admin/ext/task-center/my/tasks/${encodeURIComponent(id.trim())}/download-url`,
  );
}

/**
 * 基于已达终态的可重跑个人只读任务创建新重跑任务记录。
 */
export async function rerunMyTaskApi(id: string): Promise<TaskCreateVO> {
  return await requestClient.post<TaskCreateVO>(
    `/admin/ext/task-center/my/tasks/${encodeURIComponent(id.trim())}/rerun`,
  );
}

/**
 * 全租户任务治理分页查询（仅暴露元信息与取消能力，前端防御强制抹除下载与重跑标志）。
 */
export async function getManageTaskPageApi(
  params?: ManageTaskPageQuery,
  signal?: AbortSignal,
): Promise<PageResult<TaskItemVO>> {
  const page = await requestClient.get<PageResult<TaskItemVO>>(
    '/admin/ext/task-center/manage/tasks/page',
    { params, signal },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeTaskItem(item, true))
    : [];
  return createPageResult(records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 全租户任务治理详情查看（仅展示脱敏摘要，强制关闭下载与重跑）。
 */
export async function getManageTaskDetailApi(
  id: string,
  signal?: AbortSignal,
): Promise<TaskDetailVO> {
  const detail = await requestClient.get<TaskDetailVO>(
    `/admin/ext/task-center/manage/tasks/${encodeURIComponent(id.trim())}`,
    { signal },
  );
  return normalizeTaskDetail(detail, true);
}

/**
 * 全租户治理视角强制取消未决任务（支持附加取消原因）。
 */
export async function forceCancelManageTaskApi(
  id: string,
  reason?: string,
): Promise<void> {
  const cleanReason = reason?.trim();
  await requestClient.post(
    `/admin/ext/task-center/manage/tasks/${encodeURIComponent(id.trim())}/cancel`,
    cleanReason ? { reason: cleanReason } : {},
  );
}
