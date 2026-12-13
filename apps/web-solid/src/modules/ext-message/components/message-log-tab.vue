<script lang="ts" setup>
import type {
  MessageLogDetailVO,
  MessageLogPageQuery,
  MessageLogVO,
} from '../api/message';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

import { useAccess } from '@vben/access';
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
  getMessageLogDetailApi,
  getMessageLogPageApi,
  MESSAGE_PERMS,
  resendMessageLogApi,
} from '../api/message';
import {
  createMessageLogColumns,
  createMessageLogSearchSchema,
} from '../message-config';
import {
  formatDurationMs,
  MAX_RESEND_ATTEMPTS,
  normalizeLogSearchQuery,
  resolveChannelTypeMeta,
  resolveLogStatusMeta,
  resolveReceiverTypeLabel,
} from '../message-helper';

/**
 * VBen 消息发送台账审计与不可变人工重发页签（Tab 3）：
 * 支持多维条件检索、仅渲染脱敏收件人/纯文本正文摘要（防 XSS），
 * 并在满足正式失败且未闭环条件时提供二次确认的 CAS 不可变重发操作。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'MessageLogTab' });

const props = withDefaults(
  defineProps<{
    /** 可选初始定位批次号（由发送抽屉跳转传入） */
    initialBatchId?: string;
  }>(),
  {
    initialBatchId: '',
  },
);

const emit = defineEmits<{
  openSend: [];
}>();

const { hasAccessByCodes } = useAccess();
const pendingBatchId = ref(props.initialBatchId.trim());
const detail = ref<MessageLogDetailVO | null>(null);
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
  class: 'w-[680px]',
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
      detailError.value = '缺少发送台账主键，无法加载详情';
      return;
    }
    const currentSeq = openSeq;
    detailLoading.value = true;
    void getMessageLogDetailApi(targetId)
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
          '加载发送台账详情失败，请稍后重试',
        );
      })
      .finally(() => {
        if (currentSeq === openSeq) {
          detailLoading.value = false;
        }
      });
  },
  showConfirmButton: false,
  title: '发送台账审计详情',
});

const [Grid, gridApi] = useVbenVxeGrid<MessageLogVO, MessageLogPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createMessageLogSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMessageLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const mergedValues = {
            ...formValues,
            ...(formValues.batchId === undefined && pendingBatchId.value
              ? { batchId: pendingBatchId.value }
              : {}),
          };
          pendingBatchId.value = '';
          const filters = normalizeLogSearchQuery(mergedValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getMessageLogPageApi(query as MessageLogPageQuery);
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

function openDetailDrawer(row: MessageLogVO): void {
  detailDrawerApi.setData({ logId: row.id }).open();
}

function handleResendLog(row: MessageLogVO): void {
  if (!row.canResend || !hasAccessByCodes([MESSAGE_PERMS.SEND])) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认使用当前最新启用渠道配置向【${row.receiverMasked}】重新发送消息吗？本次重发将追加一条新台账记录而不会覆写原日志（单条失败链最多重发 ${MAX_RESEND_ATTEMPTS} 次）。`,
    okText: '确认立即重发',
    onOk: async () => {
      try {
        const created = await resendMessageLogApi(row.id);
        if (created.status === 'FAILED' && created.errorMessage) {
          message.warning(`重发已记录但网关返回失败：${created.errorMessage}`);
        } else {
          message.success('已提交不可变重发并生成新台账记录');
        }
        if (detail.value?.id === row.id) {
          detail.value = created;
        }
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '重发消息失败，请确认目标渠道状态正常后重试',
          ),
        );
      }
    },
    title: '不可变人工重发确认',
  });
}

watch(
  () => props.initialBatchId,
  (nextBatchId) => {
    const trimmed = nextBatchId?.trim() ?? '';
    if (!trimmed) {
      return;
    }
    pendingBatchId.value = trimmed;
    void gridApi.formApi?.setValues?.({ batchId: trimmed });
    void gridApi.query();
  },
);

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="message-log-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[MESSAGE_PERMS.SEND]"
              data-testid="message-log-open-send-btn"
              type="primary"
              @click="emit('openSend')"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:promotion" />
              </template>
              手动发信 / 试发
            </Button>
          </div>
        </template>

        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolveChannelTypeMeta(row.channelType).color">
            {{ resolveChannelTypeMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #templateCode="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.templateCode || '--' }}
          </span>
        </template>

        <template #receiverMasked="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.receiverMasked }}
          </span>
        </template>

        <template #renderedSubject="{ row }">
          <span
            class="text-muted-foreground block truncate text-xs"
            :title="row.renderedSubject || ''"
          >
            {{ row.renderedSubject || '--' }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveLogStatusMeta(row.status).color">
            {{ resolveLogStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #isTest="{ row }">
          <Tag :color="row.isTest === 1 ? 'default' : 'processing'">
            {{ row.isTest === 1 ? '试发' : '正式' }}
          </Tag>
        </template>

        <template #retryCount="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.retryCount }}/{{ MAX_RESEND_ATTEMPTS }}
          </span>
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
              :data-testid="`message-log-detail-btn-${row.id}`"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="row.canResend"
              v-access:code="[MESSAGE_PERMS.SEND]"
              class="px-1"
              :data-testid="`message-log-resend-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleResendLog(row)"
            >
              重发
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <DetailDrawer>
      <div class="flex flex-col gap-3" data-testid="message-log-detail-drawer">
        <Alert
          v-if="detailError"
          data-testid="message-log-detail-error"
          role="alert"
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
            <DescriptionsItem label="批次号">
              <span class="font-mono text-xs">{{ detail.batchId }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="根日志 ID">
              <span class="font-mono text-xs">{{ detail.rootLogId }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="重发来源 ID">
              <span class="font-mono text-xs">{{
                detail.retryFromLogId || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="通道与渠道">
              <span>
                {{ resolveChannelTypeMeta(detail.channelType).label }} ·
                {{ detail.channelCode || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="渠道归属租户">
              <span class="font-mono text-xs">
                {{
                  detail.channelTenantId === '0'
                    ? '平台共享 (0)'
                    : detail.channelTenantId || '--'
                }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="模板编码">
              <span class="font-mono text-xs">{{
                detail.templateCode || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="收件目标(脱敏)">
              <span class="font-mono text-xs">
                {{ resolveReceiverTypeLabel(detail.receiverType) }} ·
                {{ detail.receiverMasked }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="发送状态">
              <Tag :color="resolveLogStatusMeta(detail.status).color">
                {{ resolveLogStatusMeta(detail.status).label }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem label="重发链状态">
              <span class="text-xs tabular-nums">
                已重发 {{ detail.retryCount }}/{{ MAX_RESEND_ATTEMPTS }} ·
                {{
                  detail.retryResolved === 1
                    ? '已闭环'
                    : detail.canResend
                      ? '允许重发'
                      : '不可重发'
                }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="三方回执 ID">
              <span class="font-mono text-xs">{{
                detail.providerMsgId || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="投递耗时">
              <span class="text-xs tabular-nums">{{
                formatDurationMs(detail.durationMs)
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="TraceId">
              <span class="font-mono text-xs">{{
                detail.traceId || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="发送时间">
              <span class="text-xs tabular-nums">{{ detail.createTime }}</span>
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.renderedSubject"
              label="渲染主题"
              :span="2"
            >
              <span>{{ detail.renderedSubject }}</span>
            </DescriptionsItem>
          </Descriptions>

          <Alert
            v-if="detail.errorMessage || detail.errorCode"
            role="alert"
            show-icon
            :title="`失败原因摘要（已脱敏）${detail.errorCode ? ` [${detail.errorCode}]` : ''}`"
            type="error"
            variant="outlined"
          >
            <template #description>
              <pre
                class="m-0 whitespace-pre-wrap break-words font-sans text-xs"
                >{{ detail.errorMessage || '网关调用异常' }}</pre>
            </template>
          </Alert>

          <div class="border-border bg-muted/40 rounded-md border p-3">
            <div class="text-muted-foreground mb-1.5 text-xs font-medium">
              渲染正文截断摘要（纯文本只读展示）
            </div>
            <pre
              v-if="detail.renderedSnippet"
              class="text-foreground m-0 max-h-60 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed"
              data-testid="message-log-detail-snippet"
              >{{ detail.renderedSnippet }}</pre>
            <div v-else class="text-muted-foreground text-xs">无正文摘要</div>
          </div>
        </template>
      </div>

      <template #footer>
        <div class="flex items-center justify-end gap-2">
          <Button @click="() => detailDrawerApi.close()">关闭</Button>
          <Button
            v-if="detail && detail.canResend"
            v-access:code="[MESSAGE_PERMS.SEND]"
            type="primary"
            @click="handleResendLog(detail)"
          >
            重发消息
          </Button>
        </div>
      </template>
    </DetailDrawer>
  </div>
</template>
