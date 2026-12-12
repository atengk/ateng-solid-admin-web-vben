<script lang="ts" setup>
import type {
  OpenWebhookEventDefinition,
  OpenWebhookLogPageQuery,
  OpenWebhookLogVO,
} from '../api/open-platform';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Modal,
  Skeleton,
  Tag,
} from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  getOpenWebhookLogDetailApi,
  getOpenWebhookLogPageApi,
  replayOpenWebhookLogApi,
} from '../api/open-platform';
import {
  createOpenWebhookLogColumns,
  createOpenWebhookLogSearchSchema,
} from '../open-platform-config';
import {
  canReplayWebhookLog,
  copyPlainText,
  formatDurationMs,
  formatJsonPretty,
  normalizeWebhookLogSearchQuery,
  OPEN_PLATFORM_PERMS,
  resolveDeliveryStatusMeta,
  resolveHttpStatusTagColor,
} from '../open-platform-helper';

/**
 * VBen 出站 Webhook 投递台账与死信重放页签（Tab 4）：
 * 支持多维检索、纯文本载荷与响应片段详情抽屉（防 XSS）及正式失败/死信记录不可变重放。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'OpenWebhookLogTab' });

const props = defineProps<{
  /** 服务端注册的可订阅事件目录 */
  eventTypes: readonly OpenWebhookEventDefinition[];
}>();

const detail = ref<null | OpenWebhookLogVO>(null);
const detailLoading = ref(false);
const detailError = ref('');
let openSeq = 0;

function clearDetailState(): void {
  openSeq += 1;
  detail.value = null;
  detailLoading.value = false;
  detailError.value = '';
}

const [DetailDrawer, detailDrawerApi] = useVbenDrawer<{ logId: string }>({
  cancelText: '关闭',
  class: 'w-[760px]',
  destroyOnClose: true,
  onClosed: () => {
    clearDetailState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = detailDrawerApi.getData();
    const targetId = data?.logId?.trim();
    clearDetailState();
    if (!targetId) {
      detailError.value = '缺少投递台账主键，无法加载详情';
      return;
    }
    const currentSeq = openSeq;
    detailLoading.value = true;
    void getOpenWebhookLogDetailApi(targetId)
      .then((loaded) => {
        if (currentSeq !== openSeq) {
          return;
        }
        detail.value = loaded;
      })
      .catch((error) => {
        if (currentSeq !== openSeq) {
          return;
        }
        detailError.value = resolveContextualErrorMessage(
          error,
          '加载 Webhook 投递日志详情失败，请稍后重试',
        );
      })
      .finally(() => {
        if (currentSeq === openSeq) {
          detailLoading.value = false;
        }
      });
  },
  showConfirmButton: false,
  title: 'Webhook 投递台账详情',
});

const [Grid, gridApi] = useVbenVxeGrid<
  OpenWebhookLogVO,
  OpenWebhookLogPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createOpenWebhookLogSearchSchema(props.eventTypes),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOpenWebhookLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeWebhookLogSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getOpenWebhookLogPageApi(
            query as OpenWebhookLogPageQuery,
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

function openDetailDrawer(row: OpenWebhookLogVO): void {
  detailDrawerApi.setData({ logId: row.id }).open();
}

function handleReplayLog(row: OpenWebhookLogVO): void {
  if (!canReplayWebhookLog(row)) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认使用原始事件载荷（EventId: ${row.eventId}）和最新端点双密钥配置执行不可变重放吗？重放将追加一条新投递台账记录而不会覆写原日志。`,
    okText: '确认立即重放',
    onOk: async () => {
      try {
        const replayed = await replayOpenWebhookLogApi(row.id);
        if (detail.value?.id === row.id) {
          detail.value = replayed;
        }
        message.success('已提交不可变重放，请查看新增重放投递记录');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '重放 Webhook 投递失败，请检查端点状态与网络连通性',
          ),
        );
      }
    },
    title: '重放 Webhook 投递确认',
  });
}

watch(
  () => props.eventTypes,
  (events) => {
    void gridApi.formApi?.updateSchema?.([
      {
        componentProps: {
          options: events.map((evt) => ({
            label: `${evt.label} (${evt.eventType})`,
            value: evt.eventType,
          })),
        },
        fieldName: 'eventType',
      },
    ]);
  },
  { deep: true },
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="open-webhook-log-table">
        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #eventType="{ row }">
          <span class="text-foreground font-mono text-xs">{{
            row.eventType
          }}</span>
        </template>

        <template #eventId="{ row }">
          <span class="text-muted-foreground font-mono text-xs">{{
            row.eventId
          }}</span>
        </template>

        <template #targetUrlMasked="{ row }">
          <span
            class="text-muted-foreground block truncate font-mono text-xs"
            :title="row.targetUrlMasked"
          >
            {{ row.targetUrlMasked }}
          </span>
        </template>

        <template #isTest="{ row }">
          <Tag :color="row.isTest === 1 ? 'default' : 'processing'">
            {{ row.isTest === 1 ? '测试' : '正式' }}
          </Tag>
        </template>

        <template #deliveryStatus="{ row }">
          <Tag :color="resolveDeliveryStatusMeta(row.deliveryStatus).color">
            {{ resolveDeliveryStatusMeta(row.deliveryStatus).label }}
          </Tag>
        </template>

        <template #retryCount="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.retryCount }} / {{ row.maxRetries }}
          </span>
        </template>

        <template #httpStatus="{ row }">
          <Tag
            v-if="row.httpStatus"
            class="tabular-nums"
            :color="resolveHttpStatusTagColor(row.httpStatus)"
          >
            {{ row.httpStatus }}
          </Tag>
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>

        <template #durationMs="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ formatDurationMs(row.durationMs) }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              class="px-1"
              :data-testid="`open-webhook-log-detail-btn-${row.id}`"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:view" />
              </template>
              详情
            </Button>
            <Button
              v-if="canReplayWebhookLog(row)"
              v-access:code="[OPEN_PLATFORM_PERMS.LOG]"
              class="px-1"
              :data-testid="`open-webhook-log-replay-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleReplayLog(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:refresh-right" />
              </template>
              重放
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <DetailDrawer>
      <div
        class="flex flex-col gap-3"
        data-testid="open-webhook-log-detail-drawer"
      >
        <Alert
          v-if="detailError"
          data-testid="open-webhook-log-detail-error"
          show-icon
          :title="detailError"
          type="error"
          variant="outlined"
        />

        <Skeleton v-if="detailLoading" active :paragraph="{ rows: 6 }" />

        <template v-else-if="detail">
          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem label="台账 ID">
              <span class="font-mono text-xs">{{ detail.id }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="投递状态">
              <Tag
                :color="resolveDeliveryStatusMeta(detail.deliveryStatus).color"
              >
                {{ resolveDeliveryStatusMeta(detail.deliveryStatus).label }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem label="事件类型">
              <span class="text-foreground font-mono text-xs">{{
                detail.eventType
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="EventId">
              <span class="font-mono text-xs">{{ detail.eventId }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="投递类型">
              <Tag :color="detail.isTest === 1 ? 'default' : 'processing'">
                {{ detail.isTest === 1 ? '测试推送 (is_test=1)' : '正式事件' }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem label="重试进度">
              <span class="tabular-nums">
                {{ detail.retryCount }} / {{ detail.maxRetries }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="HTTP 状态码">
              <span class="tabular-nums">{{ detail.httpStatus ?? '--' }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="DNS 命中 IP">
              <span class="font-mono text-xs">{{
                detail.resolvedIp || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="失败分类">
              <span class="font-mono text-xs">{{
                detail.failureCategory || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="投递耗时">
              <span class="tabular-nums">{{
                formatDurationMs(detail.durationMs)
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="下次重试时间">
              <span class="tabular-nums">{{
                detail.nextRetryTime || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="重放源日志 ID">
              <span class="font-mono text-xs">{{
                detail.replayFromLogId || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="目标地址 (脱敏)" :span="2">
              <span class="break-all font-mono text-xs">{{
                detail.targetUrlMasked
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="TraceId" :span="2">
              <span class="font-mono text-xs">{{
                detail.traceId || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.errorMessage"
              label="失败摘要"
              :span="2"
            >
              <span class="text-destructive">{{ detail.errorMessage }}</span>
            </DescriptionsItem>
          </Descriptions>

          <div class="border-border bg-muted/40 rounded-md border p-3">
            <div class="mb-1.5 flex items-center justify-between gap-2">
              <span class="text-muted-foreground text-xs font-medium">
                原始出站事件信封载荷 (JSON)
              </span>
              <Button
                size="small"
                variant="outlined"
                @click="
                  copyPlainText(detail.payloadJson || '', '已复制原始出站载荷')
                "
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制载荷
              </Button>
            </div>
            <pre
              class="text-foreground m-0 max-h-60 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed"
              data-testid="open-webhook-log-detail-payload"
              >{{ formatJsonPretty(detail.payloadJson) || '--' }}</pre>
          </div>

          <div class="border-border bg-muted/40 rounded-md border p-3">
            <div class="text-muted-foreground mb-1.5 text-xs font-medium">
              远端响应体片段（不超过 4KB）
            </div>
            <pre
              v-if="detail.responseSnippet"
              class="text-foreground m-0 max-h-56 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-relaxed"
              data-testid="open-webhook-log-detail-response"
              >{{ detail.responseSnippet }}</pre>
            <div v-else class="text-muted-foreground text-xs">无响应体文本</div>
          </div>
        </template>
      </div>

      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <Button @click="() => detailDrawerApi.close()">关闭</Button>
          <Button
            v-if="detail && canReplayWebhookLog(detail)"
            v-access:code="[OPEN_PLATFORM_PERMS.LOG]"
            type="primary"
            @click="handleReplayLog(detail)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:refresh-right" />
            </template>
            重放投递
          </Button>
        </div>
      </template>
    </DetailDrawer>
  </div>
</template>
