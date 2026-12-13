<script lang="ts" setup>
import type { ScreenDetailVO, ScreenPageItemVO } from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  message,
  RadioButton,
  RadioGroup,
  Select,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { importScreenApi } from '../api/screen-admin';
import { parseImportedScreenJson } from '../screen-helper';

/**
 * 导入脱敏大屏 JSON 载体弹窗（620px）：
 * 支持选择本地 `.json` 文件或粘贴文本，支持 `CREATE`（新建草稿）与 `OVERWRITE_DRAFT`（覆盖已有草稿）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface ScreenImportModalData {
  canCreate: boolean;
  canDesign: boolean;
  screenOptions: readonly ScreenPageItemVO[];
}

defineOptions({ name: 'ScreenImportModal' });

const emit = defineEmits<{
  imported: [detail: ScreenDetailVO];
}>();

interface ImportFormState {
  description: string;
  mode: 'CREATE' | 'OVERWRITE_DRAFT';
  rawJson: string;
  screenCode: string;
  screenName: string;
  targetScreenId: string | undefined;
}

const formState = reactive<ImportFormState>({
  description: '',
  mode: 'CREATE',
  rawJson: '',
  screenCode: '',
  screenName: '',
  targetScreenId: undefined,
});

const canCreate = ref<boolean>(true);
const canDesign = ref<boolean>(false);
const screenOptions = ref<ScreenPageItemVO[]>([]);
const submitting = ref<boolean>(false);
const submitError = ref<string>('');
const fileInputRef = ref<HTMLInputElement | null>(null);
const selectedFileName = ref<string>('');
const selectedFileSize = ref<number>(0);
const isDragOver = ref<boolean>(false);
let autoFilledFromFile: {
  description?: string;
  screenCode?: string;
  screenName?: string;
} = {};

const selectScreenOptions = computed(() =>
  screenOptions.value.map((item) => ({
    label: `${item.screenName} (${item.screenCode})`,
    value: item.id,
  })),
);

function resetState(data?: ScreenImportModalData): void {
  canCreate.value = data?.canCreate ?? true;
  canDesign.value = data?.canDesign ?? false;
  screenOptions.value = data?.screenOptions ? [...data.screenOptions] : [];
  submitError.value = '';
  submitting.value = false;
  selectedFileName.value = '';
  selectedFileSize.value = 0;
  isDragOver.value = false;
  autoFilledFromFile = {};
  formState.mode = canCreate.value ? 'CREATE' : 'OVERWRITE_DRAFT';
  formState.targetScreenId = undefined;
  formState.screenName = '';
  formState.screenCode = '';
  formState.description = '';
  formState.rawJson = '';
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
  }
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerFilePicker(): void {
  fileInputRef.value?.click();
}

function clearSelectedFile(): void {
  selectedFileName.value = '';
  selectedFileSize.value = 0;
  formState.rawJson = '';
  if (
    autoFilledFromFile.screenName &&
    formState.screenName === autoFilledFromFile.screenName
  ) {
    formState.screenName = '';
  }
  if (
    autoFilledFromFile.screenCode &&
    formState.screenCode === autoFilledFromFile.screenCode
  ) {
    formState.screenCode = '';
  }
  if (
    autoFilledFromFile.description &&
    formState.description === autoFilledFromFile.description
  ) {
    formState.description = '';
  }
  autoFilledFromFile = {};
  submitError.value = '';
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
  }
}

function loadJsonFile(file: File): void {
  const isJsonLike =
    file.name.toLowerCase().endsWith('.json') ||
    file.type === 'application/json';
  if (!isJsonLike) {
    submitError.value = '仅支持导入 .json 格式的大屏配置文件';
    return;
  }
  selectedFileName.value = file.name;
  selectedFileSize.value = file.size;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    const content = typeof reader.result === 'string' ? reader.result : '';
    formState.rawJson = content;
    try {
      const parsed = parseImportedScreenJson(content);
      autoFilledFromFile = {};
      if (!formState.screenName && parsed.screenName) {
        formState.screenName = parsed.screenName;
        autoFilledFromFile.screenName = parsed.screenName;
      }
      if (!formState.screenCode && parsed.screenCode) {
        formState.screenCode = parsed.screenCode;
        autoFilledFromFile.screenCode = parsed.screenCode;
      }
      if (!formState.description && parsed.description) {
        formState.description = parsed.description;
        autoFilledFromFile.description = parsed.description;
      }
      submitError.value = '';
    } catch (error) {
      submitError.value =
        error instanceof Error ? error.message : '导入 JSON 格式不正确';
    }
  });
  reader.readAsText(file, 'utf8');
}

function handleFileSelect(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) {
    return;
  }
  loadJsonFile(file);
  if (input) {
    input.value = '';
  }
}

function handleFileDrop(event: DragEvent): void {
  isDragOver.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    loadJsonFile(file);
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  submitError.value = '';
  try {
    const parsed = parseImportedScreenJson(formState.rawJson);
    const resolvedName =
      formState.screenName.trim() || parsed.screenName?.trim();
    const resolvedCode =
      formState.screenCode.trim() || parsed.screenCode?.trim();
    if (formState.mode === 'CREATE' && (!resolvedName || !resolvedCode)) {
      submitError.value = '新建导入时请填写大屏名称与租户内唯一编码';
      return;
    }
    if (
      formState.mode === 'OVERWRITE_DRAFT' &&
      !formState.targetScreenId?.trim()
    ) {
      submitError.value = '请选择要覆盖草稿的目标大屏';
      return;
    }

    submitting.value = true;
    modalApi.setState({ confirmLoading: true, submitting: true });
    const detail = await importScreenApi({
      description:
        formState.description.trim() || parsed.description || undefined,
      format: parsed.format || 'ateng-solid-screen',
      mode: formState.mode,
      schema: parsed.schema,
      screenCode: formState.mode === 'CREATE' ? resolvedCode : undefined,
      screenName: resolvedName,
      targetScreenId:
        formState.mode === 'OVERWRITE_DRAFT'
          ? formState.targetScreenId?.trim()
          : undefined,
    });
    message.success(
      formState.mode === 'CREATE'
        ? `已导入新建大屏【${detail.screenName}】`
        : `已覆盖大屏【${detail.screenName}】草稿`,
    );
    emit('imported', detail);
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '导入大屏失败，请确认 JSON 符合 ScreenSchema v1 且指标合法',
    );
  } finally {
    submitting.value = false;
    modalApi.setState({ confirmLoading: false, submitting: false });
  }
}

const [Modal, modalApi] = useVbenModal<ScreenImportModalData>({
  class: 'w-[620px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    resetState(modalApi.getData());
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '导入大屏 JSON',
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="screen-import-dialog">
      <Alert
        v-if="submitError"
        data-testid="screen-import-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div class="flex flex-col gap-1">
        <label class="text-foreground text-xs font-medium">导入模式</label>
        <RadioGroup v-model:value="formState.mode">
          <RadioButton v-if="canCreate" value="CREATE">
            新建大屏草稿
          </RadioButton>
          <RadioButton v-if="canDesign" value="OVERWRITE_DRAFT">
            覆盖已有草稿
          </RadioButton>
        </RadioGroup>
      </div>

      <div
        v-if="formState.mode === 'OVERWRITE_DRAFT'"
        class="flex flex-col gap-1"
      >
        <label class="text-foreground text-xs font-medium">
          目标大屏 <span class="text-red-500">*</span>
        </label>
        <Select
          v-model:value="formState.targetScreenId"
          class="w-full"
          option-filter-prop="label"
          :options="selectScreenOptions"
          placeholder="请选择要覆盖草稿的大屏"
          show-search
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">大屏名称</label>
          <Input
            v-model:value="formState.screenName"
            allow-clear
            :maxlength="120"
            placeholder="默认读取 JSON 内名称"
          />
        </div>

        <div v-if="formState.mode === 'CREATE'" class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">大屏编码</label>
          <Input
            v-model:value="formState.screenCode"
            allow-clear
            class="font-mono"
            :maxlength="64"
            placeholder="新建时需确保租户内唯一"
          />
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">选择文件</label>
        <input
          ref="fileInputRef"
          accept=".json,application/json"
          class="sr-only"
          data-testid="screen-import-file-input"
          type="file"
          @change="handleFileSelect"
        />

        <div
          :class="
            isDragOver
              ? 'border-primary bg-primary/5'
              : 'border-border bg-muted/30 hover:border-primary'
          "
          class="flex w-full cursor-pointer flex-col justify-center rounded-lg border border-dashed px-4 py-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
          data-testid="screen-import-dropzone"
          role="button"
          tabindex="0"
          @click="triggerFilePicker"
          @dragleave.prevent="isDragOver = false"
          @dragover.prevent="isDragOver = true"
          @drop.prevent="handleFileDrop"
          @keydown.enter.prevent="triggerFilePicker"
          @keydown.space.prevent="triggerFilePicker"
        >
          <div
            v-if="selectedFileName"
            class="flex items-center justify-between gap-3"
            @click.stop
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <span
                class="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded"
              >
                <IconifyIcon class="size-4" icon="ep:document" />
              </span>
              <div class="min-w-0">
                <div
                  class="text-foreground truncate font-mono text-xs font-medium"
                >
                  {{ selectedFileName }}
                </div>
                <div class="text-muted-foreground text-[11px]">
                  {{ formatFileSize(selectedFileSize) }} · 已载入下方 JSON
                  编辑区
                </div>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1">
              <Button size="small" type="link" @click="triggerFilePicker">
                重新选择
              </Button>
              <Button size="small" type="text" @click="clearSelectedFile">
                清空
              </Button>
            </div>
          </div>

          <div v-else class="flex items-center gap-3">
            <span
              class="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-md"
            >
              <IconifyIcon class="size-4.5" icon="ep:upload-filled" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="text-foreground text-xs font-medium">
                点击选择或拖拽
                <span class="text-primary font-mono">.json</span>
                文件到此处
              </div>
              <div class="text-muted-foreground text-[11px]">
                支持导入导出的脱敏大屏 JSON，也可直接在下方粘贴文本
              </div>
            </div>
            <Button size="small" @click.stop="triggerFilePicker">
              浏览文件
            </Button>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-foreground text-xs font-medium">
          画布 JSON <span class="text-red-500">*</span>
        </label>
        <TextArea
          v-model:value="formState.rawJson"
          class="font-mono"
          data-testid="screen-import-json-input"
          placeholder="粘贴导出的脱敏大屏 JSON 内容（含 format 与 ScreenSchema v1）"
          :rows="7"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button @click="modalApi.close()">取消</Button>
        <Button
          data-testid="screen-import-submit"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          确认导入
        </Button>
      </div>
    </template>
  </Modal>
</template>
