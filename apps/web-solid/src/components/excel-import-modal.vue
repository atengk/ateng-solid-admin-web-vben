<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { ExcelImportModalProps } from './types';

import type { ImportResultVO } from '#/api';

import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, message, Upload, UploadDragger } from 'antdv-next';

import { resolveContextualErrorMessage, saveBlobDownload } from '#/api';

import ExcelFeedbackModal from './excel-feedback-modal.vue';

/**
 * 通用受控 Excel 原子导入弹窗：
 * 禁用原生无鉴权 `action` URL，经 `customRequest` 调用受控请求客户端执行长超时原子导入；
 * 存在行级错误时唤起 {@link ExcelFeedbackModal} 展示结构化错误明细表及标红批注下载入口。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'ExcelImportModal' });

const props = withDefaults(defineProps<ExcelImportModalProps>(), {
  feedbackAction: undefined,
  feedbackFileName: '导入错误批注.xlsx',
  maxBytes: 2 * 1024 * 1024,
  maxRows: 500,
  subtitle: undefined,
  templateAction: undefined,
  templateFileName: '导入模板.xlsx',
  title: '批量导入',
});

const emit = defineEmits<{
  /** 整批原子导入全部成功入库时触发 */
  imported: [result: ImportResultVO];
}>();

const open = defineModel<boolean>('open', { default: false });

const uploading = ref(false);
const templateDownloading = ref(false);
const uploadError = ref('');

const feedbackOpen = ref(false);
const feedbackResult = ref<ImportResultVO | null>(null);

const maxSizeLabel = computed(() => {
  const mb = props.maxBytes / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb}MB` : `${mb.toFixed(1)}MB`;
});

const resolvedSubtitle = computed(
  () =>
    props.subtitle?.trim() ||
    `最多支持 ${props.maxRows} 行 · 文件不超过 ${maxSizeLabel.value}（仅 .xlsx）· 任一行校验失败整批不入库`,
);

const [UploadModal, uploadModalApi] = useVbenModal({
  cancelText: '关闭',
  class: 'w-[560px]',
  destroyOnClose: true,
  onOpenChange: (isOpen) => {
    if (open.value !== isOpen) {
      open.value = isOpen;
    }
    if (isOpen) {
      uploadError.value = '';
    }
  },
  showConfirmButton: false,
  title: props.title,
});

watch(
  () => props.title,
  (nextTitle) => {
    uploadModalApi.setState({ title: nextTitle });
  },
);

watch(open, (isOpen) => {
  if (isOpen) {
    uploadError.value = '';
    uploadModalApi.open();
  } else {
    void uploadModalApi.close();
  }
});

watch(feedbackOpen, (isOpen) => {
  if (!isOpen) {
    feedbackResult.value = null;
  }
});

onMounted(async () => {
  if (open.value) {
    await nextTick();
    if (open.value) {
      uploadError.value = '';
      uploadModalApi.open();
    }
  }
});

async function handleDownloadTemplate(): Promise<void> {
  if (!props.templateAction || templateDownloading.value) {
    return;
  }
  templateDownloading.value = true;
  uploadError.value = '';
  try {
    const result = await props.templateAction();
    saveBlobDownload(result, props.templateFileName);
  } catch (error) {
    uploadError.value = resolveContextualErrorMessage(
      error,
      '下载导入模板失败，请稍后重试',
    );
  } finally {
    templateDownloading.value = false;
  }
}

function validateBeforeUpload(file: File): boolean | string {
  const normalizedName = file.name.trim().toLowerCase();
  if (!normalizedName.endsWith('.xlsx')) {
    uploadError.value = '仅支持上传 .xlsx 格式的 Excel 工作簿';
    return Upload.LIST_IGNORE;
  }
  if (file.size <= 0) {
    uploadError.value = '上传的 Excel 文件为空，请重新选择';
    return Upload.LIST_IGNORE;
  }
  if (file.size > props.maxBytes) {
    uploadError.value = `上传文件体积不能超过 ${maxSizeLabel.value}`;
    return Upload.LIST_IGNORE;
  }
  uploadError.value = '';
  return true;
}

const handleCustomRequest: NonNullable<UploadProps['customRequest']> = async (
  options,
) => {
  const rawFile = options.file;
  const uploadFile =
    rawFile instanceof File
      ? rawFile
      : new File([rawFile as BlobPart], 'import.xlsx', {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

  uploading.value = true;
  uploadError.value = '';
  try {
    const result = await props.importAction(uploadFile);
    if (result.failCount > 0) {
      feedbackResult.value = result;
      open.value = false;
      feedbackOpen.value = true;
      options.onSuccess?.(result);
      return;
    }

    message.success(`已成功批量导入 ${result.successCount} 条数据`);
    open.value = false;
    emit('imported', result);
    options.onSuccess?.(result);
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '批量导入失败，请核对模板表头及行数限制',
    );
    uploadError.value = errMsg;
    options.onError?.(error instanceof Error ? error : new Error(errMsg));
  } finally {
    uploading.value = false;
  }
};

defineExpose({
  close: () => {
    open.value = false;
  },
  open: () => {
    open.value = true;
  },
});
</script>

<template>
  <UploadModal>
    <div class="flex flex-col gap-3" data-testid="excel-import-modal">
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground"
      >
        <span>{{ resolvedSubtitle }}</span>
        <Button
          v-if="props.templateAction"
          data-testid="excel-import-template-btn"
          :loading="templateDownloading"
          size="small"
          type="link"
          @click="handleDownloadTemplate"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:download" />
          </template>
          下载导入模板
        </Button>
      </div>

      <Alert
        v-if="uploadError"
        data-testid="excel-import-error"
        show-icon
        :title="uploadError"
        type="error"
        variant="outlined"
      />

      <div data-testid="excel-import-upload">
        <UploadDragger
          accept=".xlsx"
          :before-upload="validateBeforeUpload"
          :custom-request="handleCustomRequest"
          :disabled="uploading"
          :multiple="false"
          :show-upload-list="false"
        >
          <div
            class="flex flex-col items-center justify-center gap-2 py-5 text-center"
          >
            <IconifyIcon class="size-9 text-primary" icon="ep:upload-filled" />
            <p class="m-0 text-sm font-medium text-foreground">
              {{
                uploading
                  ? '正在校验并并行导入，请耐心等待...'
                  : '将 .xlsx 文件拖到此处，或点击选取文件'
              }}
            </p>
            <p class="m-0 text-xs text-muted-foreground">
              单次最多支持 {{ props.maxRows }} 行 · 大小不超过
              {{ maxSizeLabel }}
            </p>
          </div>
        </UploadDragger>
      </div>
    </div>
  </UploadModal>

  <ExcelFeedbackModal
    v-model:open="feedbackOpen"
    :feedback-action="props.feedbackAction"
    :feedback-file-name="props.feedbackFileName"
    :result="feedbackResult"
  />
</template>
