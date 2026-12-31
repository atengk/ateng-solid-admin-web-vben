<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { PortalDownloadUploadVO } from '../api/portal';

import { onBeforeUnmount, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, message, Progress, Tag, Upload } from 'antdv-next';

import { uploadPortalDownloadStreamApi } from '../api/portal';
import {
  formatPortalFileSize,
  resolvePortalErrorMessage,
  validatePortalDownloadFile,
} from '../portal-helper';

/**
 * VBen 门户 50MB 公开资料原始二进制流上传组件：
 * 通过 `PUT /admin/ext/portal/downloads/upload?fileName=...` + `Content-Type: application/octet-stream`
 * 规避全局 5MB Multipart 上限，展示实时上传进度，支持取消与卸载自动中止请求。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalDownloadUploader' });

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    fileExt?: string;
    fileKey?: string;
    fileName?: string;
    fileSize?: number;
    testId?: string;
  }>(),
  {
    disabled: false,
    fileExt: '',
    fileKey: '',
    fileName: '',
    fileSize: 0,
    testId: 'portal-download-uploader',
  },
);

const emit = defineEmits<{
  cleared: [];
  uploaded: [payload: PortalDownloadUploadVO];
}>();

const uploading = ref(false);
const progressPercent = ref(0);
let activeController: AbortController | null = null;

const handleBeforeUpload: NonNullable<UploadProps['beforeUpload']> = (file) => {
  const errMsg = validatePortalDownloadFile(file);
  if (errMsg) {
    message.warning(errMsg);
    return false;
  }
  return true;
};

const handleCustomUpload: NonNullable<UploadProps['customRequest']> = async (
  options,
) => {
  const rawFile = options.file;
  if (!(rawFile instanceof File)) {
    const errMsg = '读取资料文件失败';
    message.warning(errMsg);
    options.onError?.(new Error(errMsg));
    return;
  }
  const validationError = validatePortalDownloadFile(rawFile);
  if (validationError) {
    message.warning(validationError);
    options.onError?.(new Error(validationError));
    return;
  }

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  uploading.value = true;
  progressPercent.value = 0;

  try {
    const result = await uploadPortalDownloadStreamApi(rawFile, {
      onUploadProgress: (percent) => {
        progressPercent.value = percent;
      },
      signal: controller.signal,
    });
    progressPercent.value = 100;
    emit('uploaded', result);
    message.success('公开资料上传成功');
    options.onSuccess?.(result);
  } catch (error) {
    if (controller.signal.aborted) {
      message.info('已取消本次资料上传');
      return;
    }
    const errMsg = resolvePortalErrorMessage(error, '资料上传失败，请稍后重试');
    message.error(errMsg);
    options.onError?.(error instanceof Error ? error : new Error(errMsg));
  } finally {
    if (activeController === controller) {
      activeController = null;
    }
    uploading.value = false;
  }
};

function handleAbort(): void {
  activeController?.abort();
}

function handleClear(): void {
  emit('cleared');
}

onBeforeUnmount(() => {
  activeController?.abort();
});
</script>

<template>
  <div
    class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
    :data-testid="props.testId"
  >
    <div class="flex flex-wrap items-center gap-2">
      <Upload
        accept=".pdf,.docx,.xlsx,.pptx,.zip"
        :before-upload="handleBeforeUpload"
        :custom-request="handleCustomUpload"
        :disabled="props.disabled || uploading"
        :show-upload-list="false"
      >
        <Button
          :data-testid="`${props.testId}-trigger`"
          :disabled="props.disabled || uploading"
          html-type="button"
          :loading="uploading"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="lucide:file-up" />
          </template>
          {{ props.fileKey ? '替换资料文件' : '选择文件流式直传' }}
        </Button>
      </Upload>

      <Button
        v-if="uploading"
        danger
        :data-testid="`${props.testId}-abort`"
        html-type="button"
        size="small"
        @click="handleAbort"
      >
        取消上传
      </Button>

      <Button
        v-else-if="props.fileKey && !props.disabled"
        danger
        :data-testid="`${props.testId}-clear`"
        html-type="button"
        size="small"
        type="link"
        @click="handleClear"
      >
        清空
      </Button>
    </div>

    <Progress
      v-if="uploading"
      :percent="progressPercent"
      size="small"
      status="active"
    />

    <div
      v-if="props.fileKey"
      class="bg-background border-border flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
    >
      <div class="flex min-w-0 items-center gap-2">
        <Tag color="blue">{{ (props.fileExt || 'FILE').toUpperCase() }}</Tag>
        <span class="text-foreground truncate font-medium">
          {{ props.fileName || props.fileKey }}
        </span>
      </div>
      <span class="text-muted-foreground shrink-0 tabular-nums">
        {{ formatPortalFileSize(props.fileSize) }}
      </span>
    </div>

    <span class="text-muted-foreground text-xs">
      支持 pdf / docx / xlsx / pptx / zip，单文件最大
      50MB（采用原始二进制流直传）。
    </span>
  </div>
</template>
