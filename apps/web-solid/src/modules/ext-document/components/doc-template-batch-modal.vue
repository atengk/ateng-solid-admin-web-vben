<script lang="ts" setup>
import type {
  DocBatchRenderResultVO,
  DocCapabilitiesVO,
  DocOperationResultVO,
  DocSealOptionVO,
  DocTemplateDetailVO,
  DocTemplateFieldSchema,
  DocTemplatePageItemVO,
  DocumentOutputFormat,
  DocumentRetentionPolicy,
} from '../api/document';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  InputPassword,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Select,
  SelectOption,
  Skeleton,
  Switch,
} from 'antdv-next';

import { notifyAsyncTaskAttached } from '#/extensions';

import {
  batchRenderDocTemplateApi,
  batchRenderDocTemplateFileApi,
  DOC_PERMS,
  getAvailableDocSealsApi,
  getDocTemplateDetailApi,
} from '../api/document';
import {
  formatDocFileSize,
  resolveDocErrorMessage,
  resolveSealScopeLabel,
  RETENTION_POLICY_OPTIONS,
  validateBatchDataFile,
} from '../document-helper';

/**
 * VBen 批量文档套打打包 ZIP 弹窗：
 * 支持「动态表格行录入（JSON）」与「.xlsx / .csv 上传按首行表头匹配」双模式；
 * 未接异步任务中心强限同步 ≤ 20 份，接入后开放异步 ≤ 200 份且强制禁用 PDF 口令传递。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocTemplateBatchModal' });

const props = defineProps<{
  /** 文档中心能力快照。 */
  capabilities: DocCapabilitiesVO;
  /** 目标模板分页项。 */
  templateItem: DocTemplatePageItemVO | null;
}>();

const emit = defineEmits<{
  completed: [];
  preview: [result: DocOperationResultVO];
}>();

const open = defineModel<boolean>('open', { default: false });

const { hasAccessByCodes } = useAccess();
const canUsePermanent = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_PERMANENT]),
);

const loading = ref(false);
const submitting = ref(false);
const errorMessage = ref('');
const detail = ref<DocTemplateDetailVO | null>(null);
const availableSeals = ref<DocSealOptionVO[]>([]);
const latestBatchResult = ref<DocBatchRenderResultVO | null>(null);

const inputMode = ref<'file' | 'table'>('table');
const tableRows = ref<Record<string, string>[]>([]);
const batchFile = ref<File | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

const sealBindings = ref<Record<string, string>>({});
const outputFormat = ref<DocumentOutputFormat>('ORIGINAL');
const retentionPolicy = ref<DocumentRetentionPolicy>('STANDARD');
const asyncEnabled = ref(false);
const ownerPassword = ref('');
const userPassword = ref('');

const isWordTemplate = computed(
  () => props.templateItem?.templateType === 'WORD_DOCX',
);
const canConvertToPdf = computed(
  () => !isWordTemplate.value || props.capabilities.pdfConvertAvailable,
);
const textFields = computed<DocTemplateFieldSchema[]>(() =>
  (detail.value?.fieldSchema ?? []).filter(
    (f) => f.renderKind !== 'IMAGE' && f.renderKind !== 'FLOATING_SEAL',
  ),
);
const sealFields = computed<DocTemplateFieldSchema[]>(() =>
  (detail.value?.fieldSchema ?? []).filter(
    (f) => f.renderKind === 'IMAGE' || f.renderKind === 'FLOATING_SEAL',
  ),
);
const passwordDisabledByAsync = computed(() => asyncEnabled.value);
const maxAllowedRows = computed(() =>
  asyncEnabled.value
    ? props.capabilities.asyncBatchMaxCount
    : props.capabilities.syncBatchMaxCount,
);

function createEmptyRow(): Record<string, string> {
  const row: Record<string, string> = {};
  for (const field of textFields.value) {
    row[field.name] = '';
  }
  return row;
}

function resetState(): void {
  detail.value = null;
  latestBatchResult.value = null;
  errorMessage.value = '';
  inputMode.value = 'table';
  tableRows.value = [];
  batchFile.value = null;
  outputFormat.value = 'ORIGINAL';
  retentionPolicy.value =
    props.templateItem?.defaultRetentionPolicy ?? 'STANDARD';
  asyncEnabled.value = false;
  ownerPassword.value = '';
  userPassword.value = '';
  sealBindings.value = {};
}

async function loadContext(): Promise<void> {
  if (!props.templateItem?.id) {
    return;
  }
  loading.value = true;
  errorMessage.value = '';
  try {
    const [tplDetail, seals] = await Promise.all([
      getDocTemplateDetailApi(props.templateItem.id),
      getAvailableDocSealsApi().catch(() => []),
    ]);
    detail.value = tplDetail;
    availableSeals.value = seals;
    retentionPolicy.value = tplDetail.defaultRetentionPolicy;
    tableRows.value = [createEmptyRow()];
  } catch (error) {
    errorMessage.value = resolveDocErrorMessage(
      error,
      '加载模板批量参数定义失败',
    );
  } finally {
    loading.value = false;
  }
}

function addRow(): void {
  if (tableRows.value.length >= maxAllowedRows.value) {
    message.warning(`当前模式最多支持 ${maxAllowedRows.value} 份`);
    return;
  }
  tableRows.value.push(createEmptyRow());
}

function removeRow(index: number): void {
  tableRows.value.splice(index, 1);
}

function triggerFilePick(): void {
  fileInputRef.value?.click();
}

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  const msg = validateBatchDataFile(file, props.capabilities.maxTemplateBytes);
  if (msg) {
    errorMessage.value = msg;
    return;
  }
  errorMessage.value = '';
  batchFile.value = file;
}

watch(asyncEnabled, (nextVal) => {
  if (nextVal) {
    ownerPassword.value = '';
    userPassword.value = '';
  }
});

async function handleSubmit(): Promise<void> {
  if (!props.templateItem?.id || submitting.value) {
    return;
  }
  errorMessage.value = '';
  const bindings: Record<string, string> = {};
  for (const [k, v] of Object.entries(sealBindings.value)) {
    if (v?.trim()) {
      bindings[k] = v.trim();
    }
  }

  submitting.value = true;
  try {
    let result: DocBatchRenderResultVO;
    if (inputMode.value === 'file') {
      if (!batchFile.value) {
        errorMessage.value = '请先选择 .xlsx 或 UTF-8 .csv 批量数据文件';
        return;
      }
      const fd = new FormData();
      fd.append('file', batchFile.value);
      fd.append(
        'outputFormat',
        isWordTemplate.value ? outputFormat.value : 'ORIGINAL',
      );
      fd.append('retentionPolicy', retentionPolicy.value);
      fd.append('async', String(asyncEnabled.value));
      if (Object.keys(bindings).length > 0) {
        fd.append('sealBindingsJson', JSON.stringify(bindings));
      }
      result = await batchRenderDocTemplateFileApi(props.templateItem.id, fd);
    } else {
      if (tableRows.value.length === 0) {
        errorMessage.value = '请至少录入一行批量套打数据';
        return;
      }
      if (tableRows.value.length > maxAllowedRows.value) {
        errorMessage.value = `超出当前模式上限（最多 ${maxAllowedRows.value} 份）`;
        return;
      }
      const hasPassword =
        !passwordDisabledByAsync.value &&
        Boolean(ownerPassword.value.trim() || userPassword.value.trim());
      result = await batchRenderDocTemplateApi(props.templateItem.id, {
        async: asyncEnabled.value,
        governance: hasPassword
          ? {
              security: {
                allowCopy: true,
                allowModify: false,
                allowPrint: true,
                ownerPassword: ownerPassword.value.trim() || undefined,
                userPassword: userPassword.value.trim() || undefined,
              },
            }
          : null,
        outputFormat: isWordTemplate.value ? outputFormat.value : 'ORIGINAL',
        retentionPolicy: retentionPolicy.value,
        rows: tableRows.value,
        sealBindings: Object.keys(bindings).length > 0 ? bindings : undefined,
      });
    }

    latestBatchResult.value = result;
    if (result.asyncSubmitted && result.asyncTaskId) {
      await notifyAsyncTaskAttached(result.asyncTaskId);
      message.success(
        `已提交异步批量套打任务（共 ${result.totalCount} 份），可在顶栏任务中心跟踪`,
      );
    } else {
      message.success(`已完成同步批量套打（共 ${result.totalCount} 份）`);
    }
    emit('completed');
  } catch (error) {
    errorMessage.value = resolveDocErrorMessage(
      error,
      '批量套打失败，请核对数据行与份数上限',
    );
  } finally {
    submitting.value = false;
  }
}

watch(open, (opened) => {
  if (opened) {
    resetState();
    void loadContext();
  } else {
    ownerPassword.value = '';
    userPassword.value = '';
  }
});

defineExpose({
  asyncEnabled,
  ownerPassword,
  userPassword,
});
</script>

<template>
  <Modal
    v-model:open="open"
    :footer="null"
    :title="`批量套打打包 ZIP：${templateItem?.templateName ?? ''}`"
    width="760px"
  >
    <div class="flex flex-col gap-3" data-testid="doc-batch-dialog">
      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />
      <template v-else>
        <Alert
          v-if="errorMessage"
          :closable="false"
          show-icon
          :title="errorMessage"
          type="error"
        />

        <Alert
          :closable="false"
          show-icon
          :title="
            capabilities.asyncBatchAvailable
              ? `同步上限 ${capabilities.syncBatchMaxCount} 份；开启异步模式上限 ${capabilities.asyncBatchMaxCount} 份（异步模式禁止传递 PDF 加密口令）。`
              : `当前未启用异步任务中心，强制走同步打包模式，单次上限 ${capabilities.syncBatchMaxCount} 份。`
          "
          :type="capabilities.asyncBatchAvailable ? 'info' : 'warning'"
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <div class="text-foreground text-xs font-medium">数据录入方式</div>
            <RadioGroup v-model:value="inputMode" size="small">
              <RadioButton value="table">表格多行直编</RadioButton>
              <RadioButton value="file">上传 .xlsx / .csv</RadioButton>
            </RadioGroup>
          </div>

          <div class="flex flex-col gap-1">
            <div class="text-foreground text-xs font-medium">异步批量模式</div>
            <div class="flex h-7 items-center gap-2">
              <Switch
                v-model:checked="asyncEnabled"
                data-testid="doc-batch-async-switch"
                :disabled="!capabilities.asyncBatchAvailable"
                size="small"
              />
              <span class="text-muted-foreground text-xs">
                {{
                  asyncEnabled
                    ? `已开启（≤ ${capabilities.asyncBatchMaxCount} 份）`
                    : '同步打包'
                }}
              </span>
            </div>
          </div>

          <div v-if="isWordTemplate" class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">输出格式</span>
            <RadioGroup v-model:value="outputFormat" size="small">
              <RadioButton value="ORIGINAL">原格式 (.docx)</RadioButton>
              <RadioButton :disabled="!canConvertToPdf" value="PDF">
                转 PDF
              </RadioButton>
            </RadioGroup>
          </div>

          <div class="flex flex-col gap-1">
            <div class="text-foreground text-xs font-medium">产物保留策略</div>
            <Select v-model:value="retentionPolicy" class="w-full" size="small">
              <SelectOption
                v-for="item in RETENTION_POLICY_OPTIONS"
                :key="item.value"
                :disabled="item.value === 'PERMANENT' && !canUsePermanent"
                :value="item.value"
              >
                {{ item.label }}
              </SelectOption>
            </Select>
          </div>
        </div>

        <div
          v-if="sealFields.length > 0"
          class="border-border bg-muted/20 grid grid-cols-1 gap-2 rounded-md border p-3 sm:grid-cols-2"
        >
          <div
            v-for="field in sealFields"
            :key="field.name"
            class="flex flex-col gap-1"
          >
            <span class="text-foreground text-xs font-medium">
              共享印章：{{ field.label || field.name }}
            </span>
            <Select
              v-model:value="sealBindings[field.name]"
              allow-clear
              class="w-full"
              placeholder="选择受权视觉印章"
              size="small"
            >
              <SelectOption
                v-for="seal in availableSeals"
                :key="seal.id"
                :value="seal.id"
              >
                {{ seal.sealName }}（{{
                  resolveSealScopeLabel(seal.sealScope)
                }}）
              </SelectOption>
            </Select>
          </div>
        </div>

        <div v-if="inputMode === 'table'" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="text-foreground text-xs font-medium">
              数据行（{{ tableRows.length }} / {{ maxAllowedRows }}）
            </span>
            <Button html-type="button" size="small" @click="addRow">
              + 添加一行
            </Button>
          </div>
          <div class="flex max-h-[240px] flex-col gap-2 overflow-y-auto pr-1">
            <div
              v-for="(row, rIdx) in tableRows"
              :key="rIdx"
              class="border-border bg-muted/20 flex flex-wrap items-center gap-2 rounded-md border p-2"
            >
              <span class="text-muted-foreground w-6 font-mono text-xs">
                #{{ rIdx + 1 }}
              </span>
              <Input
                v-for="field in textFields"
                :key="field.name"
                v-model:value="row[field.name]"
                class="max-w-[160px]"
                :placeholder="field.label || field.name"
                size="small"
              />
              <Button
                danger
                html-type="button"
                size="small"
                type="link"
                @click="removeRow(rIdx)"
              >
                移除
              </Button>
            </div>
          </div>
        </div>

        <div v-else data-testid="doc-batch-file-upload">
          <input
            ref="fileInputRef"
            accept=".xlsx,.csv"
            class="sr-only"
            type="file"
            @change="handleFileChange"
          />
          <button
            class="border-border bg-muted/20 hover:border-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-4 py-5 text-xs transition-colors"
            type="button"
            @click="triggerFilePick"
          >
            <IconifyIcon
              class="text-muted-foreground size-5"
              icon="ep:upload-filled"
            />
            <span v-if="batchFile" class="text-foreground font-medium">
              {{ batchFile.name }}（{{ formatDocFileSize(batchFile.size) }}）
            </span>
            <span v-else class="text-muted-foreground">
              上传 .xlsx 或 UTF-8 .csv 文件（首行表头自动匹配模板变量）
            </span>
          </button>
        </div>

        <div
          v-if="inputMode === 'table'"
          class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
        >
          <span class="text-foreground text-xs font-medium">
            可选批量 PDF 加密口令
            <span
              v-if="passwordDisabledByAsync"
              class="text-warning ml-1 font-normal"
            >
              （异步模式已强制禁用口令输入）
            </span>
          </span>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <InputPassword
              v-model:value="ownerPassword"
              autocomplete="new-password"
              :disabled="passwordDisabledByAsync"
              placeholder="管理口令（ownerPassword）"
              size="small"
            />
            <InputPassword
              v-model:value="userPassword"
              autocomplete="new-password"
              :disabled="passwordDisabledByAsync"
              placeholder="打开口令（userPassword）"
              size="small"
            />
          </div>
        </div>

        <Alert
          v-if="latestBatchResult?.record"
          :closable="false"
          show-icon
          :title="`ZIP 已打包生成：${latestBatchResult.record.filename}（共 ${latestBatchResult.totalCount} 份）`"
          type="success"
        >
          <template #action>
            <Button
              html-type="button"
              size="small"
              @click="
                latestBatchResult?.record &&
                emit('preview', latestBatchResult.record)
              "
            >
              查看摘要 / 下载
            </Button>
          </template>
        </Alert>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button html-type="button" @click="open = false">关闭</Button>
          <Button
            html-type="button"
            :loading="submitting"
            type="primary"
            @click="handleSubmit"
          >
            {{ asyncEnabled ? '提交异步批量任务' : '开始同步打包' }}
          </Button>
        </div>
      </template>
    </div>
  </Modal>
</template>
