<script lang="ts" setup>
import type {
  JobClusterStatusVO,
  JobInfoVO,
  JobPageQuery,
  JobTriggerAcceptedVO,
} from '../api/job-local';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, h, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Button,
  message,
  Modal,
  notification,
  Switch,
  Tag,
  Tooltip,
} from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import {
  deleteJobsApi,
  getJobClusterStatusApi,
  getJobPageApi,
  updateJobStatusApi,
} from '../api/job-local';
import JobFormDrawer from '../components/job-form-drawer.vue';
import JobLogDrawer from '../components/job-log-drawer.vue';
import JobTriggerModal from '../components/job-trigger-modal.vue';
import {
  createExtJobLocalColumns,
  createExtJobLocalSearchFormSchema,
} from '../ext-job-local-config';
import {
  canDeleteJob,
  canEditJob,
  canToggleJobStatus,
  canTriggerJob,
  formatDurationMs,
  formatTriggerRule,
  getClusterLockTypeLabel,
  getJobLogStatusMeta,
  getJobRuntimeStateMeta,
  getJobSourceMeta,
  getJobTriggerTypeLabel,
  getWorkerModeLabel,
  isJobRuntimeUnavailable,
  JOB_LOCAL_ENUM_CODES,
  MAX_BATCH_DELETE_COUNT,
} from '../job-local-helper';

/**
 * 轻量定时任务与执行日志管理主视图（动态路由 `ext/job-local/index`）：
 * 展示节点集群同步与异步日志队列状态条、静态/动态任务混排列表、开关失败回滚、静态任务删除防护及手动触发直达日志通知。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'ExtJobLocalIndex' });

const { hasAccessByCodes } = useAccess();
const canUpdate = computed(() => hasAccessByCodes(['ext:job-local:update']));

const clusterStatus = ref<JobClusterStatusVO | null>(null);
const clusterLoading = ref(false);
const selectedRows = ref<JobInfoVO[]>([]);
const statusUpdatingIds = reactive(new Set<string>());

const hasSelectedRows = computed(() => selectedRows.value.length > 0);
const selectedCount = computed(() => selectedRows.value.length);

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: JobFormDrawer,
});

const [LogDrawer, logDrawerApi] = useVbenDrawer({
  connectedComponent: JobLogDrawer,
});

const [TriggerModal, triggerModalApi] = useVbenModal({
  connectedComponent: JobTriggerModal,
});

function formatClusterTooltip(status: JobClusterStatusVO | null): string {
  if (!status) {
    return '';
  }
  const parts = [
    status.namespace
      ? `${$t('extJobLocal.clusterBar.namespace')}: ${status.namespace}`
      : '',
    status.clusterSyncTopic ? `Topic: ${status.clusterSyncTopic}` : '',
    `${$t('extJobLocal.clusterBar.clusterLock')}: ${status.clusterLockEnabled === false ? $t('extJobLocal.clusterBar.syncDisabled') : $t('extJobLocal.clusterBar.syncEnabled')}`,
  ].filter(Boolean);
  return parts.join(' | ');
}

function formatJobSubtitle(row: JobInfoVO): string {
  const parts = [
    row.handlerDisplayName?.trim() || row.handlerCode?.trim() || '',
    row.description?.trim() || '',
  ].filter(Boolean);
  return parts.join(' · ') || '—';
}

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as JobInfoVO[] | undefined) ?? [];
}

async function loadClusterStatus(): Promise<void> {
  clusterLoading.value = true;
  try {
    clusterStatus.value = await getJobClusterStatusApi();
  } catch {
    clusterStatus.value = null;
  } finally {
    clusterLoading.value = false;
  }
}

const [Grid, gridApi] = useVbenVxeGrid<JobInfoVO, JobPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createExtJobLocalSearchFormSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    cellConfig: {
      height: 60,
    },
    checkboxConfig: {
      reserve: false,
    },
    columns: createExtJobLocalColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const query = buildPageQuery(params, formValues);
          const [page] = await Promise.all([
            getJobPageApi(query as JobPageQuery),
            preloadDicts([...JOB_LOCAL_ENUM_CODES]).catch(() => undefined),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

function openCreateDrawer(): void {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: JobInfoVO): void {
  if (!canEditJob(row)) {
    return;
  }
  formDrawerApi.setData({ jobId: row.id, mode: 'edit' }).open();
}

function openTriggerModal(row: JobInfoVO): void {
  if (!canTriggerJob(row)) {
    return;
  }
  triggerModalApi.setData({ job: row }).open();
}

function openLogsDrawer(jobName?: string): void {
  logDrawerApi.setData({ jobName }).open();
}

async function handleToggleStatus(
  row: JobInfoVO,
  checked: boolean,
): Promise<void> {
  if (!canToggleJobStatus(row) || statusUpdatingIds.has(row.id)) {
    return;
  }
  const previousStatus = row.status;
  const nextStatus = checked ? 'RUNNING' : 'PAUSED';
  if (previousStatus === nextStatus) {
    return;
  }

  row.status = nextStatus;
  statusUpdatingIds.add(row.id);
  try {
    await updateJobStatusApi(row.id, { status: nextStatus });
    message.success(
      $t('extJobLocal.messages.statusToggleSuccess', {
        name: row.jobName,
        status: nextStatus === 'RUNNING' ? '运行中' : '已暂停',
      }),
    );
    await gridApi.query();
  } catch (error) {
    row.status = previousStatus;
    message.error(
      resolveContextualErrorMessage(
        error,
        $t('extJobLocal.messages.statusToggleError'),
      ),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function confirmDeleteJobs(rows: JobInfoVO[], singleMode: boolean): void {
  const blockedStatic = rows.find((row) => !canDeleteJob(row));
  if (blockedStatic) {
    message.warning($t('extJobLocal.messages.deleteActiveStaticBlocked'));
    return;
  }

  const ids = rows.map((row) => row.id);
  const content = singleMode
    ? `确认永久删除定时任务【${rows[0]?.jobName ?? ''}】及其调度注册信息吗？`
    : `确认批量删除选中的 ${rows.length} 个定时任务吗？`;

  Modal.confirm({
    cancelText: '取消',
    content,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteJobsApi(ids);
        message.success(
          $t('extJobLocal.messages.deleteSuccess', { count: ids.length }),
        );
        clearSelection();
        await Promise.all([gridApi.query(), loadClusterStatus()]);
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '删除定时任务失败'));
      }
    },
    title: '删除定时任务确认',
  });
}

function handleSingleDelete(row: JobInfoVO): void {
  if (!canDeleteJob(row)) {
    return;
  }
  confirmDeleteJobs([row], true);
}

function handleBatchDelete(): void {
  if (selectedRows.value.length === 0) {
    message.warning($t('extJobLocal.messages.batchDeleteSelectHint'));
    return;
  }
  if (selectedRows.value.length > MAX_BATCH_DELETE_COUNT) {
    message.warning(
      $t('extJobLocal.messages.batchDeleteLimit', {
        limit: MAX_BATCH_DELETE_COUNT,
      }),
    );
    return;
  }
  confirmDeleteJobs(selectedRows.value, false);
}

function handleFormSaved(): void {
  void Promise.all([gridApi.query(), loadClusterStatus()]);
}

function handleTriggered(accepted: JobTriggerAcceptedVO): void {
  const notifyKey = `job-local-triggered-${accepted.jobId}-${Date.now()}`;
  notification.success({
    actions: () =>
      h(
        Button,
        {
          onClick: () => {
            notification.destroy(notifyKey);
            openLogsDrawer(accepted.jobName);
          },
          size: 'small',
          type: 'primary',
        },
        () => $t('extJobLocal.actions.viewLogs'),
      ),
    description: `任务【${accepted.jobName}】已异步入队执行${accepted.triggerTime ? `（受理时刻 ${accepted.triggerTime}）` : ''}。`,
    duration: 6,
    key: notifyKey,
    title: $t('extJobLocal.messages.triggerAccepted', {
      name: accepted.jobName,
    }),
  });
  void gridApi.query();
}

onMounted(() => {
  void loadClusterStatus();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="job-local-page"
    >
      <div
        class="border-border bg-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs"
        data-testid="job-local-cluster-bar"
      >
        <div class="flex flex-wrap items-center gap-3">
          <Tooltip :title="formatClusterTooltip(clusterStatus)">
            <div class="flex items-center gap-1.5">
              <span class="text-muted-foreground">
                {{ $t('extJobLocal.clusterBar.nodeId') }}：
              </span>
              <span class="text-foreground font-mono font-medium">
                {{ clusterStatus?.nodeId || '—' }}
              </span>
            </div>
          </Tooltip>

          <div class="flex items-center gap-1.5">
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.clusterBar.clusterLock') }}：
            </span>
            <Tag color="blue">
              {{ getClusterLockTypeLabel(clusterStatus?.clusterLockType) }}
            </Tag>
            <Tag
              v-if="clusterStatus?.clusterLockType"
              :color="clusterStatus?.clusterLockAutoRenew ? 'cyan' : 'default'"
            >
              {{
                clusterStatus?.clusterLockAutoRenew
                  ? $t('extJobLocal.clusterBar.autoRenewOn')
                  : $t('extJobLocal.clusterBar.autoRenewOff')
              }}
            </Tag>
          </div>

          <div class="flex items-center gap-1.5">
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.clusterBar.clusterSync') }}：
            </span>
            <Tag
              :color="clusterStatus?.clusterSyncEnabled ? 'success' : 'default'"
            >
              {{
                clusterStatus?.clusterSyncEnabled
                  ? `${$t('extJobLocal.clusterBar.syncEnabled')} (${clusterStatus.clusterSyncProvider})`
                  : $t('extJobLocal.clusterBar.syncDisabled')
              }}
            </Tag>
          </div>

          <div
            v-if="clusterStatus?.workerMode"
            class="flex items-center gap-1.5"
          >
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.clusterBar.workerMode') }}：
            </span>
            <Tag color="purple">
              {{ getWorkerModeLabel(clusterStatus.workerMode) }}
            </Tag>
            <span class="text-muted-foreground font-mono tabular-nums">
              {{ $t('extJobLocal.clusterBar.activeRunning') }}
              {{ clusterStatus?.activeExecutionCount ?? 0 }} /
              {{ $t('extJobLocal.clusterBar.registeredTotal') }}
              {{ clusterStatus?.registeredJobCount ?? 0 }}
            </span>
          </div>

          <div v-if="clusterStatus?.zone" class="flex items-center gap-1.5">
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.clusterBar.zone') }}：
            </span>
            <span class="text-foreground font-mono">
              {{ clusterStatus.zone }}
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.clusterBar.asyncLogQueue') }}：
            </span>
            <span class="text-foreground font-mono tabular-nums">
              {{ clusterStatus?.asyncLogQueueSize ?? 0 }} /
              {{ clusterStatus?.asyncLogQueueCapacity ?? 0 }}
            </span>
          </div>

          <Tag
            v-if="(clusterStatus?.asyncLogDroppedCount ?? 0) > 0"
            color="error"
          >
            {{
              $t('extJobLocal.clusterBar.droppedAlert', {
                count: clusterStatus?.asyncLogDroppedCount ?? 0,
              })
            }}
          </Tag>
        </div>

        <Button
          :loading="clusterLoading"
          size="small"
          @click="() => loadClusterStatus()"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:refresh" />
          </template>
          {{ $t('extJobLocal.actions.refresh') }}
        </Button>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <Grid data-testid="job-local-table">
          <template #toolbar-actions>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-access:code="['ext:job-local:create']"
                data-testid="job-local-create-btn"
                type="primary"
                @click="openCreateDrawer"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:plus" />
                </template>
                {{ $t('extJobLocal.actions.create') }}
              </Button>

              <Button
                v-access:code="['ext:job-local:log']"
                data-testid="job-local-logs-btn"
                @click="openLogsDrawer()"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:document" />
                </template>
                {{ $t('extJobLocal.actions.logs') }}
              </Button>

              <Button
                v-access:code="['ext:job-local:delete']"
                danger
                :disabled="!hasSelectedRows"
                @click="handleBatchDelete"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:delete" />
                </template>
                {{ $t('extJobLocal.actions.batchDelete') }}
                <span v-if="hasSelectedRows" class="ml-1 tabular-nums">
                  ({{ selectedCount }})
                </span>
              </Button>
            </div>
          </template>

          <template #jobName="{ row }">
            <div
              class="flex w-full min-w-0 flex-col gap-0.5 text-left"
              :data-testid="`job-local-row-${row.jobName}`"
            >
              <div class="flex min-w-0 items-center gap-1.5">
                <span
                  class="text-foreground truncate font-medium"
                  :title="row.jobName"
                >
                  {{ row.jobName }}
                </span>
                <Tag
                  class="shrink-0"
                  :color="getJobSourceMeta(row.jobSource).color"
                >
                  {{ getJobSourceMeta(row.jobSource).label }}
                </Tag>
              </div>
              <div
                class="text-muted-foreground truncate text-xs"
                :title="formatJobSubtitle(row)"
              >
                {{ formatJobSubtitle(row) }}
              </div>
            </div>
          </template>

          <template #triggerRule="{ row }">
            <div
              class="flex w-full min-w-0 flex-col items-center gap-0.5 text-xs"
            >
              <span class="text-foreground font-medium">
                {{ getJobTriggerTypeLabel(row.triggerType) }}
              </span>
              <span
                class="text-muted-foreground max-w-full truncate font-mono"
                :title="formatTriggerRule(row)"
              >
                {{ formatTriggerRule(row) }}
              </span>
              <span
                v-if="
                  row.triggerType !== 'MANUAL' &&
                  (row.effectiveZone || row.zone)
                "
                class="max-w-full truncate font-mono text-[11px]"
                :class="
                  row.zone
                    ? 'text-primary font-medium'
                    : 'text-muted-foreground'
                "
              >
                {{ row.effectiveZone || row.zone }}
                <template v-if="row.zone">
                  ({{ $t('extJobLocal.columns.zoneOverride') }})
                </template>
              </span>
            </div>
          </template>

          <template #status="{ row }">
            <div class="flex flex-col items-center gap-1">
              <Tag
                v-if="row.triggerType === 'MANUAL'"
                color="default"
                :data-testid="`job-local-manual-status-${row.jobName}`"
              >
                {{ $t('extJobLocal.columns.manualOnly') }}
              </Tag>
              <Switch
                v-else
                :checked="row.status === 'RUNNING'"
                checked-children="开"
                :data-testid="`job-local-status-switch-${row.jobName}`"
                :disabled="!canToggleJobStatus(row) || !canUpdate"
                :loading="statusUpdatingIds.has(row.id)"
                un-checked-children="停"
                @change="(checked) => handleToggleStatus(row, Boolean(checked))"
              />
              <Tag
                v-if="isJobRuntimeUnavailable(row.runtimeState)"
                :color="getJobRuntimeStateMeta(row.runtimeState).color"
              >
                {{ getJobRuntimeStateMeta(row.runtimeState).label }}
              </Tag>
            </div>
          </template>

          <template #lastRun="{ row }">
            <div
              v-if="row.lastStatus || row.lastFireTime"
              class="flex w-full min-w-0 flex-col items-center gap-0.5 text-xs"
            >
              <div class="flex items-center justify-center gap-1.5">
                <Tag
                  v-if="row.lastStatus"
                  :color="getJobLogStatusMeta(row.lastStatus).color"
                >
                  {{ getJobLogStatusMeta(row.lastStatus).label }}
                </Tag>
                <span class="text-muted-foreground font-mono tabular-nums">
                  {{ formatDurationMs(row.lastDurationMs) }}
                </span>
              </div>
              <span
                class="text-muted-foreground max-w-full truncate tabular-nums"
              >
                {{ row.lastFireTime || '—' }}
              </span>
            </div>
            <span v-else class="text-muted-foreground text-xs">—</span>
          </template>

          <template #nextExecutionTime="{ row }">
            <span class="text-muted-foreground font-mono text-xs tabular-nums">
              {{ row.nextExecutionTime || '—' }}
            </span>
          </template>

          <template #clusterLock="{ row }">
            <div class="flex flex-col items-center gap-0.5">
              <Tag :color="row.clusterLock ? 'processing' : 'default'">
                {{ row.clusterLock ? '已开启' : '未开启' }}
              </Tag>
              <span v-if="row.executing" class="text-primary text-[11px]">
                执行中
              </span>
            </div>
          </template>

          <template #actions="{ row }">
            <div
              class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Button
                v-access:code="['ext:job-local:trigger']"
                class="px-1"
                :data-testid="`job-local-trigger-btn-${row.jobName}`"
                :disabled="!canTriggerJob(row)"
                size="small"
                type="link"
                @click="openTriggerModal(row)"
              >
                {{ $t('extJobLocal.actions.trigger') }}
              </Button>

              <Button
                v-access:code="['ext:job-local:log']"
                class="px-1"
                :data-testid="`job-local-log-btn-${row.jobName}`"
                size="small"
                type="link"
                @click="openLogsDrawer(row.jobName)"
              >
                {{ $t('extJobLocal.actions.logs') }}
              </Button>

              <Button
                v-access:code="['ext:job-local:update']"
                class="px-1"
                :data-testid="`job-local-edit-btn-${row.jobName}`"
                :disabled="!canEditJob(row)"
                size="small"
                type="link"
                @click="openEditDrawer(row)"
              >
                {{ $t('extJobLocal.actions.edit') }}
              </Button>

              <Tooltip
                v-if="!canDeleteJob(row)"
                :title="$t('extJobLocal.messages.staticLockedDeleteTooltip')"
              >
                <span class="inline-flex">
                  <Button
                    v-access:code="['ext:job-local:delete']"
                    class="px-1"
                    danger
                    :data-testid="`job-local-delete-btn-${row.jobName}`"
                    disabled
                    size="small"
                    type="link"
                  >
                    {{ $t('extJobLocal.actions.delete') }}
                  </Button>
                </span>
              </Tooltip>

              <Button
                v-else
                v-access:code="['ext:job-local:delete']"
                class="px-1"
                danger
                :data-testid="`job-local-delete-btn-${row.jobName}`"
                size="small"
                type="link"
                @click="handleSingleDelete(row)"
              >
                {{ $t('extJobLocal.actions.delete') }}
              </Button>
            </div>
          </template>
        </Grid>
      </div>

      <FormDrawer @saved="handleFormSaved" />
      <TriggerModal @triggered="handleTriggered" />
      <LogDrawer />
    </div>
  </Page>
</template>
