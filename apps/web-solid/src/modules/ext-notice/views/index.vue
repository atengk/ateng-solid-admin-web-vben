<script lang="ts" setup>
import type { ExtNoticeQuery, ExtNoticeVO } from '../api/notice';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import {
  cancelExtNoticeScheduleApi,
  deleteExtNoticesApi,
  getExtNoticePageApi,
  revokeExtNoticeApi,
} from '../api/notice';
import NoticeFormDrawer from '../components/notice-form-drawer.vue';
import NoticeManageDetailDrawer from '../components/notice-manage-detail-drawer.vue';
import NoticePublishModal from '../components/notice-publish-modal.vue';
import NoticeReceiptsModal from '../components/notice-receipts-modal.vue';
import {
  createExtNoticeColumns,
  createExtNoticeSearchSchema,
} from '../ext-notice-config';
import {
  canCancelScheduleNotice,
  canDeleteNotice,
  canEditNotice,
  canPublishNotice,
  canRevokeNotice,
  canViewReceiptsNotice,
  formatNoticeReadSummary,
  MAX_BATCH_DELETE_COUNT,
  normalizeNoticeSearchQuery,
  resolveNoticeLevelMeta,
  resolveNoticeStatusMeta,
  resolveNoticeTargetTypeMeta,
  resolveNoticeTypeMeta,
} from '../notice-helper';

/**
 * 通知公告与站内信 VBen 管理主视图（动态路由 `ext/notice/index`）：
 * 提供 6 项可折叠检索、1440px 列宽预算、草稿/定时/发布/退回/撤回/复制状态机及阅读回执明细。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'ExtNoticeIndex' });

const { hasAccessByCodes } = useAccess();
const canCreate = computed(() => hasAccessByCodes(['ext:notice:create']));
const canUpdate = computed(() => hasAccessByCodes(['ext:notice:update']));
const canPublish = computed(() => hasAccessByCodes(['ext:notice:publish']));
const canRevoke = computed(() => hasAccessByCodes(['ext:notice:revoke']));
const canDelete = computed(() => hasAccessByCodes(['ext:notice:delete']));

const selectedRows = ref<ExtNoticeVO[]>([]);
const selectedIds = computed(() => selectedRows.value.map((row) => row.id));

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: NoticeFormDrawer,
});

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: NoticeManageDetailDrawer,
});

const [PublishModal, publishModalApi] = useVbenModal({
  connectedComponent: NoticePublishModal,
});

const [ReceiptsModal, receiptsModalApi] = useVbenModal({
  connectedComponent: NoticeReceiptsModal,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as ExtNoticeVO[] | undefined) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<ExtNoticeVO, ExtNoticeQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createExtNoticeSearchSchema(),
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
    columns: createExtNoticeColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const filters = normalizeNoticeSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getExtNoticePageApi(query as ExtNoticeQuery),
            preloadDicts([
              'noticeType',
              'noticeLevel',
              'noticeStatus',
              'noticeTargetType',
            ]),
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

function openCreateDrawer(): void {
  formDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: ExtNoticeVO): void {
  if (!canEditNotice(row.status)) {
    return;
  }
  formDrawerApi.setData({ mode: 'edit', noticeId: row.id }).open();
}

function openCopyDrawer(row: ExtNoticeVO): void {
  formDrawerApi.setData({ mode: 'copy', noticeId: row.id }).open();
}

function openDetailDrawer(row: ExtNoticeVO): void {
  detailDrawerApi.setData({ noticeId: row.id }).open();
}

function openPublishModal(row: ExtNoticeVO): void {
  if (!canPublishNotice(row.status)) {
    return;
  }
  publishModalApi.setData({ notice: row }).open();
}

function openReceiptsModal(row: ExtNoticeVO): void {
  if (!canViewReceiptsNotice(row.status)) {
    return;
  }
  receiptsModalApi.setData({ notice: row }).open();
}

function handleCancelSchedule(row: ExtNoticeVO): void {
  if (!canCancelScheduleNotice(row.status)) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认取消【${row.title}】的定时发布计划并退回草稿状态吗？`,
    okText: '确认退回草稿',
    onOk: async () => {
      await cancelExtNoticeScheduleApi(row.id);
      message.success(`已将【${row.title}】退回草稿`);
      await gridApi.query();
    },
    title: '退回草稿确认',
  });
}

function handleRevoke(row: ExtNoticeVO): void {
  if (!canRevokeNotice(row.status)) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `撤回操作不可逆，【${row.title}】将立即从全体收件人的收件箱与未读数中隐身且无法再次编辑发布。确认撤回吗？`,
    okButtonProps: { danger: true },
    okText: '确认撤回',
    onOk: async () => {
      await revokeExtNoticeApi(row.id);
      message.success(`已撤回通知【${row.title}】`);
      await gridApi.query();
    },
    title: '不可逆撤回确认',
  });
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
      await deleteExtNoticesApi(ids);
      message.success(successText);
      clearSelection();
      await gridApi.query();
    },
    title: '删除通知确认',
  });
}

function handleSingleDelete(row: ExtNoticeVO): void {
  if (!canDeleteNotice(row.status)) {
    return;
  }
  confirmAndDelete(
    [row.id],
    `确认删除通知【${row.title}】吗？删除后将无法恢复。`,
    `已删除通知【${row.title}】`,
  );
}

function handleBatchDelete(): void {
  const ids = selectedIds.value;
  if (ids.length === 0) {
    return;
  }
  if (ids.length > MAX_BATCH_DELETE_COUNT) {
    message.warning(
      $t('extNotice.messages.batchDeleteLimit', {
        count: ids.length,
        max: MAX_BATCH_DELETE_COUNT,
      }),
    );
    return;
  }
  if (selectedRows.value.some((row) => !canDeleteNotice(row.status))) {
    message.warning($t('extNotice.messages.batchDeleteStatusForbidden'));
    return;
  }
  confirmAndDelete(
    ids,
    `确认批量删除已选中的 ${ids.length} 条通知吗？删除后不可恢复。`,
    `已删除选中的 ${ids.length} 条通知`,
  );
}

async function handleMutated(): Promise<void> {
  clearSelection();
  await gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="ext-notice-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="['ext:notice:create']"
              data-testid="ext-notice-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              {{ $t('extNotice.actions.create') }}
            </Button>

            <Button
              v-access:code="['ext:notice:delete']"
              danger
              data-testid="ext-notice-batch-delete-btn"
              :disabled="selectedIds.length === 0"
              @click="handleBatchDelete"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
              {{ $t('extNotice.actions.batchDelete')
              }}{{ selectedIds.length > 0 ? ` (${selectedIds.length})` : '' }}
            </Button>
          </div>
        </template>

        <template #title="{ row }">
          <Button
            class="h-auto max-w-full p-0 text-left font-medium"
            type="link"
            @click="openDetailDrawer(row)"
          >
            <span class="block truncate" :title="row.title">
              {{ row.title }}
            </span>
          </Button>
        </template>

        <template #noticeType="{ row }">
          <Tag :color="resolveNoticeTypeMeta(row.noticeType).color">
            {{ resolveNoticeTypeMeta(row.noticeType).label }}
          </Tag>
        </template>

        <template #level="{ row }">
          <Tag :color="resolveNoticeLevelMeta(row.level).color">
            {{ resolveNoticeLevelMeta(row.level).label }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveNoticeStatusMeta(row.status).color">
            {{ resolveNoticeStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #targetType="{ row }">
          <Tag :color="resolveNoticeTargetTypeMeta(row.targetType).color">
            {{ resolveNoticeTargetTypeMeta(row.targetType).label }}
          </Tag>
        </template>

        <template #readCount="{ row }">
          <span class="font-mono text-xs tabular-nums">
            {{ formatNoticeReadSummary(row) }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              :data-testid="`ext-notice-detail-btn-${row.id}`"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              {{ $t('extNotice.actions.detail') }}
            </Button>

            <Button
              v-if="canUpdate && canEditNotice(row.status)"
              :data-testid="`ext-notice-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              {{ $t('extNotice.actions.edit') }}
            </Button>

            <Button
              v-if="canPublish && canPublishNotice(row.status)"
              :data-testid="`ext-notice-publish-btn-${row.id}`"
              size="small"
              type="link"
              @click="openPublishModal(row)"
            >
              {{ $t('extNotice.actions.publish') }}
            </Button>

            <Button
              v-if="canViewReceiptsNotice(row.status)"
              :data-testid="`ext-notice-receipts-btn-${row.id}`"
              size="small"
              type="link"
              @click="openReceiptsModal(row)"
            >
              {{ $t('extNotice.actions.receipts') }}
            </Button>

            <Button
              v-if="canRevoke && canRevokeNotice(row.status)"
              danger
              :data-testid="`ext-notice-revoke-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleRevoke(row)"
            >
              {{ $t('extNotice.actions.revoke') }}
            </Button>

            <Button
              v-if="canPublish && canCancelScheduleNotice(row.status)"
              :data-testid="`ext-notice-cancel-schedule-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleCancelSchedule(row)"
            >
              {{ $t('extNotice.actions.cancelSchedule') }}
            </Button>

            <Button
              v-if="canCreate"
              :data-testid="`ext-notice-copy-btn-${row.id}`"
              size="small"
              type="link"
              @click="openCopyDrawer(row)"
            >
              {{ $t('extNotice.actions.copy') }}
            </Button>

            <Button
              v-if="canDelete && canDeleteNotice(row.status)"
              danger
              :data-testid="`ext-notice-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleSingleDelete(row)"
            >
              {{ $t('extNotice.actions.delete') }}
            </Button>
          </div>
        </template>
      </Grid>

      <FormDrawer @saved="handleMutated" />
      <DetailDrawer @view-receipts="openReceiptsModal" />
      <PublishModal @published="handleMutated" />
      <ReceiptsModal />
    </div>
  </Page>
</template>
