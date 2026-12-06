<script lang="ts" setup>
import type { NoticeInboxQuery, NoticeInboxVO } from '../../api/notice';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import { getNoticeInboxPageApi } from '../../api/notice';
import NoticeInboxDetailModal from '../../components/notice-inbox-detail-modal.vue';
import { useNoticeCenter } from '../../composables/use-notice-center';
import {
  createNoticeInboxColumns,
  createNoticeInboxSearchSchema,
} from '../../ext-notice-config';
import {
  normalizeInboxSearchQuery,
  resolveNoticeLevelMeta,
  resolveNoticeTargetTypeMeta,
  resolveNoticeTypeMeta,
} from '../../notice-helper';

/**
 * 终端用户个人收件箱 VBen 主视图（受保护静态路由 `/ext/notice/inbox`）：
 * 支持按体裁/重要程度/已读状态/标题检索、单条详情自动已读、全部已读及个人隐藏（绝不伪造已读状态）。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'ExtNoticeInbox' });

const {
  hideOneInboxNotice,
  markAllInboxNoticesRead,
  markOneNoticeRead,
  unreadCount,
} = useNoticeCenter();

const locallyReadIds = ref<Set<string>>(new Set());

const [DetailModal, detailModalApi] = useVbenModal({
  connectedComponent: NoticeInboxDetailModal,
});

const [Grid, gridApi] = useVbenVxeGrid<NoticeInboxVO, NoticeInboxQuery>({
  formOptions: {
    schema: createNoticeInboxSearchSchema(),
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createNoticeInboxColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          locallyReadIds.value.clear();
          const filters = normalizeInboxSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getNoticeInboxPageApi(query as NoticeInboxQuery),
            preloadDicts(['noticeType', 'noticeLevel', 'noticeTargetType']),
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

function isRowRead(row: NoticeInboxVO): boolean {
  return row.isRead === 1 || locallyReadIds.value.has(row.id);
}

function handleOpenDetail(row: NoticeInboxVO): void {
  detailModalApi.setData({ noticeId: row.id }).open();
}

function handleDetailRead(id: string): void {
  locallyReadIds.value.add(id);
}

async function handleMarkRead(row: NoticeInboxVO): Promise<void> {
  if (isRowRead(row)) {
    return;
  }
  await markOneNoticeRead(row.id);
  locallyReadIds.value.add(row.id);
  message.success('已标记为已读');
}

function handleMarkAllRead(): void {
  if (unreadCount.value <= 0) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认将当前全部未读通知（${unreadCount.value} 条）标记为已读吗？`,
    okText: '确认全部已读',
    onOk: async () => {
      await markAllInboxNoticesRead();
      message.success('已将全部通知标记为已读');
      await gridApi.query();
    },
    title: '全部已读确认',
  });
}

function handleHideNotice(row: NoticeInboxVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认从个人收件箱移除【${row.title}】吗？移除后仅对本人隐藏，不会改变原始阅读状态。`,
    okButtonProps: { danger: true },
    okText: '确认移除',
    onOk: async () => {
      await hideOneInboxNotice(row.id);
      message.success('已从个人收件箱移除该通知');
      await gridApi.query();
    },
    title: '移除通知确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="ext-notice-inbox-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              data-testid="notice-inbox-read-all-btn"
              :disabled="unreadCount <= 0"
              type="primary"
              @click="handleMarkAllRead"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:check" />
              </template>
              {{ $t('extNotice.actions.markAllRead')
              }}{{ unreadCount > 0 ? ` (${unreadCount})` : '' }}
            </Button>
          </div>
        </template>

        <template #title="{ row }">
          <Button
            class="h-auto max-w-full p-0 text-left"
            :data-testid="`notice-inbox-title-${row.id}`"
            type="link"
            @click="handleOpenDetail(row)"
          >
            <span class="inline-flex max-w-full items-center gap-2">
              <span
                v-if="!isRowRead(row)"
                aria-hidden="true"
                class="bg-primary inline-block size-2 shrink-0 rounded-full"
              ></span>
              <span
                class="truncate"
                :class="[
                  !isRowRead(row)
                    ? 'text-foreground font-semibold'
                    : 'text-muted-foreground font-normal',
                ]"
                :title="row.title"
              >
                {{ row.title }}
              </span>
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

        <template #targetType="{ row }">
          <Tag :color="resolveNoticeTargetTypeMeta(row.targetType).color">
            {{ resolveNoticeTargetTypeMeta(row.targetType).label }}
          </Tag>
        </template>

        <template #isRead="{ row }">
          <Tag :color="isRowRead(row) ? 'default' : 'warning'">
            {{ isRowRead(row) ? '已读' : '未读' }}
          </Tag>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              :data-testid="`notice-inbox-view-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleOpenDetail(row)"
            >
              {{ $t('extNotice.actions.view') }}
            </Button>

            <Button
              v-if="!isRowRead(row)"
              :data-testid="`notice-inbox-read-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleMarkRead(row)"
            >
              {{ $t('extNotice.actions.markRead') }}
            </Button>

            <Button
              danger
              :data-testid="`notice-inbox-hide-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleHideNotice(row)"
            >
              {{ $t('extNotice.actions.hide') }}
            </Button>
          </div>
        </template>
      </Grid>

      <DetailModal @read="handleDetailRead" />
    </div>
  </Page>
</template>
