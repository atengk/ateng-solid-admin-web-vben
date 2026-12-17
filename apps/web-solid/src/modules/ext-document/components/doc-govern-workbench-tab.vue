<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocOperationResultVO,
  DocRecordPageItemVO,
  DocSealOptionVO,
  DocumentRedactAreaSpec,
  DocumentRetentionPolicy,
  DocumentSealMatchMode,
  DocumentSealPositionMode,
  DocumentWatermarkLayer,
} from '../api/document';

import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  CollapsePanel,
  Input,
  InputNumber,
  InputPassword,
  message,
  Progress,
  RadioButton,
  RadioGroup,
  Select,
  SelectOption,
  Slider,
  Switch,
  Tag,
} from 'antdv-next';

import {
  DOC_PERMS,
  downloadDocRecordArtifactApi,
  executeDocGovernanceApi,
  fetchRecordPageImageBlobApi,
  fetchUploadSessionPageImageBlobApi,
  getAvailableDocSealsApi,
  getDocRecordPageApi,
} from '../api/document';
import { useDocPdfUpload } from '../composables/use-doc-pdf-upload';
import {
  computePdfPagePtDimensions,
  convertCanvasPointToPdfCoord,
  convertCanvasRectToPdfRedactArea,
  DEFAULT_WATERMARK_COLOR_HEX,
  formatDocFileSize,
  isPdfPreviewRecord,
  parsePageNumbersInput,
  projectPdfRectToCanvasPercent,
  resolveDocErrorMessage,
  resolveSealScopeLabel,
  RETENTION_POLICY_OPTIONS,
  WATERMARK_MACRO_CHIPS,
} from '../document-helper';
import DocGovernDecryptModal from './doc-govern-decrypt-modal.vue';

/**
 * VBen PDF 治理工作台（Tab 3）：
 * 支持「上传新 PDF（≤ 20MB 三模自适应上传）」与「选择已有未清理 PDF 记录」双输入源；
 * 左侧加载单页栅格定位底图（口令仅走 X-Pdf-Password 请求头）支持点选盖章坐标与拖拽框选物理涂黑；
 * 右侧按固定六步安全治理管道编排，底部独立高危去密二次确认弹层。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocGovernWorkbenchTab' });

const props = defineProps<{
  /** 文档中心能力快照。 */
  capabilities: DocCapabilitiesVO;
  /** 从台账「二次治理」跳转带入的既有 PDF 记录。 */
  initialSourceRecord: DocRecordPageItemVO | null;
}>();

const emit = defineEmits<{
  initialSourceConsumed: [];
  previewResult: [result: DocOperationResultVO];
  recordCreated: [];
}>();

const { hasAccessByCodes } = useAccess();
const canExecuteGovern = computed(() =>
  hasAccessByCodes([DOC_PERMS.GOVERN_EXECUTE]),
);
const canDecrypt = computed(() => hasAccessByCodes([DOC_PERMS.GOVERN_DECRYPT]));
const canUsePermanent = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_PERMANENT]),
);

const pdfUpload = useDocPdfUpload();
const fileInputRef = ref<HTMLInputElement | null>(null);
const canvasStageRef = ref<HTMLDivElement | null>(null);

const sourceMode = ref<'record' | 'upload'>('upload');
const recordOptions = ref<DocRecordPageItemVO[]>([]);
const selectedRecordId = ref('');
const availableSeals = ref<DocSealOptionVO[]>([]);

const pageNo = ref(1);
const previewDpi = ref(120);
const pageImageUrl = ref('');
const pageImageLoading = ref(false);
const pageImageError = ref('');
const pageWidthPt = ref(595.28);
const pageHeightPt = ref(841.89);
let pageImageController: AbortController | null = null;

const pickMode = ref<'redact' | 'seal'>('seal');
const isDragging = ref(false);
const dragStart = reactive({ x: 0, y: 0 });
const dragCurrent = reactive({ x: 0, y: 0 });

const activePanels = ref<string[]>(['seal', 'watermark']);
const sourcePassword = ref('');
const flattenForms = ref(false);

const redactKeywordsInput = ref('');
const redactIgnoreCase = ref(true);
const stripMetadata = ref(false);
const redactAreas = ref<DocumentRedactAreaSpec[]>([]);

const sealEnabled = ref(false);
const sealForm = reactive<{
  heightPt: number;
  ignoreCase: boolean;
  keyword: string;
  matchMode: DocumentSealMatchMode;
  offsetX: number;
  offsetY: number;
  pageNo: number;
  positionMode: DocumentSealPositionMode;
  sealId: string;
  targetPagesText: string;
  widthPt: number;
  x: number;
  y: number;
}>({
  heightPt: 119,
  ignoreCase: true,
  keyword: '',
  matchMode: 'FIRST',
  offsetX: 0,
  offsetY: 0,
  pageNo: 1,
  positionMode: 'COORDINATE',
  sealId: '',
  targetPagesText: '',
  widthPt: 119,
  x: 120,
  y: 120,
});

const watermarkEnabled = ref(false);
const watermarkForm = reactive<{
  colorHex: string;
  fontSize: number;
  layer: DocumentWatermarkLayer;
  opacity: number;
  rotation: number;
  skipPagesText: string;
  targetPagesText: string;
  text: string;
}>({
  colorHex: DEFAULT_WATERMARK_COLOR_HEX,
  fontSize: 18,
  layer: 'OVERLAY',
  opacity: 0.25,
  rotation: -30,
  skipPagesText: '',
  targetPagesText: '',
  text: '',
});

const securityEnabled = ref(false);
const securityForm = reactive({
  allowCopy: false,
  allowModify: false,
  allowPrint: true,
  ownerPassword: '',
  userPassword: '',
});

const retentionPolicy = ref<DocumentRetentionPolicy>('STANDARD');
const executing = ref(false);
const executeError = ref('');
const latestResult = ref<DocOperationResultVO | null>(null);
const decryptModalOpen = ref(false);

const selectedRecord = computed(() =>
  recordOptions.value.find((item) => item.id === selectedRecordId.value),
);

const activeSourceLabel = computed(() => {
  if (sourceMode.value === 'upload') {
    return pdfUpload.uploadedFileName.value;
  }
  return (
    selectedRecord.value?.artifactFilename ||
    selectedRecord.value?.recordNo ||
    selectedRecordId.value
  );
});

const hasActiveSource = computed(() =>
  sourceMode.value === 'upload'
    ? Boolean(pdfUpload.uploadToken.value)
    : Boolean(selectedRecordId.value),
);

const currentPageRedactAreas = computed(() =>
  redactAreas.value.filter((area) => area.pageNo === pageNo.value),
);

const dragBoxStyle = computed(() => {
  if (!isDragging.value) {
    return undefined;
  }
  const left = Math.min(dragStart.x, dragCurrent.x);
  const top = Math.min(dragStart.y, dragCurrent.y);
  const width = Math.abs(dragCurrent.x - dragStart.x);
  const height = Math.abs(dragCurrent.y - dragStart.y);
  return {
    height: `${height}px`,
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
  };
});

const sealMarkerStyle = computed(() => {
  if (
    !sealEnabled.value ||
    sealForm.positionMode !== 'COORDINATE' ||
    sealForm.pageNo !== pageNo.value
  ) {
    return undefined;
  }
  return projectPdfRectToCanvasPercent(
    {
      height: sealForm.heightPt,
      pageNo: sealForm.pageNo,
      width: sealForm.widthPt,
      x: sealForm.x,
      y: sealForm.y,
    },
    pageWidthPt.value,
    pageHeightPt.value,
  );
});

function revokePageImageUrl(): void {
  if (pageImageController) {
    pageImageController.abort();
    pageImageController = null;
  }
  if (
    pageImageUrl.value &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(pageImageUrl.value);
  }
  pageImageUrl.value = '';
}

async function loadReferenceData(): Promise<void> {
  const [seals, recordsPage] = await Promise.all([
    getAvailableDocSealsApi().catch(() => []),
    getDocRecordPageApi({ artifactCleaned: 0, current: 1, size: 50 }).catch(
      () => null,
    ),
  ]);
  availableSeals.value = seals;
  if (!sealForm.sealId && seals.length > 0 && seals[0]) {
    sealForm.sealId = seals[0].id;
    sealForm.widthPt = Number(seals[0].defaultWidthPt) || 119;
    sealForm.heightPt = Number(seals[0].defaultHeightPt) || 119;
  }
  const pdfRows = (recordsPage?.records ?? []).filter(
    (item) => !item.artifactCleaned && isPdfPreviewRecord(item),
  );
  recordOptions.value = pdfRows;
}

async function loadPageImage(): Promise<void> {
  revokePageImageUrl();
  pageImageError.value = '';
  if (!hasActiveSource.value) {
    return;
  }
  const controller = new AbortController();
  pageImageController = controller;
  pageImageLoading.value = true;
  try {
    const dpi = Math.min(
      previewDpi.value,
      props.capabilities.previewImageMaxDpi || 150,
    );
    const blob =
      sourceMode.value === 'upload'
        ? await fetchUploadSessionPageImageBlobApi(
            pdfUpload.uploadToken.value,
            pageNo.value,
            {
              dpi,
              signal: controller.signal,
              sourcePassword: sourcePassword.value,
            },
          )
        : await fetchRecordPageImageBlobApi(
            selectedRecordId.value,
            pageNo.value,
            {
              dpi,
              signal: controller.signal,
              sourcePassword: sourcePassword.value,
            },
          );
    if (controller.signal.aborted || pageImageController !== controller) {
      return;
    }
    if (
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      pageImageUrl.value = URL.createObjectURL(blob);
    }
  } catch (error) {
    if (controller.signal.aborted) {
      return;
    }
    pageImageError.value = resolveDocErrorMessage(
      error,
      '加载定位底图失败（若为加密 PDF 请先在右侧填入源口令后重试）',
    );
  } finally {
    if (pageImageController === controller) {
      pageImageLoading.value = false;
    }
  }
}

function handlePageImageLoad(event: Event): void {
  const img = event.target as HTMLImageElement;
  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
    const dpi = Math.min(
      previewDpi.value,
      props.capabilities.previewImageMaxDpi || 150,
    );
    const dims = computePdfPagePtDimensions(
      img.naturalWidth,
      img.naturalHeight,
      dpi,
    );
    pageWidthPt.value = dims.widthPt;
    pageHeightPt.value = dims.heightPt;
  }
}

function triggerUploadPick(): void {
  fileInputRef.value?.click();
}

async function handleUploadFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  redactAreas.value = [];
  latestResult.value = null;
  pageNo.value = 1;
  const token = await pdfUpload.uploadFile(
    file,
    props.capabilities.maxPdfInputBytes,
  );
  if (token) {
    message.success(`上传完成（${file.name}），正在渲染第 1 页定位底图`);
    await loadPageImage();
  }
}

function handleSealSelectChange(sealId: unknown): void {
  const found = availableSeals.value.find(
    (item) => item.id === String(sealId ?? ''),
  );
  if (found) {
    sealForm.widthPt = Number(found.defaultWidthPt) || 119;
    sealForm.heightPt = Number(found.defaultHeightPt) || 119;
  }
}

function getRelativeStagePoint(event: MouseEvent): null | {
  displayHeight: number;
  displayWidth: number;
  x: number;
  y: number;
} {
  const stage = canvasStageRef.value;
  if (!stage) {
    return null;
  }
  const rect = stage.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  return {
    displayHeight: rect.height,
    displayWidth: rect.width,
    x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
    y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
  };
}

function handleStageMouseDown(event: MouseEvent): void {
  if (!pageImageUrl.value) {
    return;
  }
  const point = getRelativeStagePoint(event);
  if (!point) {
    return;
  }
  if (pickMode.value === 'seal') {
    const coord = convertCanvasPointToPdfCoord({
      displayHeight: point.displayHeight,
      displayWidth: point.displayWidth,
      offsetX: point.x,
      offsetY: point.y,
      pageHeightPt: pageHeightPt.value,
      pageWidthPt: pageWidthPt.value,
      stampHeightPt: sealForm.heightPt,
      stampWidthPt: sealForm.widthPt,
    });
    sealEnabled.value = true;
    sealForm.positionMode = 'COORDINATE';
    sealForm.pageNo = pageNo.value;
    sealForm.x = coord.x;
    sealForm.y = coord.y;
    if (!activePanels.value.includes('seal')) {
      activePanels.value.push('seal');
    }
    return;
  }
  isDragging.value = true;
  dragStart.x = point.x;
  dragStart.y = point.y;
  dragCurrent.x = point.x;
  dragCurrent.y = point.y;
}

function handleStageMouseMove(event: MouseEvent): void {
  if (!isDragging.value) {
    return;
  }
  const point = getRelativeStagePoint(event);
  if (!point) {
    return;
  }
  dragCurrent.x = point.x;
  dragCurrent.y = point.y;
}

function handleStageMouseUp(event: MouseEvent): void {
  if (!isDragging.value) {
    return;
  }
  isDragging.value = false;
  const point = getRelativeStagePoint(event);
  if (!point) {
    return;
  }
  const left = Math.min(dragStart.x, point.x);
  const top = Math.min(dragStart.y, point.y);
  const width = Math.abs(point.x - dragStart.x);
  const height = Math.abs(point.y - dragStart.y);
  if (width < 6 || height < 6) {
    return;
  }
  const area = convertCanvasRectToPdfRedactArea({
    displayHeight: point.displayHeight,
    displayWidth: point.displayWidth,
    height,
    left,
    pageHeightPt: pageHeightPt.value,
    pageNo: pageNo.value,
    pageWidthPt: pageWidthPt.value,
    top,
    width,
  });
  redactAreas.value.push(area);
  if (!activePanels.value.includes('redact')) {
    activePanels.value.push('redact');
  }
}

function removeRedactArea(index: number): void {
  redactAreas.value.splice(index, 1);
}

function appendWatermarkMacro(token: string): void {
  const sep = watermarkForm.text.trim() ? ' ' : '';
  watermarkForm.text = `${watermarkForm.text}${sep}${token}`;
  watermarkEnabled.value = true;
}

function handleChangePage(delta: number): void {
  const next = Math.max(
    1,
    Math.min(props.capabilities.maxPdfPages || 50, pageNo.value + delta),
  );
  if (next === pageNo.value) {
    return;
  }
  pageNo.value = next;
  void loadPageImage();
}

async function handleExecuteGovernance(): Promise<void> {
  if (!hasActiveSource.value || executing.value) {
    executeError.value = '请先上传待治理 PDF 或选择已有 PDF 记录';
    return;
  }
  executeError.value = '';

  const redactKeywords = redactKeywordsInput.value
    .split(/[\n,，]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const hasRedact =
    redactKeywords.length > 0 ||
    redactAreas.value.length > 0 ||
    stripMetadata.value;

  const seals = [];
  if (sealEnabled.value) {
    if (!sealForm.sealId) {
      executeError.value = '已启用视觉盖章，请先选择受权印章';
      return;
    }
    if (sealForm.positionMode === 'KEYWORD' && !sealForm.keyword.trim()) {
      executeError.value = '关键字盖章模式下请输入检索关键字';
      return;
    }
    seals.push({
      heightPt: sealForm.heightPt,
      ignoreCase: sealForm.ignoreCase,
      keyword:
        sealForm.positionMode === 'KEYWORD'
          ? sealForm.keyword.trim()
          : undefined,
      matchMode:
        sealForm.positionMode === 'KEYWORD' ? sealForm.matchMode : undefined,
      offsetX:
        sealForm.positionMode === 'KEYWORD' ? sealForm.offsetX : undefined,
      offsetY:
        sealForm.positionMode === 'KEYWORD' ? sealForm.offsetY : undefined,
      pageNo:
        sealForm.positionMode === 'COORDINATE' ? sealForm.pageNo : undefined,
      positionMode: sealForm.positionMode,
      sealId: sealForm.sealId,
      targetPages:
        sealForm.positionMode === 'CROSS_PAGE'
          ? parsePageNumbersInput(
              sealForm.targetPagesText,
              props.capabilities.maxPdfPages,
            )
          : undefined,
      widthPt: sealForm.widthPt,
      x: sealForm.positionMode === 'COORDINATE' ? sealForm.x : undefined,
      y: sealForm.positionMode === 'COORDINATE' ? sealForm.y : undefined,
    });
  }

  const hasWatermark =
    watermarkEnabled.value && Boolean(watermarkForm.text.trim());
  const hasSecurity =
    securityEnabled.value &&
    Boolean(
      securityForm.ownerPassword.trim() ||
      securityForm.userPassword.trim() ||
      !securityForm.allowPrint ||
      !securityForm.allowCopy,
    );

  executing.value = true;
  try {
    const result = await executeDocGovernanceApi({
      governance: {
        flattenForms: flattenForms.value,
        redact: hasRedact
          ? {
              areas: redactAreas.value,
              ignoreCase: redactIgnoreCase.value,
              keywords: redactKeywords,
              stripMetadata: stripMetadata.value,
            }
          : null,
        seals,
        security: hasSecurity
          ? {
              allowCopy: securityForm.allowCopy,
              allowModify: securityForm.allowModify,
              allowPrint: securityForm.allowPrint,
              ownerPassword: securityForm.ownerPassword.trim() || undefined,
              userPassword: securityForm.userPassword.trim() || undefined,
            }
          : null,
        sourcePassword: sourcePassword.value.trim() || undefined,
        watermark: hasWatermark
          ? {
              colorHex: watermarkForm.colorHex,
              fontSize: watermarkForm.fontSize,
              layer: watermarkForm.layer,
              opacity: watermarkForm.opacity,
              rotation: watermarkForm.rotation,
              skipPages: parsePageNumbersInput(
                watermarkForm.skipPagesText,
                props.capabilities.maxPdfPages,
              ),
              targetPages: parsePageNumbersInput(
                watermarkForm.targetPagesText,
                props.capabilities.maxPdfPages,
              ),
              text: watermarkForm.text.trim(),
            }
          : null,
      },
      retentionPolicy: retentionPolicy.value,
      sourceRecordId:
        sourceMode.value === 'record' ? selectedRecordId.value : undefined,
      uploadToken:
        sourceMode.value === 'upload' ? pdfUpload.uploadToken.value : undefined,
    });
    latestResult.value = result;
    message.success(
      `PDF 安全治理完成：${result.filename}（${formatDocFileSize(result.fileSize)}）`,
    );
    emit('recordCreated');
    await loadReferenceData();
  } catch (error) {
    executeError.value = resolveDocErrorMessage(
      error,
      'PDF 安全治理执行失败，请检查口令与参数',
    );
  } finally {
    executing.value = false;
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

function handleDecryptCompleted(result: DocOperationResultVO): void {
  latestResult.value = result;
  emit('recordCreated');
  void loadReferenceData();
}

watch(
  () => props.initialSourceRecord,
  (record) => {
    if (!record) {
      return;
    }
    sourceMode.value = 'record';
    selectedRecordId.value = record.id;
    if (!recordOptions.value.some((item) => item.id === record.id)) {
      recordOptions.value.unshift(record);
    }
    redactAreas.value = [];
    pageNo.value = 1;
    void loadPageImage();
    emit('initialSourceConsumed');
  },
  { immediate: true },
);

watch(sourceMode, () => {
  revokePageImageUrl();
  redactAreas.value = [];
  if (hasActiveSource.value) {
    pageNo.value = 1;
    void loadPageImage();
  }
});

watch(selectedRecordId, (nextId) => {
  if (sourceMode.value === 'record' && nextId) {
    pageNo.value = 1;
    void loadPageImage();
  }
});

onMounted(() => {
  void loadReferenceData();
});

onBeforeUnmount(() => {
  revokePageImageUrl();
});
</script>

<template>
  <div
    class="border-border bg-card flex h-full min-h-0 flex-col gap-3 overflow-y-auto rounded-md border p-4"
    data-testid="doc-govern-workbench"
  >
    <div
      class="border-border flex flex-wrap items-center justify-between gap-3 border-b pb-3"
    >
      <RadioGroup
        v-model:value="sourceMode"
        data-testid="doc-govern-source-tabs"
        size="small"
      >
        <RadioButton value="upload">上传新 PDF（≤ 20MB）</RadioButton>
        <RadioButton value="record">选取已有 PDF 记录</RadioButton>
      </RadioGroup>

      <Button
        v-if="canDecrypt"
        danger
        data-testid="doc-govern-open-decrypt-btn"
        html-type="button"
        size="small"
        @click="decryptModalOpen = true"
      >
        高危：PDF 去密导出
      </Button>
    </div>

    <div v-if="sourceMode === 'upload'" class="flex flex-col gap-2">
      <input
        ref="fileInputRef"
        accept=".pdf,application/pdf"
        class="sr-only"
        data-testid="doc-govern-upload-input"
        type="file"
        @change="handleUploadFileChange"
      />
      <div class="flex flex-wrap items-center gap-3">
        <Button
          html-type="button"
          :loading="pdfUpload.uploading.value"
          type="primary"
          @click="triggerUploadPick"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:upload-filled" />
          </template>
          选择待治理 PDF（≤ 20MB）
        </Button>
        <Button
          v-if="pdfUpload.uploading.value"
          html-type="button"
          size="small"
          @click="pdfUpload.cancel()"
        >
          取消上传
        </Button>
        <span
          v-if="pdfUpload.uploadedFileName.value"
          class="text-muted-foreground text-xs"
        >
          已选：<strong class="text-foreground">{{
            pdfUpload.uploadedFileName.value
          }}</strong>
          （{{ formatDocFileSize(pdfUpload.uploadedFileSize.value) }}）
          <Tag v-if="pdfUpload.uploadMode.value" class="ml-1">
            {{ pdfUpload.uploadMode.value }}
          </Tag>
        </span>
      </div>
      <Progress
        v-if="pdfUpload.uploading.value || pdfUpload.progress.value > 0"
        :percent="pdfUpload.progress.value"
        size="small"
      />
      <Alert
        v-if="pdfUpload.errorMessage.value"
        :closable="false"
        show-icon
        :title="pdfUpload.errorMessage.value"
        type="error"
      />
    </div>

    <div v-else class="flex flex-wrap items-center gap-2">
      <Select
        v-model:value="selectedRecordId"
        allow-clear
        class="min-w-[320px] flex-1"
        placeholder="选择未清理的有效 PDF 归档记录"
        show-search
      >
        <SelectOption
          v-for="item in recordOptions"
          :key="item.id"
          :value="item.id"
        >
          {{ item.artifactFilename || item.recordNo }}（{{
            formatDocFileSize(item.artifactFileSize)
          }}）
        </SelectOption>
      </Select>
      <Button html-type="button" @click="loadReferenceData">刷新列表</Button>
    </div>

    <div class="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
      <!-- 左侧：单页栅格定位底图画布 -->
      <section
        class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3 lg:col-span-7"
        data-testid="doc-govern-page-canvas"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <RadioGroup v-model:value="pickMode" size="small">
            <RadioButton value="seal">点选盖章坐标</RadioButton>
            <RadioButton value="redact">拖拽涂黑框选</RadioButton>
          </RadioGroup>

          <div class="flex items-center gap-2 text-xs">
            <Button
              :disabled="pageNo <= 1 || !hasActiveSource"
              html-type="button"
              size="small"
              @click="handleChangePage(-1)"
            >
              上一页
            </Button>
            <span class="font-mono tabular-nums">第 {{ pageNo }} 页</span>
            <Button
              :disabled="!hasActiveSource"
              html-type="button"
              size="small"
              @click="handleChangePage(1)"
            >
              下一页
            </Button>
            <Button
              :disabled="!hasActiveSource"
              html-type="button"
              :loading="pageImageLoading"
              size="small"
              @click="loadPageImage"
            >
              重绘底图
            </Button>
          </div>
        </div>

        <Alert
          v-if="pageImageError"
          :closable="false"
          show-icon
          :title="pageImageError"
          type="warning"
        />

        <div
          class="border-border bg-background relative flex min-h-[380px] flex-1 items-center justify-center overflow-auto rounded-md border p-2"
        >
          <div
            v-if="pageImageUrl"
            ref="canvasStageRef"
            class="relative inline-block cursor-crosshair select-none"
            @mousedown="handleStageMouseDown"
            @mousemove="handleStageMouseMove"
            @mouseup="handleStageMouseUp"
          >
            <img
              alt="PDF 定位底图预览"
              class="block max-h-[560px] w-auto object-contain"
              draggable="false"
              :src="pageImageUrl"
              @load="handlePageImageLoad"
            />

            <div
              v-if="sealMarkerStyle"
              class="border-destructive bg-destructive/15 text-destructive pointer-events-none absolute flex items-center justify-center border-2 border-dashed text-[10px] font-semibold"
              :style="sealMarkerStyle"
            >
              盖章锚点
            </div>

            <div
              v-for="(area, idx) in currentPageRedactAreas"
              :key="idx"
              class="bg-foreground/75 pointer-events-none absolute"
              :style="
                projectPdfRectToCanvasPercent(area, pageWidthPt, pageHeightPt)
              "
            ></div>

            <div
              v-if="dragBoxStyle"
              class="border-primary bg-primary/20 pointer-events-none absolute border-2"
              :style="dragBoxStyle"
            ></div>
          </div>

          <p
            v-else-if="!pageImageLoading"
            class="text-muted-foreground m-0 text-xs"
          >
            上传新 PDF 或选取已有 PDF 记录后，此处渲染单页栅格定位底图。
          </p>
        </div>

        <div
          class="text-muted-foreground flex flex-wrap justify-between text-xs"
        >
          <span>逻辑尺寸：{{ pageWidthPt }} × {{ pageHeightPt }} pt</span>
          <span>
            当前涂黑框：{{ redactAreas.length }} 处（点击左侧即可拾取左下角原点
            PDF 磅值坐标）
          </span>
        </div>
      </section>

      <!-- 右侧：固定 6 步安全治理管道编排 -->
      <section class="flex flex-col gap-3 lg:col-span-5">
        <Collapse v-model:active-key="activePanels">
          <CollapsePanel
            key="source"
            header="1. 源文档口令（可选，仅内存校验）"
          >
            <InputPassword
              v-model:value="sourcePassword"
              autocomplete="new-password"
              placeholder="若源 PDF 已加密请输入打开口令"
              size="small"
            />
          </CollapsePanel>

          <CollapsePanel key="flatten" header="2. AcroForm 表单展平">
            <div class="flex items-center gap-2 text-xs">
              <Switch v-model:checked="flattenForms" size="small" />
              <span class="text-muted-foreground">
                固化表单输入内容防止后续篡改
              </span>
            </div>
          </CollapsePanel>

          <CollapsePanel key="redact" header="3. 物理涂黑脱敏与元数据剥离">
            <div class="flex flex-col gap-2">
              <Input
                v-model:value="redactKeywordsInput"
                placeholder="涂黑关键字（逗号或换行分隔）"
                size="small"
              />
              <div class="flex flex-wrap items-center gap-4 text-xs">
                <Checkbox v-model:checked="redactIgnoreCase">
                  忽略大小写
                </Checkbox>
                <Checkbox v-model:checked="stripMetadata">
                  剥离文档元数据
                </Checkbox>
              </div>
              <div v-if="redactAreas.length > 0" class="flex flex-wrap gap-1.5">
                <Tag
                  v-for="(area, idx) in redactAreas"
                  :key="idx"
                  closable
                  color="error"
                  @close="removeRedactArea(idx)"
                >
                  P{{ area.pageNo }} ({{ area.x }}, {{ area.y }})
                  {{ area.width }}×{{ area.height }}pt
                </Tag>
              </div>
            </div>
          </CollapsePanel>

          <CollapsePanel
            key="seal"
            header="4. 视觉盖章（坐标 / 关键字 / 骑缝）"
          >
            <div class="flex flex-col gap-2">
              <div class="flex items-center gap-2 text-xs">
                <Switch v-model:checked="sealEnabled" size="small" />
                <span>启用视觉盖章</span>
              </div>

              <template v-if="sealEnabled">
                <Select
                  v-model:value="sealForm.sealId"
                  class="w-full"
                  placeholder="选择受权视觉印章"
                  size="small"
                  @change="handleSealSelectChange"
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

                <RadioGroup v-model:value="sealForm.positionMode" size="small">
                  <RadioButton value="COORDINATE">坐标</RadioButton>
                  <RadioButton value="KEYWORD">关键字</RadioButton>
                  <RadioButton value="CROSS_PAGE">骑缝</RadioButton>
                </RadioGroup>

                <div
                  v-if="sealForm.positionMode === 'COORDINATE'"
                  class="grid grid-cols-3 gap-2"
                >
                  <InputNumber
                    v-model:value="sealForm.pageNo"
                    class="w-full"
                    :min="1"
                    placeholder="页码"
                    size="small"
                  />
                  <InputNumber
                    v-model:value="sealForm.x"
                    class="w-full"
                    :min="0"
                    placeholder="X(pt)"
                    size="small"
                  />
                  <InputNumber
                    v-model:value="sealForm.y"
                    class="w-full"
                    :min="0"
                    placeholder="Y(pt)"
                    size="small"
                  />
                </div>

                <div
                  v-else-if="sealForm.positionMode === 'KEYWORD'"
                  class="flex flex-col gap-2"
                >
                  <Input
                    v-model:value="sealForm.keyword"
                    placeholder="定位关键字，如 盖章处"
                    size="small"
                  />
                  <Select v-model:value="sealForm.matchMode" size="small">
                    <SelectOption value="FIRST">首次命中</SelectOption>
                    <SelectOption value="LAST">末次命中</SelectOption>
                    <SelectOption value="ALL">全部命中</SelectOption>
                  </Select>
                </div>

                <Input
                  v-else
                  v-model:value="sealForm.targetPagesText"
                  placeholder="骑缝页码（留空全部，如 1-5）"
                  size="small"
                />
              </template>
            </div>
          </CollapsePanel>

          <CollapsePanel key="watermark" header="5. 防泄密物理水印">
            <div class="flex flex-col gap-2">
              <div class="flex items-center gap-2 text-xs">
                <Switch v-model:checked="watermarkEnabled" size="small" />
                <span>启用平铺水印</span>
              </div>
              <template v-if="watermarkEnabled">
                <Input
                  v-model:value="watermarkForm.text"
                  placeholder="水印文本（支持宏变量）"
                  size="small"
                />
                <div class="flex flex-wrap gap-1">
                  <Button
                    v-for="chip in WATERMARK_MACRO_CHIPS"
                    :key="chip.token"
                    html-type="button"
                    size="small"
                    @click="appendWatermarkMacro(chip.token)"
                  >
                    +{{ chip.label }}
                  </Button>
                </div>
                <div class="flex items-center gap-2 text-xs">
                  <span>透明度</span>
                  <Slider
                    v-model:value="watermarkForm.opacity"
                    class="flex-1"
                    :max="0.9"
                    :min="0.05"
                    :step="0.05"
                  />
                </div>
              </template>
            </div>
          </CollapsePanel>

          <CollapsePanel key="security" header="6. 256-AES 加密保护">
            <div class="flex flex-col gap-2">
              <div class="flex items-center gap-2 text-xs">
                <Switch v-model:checked="securityEnabled" size="small" />
                <span>启用输出口令与权限保护</span>
              </div>
              <template v-if="securityEnabled">
                <InputPassword
                  v-model:value="securityForm.ownerPassword"
                  autocomplete="new-password"
                  placeholder="管理口令（ownerPassword）"
                  size="small"
                />
                <InputPassword
                  v-model:value="securityForm.userPassword"
                  autocomplete="new-password"
                  placeholder="打开口令（userPassword）"
                  size="small"
                />
                <div class="flex flex-wrap gap-3 text-xs">
                  <Checkbox v-model:checked="securityForm.allowPrint">
                    允许打印
                  </Checkbox>
                  <Checkbox v-model:checked="securityForm.allowCopy">
                    允许复制
                  </Checkbox>
                  <Checkbox v-model:checked="securityForm.allowModify">
                    允许修改
                  </Checkbox>
                </div>
              </template>
            </div>
          </CollapsePanel>
        </Collapse>

        <div
          class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="text-foreground text-xs font-medium">产物保留策略</div>
            <Select v-model:value="retentionPolicy" class="w-48" size="small">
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

          <Alert
            v-if="executeError"
            :closable="false"
            show-icon
            :title="executeError"
            type="error"
          />

          <Button
            v-if="canExecuteGovern"
            block
            data-testid="doc-govern-execute-btn"
            :disabled="!hasActiveSource"
            html-type="button"
            :loading="executing"
            type="primary"
            @click="handleExecuteGovernance"
          >
            执行固定六步安全治理管道
          </Button>
        </div>

        <Alert
          v-if="latestResult"
          :closable="false"
          show-icon
          :title="`治理完成：${latestResult.filename}（${formatDocFileSize(latestResult.fileSize)}）`"
          type="success"
        >
          <template #action>
            <div class="flex items-center gap-1.5">
              <Button
                html-type="button"
                size="small"
                @click="emit('previewResult', latestResult)"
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
      </section>
    </div>

    <DocGovernDecryptModal
      v-model:open="decryptModalOpen"
      :source-label="activeSourceLabel"
      :source-record-id="sourceMode === 'record' ? selectedRecordId : undefined"
      :upload-token="
        sourceMode === 'upload' ? pdfUpload.uploadToken.value : undefined
      "
      @completed="handleDecryptCompleted"
    />
  </div>
</template>
