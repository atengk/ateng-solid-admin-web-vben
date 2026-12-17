<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { I18nLanguageVO } from '../api/i18n';
import type { I18nImportConflictStrategy } from '../i18n-helper';

import type { ImportResultVO } from '#/api';

import { reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Form,
  FormItem,
  message,
  Modal,
  Select,
  SelectOption,
  Upload,
  UploadDragger,
} from 'antdv-next';

import { ExcelFeedbackModal } from '#/components';

import {
  downloadI18nImportFeedbackApi,
  exportI18nExcelApi,
  importI18nExcelApi,
} from '../api/i18n';
import {
  I18N_CONFLICT_STRATEGY_OPTIONS,
  MAX_EXCEL_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  resolveUnhandledI18nErrorMessage,
} from '../i18n-helper';

/**
 * 多语言词条 Excel 批量导入弹窗与标红批注反馈联动弹窗（ExcelFeedbackModal）：
 * 提交 `.xlsx`（≤ 5MB / ≤ 5,000 行）并整批原子校验，失败时零入库并唤起标红批注工作簿下载弹窗。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nExcelImportModal' });

const props = defineProps<{
  /** 当前基准对照语种 */
  baseLocaleCode?: string;
  /** 当前目标语种 */
  defaultLocaleCode?: string;
  /** 可选语种清单 */
  languages: I18nLanguageVO[];
}>();

const emit = defineEmits<{
  imported: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const uploading = ref<boolean>(false);
const templateDownloading = ref<boolean>(false);
const uploadError = ref<string>('');

const feedbackOpen = ref<boolean>(false);
const feedbackResult = ref<ImportResultVO | null>(null);
const feedbackTotalFailCount = ref<number>(0);

const form = reactive({
  conflictStrategy: 'OVERWRITE' as I18nImportConflictStrategy,
  defaultLocale: '',
});

function resetUploadState(): void {
  uploading.value = false;
  uploadError.value = '';
  form.defaultLocale =
    props.defaultLocaleCode ||
    props.languages.find((item) => item.status === 0)?.localeCode ||
    'zh-CN';
  form.conflictStrategy = 'OVERWRITE';
}

watch(open, (opened) => {
  if (opened) {
    resetUploadState();
  }
});

watch(feedbackOpen, (opened) => {
  if (!opened) {
    feedbackResult.value = null;
    feedbackTotalFailCount.value = 0;
  }
});

async function handleDownloadMissingTemplate(): Promise<void> {
  if (templateDownloading.value) {
    return;
  }
  templateDownloading.value = true;
  uploadError.value = '';
  try {
    await exportI18nExcelApi({
      baseLocale: props.baseLocaleCode || undefined,
      mode: 'MISSING_TEMPLATE',
      targetLocale: form.defaultLocale || undefined,
    });
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '下载缺失待补译模板失败，请稍后重试',
    );
    if (msg) {
      uploadError.value = msg;
    }
  } finally {
    templateDownloading.value = false;
  }
}

function validateBeforeUpload(file: File): boolean | string {
  if (!file.name.trim().toLowerCase().endsWith('.xlsx')) {
    uploadError.value = '仅支持上传 .xlsx 格式的 Excel 工作簿';
    return Upload.LIST_IGNORE;
  }
  if (file.size <= 0) {
    uploadError.value = '上传的 Excel 文件为空，请重新选择';
    return Upload.LIST_IGNORE;
  }
  if (file.size > MAX_EXCEL_IMPORT_BYTES) {
    uploadError.value = 'Excel 导入文件体积不能超过 5MB';
    return Upload.LIST_IGNORE;
  }
  uploadError.value = '';
  return true;
}

const handleImportRequest: NonNullable<UploadProps['customRequest']> = async (
  options,
) => {
  if (uploading.value) {
    return;
  }
  const rawFile = options.file;
  const uploadFile =
    rawFile instanceof File
      ? rawFile
      : new File([rawFile as BlobPart], 'i18n-import.xlsx', {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });

  uploading.value = true;
  uploadError.value = '';
  try {
    const result = await importI18nExcelApi(uploadFile, {
      conflictStrategy: form.conflictStrategy,
      defaultLocale: form.defaultLocale || undefined,
    });
    if (result.failCount > 0 || result.errors.length > 0) {
      feedbackTotalFailCount.value =
        result.failCount > 0 ? result.failCount : result.errors.length;
      feedbackResult.value = {
        errors: result.errors.map((err) => ({
          columnName: err.columnName ?? err.keyPath ?? '--',
          errorMessage: err.errorMessage,
          rawValue: err.rawValue ?? null,
          rowNum: err.rowNum ?? 0,
        })),
        failCount: result.failCount,
        feedbackToken: result.feedbackToken ?? null,
        successCount: result.successCount,
        totalCount: result.totalCount,
      };
      open.value = false;
      feedbackOpen.value = true;
      options.onSuccess?.(result);
      return;
    }
    message.success(
      `Excel 导入成功：新增 ${result.createdCount} 条，更新 ${result.updatedCount} 条，跳过 ${result.skippedCount} 条`,
    );
    open.value = false;
    emit('imported');
    options.onSuccess?.(result);
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '导入 Excel 词条失败，请核对表头与数据规范',
    );
    if (msg) {
      uploadError.value = msg;
    }
    options.onError?.(
      error instanceof Error ? error : new Error(msg ?? '导入失败'),
    );
  } finally {
    uploading.value = false;
  }
};
</script>

<template>
  <Modal
    v-model:open="open"
    destroy-on-hidden
    :footer="null"
    title="批量导入 Excel 词条"
    width="560px"
  >
    <div class="flex flex-col gap-3 pt-1">
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground"
      >
        <span>
          支持 `.xlsx`（≤ 5MB / ≤ {{ MAX_IMPORT_ROWS }} 行）·
          任一行校验失败整批原子回滚
        </span>
        <Button
          html-type="button"
          :loading="templateDownloading"
          size="small"
          type="link"
          @click="handleDownloadMissingTemplate"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:download" />
          </template>
          下载待补译模板
        </Button>
      </div>

      <Form :model="form" layout="vertical">
        <div class="grid grid-cols-2 gap-3">
          <FormItem label="缺省目标语种兜底">
            <Select v-model:value="form.defaultLocale" class="w-full">
              <SelectOption
                v-for="lang in languages"
                :key="lang.localeCode"
                :disabled="lang.status !== 0"
                :value="lang.localeCode"
              >
                {{ lang.displayName }} ({{ lang.localeCode }})
              </SelectOption>
            </Select>
          </FormItem>

          <FormItem label="冲突策略">
            <Select v-model:value="form.conflictStrategy" class="w-full">
              <SelectOption
                v-for="item in I18N_CONFLICT_STRATEGY_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </SelectOption>
            </Select>
          </FormItem>
        </div>
      </Form>

      <Alert
        v-if="uploadError"
        :closable="false"
        data-testid="i18n-excel-import-error"
        show-icon
        :title="uploadError"
        type="error"
        variant="outlined"
      />

      <div data-testid="i18n-excel-upload">
        <UploadDragger
          accept=".xlsx"
          :before-upload="validateBeforeUpload"
          :custom-request="handleImportRequest"
          :disabled="uploading"
          :multiple="false"
          :show-upload-list="false"
        >
          <div
            class="flex flex-col items-center justify-center gap-2 py-6 text-center"
          >
            <IconifyIcon class="size-9 text-primary" icon="ep:upload-filled" />
            <p class="m-0 text-sm font-medium text-foreground">
              {{
                uploading
                  ? '正在整批校验并原子导入词条...'
                  : '将 .xlsx 文件拖到此处，或点击选取文件'
              }}
            </p>
            <p class="m-0 text-xs text-muted-foreground">
              列含语种编码、分类、词条键名、目标译文、状态及备注（≤ 5MB）
            </p>
          </div>
        </UploadDragger>
      </div>

      <div class="flex items-center justify-end pt-2">
        <Button html-type="button" @click="open = false">关闭</Button>
      </div>
    </div>
  </Modal>

  <ExcelFeedbackModal
    v-model:open="feedbackOpen"
    :feedback-action="downloadI18nImportFeedbackApi"
    feedback-file-name="多语言词条导入批注反馈.xlsx"
    :result="feedbackResult"
    test-id="i18n-excel-feedback-modal"
    :total-fail-count="feedbackTotalFailCount"
  />
</template>
