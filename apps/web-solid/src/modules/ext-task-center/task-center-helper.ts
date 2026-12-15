import type { ProgressProps } from 'antdv-next';

import type {
  AsyncTaskCommitMode,
  AsyncTaskStatus,
  AsyncTaskType,
  ManageTaskPageQuery,
  MyTaskPageQuery,
  TaskDetailVO,
  TaskItemVO,
} from './api/task';

import type { ImportResultVO } from '#/api';

import { getMyTaskDownloadUrlApi } from './api/task';
import { triggerUrlDownload } from './utils/safe-url-download';

/**
 * 异步任务中心扩展模块静态常量、权限编码、枚举展示映射、列格式转换及安全直链下载辅助工具。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 异步任务中心菜单与治理按钮权限编码 */
export const TASK_CENTER_PERMS = {
  LIST: 'ext:task-center:list',
  MANAGE: 'ext:task-center:manage',
} as const;

/** 顶栏抽屉拉取近期任务上限（与后端 [1, 20] 区间夹逼对齐） */
export const TASK_RECENT_LIMIT = 20;

/** 阶梯退避轮询间隔配置（1s -> 2s -> 5s） */
export const TASK_POLL_BACKOFF_MS = [1000, 2000, 5000] as const;

/** 多分片并行上传最大并发度 */
export const TASK_PART_CONCURRENCY = 3;

const ACTIVE_STATUS_SET = new Set<AsyncTaskStatus>(['PENDING', 'RUNNING']);

export interface TaskStatusMeta {
  color: string;
  label: string;
  progressStatus: ProgressProps['status'];
}

export interface TaskOptionMeta<T extends string = string> {
  color: string;
  label: string;
  value: T;
}

const TASK_STATUS_META_MAP: Record<AsyncTaskStatus, TaskStatusMeta> = {
  CANCELLED: { color: 'default', label: '已取消', progressStatus: 'normal' },
  FAILED: { color: 'error', label: '已失败', progressStatus: 'exception' },
  PARTIAL_SUCCESS: {
    color: 'warning',
    label: '部分成功',
    progressStatus: 'success',
  },
  PENDING: { color: 'default', label: '排队中', progressStatus: 'normal' },
  RUNNING: { color: 'processing', label: '执行中', progressStatus: 'active' },
  SUCCESS: { color: 'success', label: '已完成', progressStatus: 'success' },
};

const TASK_TYPE_META_MAP: Record<
  AsyncTaskType,
  TaskOptionMeta<AsyncTaskType>
> = {
  BATCH: { color: 'purple', label: '批处理', value: 'BATCH' },
  EXPORT: { color: 'blue', label: '异步导出', value: 'EXPORT' },
  IMPORT: { color: 'orange', label: '异步导入', value: 'IMPORT' },
};

const TASK_COMMIT_MODE_LABEL_MAP: Record<AsyncTaskCommitMode, string> = {
  PARTIAL_COMMIT: '部分提交（合法批次落库，失败行进纠错清单）',
  READ_ONLY: '只读导出 / 不可变生成',
  VALIDATE_ALL_FIRST: '全量先校验后落库',
};

/** 检索区任务类型下拉选项 */
export const TASK_TYPE_OPTIONS: readonly TaskOptionMeta<AsyncTaskType>[] = [
  TASK_TYPE_META_MAP.IMPORT,
  TASK_TYPE_META_MAP.EXPORT,
  TASK_TYPE_META_MAP.BATCH,
];

/** 检索区任务状态下拉选项 */
export const TASK_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: AsyncTaskStatus;
}> = [
  { label: '排队中', value: 'PENDING' },
  { label: '执行中', value: 'RUNNING' },
  { label: '已完成', value: 'SUCCESS' },
  { label: '部分成功', value: 'PARTIAL_SUCCESS' },
  { label: '已失败', value: 'FAILED' },
  { label: '已取消', value: 'CANCELLED' },
];

/** 判断任务状态是否仍处于未决运行期（PENDING / RUNNING） */
export function isTaskActiveStatus(status?: AsyncTaskStatus | null): boolean {
  return Boolean(status && ACTIVE_STATUS_SET.has(status));
}

/** 获取任务状态 Tag 与进度条语义配置 */
export function resolveTaskStatusMeta(
  status?: AsyncTaskStatus | null,
): TaskStatusMeta {
  if (status && status in TASK_STATUS_META_MAP) {
    return TASK_STATUS_META_MAP[status];
  }
  return {
    color: 'default',
    label: typeof status === 'string' ? status : '未知',
    progressStatus: 'normal',
  };
}

/** 获取任务类型 Tag 语义配置 */
export function resolveTaskTypeMeta(
  taskType?: AsyncTaskType | null,
): TaskOptionMeta<AsyncTaskType> {
  if (taskType && taskType in TASK_TYPE_META_MAP) {
    return TASK_TYPE_META_MAP[taskType];
  }
  return {
    color: 'default',
    label: typeof taskType === 'string' ? taskType : '未知',
    value: 'BATCH',
  };
}

/** 获取任务写入提交模式中文说明 */
export function resolveTaskCommitModeLabel(
  mode?: AsyncTaskCommitMode | null,
): string {
  if (mode && mode in TASK_COMMIT_MODE_LABEL_MAP) {
    return TASK_COMMIT_MODE_LABEL_MAP[mode];
  }
  return typeof mode === 'string' ? mode : '--';
}

/** 将字节大小格式化为人类可读文件体积 */
export function formatTaskBytes(bytes?: null | number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '--';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** 计算并格式化任务执行耗时 */
export function formatTaskDuration(
  startedAt?: null | string,
  finishedAt?: null | string,
): string {
  if (!startedAt) {
    return '--';
  }
  const startMs = Date.parse(startedAt.replace(' ', 'T'));
  if (!Number.isFinite(startMs)) {
    return '--';
  }
  const endMs = finishedAt
    ? Date.parse(finishedAt.replace(' ', 'T'))
    : Date.now();
  if (!Number.isFinite(endMs) || endMs < startMs) {
    return '--';
  }
  const diffSec = Math.floor((endMs - startMs) / 1000);
  if (diffSec < 60) {
    return `${diffSec}s`;
  }
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${secs}s`;
}

/** 将后端已脱敏的 `paramsDisplay` 格式化为键值展示条目列表 */
export function formatParamsDisplayEntries(
  paramsDisplay?: null | Record<string, unknown>,
): Array<{ key: string; value: string }> {
  if (!paramsDisplay || typeof paramsDisplay !== 'object') {
    return [];
  }
  const entries: Array<{ key: string; value: string }> = [];
  for (const [key, val] of Object.entries(paramsDisplay)) {
    if (val === null || val === undefined || val === '') {
      continue;
    }
    const text =
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean'
        ? `${val}`
        : JSON.stringify(val);
    entries.push({ key, value: text });
  }
  return entries;
}

/** 计算安全渲染进度百分比（终态非取消/失败固定 100，异常夹逼 0~100） */
export function resolveTaskProgressPercent(
  item: Pick<TaskItemVO, 'progress' | 'status'>,
): number {
  if (item.status === 'SUCCESS' || item.status === 'PARTIAL_SUCCESS') {
    return 100;
  }
  const raw = item.progress ?? 0;
  if (!Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/**
 * 将异步任务详情中截断的预览纠错摘要转换为公共 `ExcelFeedbackModal` 可消费的 `ImportResultVO`。
 */
export function buildTaskFeedbackImportResult(
  detail: TaskDetailVO,
): ImportResultVO {
  const summary = detail.resultSummary;
  const rawErrors = summary?.previewErrors ?? [];
  return {
    errors: rawErrors.map((err) => ({
      columnName: err.columnName ?? '校验项',
      errorMessage: err.errorMessage,
      rawValue: err.rawValue ?? null,
      rowNum: err.rowNum ?? 0,
    })),
    failCount: Math.max(detail.failCount ?? 0, summary?.failCount ?? 0),
    feedbackToken: null,
    successCount: detail.successCount ?? summary?.successCount ?? 0,
    totalCount: detail.totalCount ?? summary?.totalCount ?? 0,
  };
}

/**
 * 申请 5 分钟预签名下载链接并通过安全外链通道触发浏览器直接落盘（禁把大文件读入 JS 堆内存）。
 */
export async function downloadTaskArtifactSafely(
  taskId: string,
): Promise<string> {
  const downloadVo = await getMyTaskDownloadUrlApi(taskId);
  triggerUrlDownload(downloadVo.url, downloadVo.filename);
  return downloadVo.filename;
}

function normalizeTimeRangeBoundary(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed || undefined;
  }
  if (
    val &&
    typeof val === 'object' &&
    typeof (val as { format?: (fmt: string) => string }).format === 'function'
  ) {
    return (val as { format: (fmt: string) => string }).format(
      'YYYY-MM-DD HH:mm:ss',
    );
  }
  return undefined;
}

/** 归一化「我的任务」检索表单值 */
export function normalizeMyTaskSearchQuery(
  formValues: Record<string, unknown>,
): Omit<MyTaskPageQuery, 'current' | 'size' | 'sorts'> {
  const taskCode =
    typeof formValues.taskCode === 'string'
      ? formValues.taskCode.trim() || undefined
      : undefined;
  const keyword =
    typeof formValues.keyword === 'string'
      ? formValues.keyword.trim() || undefined
      : undefined;
  const taskType =
    typeof formValues.taskType === 'string' && formValues.taskType.trim()
      ? (formValues.taskType.trim() as AsyncTaskType)
      : undefined;
  const status =
    typeof formValues.status === 'string' && formValues.status.trim()
      ? (formValues.status.trim() as AsyncTaskStatus)
      : undefined;

  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (
    Array.isArray(formValues.timeRange) &&
    formValues.timeRange.length === 2
  ) {
    beginTime = normalizeTimeRangeBoundary(formValues.timeRange[0]);
    endTime = normalizeTimeRangeBoundary(formValues.timeRange[1]);
  }

  return {
    beginTime,
    endTime,
    keyword,
    status,
    taskCode,
    taskType,
  };
}

/** 归一化「全租户任务」治理检索表单值 */
export function normalizeManageTaskSearchQuery(
  formValues: Record<string, unknown>,
): Omit<ManageTaskPageQuery, 'current' | 'size' | 'sorts'> {
  const taskCode =
    typeof formValues.taskCode === 'string'
      ? formValues.taskCode.trim() || undefined
      : undefined;
  const operatorUsername =
    typeof formValues.operatorUsername === 'string'
      ? formValues.operatorUsername.trim() || undefined
      : undefined;
  const taskType =
    typeof formValues.taskType === 'string' && formValues.taskType.trim()
      ? (formValues.taskType.trim() as AsyncTaskType)
      : undefined;
  const status =
    typeof formValues.status === 'string' && formValues.status.trim()
      ? (formValues.status.trim() as AsyncTaskStatus)
      : undefined;

  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (
    Array.isArray(formValues.timeRange) &&
    formValues.timeRange.length === 2
  ) {
    beginTime = normalizeTimeRangeBoundary(formValues.timeRange[0]);
    endTime = normalizeTimeRangeBoundary(formValues.timeRange[1]);
  }

  return {
    beginTime,
    endTime,
    operatorUsername,
    status,
    taskCode,
    taskType,
  };
}
