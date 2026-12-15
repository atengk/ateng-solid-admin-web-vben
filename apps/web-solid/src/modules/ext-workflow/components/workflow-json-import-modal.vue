<script lang="ts" setup>
import type { WorkflowValidationIssueVO } from '../api/types';

import { reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Input, message, Select, TextArea } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { saveDefinitionDraftApi, validateDefinitionApi } from '../api/workflow';
import {
  parseWorkflowDefinitionImportJson,
  WORKFLOW_CATEGORY_OPTIONS,
} from '../workflow-helper';

/**
 * 标准流程定义 JSON 干跑校验与导入草稿弹窗（`720px`）：
 * 支持 `.json` 文件选择/拖拽或直接粘贴文本，强制经 `/definitions/validate` 干跑校验通过后落库为草稿。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowJsonImportModal' });

const emit = defineEmits<{
  saved: [];
}>();

const fileInputRef = ref<HTMLInputElement | null>(null);
const selectedFileName = ref('');
const isDragOver = ref(false);
const rawJson = ref('');
const validating = ref(false);
const saving = ref(false);
const errorText = ref('');
const validationPassed = ref(false);
const validationIssues = ref<WorkflowValidationIssueVO[]>([]);

const meta = reactive({
  category: 'GENERAL',
  name: '',
  processKey: '',
});

function resetState(): void {
  selectedFileName.value = '';
  isDragOver.value = false;
  rawJson.value = '';
  validating.value = false;
  saving.value = false;
  errorText.value = '';
  validationPassed.value = false;
  validationIssues.value = [];
  meta.processKey = '';
  meta.name = '';
  meta.category = 'GENERAL';
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
  }
}

function handleJsonChanged(): void {
  validationPassed.value = false;
  validationIssues.value = [];
  errorText.value = '';
}

function readJsonFile(file: File): void {
  if (
    !file.name.toLowerCase().endsWith('.json') &&
    file.type !== 'application/json'
  ) {
    errorText.value = '仅支持导入 .json 格式的流程定义文件';
    return;
  }
  selectedFileName.value = file.name;
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    rawJson.value = typeof reader.result === 'string' ? reader.result : '';
    handleJsonChanged();
    try {
      const parsed = parseWorkflowDefinitionImportJson(rawJson.value);
      if (parsed.processKey) meta.processKey = parsed.processKey;
      if (parsed.name) meta.name = parsed.name;
      if (parsed.category) meta.category = parsed.category;
    } catch (error) {
      errorText.value =
        error instanceof Error ? error.message : '导入 JSON 格式不正确';
    }
  });
  reader.readAsText(file, 'utf8');
}

function handleFileSelect(event: Event): void {
  const input = event.target as HTMLInputElement | null;
  const file = input?.files?.[0];
  if (file) {
    readJsonFile(file);
  }
  if (input) {
    input.value = '';
  }
}

function handleFileDrop(event: DragEvent): void {
  isDragOver.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    readJsonFile(file);
  }
}

async function runValidate(): Promise<boolean> {
  errorText.value = '';
  validationPassed.value = false;
  validationIssues.value = [];
  let parsed;
  try {
    parsed = parseWorkflowDefinitionImportJson(rawJson.value);
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : 'JSON 解析失败';
    return false;
  }
  if (!meta.processKey && parsed.processKey) {
    meta.processKey = parsed.processKey;
  }
  if (!meta.name && parsed.name) {
    meta.name = parsed.name;
  }
  if (parsed.category) {
    meta.category = parsed.category;
  }

  validating.value = true;
  try {
    const result = await validateDefinitionApi({
      fieldPermissions: parsed.fieldPermissions,
      formSchema: parsed.formSchema,
      graph: parsed.graph,
      policy: parsed.policy,
      processKey: meta.processKey.trim() || undefined,
    });
    validationIssues.value = result.issues;
    validationPassed.value = result.valid && result.issues.length === 0;
    if (!validationPassed.value) {
      errorText.value = `干跑校验未通过，共发现 ${result.issues.length} 项问题`;
    }
    return validationPassed.value;
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '干跑校验请求失败，请检查服务端状态',
    );
    return false;
  } finally {
    validating.value = false;
  }
}

async function handleSaveDraft(): Promise<void> {
  if (saving.value) return;
  const passed = await runValidate();
  if (!passed) {
    return;
  }
  const processKey = meta.processKey.trim();
  const name = meta.name.trim();
  if (!processKey || !name) {
    errorText.value = '保存草稿前请补全流程编码与流程名称';
    return;
  }

  const parsed = parseWorkflowDefinitionImportJson(rawJson.value);
  saving.value = true;
  try {
    await saveDefinitionDraftApi({
      category: meta.category,
      fieldPermissions: parsed.fieldPermissions,
      formSchema: parsed.formSchema,
      graph: parsed.graph,
      name,
      policy: parsed.policy,
      processKey,
    });
    message.success(`已导入并保存流程草稿【${name}】`);
    emit('saved');
    await modalApi.close();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '保存流程草稿失败，请稍后重试',
    );
  } finally {
    saving.value = false;
  }
}

const [Modal, modalApi] = useVbenModal({
  class: 'w-[720px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '标准 JSON 校验与导入',
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="wf-json-import-modal">
      <Alert
        v-if="errorText"
        data-testid="wf-json-import-error"
        role="alert"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <Alert
        v-else-if="validationPassed"
        data-testid="wf-json-import-ok"
        show-icon
        title="后端干跑校验通过，可安全保存为流程草稿。"
        type="success"
        variant="outlined"
      />

      <div
        v-if="validationIssues.length > 0"
        class="border-destructive/40 bg-destructive/5 rounded-md border p-3"
        data-testid="wf-json-import-issues"
      >
        <div class="text-destructive mb-1.5 text-xs font-semibold">
          校验诊断明细（{{ validationIssues.length }} 项）
        </div>
        <ul class="m-0 flex list-disc flex-col gap-1 pl-4 text-xs">
          <li v-for="(issue, index) in validationIssues" :key="index">
            <code v-if="issue.path" class="mr-1 font-mono">{{
              issue.path
            }}</code>
            <span v-if="issue.code" class="text-muted-foreground mr-1">
              [{{ issue.code }}]
            </span>
            <span>{{ issue.message }}</span>
          </li>
        </ul>
      </div>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            流程编码 <span class="text-red-500">*</span>
          </label>
          <Input
            v-model:value="meta.processKey"
            class="font-mono"
            data-testid="wf-json-import-key"
            placeholder="例如：leave_request"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            流程名称 <span class="text-red-500">*</span>
          </label>
          <Input
            v-model:value="meta.name"
            data-testid="wf-json-import-name"
            placeholder="默认读取 JSON 内名称"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">业务分类</label>
          <Select
            v-model:value="meta.category"
            class="w-full"
            :options="WORKFLOW_CATEGORY_OPTIONS.map((item) => ({ ...item }))"
          />
        </div>
      </div>

      <input
        ref="fileInputRef"
        accept=".json,application/json"
        class="sr-only"
        type="file"
        @change="handleFileSelect"
      />
      <div
        class="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed px-4 py-3 text-xs transition-colors"
        :class="
          isDragOver
            ? 'border-primary bg-primary/5'
            : 'border-border bg-muted/30 hover:border-primary'
        "
        role="button"
        tabindex="0"
        @click="fileInputRef?.click()"
        @dragleave.prevent="isDragOver = false"
        @dragover.prevent="isDragOver = true"
        @drop.prevent="handleFileDrop"
        @keydown.enter.prevent="fileInputRef?.click()"
        @keydown.space.prevent="fileInputRef?.click()"
      >
        <div class="flex items-center gap-2">
          <IconifyIcon class="text-primary size-4" icon="ep:upload-filled" />
          <span>
            {{
              selectedFileName
                ? `已载入：${selectedFileName}`
                : '点击或拖拽标准 .json 流程定义文件'
            }}
          </span>
        </div>
        <Button size="small" @click.stop="fileInputRef?.click()">
          浏览文件
        </Button>
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-foreground text-xs font-medium">
          流程定义 JSON <span class="text-red-500">*</span>
        </label>
        <TextArea
          v-model:value="rawJson"
          class="font-mono"
          data-testid="wf-json-import-textarea"
          placeholder="粘贴包含 graph、formSchema、fieldPermissions 的标准流程定义 JSON"
          :rows="9"
          @update:value="handleJsonChanged"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button @click="modalApi.close()">取消</Button>
        <Button
          data-testid="wf-json-validate-btn"
          :loading="validating"
          @click="runValidate"
        >
          干跑校验
        </Button>
        <Button
          data-testid="wf-json-save-btn"
          :loading="saving"
          type="primary"
          @click="handleSaveDraft"
        >
          校验并保存草稿
        </Button>
      </div>
    </template>
  </Modal>
</template>
