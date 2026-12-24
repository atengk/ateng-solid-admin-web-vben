<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { MallMediaFolder, MallMediaUploadVO } from '../api/mall';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Image, message, Upload } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { uploadMallMediaApi } from '../api/mall';
import { validateMallImageFile } from '../mall-helper';

/**
 * VBen 商城公开运营素材上传组件（独立走 `/admin/ext/mall/media/upload`，零依赖 `ext-file`）：
 * 仅回传并双向绑定持久化 objectKey（modelValue），预览渲染走服务端返回的 url；
 * 严格校验扩展名白名单与 5MB 上限。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallImageUploader' });

const props = withDefaults(
  defineProps<{
    alt?: string;
    buttonText?: string;
    compact?: boolean;
    disabled?: boolean;
    folder: MallMediaFolder;
    modelValue: string;
    previewUrl?: string;
    testId?: string;
  }>(),
  {
    alt: '商城运营图片预览',
    buttonText: '上传图片',
    compact: false,
    disabled: false,
    previewUrl: '',
    testId: 'mall-image-uploader',
  },
);

const emit = defineEmits<{
  uploaded: [payload: MallMediaUploadVO];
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
  const errMsg = validateMallImageFile(file);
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
  const validationError = validateMallImageFile(rawFile);
  if (validationError) {
    message.warning(validationError);
    options.onError?.(new Error(validationError));
    return;
  }
  uploading.value = true;
  try {
    const result = await uploadMallMediaApi(rawFile, props.folder);
    emit('update:modelValue', result.objectKey);
    emit('update:previewUrl', result.url);
    emit('uploaded', result);
    message.success('图片上传成功');
    options.onSuccess?.(result);
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '图片上传失败，请稍后重试',
    );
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
      <span v-else class="text-muted-foreground px-1 text-center text-[11px]">
        已上传
      </span>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <Upload
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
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
            <IconifyIcon class="size-3.5" icon="ep:upload" />
          </template>
          {{ hasValue ? '替换' : buttonText }}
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
      支持 jpg/jpeg/png/webp，单张不超过 5MB。
    </span>
  </div>
</template>
