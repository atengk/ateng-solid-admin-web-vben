<script lang="ts" setup>
import type { DocRecordPageItemVO } from '../api/document';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Empty,
  message,
  Modal,
  Skeleton,
  Tag,
} from 'antdv-next';

import {
  downloadDocRecordArtifactApi,
  fetchDocRecordPreviewBlobApi,
} from '../api/document';
import {
  formatDocFileSize,
  isPdfPreviewRecord,
  isValidPdfBlob,
  resolveDocErrorMessage,
  resolvePreviewFileType,
  truncateSha256,
} from '../document-helper';

/**
 * VBen 文档记录同源原生 Blob iframe 预览与打印弹窗（零重型外部文档库依赖）：
 * 对 PDF 记录经 requestClient（自动注入认证/租户头与双态 JSON 异常嗅探）拉取 Blob，
 * 校验 `%PDF-` 魔数或 PDF MIME 后生成内存对象 URL 喂入受 SAMEORIGIN 保护的原生 iframe；
 * 弹窗关闭、记录切换与组件卸载时确定性中止在途请求并 revokeObjectURL 释放内存；
 * 非 PDF 产物（如未接 Gotenberg 产出的 .docx 或批量 .zip）展示友好下载引导视图。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocRecordPreviewModal' });

const props = defineProps<{
  /** 目标归档台账记录。 */
  record: DocRecordPageItemVO | null;
}>();

const open = defineModel<boolean>('open', { default: false });

const iframeRef = ref<HTMLIFrameElement | null>(null);
const loading = ref(false);
const downloading = ref(false);
const errorMessage = ref('');
const blobUrl = ref('');

let fetchController: AbortController | null = null;
let loadSeq = 0;

const previewFileName = computed(
  () =>
    props.record?.artifactFilename ||
    props.record?.sourceFilename ||
    props.record?.recordNo ||
    'document',
);
const previewFileType = computed(() =>
  resolvePreviewFileType(
    props.record?.artifactFilename,
    props.record?.artifactContentType,
  ),
);
const isPdfRecord = computed(() =>
  props.record ? isPdfPreviewRecord(props.record) : false,
);

function revokeCurrentBlobUrl(): void {
  if (
    blobUrl.value &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(blobUrl.value);
  }
  blobUrl.value = '';
}

function cleanupPreview(): void {
  loadSeq += 1;
  if (fetchController) {
    fetchController.abort();
    fetchController = null;
  }
  revokeCurrentBlobUrl();
  loading.value = false;
  errorMessage.value = '';
}

async function loadPdfBlobPreview(record: DocRecordPageItemVO): Promise<void> {
  cleanupPreview();
  if (
    !isPdfPreviewRecord(record) ||
    !record.canPreview ||
    record.artifactCleaned
  ) {
    return;
  }

  const currentSeq = loadSeq;
  const controller = new AbortController();
  fetchController = controller;
  loading.value = true;
  errorMessage.value = '';

  try {
    const blob = await fetchDocRecordPreviewBlobApi(
      record.id,
      controller.signal,
    );
    if (currentSeq !== loadSeq || controller.signal.aborted) {
      return;
    }
    const valid = await isValidPdfBlob(blob);
    if (currentSeq !== loadSeq || controller.signal.aborted) {
      return;
    }
    if (!valid) {
      errorMessage.value =
        '服务端返回的预览载荷不是有效的 PDF 文档，请直接下载核查。';
      return;
    }
    if (
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function'
    ) {
      errorMessage.value =
        '当前浏览器不支持内存对象 URL 预览，请直接下载查看。';
      return;
    }
    blobUrl.value = URL.createObjectURL(blob);
  } catch (error) {
    if (currentSeq !== loadSeq || controller.signal.aborted) {
      return;
    }
    errorMessage.value = resolveDocErrorMessage(
      error,
      '加载文档预览流失败，请尝试下载原文件查看',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
      fetchController = null;
    }
  }
}

async function handleDownload(): Promise<void> {
  if (!props.record?.canDownload || downloading.value) {
    return;
  }
  downloading.value = true;
  try {
    await downloadDocRecordArtifactApi(props.record.id, previewFileName.value);
    message.success(`已触发下载：${previewFileName.value}`);
  } catch (error) {
    message.error(resolveDocErrorMessage(error, '下载文档失败，请稍后重试'));
  } finally {
    downloading.value = false;
  }
}

function handleNativePrint(): void {
  if (!props.record?.canDownload) {
    return;
  }
  const frameWin = iframeRef.value?.contentWindow;
  if (frameWin && typeof frameWin.print === 'function') {
    try {
      frameWin.focus();
      frameWin.print();
      return;
    } catch {
      // 某些浏览器沙箱可能阻断 iframe 打印
    }
  }
  message.warning(
    '当前环境不支持直接打印内嵌视图，请下载后使用本地阅读器打印。',
  );
}

watch(
  [open, () => props.record?.id],
  ([isOpened]) => {
    if (isOpened && props.record) {
      void loadPdfBlobPreview(props.record);
    } else {
      cleanupPreview();
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  cleanupPreview();
});
</script>

<template>
  <Modal
    v-model:open="open"
    :footer="null"
    :title="`文档预览：${previewFileName}`"
    width="86vw"
  >
    <div class="flex flex-col gap-3" data-testid="doc-preview-dialog">
      <div
        v-if="record"
        class="border-border bg-muted/30 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <Tag>{{ previewFileType.toUpperCase() }}</Tag>
          <span class="font-mono">{{ record.recordNo }}</span>
          <span class="tabular-nums">{{
            formatDocFileSize(record.artifactFileSize)
          }}</span>
          <span v-if="record.pageCount > 0" class="tabular-nums">
            {{ record.pageCount }} 页
          </span>
        </div>

        <div class="flex items-center gap-2">
          <Button
            v-if="record.canDownload && isPdfRecord && blobUrl"
            data-testid="doc-preview-print-btn"
            html-type="button"
            size="small"
            @click="handleNativePrint"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:printer" />
            </template>
            原生打印
          </Button>
          <Button
            v-if="record.canDownload && !record.artifactCleaned"
            data-testid="doc-preview-download-btn"
            html-type="button"
            :loading="downloading"
            size="small"
            type="primary"
            @click="handleDownload"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:download" />
            </template>
            下载原文件
          </Button>
        </div>
      </div>

      <Alert
        v-if="record && !record.canDownload"
        :closable="false"
        show-icon
        title="当前仅授予预览权限，禁止打印或下载原文件。"
        type="warning"
      />

      <Alert
        v-if="errorMessage"
        :closable="false"
        data-testid="doc-preview-error"
        show-icon
        :title="errorMessage"
        type="error"
      />

      <div
        v-else-if="loading"
        class="border-border bg-card rounded-md border p-6"
      >
        <Skeleton active :paragraph="{ rows: 10 }" />
      </div>

      <iframe
        v-else-if="record && isPdfRecord && blobUrl"
        ref="iframeRef"
        class="border-border bg-background h-[68vh] min-h-[460px] w-full rounded-md border"
        data-testid="doc-preview-pdf-iframe"
        :src="blobUrl"
        :title="previewFileName"
      ></iframe>

      <div
        v-else-if="record && !isPdfRecord"
        class="border-border bg-card flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-md border p-8 text-center"
        data-testid="doc-preview-download-guide"
      >
        <Empty
          :description="`当前产物格式（.${previewFileType}）暂不支持内联预览，建议直接下载后使用本地应用查看。`"
        >
          <div class="text-muted-foreground mb-3 flex flex-col gap-1 text-xs">
            <span>文件名：{{ previewFileName }}</span>
            <span>
              体积：{{ formatDocFileSize(record.artifactFileSize) }} · SHA-256：
              <span class="font-mono">{{
                truncateSha256(record.artifactSha256)
              }}</span>
            </span>
          </div>
          <Button
            v-if="record.canDownload && !record.artifactCleaned"
            html-type="button"
            :loading="downloading"
            type="primary"
            @click="handleDownload"
          >
            直接下载查看
          </Button>
        </Empty>
      </div>
    </div>
  </Modal>
</template>
