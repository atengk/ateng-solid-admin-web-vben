import type { Dayjs } from 'dayjs';

import type {
  JobEditableTriggerType,
  JobInfoVO,
  JobLogDetailVO,
  JobLogPageQuery,
  JobLogStatus,
  JobLogTriggerType,
  JobRuntimeState,
  JobSource,
  JobStatus,
  JobStrategy,
  JobTenantMode,
  JobTriggerType,
} from './api/job-local';

import dayjs from 'dayjs';

/**
 * 轻量定时任务与执行日志模块常量、标签映射、时间周期换算及纯逻辑校验工具。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/** 后端定时任务模块枚举别名清单 */
export const JOB_LOCAL_ENUM_CODES = [
  'jobSource',
  'jobRuntimeState',
  'jobLogStatus',
  'localJobStatus',
  'localJobTriggerType',
  'localJobStrategy',
  'localJobTenantMode',
] as const;

/** 触发器保留键（后端自动剥离，防止透传伪造链路上下文） */
export const RESERVED_PARAM_KEYS = ['traceId', 'userId', 'tenantId'] as const;

/** 单次批量删除任务最大允许数量 */
export const MAX_BATCH_DELETE_COUNT = 50;

/** 默认参数 / 触发参数最大长度（16 KiB） */
export const MAX_PARAMS_LENGTH = 16_384;

/** 日志保留天数合法边界 */
export const MIN_RETAIN_DAYS = 1;
export const MAX_RETAIN_DAYS = 365;

/** 固定周期最小间隔（毫秒） */
export const MIN_PERIOD_INTERVAL_MS = 100;

/** 动态任务标识命名校验规则（2~100 位字母、数字、点、下划线、连字符） */
export const DYNAMIC_JOB_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,99}$/;

/** 常用 Cron 表达式预设 */
export interface CronPresetItem {
  expression: string;
  label: string;
}

export const CRON_PRESETS: readonly CronPresetItem[] = [
  { expression: '0 * * * * ?', label: '每分钟整点' },
  { expression: '0 */5 * * * ?', label: '每 5 分钟' },
  { expression: '0 0 * * * ?', label: '每小时整点' },
  { expression: '0 0 2 * * ?', label: '每日凌晨 02:00' },
  { expression: '0 0 9 ? * MON-FRI', label: '工作日 09:00' },
  { expression: '0 0 1 1 * ?', label: '每月 1 日 01:00' },
];

/** 固定周期友好单位 */
export type DurationUnit = 'h' | 'm' | 'ms' | 's';

export interface DurationUnitOption {
  label: string;
  multiplierMs: number;
  value: DurationUnit;
}

export const DURATION_UNIT_OPTIONS: readonly DurationUnitOption[] = [
  { label: '毫秒 (ms)', multiplierMs: 1, value: 'ms' },
  { label: '秒 (s)', multiplierMs: 1000, value: 's' },
  { label: '分钟 (m)', multiplierMs: 60_000, value: 'm' },
  { label: '小时 (h)', multiplierMs: 3_600_000, value: 'h' },
];

/** 可编辑触发方式选项 */
export const EDITABLE_TRIGGER_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: JobEditableTriggerType;
}> = [
  { label: 'Cron 表达式', value: 'CRON' },
  { label: '固定速率', value: 'FIXED_RATE' },
  { label: '固定延迟', value: 'FIXED_DELAY' },
  { label: '纯手动', value: 'MANUAL' },
];

/** 常用调度时区预设选项 */
export const COMMON_TIME_ZONE_OPTIONS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: 'Asia/Shanghai (UTC+8 中国标准时间)', value: 'Asia/Shanghai' },
  { label: 'UTC (协调世界时)', value: 'UTC' },
  { label: 'Asia/Tokyo (UTC+9 东京时间)', value: 'Asia/Tokyo' },
  { label: 'Asia/Singapore (UTC+8 新加坡时间)', value: 'Asia/Singapore' },
  { label: 'Europe/London (伦敦时间)', value: 'Europe/London' },
  { label: 'America/New_York (美东时间)', value: 'America/New_York' },
];

/** 分布式锁自动续期覆盖选项 */
export type ClusterLockAutoRenewChoice = 'DISABLE' | 'ENABLE' | 'INHERIT';

export const CLUSTER_LOCK_AUTO_RENEW_OPTIONS: ReadonlyArray<{
  label: string;
  value: ClusterLockAutoRenewChoice;
}> = [
  { label: '沿用引擎全局设置', value: 'INHERIT' },
  { label: '强制开启自动续期', value: 'ENABLE' },
  { label: '强制关闭自动续期', value: 'DISABLE' },
];

/** 并发执行策略选项 */
export const STRATEGY_OPTIONS: ReadonlyArray<{
  label: string;
  value: JobStrategy;
}> = [
  { label: '丢弃新触发（DISCARD）', value: 'DISCARD' },
  { label: '串行排队（QUEUE）', value: 'QUEUE' },
  { label: '允许并发（CONCURRENT）', value: 'CONCURRENT' },
  { label: '中断前序（INTERRUPT）', value: 'INTERRUPT' },
];

/** 多租户调度模式选项 */
export const TENANT_MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: JobTenantMode;
}> = [
  { label: '平台全局（IGNORE）', value: 'IGNORE' },
  { label: '入参指定（PARAM）', value: 'PARAM' },
  { label: '全租户轮询（ITERATE）', value: 'ITERATE' },
];

/** 兼容 antdv-next Tag color 属性取值 */
export type JobBadgeColor =
  | 'blue'
  | 'cyan'
  | 'default'
  | 'error'
  | 'geekblue'
  | 'orange'
  | 'processing'
  | 'purple'
  | 'red'
  | 'success'
  | 'warning';

export interface JobEnumMeta {
  color: JobBadgeColor;
  label: string;
}

const JOB_SOURCE_META: Record<JobSource, JobEnumMeta> = {
  DYNAMIC: { color: 'purple', label: '动态任务' },
  STATIC: { color: 'blue', label: '静态任务' },
};

const JOB_STATUS_META: Record<JobStatus, JobEnumMeta> = {
  PAUSED: { color: 'default', label: '已暂停' },
  RUNNING: { color: 'success', label: '运行中' },
};

const JOB_RUNTIME_STATE_META: Record<JobRuntimeState, JobEnumMeta> = {
  MISSING_HANDLER: { color: 'warning', label: '处理器缺失' },
  REGISTERED: { color: 'success', label: '已纳管' },
  UNREGISTERED: { color: 'error', label: '未注册' },
};

const JOB_LOG_STATUS_META: Record<JobLogStatus, JobEnumMeta> = {
  CLUSTER_LOCK_ERROR: { color: 'warning', label: '锁异常' },
  DISCARDED: { color: 'warning', label: '并发丢弃' },
  FAILED: { color: 'error', label: '执行失败' },
  PARTIAL_SUCCESS: { color: 'warning', label: '部分成功' },
  SKIPPED_CLUSTER_LOCKED: { color: 'default', label: '抢锁跳过' },
  SUCCESS: { color: 'success', label: '执行成功' },
  TIMEOUT: { color: 'error', label: '执行超时' },
};

const JOB_LOG_TRIGGER_TYPE_META: Record<JobLogTriggerType, JobEnumMeta> = {
  CRON: { color: 'blue', label: 'Cron 调度' },
  FIXED_DELAY: { color: 'cyan', label: '固定延迟' },
  FIXED_RATE: { color: 'geekblue', label: '固定速率' },
  MANUAL: { color: 'purple', label: '手动触发' },
};

const JOB_TRIGGER_TYPE_LABELS: Record<JobTriggerType, string> = {
  CRON: 'Cron 表达式',
  FIXED_DELAY: '固定延迟',
  FIXED_RATE: '固定速率',
  MANUAL: '手动触发',
};

const JOB_TENANT_MODE_LABELS: Record<JobTenantMode, string> = {
  IGNORE: '平台全局 (IGNORE)',
  ITERATE: '全租户轮询 (ITERATE)',
  PARAM: '入参指定 (PARAM)',
};

const CLUSTER_LOCK_TYPE_LABELS: Record<string, string> = {
  CUSTOM: '自定义集群锁',
  JDBC: 'JDBC 数据库锁',
  LOCAL: '单机内存锁',
  NONE: '未启用集群锁',
  NOOP: '无锁直跑',
  REDIS: 'Redis 分布式锁',
};

const WORKER_MODE_LABELS: Record<string, string> = {
  AUTO: '自动推导',
  PLATFORM: '平台线程池',
  VIRTUAL: '虚拟线程',
};

export interface JsonObjectValidationResult {
  message?: string;
  normalized?: string;
  valid: boolean;
}

export interface LogTimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
}

/**
 * 解析任务来源展示元信息。
 */
export function getJobSourceMeta(source?: JobSource | null): JobEnumMeta {
  return (
    (source && JOB_SOURCE_META[source]) || { color: 'default', label: '—' }
  );
}

/**
 * 解析任务启停状态展示元信息。
 */
export function getJobStatusMeta(status?: JobStatus | null): JobEnumMeta {
  return (
    (status && JOB_STATUS_META[status]) || { color: 'default', label: '—' }
  );
}

/**
 * 解析运行态健康状况展示元信息。
 */
export function getJobRuntimeStateMeta(
  state?: JobRuntimeState | null,
): JobEnumMeta {
  return (
    (state && JOB_RUNTIME_STATE_META[state]) || {
      color: 'default',
      label: '—',
    }
  );
}

/**
 * 解析执行日志状态展示元信息。
 */
export function getJobLogStatusMeta(status?: JobLogStatus | null): JobEnumMeta {
  return (
    (status && JOB_LOG_STATUS_META[status]) || {
      color: 'default',
      label: '—',
    }
  );
}

/**
 * 解析日志触发来源展示元信息。
 */
export function getJobLogTriggerTypeMeta(
  triggerType?: JobLogTriggerType | null,
): JobEnumMeta {
  return (
    (triggerType && JOB_LOG_TRIGGER_TYPE_META[triggerType]) || {
      color: 'default',
      label: '—',
    }
  );
}

/**
 * 解析触发方式文本标签。
 */
export function getJobTriggerTypeLabel(type?: JobTriggerType | null): string {
  return (type && JOB_TRIGGER_TYPE_LABELS[type]) || '—';
}

/**
 * 解析多租户调度模式文本标签。
 */
export function getJobTenantModeLabel(mode?: JobTenantMode | null): string {
  return (mode && JOB_TENANT_MODE_LABELS[mode]) || '平台全局 (IGNORE)';
}

/**
 * 解析分布式集群锁类型展示标签。
 */
export function getClusterLockTypeLabel(lockType?: null | string): string {
  const raw = lockType?.trim();
  if (!raw) {
    return '—';
  }
  return CLUSTER_LOCK_TYPE_LABELS[raw.toUpperCase()] ?? raw;
}

/**
 * 解析执行器线程模式展示标签。
 */
export function getWorkerModeLabel(workerMode?: null | string): string {
  const raw = workerMode?.trim();
  if (!raw) {
    return '—';
  }
  return WORKER_MODE_LABELS[raw.toUpperCase()] ?? raw;
}

/**
 * 判断运行态是否处于未注册或处理器缺失异常不可运行态。
 */
export function isJobRuntimeUnavailable(
  state?: JobRuntimeState | null,
): boolean {
  return state === 'UNREGISTERED' || state === 'MISSING_HANDLER';
}

/**
 * 判断是否允许切换任务启停状态（纯手动任务及运行态异常任务禁止切换）。
 */
export function canToggleJobStatus(job: JobInfoVO): boolean {
  return (
    job.triggerType !== 'MANUAL' && !isJobRuntimeUnavailable(job.runtimeState)
  );
}

/**
 * 判断是否允许立即手动触发。
 */
export function canTriggerJob(job: JobInfoVO): boolean {
  return !isJobRuntimeUnavailable(job.runtimeState);
}

/**
 * 判断是否允许打开编辑抽屉（未注册静态孤儿任务只读禁止调周期）。
 */
export function canEditJob(job: JobInfoVO): boolean {
  return !(job.jobSource === 'STATIC' && job.runtimeState === 'UNREGISTERED');
}

/**
 * 判断是否允许删除任务：仍在调度中的静态任务（REGISTERED）禁止删除，其余允许删除。
 */
export function canDeleteJob(job: JobInfoVO): boolean {
  return !(job.jobSource === 'STATIC' && job.runtimeState === 'REGISTERED');
}

/**
 * 格式化执行耗时（毫秒 -> ms / s / min）。
 */
export function formatDurationMs(durationMs?: null | number): string {
  if (
    durationMs === null ||
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return '—';
  }
  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }
  if (durationMs < 60_000) {
    return `${(durationMs / 1000).toFixed(2)} s`;
  }
  const minutes = Math.floor(durationMs / 60_000);
  const seconds = ((durationMs % 60_000) / 1000).toFixed(1);
  return `${minutes}m ${seconds}s`;
}

/**
 * 将毫秒周期转换为中文友好周期说明。
 */
export function formatDurationFriendly(durationMs?: null | number): string {
  if (
    durationMs === null ||
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    return '—';
  }
  if (durationMs % 3_600_000 === 0) {
    return `${durationMs / 3_600_000} 小时`;
  }
  if (durationMs % 60_000 === 0) {
    return `${durationMs / 60_000} 分钟`;
  }
  if (durationMs % 1000 === 0) {
    return `${durationMs / 1000} 秒`;
  }
  return `${durationMs} 毫秒`;
}

/**
 * 格式化主表格中的触发规则展示文本。
 */
export function formatTriggerRule(job: JobInfoVO): string {
  if (job.triggerType === 'CRON') {
    return job.cronExpression?.trim() || 'Cron 未配置';
  }
  if (job.triggerType === 'FIXED_RATE') {
    return `每 ${formatDurationFriendly(job.fixedRateMs)}执行`;
  }
  if (job.triggerType === 'FIXED_DELAY') {
    return `间隔 ${formatDurationFriendly(job.fixedDelayMs)}`;
  }
  return '仅手动触发';
}

/**
 * 将毫秒值拆分为适合表单展示的数值与时间单位。
 */
export function splitDurationToUnit(durationMs?: null | number): {
  amount: number;
  unit: DurationUnit;
} {
  if (
    durationMs === null ||
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0
  ) {
    return { amount: 60, unit: 's' };
  }
  if (durationMs % 3_600_000 === 0) {
    return { amount: durationMs / 3_600_000, unit: 'h' };
  }
  if (durationMs % 60_000 === 0) {
    return { amount: durationMs / 60_000, unit: 'm' };
  }
  if (durationMs % 1000 === 0) {
    return { amount: durationMs / 1000, unit: 's' };
  }
  return { amount: Math.round(durationMs), unit: 'ms' };
}

/**
 * 将界面输入的数值与单位还原为正整数毫秒数。
 */
export function combineDurationFromUnit(
  amount: null | number | undefined,
  unit: DurationUnit,
): number | undefined {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return undefined;
  }
  if (amount <= 0) {
    return undefined;
  }
  const matched = DURATION_UNIT_OPTIONS.find((item) => item.value === unit);
  const multiplier = matched?.multiplierMs ?? 1000;
  return Math.round(amount * multiplier);
}

/**
 * 严格校验可选 JSON 参数串（允许空白；非空必须为顶层 JSON Object 且不超过 16 KiB）。
 */
export function validateJsonObjectString(
  raw?: null | string,
): JsonObjectValidationResult {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return { normalized: '', valid: true };
  }
  if (trimmed.length > MAX_PARAMS_LENGTH) {
    return {
      message: `JSON 参数长度不能超过 ${MAX_PARAMS_LENGTH} 个字符`,
      valid: false,
    };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed)
    ) {
      return {
        message: '参数必须是合法的 JSON 对象（以 { 开头）',
        valid: false,
      };
    }
    return {
      normalized: trimmed,
      valid: true,
    };
  } catch {
    return {
      message: 'JSON 参数语法错误，请检查引号、逗号或括号匹配',
      valid: false,
    };
  }
}

function formatRangeBoundary(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (
    value &&
    typeof value === 'object' &&
    'format' in value &&
    typeof (value as { format?: unknown }).format === 'function'
  ) {
    return (value as Dayjs).format('YYYY-MM-DD HH:mm:ss');
  }
  return undefined;
}

/**
 * 归一化日志抽屉检索条件，拆分 `fireTimeRange` 到 `fireTimeStart`/`fireTimeEnd`。
 */
export function normalizeJobLogSearchQuery(
  raw: Record<string, unknown> & { fireTimeRange?: unknown },
): Omit<JobLogPageQuery, 'current' | 'size' | 'sorts'> {
  const range = Array.isArray(raw.fireTimeRange) ? raw.fireTimeRange : [];
  const fireTimeStart = formatRangeBoundary(range[0]);
  const fireTimeEnd = formatRangeBoundary(range[1]);

  const trimmedJobName =
    typeof raw.jobName === 'string' ? raw.jobName.trim() : undefined;
  const trimmedTraceId =
    typeof raw.traceId === 'string' ? raw.traceId.trim() : undefined;
  const trimmedNodeId =
    typeof raw.nodeId === 'string' ? raw.nodeId.trim() : undefined;
  const trimmedExecutionTenantId =
    typeof raw.executionTenantId === 'string'
      ? raw.executionTenantId.trim()
      : undefined;

  return {
    executionTenantId: trimmedExecutionTenantId || undefined,
    fireTimeEnd: fireTimeEnd || undefined,
    fireTimeStart: fireTimeStart || undefined,
    jobName: trimmedJobName || undefined,
    nodeId: trimmedNodeId || undefined,
    status: (raw.status as JobLogStatus | undefined) || undefined,
    traceId: trimmedTraceId || undefined,
    triggerType:
      (raw.triggerType as JobLogTriggerType | undefined) || undefined,
  };
}

/**
 * 构建日志时间范围快捷预设。
 */
export function buildLogTimePresets(): LogTimePresetItem[] {
  return [
    {
      label: '近 1 小时',
      value: () => [dayjs().subtract(1, 'hour'), dayjs()],
    },
    {
      label: '近 24 小时',
      value: () => [dayjs().subtract(24, 'hour'), dayjs()],
    },
    {
      label: '近 7 天',
      value: () => [dayjs().subtract(7, 'day').startOf('day'), dayjs()],
    },
  ];
}

/**
 * 组装执行日志一键复制的纯文本报文（包含基础元数据、日志行与堆栈）。
 */
export function formatLogDetailClipboardText(detail: JobLogDetailVO): string {
  const sections: string[] = [
    `[JobName] ${detail.jobName}`,
    `[LogId] ${detail.id}`,
    `[TraceId] ${detail.traceId || '—'}`,
    `[NodeId] ${detail.nodeId || '—'}`,
    `[ExecutionTenantId] ${detail.executionTenantId || '—'}`,
    `[Status] ${detail.status}`,
    `[TriggerType] ${detail.triggerType}`,
    `[FireTime] ${detail.fireTime || '—'}`,
    `[FinishTime] ${detail.finishTime || '—'}`,
    `[Duration] ${formatDurationMs(detail.durationMs)}`,
    `[RetryCount] ${detail.retryCount}`,
    `[ResultMsg] ${detail.resultMsg || '—'}`,
  ];

  if (detail.errorMessage) {
    sections.push(`[ErrorMessage] ${detail.errorMessage}`);
  }
  if (detail.logs.length > 0) {
    sections.push('', '--- Execution Logs ---', ...detail.logs);
  }
  if (detail.errorStack) {
    sections.push('', '--- Error Stack ---', detail.errorStack);
  }

  return sections.join('\n');
}
