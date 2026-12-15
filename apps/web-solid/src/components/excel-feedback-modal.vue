<script lang="ts" setup>
import type { ExcelFeedbackModalProps } from './types';

import type { ImportErrorVO } from '#/api';

import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Table } from 'antdv-next';

import { resolveContextualErrorMessage, saveBlobDownload } from '#/api';

/**
 * Excel 原子导入校验失败明细与标红批注工作簿下载弹窗：
 * 展示行号、出错列、原始值与中文错误原因，并通过受控请求客户端附带认证头与租户头拉取标红批注 `.xlsx`。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'ExcelFeedbackModal' });

const props = withDefaults(defineProps<ExcelFeedbackModalProps>(), {
  commitMode: undefined,
  directDownloadAction: undefined,
  downloadButtonText: '下载标红批注 Excel',
  feedbackAction: undefined,
  feedbackFileName: '导入错误批注.xlsx',
  testId: 'excel-feedback-modal',
  totalFailCount: undefined,
});

const open = defineModel<boolean>('open', { default: false });

interface FeedbackTableRow extends ImportErrorVO {
  _key: string;
}

const feedbackDownloading = ref(false);
const feedbackError = ref('');

const feedbackErrors = computed<FeedbackTableRow[]>(() =>
  (props.result?.errors ?? []).map((item, idx) => ({
    ...item,
    _key: `${idx}-${item.rowNum}-${item.columnName ?? ''}`,
  })),
);

const feedbackToken = computed(() => props.result?.feedbackToken?.trim() ?? '');
const feedbackTotalCount = computed(() => props.result?.totalCount ?? 0);
const feedbackSuccessCount = computed(() => props.result?.successCount ?? 0);
const feedbackFailCount = computed(() =>
  Math.max(
    props.totalFailCount ?? 0,
    props.result?.failCount ?? 0,
    feedbackErrors.value.length,
  ),
);
const isPreviewTruncated = computed(
  () =>
    feedbackErrors.value.length > 0 &&
    feedbackFailCount.value > feedbackErrors.value.length,
);
const canDownloadFeedback = computed(() =>
  Boolean(
    props.directDownloadAction || (feedbackToken.value && props.feedbackAction),
  ),
);

const feedbackTitle = computed(
  () =>
    `导入校验失败（共解析 ${feedbackTotalCount.value} 行，校验失败 ${feedbackFailCount.value} 条）`,
);

const feedbackDescription = computed(() => {
  if (props.commitMode === 'PARTIAL_COMMIT') {
    return `部分提交模式已处理：成功入库 ${feedbackSuccessCount.value} 条，失败 ${feedbackFailCount.value} 条。请对照下表或下载纠错文件修正失败行后另行导入。`;
  }
  return `整批原子导入已中止，实际入库 ${feedbackSuccessCount.value} 条。请对照下表或下载标红批注文件修正后重新上传。`;
});

const feedbackColumns = [
  {
    align: 'center' as const,
    customRender: ({ text }: { text: number }) => `第 ${text} 行`,
    dataIndex: 'rowNum',
    key: 'rowNum',
    title: '行号',
    width: 88,
  },
  {
    dataIndex: 'columnName',
    key: 'columnName',
    title: '出错列',
    width: 120,
  },
  {
    customRender: ({ text }: { text?: null | string }) =>
      text === null || text === undefined || text === '' ? '--' : text,
    dataIndex: 'rawValue',
    ellipsis: true,
    key: 'rawValue',
    title: '原始值',
    width: 140,
  },
  {
    dataIndex: 'errorMessage',
    key: 'errorMessage',
    title: '错误原因',
  },
];

const [FeedbackModal, feedbackModalApi] = useVbenModal({
  cancelText: '关闭',
  class: 'w-[760px]',
  destroyOnClose: true,
  onClosed: () => {
    feedbackError.value = '';
  },
  onOpenChange: (isOpen) => {
    if (open.value !== isOpen) {
      open.value = isOpen;
    }
    if (isOpen) {
      feedbackError.value = '';
    }
  },
  showConfirmButton: false,
  title: '导入校验反馈明细',
});

watch(open, (isOpen) => {
  if (isOpen) {
    feedbackError.value = '';
    feedbackModalApi.open();
  } else {
    void feedbackModalApi.close();
  }
});

onMounted(async () => {
  if (open.value) {
    await nextTick();
    if (open.value) {
      feedbackError.value = '';
      feedbackModalApi.open();
    }
  }
});

async function handleDownloadFeedback(): Promise<void> {
  if (!canDownloadFeedback.value || feedbackDownloading.value) {
    return;
  }
  feedbackDownloading.value = true;
  feedbackError.value = '';
  try {
    if (props.directDownloadAction) {
      await props.directDownloadAction();
      return;
    }
    if (props.feedbackAction && feedbackToken.value) {
      const result = await props.feedbackAction(feedbackToken.value);
      saveBlobDownload(result, props.feedbackFileName);
    }
  } catch (error) {
    feedbackError.value = resolveContextualErrorMessage(
      error,
      '批注或纠错文件已过期或无权下载，请重新触发任务',
    );
  } finally {
    feedbackDownloading.value = false;
  }
}
</script>

<template>
  <FeedbackModal>
    <div class="flex flex-col gap-3" :data-testid="props.testId">
      <Alert
        :description="feedbackDescription"
        show-icon
        :title="feedbackTitle"
        type="warning"
        variant="outlined"
      />

      <Alert
        v-if="isPreviewTruncated"
        data-testid="excel-feedback-truncated-alert"
        show-icon
        :title="`总计失败 ${feedbackFailCount} 条，当前仅预览前 ${feedbackErrors.length} 条，完整出错行请下载纠错/批注文件`"
        type="info"
        variant="outlined"
      />

      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs text-muted-foreground">
          {{
            canDownloadFeedback
              ? '支持下载完整错误明细文件对照核改后重新导入。'
              : '当前校验结果未生成可下载批注或纠错文件，请对照下表错误原因修正后重新上传。'
          }}
        </span>
        <Button
          v-if="canDownloadFeedback"
          data-testid="excel-feedback-download-btn"
          :loading="feedbackDownloading"
          size="small"
          type="primary"
          @click="handleDownloadFeedback"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:download" />
          </template>
          {{ props.downloadButtonText }}
        </Button>
      </div>

      <Alert
        v-if="feedbackError"
        data-testid="excel-feedback-error"
        show-icon
        :title="feedbackError"
        type="error"
        variant="outlined"
      />

      <Table
        bordered
        :columns="feedbackColumns"
        :data-source="feedbackErrors"
        :pagination="{ pageSize: 10, size: 'small' }"
        row-key="_key"
        size="small"
      />
    </div>
  </FeedbackModal>
</template>
