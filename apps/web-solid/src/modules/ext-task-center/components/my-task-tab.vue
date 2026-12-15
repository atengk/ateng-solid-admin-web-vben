<script lang="ts" setup>
import type {
  MyTaskPageQuery,
  TaskCreateVO,
  TaskHandlerMetaVO,
  TaskItemVO,
} from '../api/task';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

import { message, Modal, Progress, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import { cancelMyTaskApi, getMyTaskPageApi, rerunMyTaskApi } from '../api/task';
import { useTaskCenter } from '../composables/use-task-center';
import {
  createMyTaskColumns,
  createMyTaskSearchSchema,
} from '../task-center-config';
import {
  downloadTaskArtifactSafely,
  formatTaskDuration,
  normalizeMyTaskSearchQuery,
  resolveTaskProgressPercent,
  resolveTaskStatusMeta,
  resolveTaskTypeMeta,
} from '../task-center-helper';
import TaskDetailDrawer from './task-detail-drawer.vue';

/**
 * 异步任务中心个人视角页签（「我的任务」）：
 * 仅查询当前工作租户下登录人本人发起的异步任务，支持详情查看、未决取消、5 分钟预签名直链下载与只读任务不可变重跑。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'MyTaskTab' });

const props = withDefaults(
  defineProps<{
    handlers?: TaskHandlerMetaVO[];
  }>(),
  {
    handlers: () => [],
  },
);

const { attachTask, refreshRecentTasks } = useTaskCenter();

const detailOpen = ref(false);
const selectedTaskId = ref<null | string>(null);

const [Grid, gridApi] = useVbenVxeGrid<TaskItemVO, MyTaskPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createMyTaskSearchSchema(props.handlers),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMyTaskColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeMyTaskSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getMyTaskPageApi(query as MyTaskPageQuery);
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
    const firstField = createMyTaskSearchSchema(nextHandlers)[0];
    if (firstField) {
      gridApi.formApi?.updateSchema?.([firstField]);
    }
  },
);

function handleOpenDetail(row: TaskItemVO): void {
  selectedTaskId.value = row.id;
  detailOpen.value = true;
}

async function handleDownload(row: TaskItemVO): Promise<void> {
  if (!row.canDownload) {
    return;
  }
  try {
    await downloadTaskArtifactSafely(row.id);
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '产物文件已过期或暂无权下载'),
    );
  }
}

function handleCancel(row: TaskItemVO): void {
  if (!row.canCancel) {
    return;
  }
  Modal.confirm({
    cancelText: '返回',
    content: `确认取消任务【${row.taskName}】吗？取消后已提交批次不回滚，未完成部分将安全中断。`,
    okButtonProps: { danger: true },
    okText: '确认取消',
    onOk: async () => {
      try {
        await cancelMyTaskApi(row.id);
        message.success('已发起任务取消请求');
        await Promise.all([refreshRecentTasks(), gridApi.query()]);
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '取消任务失败，请刷新后重试'),
        );
      }
    },
    title: '取消任务确认',
  });
}

function handleRerun(row: TaskItemVO): void {
  if (!row.canRerun) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认基于【${row.taskName}】的原始参数新建一条独立重跑任务吗？原任务历史台账保持只读留痕。`,
    okText: '确认重跑',
    onOk: async () => {
      try {
        const created = await rerunMyTaskApi(row.id);
        message.success(created.message || '已提交重跑任务');
        await Promise.all([attachTask(created.taskId), gridApi.query()]);
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '重跑任务失败，请稍后重试'),
        );
      }
    },
    title: '不可变重跑确认',
  });
}

async function handleDetailUpdated(): Promise<void> {
  await Promise.all([refreshRecentTasks(), gridApi.query()]);
}

function handleDetailRerun(_created: TaskCreateVO): void {
  void gridApi.query();
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="task-center-my-table">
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
              v-if="row.canDownload"
              class="text-primary hover:text-primary/80 cursor-pointer border-0 bg-transparent px-1 text-xs"
              :data-testid="`task-center-download-btn-${row.id}`"
              type="button"
              @click="handleDownload(row)"
            >
              下载
            </button>
            <button
              v-if="row.canRerun"
              class="text-primary hover:text-primary/80 cursor-pointer border-0 bg-transparent px-1 text-xs"
              :data-testid="`task-center-rerun-btn-${row.id}`"
              type="button"
              @click="handleRerun(row)"
            >
              重跑
            </button>
            <button
              v-if="row.canCancel"
              class="text-destructive hover:text-destructive/80 cursor-pointer border-0 bg-transparent px-1 text-xs"
              :data-testid="`task-center-cancel-btn-${row.id}`"
              type="button"
              @click="handleCancel(row)"
            >
              取消
            </button>
          </div>
        </template>
      </Grid>
    </div>

    <TaskDetailDrawer
      v-model:open="detailOpen"
      scope="my"
      :task-id="selectedTaskId"
      @rerun="handleDetailRerun"
      @updated="handleDetailUpdated"
    />
  </div>
</template>
