<script lang="ts" setup>
import type {
  PayMerchantOptionVO,
  PayNotifyLogDetailVO,
  PayNotifyLogPageItemVO,
  PayNotifyLogPageQuery,
} from '../api/pay';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';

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
  getPayNotifyLogDetailApi,
  getPayNotifyLogPageApi,
  PAY_PERMS,
  replayPayNotifyLogApi,
} from '../api/pay';
import {
  createPayNotifyLogColumns,
  createPayNotifyLogSearchSchema,
} from '../pay-config';
import {
  canReplayNotifyLog,
  formatDurationMs,
  formatPrettyJson,
  normalizeNotifyLogSearchQuery,
  resolveNotifyEventLabel,
  resolvePayChannelMeta,
  resolveProcessStatusMeta,
  resolveVerifyStatusMeta,
} from '../pay-helper';

/**
 * VBen 异步回调通知日志只读页签（Tab 4）：
 * 展示入站验签状态、处理状态、HTTP 应答码、白名单请求头与截断原始报文快照，
 * 严格仅对 VERIFIED + FAILED 记录向具备 ext:pay:notify:replay 权限的账号开放「幂等重放」按钮。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayNotifyLogTab' });

const props = defineProps<{
  /** 当前租户启用态商户下拉选项。 */
  merchantOptions: readonly PayMerchantOptionVO[];
}>();

const { hasAccessByCodes } = useAccess();
const canReplay = computed(() => hasAccessByCodes([PAY_PERMS.NOTIFY_REPLAY]));

const activeDetail = ref<null | PayNotifyLogDetailVO>(null);
const detailLoading = ref(false);
const detailError = ref('');
let openSeq = 0;

function clearDetailState(): void {
  openSeq += 1;
  activeDetail.value = null;
  detailLoading.value = false;
  detailError.value = '';
}

const [DetailDrawer, detailDrawerApi] = useVbenDrawer<{ logId: string }>({
  cancelText: '关闭',
  class: 'w-[720px]',
  destroyOnClose: true,
  onClosed: () => {
    clearDetailState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = detailDrawerApi.getData();
    const targetId = data?.logId?.trim() ?? '';
    clearDetailState();
    if (!targetId) {
      detailError.value = '缺少异步通知日志主键，无法加载详情';
      return;
    }
    const currentSeq = openSeq;
    detailLoading.value = true;
    void getPayNotifyLogDetailApi(targetId)
      .then((loaded) => {
        if (currentSeq !== openSeq) {
          return;
        }
        activeDetail.value = loaded;
      })
      .catch((error) => {
        if (currentSeq !== openSeq) {
          return;
        }
        detailError.value = resolveContextualErrorMessage(
          error,
          '加载异步通知日志详情失败',
        );
      })
      .finally(() => {
        if (currentSeq === openSeq) {
          detailLoading.value = false;
        }
      });
  },
  showConfirmButton: false,
  title: '异步回调通知详情',
});

const [Grid, gridApi] = useVbenVxeGrid<
  PayNotifyLogPageItemVO,
  PayNotifyLogPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createPayNotifyLogSearchSchema(props.merchantOptions),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    cellConfig: {
      height: 60,
    },
    columns: createPayNotifyLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeNotifyLogSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getPayNotifyLogPageApi(
            query as PayNotifyLogPageQuery,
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

function openDetailDrawer(row: PayNotifyLogPageItemVO): void {
  detailDrawerApi.setData({ logId: row.id }).open();
}

function handleReplay(row: PayNotifyLogPageItemVO): void {
  if (!canReplay.value || !canReplayNotifyLog(row)) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认基于已验签的原始报文重新推进通知记录 #${row.id} 吗？系统将使用幂等锁防止重复入账。`,
    okText: '确认重放',
    onOk: async () => {
      try {
        const updated = await replayPayNotifyLogApi(row.id);
        if (activeDetail.value?.id === row.id) {
          activeDetail.value = updated;
        }
        message.success(
          `已完成异步回调幂等重放（当前状态：${resolveProcessStatusMeta(updated.processStatus).label}）`,
        );
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '重放异步回调失败，请查看详情日志',
          ),
        );
      }
    },
    title: '幂等重放异步回调确认',
  });
}

watch(
  () => props.merchantOptions,
  (options) => {
    gridApi.formApi?.updateSchema?.([
      {
        componentProps: {
          options: options.map((item) => ({
            label: `${item.merchantName} (${item.merchantCode})`,
            value: item.id,
          })),
        },
        fieldName: 'merchantId',
      },
    ]);
  },
);

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="pay-notify-table">
        <template #payOrderNo="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.payOrderNo || '--' }}
          </span>
        </template>

        <template #merchantCode="{ row }">
          <div class="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.merchantCode || '未知令牌'"
            >
              {{ row.merchantCode || '未知令牌' }}
            </span>
            <Tag
              class="w-fit"
              :color="resolvePayChannelMeta(row.channelType).color"
            >
              {{ resolvePayChannelMeta(row.channelType).label }}
            </Tag>
          </div>
        </template>

        <template #notifyEventType="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ resolveNotifyEventLabel(row.notifyEventType) }}
          </span>
        </template>

        <template #verifyStatus="{ row }">
          <Tag :color="resolveVerifyStatusMeta(row.verifyStatus).color">
            {{ resolveVerifyStatusMeta(row.verifyStatus).label }}
          </Tag>
        </template>

        <template #processStatus="{ row }">
          <Tag :color="resolveProcessStatusMeta(row.processStatus).color">
            {{ resolveProcessStatusMeta(row.processStatus).label }}
          </Tag>
        </template>

        <template #httpStatus="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.httpStatus }} · {{ formatDurationMs(row.durationMs) }}
          </span>
        </template>

        <template #replayCount="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.replayCount }}
          </span>
        </template>

        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              class="px-1"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="canReplay && canReplayNotifyLog(row)"
              class="px-1"
              :data-testid="`pay-notify-replay-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleReplay(row)"
            >
              幂等重放
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <DetailDrawer>
      <div class="flex flex-col gap-4" data-testid="pay-notify-detail-drawer">
        <Alert
          v-if="detailError"
          role="alert"
          show-icon
          :title="detailError"
          type="error"
          variant="outlined"
        />

        <Skeleton v-if="detailLoading" active :paragraph="{ rows: 8 }" />

        <template v-else-if="activeDetail">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <Tag
                :color="
                  resolveVerifyStatusMeta(activeDetail.verifyStatus).color
                "
              >
                {{ resolveVerifyStatusMeta(activeDetail.verifyStatus).label }}
              </Tag>
              <Tag
                :color="
                  resolveProcessStatusMeta(activeDetail.processStatus).color
                "
              >
                {{ resolveProcessStatusMeta(activeDetail.processStatus).label }}
              </Tag>
              <span class="text-muted-foreground text-xs tabular-nums">
                HTTP {{ activeDetail.httpStatus }} ·
                {{ formatDurationMs(activeDetail.durationMs) }}
              </span>
            </div>

            <Button
              v-if="canReplay && canReplayNotifyLog(activeDetail)"
              html-type="button"
              size="small"
              type="primary"
              @click="handleReplay(activeDetail)"
            >
              幂等重放
            </Button>
          </div>

          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem label="日志 ID">
              <span class="font-mono text-xs">{{ activeDetail.id }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="回调令牌(脱敏)">
              <span class="font-mono text-xs">{{
                activeDetail.notifyTokenMasked || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="商户编码">
              <span class="font-mono text-xs">{{
                activeDetail.merchantCode || '未知'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="事件类型">
              {{ resolveNotifyEventLabel(activeDetail.notifyEventType) }}
            </DescriptionsItem>
            <DescriptionsItem label="支付单号">
              <span class="font-mono text-xs">{{
                activeDetail.payOrderNo || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="退款单号">
              <span class="font-mono text-xs">{{
                activeDetail.refundNo || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="来源 IP">
              <span class="text-xs tabular-nums">{{
                activeDetail.clientIp || '--'
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="已重放次数">
              <span class="text-xs tabular-nums">{{
                activeDetail.replayCount
              }}</span>
            </DescriptionsItem>
            <DescriptionsItem
              v-if="activeDetail.errorMessage"
              label="错误摘要"
              :span="2"
            >
              <span class="text-destructive text-xs">{{
                activeDetail.errorMessage
              }}</span>
            </DescriptionsItem>
          </Descriptions>

          <section class="flex flex-col gap-1.5">
            <h3 class="text-foreground m-0 text-xs font-semibold">
              白名单请求头（Headers）
            </h3>
            <pre
              class="border-border bg-muted/40 text-foreground m-0 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs"
              >{{ formatPrettyJson(activeDetail.headersJson) || '{}' }}</pre>
          </section>

          <section class="flex flex-col gap-1.5">
            <h3 class="text-foreground m-0 text-xs font-semibold">
              截断原始请求体（Request Body）
            </h3>
            <pre
              class="border-border bg-muted/40 text-foreground m-0 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs"
              >{{ formatPrettyJson(activeDetail.requestBody) || '--' }}</pre>
          </section>

          <section class="flex flex-col gap-1.5">
            <h3 class="text-foreground m-0 text-xs font-semibold">
              渠道应答报文（Response Body）
            </h3>
            <pre
              class="border-border bg-muted/40 text-foreground m-0 max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs"
              >{{ activeDetail.responseBody || '--' }}</pre>
          </section>
        </template>
      </div>
    </DetailDrawer>
  </div>
</template>
