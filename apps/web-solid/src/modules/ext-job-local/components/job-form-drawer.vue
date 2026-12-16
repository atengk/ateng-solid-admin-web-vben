<script lang="ts" setup>
import type {
  CronPreviewVO,
  JobCreateRequest,
  JobEditableTriggerType,
  JobHandlerOptionVO,
  JobSource,
  JobStatus,
  JobStrategy,
  JobTenantMode,
  JobUpdateRequest,
} from '../api/job-local';
import type {
  ClusterLockAutoRenewChoice,
  DurationUnit,
} from '../job-local-helper';

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  AutoComplete,
  Button,
  Input,
  InputNumber,
  message,
  RadioButton,
  RadioGroup,
  Select,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import {
  createJobApi,
  getJobDetailApi,
  getJobHandlersApi,
  previewJobCronApi,
  updateJobApi,
} from '../api/job-local';
import {
  CLUSTER_LOCK_AUTO_RENEW_OPTIONS,
  combineDurationFromUnit,
  COMMON_TIME_ZONE_OPTIONS,
  CRON_PRESETS,
  DURATION_UNIT_OPTIONS,
  DYNAMIC_JOB_NAME_PATTERN,
  EDITABLE_TRIGGER_TYPE_OPTIONS,
  MIN_PERIOD_INTERVAL_MS,
  splitDurationToUnit,
  STRATEGY_OPTIONS,
  TENANT_MODE_OPTIONS,
  validateJsonObjectString,
} from '../job-local-helper';

/**
 * 定时任务新增（动态任务）与编辑（静态/动态任务）表单抽屉（`680px`）。
 * 静态任务严格锁定受保护字段并仅提交允许变更集；Cron 模式提供 300ms 防抖未来 5 次预览。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'JobFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

export interface JobFormDrawerData {
  jobId?: string;
  mode: 'create' | 'edit';
}

interface JobFormState {
  clusterLock: boolean;
  clusterLockAutoRenewChoice: ClusterLockAutoRenewChoice;
  clusterLockLeaseMs: number;
  clusterLockMinHoldMs: number;
  cronExpression: string;
  defaultParams: string;
  description: string;
  handlerCode: string;
  initialDelayMs: number;
  intervalAmount: number;
  intervalUnit: DurationUnit;
  jobName: string;
  maxRetries: number;
  remark: string;
  retryIntervalMs: number;
  status: JobStatus;
  strategy: JobStrategy;
  tenantConcurrency: number;
  tenantMode: JobTenantMode;
  timeoutMs: number | undefined;
  triggerType: JobEditableTriggerType;
  zone: string;
}

const CRON_PREVIEW_DEBOUNCE_MS = 300;
const CRON_PREVIEW_COUNT = 5;
const DEFAULT_PARAMS_PLACEHOLDER =
  '可选，合法 JSON 对象，例如 {"batchSize": 100}';

function createInitialFormState(): JobFormState {
  return {
    clusterLock: true,
    clusterLockAutoRenewChoice: 'INHERIT',
    clusterLockLeaseMs: 300_000,
    clusterLockMinHoldMs: 5000,
    cronExpression: '0 */5 * * * ?',
    defaultParams: '',
    description: '',
    handlerCode: '',
    initialDelayMs: 0,
    intervalAmount: 60,
    intervalUnit: 's',
    jobName: '',
    maxRetries: 0,
    remark: '',
    retryIntervalMs: 1000,
    status: 'PAUSED',
    strategy: 'DISCARD',
    tenantConcurrency: 1,
    tenantMode: 'IGNORE',
    timeoutMs: undefined,
    triggerType: 'CRON',
    zone: '',
  };
}

const formState = reactive<JobFormState>(createInitialFormState());
const drawerVisible = ref(false);
const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const jobSource = ref<JobSource>('DYNAMIC');
const handlers = ref<JobHandlerOptionVO[]>([]);
const handlersLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
const advancedExpanded = ref(false);
const cronPreviewLoading = ref(false);
const cronPreviewError = ref('');
const cronPreviewResult = ref<CronPreviewVO | null>(null);

let openSeq = 0;
let cronPreviewTimer: null | ReturnType<typeof setTimeout> = null;
let cronPreviewAbortController: AbortController | null = null;
let lastAutoDescription = '';
let lastAutoDefaultParams = '';
let initialTriggerType: JobEditableTriggerType = 'CRON';
let initialZone = '';
let initialClusterLockAutoRenew: boolean | null = null;

const isEditMode = computed(() => mode.value === 'edit');
const isStaticLocked = computed(
  () => isEditMode.value && jobSource.value === 'STATIC',
);
const isManualTrigger = computed(() => formState.triggerType === 'MANUAL');

const triggerTypeOptions = computed(() =>
  EDITABLE_TRIGGER_TYPE_OPTIONS.map((opt) => {
    let disabled = false;
    if (isStaticLocked.value) {
      disabled =
        initialTriggerType === 'MANUAL'
          ? opt.value !== 'MANUAL'
          : opt.value === 'MANUAL';
    }
    return {
      ...opt,
      disabled,
    };
  }),
);

const handlerSelectOptions = computed(() =>
  handlers.value.map((item) => ({
    label: item.displayName
      ? `${item.displayName} (${item.handlerCode})`
      : item.handlerCode,
    value: item.handlerCode,
  })),
);

function clearCronPreviewTasks(): void {
  if (cronPreviewTimer !== null) {
    clearTimeout(cronPreviewTimer);
    cronPreviewTimer = null;
  }
  if (cronPreviewAbortController) {
    cronPreviewAbortController.abort();
    cronPreviewAbortController = null;
  }
}

function resetState(): void {
  clearCronPreviewTasks();
  Object.assign(formState, createInitialFormState());
  mode.value = 'create';
  editingId.value = '';
  jobSource.value = 'DYNAMIC';
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
  advancedExpanded.value = false;
  cronPreviewLoading.value = false;
  cronPreviewError.value = '';
  cronPreviewResult.value = null;
  lastAutoDescription = '';
  lastAutoDefaultParams = '';
  initialTriggerType = 'CRON';
  initialZone = '';
  initialClusterLockAutoRenew = null;
}

async function loadHandlers(): Promise<void> {
  handlersLoading.value = true;
  try {
    handlers.value = await getJobHandlersApi();
  } catch (error) {
    handlers.value = [];
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载任务处理器列表失败',
    );
  } finally {
    handlersLoading.value = false;
  }
}

async function executeCronPreview(expr: string): Promise<void> {
  if (cronPreviewAbortController) {
    cronPreviewAbortController.abort();
  }
  const controller = new AbortController();
  cronPreviewAbortController = controller;
  cronPreviewLoading.value = true;
  cronPreviewError.value = '';
  const trimmedZone = (formState.zone ?? '').trim();
  try {
    const preview = trimmedZone
      ? await previewJobCronApi(
          expr,
          CRON_PREVIEW_COUNT,
          controller.signal,
          trimmedZone,
        )
      : await previewJobCronApi(expr, CRON_PREVIEW_COUNT, controller.signal);
    if (controller.signal.aborted) {
      return;
    }
    cronPreviewResult.value = preview;
  } catch (error) {
    if (controller.signal.aborted) {
      return;
    }
    cronPreviewResult.value = null;
    cronPreviewError.value = resolveContextualErrorMessage(
      error,
      $t('extJobLocal.formDrawer.cronPreviewError'),
    );
  } finally {
    if (!controller.signal.aborted) {
      cronPreviewLoading.value = false;
    }
  }
}

function scheduleCronPreview(): void {
  clearCronPreviewTasks();
  if (!drawerVisible.value || formState.triggerType !== 'CRON') {
    cronPreviewResult.value = null;
    cronPreviewError.value = '';
    cronPreviewLoading.value = false;
    return;
  }
  const expr = formState.cronExpression.trim();
  if (!expr) {
    cronPreviewResult.value = null;
    cronPreviewError.value = '';
    cronPreviewLoading.value = false;
    return;
  }
  cronPreviewTimer = setTimeout(() => {
    void executeCronPreview(expr);
  }, CRON_PREVIEW_DEBOUNCE_MS);
}

watch(
  () => [
    drawerVisible.value,
    formState.triggerType,
    formState.cronExpression,
    formState.zone,
  ],
  () => {
    scheduleCronPreview();
  },
);

function handleHandlerChange(value: unknown): void {
  const code = typeof value === 'string' ? value : '';
  formState.handlerCode = code;
  if (isEditMode.value) {
    return;
  }
  const matched = handlers.value.find((item) => item.handlerCode === code);
  if (!matched) {
    return;
  }

  const nextDescription = matched.description?.trim() ?? '';
  if (
    !formState.description.trim() ||
    formState.description === lastAutoDescription
  ) {
    formState.description = nextDescription;
    lastAutoDescription = nextDescription;
  }

  const nextDefaultParams = matched.defaultParamsExample?.trim() ?? '';
  if (
    !formState.defaultParams.trim() ||
    formState.defaultParams === lastAutoDefaultParams
  ) {
    formState.defaultParams = nextDefaultParams;
    lastAutoDefaultParams = nextDefaultParams;
  }
}

function applyCronPreset(expression: string): void {
  formState.cronExpression = expression;
}

function toggleAdvancedPanel(): void {
  advancedExpanded.value = !advancedExpanded.value;
}

async function openWithData(data?: JobFormDrawerData): Promise<void> {
  resetState();
  const currentSeq = ++openSeq;
  mode.value = data?.mode ?? 'create';
  editingId.value = data?.jobId ?? '';
  drawerVisible.value = true;

  drawerApi.setState({
    loading: mode.value === 'edit',
    title:
      mode.value === 'edit'
        ? $t('extJobLocal.formDrawer.editTitle')
        : $t('extJobLocal.formDrawer.createTitle'),
  });

  if (mode.value === 'create') {
    await loadHandlers();
    scheduleCronPreview();
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少任务 ID，无法加载任务详情';
    drawerApi.setState({ loading: false });
    return;
  }

  try {
    const [detail] = await Promise.all([
      getJobDetailApi(editingId.value),
      loadHandlers(),
    ]);
    if (currentSeq !== openSeq) {
      return;
    }

    jobSource.value = detail.jobSource;
    const resolvedTriggerType: JobEditableTriggerType =
      detail.triggerType === 'FIXED_RATE' ||
      detail.triggerType === 'FIXED_DELAY' ||
      detail.triggerType === 'MANUAL'
        ? detail.triggerType
        : 'CRON';
    const rawDuration =
      resolvedTriggerType === 'FIXED_RATE'
        ? detail.fixedRateMs
        : detail.fixedDelayMs;
    const splitDuration = splitDurationToUnit(rawDuration);

    initialTriggerType = resolvedTriggerType;
    initialZone = detail.zone ?? '';
    initialClusterLockAutoRenew = detail.clusterLockAutoRenew ?? null;

    let autoRenewChoice: ClusterLockAutoRenewChoice = 'INHERIT';
    if (detail.clusterLockAutoRenew === true) {
      autoRenewChoice = 'ENABLE';
    } else if (detail.clusterLockAutoRenew === false) {
      autoRenewChoice = 'DISABLE';
    }

    Object.assign(formState, {
      clusterLock: Boolean(detail.clusterLock),
      clusterLockAutoRenewChoice: autoRenewChoice,
      clusterLockLeaseMs: detail.clusterLockLeaseMs ?? 300_000,
      clusterLockMinHoldMs: detail.clusterLockMinHoldMs ?? 5000,
      cronExpression: detail.cronExpression ?? '',
      defaultParams: detail.defaultParams ?? '',
      description: detail.description ?? '',
      handlerCode: detail.handlerCode ?? '',
      initialDelayMs: detail.initialDelayMs ?? 0,
      intervalAmount: splitDuration.amount,
      intervalUnit: splitDuration.unit,
      jobName: detail.jobName,
      maxRetries: detail.maxRetries ?? 0,
      remark: detail.remark ?? '',
      retryIntervalMs: detail.retryIntervalMs ?? 1000,
      status: detail.status,
      strategy: detail.strategy ?? 'DISCARD',
      tenantConcurrency: detail.tenantConcurrency ?? 1,
      tenantMode: detail.tenantMode ?? 'IGNORE',
      timeoutMs: detail.timeoutMs ?? undefined,
      triggerType: resolvedTriggerType,
      zone: detail.zone ?? '',
    });
    scheduleCronPreview();
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载任务详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      drawerApi.setState({ loading: false });
    }
  }
}

function buildScheduleFields(): {
  cronExpression?: string;
  fixedDelayMs?: number;
  fixedRateMs?: number;
  triggerType: JobEditableTriggerType;
} {
  if (formState.triggerType === 'MANUAL') {
    return {
      triggerType: 'MANUAL',
    };
  }
  if (formState.triggerType === 'CRON') {
    return {
      cronExpression: formState.cronExpression.trim(),
      triggerType: 'CRON',
    };
  }
  const durationMs = combineDurationFromUnit(
    formState.intervalAmount,
    formState.intervalUnit,
  );
  if (formState.triggerType === 'FIXED_RATE') {
    return {
      fixedRateMs: durationMs,
      triggerType: 'FIXED_RATE',
    };
  }
  return {
    fixedDelayMs: durationMs,
    triggerType: 'FIXED_DELAY',
  };
}

function validateBeforeSubmit(): null | string {
  if (!isEditMode.value) {
    const trimmedName = formState.jobName.trim();
    if (!trimmedName) {
      return '请输入任务标识（jobName）';
    }
    if (!DYNAMIC_JOB_NAME_PATTERN.test(trimmedName)) {
      return '任务标识需以字母或数字开头，仅允许字母、数字、点、下划线与连字符，长度 2~100 位';
    }
    if (!formState.handlerCode.trim()) {
      return '请选择任务处理器';
    }
  }

  if (formState.triggerType === 'CRON') {
    if (!formState.cronExpression.trim()) {
      return '请输入 Cron 表达式';
    }
  } else if (formState.triggerType !== 'MANUAL') {
    const durationMs = combineDurationFromUnit(
      formState.intervalAmount,
      formState.intervalUnit,
    );
    if (!durationMs || durationMs < MIN_PERIOD_INTERVAL_MS) {
      return `执行周期不能小于 ${MIN_PERIOD_INTERVAL_MS} 毫秒`;
    }
  }

  if (!isStaticLocked.value) {
    if (
      formState.timeoutMs !== undefined &&
      formState.timeoutMs !== null &&
      formState.timeoutMs < 100
    ) {
      return '执行超时时间不能小于 100 毫秒';
    }
    if (formState.retryIntervalMs < 100) {
      return '重试退避间隔不能小于 100 毫秒';
    }
    if (formState.clusterLockLeaseMs < 1000) {
      return '集群互斥锁租约时长不能小于 1000 毫秒';
    }
    const paramsResult = validateJsonObjectString(formState.defaultParams);
    if (!paramsResult.valid) {
      return paramsResult.message ?? '默认参数 JSON 格式不合法';
    }
  }

  return null;
}

async function handleSubmit(): Promise<void> {
  if (detailLoadFailed.value || submitting.value) {
    return;
  }
  submitError.value = '';
  const validationError = validateBeforeSubmit();
  if (validationError) {
    submitError.value = validationError;
    return;
  }

  const scheduleFields = buildScheduleFields();
  const trimmedZone = (formState.zone ?? '').trim();
  const resolveAutoRenewBoolean = (): boolean | undefined => {
    if (formState.clusterLockAutoRenewChoice === 'ENABLE') {
      return true;
    }
    if (formState.clusterLockAutoRenewChoice === 'DISABLE') {
      return false;
    }
    return undefined;
  };
  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (!isEditMode.value) {
      const payload: JobCreateRequest = {
        ...scheduleFields,
        clusterLock: formState.clusterLock,
        clusterLockAutoRenew: resolveAutoRenewBoolean(),
        clusterLockLeaseMs: formState.clusterLockLeaseMs,
        clusterLockMinHoldMs: formState.clusterLockMinHoldMs,
        defaultParams: formState.defaultParams.trim() || undefined,
        description: formState.description.trim() || undefined,
        handlerCode: formState.handlerCode.trim(),
        initialDelayMs: formState.initialDelayMs,
        jobName: formState.jobName.trim(),
        maxRetries: formState.maxRetries,
        remark: formState.remark.trim() || undefined,
        retryIntervalMs: formState.retryIntervalMs,
        status: isManualTrigger.value ? undefined : formState.status,
        strategy: formState.strategy,
        tenantConcurrency: formState.tenantConcurrency,
        tenantMode: formState.tenantMode,
        timeoutMs: formState.timeoutMs ?? undefined,
        zone: trimmedZone || undefined,
      };
      await createJobApi(payload);
    } else if (isStaticLocked.value) {
      const staticPayload: JobUpdateRequest = isManualTrigger.value
        ? {
            description: formState.description.trim(),
            remark: formState.remark.trim(),
            triggerType: 'MANUAL',
          }
        : {
            ...scheduleFields,
            description: formState.description.trim(),
            remark: formState.remark.trim(),
            status: formState.status,
          };
      await updateJobApi(editingId.value, staticPayload);
    } else {
      const autoRenewVal = resolveAutoRenewBoolean();
      const shouldClearAutoRenew =
        formState.clusterLockAutoRenewChoice === 'INHERIT' &&
        initialClusterLockAutoRenew !== null;
      const resolvedZoneUpdate = trimmedZone || (initialZone ? '' : undefined);
      const dynamicPayload: JobUpdateRequest = {
        ...scheduleFields,
        clearClusterLockAutoRenew: shouldClearAutoRenew || undefined,
        clusterLock: formState.clusterLock,
        clusterLockAutoRenew: autoRenewVal,
        clusterLockLeaseMs: formState.clusterLockLeaseMs,
        clusterLockMinHoldMs: formState.clusterLockMinHoldMs,
        defaultParams: formState.defaultParams.trim(),
        description: formState.description.trim(),
        handlerCode: formState.handlerCode.trim(),
        initialDelayMs: formState.initialDelayMs,
        maxRetries: formState.maxRetries,
        remark: formState.remark.trim(),
        retryIntervalMs: formState.retryIntervalMs,
        status: isManualTrigger.value ? undefined : formState.status,
        strategy: formState.strategy,
        tenantConcurrency: formState.tenantConcurrency,
        tenantMode: formState.tenantMode,
        timeoutMs: formState.timeoutMs ?? undefined,
        zone: resolvedZoneUpdate,
      };
      await updateJobApi(editingId.value, dynamicPayload);
    }

    message.success($t('extJobLocal.messages.saveSuccess'));
    drawerVisible.value = false;
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存定时任务配置失败，请核对后重试',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<JobFormDrawerData>({
  class: 'w-[680px]',
  destroyOnClose: true,
  onClosed: () => {
    drawerVisible.value = false;
    resetState();
  },
  onOpenChange: (isOpen) => {
    drawerVisible.value = isOpen;
    if (!isOpen) {
      clearCronPreviewTasks();
      return;
    }
    const data = drawerApi.getData() as JobFormDrawerData | undefined;
    void openWithData(data);
  },
  title: $t('extJobLocal.formDrawer.createTitle'),
});

onBeforeUnmount(() => {
  clearCronPreviewTasks();
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="job-local-form-drawer">
      <Alert
        v-if="submitError"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Alert
        v-if="isStaticLocked"
        show-icon
        :title="$t('extJobLocal.formDrawer.staticNotice')"
        type="info"
        variant="outlined"
      />

      <template v-if="!detailLoadFailed">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.jobName') }}
              <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.jobName"
              data-testid="job-local-name-input"
              :disabled="isEditMode"
              :maxlength="100"
              placeholder="例如 report.daily-summary"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.handlerCode') }}
              <span class="text-destructive">*</span>
            </label>
            <Select
              allow-clear
              data-testid="job-local-handler-select"
              :disabled="isStaticLocked"
              :loading="handlersLoading"
              option-filter-prop="label"
              :options="handlerSelectOptions"
              placeholder="请选择节点注册的任务处理器"
              show-search
              :value="formState.handlerCode || undefined"
              @update:value="handleHandlerChange"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            {{ $t('extJobLocal.formDrawer.triggerType') }}
          </label>
          <RadioGroup
            v-model:value="formState.triggerType"
            button-style="solid"
          >
            <RadioButton
              v-for="opt in triggerTypeOptions"
              :key="opt.value"
              :disabled="opt.disabled"
              :value="opt.value"
            >
              {{ opt.label }}
            </RadioButton>
          </RadioGroup>
        </div>

        <Alert
          v-if="isManualTrigger"
          data-testid="job-local-manual-notice"
          show-icon
          :title="$t('extJobLocal.formDrawer.manualNotice')"
          type="info"
          variant="outlined"
        />

        <div
          v-if="!isManualTrigger"
          class="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.status') }}
            </label>
            <RadioGroup v-model:value="formState.status" button-style="solid">
              <RadioButton value="RUNNING">运行中</RadioButton>
              <RadioButton value="PAUSED">已暂停</RadioButton>
            </RadioGroup>
          </div>

          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-2">
              <label class="text-foreground text-xs font-medium">
                {{ $t('extJobLocal.formDrawer.zone') }}
              </label>
              <span class="text-muted-foreground truncate text-xs">
                {{ $t('extJobLocal.formDrawer.zoneHint') }}
              </span>
            </div>
            <AutoComplete
              v-model:value="formState.zone"
              allow-clear
              class="w-full"
              data-testid="job-local-zone-input"
              :disabled="isStaticLocked"
              :options="COMMON_TIME_ZONE_OPTIONS as any"
              :placeholder="$t('extJobLocal.formDrawer.zonePlaceholder')"
            />
          </div>
        </div>

        <div
          v-if="formState.triggerType === 'CRON'"
          class="border-border bg-card flex flex-col gap-2.5 rounded-lg border p-3"
        >
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.cronExpression') }}
              <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.cronExpression"
              data-testid="job-local-cron-input"
              placeholder="例如 0 */5 * * * ?"
            />
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-muted-foreground text-xs">常用预设：</span>
            <Tag
              v-for="preset in CRON_PRESETS"
              :key="preset.expression"
              class="cursor-pointer select-none"
              color="blue"
              @click="applyCronPreset(preset.expression)"
            >
              {{ preset.label }}
            </Tag>
          </div>

          <div
            class="border-border bg-muted/30 flex flex-col gap-1.5 rounded-md border px-3 py-2"
            data-testid="job-local-cron-preview-list"
          >
            <div class="flex items-center justify-between text-xs">
              <span class="text-foreground font-medium">
                {{ $t('extJobLocal.formDrawer.cronPreviewTitle') }}
                <Tag v-if="cronPreviewResult?.zone" class="ml-1.5" color="blue">
                  {{ cronPreviewResult.zone }}
                </Tag>
              </span>
              <span v-if="cronPreviewLoading" class="text-primary">
                计算中...
              </span>
            </div>
            <div v-if="cronPreviewError" class="text-destructive text-xs">
              {{ cronPreviewError }}
            </div>
            <ol
              v-else-if="
                cronPreviewResult?.valid &&
                cronPreviewResult.nextExecutionTimes.length > 0
              "
              class="text-muted-foreground m-0 flex list-decimal flex-col gap-0.5 pl-4 font-mono text-xs tabular-nums"
            >
              <li
                v-for="(time, idx) in cronPreviewResult.nextExecutionTimes"
                :key="`${time}-${idx}`"
              >
                {{ time }}
              </li>
            </ol>
            <span v-else class="text-muted-foreground text-xs">
              {{ $t('extJobLocal.formDrawer.cronPreviewEmpty') }}
            </span>
          </div>
        </div>

        <div
          v-else-if="!isManualTrigger"
          class="border-border bg-card flex flex-col gap-1.5 rounded-lg border p-3"
        >
          <label class="text-foreground text-xs font-medium">
            {{
              formState.triggerType === 'FIXED_RATE'
                ? $t('extJobLocal.formDrawer.fixedRate')
                : $t('extJobLocal.formDrawer.fixedDelay')
            }}
            <span class="text-destructive">*</span>
          </label>
          <div class="flex items-center gap-2">
            <InputNumber
              v-model:value="formState.intervalAmount"
              class="w-40"
              :min="1"
              :precision="0"
            />
            <Select
              v-model:value="formState.intervalUnit"
              class="w-36"
              :options="DURATION_UNIT_OPTIONS as any"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            {{ $t('extJobLocal.formDrawer.defaultParams') }}
          </label>
          <TextArea
            v-model:value="formState.defaultParams"
            data-testid="job-local-default-params-input"
            :disabled="isStaticLocked"
            :placeholder="DEFAULT_PARAMS_PLACEHOLDER"
            :rows="3"
          />
        </div>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.description') }}
            </label>
            <Input
              v-model:value="formState.description"
              :maxlength="255"
              placeholder="简述任务业务用途"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.formDrawer.remark') }}
            </label>
            <Input
              v-model:value="formState.remark"
              :maxlength="255"
              placeholder="运维备注说明"
            />
          </div>
        </div>

        <div class="border-border rounded-lg border">
          <button
            class="hover:bg-muted/40 flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left text-xs font-medium"
            data-testid="job-local-advanced-toggle"
            type="button"
            @click="toggleAdvancedPanel"
          >
            <span class="flex items-center gap-1.5">
              <IconifyIcon class="size-4" icon="ep:setting" />
              {{ $t('extJobLocal.formDrawer.advancedTitle') }}
            </span>
            <IconifyIcon
              class="size-4 transition-transform"
              :icon="advancedExpanded ? 'ep:arrow-up' : 'ep:arrow-down'"
            />
          </button>

          <div
            v-show="advancedExpanded"
            class="border-border grid grid-cols-1 gap-3 border-t p-3 sm:grid-cols-2"
          >
            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.strategy') }}
              </label>
              <Select
                v-model:value="formState.strategy"
                :disabled="isStaticLocked"
                :options="STRATEGY_OPTIONS as any"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.timeoutMs') }}
              </label>
              <InputNumber
                v-model:value="formState.timeoutMs"
                class="w-full"
                :disabled="isStaticLocked"
                :min="100"
                placeholder="不限则留空"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.maxRetries') }}
              </label>
              <InputNumber
                v-model:value="formState.maxRetries"
                class="w-full"
                :disabled="isStaticLocked"
                :max="20"
                :min="0"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.retryIntervalMs') }}
              </label>
              <InputNumber
                v-model:value="formState.retryIntervalMs"
                class="w-full"
                :disabled="isStaticLocked"
                :min="100"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.initialDelayMs') }}
              </label>
              <InputNumber
                v-model:value="formState.initialDelayMs"
                class="w-full"
                :disabled="isStaticLocked"
                :min="0"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.clusterLock') }}
              </label>
              <div class="flex h-8 items-center">
                <Switch
                  v-model:checked="formState.clusterLock"
                  :disabled="isStaticLocked"
                />
              </div>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.clusterLockAutoRenew') }}
              </label>
              <Select
                v-model:value="formState.clusterLockAutoRenewChoice"
                data-testid="job-local-auto-renew-select"
                :disabled="isStaticLocked"
                :options="CLUSTER_LOCK_AUTO_RENEW_OPTIONS as any"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.clusterLockLeaseMs') }}
              </label>
              <InputNumber
                v-model:value="formState.clusterLockLeaseMs"
                class="w-full"
                :disabled="isStaticLocked"
                :min="1000"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.clusterLockMinHoldMs') }}
              </label>
              <InputNumber
                v-model:value="formState.clusterLockMinHoldMs"
                class="w-full"
                :disabled="isStaticLocked"
                :min="0"
                :precision="0"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.tenantMode') }}
              </label>
              <Select
                v-model:value="formState.tenantMode"
                :disabled="isStaticLocked"
                :options="TENANT_MODE_OPTIONS as any"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-muted-foreground text-xs">
                {{ $t('extJobLocal.formDrawer.tenantConcurrency') }}
              </label>
              <InputNumber
                v-model:value="formState.tenantConcurrency"
                class="w-full"
                :disabled="isStaticLocked"
                :max="64"
                :min="1"
                :precision="0"
              />
            </div>
          </div>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          {{ $t('extJobLocal.formDrawer.cancel') }}
        </Button>
        <Button
          v-if="!detailLoadFailed"
          data-testid="job-local-form-submit"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ $t('extJobLocal.formDrawer.save') }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
