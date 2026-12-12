<script lang="ts" setup>
import type { OpenWebhookTestResultVO } from '../api/open-platform';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Descriptions,
  DescriptionsItem,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { testOpenWebhookApi } from '../api/open-platform';
import {
  formatDurationMs,
  resolveDeliveryStatusMeta,
  resolveHttpStatusTagColor,
} from '../open-platform-helper';

/**
 * 出站 Webhook 测试推送即时诊断回执抽屉（580px）：
 * 打开时触发同步测试推送（is_test = 1，不计入熔断计数），以纯文本展示响应体片段防 XSS。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'OpenWebhookTestDrawer' });

export interface OpenWebhookTestDrawerData {
  webhookId: string;
  webhookName: string;
}

const webhookName = ref('');
const loading = ref(false);
const result = ref<null | OpenWebhookTestResultVO>(null);
const errorMessage = ref('');
let openSeq = 0;

const deliveryStatusMeta = computed(() =>
  resolveDeliveryStatusMeta(result.value?.deliveryStatus),
);

function resetState(): void {
  openSeq += 1;
  webhookName.value = '';
  loading.value = false;
  result.value = null;
  errorMessage.value = '';
}

async function runTestDelivery(webhookId: string): Promise<void> {
  const currentSeq = openSeq;
  loading.value = true;
  result.value = null;
  errorMessage.value = '';
  try {
    const res = await testOpenWebhookApi(webhookId);
    if (currentSeq !== openSeq) {
      return;
    }
    result.value = res;
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    errorMessage.value = resolveContextualErrorMessage(
      error,
      '测试推送请求执行失败，请检查目标地址与网络连通性',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

const [Drawer, drawerApi] = useVbenDrawer<OpenWebhookTestDrawerData>({
  cancelText: '关闭',
  class: 'w-[580px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = drawerApi.getData();
    resetState();
    webhookName.value = data?.webhookName?.trim() ?? '';
    drawerApi.setState({
      title: webhookName.value
        ? `测试推送回执 - ${webhookName.value}`
        : '测试推送回执',
    });
    const targetId = data?.webhookId?.trim();
    if (targetId) {
      void runTestDelivery(targetId);
    } else {
      errorMessage.value = '缺少 Webhook 订阅标识，无法发起测试推送';
    }
  },
  showConfirmButton: false,
  title: '测试推送回执',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="open-webhook-test-drawer">
      <Alert
        show-icon
        title="测试推送发送事件 open.ping.test（is_test = 1），不计入连续失败次数、不触发熔断且不进入退避重试队列。"
        type="info"
        variant="outlined"
      />

      <Alert
        v-if="errorMessage"
        data-testid="open-webhook-test-error"
        show-icon
        :title="errorMessage"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

      <template v-else-if="result">
        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="投递判定">
            <Tag
              :color="result.success ? 'success' : 'error'"
              data-testid="open-webhook-test-result-tag"
            >
              {{ result.success ? '送达成功' : '投递失败' }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="台账状态">
            <Tag :color="deliveryStatusMeta.color">
              {{ deliveryStatusMeta.label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="EventId">
            <span class="text-foreground font-mono text-xs">{{
              result.eventId || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="台账 ID">
            <span class="text-muted-foreground font-mono text-xs">{{
              result.logId || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="HTTP 状态">
            <Tag
              v-if="result.httpStatus"
              class="tabular-nums"
              :color="resolveHttpStatusTagColor(result.httpStatus)"
            >
              {{ result.httpStatus }}
            </Tag>
            <span v-else class="text-muted-foreground text-xs">--</span>
          </DescriptionsItem>
          <DescriptionsItem label="投递耗时">
            <span class="tabular-nums">{{
              formatDurationMs(result.durationMs)
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="DNS 命中 IP">
            <span class="text-foreground font-mono text-xs">{{
              result.resolvedIp || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="失败分类">
            <span class="text-muted-foreground font-mono text-xs">{{
              result.failureCategory || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="发生时间" :span="2">
            <span class="tabular-nums">{{ result.occurredTime || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem
            v-if="result.errorMessage"
            label="诊断摘要"
            :span="2"
          >
            <span class="text-destructive">{{ result.errorMessage }}</span>
          </DescriptionsItem>
        </Descriptions>

        <div class="border-border bg-muted/40 rounded-md border p-3">
          <div class="text-muted-foreground mb-1.5 text-xs font-medium">
            远端响应体片段（不超过 4KB）
          </div>
          <pre
            v-if="result.responseSnippet"
            class="text-foreground m-0 max-h-60 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed"
            data-testid="open-webhook-test-response-snippet"
            >{{ result.responseSnippet }}</pre>
          <span v-else class="text-muted-foreground text-xs">无响应体文本</span>
        </div>
      </template>
    </div>
  </Drawer>
</template>
