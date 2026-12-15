<script lang="ts" setup>
import type { SolidSlotContext } from '#/extensions';

import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Badge, Button, Empty, Progress, Skeleton, Tag } from 'antdv-next';

import { useTaskCenter } from '../composables/use-task-center';
import {
  isTaskActiveStatus,
  resolveTaskProgressPercent,
  resolveTaskStatusMeta,
  resolveTaskTypeMeta,
  TASK_CENTER_PERMS,
} from '../task-center-helper';
import TaskDetailDrawer from './task-detail-drawer.vue';

/**
 * 顶栏 `header-right` 异步任务中心插槽触发按钮（`order: 15`）与轻量抽屉：
 * 订阅模块级租户隔离队列与活跃计数，点击可随时取消、直链下载或进入 `/ext/task-center`。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'TaskCenterDrawerSlot' });

defineProps<{
  activeTenantId?: string;
  context?: SolidSlotContext;
}>();

const router = useRouter();
const { hasAccessByCodes } = useAccess();
const {
  cancelTask,
  downloadTask,
  drawerOpen,
  recentItems,
  recentLoading,
  refreshRecentTasks,
  runningCount,
  setDrawerOpen,
} = useTaskCenter();

const detailOpen = ref(false);
const selectedTaskId = ref<null | string>(null);

const canEnterConsole = computed(() =>
  hasAccessByCodes([TASK_CENTER_PERMS.LIST]),
);
const triggerAriaLabel = computed(() =>
  runningCount.value > 0
    ? `异步任务中心，当前有 ${runningCount.value} 个进行中任务`
    : '异步任务中心',
);

const [Drawer, drawerApi] = useVbenDrawer({
  class: 'w-[440px]',
  destroyOnClose: true,
  footer: true,
  onOpenChange: (isOpen) => {
    setDrawerOpen(isOpen);
    if (isOpen) {
      void refreshRecentTasks();
    }
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '异步任务中心',
});

watch(drawerOpen, (isOpen) => {
  if (isOpen) {
    drawerApi.open();
  } else {
    void drawerApi.close();
  }
});

onMounted(async () => {
  if (drawerOpen.value) {
    await nextTick();
    if (drawerOpen.value) {
      drawerApi.open();
    }
  }
});

function handleTriggerClick(): void {
  setDrawerOpen(true);
}

function handleOpenDetail(taskId: string): void {
  selectedTaskId.value = taskId;
  detailOpen.value = true;
}

async function handleEnterConsole(): Promise<void> {
  if (!canEnterConsole.value) {
    return;
  }
  await drawerApi.close();
  await router.push('/ext/task-center');
}
</script>

<template>
  <div class="inline-flex items-center">
    <Button
      :aria-label="triggerAriaLabel"
      class="flex h-8 w-8 items-center justify-center rounded-md p-0"
      data-testid="task-center-header-trigger"
      title="异步任务中心"
      type="text"
      @click="handleTriggerClick"
    >
      <Badge
        :count="runningCount"
        data-testid="task-center-header-badge"
        :overflow-count="99"
        size="small"
      >
        <IconifyIcon class="size-4" icon="ep:takeaway-box" />
      </Badge>
    </Button>

    <Drawer>
      <template #extra>
        <Button
          :loading="recentLoading"
          size="small"
          type="link"
          @click="refreshRecentTasks"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:refresh" />
          </template>
          刷新
        </Button>
      </template>

      <div class="flex flex-col gap-2.5" data-testid="task-center-drawer">
        <Skeleton
          v-if="recentLoading && recentItems.length === 0"
          active
          :paragraph="{ rows: 5 }"
        />

        <Empty
          v-else-if="recentItems.length === 0"
          description="当前工作租户下暂无近期异步任务"
        />

        <div
          v-for="item in recentItems"
          v-else
          :key="item.id"
          class="border-border bg-card flex flex-col gap-2 rounded-md border px-3 py-2.5 transition-colors"
          :class="{
            'border-primary/40 bg-primary/5': isTaskActiveStatus(item.status),
          }"
          :data-testid="`task-center-drawer-item-${item.id}`"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <Tag :color="resolveTaskTypeMeta(item.taskType).color">
                  {{ resolveTaskTypeMeta(item.taskType).label }}
                </Tag>
                <Tag :color="resolveTaskStatusMeta(item.status).color">
                  {{ resolveTaskStatusMeta(item.status).label }}
                </Tag>
                <span class="text-foreground truncate text-sm font-medium">
                  {{ item.taskName }}
                </span>
              </div>
            </div>
            <span class="text-muted-foreground shrink-0 text-xs tabular-nums">
              {{ item.createTime }}
            </span>
          </div>

          <Progress
            :percent="resolveTaskProgressPercent(item)"
            size="small"
            :status="resolveTaskStatusMeta(item.status).progressStatus"
          />

          <div
            v-if="item.stageMessage"
            class="text-muted-foreground truncate text-xs"
          >
            {{ item.stageMessage }}
          </div>

          <div class="flex items-center justify-between gap-2 pt-0.5">
            <span class="text-muted-foreground text-xs tabular-nums">
              成功 {{ item.successCount }} · 失败 {{ item.failCount }} / 总
              {{ item.totalCount }}
            </span>
            <div class="flex shrink-0 items-center gap-1">
              <Button
                class="px-1"
                size="small"
                type="link"
                @click="handleOpenDetail(item.id)"
              >
                详情
              </Button>
              <Button
                v-if="item.canDownload"
                class="px-1"
                size="small"
                type="link"
                @click="downloadTask(item.id)"
              >
                下载
              </Button>
              <Button
                v-if="item.canCancel"
                class="px-1"
                danger
                size="small"
                type="link"
                @click="cancelTask(item.id)"
              >
                取消
              </Button>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-2">
          <span class="text-muted-foreground text-xs">
            仅展示本人当前工作租户近期任务
          </span>
          <Button
            v-if="canEnterConsole"
            data-testid="task-center-drawer-enter-btn"
            type="primary"
            @click="handleEnterConsole"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:right" />
            </template>
            进入任务中心
          </Button>
        </div>
      </template>
    </Drawer>

    <TaskDetailDrawer
      v-model:open="detailOpen"
      scope="my"
      :task-id="selectedTaskId"
      @updated="refreshRecentTasks"
    />
  </div>
</template>
