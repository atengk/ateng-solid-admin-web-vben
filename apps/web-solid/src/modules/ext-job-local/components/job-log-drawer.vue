<script lang="ts" setup>
import type { Dayjs } from 'dayjs';

import type {
  JobLogPageQuery,
  JobLogStatus,
  JobLogTriggerType,
  JobLogVO,
} from '../api/job-local';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Button,
  DateRangePicker,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Tag,
} from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';
import { useAuthStore } from '#/store';

import { cleanJobLogsApi, getJobLogPageApi } from '../api/job-local';
import { createJobLogColumns } from '../ext-job-local-config';
import {
  buildLogTimePresets,
  formatDurationMs,
  getJobLogStatusMeta,
  getJobLogTriggerTypeMeta,
  MAX_RETAIN_DAYS,
  MIN_RETAIN_DAYS,
  normalizeJobLogSearchQuery,
} from '../job-local-helper';
import JobLogDetailModal from './job-log-detail-modal.vue';

/**
 * 定时任务执行历史日志抽屉（`880px`）：
 * 支持指定任务或全平台执行流水多维检索、点击行下钻详情及有界天数（1~365）历史日志清理。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'JobLogDrawer' });

export interface JobLogDrawerData {
  jobName?: string;
}

const LOG_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: JobLogStatus;
}> = [
  { label: '执行成功', value: 'SUCCESS' },
  { label: '部分成功', value: 'PARTIAL_SUCCESS' },
  { label: '执行失败', value: 'FAILED' },
  { label: '执行超时', value: 'TIMEOUT' },
  { label: '并发丢弃', value: 'DISCARDED' },
  { label: '抢锁跳过', value: 'SKIPPED_CLUSTER_LOCKED' },
  { label: '锁异常', value: 'CLUSTER_LOCK_ERROR' },
];

const LOG_TRIGGER_OPTIONS: ReadonlyArray<{
  label: string;
  value: JobLogTriggerType;
}> = [
  { label: 'Cron 调度', value: 'CRON' },
  { label: '固定速率', value: 'FIXED_RATE' },
  { label: '固定延迟', value: 'FIXED_DELAY' },
  { label: '手动触发', value: 'MANUAL' },
];

const { hasAccessByCodes } = useAccess();
const authStore = useAuthStore();
const tenantEnabled = computed(() => authStore.tenantEnabled);
const canDeleteLogs = computed(() =>
  hasAccessByCodes(['ext:job-local:delete']),
);

const cleanModalOpen = ref(false);
const cleanLoading = ref(false);
const retainDays = ref(30);
let queriedForCurrentOpen = false;

const filters = reactive<{
  executionTenantId: string;
  fireTimeRange: [Dayjs | string, Dayjs | string] | undefined;
  jobName: string;
  nodeId: string;
  status: JobLogStatus | undefined;
  traceId: string;
  triggerType: JobLogTriggerType | undefined;
}>({
  executionTenantId: '',
  fireTimeRange: undefined,
  jobName: '',
  nodeId: '',
  status: undefined,
  traceId: '',
  triggerType: undefined,
});

const [DetailModal, detailModalApi] = useVbenModal({
  connectedComponent: JobLogDetailModal,
});

function openDetail(row: JobLogVO): void {
  detailModalApi.setData({ logId: row.id }).open();
}

function handleRowClick(params: unknown): void {
  const row = (params as { row?: JobLogVO })?.row;
  if (row?.id) {
    openDetail(row);
  }
}

const [Grid, gridApi] = useVbenVxeGrid<JobLogVO, JobLogPageQuery>({
  gridEvents: {
    cellClick: handleRowClick,
  },
  gridOptions: {
    columns: createJobLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (params: VxeProxyQueryParams) => {
          queriedForCurrentOpen = true;
          const normalized = normalizeJobLogSearchQuery({
            executionTenantId: tenantEnabled.value
              ? filters.executionTenantId
              : undefined,
            fireTimeRange: filters.fireTimeRange,
            jobName: filters.jobName,
            nodeId: filters.nodeId,
            status: filters.status,
            traceId: filters.traceId,
            triggerType: filters.triggerType,
          });
          const query = buildPageQuery(
            params,
            normalized as Record<string, unknown>,
          );
          const page = await getJobLogPageApi(query as JobLogPageQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      enabled: false,
    },
  },
});

const [Drawer, drawerApi] = useVbenDrawer<JobLogDrawerData>({
  cancelText: $t('extJobLocal.actions.close'),
  class: 'w-[920px] max-w-[92vw]',
  contentClass: 'flex flex-col overflow-hidden',
  destroyOnClose: true,
  onClosed: () => {
    cleanModalOpen.value = false;
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = drawerApi.getData() as JobLogDrawerData | undefined;
    filters.jobName = data?.jobName?.trim() ?? '';
    filters.status = undefined;
    filters.triggerType = undefined;
    filters.traceId = '';
    filters.nodeId = '';
    filters.executionTenantId = '';
    filters.fireTimeRange = undefined;
    queriedForCurrentOpen = false;
  },
  onOpened: () => {
    void gridApi.grid?.recalculate?.(true);
    // 兜底：若复用缓存 DOM 未重新触发 Grid mount，则于打开过渡完成后补查
    if (!queriedForCurrentOpen) {
      void gridApi.query();
    }
  },
  showConfirmButton: false,
  title: $t('extJobLocal.logDrawer.title'),
});

function handleQuery(): void {
  void gridApi.query();
}

function handleReset(): void {
  filters.jobName = '';
  filters.status = undefined;
  filters.triggerType = undefined;
  filters.traceId = '';
  filters.nodeId = '';
  filters.executionTenantId = '';
  filters.fireTimeRange = undefined;
  void gridApi.query();
}

function clearJobNameFilter(): void {
  filters.jobName = '';
  void gridApi.query();
}

function openCleanModal(): void {
  retainDays.value = 30;
  cleanModalOpen.value = true;
}

async function handleConfirmClean(): Promise<void> {
  const days = Math.round(Number(retainDays.value));
  if (
    !Number.isFinite(days) ||
    days < MIN_RETAIN_DAYS ||
    days > MAX_RETAIN_DAYS
  ) {
    message.warning(
      `保留天数必须在 ${MIN_RETAIN_DAYS} ~ ${MAX_RETAIN_DAYS} 天之间`,
    );
    return;
  }

  cleanLoading.value = true;
  try {
    const result = await cleanJobLogsApi(days);
    cleanModalOpen.value = false;
    const baseText = $t('extJobLocal.logDrawer.cleanSuccess', {
      count: result.deletedCount,
    });
    const suffix = result.batchLimitReached
      ? $t('extJobLocal.logDrawer.cleanSuccessBatchHint')
      : '';
    message.success(`${baseText}${suffix}`);
    await gridApi.query();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '清理历史日志失败'));
  } finally {
    cleanLoading.value = false;
  }
}
</script>

<template>
  <Drawer>
    <div
      class="flex h-full min-h-0 flex-col gap-3"
      data-testid="job-local-log-drawer"
    >
      <div
        class="border-border bg-muted/40 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <template v-if="filters.jobName">
            <span class="text-muted-foreground">
              {{ $t('extJobLocal.logDrawer.jobNameFilter') }}：
            </span>
            <Tag color="blue">{{ filters.jobName }}</Tag>
            <Button size="small" type="link" @click="clearJobNameFilter">
              {{ $t('extJobLocal.logDrawer.clearJobFilter') }}
            </Button>
          </template>
          <span v-else class="text-muted-foreground">
            {{ $t('extJobLocal.logDrawer.allJobsScope') }}
          </span>
        </div>

        <Button
          v-if="canDeleteLogs"
          danger
          data-testid="job-local-log-clean-btn"
          size="small"
          @click="openCleanModal"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:delete" />
          </template>
          {{ $t('extJobLocal.logDrawer.cleanBtn') }}
        </Button>
      </div>

      <div class="grid shrink-0 grid-cols-1 gap-2.5 md:grid-cols-3">
        <Input
          v-model:value="filters.jobName"
          allow-clear
          :placeholder="$t('extJobLocal.logDrawer.jobNamePlaceholder')"
          @press-enter="handleQuery"
        />
        <Select
          v-model:value="filters.status"
          allow-clear
          :options="LOG_STATUS_OPTIONS as any"
          :placeholder="$t('extJobLocal.logDrawer.statusPlaceholder')"
        />
        <Select
          v-model:value="filters.triggerType"
          allow-clear
          :options="LOG_TRIGGER_OPTIONS as any"
          :placeholder="$t('extJobLocal.logDrawer.triggerTypePlaceholder')"
        />
        <Input
          v-model:value="filters.traceId"
          allow-clear
          :placeholder="$t('extJobLocal.logDrawer.traceIdPlaceholder')"
          @press-enter="handleQuery"
        />
        <Input
          v-model:value="filters.nodeId"
          allow-clear
          data-testid="job-local-log-node-input"
          :placeholder="$t('extJobLocal.logDrawer.nodeIdPlaceholder')"
          @press-enter="handleQuery"
        />
        <Input
          v-if="tenantEnabled"
          v-model:value="filters.executionTenantId"
          allow-clear
          data-testid="job-local-log-tenant-input"
          :placeholder="
            $t('extJobLocal.logDrawer.executionTenantIdPlaceholder')
          "
          @press-enter="handleQuery"
        />
      </div>

      <div class="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <DateRangePicker
          v-model:value="filters.fireTimeRange as any"
          allow-clear
          class="w-full md:w-[400px]"
          format="YYYY-MM-DD HH:mm:ss"
          :placeholder="[
            $t('extJobLocal.logDrawer.fireTimePlaceholderStart'),
            $t('extJobLocal.logDrawer.fireTimePlaceholderEnd'),
          ]"
          :presets="buildLogTimePresets()"
          show-time
          value-format="YYYY-MM-DD HH:mm:ss"
        />
        <div class="flex items-center gap-2">
          <Button type="primary" @click="handleQuery">
            {{ $t('extJobLocal.actions.query') }}
          </Button>
          <Button @click="handleReset">
            {{ $t('extJobLocal.actions.reset') }}
          </Button>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <Grid data-testid="job-local-log-table">
          <template #status="{ row }">
            <Tag :color="getJobLogStatusMeta(row.status).color">
              {{ getJobLogStatusMeta(row.status).label }}
            </Tag>
          </template>

          <template #triggerType="{ row }">
            <Tag :color="getJobLogTriggerTypeMeta(row.triggerType).color">
              {{ getJobLogTriggerTypeMeta(row.triggerType).label }}
            </Tag>
          </template>

          <template #fireTime="{ row }">
            <span class="font-mono text-xs tabular-nums">
              {{ row.fireTime || '—' }}
            </span>
          </template>

          <template #durationMs="{ row }">
            <span class="font-mono text-xs tabular-nums">
              {{ formatDurationMs(row.durationMs) }}
            </span>
          </template>

          <template #nodeId="{ row }">
            <div class="flex flex-col gap-0.5 text-left text-xs">
              <span class="truncate font-mono" :title="row.nodeId || ''">
                {{ row.nodeId || '—' }}
              </span>
              <span
                v-if="row.executionTenantId"
                class="text-muted-foreground truncate font-mono text-[11px]"
              >
                {{ row.executionTenantId }}
              </span>
            </div>
          </template>

          <template #actions="{ row }">
            <Button
              :data-testid="`job-local-log-detail-btn-${row.id}`"
              size="small"
              type="link"
              @click.stop="openDetail(row)"
            >
              {{ $t('extJobLocal.actions.detail') }}
            </Button>
          </template>
        </Grid>
      </div>
    </div>

    <Modal
      v-model:open="cleanModalOpen"
      :cancel-text="$t('extJobLocal.actions.close')"
      :confirm-loading="cleanLoading"
      :ok-text="$t('extJobLocal.logDrawer.cleanConfirmOk')"
      :title="$t('extJobLocal.logDrawer.cleanTitle')"
      @ok="handleConfirmClean"
    >
      <div class="flex flex-col gap-3 py-2">
        <label class="text-foreground text-xs font-medium">
          {{ $t('extJobLocal.logDrawer.cleanDaysLabel') }}
        </label>
        <InputNumber
          v-model:value="retainDays"
          class="w-full"
          data-testid="job-local-log-clean-days-input"
          :max="MAX_RETAIN_DAYS"
          :min="MIN_RETAIN_DAYS"
          :precision="0"
        />
      </div>
    </Modal>

    <DetailModal />
  </Drawer>
</template>
