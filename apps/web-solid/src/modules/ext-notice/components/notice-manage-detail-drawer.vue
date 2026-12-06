<script lang="ts" setup>
import type { ExtNoticeVO } from '../api/notice';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';
import { preloadDicts } from '#/utils';

import { getExtNoticeDetailApi } from '../api/notice';
import {
  canViewReceiptsNotice,
  formatNoticeReadSummary,
  resolveNoticeLevelMeta,
  resolveNoticeStatusMeta,
  resolveNoticeTargetTypeMeta,
  resolveNoticeTypeMeta,
} from '../notice-helper';

/**
 * 管理端通知只读详情抽屉（`720px`）：
 * 展示完整元数据、定向目标名称回显、退回草稿异常原因、`white-space: pre-wrap` 纯文本正文与回执明细入口。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticeManageDetailDrawer' });

const emit = defineEmits<{
  viewReceipts: [notice: ExtNoticeVO];
}>();

export interface NoticeManageDetailDrawerData {
  noticeId: string;
}

const detail = ref<ExtNoticeVO | null>(null);
const loading = ref(false);
const loadError = ref('');
let openSeq = 0;

const showReceiptsBtn = computed<boolean>(() =>
  canViewReceiptsNotice(detail.value?.status),
);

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

    const data = drawerApi.getData() as
      | NoticeManageDetailDrawerData
      | undefined;
    const targetId = data?.noticeId?.trim();
    if (!targetId) {
      return;
    }

    await loadDetail(targetId);
  },
  title: $t('extNotice.detailDrawer.title'),
});

async function loadDetail(noticeId: string): Promise<void> {
  const currentSeq = ++openSeq;
  loading.value = true;
  loadError.value = '';
  detail.value = null;

  try {
    const [, loaded] = await Promise.all([
      preloadDicts([
        'noticeType',
        'noticeLevel',
        'noticeStatus',
        'noticeTargetType',
      ]),
      getExtNoticeDetailApi(noticeId),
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
      '加载通知详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

function handleViewReceipts(): void {
  if (!detail.value) {
    return;
  }
  emit('viewReceipts', detail.value);
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="notice-manage-detail-body">
      <Alert
        v-if="loadError"
        data-testid="notice-manage-detail-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="detail">
        <Alert
          v-if="detail.failReason"
          data-testid="notice-manage-detail-fail-reason"
          show-icon
          :title="`定时发送异常退回原因：${detail.failReason}`"
          type="warning"
          variant="outlined"
        />

        <div v-if="showReceiptsBtn" class="flex justify-end">
          <Button
            data-testid="notice-manage-detail-receipts-btn"
            size="small"
            type="primary"
            @click="handleViewReceipts"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:data-analysis" />
            </template>
            {{ $t('extNotice.detailDrawer.viewReceipts') }}
          </Button>
        </div>

        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem :label="$t('extNotice.detailDrawer.id')">
            <span class="font-mono">{{ detail.id }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.noticeTitle')">
            <span class="font-medium">{{ detail.title }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.noticeType')">
            <Tag :color="resolveNoticeTypeMeta(detail.noticeType).color">
              {{ resolveNoticeTypeMeta(detail.noticeType).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.level')">
            <Tag :color="resolveNoticeLevelMeta(detail.level).color">
              {{ resolveNoticeLevelMeta(detail.level).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.status')">
            <Tag :color="resolveNoticeStatusMeta(detail.status).color">
              {{ resolveNoticeStatusMeta(detail.status).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.targetType')">
            <Tag :color="resolveNoticeTargetTypeMeta(detail.targetType).color">
              {{ resolveNoticeTargetTypeMeta(detail.targetType).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.readCount')">
            <span class="tabular-nums">
              {{ formatNoticeReadSummary(detail) }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extNotice.detailDrawer.publishUserName')"
          >
            {{ detail.publishUserName || '--' }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.publishTime')">
            <span class="font-mono text-xs tabular-nums">
              {{ detail.publishTime || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.revokeTime')">
            <span class="font-mono text-xs tabular-nums">
              {{ detail.revokeTime || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('extNotice.detailDrawer.bizUrl')"
            :span="2"
          >
            <span class="font-mono text-xs">{{ detail.bizUrl || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.createTime')">
            <span class="font-mono text-xs tabular-nums">
              {{ detail.createTime }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem :label="$t('extNotice.detailDrawer.updateTime')">
            <span class="font-mono text-xs tabular-nums">
              {{ detail.updateTime }}
            </span>
          </DescriptionsItem>
        </Descriptions>

        <div
          v-if="
            detail.targetType !== 'ALL' &&
            detail.targetNames &&
            detail.targetNames.length > 0
          "
          class="flex flex-col gap-2"
        >
          <span class="text-muted-foreground text-xs font-medium">
            {{ $t('extNotice.detailDrawer.targetsTitle') }}
          </span>
          <div class="flex flex-wrap gap-1.5">
            <Tag
              v-for="(name, idx) in detail.targetNames"
              :key="`${name}-${idx}`"
            >
              {{ name }}
            </Tag>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <span class="text-muted-foreground text-xs font-medium">
            {{ $t('extNotice.detailDrawer.contentTitle') }}
          </span>
          <pre
            class="border-border bg-muted/40 text-foreground m-0 max-h-[380px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border p-4 font-sans text-sm leading-relaxed"
            data-testid="notice-manage-detail-content"
            >{{ detail.content }}</pre>
        </div>
      </template>
    </div>
  </Drawer>
</template>
