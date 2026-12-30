<script lang="ts" setup>
import type { FileSharePageQuery, FileShareVO } from '../api/file';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import { getAdminFileSharePageApi, revokeAdminFileShareApi } from '../api/file';
import {
  createExtFileShareColumns,
  createExtFileShareSearchSchema,
} from '../ext-file-config';
import {
  buildPublicFileShareUrl,
  copyPlainText,
  normalizeFileShareSearchQuery,
  resolveBizScopeMeta,
  resolveShareDisplayStatus,
} from '../file-helper';

/**
 * 全租户受控外链分享治理页签（Tab 2，受 `ext:file:share:manage` 门控）：
 * 支持按文件名、状态与短码检索；仅展示提取码保护状态（零明文泄露）、已下载/上限次数与有效期，
 * 并提供一键复制公开分享链接与二次确认一键撤销能力。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'ExtFileShareTab' });

const [Grid, gridApi] = useVbenVxeGrid<FileShareVO, FileSharePageQuery>({
  formOptions: {
    collapsed: false,
    schema: createExtFileShareSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createExtFileShareColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeFileShareSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getAdminFileSharePageApi(
            query as FileSharePageQuery,
          );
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

async function handleCopyShareUrl(row: FileShareVO): Promise<void> {
  const url = buildPublicFileShareUrl(row.shareCode);
  await copyPlainText(url, '已复制公开分享链接');
}

function handleRevokeShare(row: FileShareVO): void {
  if (row.status === 'REVOKED') {
    return;
  }
  const targetName = row.originalName?.trim() || row.shareCode;
  Modal.confirm({
    cancelText: '取消',
    content: `确认立即撤销文件【${targetName}】的公开分享外链（短码：${row.shareCode}）吗？撤销后接收方将无法再提取下载。`,
    okButtonProps: { danger: true },
    okText: '确认撤销',
    onOk: async () => {
      await revokeAdminFileShareApi(row.id);
      message.success(`已撤销外链（${row.shareCode}）`);
      await gridApi.query();
    },
    title: '撤销外链分享确认',
  });
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="h-full" data-testid="ext-file-share-tab">
    <Grid data-testid="ext-file-share-table">
      <template #originalName="{ row }">
        <div class="flex items-center gap-1.5">
          <span
            :class="
              row.fileDeleted
                ? 'text-muted-foreground'
                : 'text-foreground font-medium'
            "
            class="truncate"
          >
            {{ row.originalName || '源文件已删除' }}
          </span>
          <Tag v-if="row.fileDeleted" color="error">已删</Tag>
        </div>
      </template>

      <template #shareCode="{ row }">
        <span class="text-foreground font-mono">{{ row.shareCode }}</span>
      </template>

      <template #bizScope="{ row }">
        <Tag :color="resolveBizScopeMeta(row.bizScope).color">
          {{ resolveBizScopeMeta(row.bizScope).label }}
        </Tag>
      </template>

      <template #hasExtractCode="{ row }">
        <Tag :color="row.hasExtractCode ? 'warning' : 'default'">
          {{ row.hasExtractCode ? '需提取码' : '免提取码' }}
        </Tag>
      </template>

      <template #downloadCount="{ row }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{ row.downloadCount }} / {{ row.maxDownloads ?? '不限' }}
        </span>
      </template>

      <template #expireTime="{ row }">
        <span class="text-muted-foreground text-xs tabular-nums">
          {{ row.expireTime || '永不过期' }}
        </span>
      </template>

      <template #status="{ row }">
        <Tag :color="resolveShareDisplayStatus(row).color">
          {{ resolveShareDisplayStatus(row).label }}
        </Tag>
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
            :data-testid="`ext-file-share-copy-btn-${row.id}`"
            html-type="button"
            size="small"
            type="link"
            @click="handleCopyShareUrl(row)"
          >
            复制链接
          </Button>
          <Button
            class="px-1"
            danger
            :data-testid="`ext-file-share-revoke-btn-${row.id}`"
            :disabled="row.status === 'REVOKED'"
            html-type="button"
            size="small"
            type="link"
            @click="handleRevokeShare(row)"
          >
            撤销
          </Button>
        </div>
      </template>
    </Grid>
  </div>
</template>
