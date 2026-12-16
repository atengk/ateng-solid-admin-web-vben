import type { PageQuery, PageResult } from '#/api';

import { createPageResult, formatBatchPathIds, requestClient } from '#/api';

/**
 * 轻量定时任务与执行日志扩展模块 API 契约与 HTTP 客户端封装（100% 对齐 `ExtJobLocalController`）。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/** 任务定义来源 */
export type JobSource = 'DYNAMIC' | 'STATIC';

/** 任务启停状态 */
export type JobStatus = 'PAUSED' | 'RUNNING';

/** 运行态健康状态 */
export type JobRuntimeState = 'MISSING_HANDLER' | 'REGISTERED' | 'UNREGISTERED';

/** 任务触发类型（含手动触发日志来源枚举） */
export type JobTriggerType = 'CRON' | 'FIXED_DELAY' | 'FIXED_RATE' | 'MANUAL';

/** 页面可编辑触发方式 */
export type JobEditableTriggerType =
  | 'CRON'
  | 'FIXED_DELAY'
  | 'FIXED_RATE'
  | 'MANUAL';

/** 并发重叠防卫策略 */
export type JobStrategy = 'CONCURRENT' | 'DISCARD' | 'INTERRUPT' | 'QUEUE';

/** 多租户调度模式 */
export type JobTenantMode = 'IGNORE' | 'ITERATE' | 'PARAM';

/** 执行日志终态 */
export type JobLogStatus =
  | 'CLUSTER_LOCK_ERROR'
  | 'DISCARDED'
  | 'FAILED'
  | 'PARTIAL_SUCCESS'
  | 'SKIPPED_CLUSTER_LOCKED'
  | 'SUCCESS'
  | 'TIMEOUT';

/** 执行日志触发来源 */
export type JobLogTriggerType =
  | 'CRON'
  | 'FIXED_DELAY'
  | 'FIXED_RATE'
  | 'MANUAL';

/** 任务列表项视图对象 */
export interface JobInfoVO {
  clusterLock: boolean;
  clusterLockAutoRenew?: boolean | null;
  clusterLocked: boolean;
  createTime?: string;
  cronExpression?: null | string;
  description?: null | string;
  effectiveClusterLockAutoRenew?: boolean | null;
  effectiveZone?: null | string;
  executing: boolean;
  fixedDelayMs?: null | number;
  fixedRateMs?: null | number;
  handlerCode?: null | string;
  handlerDisplayName?: null | string;
  id: string;
  jobName: string;
  jobSource: JobSource;
  lastDurationMs?: null | number;
  lastFireTime?: null | string;
  lastFinishTime?: null | string;
  lastResultMsg?: null | string;
  lastStatus?: JobLogStatus | null;
  lastTraceId?: null | string;
  nextExecutionTime?: null | string;
  runtimeState: JobRuntimeState;
  status: JobStatus;
  tenantMode: JobTenantMode;
  triggerType: JobTriggerType;
  updateTime?: string;
  zone?: null | string;
}

/** 任务详情视图对象 */
export interface JobDetailVO extends JobInfoVO {
  clusterLockLeaseMs?: null | number;
  clusterLockMinHoldMs?: null | number;
  createBy?: null | string;
  defaultParams?: null | string;
  fallbackMethod?: null | string;
  initialDelayMs?: null | number;
  maxRetries?: null | number;
  remark?: null | string;
  retryIntervalMs?: null | number;
  strategy?: JobStrategy | null;
  tenantConcurrency?: null | number;
  timeoutMs?: null | number;
  updateBy?: null | string;
}

/** 任务分页查询参数 */
export interface JobPageQuery extends PageQuery {
  jobName?: string;
  jobSource?: JobSource;
  status?: JobStatus;
  triggerType?: JobEditableTriggerType;
}

/** 新增动态任务请求体 */
export interface JobCreateRequest {
  clusterLock?: boolean;
  clusterLockAutoRenew?: boolean | null;
  clusterLockLeaseMs?: number;
  clusterLockMinHoldMs?: number;
  cronExpression?: string;
  defaultParams?: string;
  description?: string;
  fixedDelayMs?: number;
  fixedRateMs?: number;
  handlerCode: string;
  initialDelayMs?: number;
  jobName: string;
  maxRetries?: number;
  remark?: string;
  retryIntervalMs?: number;
  status?: JobStatus;
  strategy?: JobStrategy;
  tenantConcurrency?: number;
  tenantMode?: JobTenantMode;
  timeoutMs?: number;
  triggerType: JobEditableTriggerType;
  zone?: null | string;
}

/** 更新任务请求体（静态任务仅提交后端允许字段） */
export interface JobUpdateRequest {
  clearClusterLockAutoRenew?: boolean;
  clusterLock?: boolean;
  clusterLockAutoRenew?: boolean | null;
  clusterLockLeaseMs?: number;
  clusterLockMinHoldMs?: number;
  cronExpression?: string;
  defaultParams?: string;
  description?: string;
  fixedDelayMs?: number;
  fixedRateMs?: number;
  handlerCode?: string;
  initialDelayMs?: number;
  maxRetries?: number;
  remark?: string;
  retryIntervalMs?: number;
  status?: JobStatus;
  strategy?: JobStrategy;
  tenantConcurrency?: number;
  tenantMode?: JobTenantMode;
  timeoutMs?: number;
  triggerType?: JobEditableTriggerType;
  zone?: null | string;
}

/** 启停任务状态请求体 */
export interface JobStatusUpdateRequest {
  status: JobStatus;
}

/** 手动触发任务请求体 */
export interface JobTriggerRequest {
  params?: string;
  targetTenantId?: string;
}

/** 手动触发受理回执 */
export interface JobTriggerAcceptedVO {
  accepted: boolean;
  jobId: string;
  jobName: string;
  triggerTime?: string;
}

/** 动态任务处理器选项 */
export interface JobHandlerOptionVO {
  defaultParamsExample?: null | string;
  description?: null | string;
  displayName: string;
  handlerCode: string;
}

/** Cron 表达式预览结果 */
export interface CronPreviewVO {
  nextExecutionTimes: string[];
  valid: boolean;
  zone?: string;
}

/** 集群同步与异步日志队列状态 */
export interface JobClusterStatusVO {
  activeExecutionCount?: number;
  asyncLogDroppedCount: number;
  asyncLogQueueCapacity: number;
  asyncLogQueueSize: number;
  clusterLockAutoRenew?: boolean;
  clusterLockEnabled?: boolean;
  clusterLockType: string;
  clusterSyncEnabled: boolean;
  clusterSyncProvider: string;
  clusterSyncTopic?: null | string;
  namespace?: string;
  nodeId: string;
  registeredJobCount?: number;
  workerMode?: string;
  zone?: string;
}

/** 执行日志列表项 */
export interface JobLogVO {
  createTime?: string;
  durationMs?: null | number;
  errorMessage?: null | string;
  executionTenantId?: null | string;
  fireTime?: string;
  finishTime?: null | string;
  id: string;
  jobName: string;
  nodeId?: null | string;
  resultMsg?: null | string;
  retryCount: number;
  status: JobLogStatus;
  traceId?: null | string;
  triggerType: JobLogTriggerType;
}

/** 执行日志详情 */
export interface JobLogDetailVO extends JobLogVO {
  errorStack?: null | string;
  logs: string[];
}

/** 执行日志分页查询参数 */
export interface JobLogPageQuery extends PageQuery {
  executionTenantId?: string;
  fireTimeEnd?: string;
  fireTimeStart?: string;
  jobName?: string;
  nodeId?: string;
  status?: JobLogStatus;
  traceId?: string;
  triggerType?: JobLogTriggerType;
}

/** 清理历史日志回执 */
export interface JobLogCleanResultVO {
  batchLimitReached: boolean;
  deletedCount: number;
}

const JOB_LOCAL_BASE_URL = '/admin/ext/job-local';

function toStringId(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return '';
}

function toSafeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function toNullableNumber(value: unknown): null | number {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = toSafeNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function toNullableBoolean(value: unknown): boolean | null {
  if (value === null || value === undefined) {
    return null;
  }
  return Boolean(value);
}

function normalizeJobInfoVO(item: JobInfoVO): JobInfoVO {
  return {
    ...item,
    clusterLock: item.clusterLock ?? false,
    clusterLockAutoRenew: toNullableBoolean(item.clusterLockAutoRenew),
    clusterLocked: item.clusterLocked ?? false,
    effectiveClusterLockAutoRenew: toNullableBoolean(
      item.effectiveClusterLockAutoRenew,
    ),
    effectiveZone: item.effectiveZone ?? null,
    executing: item.executing ?? false,
    fixedDelayMs: toNullableNumber(item.fixedDelayMs),
    fixedRateMs: toNullableNumber(item.fixedRateMs),
    id: toStringId(item.id),
    lastDurationMs: toNullableNumber(item.lastDurationMs),
    zone: item.zone ?? null,
  };
}

function normalizeJobDetailVO(item: JobDetailVO): JobDetailVO {
  return {
    ...item,
    ...normalizeJobInfoVO(item),
    clusterLockLeaseMs: toSafeNumber(item.clusterLockLeaseMs, 300_000),
    clusterLockMinHoldMs: toNullableNumber(item.clusterLockMinHoldMs),
    initialDelayMs: toNullableNumber(item.initialDelayMs),
    maxRetries: toSafeNumber(item.maxRetries, 0),
    retryIntervalMs: toSafeNumber(item.retryIntervalMs, 1000),
    tenantConcurrency: toSafeNumber(item.tenantConcurrency, 1),
    timeoutMs: toNullableNumber(item.timeoutMs),
  };
}

function normalizeJobLogVO(item: JobLogVO): JobLogVO {
  return {
    ...item,
    durationMs: toNullableNumber(item.durationMs),
    id: toStringId(item.id),
    retryCount: toSafeNumber(item.retryCount, 0),
  };
}

function normalizeJobLogDetailVO(item: JobLogDetailVO): JobLogDetailVO {
  return {
    ...item,
    ...normalizeJobLogVO(item),
    logs: Array.isArray(item.logs)
      ? item.logs.map((line) =>
          typeof line === 'string' ? line : JSON.stringify(line),
        )
      : [],
  };
}

/**
 * 分页查询本地定时任务定义与最近一次运行态快照。
 */
export async function getJobPageApi(
  params?: JobPageQuery,
): Promise<PageResult<JobInfoVO>> {
  const result = await requestClient.get<PageResult<JobInfoVO>>(
    `${JOB_LOCAL_BASE_URL}/page`,
    { params },
  );
  const rows = Array.isArray(result?.records)
    ? result.records.map((item) => normalizeJobInfoVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(result?.total, rows.length), {
    current: result?.current,
    pages: result?.pages,
    size: result?.size,
  });
}

/**
 * 查询单个定时任务完整详情。
 */
export async function getJobDetailApi(id: string): Promise<JobDetailVO> {
  const detail = await requestClient.get<JobDetailVO>(
    `${JOB_LOCAL_BASE_URL}/${encodeURIComponent(id.trim())}`,
  );
  return normalizeJobDetailVO(detail);
}

/**
 * 新建动态定时任务。
 */
export async function createJobApi(data: JobCreateRequest): Promise<string> {
  const createdId = await requestClient.post<number | string>(
    JOB_LOCAL_BASE_URL,
    data,
  );
  return toStringId(createdId);
}

/**
 * 修改定时任务配置。
 */
export async function updateJobApi(
  id: string,
  data: JobUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `${JOB_LOCAL_BASE_URL}/${encodeURIComponent(id.trim())}`,
    data,
  );
}

/**
 * 批量或单个删除定时任务（支持逗号分隔 ID 列表）。
 */
export async function deleteJobsApi(ids: readonly string[]): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`${JOB_LOCAL_BASE_URL}/${pathIds}`);
}

/**
 * 启动或暂停定时任务调度。
 */
export async function updateJobStatusApi(
  id: string,
  data: JobStatusUpdateRequest,
): Promise<void> {
  await requestClient.put<unknown>(
    `${JOB_LOCAL_BASE_URL}/${encodeURIComponent(id.trim())}/status`,
    data,
  );
}

/**
 * 异步手工触发一次定时任务执行。
 */
export async function triggerJobApi(
  id: string,
  data?: JobTriggerRequest,
): Promise<JobTriggerAcceptedVO> {
  const result = await requestClient.post<JobTriggerAcceptedVO>(
    `${JOB_LOCAL_BASE_URL}/${encodeURIComponent(id.trim())}/trigger`,
    data ?? {},
  );
  return {
    ...result,
    accepted: result?.accepted ?? false,
    jobId: toStringId(result?.jobId ?? id),
  };
}

/**
 * 查询当前节点可用的动态任务处理器列表。
 */
export async function getJobHandlersApi(): Promise<JobHandlerOptionVO[]> {
  const list = await requestClient.get<JobHandlerOptionVO[]>(
    `${JOB_LOCAL_BASE_URL}/handlers`,
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 预览 Cron 表达式接下来的若干次触发时刻。
 */
export async function previewJobCronApi(
  cron: string,
  count = 5,
  signal?: AbortSignal,
  zone?: string,
): Promise<CronPreviewVO> {
  const trimmedZone = zone?.trim();
  const params: { count: number; cron: string; zone?: string } = {
    count,
    cron,
  };
  if (trimmedZone) {
    params.zone = trimmedZone;
  }
  const result = await requestClient.get<CronPreviewVO>(
    `${JOB_LOCAL_BASE_URL}/cron-preview`,
    {
      params,
      signal,
    },
  );
  return {
    nextExecutionTimes: Array.isArray(result?.nextExecutionTimes)
      ? result.nextExecutionTimes
      : [],
    valid: result?.valid ?? false,
    zone: result?.zone,
  };
}

/**
 * 查询集群同步、分布式锁、运行态执行器及异步日志队列状态。
 */
export async function getJobClusterStatusApi(): Promise<JobClusterStatusVO> {
  const status = await requestClient.get<JobClusterStatusVO>(
    `${JOB_LOCAL_BASE_URL}/cluster-status`,
  );
  return {
    ...status,
    activeExecutionCount: toSafeNumber(status?.activeExecutionCount, 0),
    asyncLogDroppedCount: toSafeNumber(status?.asyncLogDroppedCount, 0),
    asyncLogQueueCapacity: toSafeNumber(status?.asyncLogQueueCapacity, 0),
    asyncLogQueueSize: toSafeNumber(status?.asyncLogQueueSize, 0),
    clusterLockAutoRenew: status?.clusterLockAutoRenew ?? false,
    clusterLockEnabled: status?.clusterLockEnabled ?? false,
    clusterSyncEnabled: status?.clusterSyncEnabled ?? false,
    namespace: status?.namespace ?? '',
    registeredJobCount: toSafeNumber(status?.registeredJobCount, 0),
    workerMode: status?.workerMode ?? '',
    zone: status?.zone ?? '',
  };
}

/**
 * 分页查询任务执行历史日志。
 */
export async function getJobLogPageApi(
  params?: JobLogPageQuery,
): Promise<PageResult<JobLogVO>> {
  const result = await requestClient.get<PageResult<JobLogVO>>(
    `${JOB_LOCAL_BASE_URL}/logs/page`,
    { params },
  );
  const rows = Array.isArray(result?.records)
    ? result.records.map((item) => normalizeJobLogVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(result?.total, rows.length), {
    current: result?.current,
    pages: result?.pages,
    size: result?.size,
  });
}

/**
 * 查询单条执行日志完整链路日志行与异常堆栈。
 */
export async function getJobLogDetailApi(
  logId: string,
): Promise<JobLogDetailVO> {
  const detail = await requestClient.get<JobLogDetailVO>(
    `${JOB_LOCAL_BASE_URL}/logs/${encodeURIComponent(logId.trim())}`,
  );
  return normalizeJobLogDetailVO(detail);
}

/**
 * 有界清理超过保留天数的历史执行日志。
 */
export async function cleanJobLogsApi(
  retentionDays: number,
): Promise<JobLogCleanResultVO> {
  const result = await requestClient.post<JobLogCleanResultVO>(
    `${JOB_LOCAL_BASE_URL}/logs/clean`,
    { retentionDays },
  );
  return {
    batchLimitReached: result?.batchLimitReached ?? false,
    deletedCount: toSafeNumber(result?.deletedCount, 0),
  };
}
