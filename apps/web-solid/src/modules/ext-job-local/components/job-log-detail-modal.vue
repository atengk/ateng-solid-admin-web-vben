<script lang="ts" setup>
import type { JobLogDetailVO } from '../api/job-local';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Spin,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import { getJobLogDetailApi } from '../api/job-local';
import {
  formatDurationMs,
  formatLogDetailClipboardText,
  getJobLogStatusMeta,
  getJobLogTriggerTypeMeta,
} from '../job-local-helper';

/**
 * 执行日志详情弹窗（`760px`）：
 * 按需拉取执行链路日志与异常堆栈，严格以纯文本等宽 `<pre>` 安全渲染（禁止原始 HTML 注入）并支持一键复制。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'JobLogDetailModal' });

export interface JobLogDetailModalData {
  logId: string;
}

const loading = ref(false);
const loadError = ref('');
const detail = ref<JobLogDetailVO | null>(null);
let openSeq = 0;

const formattedLogsText = computed(() => {
  const lines = detail.value?.logs ?? [];
  return lines.length > 0 ? lines.join('\n') : '';
});

function resetState(): void {
  loading.value = false;
  loadError.value = '';
  detail.value = null;
}

async function loadDetail(logId?: string): Promise<void> {
  resetState();
  if (!logId) {
    loadError.value = '缺少执行日志 ID';
    return;
  }
  const currentSeq = ++openSeq;
  loading.value = true;
  try {
    const data = await getJobLogDetailApi(logId);
    if (currentSeq !== openSeq) {
      return;
    }
    detail.value = data;
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载执行日志详情失败',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

async function handleCopyAll(): Promise<void> {
  if (!detail.value) {
    return;
  }
  const text = formatLogDetailClipboardText(detail.value);
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      message.warning('当前浏览器环境不支持剪贴板写入');
      return;
    }
    await navigator.clipboard.writeText(text);
    message.success($t('extJobLocal.logDetail.copySuccess'));
  } catch {
    message.warning('剪贴板复制失败，请手动选中复制');
  }
}

const [Modal, modalApi] = useVbenModal<JobLogDetailModalData>({
  cancelText: $t('extJobLocal.actions.close'),
  class: 'w-[760px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = modalApi.getData() as JobLogDetailModalData | undefined;
    void loadDetail(data?.logId);
  },
  showConfirmButton: false,
  title: $t('extJobLocal.logDetail.title'),
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-4" data-testid="job-local-log-detail-dialog">
      <div class="flex items-center justify-end">
        <Button
          data-testid="job-local-log-detail-copy-btn"
          :disabled="!detail"
          size="small"
          @click="handleCopyAll"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:copy-document" />
          </template>
          {{ $t('extJobLocal.logDetail.copy') }}
        </Button>
      </div>

      <Alert
        v-if="loadError"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Spin :spinning="loading">
        <div v-if="detail" class="flex flex-col gap-4">
          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem :label="$t('extJobLocal.logDetail.jobName')">
              <span class="font-mono text-xs">{{ detail.jobName }}</span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.status')">
              <Tag :color="getJobLogStatusMeta(detail.status).color">
                {{ getJobLogStatusMeta(detail.status).label }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.triggerType')">
              <Tag :color="getJobLogTriggerTypeMeta(detail.triggerType).color">
                {{ getJobLogTriggerTypeMeta(detail.triggerType).label }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.traceId')">
              <span class="font-mono text-xs">{{ detail.traceId || '—' }}</span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.nodeId')">
              <span class="font-mono text-xs">{{ detail.nodeId || '—' }}</span>
            </DescriptionsItem>
            <DescriptionsItem
              :label="$t('extJobLocal.logDetail.executionTenantId')"
            >
              <span class="font-mono text-xs">
                {{ detail.executionTenantId || '—' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.fireTime')">
              <span class="tabular-nums">{{ detail.fireTime || '—' }}</span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.finishTime')">
              <span class="tabular-nums">{{ detail.finishTime || '—' }}</span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.duration')">
              <span class="tabular-nums">
                {{ formatDurationMs(detail.durationMs) }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem :label="$t('extJobLocal.logDetail.retryCount')">
              <span class="tabular-nums">{{ detail.retryCount }}</span>
            </DescriptionsItem>
            <DescriptionsItem
              :label="$t('extJobLocal.logDetail.resultMsg')"
              :span="2"
            >
              <span class="whitespace-pre-wrap break-all text-xs">
                {{ detail.resultMsg || '—' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.errorMessage"
              :label="$t('extJobLocal.logDetail.errorMessage')"
              :span="2"
            >
              <span
                class="text-destructive whitespace-pre-wrap break-all text-xs"
              >
                {{ detail.errorMessage }}
              </span>
            </DescriptionsItem>
          </Descriptions>

          <div class="flex flex-col gap-1.5">
            <div class="text-foreground text-xs font-medium">
              {{ $t('extJobLocal.logDetail.logsTitle') }}
            </div>
            <pre
              v-if="formattedLogsText"
              class="border-border bg-muted/40 text-foreground m-0 max-h-60 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
              >{{ formattedLogsText }}</pre>
            <div
              v-else
              class="border-border text-muted-foreground rounded-md border border-dashed px-3 py-4 text-center text-xs"
            >
              {{ $t('extJobLocal.logDetail.emptyLogs') }}
            </div>
          </div>

          <div v-if="detail.errorStack" class="flex flex-col gap-1.5">
            <div class="text-destructive text-xs font-medium">
              {{ $t('extJobLocal.logDetail.errorStackTitle') }}
            </div>
            <pre
              class="border-destructive/30 bg-destructive/5 text-destructive m-0 max-h-60 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
              >{{ detail.errorStack }}</pre>
          </div>
        </div>
      </Spin>
    </div>
  </Modal>
</template>
