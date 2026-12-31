<script lang="ts" setup>
import type {
  ExtFileVO,
  FileAccessUrlVO,
  FileTextPreviewVO,
} from '../api/file';
import type { FilePreviewKind } from '../file-helper';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Image, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import { getExtFileAccessUrlApi, getExtFileTextPreviewApi } from '../api/file';
import {
  copyFileAccessUrlText,
  formatFileSize,
  resolveFilePreviewKind,
  triggerBrowserFileOpen,
} from '../file-helper';

/**
 * 文件安全在线预览弹窗：
 * 支持图片原生展示、PDF 内嵌 iframe 渲染以及纯文本安全文本节点展示（严禁原始 HTML 注入渲染）。
 *
 * @author Ateng
 * @since 2026-12-04
 */
defineOptions({ name: 'ExtFilePreviewModal' });

export interface ExtFilePreviewModalData {
  file: ExtFileVO;
}

const { hasAccessByCodes } = useAccess();
const currentFile = ref<ExtFileVO | null>(null);
const previewKind = ref<FilePreviewKind>('unsupported');
const accessInfo = ref<FileAccessUrlVO | null>(null);
const textPreview = ref<FileTextPreviewVO | null>(null);
const loading = ref(false);
const loadError = ref('');
const actionLoading = ref(false);
let openSeq = 0;

const canDownload = computed(() => hasAccessByCodes(['ext:file:download']));

const [Modal, modalApi] = useVbenModal<ExtFilePreviewModalData>({
  cancelText: $t('extFile.actions.close'),
  class: 'w-[820px]',
  destroyOnClose: true,
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      openSeq += 1;
      currentFile.value = null;
      previewKind.value = 'unsupported';
      accessInfo.value = null;
      textPreview.value = null;
      loading.value = false;
      loadError.value = '';
      return;
    }

    const data = modalApi.getData() as ExtFilePreviewModalData | undefined;
    if (!data?.file) {
      return;
    }

    modalApi.setState({
      title: `${$t('extFile.previewModal.title')} - ${data.file.originalName}`,
    });
    await loadPreview(data.file);
  },
  showConfirmButton: false,
  title: $t('extFile.previewModal.title'),
});

async function loadPreview(file: ExtFileVO): Promise<void> {
  const currentSeq = ++openSeq;
  currentFile.value = file;
  previewKind.value = resolveFilePreviewKind(file);
  accessInfo.value = null;
  textPreview.value = null;
  loadError.value = '';

  if (previewKind.value === 'unsupported') {
    return;
  }

  loading.value = true;
  try {
    if (previewKind.value === 'text') {
      const loaded = await getExtFileTextPreviewApi(file.id);
      if (currentSeq !== openSeq) {
        return;
      }
      textPreview.value = loaded;
    } else {
      const loaded = await getExtFileAccessUrlApi(file.id, 'inline');
      if (currentSeq !== openSeq) {
        return;
      }
      accessInfo.value = loaded;
    }
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载文件预览内容失败，请尝试下载原文件查看',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

async function ensureAccessInfo(
  disposition: 'attachment' | 'inline',
): Promise<FileAccessUrlVO | null> {
  if (!currentFile.value) {
    return null;
  }
  if (disposition === 'inline' && accessInfo.value) {
    return accessInfo.value;
  }
  const loaded = await getExtFileAccessUrlApi(
    currentFile.value.id,
    disposition,
  );
  if (disposition === 'inline') {
    accessInfo.value = loaded;
  }
  return loaded;
}

async function handleCopyUrl(): Promise<void> {
  if (!currentFile.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    const info = await ensureAccessInfo('inline');
    if (info) {
      await copyFileAccessUrlText(info);
    }
  } finally {
    actionLoading.value = false;
  }
}

async function handleOpenWindow(): Promise<void> {
  if (!currentFile.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    const info = await ensureAccessInfo('inline');
    if (info) {
      triggerBrowserFileOpen(info.url, currentFile.value.originalName, true);
    }
  } finally {
    actionLoading.value = false;
  }
}

async function handleDownloadOriginal(): Promise<void> {
  if (!currentFile.value || !canDownload.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    const info = await ensureAccessInfo('attachment');
    if (info) {
      triggerBrowserFileOpen(info.url, currentFile.value.originalName, false);
    }
  } finally {
    actionLoading.value = false;
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="ext-file-preview-body">
      <div
        v-if="currentFile"
        class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2"
      >
        <div
          class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
        >
          <span class="font-mono">{{
            formatFileSize(currentFile.fileSize)
          }}</span>
          <span>·</span>
          <span class="font-mono">{{ currentFile.contentType }}</span>
          <Tag v-if="accessInfo?.urlType === 'PUBLIC_DIRECT'" color="green">
            {{ $t('extFile.previewModal.publicDirectLabel') }}
          </Tag>
          <Tag v-else-if="accessInfo?.expireAt" color="blue">
            {{ accessInfo.expireAt }}
          </Tag>
          <Tag v-if="textPreview?.charset" color="default">
            {{ textPreview.charset }}
          </Tag>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            data-testid="ext-file-preview-copy"
            :loading="actionLoading"
            size="small"
            @click="handleCopyUrl"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:copy-document" />
            </template>
            {{ $t('extFile.actions.copyUrl') }}
          </Button>
          <Button
            data-testid="ext-file-preview-open"
            :loading="actionLoading"
            size="small"
            @click="handleOpenWindow"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:top-right" />
            </template>
            {{ $t('extFile.previewModal.openWindow') }}
          </Button>
          <Button
            v-if="canDownload"
            data-testid="ext-file-preview-download"
            :loading="actionLoading"
            size="small"
            type="primary"
            @click="handleDownloadOriginal"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:download" />
            </template>
            {{ $t('extFile.previewModal.downloadOriginal') }}
          </Button>
        </div>
      </div>

      <Alert
        v-if="loadError"
        data-testid="ext-file-preview-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-else-if="loading" active :paragraph="{ rows: 8 }" />

      <Alert
        v-else-if="previewKind === 'unsupported'"
        data-testid="ext-file-preview-unsupported"
        show-icon
        :title="$t('extFile.previewModal.unsupported')"
        type="warning"
        variant="outlined"
      />

      <div
        v-else-if="previewKind === 'image' && accessInfo"
        class="flex max-h-[540px] items-center justify-center overflow-auto rounded-md border border-border bg-muted/20 p-3"
        data-testid="ext-file-preview-image-wrap"
      >
        <Image
          :alt="currentFile?.originalName"
          class="max-h-[500px] object-contain"
          :src="accessInfo.url"
        />
      </div>

      <iframe
        v-else-if="previewKind === 'pdf' && accessInfo"
        class="h-[560px] w-full rounded-md border border-border bg-background"
        data-testid="ext-file-preview-pdf"
        :src="accessInfo.url"
        :title="currentFile?.originalName"
      ></iframe>

      <pre
        v-else-if="previewKind === 'text' && textPreview"
        class="m-0 max-h-[540px] overflow-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
        data-testid="ext-file-preview-text"
        >{{ textPreview.content }}</pre>
    </div>
  </Modal>
</template>
