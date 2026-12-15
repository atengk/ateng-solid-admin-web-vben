<script lang="ts" setup>
import type { WorkflowAttachmentVO } from '../api/types';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Alert, Button, message, Progress } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import { getAttachmentDownloadUrlApi } from '../api/workflow';
import { useWorkflowAttachmentUpload } from '../composables/use-workflow-attachment-upload';
import {
  formatFileSize,
  WORKFLOW_OBSERVATION_BLOCKED_TIP,
} from '../workflow-helper';

/**
 * 审批受控附件上传下载字段组件：
 * 通过 `v-model:value` 对接 `useVbenForm`，支持三模自适应上传与现签下载短链，
 * 只读态保留下载能力并隐藏上传与删除按钮，观察态禁止上传个人草案附件。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowAttachmentField' });

const props = withDefaults(
  defineProps<{
    accept?: string;
    disabled?: boolean;
    maxCount?: number;
    maxSizeMb?: number;
    multiple?: boolean;
    placeholder?: string;
    readonly?: boolean;
  }>(),
  {
    accept: '',
    disabled: false,
    maxCount: 5,
    maxSizeMb: 20,
    multiple: true,
    placeholder: '点击上传审批附件',
    readonly: false,
  },
);

const modelValue = defineModel<WorkflowAttachmentVO[]>('value', {
  default: () => [],
});

const tenantStore = useTenantStore();
const { errorMessage, progress, uploadFile, uploading } =
  useWorkflowAttachmentUpload();

const fileInputRef = ref<HTMLInputElement | null>(null);
const downloadingId = ref('');

const files = computed<WorkflowAttachmentVO[]>(() =>
  Array.isArray(modelValue.value) ? modelValue.value : [],
);

const isReadonlyMode = computed(() => props.readonly || props.disabled);
const isObservationBlocked = computed(
  () => tenantStore.isObservingTenant && !isReadonlyMode.value,
);
const canUploadMore = computed(
  () =>
    !isReadonlyMode.value &&
    !isObservationBlocked.value &&
    files.value.length < props.maxCount,
);

function triggerSelectFile(): void {
  if (!canUploadMore.value || uploading.value) {
    return;
  }
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement | null;
  const selectedFiles = [...(input?.files ?? [])];
  if (input) {
    input.value = '';
  }
  if (selectedFiles.length === 0) {
    return;
  }

  const remaining = Math.max(0, props.maxCount - files.value.length);
  const queue = selectedFiles.slice(0, remaining);
  if (selectedFiles.length > remaining) {
    message.warning(`最多可上传 ${props.maxCount} 个附件，超出部分已忽略`);
  }

  const nextFiles = [...files.value];
  for (const file of queue) {
    if (file.size > props.maxSizeMb * 1024 * 1024) {
      message.error(
        `附件【${file.name}】超过 ${props.maxSizeMb} MB 上限，已跳过`,
      );
      continue;
    }
    try {
      const uploaded = await uploadFile(file);
      nextFiles.push(uploaded);
      modelValue.value = [...nextFiles];
      message.success(`附件【${uploaded.fileName}】上传成功`);
    } catch {
      // 错误信息已通过 errorMessage 状态内联呈现
    }
  }
}

function handleRemove(fileId: string): void {
  if (isReadonlyMode.value) {
    return;
  }
  modelValue.value = files.value.filter((item) => item.fileId !== fileId);
}

async function handleDownload(file: WorkflowAttachmentVO): Promise<void> {
  if (!file.fileId || downloadingId.value) {
    return;
  }
  downloadingId.value = file.fileId;
  try {
    const res = await getAttachmentDownloadUrlApi(file.fileId);
    if (!res?.downloadUrl) {
      message.error('未能获取附件下载链接，请稍后重试');
      return;
    }
    window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '下载附件失败或链接已过期'),
    );
  } finally {
    downloadingId.value = '';
  }
}
</script>

<template>
  <div class="flex w-full flex-col gap-2" data-testid="wf-attachment-field">
    <input
      ref="fileInputRef"
      :accept="props.accept || undefined"
      class="sr-only"
      :multiple="props.multiple"
      type="file"
      @change="handleFileChange"
    />

    <Alert
      v-if="isObservationBlocked"
      show-icon
      :title="WORKFLOW_OBSERVATION_BLOCKED_TIP"
      type="warning"
      variant="outlined"
    />

    <div
      v-if="!isReadonlyMode && !isObservationBlocked"
      class="flex flex-wrap items-center gap-2"
    >
      <Button
        data-testid="wf-attachment-upload-btn"
        :disabled="!canUploadMore || uploading"
        :loading="uploading"
        size="small"
        type="default"
        @click="triggerSelectFile"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:upload" />
        </template>
        {{ props.placeholder }}
      </Button>
      <span class="text-muted-foreground text-xs">
        已传 {{ files.length }}/{{ props.maxCount }}，单文件上限
        {{ props.maxSizeMb }} MB
      </span>
    </div>

    <Progress
      v-if="uploading"
      :percent="progress.percent"
      size="small"
      status="active"
    />

    <Alert
      v-if="errorMessage"
      aria-live="polite"
      role="alert"
      show-icon
      :title="errorMessage"
      type="error"
      variant="outlined"
    />

    <ul
      v-if="files.length > 0"
      class="border-border divide-border m-0 flex list-none flex-col divide-y rounded-md border p-0"
    >
      <li
        v-for="file in files"
        :key="file.fileId"
        class="flex items-center justify-between gap-2 px-3 py-2 text-xs"
        :data-testid="`wf-attachment-item-${file.fileId}`"
      >
        <div class="flex min-w-0 items-center gap-2">
          <IconifyIcon
            class="text-muted-foreground size-4 shrink-0"
            icon="ep:paperclip"
          />
          <span class="text-foreground truncate font-medium">
            {{ file.fileName }}
          </span>
          <span class="text-muted-foreground shrink-0 tabular-nums">
            ({{ formatFileSize(file.fileSize) }})
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <Button
            :data-testid="`wf-attachment-download-${file.fileId}`"
            :loading="downloadingId === file.fileId"
            size="small"
            type="link"
            @click="handleDownload(file)"
          >
            下载
          </Button>
          <Button
            v-if="!isReadonlyMode"
            danger
            :data-testid="`wf-attachment-remove-${file.fileId}`"
            size="small"
            type="link"
            @click="handleRemove(file.fileId)"
          >
            删除
          </Button>
        </div>
      </li>
    </ul>

    <div
      v-else-if="isReadonlyMode"
      class="text-muted-foreground text-xs"
      data-testid="wf-attachment-empty"
    >
      暂无附件
    </div>
  </div>
</template>
