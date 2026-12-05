<script lang="ts" setup>
import type {
  ExtNoticeVO,
  NoticeReceiptQuery,
  NoticeReceiptVO,
} from '../api/notice';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, Select, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { $t } from '#/locales';

import { getExtNoticeReceiptsPageApi } from '../api/notice';
import { createNoticeReceiptsColumns } from '../ext-notice-config';
import { formatNoticeReadSummary } from '../notice-helper';

/**
 * 通知阅读回执明细弹窗（`780px`）：
 * 定向投递展示全部接收人并支持已读/未读筛选；全员零扇出公告仅展示已读人员记录。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticeReceiptsModal' });

export interface NoticeReceiptsModalData {
  notice: ExtNoticeVO;
}

const currentNotice = ref<ExtNoticeVO | null>(null);
const isReadFilter = ref<0 | 1 | undefined>(undefined);
const isAllBroadcast = computed<boolean>(
  () => currentNotice.value?.targetType === 'ALL',
);

const [Grid, gridApi] = useVbenVxeGrid<NoticeReceiptVO, NoticeReceiptQuery>({
  gridOptions: {
    columns: createNoticeReceiptsColumns(),
    height: 400,
    proxyConfig: {
      autoLoad: false,
      ajax: {
        query: async (params: VxeProxyQueryParams) => {
          const noticeId = currentNotice.value?.id;
          if (!noticeId) {
            return normalizePageResponse(createPageResult([], 0));
          }
          const filters: NoticeReceiptQuery = {
            isRead: isAllBroadcast.value ? 1 : isReadFilter.value,
          };
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getExtNoticeReceiptsPageApi(
            noticeId,
            query as NoticeReceiptQuery,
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
      refresh: true,
    },
  },
});

const [Modal, modalApi] = useVbenModal<NoticeReceiptsModalData>({
  cancelText: $t('extNotice.actions.close'),
  class: 'w-[780px]',
  destroyOnClose: true,
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      currentNotice.value = null;
      isReadFilter.value = undefined;
      return;
    }
    const data = modalApi.getData() as NoticeReceiptsModalData | undefined;
    currentNotice.value = data?.notice ?? null;
    isReadFilter.value = isAllBroadcast.value ? 1 : undefined;
    await nextTick();
    await gridApi.query();
  },
  showConfirmButton: false,
  title: $t('extNotice.receiptsModal.title'),
});

function handleFilterChange(val: unknown): void {
  isReadFilter.value = val === 0 || val === 1 ? val : undefined;
  void gridApi.query();
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="notice-receipts-body">
      <div
        v-if="currentNotice"
        class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
      >
        <span class="text-foreground font-medium">
          {{ currentNotice.title }}
        </span>
        <span class="text-muted-foreground text-xs tabular-nums">
          已读统计：{{ formatNoticeReadSummary(currentNotice) }}
        </span>
      </div>

      <Alert
        v-if="isAllBroadcast"
        data-testid="notice-receipts-all-hint"
        show-icon
        :title="$t('extNotice.receiptsModal.allHint')"
        type="info"
        variant="outlined"
      />

      <div v-if="!isAllBroadcast" class="flex items-center gap-2">
        <span class="text-muted-foreground text-xs">阅读状态：</span>
        <Select
          allow-clear
          class="w-36"
          data-testid="notice-receipts-query-read"
          :options="[
            { label: '未读', value: 0 },
            { label: '已读', value: 1 },
          ]"
          placeholder="全部状态"
          :value="isReadFilter"
          @update:value="handleFilterChange"
        />
      </div>

      <Grid>
        <template #isRead="{ row }">
          <Tag :color="row.isRead === 1 ? 'success' : 'warning'">
            {{ row.isRead === 1 ? '已读' : '未读' }}
          </Tag>
        </template>

        <template #isHidden="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ row.isHidden === 1 ? '已移除' : '正常' }}
          </span>
        </template>
      </Grid>
    </div>
  </Modal>
</template>
