<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { PortalMediaFolder, PortalMediaUploadVO } from '../api/portal';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Image, message, Upload } from 'antdv-next';

import { uploadPortalMediaApi } from '../api/portal';
import {
  resolvePortalErrorMessage,
  validatePortalImageFile,
} from '../portal-helper';

/**
 * VBen 门户公开栅格图片上传组件（直走 `/admin/ext/portal/media/upload`）：
 * 仅持久化 `objectKey`（`modelValue`），预览渲染使用服务端返回的 `previewUrl`；
 * 前置硬拦截 `> 5MB` 图片与全部 `.svg` / `image/svg+xml` 文件。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalMediaUploader' });

const props = withDefaults(
  defineProps<{
    alt?: string;
    buttonText?: string;
    compact?: boolean;
    disabled?: boolean;
    folder?: PortalMediaFolder;
    modelValue?: null | string;
    previewUrl?: null | string;
    testId?: string;
  }>(),
  {
    alt: '门户公开图片预览',
    buttonText: '上传图片',
    compact: false,
    disabled: false,
    folder: 'entry',
    modelValue: '',
    previewUrl: '',
    testId: 'portal-media-uploader',
  },
);

const emit = defineEmits<{
  uploaded: [payload: PortalMediaUploadVO];
  'update:modelValue': [value: string];
  'update:previewUrl': [value: string];
}>();

const uploading = ref(false);

const displayUrl = computed(() => {
  if (props.previewUrl?.trim()) {
    return props.previewUrl.trim();
  }
  const key = props.modelValue?.trim() ?? '';
  return /^https?:\/\//i.test(key) ? key : '';
});

const hasValue = computed(() => Boolean(props.modelValue?.trim()));

const handleBeforeUpload: NonNullable<UploadProps['beforeUpload']> = (file) => {
  const errMsg = validatePortalImageFile(file);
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
    const errMsg = '读取上传图片文件失败';
    message.warning(errMsg);
    options.onError?.(new Error(errMsg));
    return;
  }
  const validationError = validatePortalImageFile(rawFile);
  if (validationError) {
    message.warning(validationError);
    options.onError?.(new Error(validationError));
    return;
  }
  uploading.value = true;
  try {
    const result = await uploadPortalMediaApi(rawFile, props.folder);
    emit('update:modelValue', result.objectKey);
    emit('update:previewUrl', result.previewUrl);
    emit('uploaded', result);
    message.success('图片上传成功');
    options.onSuccess?.(result);
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '图片上传失败，请稍后重试');
    message.error(errMsg);
    options.onError?.(error instanceof Error ? error : new Error(errMsg));
  } finally {
    uploading.value = false;
  }
};

function handleClear(): void {
  emit('update:modelValue', '');
  emit('update:previewUrl', '');
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-3" :data-testid="testId">
    <div
      v-if="hasValue"
      class="border-border bg-muted/40 relative flex shrink-0 items-center justify-center overflow-hidden rounded border"
      :class="compact ? 'size-12' : 'size-20'"
    >
      <Image
        v-if="displayUrl"
        :alt="alt"
        :height="compact ? 48 : 80"
        preview
        :src="displayUrl"
        :width="compact ? 48 : 80"
      />
      <span
        v-else
        class="text-muted-foreground break-all px-1 text-center text-[11px]"
      >
        已上传
      </span>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Upload
        accept=".jpg,.jpeg,.png,.webp,.gif,.ico,image/jpeg,image/png,image/webp,image/gif,image/x-icon"
        :before-upload="handleBeforeUpload"
        :custom-request="handleCustomUpload"
        :disabled="disabled || uploading"
        :show-upload-list="false"
      >
        <Button
          :data-testid="`${testId}-trigger`"
          :disabled="disabled || uploading"
          html-type="button"
          :loading="uploading"
          :size="compact ? 'small' : 'middle'"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="lucide:upload" />
          </template>
          {{ hasValue ? '替换图片' : buttonText }}
        </Button>
      </Upload>

      <Button
        v-if="hasValue && !disabled"
        :aria-label="`移除${alt}`"
        danger
        :data-testid="`${testId}-clear`"
        html-type="button"
        size="small"
        type="link"
        @click="handleClear"
      >
        移除
      </Button>
    </div>

    <span v-if="!compact" class="text-muted-foreground text-xs">
      支持 jpg/png/webp/gif/ico，单张 ≤ 5MB，永久禁止上传 SVG。
    </span>
  </div>
</template>
