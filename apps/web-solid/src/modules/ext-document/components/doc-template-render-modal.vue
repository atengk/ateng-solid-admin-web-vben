<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocOperationResultVO,
  DocSealOptionVO,
  DocTemplateDetailVO,
  DocTemplateFieldSchema,
  DocTemplatePageItemVO,
  DocumentGovernanceSpec,
  DocumentOutputFormat,
  DocumentRetentionPolicy,
  DocumentWatermarkLayer,
} from '../api/document';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Button,
  Collapse,
  CollapsePanel,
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
  TextArea,
} from 'antdv-next';

import {
  DOC_PERMS,
  downloadDocRecordArtifactApi,
  getAvailableDocSealsApi,
  getDocTemplateDetailApi,
  renderDocTemplateApi,
} from '../api/document';
import {
  DEFAULT_WATERMARK_COLOR_HEX,
  formatDocFileSize,
  resolveDocErrorMessage,
  resolveSealScopeLabel,
  RETENTION_POLICY_OPTIONS,
  WATERMARK_MACRO_CHIPS,
} from '../document-helper';

/**
 * VBen 文档模板单份试渲染与正式套打弹窗：
 * 按模板 Schema 动态生成填报表单，印章/图片仅允许从受权视觉印章库下拉绑定 sealId；
 * 若未接 Gotenberg 则禁用 Word 转 PDF 开关，纯 PDF 模板与 .docx 原格式套打不受影响。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocTemplateRenderModal' });

const props = defineProps<{
  /** 文档中心能力快照。 */
  capabilities: DocCapabilitiesVO;
  /** 目标模板分页项。 */
  templateItem: DocTemplatePageItemVO | null;
}>();

const emit = defineEmits<{
  completed: [result: DocOperationResultVO];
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
const latestResult = ref<DocOperationResultVO | null>(null);

const LOOP_ROW_PLACEHOLDER = '[{"col1":"示例"}]';
const textVars = ref<Record<string, string>>({});
const sealBindings = ref<Record<string, string>>({});
const loopRowsJson = ref<Record<string, string>>({});

const outputFormat = ref<DocumentOutputFormat>('ORIGINAL');
const trial = ref(true);
const retentionPolicy = ref<DocumentRetentionPolicy>('STANDARD');
const bizType = ref('');
const bizNo = ref('');

const watermarkText = ref('');
const watermarkLayer = ref<DocumentWatermarkLayer>('OVERLAY');
const ownerPassword = ref('');
const userPassword = ref('');
const allowPrint = ref(true);
const allowCopy = ref(true);
const activePanels = ref<string[]>([]);

const isWordTemplate = computed(
  () => props.templateItem?.templateType === 'WORD_DOCX',
);
const canConvertToPdf = computed(
  () => !isWordTemplate.value || props.capabilities.pdfConvertAvailable,
);
const canAttachPdfGovernance = computed(
  () => !isWordTemplate.value || outputFormat.value === 'PDF',
);

const regularFields = computed<DocTemplateFieldSchema[]>(() =>
  (detail.value?.fieldSchema ?? []).filter(
    (f) => f.renderKind !== 'IMAGE' && f.renderKind !== 'FLOATING_SEAL',
  ),
);
const sealFields = computed<DocTemplateFieldSchema[]>(() =>
  (detail.value?.fieldSchema ?? []).filter(
    (f) => f.renderKind === 'IMAGE' || f.renderKind === 'FLOATING_SEAL',
  ),
);

function resetState(): void {
  detail.value = null;
  latestResult.value = null;
  errorMessage.value = '';
  outputFormat.value = 'ORIGINAL';
  trial.value = true;
  retentionPolicy.value =
    props.templateItem?.defaultRetentionPolicy ?? 'STANDARD';
  bizType.value = '';
  bizNo.value = '';
  watermarkText.value = '';
  watermarkLayer.value = 'OVERLAY';
  ownerPassword.value = '';
  userPassword.value = '';
  allowPrint.value = true;
  allowCopy.value = true;
  activePanels.value = [];
  textVars.value = {};
  sealBindings.value = {};
  loopRowsJson.value = {};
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
    for (const field of tplDetail.fieldSchema ?? []) {
      if (
        field.renderKind === 'IMAGE' ||
        field.renderKind === 'FLOATING_SEAL'
      ) {
        sealBindings.value[field.name] = '';
      } else if (
        field.renderKind === 'LOOP_ROW' ||
        field.renderKind === 'LOOP_COLUMN'
      ) {
        loopRowsJson.value[field.name] = field.exampleValue || '[]';
      } else {
        textVars.value[field.name] =
          field.defaultValue || field.exampleValue || '';
      }
    }
  } catch (error) {
    errorMessage.value = resolveDocErrorMessage(
      error,
      '加载模板变量定义失败，请重试',
    );
  } finally {
    loading.value = false;
  }
}

function appendMacro(token: string): void {
  const sep = watermarkText.value.trim() ? ' ' : '';
  watermarkText.value = `${watermarkText.value}${sep}${token}`;
}

function buildGovernancePayload(): DocumentGovernanceSpec | null {
  if (!canAttachPdfGovernance.value) {
    return null;
  }
  const hasWatermark = Boolean(watermarkText.value.trim());
  const hasSecurity = Boolean(
    ownerPassword.value.trim() ||
    userPassword.value.trim() ||
    !allowPrint.value ||
    !allowCopy.value,
  );
  if (!hasWatermark && !hasSecurity) {
    return null;
  }
  return {
    security: hasSecurity
      ? {
          allowCopy: allowCopy.value,
          allowModify: false,
          allowPrint: allowPrint.value,
          ownerPassword: ownerPassword.value.trim() || undefined,
          userPassword: userPassword.value.trim() || undefined,
        }
      : null,
    watermark: hasWatermark
      ? {
          colorHex: DEFAULT_WATERMARK_COLOR_HEX,
          layer: watermarkLayer.value,
          opacity: 0.25,
          rotation: -30,
          text: watermarkText.value.trim(),
        }
      : null,
  };
}

async function handleSubmit(): Promise<void> {
  if (!props.templateItem?.id || submitting.value) {
    return;
  }
  errorMessage.value = '';
  const variables: Record<string, unknown> = {};
  for (const field of regularFields.value) {
    if (field.renderKind === 'LOOP_ROW' || field.renderKind === 'LOOP_COLUMN') {
      const raw = loopRowsJson.value[field.name]?.trim() || '[]';
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) {
          errorMessage.value = `循环明细【${field.label || field.name}】须为 JSON 数组`;
          return;
        }
        variables[field.name] = parsed;
      } catch {
        errorMessage.value = `循环明细【${field.label || field.name}】JSON 格式不合法`;
        return;
      }
    } else if (field.renderKind === 'CONDITION') {
      const val = textVars.value[field.name]?.trim().toLowerCase() ?? '';
      variables[field.name] = val === 'true' || val === '1' || val === 'yes';
    } else {
      variables[field.name] = textVars.value[field.name] ?? '';
    }
  }

  const bindings: Record<string, string> = {};
  for (const [key, val] of Object.entries(sealBindings.value)) {
    if (val?.trim()) {
      bindings[key] = val.trim();
    }
  }

  submitting.value = true;
  try {
    const result = await renderDocTemplateApi(props.templateItem.id, {
      bizNo: bizNo.value.trim() || undefined,
      bizType: bizType.value.trim() || undefined,
      governance: buildGovernancePayload(),
      outputFormat: isWordTemplate.value ? outputFormat.value : 'ORIGINAL',
      retentionPolicy: retentionPolicy.value,
      sealBindings: Object.keys(bindings).length > 0 ? bindings : undefined,
      trial: trial.value,
      variables,
    });
    latestResult.value = result;
    message.success(
      `套打完成：${result.filename}（${formatDocFileSize(result.fileSize)}）`,
    );
    emit('completed', result);
  } catch (error) {
    errorMessage.value = resolveDocErrorMessage(
      error,
      '文档套打失败，请核对填报内容与印章权限',
    );
  } finally {
    submitting.value = false;
  }
}

async function handleDownloadLatest(): Promise<void> {
  if (!latestResult.value) {
    return;
  }
  try {
    await downloadDocRecordArtifactApi(
      latestResult.value.recordId,
      latestResult.value.filename,
    );
    message.success(`已触发下载：${latestResult.value.filename}`);
  } catch (error) {
    message.error(resolveDocErrorMessage(error, '下载产物失败，请稍后重试'));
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
</script>

<template>
  <Modal
    v-model:open="open"
    :footer="null"
    :title="`模板套打：${templateItem?.templateName ?? ''}`"
    width="680px"
  >
    <div class="flex flex-col gap-3" data-testid="doc-render-dialog">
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
          v-if="isWordTemplate && !capabilities.pdfConvertAvailable"
          :closable="false"
          show-icon
          title="当前未连接 Gotenberg 转换服务，Word 模板仅支持输出原格式 .docx。"
          type="warning"
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div v-if="isWordTemplate" class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">输出格式</span>
            <RadioGroup v-model:value="outputFormat" size="small">
              <RadioButton value="ORIGINAL">原格式 (.docx)</RadioButton>
              <RadioButton :disabled="!canConvertToPdf" value="PDF">
                一步转 PDF
              </RadioButton>
            </RadioGroup>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">渲染性质</span>
            <div class="flex h-7 items-center gap-2">
              <Switch v-model:checked="trial" size="small" />
              <span class="text-muted-foreground text-xs">
                {{ trial ? '试渲染（短保留期）' : '正式套打' }}
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">保留策略</span>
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

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">业务单号</span>
            <Input
              v-model:value="bizNo"
              placeholder="可选业务关联单号"
              size="small"
            />
          </div>
        </div>

        <div
          v-if="regularFields.length > 0"
          class="border-border bg-muted/20 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
        >
          <div
            v-for="field in regularFields"
            :key="field.name"
            class="flex flex-col gap-1"
            :class="
              field.renderKind === 'LOOP_ROW' ||
              field.renderKind === 'LOOP_COLUMN'
                ? 'sm:col-span-2'
                : ''
            "
          >
            <span class="text-foreground text-xs font-medium">
              {{ field.label || field.name }}
              <span v-if="field.required" class="text-destructive">*</span>
            </span>
            <TextArea
              v-if="
                field.renderKind === 'LOOP_ROW' ||
                field.renderKind === 'LOOP_COLUMN'
              "
              v-model:value="loopRowsJson[field.name]"
              class="font-mono text-xs"
              :placeholder="LOOP_ROW_PLACEHOLDER"
              :rows="3"
            />
            <Input
              v-else
              v-model:value="textVars[field.name]"
              :placeholder="field.exampleValue || field.name"
              size="small"
            />
          </div>
        </div>

        <div
          v-if="sealFields.length > 0"
          class="border-border bg-muted/20 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
        >
          <div
            v-for="field in sealFields"
            :key="field.name"
            class="flex flex-col gap-1"
          >
            <span class="text-foreground text-xs font-medium">
              视觉印章：{{ field.label || field.name }}
            </span>
            <Select
              v-model:value="sealBindings[field.name]"
              allow-clear
              class="w-full"
              placeholder="仅从受权印章库选择 sealId"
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

        <Collapse
          v-if="canAttachPdfGovernance"
          v-model:active-key="activePanels"
        >
          <CollapsePanel
            key="gov"
            header="可选 PDF 安全治理（物理水印 / 256-AES 加密）"
          >
            <div class="flex flex-col gap-3">
              <div class="flex flex-col gap-1.5">
                <div class="text-foreground text-xs font-medium">水印文本</div>
                <Input
                  v-model:value="watermarkText"
                  placeholder="支持插入下方宏变量"
                  size="small"
                />
                <div class="flex flex-wrap gap-1.5">
                  <Button
                    v-for="chip in WATERMARK_MACRO_CHIPS"
                    :key="chip.token"
                    html-type="button"
                    size="small"
                    @click="appendMacro(chip.token)"
                  >
                    + {{ chip.label }}
                  </Button>
                </div>
              </div>

              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <InputPassword
                  v-model:value="ownerPassword"
                  autocomplete="new-password"
                  placeholder="管理口令（ownerPassword，可选）"
                  size="small"
                />
                <InputPassword
                  v-model:value="userPassword"
                  autocomplete="new-password"
                  placeholder="打开口令（userPassword，可选）"
                  size="small"
                />
              </div>

              <div class="flex items-center gap-4 text-xs">
                <label class="flex items-center gap-1.5">
                  <Switch v-model:checked="allowPrint" size="small" />
                  <span>允许打印</span>
                </label>
                <label class="flex items-center gap-1.5">
                  <Switch v-model:checked="allowCopy" size="small" />
                  <span>允许复制</span>
                </label>
              </div>
            </div>
          </CollapsePanel>
        </Collapse>

        <Alert
          v-if="latestResult"
          :closable="false"
          show-icon
          :title="`产物已生成：${latestResult.filename}（${formatDocFileSize(latestResult.fileSize)}）`"
          type="success"
        >
          <template #action>
            <div class="flex items-center gap-2">
              <Button
                html-type="button"
                size="small"
                @click="emit('preview', latestResult)"
              >
                预览
              </Button>
              <Button
                html-type="button"
                size="small"
                type="primary"
                @click="handleDownloadLatest"
              >
                下载
              </Button>
            </div>
          </template>
        </Alert>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button html-type="button" @click="open = false">关闭</Button>
          <Button
            data-testid="doc-render-submit-btn"
            html-type="button"
            :loading="submitting"
            type="primary"
            @click="handleSubmit"
          >
            执行套打
          </Button>
        </div>
      </template>
    </div>
  </Modal>
</template>
