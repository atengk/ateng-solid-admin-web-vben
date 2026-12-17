<script lang="ts" setup>
import type {
  PayMerchantOptionVO,
  PayRefundItemVO,
  PayRefundPageQuery,
} from '../api/pay';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import { Button, message, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import { getPayRefundPageApi, PAY_PERMS, syncPayRefundApi } from '../api/pay';
import {
  createPayRefundColumns,
  createPayRefundSearchSchema,
} from '../pay-config';
import {
  formatMoney,
  normalizeRefundSearchQuery,
  resolvePayChannelMeta,
  resolveRefundStatusMeta,
} from '../pay-helper';

/**
 * VBen 退款单台账页签（Tab 3）：
 * 展示全部退款单与渠道回执，支持点击关联支付单号联动打开订单详情抽屉，
 * 以及对 PENDING 在途退款单执行主动查退同步终态。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayRefundTab' });

const props = defineProps<{
  /** 当前租户启用态商户下拉选项。 */
  merchantOptions: readonly PayMerchantOptionVO[];
}>();

const emit = defineEmits<{
  viewOrder: [orderId: string];
}>();

const { hasAccessByCodes } = useAccess();
const canOperateRefund = computed(
  () =>
    hasAccessByCodes([PAY_PERMS.REFUND_CREATE]) ||
    hasAccessByCodes([PAY_PERMS.ORDER_OPERATE]),
);
const syncingId = ref('');

const [Grid, gridApi] = useVbenVxeGrid<PayRefundItemVO, PayRefundPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createPayRefundSearchSchema(props.merchantOptions),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createPayRefundColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeRefundSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getPayRefundPageApi(query as PayRefundPageQuery);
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

async function handleSyncRefund(row: PayRefundItemVO): Promise<void> {
  if (syncingId.value) {
    return;
  }
  syncingId.value = row.id;
  try {
    await syncPayRefundApi(row.id);
    message.success(`已同步退款单【${row.refundNo}】最新状态`);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '同步退款单状态失败，请稍后重试'),
    );
  } finally {
    syncingId.value = '';
  }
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
      <Grid data-testid="pay-refund-table">
        <template #refundNo="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.refundNo }}
          </span>
        </template>

        <template #payOrderNo="{ row }">
          <Button
            class="h-auto truncate p-0 font-mono text-xs"
            size="small"
            type="link"
            @click="emit('viewOrder', row.payOrderId)"
          >
            {{ row.payOrderNo }}
          </Button>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolvePayChannelMeta(row.channelType).color">
            {{ resolvePayChannelMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #refundAmount="{ row }">
          <span class="text-foreground text-xs font-medium tabular-nums">
            {{ formatMoney(row.refundAmount) }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveRefundStatusMeta(row.status).color">
            {{ resolveRefundStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #reason="{ row }">
          <span
            class="text-muted-foreground block truncate text-xs"
            :title="row.failReason || row.reason || ''"
          >
            {{ row.failReason || row.reason || '--' }}
          </span>
        </template>

        <template #refundTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.refundTime || row.createTime || '--' }}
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
              @click="emit('viewOrder', row.payOrderId)"
            >
              看订单
            </Button>
            <Button
              v-if="row.status === 'PENDING' && canOperateRefund"
              class="px-1"
              :loading="syncingId === row.id"
              size="small"
              type="link"
              @click="handleSyncRefund(row)"
            >
              查退
            </Button>
          </div>
        </template>
      </Grid>
    </div>
  </div>
</template>
