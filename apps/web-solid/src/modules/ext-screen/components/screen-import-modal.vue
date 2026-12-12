<script lang="ts" setup>
import type { ScreenDetailVO, ScreenPageItemVO } from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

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
  formState.mode = canCreate.value ? 'CREATE' : 'OVERWRITE_DRAFT';
  formState.targetScreenId = undefined;
  formState.screenName = '';
  formState.screenCode = '';
  formState.description = '';
  formState.rawJson = '';
}

function handleFileSelect(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (!file) {
    return;
  }
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    const content = typeof reader.result === 'string' ? reader.result : '';
    formState.rawJson = content;
    try {
      const parsed = parseImportedScreenJson(content);
      if (!formState.screenName && parsed.screenName) {
        formState.screenName = parsed.screenName;
      }
      if (!formState.screenCode && parsed.screenCode) {
        formState.screenCode = parsed.screenCode;
      }
      if (!formState.description && parsed.description) {
        formState.description = parsed.description;
      }
      submitError.value = '';
    } catch (error) {
      submitError.value =
        error instanceof Error ? error.message : '导入 JSON 格式不正确';
    }
  });
  reader.readAsText(file, 'utf8');
  if (input) {
    input.value = '';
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
      resetState();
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

      <div class="flex flex-col gap-1">
        <label class="text-foreground text-xs font-medium">选择文件</label>
        <input
          accept=".json,application/json"
          class="text-muted-foreground text-xs"
          data-testid="screen-import-file-input"
          type="file"
          @change="handleFileSelect"
        />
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
