<script lang="ts" setup>
import type {
  ManageTaskPageQuery,
  TaskHandlerMetaVO,
  TaskItemVO,
} from '../api/task';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import { message, Modal, Progress, Tag, TextArea } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import { forceCancelManageTaskApi, getManageTaskPageApi } from '../api/task';
import { useTaskCenter } from '../composables/use-task-center';
import {
  createManageTaskColumns,
  createManageTaskSearchSchema,
} from '../task-center-config';
import {
  formatTaskDuration,
  normalizeManageTaskSearchQuery,
  resolveTaskProgressPercent,
  resolveTaskStatusMeta,
  resolveTaskTypeMeta,
  TASK_CENTER_PERMS,
} from '../task-center-helper';
import TaskDetailDrawer from './task-detail-drawer.vue';

/**
 * 异步任务中心全租户治理视角页签（「全租户任务」）：
 * 仅允许 `ext:task-center:manage` 权限查看全租户脱敏摘要详情与强制取消未决任务，
 * 模板严格物理零产物获取与重跑入口，防止 `@DataScope` 数据越权。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ManageTaskTab' });

const props = withDefaults(
  defineProps<{
    handlers?: TaskHandlerMetaVO[];
  }>(),
  {
    handlers: () => [],
  },
);

const { hasAccessByCodes } = useAccess();
const { refreshRecentTasks } = useTaskCenter();

const detailOpen = ref(false);
const selectedTaskId = ref<null | string>(null);
const forceCancelModalOpen = ref(false);
const forceCancelTarget = ref<null | TaskItemVO>(null);
const forceCancelReason = ref('');
const forceCancelling = ref(false);

const [Grid, gridApi] = useVbenVxeGrid<TaskItemVO, ManageTaskPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createManageTaskSearchSchema(props.handlers),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createManageTaskColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeManageTaskSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getManageTaskPageApi(query as ManageTaskPageQuery);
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

watch(
  () => props.handlers,
  (nextHandlers) => {
    const firstField = createManageTaskSearchSchema(nextHandlers)[0];
    if (firstField) {
      gridApi.formApi?.updateSchema?.([firstField]);
    }
  },
);

function handleOpenDetail(row: TaskItemVO): void {
  selectedTaskId.value = row.id;
  detailOpen.value = true;
}

function handleOpenForceCancel(row: TaskItemVO): void {
  if (!row.canCancel || !hasAccessByCodes([TASK_CENTER_PERMS.MANAGE])) {
    return;
  }
  forceCancelTarget.value = row;
  forceCancelReason.value = '';
  forceCancelModalOpen.value = true;
}

async function handleConfirmForceCancel(): Promise<void> {
  const target = forceCancelTarget.value;
  if (!target || forceCancelling.value) {
    return;
  }
  forceCancelling.value = true;
  try {
    await forceCancelManageTaskApi(target.id, forceCancelReason.value);
    forceCancelModalOpen.value = false;
    message.success('已强制取消该租户任务');
    await Promise.all([refreshRecentTasks(), gridApi.query()]);
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '强制取消任务失败，请刷新后重试'),
    );
  } finally {
    forceCancelling.value = false;
  }
}

async function handleDetailUpdated(): Promise<void> {
  await Promise.all([refreshRecentTasks(), gridApi.query()]);
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="task-center-manage-table">
        <template #taskName="{ row }">
          <div class="flex flex-col gap-0.5 py-1.5 leading-snug">
            <span
              class="text-foreground truncate font-medium"
              :title="row.taskName"
            >
              {{ row.taskName }}
            </span>
            <span
              v-if="row.stageMessage"
              class="text-muted-foreground truncate text-xs"
              :title="row.stageMessage"
            >
              {{ row.stageMessage }}
            </span>
          </div>
        </template>

        <template #taskCode="{ row }">
          <span
            class="text-foreground block truncate font-mono text-xs"
            :title="row.taskCode"
          >
            {{ row.taskCode }}
          </span>
        </template>

        <template #operatorUsername="{ row }">
          <span
            class="text-foreground block truncate font-mono text-xs"
            :title="row.operatorUsername || '--'"
          >
            {{ row.operatorUsername || '--' }}
          </span>
        </template>

        <template #taskType="{ row }">
          <Tag :color="resolveTaskTypeMeta(row.taskType).color">
            {{ resolveTaskTypeMeta(row.taskType).label }}
          </Tag>
        </template>

        <template #progress="{ row }">
          <Progress
            :percent="resolveTaskProgressPercent(row)"
            size="small"
            :status="resolveTaskStatusMeta(row.status).progressStatus"
          />
        </template>

        <template #counts="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.successCount }} / {{ row.failCount }} / {{ row.totalCount }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveTaskStatusMeta(row.status).color">
            {{ resolveTaskStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #duration="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ formatTaskDuration(row.startedAt, row.finishedAt) }}
          </span>
        </template>

        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <button
              class="text-primary hover:text-primary/80 cursor-pointer border-0 bg-transparent px-1 text-xs"
              :data-testid="`task-center-detail-btn-${row.id}`"
              type="button"
              @click="handleOpenDetail(row)"
            >
              详情
            </button>
            <button
              v-if="row.canCancel"
              v-access:code="[TASK_CENTER_PERMS.MANAGE]"
              class="text-destructive hover:text-destructive/80 cursor-pointer border-0 bg-transparent px-1 text-xs"
              :data-testid="`task-center-force-cancel-btn-${row.id}`"
              type="button"
              @click="handleOpenForceCancel(row)"
            >
              强制取消
            </button>
          </div>
        </template>
      </Grid>
    </div>

    <TaskDetailDrawer
      v-model:open="detailOpen"
      scope="manage"
      :task-id="selectedTaskId"
      @updated="handleDetailUpdated"
    />

    <Modal
      v-model:open="forceCancelModalOpen"
      cancel-text="返回"
      :confirm-loading="forceCancelling"
      destroy-on-hidden
      :ok-button-props="{ danger: true }"
      ok-text="确认强制取消"
      title="强制取消租户任务"
      @ok="handleConfirmForceCancel"
    >
      <div
        class="flex flex-col gap-2 py-2"
        data-testid="task-center-force-cancel-modal"
      >
        <div class="text-muted-foreground text-xs">
          确认强制中止「{{
            forceCancelTarget?.operatorUsername || '--'
          }}」提交的【{{
            forceCancelTarget?.taskName || '--'
          }}】吗？可选填写取消原因写入审计摘要：
        </div>
        <TextArea
          v-model:value="forceCancelReason"
          data-testid="task-center-force-cancel-reason"
          :maxlength="200"
          placeholder="请输入强制取消原因（可选）"
          :rows="3"
          show-count
        />
      </div>
    </Modal>
  </div>
</template>
