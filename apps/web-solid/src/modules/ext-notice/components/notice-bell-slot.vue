<script lang="ts" setup>
import type { SolidSlotContext } from '#/extensions';

import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Badge, Button, Empty, message, Skeleton, Tag } from 'antdv-next';

import { $t } from '#/locales';

import { useNoticeCenter } from '../composables/use-notice-center';
import {
  resolveNoticeLevelMeta,
  resolveNoticeTypeMeta,
} from '../notice-helper';
import NoticeInboxDetailModal from './notice-inbox-detail-modal.vue';

/**
 * 顶栏 `header-right` 通知铃铛插槽与最近 8 条通知抽屉：
 * 订阅模块级会话作用域 SSE 单例状态（超管跨租户切换瞬间组件重挂绝不切断底层连接）。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticeBellSlot' });

defineProps<{
  activeTenantId?: string;
  context?: SolidSlotContext;
}>();

const router = useRouter();
const {
  markAllInboxNoticesRead,
  recentItems,
  recentLoading,
  refreshRecentNotices,
  refreshUnreadCount,
  unreadCount,
} = useNoticeCenter();

const markingAllRead = ref(false);

const bellAriaLabel = computed<string>(() =>
  unreadCount.value > 0
    ? `站内通知，当前有 ${unreadCount.value} 条未读消息`
    : '站内通知',
);

const [Drawer, drawerApi] = useVbenDrawer({
  class: 'w-[420px]',
  destroyOnClose: false,
  footer: true,
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void refreshRecentNotices();
      void refreshUnreadCount();
    }
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: $t('extNotice.bell.title'),
});

const [DetailModal, detailModalApi] = useVbenModal({
  connectedComponent: NoticeInboxDetailModal,
});

function handleOpenDrawer(): void {
  drawerApi.open();
}

function handleOpenDetail(id: string): void {
  detailModalApi.setData({ noticeId: id }).open();
}

async function handleMarkAllRead(): Promise<void> {
  if (unreadCount.value <= 0 || markingAllRead.value) {
    return;
  }
  markingAllRead.value = true;
  try {
    await markAllInboxNoticesRead();
    message.success($t('extNotice.bell.markAllReadSuccess'));
    await refreshRecentNotices();
  } finally {
    markingAllRead.value = false;
  }
}

async function handleNavigateInbox(): Promise<void> {
  await drawerApi.close();
  await router.push('/ext/notice/inbox');
}

function handleDetailNavigated(): void {
  void drawerApi.close();
}
</script>

<template>
  <div class="inline-flex items-center">
    <Button
      :aria-label="bellAriaLabel"
      class="flex h-8 w-8 items-center justify-center rounded-md p-0"
      data-testid="notice-bell-trigger"
      title="站内通知"
      type="text"
      @click="handleOpenDrawer"
    >
      <Badge
        :count="unreadCount"
        data-testid="notice-bell-badge"
        :overflow-count="99"
        size="small"
      >
        <IconifyIcon class="size-4" icon="ep:bell" />
      </Badge>
    </Button>

    <Drawer>
      <template #extra>
        <div class="flex items-center gap-2">
          <Tag
            v-if="unreadCount > 0"
            class="tabular-nums"
            color="processing"
            data-testid="notice-bell-drawer-unread"
          >
            {{ $t('extNotice.bell.unreadTag', { count: unreadCount }) }}
          </Tag>
          <Button
            data-testid="notice-bell-read-all-btn"
            :disabled="unreadCount <= 0"
            :loading="markingAllRead"
            size="small"
            type="link"
            @click="handleMarkAllRead"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:check" />
            </template>
            {{ $t('extNotice.bell.markAllRead') }}
          </Button>
        </div>
      </template>

      <div class="flex flex-col gap-2.5" data-testid="notice-bell-drawer-body">
        <Skeleton
          v-if="recentLoading && recentItems.length === 0"
          active
          :paragraph="{ rows: 6 }"
        />

        <Empty
          v-else-if="recentItems.length === 0"
          :description="$t('extNotice.bell.empty')"
        >
          <Button size="small" type="primary" @click="handleNavigateInbox">
            {{ $t('extNotice.bell.openInbox') }}
          </Button>
        </Empty>

        <button
          v-for="item in recentItems"
          v-else
          :key="item.id"
          class="flex w-full cursor-pointer flex-col gap-1.5 rounded-md border px-3 py-2.5 text-left transition-colors"
          :class="[
            item.isRead === 0
              ? 'border-primary/40 bg-primary/5 hover:border-primary'
              : 'border-border bg-card hover:bg-muted/50',
          ]"
          :data-testid="`notice-bell-item-${item.id}`"
          type="button"
          @click="handleOpenDetail(item.id)"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span
                v-if="item.isRead === 0"
                aria-hidden="true"
                class="bg-primary inline-block size-2 shrink-0 rounded-full"
              ></span>
              <Tag :color="resolveNoticeTypeMeta(item.noticeType).color">
                {{ resolveNoticeTypeMeta(item.noticeType).label }}
              </Tag>
              <Tag
                v-if="item.level !== 'NORMAL'"
                :color="resolveNoticeLevelMeta(item.level).color"
              >
                {{ resolveNoticeLevelMeta(item.level).label }}
              </Tag>
            </div>
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ item.publishTime || '--' }}
            </span>
          </div>
          <div
            class="line-clamp-2 text-sm leading-snug"
            :class="[
              item.isRead === 0
                ? 'text-foreground font-semibold'
                : 'text-muted-foreground font-normal',
            ]"
          >
            {{ item.title }}
          </div>
        </button>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-2">
          <span class="text-muted-foreground text-xs">
            {{ $t('extNotice.bell.footerHint') }}
          </span>
          <Button
            data-testid="notice-bell-view-all-btn"
            type="primary"
            @click="handleNavigateInbox"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:right" />
            </template>
            {{ $t('extNotice.bell.viewAll') }}
          </Button>
        </div>
      </template>
    </Drawer>

    <DetailModal @navigated="handleDetailNavigated" />
  </div>
</template>
