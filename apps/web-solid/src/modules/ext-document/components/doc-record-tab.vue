<script lang="ts" setup>
import type { DocRecordPageItemVO, DocRecordPageQuery } from '../api/document';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';

import { Button, message, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import {
  DOC_PERMS,
  downloadDocRecordArtifactApi,
  getDocRecordPageApi,
} from '../api/document';
import {
  createDocRecordColumns,
  createDocRecordSearchSchema,
} from '../document-config';
import {
  formatDocFileSize,
  normalizeRecordSearchQuery,
  resolveDocErrorMessage,
  resolveOperationTypeMeta,
  resolveRetentionLabel,
} from '../document-helper';
import DocRecordDetailDrawer from './doc-record-detail-drawer.vue';

/**
 * VBen 文档生成与治理只读不可篡改台账页签（Tab 4）：
 * 无 record:list-all 权限时后端强制锁本人记录且前端隐藏操作人列；
 * 支持同源 Blob iframe 预览、5 分钟短链下载、一键带入二次治理与详情审计抽屉。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocRecordTab' });

const emit = defineEmits<{
  preview: [record: DocRecordPageItemVO];
  regovern: [record: DocRecordPageItemVO];
}>();

const { hasAccessByCodes } = useAccess();
const canListAll = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_LIST_ALL]),
);
const canExecuteGovern = computed(() =>
  hasAccessByCodes([DOC_PERMS.GOVERN_EXECUTE]),
);

const downloadingId = ref('');

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: DocRecordDetailDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<DocRecordPageItemVO, DocRecordPageQuery>(
  {
    formOptions: {
      collapsed: true,
      collapsedRows: 1,
      schema: createDocRecordSearchSchema(),
      showCollapseButton: true,
      submitOnEnter: true,
    },
    gridOptions: {
      columns: createDocRecordColumns(canListAll.value),
      height: 'auto',
      proxyConfig: {
        ajax: {
          query: async (
            params: VxeProxyQueryParams,
            formValues: Record<string, unknown>,
          ) => {
            const filters = normalizeRecordSearchQuery(formValues);
            const query = buildPageQuery(
              params,
              filters as Record<string, unknown>,
            );
            const page = await getDocRecordPageApi(query as DocRecordPageQuery);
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
  },
);

function openDetailDrawer(row: DocRecordPageItemVO): void {
  detailDrawerApi.setData({ recordId: row.id }).open();
}

async function handleDownload(row: DocRecordPageItemVO): Promise<void> {
  if (
    !row.canDownload ||
    row.artifactCleaned ||
    downloadingId.value === row.id
  ) {
    return;
  }
  downloadingId.value = row.id;
  try {
    await downloadDocRecordArtifactApi(row.id, row.artifactFilename);
    message.success(`已触发下载：${row.artifactFilename || row.recordNo}`);
  } catch (error) {
    message.error(
      resolveDocErrorMessage(error, '签发下载短链失败，请稍后重试'),
    );
  } finally {
    downloadingId.value = '';
  }
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="doc-record-table">
        <template #recordNo="{ row }">
          <span class="text-foreground font-mono text-xs font-medium">
            {{ row.recordNo }}
          </span>
        </template>

        <template #operationType="{ row }">
          <Tag :color="resolveOperationTypeMeta(row.operationType).color">
            {{ resolveOperationTypeMeta(row.operationType).label }}
          </Tag>
        </template>

        <template #artifactFilename="{ row }">
          <span>
            {{ row.artifactFilename || row.sourceFilename || '--' }}
          </span>
        </template>

        <template #retentionPolicy="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ resolveRetentionLabel(row.retentionPolicy) }}
          </span>
        </template>

        <template #artifactCleaned="{ row }">
          <Tag :color="row.artifactCleaned ? 'default' : 'success'">
            {{ row.artifactCleaned ? '已清理' : '有效' }}
          </Tag>
        </template>

        <template #printCount="{ row }">
          <span
            :class="
              (row.printCount ?? 0) > 0
                ? 'text-foreground font-medium'
                : 'text-muted-foreground'
            "
            class="text-xs tabular-nums"
            :data-testid="`doc-record-print-count-${row.id}`"
          >
            {{ row.printCount ?? 0 }} 次
          </span>
        </template>

        <template #lastPrintedAt="{ row }">
          <span
            class="text-muted-foreground text-xs tabular-nums"
            :data-testid="`doc-record-last-printed-at-${row.id}`"
          >
            {{ row.lastPrintedAt || '--' }}
          </span>
        </template>

        <template #artifactFileSize="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ formatDocFileSize(row.artifactFileSize) }}
          </span>
        </template>

        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              class="px-1"
              :data-testid="`doc-record-preview-btn-${row.id}`"
              :disabled="!row.canPreview || row.artifactCleaned"
              html-type="button"
              size="small"
              type="link"
              @click="emit('preview', row)"
            >
              预览
            </Button>
            <Button
              class="px-1"
              :data-testid="`doc-record-download-btn-${row.id}`"
              :disabled="!row.canDownload || row.artifactCleaned"
              html-type="button"
              :loading="downloadingId === row.id"
              size="small"
              type="link"
              @click="handleDownload(row)"
            >
              下载
            </Button>
            <Button
              v-if="canExecuteGovern && row.canRegovern"
              class="px-1"
              :data-testid="`doc-record-regovern-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="emit('regovern', row)"
            >
              二次治理
            </Button>
            <Button
              class="px-1"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <DetailDrawer
      @preview="(record: DocRecordPageItemVO) => emit('preview', record)"
    />
  </div>
</template>
