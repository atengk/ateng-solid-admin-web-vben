<script lang="ts" setup>
import type { ExtFileQuery, ExtFileVO } from '../api/file';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import {
  deleteExtFilesApi,
  getExtFileAccessUrlApi,
  getExtFilePageApi,
} from '../api/file';
import {
  createExtFileColumns,
  createExtFileSearchSchema,
} from '../ext-file-config';
import {
  copyFileAccessUrlText,
  FILE_PERMS,
  formatFileSize,
  isFilePreviewSupported,
  MAX_BATCH_DELETE_COUNT,
  normalizeFileSearchQuery,
  resolveBizScopeMeta,
  triggerBrowserFileOpen,
} from '../file-helper';
import ExtFileDetailDrawer from './ext-file-detail-drawer.vue';
import ExtFilePreviewModal from './ext-file-preview-modal.vue';
import ExtFileShareCreateModal from './ext-file-share-create-modal.vue';
import ExtFileUploadModal from './ext-file-upload-modal.vue';

/**
 * 文件台账页签（Tab 1）：
 * 承载 7 项默认折叠检索（含 bizScope 来源筛选）、列定制、只读详情抽屉、多形态安全预览、
 * 受控链接复制、单文件下载、受 `ext:file:share:manage` 控制的分享外链创建、并发上传与批量删除保护；
 * 严格与自研端对齐：预览、复制链接与下载统一受 `ext:file:download` 门控。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'ExtFileLedgerTab' });

const emit = defineEmits<{
  shareCreated: [];
}>();

const { hasAccessByCodes } = useAccess();
const canDownload = computed(() => hasAccessByCodes([FILE_PERMS.DOWNLOAD]));
const canManageShare = computed(() =>
  hasAccessByCodes([FILE_PERMS.SHARE_MANAGE]),
);
const canDelete = computed(() => hasAccessByCodes([FILE_PERMS.DELETE]));

const selectedRows = ref<ExtFileVO[]>([]);
const selectedIds = computed(() => selectedRows.value.map((row) => row.id));

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: ExtFileDetailDrawer,
});

const [PreviewModal, previewModalApi] = useVbenModal({
  connectedComponent: ExtFilePreviewModal,
});

const [UploadModal, uploadModalApi] = useVbenModal({
  connectedComponent: ExtFileUploadModal,
});

const [ShareCreateModal, shareCreateModalApi] = useVbenModal({
  connectedComponent: ExtFileShareCreateModal,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as ExtFileVO[] | undefined) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<ExtFileVO, ExtFileQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createExtFileSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    checkboxConfig: {
      reserve: false,
    },
    columns: createExtFileColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const filters = normalizeFileSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getExtFilePageApi(query as ExtFileQuery),
            preloadDicts(['fileCategory', 'fileAccessLevel']),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

function openUploadModal(): void {
  uploadModalApi.open();
}

function openDetailDrawer(row: ExtFileVO): void {
  detailDrawerApi.setData({ fileId: row.id }).open();
}

function openPreviewModal(row: ExtFileVO): void {
  if (!canDownload.value || !isFilePreviewSupported(row)) {
    return;
  }
  previewModalApi.setData({ file: row }).open();
}

function openShareCreateModal(row: ExtFileVO): void {
  if (!canManageShare.value) {
    return;
  }
  shareCreateModalApi.setData({ file: row }).open();
}

async function handleCopyUrl(row: ExtFileVO): Promise<void> {
  if (!canDownload.value) {
    return;
  }
  const access = await getExtFileAccessUrlApi(row.id, 'inline');
  await copyFileAccessUrlText(access);
}

async function handleDownload(row: ExtFileVO): Promise<void> {
  if (!canDownload.value) {
    return;
  }
  const access = await getExtFileAccessUrlApi(row.id, 'attachment');
  triggerBrowserFileOpen(access.url, row.originalName, false);
}

function confirmAndDelete(
  ids: string[],
  content: string,
  successText: string,
): void {
  Modal.confirm({
    cancelText: '取消',
    content,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      await deleteExtFilesApi(ids);
      message.success(successText);
      clearSelection();
      await gridApi.query();
    },
    title: '确认删除文件',
  });
}

function handleSingleDelete(row: ExtFileVO): void {
  confirmAndDelete(
    [row.id],
    `确认删除文件【${row.originalName}】吗？对象存储文件一并清理后不可恢复。`,
    `已删除文件【${row.originalName}】`,
  );
}

function handleBatchDelete(): void {
  const ids = selectedIds.value;
  if (ids.length === 0) {
    return;
  }
  if (ids.length > MAX_BATCH_DELETE_COUNT) {
    message.warning(
      $t('extFile.messages.batchDeleteLimit', {
        count: ids.length,
        max: MAX_BATCH_DELETE_COUNT,
      }),
    );
    return;
  }
  confirmAndDelete(
    ids,
    `确认批量删除已选中的 ${ids.length} 个文件吗？清理后不可恢复。`,
    `已删除选中的 ${ids.length} 个文件`,
  );
}

async function handleUploaded(): Promise<void> {
  clearSelection();
  await gridApi.query();
}

function handleShareCreated(): void {
  emit('shareCreated');
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="h-full" data-testid="ext-file-ledger-tab">
    <Grid data-testid="ext-file-ledger-table">
      <template #toolbar-actions>
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-access:code="[FILE_PERMS.UPLOAD]"
            data-testid="ext-file-upload-btn"
            type="primary"
            @click="openUploadModal"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:upload" />
            </template>
            {{ $t('extFile.actions.upload') }}
          </Button>

          <Button
            v-access:code="[FILE_PERMS.DELETE]"
            danger
            data-testid="ext-file-batch-delete-btn"
            :disabled="selectedIds.length === 0"
            @click="handleBatchDelete"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:delete" />
            </template>
            {{ $t('extFile.actions.batchDelete')
            }}{{ selectedIds.length > 0 ? ` (${selectedIds.length})` : '' }}
          </Button>
        </div>
      </template>

      <template #originalName="{ row }">
        <Button
          class="h-auto max-w-full p-0 text-left font-medium"
          type="link"
          @click="openDetailDrawer(row)"
        >
          <span class="block truncate" :title="row.originalName">
            {{ row.originalName }}
          </span>
        </Button>
      </template>

      <template #bizScope="{ row }">
        <Tag :color="resolveBizScopeMeta(row.bizScope).color">
          {{ resolveBizScopeMeta(row.bizScope).label }}
        </Tag>
      </template>

      <template #fileSize="{ row }">
        <span class="text-muted-foreground font-mono tabular-nums">
          {{ formatFileSize(row.fileSize) }}
        </span>
      </template>

      <template #actions="{ row }">
        <div
          class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
        >
          <Button
            class="px-1"
            data-testid="ext-file-row-detail"
            size="small"
            type="link"
            @click="openDetailDrawer(row)"
          >
            {{ $t('extFile.actions.detail') }}
          </Button>

          <Tooltip
            v-if="canDownload"
            :title="
              isFilePreviewSupported(row)
                ? ''
                : $t('extFile.messages.unsupportedPreviewTip')
            "
          >
            <Button
              class="px-1"
              data-testid="ext-file-row-preview"
              :disabled="!isFilePreviewSupported(row)"
              size="small"
              type="link"
              @click="openPreviewModal(row)"
            >
              {{ $t('extFile.actions.preview') }}
            </Button>
          </Tooltip>

          <Button
            v-if="canDownload"
            class="px-1"
            data-testid="ext-file-row-copy"
            size="small"
            type="link"
            @click="handleCopyUrl(row)"
          >
            {{ $t('extFile.actions.copyUrl') }}
          </Button>

          <Button
            v-if="canDownload"
            class="px-1"
            data-testid="ext-file-row-download"
            size="small"
            type="link"
            @click="handleDownload(row)"
          >
            {{ $t('extFile.actions.download') }}
          </Button>

          <Button
            v-if="canManageShare"
            class="px-1"
            data-testid="ext-file-row-share"
            size="small"
            type="link"
            @click="openShareCreateModal(row)"
          >
            {{ $t('extFile.actions.share') }}
          </Button>

          <Button
            v-if="canDelete"
            class="px-1"
            danger
            data-testid="ext-file-row-delete"
            size="small"
            type="link"
            @click="handleSingleDelete(row)"
          >
            {{ $t('extFile.actions.delete') }}
          </Button>
        </div>
      </template>
    </Grid>

    <DetailDrawer @preview="openPreviewModal" />
    <PreviewModal />
    <UploadModal @uploaded="handleUploaded" />
    <ShareCreateModal @created="handleShareCreated" />
  </div>
</template>
