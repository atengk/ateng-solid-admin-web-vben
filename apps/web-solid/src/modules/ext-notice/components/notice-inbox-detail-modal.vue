<script lang="ts" setup>
import type { NoticeInboxVO } from '../api/notice';

import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import { getNoticeInboxDetailApi } from '../api/notice';
import { useNoticeCenter } from '../composables/use-notice-center';
import {
  canNavigateNoticeBizUrl,
  resolveNoticeLevelMeta,
  resolveNoticeTargetTypeMeta,
  resolveNoticeTypeMeta,
} from '../notice-helper';

/**
 * 个人收件箱单条通知只读详情弹窗（`640px`）：
 * 打开时请求后端详情接口并自动标记为已读，采用纯文本 `white-space: pre-wrap` 渲染正文（零 HTML 注入），
 * 并对合法站内相对路径 `bizUrl` 提供快捷跳转入口。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticeInboxDetailModal' });

const emit = defineEmits<{
  navigated: [path: string];
  read: [id: string];
}>();

export interface NoticeInboxDetailModalData {
  noticeId: string;
}

const router = useRouter();
const { applyLocalNoticeRead, refreshUnreadCount } = useNoticeCenter();

const detail = ref<NoticeInboxVO | null>(null);
const loading = ref(false);
const loadError = ref('');
let openSeq = 0;

const typeMeta = computed(() =>
  resolveNoticeTypeMeta(detail.value?.noticeType),
);
const levelMeta = computed(() => resolveNoticeLevelMeta(detail.value?.level));
const targetMeta = computed(() =>
  resolveNoticeTargetTypeMeta(detail.value?.targetType),
);
const safeBizUrl = computed<null | string>(() => {
  const raw = detail.value?.bizUrl;
  return canNavigateNoticeBizUrl(raw) ? raw.trim() : null;
});

const [Modal, modalApi] = useVbenModal<NoticeInboxDetailModalData>({
  cancelText: $t('extNotice.actions.close'),
  class: 'w-[640px]',
  destroyOnClose: true,
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      openSeq += 1;
      detail.value = null;
      loading.value = false;
      loadError.value = '';
      return;
    }

    const data = modalApi.getData() as NoticeInboxDetailModalData | undefined;
    const targetId = data?.noticeId?.trim();
    if (!targetId) {
      return;
    }

    await loadDetail(targetId);
  },
  showConfirmButton: false,
  title: $t('extNotice.detailDrawer.title'),
});

async function loadDetail(noticeId: string): Promise<void> {
  const currentSeq = ++openSeq;
  loading.value = true;
  loadError.value = '';
  detail.value = null;

  try {
    const loaded = await getNoticeInboxDetailApi(noticeId);
    if (currentSeq !== openSeq) {
      return;
    }
    detail.value = loaded;
    applyLocalNoticeRead(loaded.id);
    void refreshUnreadCount();
    emit('read', loaded.id);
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

async function handleNavigateBizUrl(): Promise<void> {
  const targetPath = safeBizUrl.value;
  if (!targetPath) {
    return;
  }
  await modalApi.close();
  emit('navigated', targetPath);
  await router.push(targetPath);
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-4" data-testid="notice-inbox-detail-body">
      <Alert
        v-if="loadError"
        data-testid="notice-inbox-detail-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

      <template v-else-if="detail">
        <div class="border-border flex flex-col gap-2 border-b pb-3">
          <div class="flex flex-wrap items-center gap-2">
            <Tag :color="typeMeta.color">{{ typeMeta.label }}</Tag>
            <Tag :color="levelMeta.color">{{ levelMeta.label }}</Tag>
            <Tag :color="targetMeta.color">{{ targetMeta.label }}</Tag>
          </div>
          <h3
            class="text-foreground m-0 text-base font-semibold"
            data-testid="notice-inbox-detail-title"
          >
            {{ detail.title }}
          </h3>
          <div
            class="text-muted-foreground flex flex-wrap items-center gap-4 text-xs"
          >
            <span class="tabular-nums">
              发布时间：{{ detail.publishTime || '--' }}
            </span>
            <span v-if="detail.readTime" class="tabular-nums">
              已读时间：{{ detail.readTime }}
            </span>
          </div>
        </div>

        <pre
          class="border-border bg-muted/40 text-foreground m-0 max-h-[400px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border p-4 font-sans text-sm leading-relaxed"
          data-testid="notice-inbox-detail-content"
          >{{ detail.content || '' }}</pre>

        <div v-if="safeBizUrl" class="flex justify-end">
          <Button
            data-testid="notice-inbox-detail-biz-btn"
            type="primary"
            @click="handleNavigateBizUrl"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:right" />
            </template>
            {{ $t('extNotice.actions.goBizUrl') }}
          </Button>
        </div>
      </template>
    </div>
  </Modal>
</template>
