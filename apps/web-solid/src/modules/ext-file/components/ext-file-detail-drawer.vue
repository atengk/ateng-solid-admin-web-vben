<script lang="ts" setup>
import type { ExtFileVO } from '../api/file';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Skeleton,
  Tag,
  Tooltip,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { DictTag } from '#/components';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import { getExtFileAccessUrlApi, getExtFileDetailApi } from '../api/file';
import {
  copyFileAccessUrlText,
  FILE_PERMS,
  formatFileSize,
  isFilePreviewSupported,
  resolveBizScopeMeta,
  triggerBrowserFileOpen,
} from '../file-helper';

/**
 * 文件档案只读详情抽屉（`720px`）：
 * 展示不可变存储元数据、字典标签与业务归属信息，支持在线预览、复制受控链接与下载原文件。
 *
 * @author Ateng
 * @since 2026-12-04
 */
defineOptions({ name: 'ExtFileDetailDrawer' });

const emit = defineEmits<{
  preview: [file: ExtFileVO];
}>();

export interface ExtFileDetailDrawerData {
  fileId: string;
}

const { hasAccessByCodes } = useAccess();
const detail = ref<ExtFileVO | null>(null);
const loading = ref(false);
const loadError = ref('');
const actionLoading = ref(false);
let openSeq = 0;

const previewSupported = computed(() => isFilePreviewSupported(detail.value));
const canDownload = computed(() => hasAccessByCodes([FILE_PERMS.DOWNLOAD]));

const [Drawer, drawerApi] = useVbenDrawer({
  class: 'w-[720px]',
  destroyOnClose: true,
  footer: false,
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      openSeq += 1;
      detail.value = null;
      loading.value = false;
      loadError.value = '';
      return;
    }

    const data = drawerApi.getData() as ExtFileDetailDrawerData | undefined;
    const targetId = data?.fileId;
    if (!targetId) {
      return;
    }

    await loadDetail(targetId);
  },
  title: $t('extFile.detailDrawer.title'),
});

async function loadDetail(fileId: string): Promise<void> {
  const currentSeq = ++openSeq;
  loading.value = true;
  loadError.value = '';
  detail.value = null;

  try {
    const [, loaded] = await Promise.all([
      preloadDicts(['fileCategory', 'fileAccessLevel']),
      getExtFileDetailApi(fileId),
    ]);
    if (currentSeq !== openSeq) {
      return;
    }
    detail.value = loaded;
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载文件详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

function handlePreview(): void {
  if (!detail.value || !canDownload.value || !previewSupported.value) {
    return;
  }
  emit('preview', detail.value);
}

async function handleCopyUrl(): Promise<void> {
  if (!detail.value || !canDownload.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    const access = await getExtFileAccessUrlApi(detail.value.id, 'inline');
    await copyFileAccessUrlText(access);
  } finally {
    actionLoading.value = false;
  }
}

async function handleDownload(): Promise<void> {
  if (!detail.value || !canDownload.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    const access = await getExtFileAccessUrlApi(detail.value.id, 'attachment');
    triggerBrowserFileOpen(access.url, detail.value.originalName, false);
  } finally {
    actionLoading.value = false;
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="ext-file-detail-body">
      <Alert
        v-if="loadError"
        data-testid="ext-file-detail-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="detail">
        <div
          v-if="canDownload"
          class="flex flex-wrap items-center justify-end gap-2"
        >
          <Tooltip
            :title="
              previewSupported
                ? ''
                : $t('extFile.messages.unsupportedPreviewTip')
            "
          >
            <Button
              data-testid="ext-file-detail-preview"
              :disabled="!previewSupported"
              type="primary"
              @click="handlePreview"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:view" />
              </template>
              {{ $t('extFile.actions.preview') }}
            </Button>
          </Tooltip>

          <Button
            data-testid="ext-file-detail-copy"
            :loading="actionLoading"
            @click="handleCopyUrl"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:copy-document" />
            </template>
            {{ $t('extFile.actions.copyUrl') }}
          </Button>

          <Button
            data-testid="ext-file-detail-download"
            :loading="actionLoading"
            @click="handleDownload"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:download" />
            </template>
            {{ $t('extFile.actions.download') }}
          </Button>
        </div>

        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem :label="$t('extFile.detailDrawer.id')" :span="2">
            <span class="font-mono">{{ detail.id }}</span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extFile.detailDrawer.originalName')"
            :span="2"
          >
            <span class="break-all font-medium">{{ detail.originalName }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.fileCategory')">
            <DictTag code="fileCategory" :value="detail.fileCategory" />
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.accessLevel')">
            <DictTag code="fileAccessLevel" :value="detail.accessLevel" />
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.bizScope')">
            <Tag :color="resolveBizScopeMeta(detail.bizScope).color">
              {{ resolveBizScopeMeta(detail.bizScope).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.fileExt')">
            <span class="font-mono">{{ detail.fileExt || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.fileSize')">
            {{ formatFileSize(detail.fileSize) }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.storageType')">
            <span class="font-mono">{{ detail.storageType }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.contentType')">
            <span class="break-all font-mono text-xs">
              {{ detail.contentType }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.uploadUserName')">
            {{ detail.uploadUserName || '--' }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.createTime')">
            <span class="font-mono text-xs">{{ detail.createTime }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.bizType')">
            {{ detail.bizType || '--' }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.bizId')">
            <span class="font-mono">{{ detail.bizId || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extFile.detailDrawer.objectKey')"
            :span="2"
          >
            <span class="break-all font-mono text-xs">
              {{ detail.objectKey }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extFile.detailDrawer.contentSha256')"
            :span="2"
          >
            <span class="break-all font-mono text-xs">
              {{ detail.contentSha256 || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extFile.detailDrawer.etag')" :span="2">
            <span class="break-all font-mono text-xs">
              {{ detail.etag || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extFile.detailDrawer.remark')"
            :span="2"
          >
            <span class="whitespace-pre-wrap break-words">
              {{ detail.remark || '--' }}
            </span>
          </DescriptionsItem>
        </Descriptions>
      </template>
    </div>
  </Drawer>
</template>
