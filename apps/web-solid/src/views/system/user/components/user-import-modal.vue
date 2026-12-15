<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type { BlobDownloadResult, ImportResultVO } from '#/api';
import type { AsyncTaskUploadProgress } from '#/extensions';

import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  message,
  Progress,
  RadioButton,
  RadioGroup,
  Upload,
  UploadDragger,
} from 'antdv-next';

import { resolveContextualErrorMessage, saveBlobDownload } from '#/api';
import { ExcelFeedbackModal, ExcelImportModal } from '#/components';
import {
  notifyAsyncTaskAttached,
  uploadAndSubmitAsyncTaskViaBridge,
} from '#/extensions';

import {
  ASYNC_IMPORT_MAX_BYTES,
  ASYNC_IMPORT_MAX_ROWS,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  isRowLimitExceededMessage,
} from '../user-helper';

/**
 * 用户管理双模式 Excel 导入弹窗：
 * - 未启用 `task-center` 扩展时 100% 透传复用基础 `ExcelImportModal`，保留既有原子同步体验；
 * - 启用 `task-center` 后支持「极速同步导入（≤ 2MB / 500 行）」与「大批量异步导入（≤ 50MB / 10 万行）」切换，
 *   同步超限（体积超 2MB 或服务端返回超 500 行）时保留当前文件并提供一键切换异步提交引导。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'UserImportModal' });

const props = withDefaults(
  defineProps<{
    feedbackAction?: (
      feedbackToken: string,
    ) => Promise<Blob | BlobDownloadResult>;
    feedbackFileName?: string;
    importAction: (file: File) => Promise<ImportResultVO>;
    taskCenterEnabled?: boolean;
    templateAction?: () => Promise<Blob | BlobDownloadResult>;
    templateFileName?: string;
  }>(),
  {
    feedbackAction: undefined,
    feedbackFileName: '用户导入批注反馈.xlsx',
    taskCenterEnabled: false,
    templateAction: undefined,
    templateFileName: '用户导入模板.xlsx',
  },
);

const emit = defineEmits<{
  asyncQueued: [taskId: string];
  imported: [result: ImportResultVO];
}>();

const open = defineModel<boolean>('open', { default: false });

type ImportMode = 'async' | 'sync';

const importMode = ref<ImportMode>('sync');
const uploading = ref(false);
const templateDownloading = ref(false);
const uploadError = ref('');
const switchAsyncHint = ref('');
const pendingSwitchFile = ref<File | null>(null);
const asyncProgress = ref<AsyncTaskUploadProgress>({
  loaded: 0,
  percent: 0,
  phase: 'init',
  total: 0,
});

const feedbackOpen = ref(false);
const feedbackResult = ref<ImportResultVO | null>(null);

const activeMaxBytes = computed(() =>
  importMode.value === 'async' ? ASYNC_IMPORT_MAX_BYTES : IMPORT_MAX_BYTES,
);
const activeMaxRows = computed(() =>
  importMode.value === 'async' ? ASYNC_IMPORT_MAX_ROWS : IMPORT_MAX_ROWS,
);
const maxSizeLabel = computed(() => {
  const mb = activeMaxBytes.value / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb}MB` : `${mb.toFixed(1)}MB`;
});
const resolvedSubtitle = computed(() =>
  importMode.value === 'async'
    ? `大批量异步导入：支持最多 ${ASYNC_IMPORT_MAX_ROWS.toLocaleString()} 行 · ≤ ${maxSizeLabel.value}（.xlsx）· 合法批次自动落库，失败行进纠错清单`
    : `极速同步导入：最多支持 ${IMPORT_MAX_ROWS} 行 · 文件不超过 ${maxSizeLabel.value}（仅 .xlsx）· 任一行校验失败整批不入库`,
);

function resetDualModeTransientState(): void {
  uploadError.value = '';
  switchAsyncHint.value = '';
  pendingSwitchFile.value = null;
  asyncProgress.value = { loaded: 0, percent: 0, phase: 'init', total: 0 };
}

const [DualModal, dualModalApi] = useVbenModal({
  cancelText: '关闭',
  class: 'w-[580px]',
  destroyOnClose: true,
  onOpenChange: (isOpen) => {
    if (open.value !== isOpen) {
      open.value = isOpen;
    }
    if (isOpen && props.taskCenterEnabled) {
      importMode.value = 'sync';
      resetDualModeTransientState();
    }
  },
  showConfirmButton: false,
  title: '批量导入用户',
});

watch([open, () => props.taskCenterEnabled], ([isOpen, enabled]) => {
  if (!enabled) {
    void dualModalApi.close();
    return;
  }
  if (isOpen) {
    importMode.value = 'sync';
    resetDualModeTransientState();
    dualModalApi.open();
  } else {
    void dualModalApi.close();
  }
});

watch(importMode, (nextMode) => {
  if (nextMode === 'sync') {
    resetDualModeTransientState();
  } else {
    uploadError.value = '';
  }
});

watch(feedbackOpen, (isOpen) => {
  if (!isOpen) {
    feedbackResult.value = null;
  }
});

onMounted(async () => {
  if (props.taskCenterEnabled && open.value) {
    await nextTick();
    if (props.taskCenterEnabled && open.value) {
      dualModalApi.open();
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
  if (
    importMode.value === 'sync' &&
    file.size > IMPORT_MAX_BYTES &&
    file.size <= ASYNC_IMPORT_MAX_BYTES
  ) {
    pendingSwitchFile.value = file;
    switchAsyncHint.value = `文件【${file.name}】超过同步导入 2MB 上限，是否切换为后台大批量异步导入并立即提交？`;
    uploadError.value = '';
    return Upload.LIST_IGNORE;
  }
  if (file.size > activeMaxBytes.value) {
    uploadError.value = `上传文件体积不能超过 ${maxSizeLabel.value}`;
    return Upload.LIST_IGNORE;
  }
  uploadError.value = '';
  switchAsyncHint.value = '';
  pendingSwitchFile.value = null;
  return true;
}

async function submitAsyncImport(file: File): Promise<void> {
  uploading.value = true;
  uploadError.value = '';
  switchAsyncHint.value = '';
  asyncProgress.value = {
    loaded: 0,
    percent: 0,
    phase: 'init',
    total: file.size,
  };
  try {
    const receipt = await uploadAndSubmitAsyncTaskViaBridge({
      file,
      onProgress: (progress) => {
        asyncProgress.value = progress;
      },
      taskCode: 'sys_user_import',
      taskName: `用户批量导入 (${file.name})`,
    });
    pendingSwitchFile.value = null;
    open.value = false;
    await notifyAsyncTaskAttached(receipt.taskId, { openDrawer: true });
    message.success(
      receipt.message || '已加入后台异步导入任务，请在顶栏任务中心查看进度',
    );
    emit('asyncQueued', receipt.taskId);
  } catch (error) {
    uploadError.value = resolveContextualErrorMessage(
      error,
      '发起后台异步导入任务失败，请稍后重试',
    );
    throw error;
  } finally {
    uploading.value = false;
  }
}

async function handleConfirmSwitchAsync(): Promise<void> {
  const preservedFile = pendingSwitchFile.value;
  importMode.value = 'async';
  switchAsyncHint.value = '';
  if (!preservedFile || uploading.value) {
    return;
  }
  try {
    await submitAsyncImport(preservedFile);
  } catch {
    // uploadError 已在 submitAsyncImport 中记录展示
  }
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

  if (importMode.value === 'async') {
    try {
      await submitAsyncImport(uploadFile);
      options.onSuccess?.({});
    } catch (error) {
      options.onError?.(
        error instanceof Error
          ? error
          : new Error(uploadError.value || '异步导入失败'),
      );
    }
    return;
  }

  uploading.value = true;
  uploadError.value = '';
  switchAsyncHint.value = '';
  try {
    const result = await props.importAction(uploadFile);
    if (result.failCount > 0) {
      const firstErrMsg = result.errors[0]?.errorMessage ?? '';
      if (
        result.totalCount > IMPORT_MAX_ROWS ||
        isRowLimitExceededMessage(firstErrMsg)
      ) {
        pendingSwitchFile.value = uploadFile;
        switchAsyncHint.value =
          firstErrMsg ||
          `本次导入数据超过同步上限 ${IMPORT_MAX_ROWS} 行，可一键切换为后台大批量异步导入继续处理。`;
        options.onSuccess?.(result);
        return;
      }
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
    if (isRowLimitExceededMessage(errMsg)) {
      pendingSwitchFile.value = uploadFile;
      switchAsyncHint.value =
        '检测到数据量超出同步导入上限（500 行 / 2MB），支持保留当前文件一键切换为异步导入。';
    }
    options.onError?.(error instanceof Error ? error : new Error(errMsg));
  } finally {
    uploading.value = false;
  }
};
</script>

<template>
  <ExcelImportModal
    v-if="!props.taskCenterEnabled"
    v-model:open="open"
    :feedback-action="props.feedbackAction"
    :feedback-file-name="props.feedbackFileName"
    :import-action="props.importAction"
    :template-action="props.templateAction"
    :template-file-name="props.templateFileName"
    title="批量导入用户"
    @imported="emit('imported', $event)"
  />

  <template v-else>
    <DualModal>
      <div class="flex flex-col gap-3" data-testid="excel-import-modal">
        <div class="flex items-center justify-between gap-2">
          <RadioGroup
            v-model:value="importMode"
            button-style="solid"
            data-testid="user-import-mode-switch"
            :disabled="uploading"
            size="small"
          >
            <RadioButton data-testid="user-import-mode-sync" value="sync">
              极速同步导入（≤ 2MB / 500 行）
            </RadioButton>
            <RadioButton data-testid="user-import-mode-async" value="async">
              大批量异步导入（≤ 50MB / 10 万行）
            </RadioButton>
          </RadioGroup>
        </div>

        <div
          class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-xs leading-relaxed"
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
          v-if="switchAsyncHint"
          data-testid="user-import-switch-async-hint"
          show-icon
          :title="switchAsyncHint"
          type="warning"
          variant="outlined"
        >
          <template #action>
            <Button
              data-testid="user-import-switch-async-btn"
              :loading="uploading"
              size="small"
              type="primary"
              @click="handleConfirmSwitchAsync"
            >
              切换并异步提交
            </Button>
          </template>
        </Alert>

        <Alert
          v-if="uploadError"
          data-testid="excel-import-error"
          show-icon
          :title="uploadError"
          type="error"
          variant="outlined"
        />

        <div
          v-if="importMode === 'async' && uploading"
          class="border-border bg-muted/30 rounded-md border px-3 py-2"
        >
          <div class="text-muted-foreground mb-1 flex justify-between text-xs">
            <span>
              {{
                asyncProgress.phase === 'init'
                  ? '正在初始化上传会话...'
                  : asyncProgress.phase === 'submitting'
                    ? '文件校验完成，正在创建后台异步任务...'
                    : '正在分片传输 Excel 源文件...'
              }}
            </span>
            <span class="tabular-nums">{{ asyncProgress.percent }}%</span>
          </div>
          <Progress
            :percent="asyncProgress.percent"
            size="small"
            status="active"
          />
        </div>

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
              <IconifyIcon
                class="size-9 text-primary"
                icon="ep:upload-filled"
              />
              <p class="m-0 text-sm font-medium text-foreground">
                {{
                  uploading
                    ? importMode === 'async'
                      ? '正在上传并加入后台队列...'
                      : '正在校验并并行导入，请耐心等待...'
                    : '将 .xlsx 文件拖到此处，或点击选取文件'
                }}
              </p>
              <p class="m-0 text-xs text-muted-foreground">
                当前模式上限：最多 {{ activeMaxRows.toLocaleString() }} 行 ·
                大小不超过 {{ maxSizeLabel }}
              </p>
            </div>
          </UploadDragger>
        </div>
      </div>
    </DualModal>

    <ExcelFeedbackModal
      v-model:open="feedbackOpen"
      :feedback-action="props.feedbackAction"
      :feedback-file-name="props.feedbackFileName"
      :result="feedbackResult"
    />
  </template>
</template>
