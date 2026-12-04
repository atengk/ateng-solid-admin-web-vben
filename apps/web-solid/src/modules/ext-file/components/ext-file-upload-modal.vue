<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { FileAccessLevel } from '../api/file';
import type {
  ExtFileUploadTask,
  UploadTaskStatus,
} from '../composables/use-ext-file-upload';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Modal as AntModal,
  Button,
  Input,
  Progress,
  Select,
  Tag,
  UploadDragger,
} from 'antdv-next';

import { $t } from '#/locales';

import { useExtFileUpload } from '../composables/use-ext-file-upload';
import { formatFileSize } from '../file-helper';

/**
 * 文件与附件三态并发上传弹窗：
 * 支持入库元数据配置（访问级别/业务类型/备注）、拖拽多选、2 文件/3 分片并发调度、取消与重试及切租户自动中止。
 *
 * @author Ateng
 * @since 2026-12-04
 */
defineOptions({ name: 'ExtFileUploadModal' });

const emit = defineEmits<{
  uploaded: [];
}>();

const accessLevel = ref<FileAccessLevel>('PRIVATE');
const bizType = ref('');
const remark = ref('');
const tenantAbortedNotice = ref(false);
const hasNewSuccess = ref(false);

const accessOptions = computed(() => [
  { label: $t('extFile.uploadModal.accessPrivate'), value: 'PRIVATE' },
  { label: $t('extFile.uploadModal.accessPublic'), value: 'PUBLIC' },
]);

const {
  abortAllActiveTasks,
  cancelTask,
  clearFinishedTasks,
  enqueueFiles,
  hasActiveTasks,
  overallProgress,
  removeTask,
  retryTask,
  tasks,
} = useExtFileUpload({
  onFileSuccess: () => {
    hasNewSuccess.value = true;
  },
  onTenantChangedAbort: () => {
    tenantAbortedNotice.value = true;
  },
});

const hasFinishedTasks = computed(() =>
  tasks.some(
    (task) =>
      task.status === 'success' ||
      task.status === 'error' ||
      task.status === 'canceled',
  ),
);

function confirmBeforeClose(): Promise<boolean> {
  if (!hasActiveTasks.value) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    AntModal.confirm({
      content:
        '仍有文件正在上传，关闭弹窗将自动中止未完成的上传任务并清理分片会话，是否继续关闭？',
      okText: '中止并关闭',
      cancelText: '继续上传',
      onCancel: () => resolve(false),
      onOk: () => {
        abortAllActiveTasks('USER_ABORTED');
        resolve(true);
      },
      title: '确认关闭上传弹窗',
    });
  });
}

const [UploadModal, uploadModalApi] = useVbenModal({
  cancelText: $t('extFile.actions.close'),
  class: 'w-[680px]',
  destroyOnClose: false,
  onBeforeClose: confirmBeforeClose,
  onOpenChange: (isOpen) => {
    if (isOpen) {
      tenantAbortedNotice.value = false;
      hasNewSuccess.value = false;
    } else if (hasNewSuccess.value) {
      hasNewSuccess.value = false;
      emit('uploaded');
    }
  },
  showConfirmButton: false,
  title: $t('extFile.uploadModal.title'),
});

const handleBeforeUpload: UploadProps['beforeUpload'] = (rawFile) => {
  const fileObj =
    (rawFile as unknown as { originFileObj?: File }).originFileObj ??
    (rawFile as unknown as File);
  if (fileObj instanceof File) {
    tenantAbortedNotice.value = false;
    enqueueFiles([fileObj], {
      accessLevel: accessLevel.value,
      bizType: bizType.value,
      remark: remark.value,
    });
  }
  return false;
};

function resolveStatusTag(status: UploadTaskStatus): {
  color: string;
  label: string;
} {
  switch (status) {
    case 'queued': {
      return { color: 'default', label: '排队中' };
    }
    case 'initializing': {
      return { color: 'processing', label: '初始化' };
    }
    case 'uploading': {
      return { color: 'blue', label: '上传中' };
    }
    case 'confirming': {
      return { color: 'cyan', label: '校验确认' };
    }
    case 'success': {
      return { color: 'green', label: '已完成' };
    }
    case 'canceled': {
      return { color: 'orange', label: '已取消' };
    }
    case 'error': {
      return { color: 'red', label: '失败' };
    }
  }
}

function resolveProgressStatus(
  status: UploadTaskStatus,
): 'active' | 'exception' | 'normal' | 'success' {
  if (status === 'success') {
    return 'success';
  }
  if (status === 'error' || status === 'canceled') {
    return 'exception';
  }
  if (
    status === 'uploading' ||
    status === 'confirming' ||
    status === 'initializing'
  ) {
    return 'active';
  }
  return 'normal';
}

function isTaskActive(task: ExtFileUploadTask): boolean {
  return (
    task.status === 'queued' ||
    task.status === 'initializing' ||
    task.status === 'uploading' ||
    task.status === 'confirming'
  );
}

defineExpose({
  open: () => uploadModalApi.open(),
});
</script>

<template>
  <UploadModal>
    <div class="flex flex-col gap-4" data-testid="ext-file-upload-body">
      <Alert
        v-if="tenantAbortedNotice"
        data-testid="ext-file-upload-tenant-aborted"
        show-icon
        :title="$t('extFile.uploadModal.tenantAborted')"
        type="warning"
        variant="outlined"
      />

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium text-muted-foreground">
            {{ $t('extFile.uploadModal.accessLevel') }}
          </label>
          <Select
            v-model:value="accessLevel"
            data-testid="ext-file-upload-access-level"
            :options="accessOptions"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium text-muted-foreground">
            {{ $t('extFile.uploadModal.bizType') }}
          </label>
          <Input
            v-model:value="bizType"
            allow-clear
            data-testid="ext-file-upload-biz-type"
            :maxlength="64"
            :placeholder="$t('extFile.uploadModal.bizTypePlaceholder')"
          />
        </div>

        <div class="flex flex-col gap-1 sm:col-span-2">
          <label class="text-xs font-medium text-muted-foreground">
            {{ $t('extFile.uploadModal.remark') }}
          </label>
          <Input
            v-model:value="remark"
            allow-clear
            data-testid="ext-file-upload-remark"
            :maxlength="255"
            :placeholder="$t('extFile.uploadModal.remarkPlaceholder')"
          />
        </div>
      </div>

      <UploadDragger
        :before-upload="handleBeforeUpload"
        data-testid="ext-file-upload-dragger"
        multiple
        :show-upload-list="false"
      >
        <div class="flex flex-col items-center gap-2 py-4">
          <IconifyIcon class="size-8 text-primary" icon="ep:upload-filled" />
          <p class="m-0 text-sm font-medium text-foreground">
            {{ $t('extFile.uploadModal.dropText') }}
          </p>
          <p class="m-0 text-xs text-muted-foreground">
            {{ $t('extFile.uploadModal.dropHint') }}
          </p>
        </div>
      </UploadDragger>

      <div v-if="tasks.length > 0" class="flex flex-col gap-2">
        <div
          class="flex items-center justify-between gap-2 text-xs text-muted-foreground"
        >
          <span>
            队列 {{ tasks.length }} 项 · 总进度 {{ overallProgress }}%
          </span>
          <Button
            v-if="hasFinishedTasks"
            data-testid="ext-file-upload-clear"
            size="small"
            type="link"
            @click="clearFinishedTasks"
          >
            {{ $t('extFile.uploadModal.clearFinished') }}
          </Button>
        </div>

        <div class="flex max-h-[260px] flex-col gap-2 overflow-y-auto pr-1">
          <div
            v-for="task in tasks"
            :key="task.id"
            class="flex flex-col gap-1.5 rounded-md border border-border bg-muted/20 p-2.5"
            :data-testid="`ext-file-upload-task-${task.id}`"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <span class="truncate text-sm font-medium">
                  {{ task.fileName }}
                </span>
                <span class="shrink-0 font-mono text-xs text-muted-foreground">
                  {{ formatFileSize(task.fileSize) }}
                </span>
                <Tag v-if="task.uploadMode" class="shrink-0" color="default">
                  {{ task.uploadMode }}
                </Tag>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <Tag :color="resolveStatusTag(task.status).color">
                  {{ resolveStatusTag(task.status).label }}
                </Tag>
                <Button
                  v-if="isTaskActive(task)"
                  data-testid="ext-file-upload-cancel"
                  size="small"
                  type="link"
                  @click="cancelTask(task.id)"
                >
                  {{ $t('extFile.uploadModal.cancel') }}
                </Button>
                <Button
                  v-if="task.status === 'error' || task.status === 'canceled'"
                  data-testid="ext-file-upload-retry"
                  size="small"
                  type="link"
                  @click="retryTask(task.id)"
                >
                  {{ $t('extFile.uploadModal.retry') }}
                </Button>
                <Button
                  v-if="!isTaskActive(task)"
                  data-testid="ext-file-upload-remove"
                  size="small"
                  type="link"
                  @click="removeTask(task.id)"
                >
                  {{ $t('extFile.uploadModal.remove') }}
                </Button>
              </div>
            </div>

            <Progress
              :percent="task.progress"
              size="small"
              :status="resolveProgressStatus(task.status)"
            />

            <p v-if="task.errorMessage" class="m-0 text-xs text-destructive">
              {{ task.errorMessage }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </UploadModal>
</template>
