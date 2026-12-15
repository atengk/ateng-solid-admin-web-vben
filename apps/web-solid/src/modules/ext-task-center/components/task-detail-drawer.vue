<script lang="ts" setup>
import type { TaskCreateVO, TaskDetailVO } from '../api/task';

import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Modal,
  Progress,
  Skeleton,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { ExcelFeedbackModal } from '#/components';

import {
  cancelMyTaskApi,
  forceCancelManageTaskApi,
  getManageTaskDetailApi,
  getMyTaskDetailApi,
  rerunMyTaskApi,
} from '../api/task';
import { useTaskCenter } from '../composables/use-task-center';
import {
  buildTaskFeedbackImportResult,
  downloadTaskArtifactSafely,
  formatParamsDisplayEntries,
  formatTaskBytes,
  formatTaskDuration,
  resolveTaskCommitModeLabel,
  resolveTaskProgressPercent,
  resolveTaskStatusMeta,
  resolveTaskTypeMeta,
  TASK_CENTER_PERMS,
} from '../task-center-helper';

/**
 * 异步任务详情抽屉：
 * 严格隔离个人自服务视角（`scope='my'`）与全租户治理视角（`scope='manage'`），
 * 管理视角物理不渲染下载与重跑操作；支持接入公共 `ExcelFeedbackModal` 展示截断纠错引导及直链下载。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'TaskDetailDrawer' });

const props = withDefaults(
  defineProps<{
    scope?: 'manage' | 'my';
    taskId?: null | string;
  }>(),
  {
    scope: 'my',
    taskId: null,
  },
);

const emit = defineEmits<{
  rerun: [created: TaskCreateVO];
  updated: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const { hasAccessByCodes } = useAccess();
const { attachTask, refreshRecentTasks } = useTaskCenter();

const detail = ref<null | TaskDetailVO>(null);
const loading = ref(false);
const errorText = ref('');
const actionLoading = ref(false);
const feedbackOpen = ref(false);
const forceCancelModalOpen = ref(false);
const forceCancelReason = ref('');

let loadSeq = 0;

const isMyScope = computed(() => props.scope === 'my');
const canManageForceCancel = computed(
  () => !isMyScope.value && hasAccessByCodes([TASK_CENTER_PERMS.MANAGE]),
);
const statusMeta = computed(() => resolveTaskStatusMeta(detail.value?.status));
const typeMeta = computed(() => resolveTaskTypeMeta(detail.value?.taskType));
const progressPercent = computed(() =>
  detail.value ? resolveTaskProgressPercent(detail.value) : 0,
);
const paramEntries = computed(() =>
  formatParamsDisplayEntries(detail.value?.paramsDisplay),
);
const previewErrorsCount = computed(
  () => detail.value?.resultSummary?.previewErrors?.length ?? 0,
);
const feedbackResult = computed(() =>
  detail.value ? buildTaskFeedbackImportResult(detail.value) : null,
);

function resetState(): void {
  loadSeq += 1;
  detail.value = null;
  loading.value = false;
  errorText.value = '';
  feedbackOpen.value = false;
  forceCancelModalOpen.value = false;
  forceCancelReason.value = '';
}

async function loadDetail(targetId: string): Promise<void> {
  const cleanId = targetId.trim();
  if (!cleanId) {
    errorText.value = '缺少任务主键，无法加载任务详情';
    return;
  }
  const currentSeq = loadSeq;
  loading.value = true;
  errorText.value = '';
  try {
    const loaded = isMyScope.value
      ? await getMyTaskDetailApi(cleanId)
      : await getManageTaskDetailApi(cleanId);
    if (currentSeq !== loadSeq) {
      return;
    }
    detail.value = loaded;
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    errorText.value = resolveContextualErrorMessage(
      error,
      '加载任务详情失败，请确认任务归属及当前工作租户权限',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer({
  cancelText: '关闭',
  class: 'w-[640px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (open.value !== isOpen) {
      open.value = isOpen;
    }
    if (isOpen && props.taskId) {
      void loadDetail(props.taskId);
    }
  },
  showConfirmButton: false,
  title: '异步任务详情',
});

watch(open, (isOpen) => {
  if (isOpen) {
    drawerApi.open();
  } else {
    void drawerApi.close();
  }
});

watch(
  () => [props.taskId, props.scope] as const,
  ([nextTaskId]) => {
    if (open.value && nextTaskId) {
      loadSeq += 1;
      void loadDetail(nextTaskId);
    }
  },
);

onMounted(async () => {
  if (open.value) {
    await nextTick();
    if (open.value) {
      drawerApi.open();
    }
  }
});

async function handleDownloadArtifact(): Promise<void> {
  if (!isMyScope.value || !detail.value || !detail.value.canDownload) {
    return;
  }
  actionLoading.value = true;
  try {
    await downloadTaskArtifactSafely(detail.value.id);
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '产物文件已过期或暂无权下载'),
    );
  } finally {
    actionLoading.value = false;
  }
}

async function handleDownloadFromFeedback(): Promise<void> {
  if (!isMyScope.value || !detail.value) {
    return;
  }
  await downloadTaskArtifactSafely(detail.value.id);
}

function handleCancelMyTask(): void {
  if (!isMyScope.value || !detail.value || !detail.value.canCancel) {
    return;
  }
  const target = detail.value;
  Modal.confirm({
    cancelText: '返回',
    content: `确认取消任务【${target.taskName}】吗？取消后已提交批次不回滚，未完成部分将安全中断。`,
    okButtonProps: { danger: true },
    okText: '确认取消',
    onOk: async () => {
      actionLoading.value = true;
      try {
        await cancelMyTaskApi(target.id);
        message.success('已发起任务取消请求');
        await refreshRecentTasks();
        await loadDetail(target.id);
        emit('updated');
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '取消任务失败，请刷新后重试'),
        );
      } finally {
        actionLoading.value = false;
      }
    },
    title: '取消任务确认',
  });
}

function openForceCancelModal(): void {
  if (!canManageForceCancel.value || !detail.value?.canCancel) {
    return;
  }
  forceCancelReason.value = '';
  forceCancelModalOpen.value = true;
}

async function handleConfirmForceCancel(): Promise<void> {
  if (!canManageForceCancel.value || !detail.value?.canCancel) {
    return;
  }
  const targetId = detail.value.id;
  actionLoading.value = true;
  try {
    await forceCancelManageTaskApi(targetId, forceCancelReason.value);
    forceCancelModalOpen.value = false;
    message.success('已强制取消该任务');
    await refreshRecentTasks();
    await loadDetail(targetId);
    emit('updated');
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '强制取消任务失败，请刷新后重试'),
    );
  } finally {
    actionLoading.value = false;
  }
}

function handleRerunMyTask(): void {
  if (!isMyScope.value || !detail.value || !detail.value.canRerun) {
    return;
  }
  const target = detail.value;
  Modal.confirm({
    cancelText: '取消',
    content: `确认基于任务【${target.taskName}】的原始参数新建一条独立重跑任务记录吗？原任务台账保持不可变留痕。`,
    okText: '确认重跑',
    onOk: async () => {
      actionLoading.value = true;
      try {
        const created = await rerunMyTaskApi(target.id);
        message.success(created.message || '已提交重跑任务');
        await attachTask(created.taskId);
        emit('rerun', created);
        emit('updated');
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '重跑任务失败，请稍后重试'),
        );
      } finally {
        actionLoading.value = false;
      }
    },
    title: '不可变重跑确认',
  });
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="task-center-detail-drawer">
      <Alert
        v-if="errorText"
        role="alert"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

      <template v-else-if="detail">
        <div class="border-border bg-muted/40 rounded-md border p-3">
          <div class="mb-2 flex items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <Tag :color="typeMeta.color">{{ typeMeta.label }}</Tag>
              <Tag :color="statusMeta.color">{{ statusMeta.label }}</Tag>
              <span class="text-foreground font-medium">
                {{ detail.taskName }}
              </span>
            </div>
            <span class="text-muted-foreground font-mono text-xs">
              {{ detail.id }}
            </span>
          </div>
          <Progress
            :percent="progressPercent"
            size="small"
            :status="statusMeta.progressStatus"
          />
          <div
            v-if="detail.stageMessage"
            class="text-muted-foreground mt-1.5 text-xs"
          >
            {{ detail.stageMessage }}
          </div>
        </div>

        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="任务编码">
            <span class="font-mono text-xs">{{ detail.taskCode }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="提交策略">
            <span class="text-xs">
              {{ resolveTaskCommitModeLabel(detail.commitMode) }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="提交人账号">
            <span class="font-mono text-xs">
              {{ detail.operatorUsername || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="执行耗时">
            <span class="text-xs tabular-nums">
              {{ formatTaskDuration(detail.startedAt, detail.finishedAt) }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="总数 / 已处理">
            <span class="text-xs tabular-nums">
              {{ detail.processedCount }} / {{ detail.totalCount }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="成功 / 失败">
            <span class="text-xs tabular-nums">
              成功 {{ detail.successCount }} · 失败 {{ detail.failCount }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem v-if="detail.sourceFilename" label="源文件">
            <span class="text-xs">
              {{ detail.sourceFilename }}
              ({{ formatTaskBytes(detail.sourceFileSize) }})
            </span>
          </DescriptionsItem>
          <DescriptionsItem v-if="detail.hasArtifact" label="产物状态">
            <span class="text-xs">
              {{
                detail.artifactCleaned
                  ? '已超过保留期并清理'
                  : `${detail.artifactFilename || '产物文件'} (${formatTaskBytes(detail.artifactFileSize)})`
              }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="创建时间">
            <span class="text-xs tabular-nums">{{ detail.createTime }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="完成时间">
            <span class="text-xs tabular-nums">
              {{ detail.finishedAt || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem
            v-if="detail.rerunFromTaskId"
            label="重跑来源 ID"
            :span="2"
          >
            <span class="font-mono text-xs">{{ detail.rerunFromTaskId }}</span>
          </DescriptionsItem>
        </Descriptions>

        <Alert
          v-if="detail.errorMessage"
          role="alert"
          show-icon
          :title="
            detail.errorCode ? `执行异常 [${detail.errorCode}]` : '执行异常摘要'
          "
          type="error"
          variant="outlined"
        >
          <template #description>
            <pre
              class="m-0 whitespace-pre-wrap break-words font-sans text-xs"
              >{{ detail.errorMessage }}</pre>
          </template>
        </Alert>

        <div
          v-if="paramEntries.length > 0"
          class="border-border bg-muted/30 rounded-md border p-3"
        >
          <div class="text-muted-foreground mb-2 text-xs font-medium">
            脱敏参数摘要
          </div>
          <div class="flex flex-wrap gap-2">
            <Tag v-for="entry in paramEntries" :key="entry.key" color="default">
              {{ entry.key }}: {{ entry.value }}
            </Tag>
          </div>
        </div>

        <div
          v-if="previewErrorsCount > 0"
          class="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5"
        >
          <span class="text-muted-foreground text-xs">
            存在 {{ detail.failCount }} 条失败校验明细（当前缓存预览前
            {{ previewErrorsCount }} 条）
          </span>
          <Button
            data-testid="task-center-detail-feedback-btn"
            size="small"
            type="primary"
            @click="feedbackOpen = true"
          >
            查看纠错明细 ({{ detail.failCount }})
          </Button>
        </div>
      </template>
    </div>

    <template v-if="detail" #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <template v-if="isMyScope">
          <Button
            v-if="detail.canCancel"
            danger
            :loading="actionLoading"
            @click="handleCancelMyTask"
          >
            取消任务
          </Button>
          <Button
            v-if="detail.canDownload"
            :loading="actionLoading"
            type="primary"
            @click="handleDownloadArtifact"
          >
            下载产物
          </Button>
          <Button
            v-if="detail.canRerun"
            :loading="actionLoading"
            @click="handleRerunMyTask"
          >
            重跑任务
          </Button>
        </template>
        <Button
          v-else-if="canManageForceCancel && detail.canCancel"
          danger
          :loading="actionLoading"
          @click="openForceCancelModal"
        >
          强制取消
        </Button>
        <Button @click="() => drawerApi.close()">关闭</Button>
      </div>
    </template>
  </Drawer>

  <ExcelFeedbackModal
    v-model:open="feedbackOpen"
    :commit-mode="detail?.commitMode"
    :direct-download-action="
      isMyScope && detail?.canDownload ? handleDownloadFromFeedback : undefined
    "
    download-button-text="下载纠错清单 Excel"
    :result="feedbackResult"
    test-id="task-center-feedback-modal"
    :total-fail-count="detail?.failCount"
  />

  <Modal
    v-model:open="forceCancelModalOpen"
    cancel-text="返回"
    :confirm-loading="actionLoading"
    :ok-button-props="{ danger: true }"
    ok-text="确认强制取消"
    title="强制取消租户任务"
    @ok="handleConfirmForceCancel"
  >
    <div class="flex flex-col gap-2 py-2">
      <div class="text-muted-foreground text-xs">
        请输入强制取消原因（可选），该说明将写入任务异常摘要以供提交人追溯：
      </div>
      <TextArea
        v-model:value="forceCancelReason"
        :maxlength="200"
        placeholder="例如：长时间排队或资源调度需要人工介入中止"
        :rows="3"
        show-count
      />
    </div>
  </Modal>
</template>
