<script lang="ts" setup>
import type {
  PayMerchantOptionVO,
  PayOrderPageItemVO,
  PayOrderPageQuery,
} from '../api/pay';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  closePayOrderApi,
  getPayOrderPageApi,
  PAY_PERMS,
  syncPayOrderApi,
} from '../api/pay';
import {
  createPayOrderColumns,
  createPayOrderSearchSchema,
} from '../pay-config';
import {
  computeRemainingRefundableCents,
  formatMoney,
  normalizeOrderSearchQuery,
  resolveOrderRefundStatusMeta,
  resolveOrderStatusMeta,
  resolvePayChannelMeta,
} from '../pay-helper';
import PayRefundCreateModal from './pay-refund-create-modal.vue';

/**
 * VBen 支付订单台账页签（Tab 2）：
 * 提供多维检索、沙箱试单徽标、等宽数值金额列、主动查单同步、关单及快捷发起原路退款。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayOrderTab' });

const props = defineProps<{
  /** 当前租户启用态商户下拉选项。 */
  merchantOptions: readonly PayMerchantOptionVO[];
}>();

const emit = defineEmits<{
  refunded: [];
  viewOrder: [orderId: string];
}>();

const { hasAccessByCodes } = useAccess();
const canOperateOrder = computed(() =>
  hasAccessByCodes([PAY_PERMS.ORDER_OPERATE]),
);
const canCreateRefund = computed(() =>
  hasAccessByCodes([PAY_PERMS.REFUND_CREATE]),
);

const syncingId = ref('');
const refundModalOpen = ref(false);
const refundTarget = reactive({
  paidAmount: '0.00',
  payOrderNo: '',
  refundedAmount: '0.00',
});

const [Grid, gridApi] = useVbenVxeGrid<PayOrderPageItemVO, PayOrderPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createPayOrderSearchSchema(props.merchantOptions),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    cellConfig: {
      height: 60,
    },
    columns: createPayOrderColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeOrderSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getPayOrderPageApi(query as PayOrderPageQuery);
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

function canRefundRow(row: PayOrderPageItemVO): boolean {
  return (
    canCreateRefund.value &&
    row.status === 'SUCCESS' &&
    row.refundStatus !== 'FULL' &&
    computeRemainingRefundableCents(row.paidAmount, row.refundedAmount) > 0
  );
}

async function handleSyncOrder(row: PayOrderPageItemVO): Promise<void> {
  if (syncingId.value) {
    return;
  }
  syncingId.value = row.id;
  try {
    await syncPayOrderApi(row.id);
    message.success(`已同步订单【${row.payOrderNo}】状态`);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '主动查单同步失败，请稍后重试'),
    );
  } finally {
    syncingId.value = '';
  }
}

function handleCloseOrder(row: PayOrderPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认关闭待支付订单【${row.payOrderNo}】吗？关单前服务端将先向渠道核实未支付。`,
    okText: '确认关单',
    onOk: async () => {
      try {
        await closePayOrderApi(row.id, '管理员手动关单');
        message.success(`已关闭订单【${row.payOrderNo}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '关闭支付订单失败，请刷新状态后重试',
          ),
        );
      }
    },
    title: '关闭支付订单确认',
  });
}

function openRefundModal(row: PayOrderPageItemVO): void {
  refundTarget.payOrderNo = row.payOrderNo;
  refundTarget.paidAmount = row.paidAmount;
  refundTarget.refundedAmount = row.refundedAmount;
  refundModalOpen.value = true;
}

async function handleRefunded(): Promise<void> {
  await gridApi.query();
  emit('refunded');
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
      <Grid data-testid="pay-order-table">
        <template #payOrderNo="{ row }">
          <div class="inline-flex max-w-full items-center gap-1.5">
            <Button
              class="h-auto truncate p-0 font-mono text-xs"
              size="small"
              type="link"
              @click="emit('viewOrder', row.id)"
            >
              {{ row.payOrderNo }}
            </Button>
            <Tag v-if="row.sandboxTest" color="warning">沙箱</Tag>
          </div>
        </template>

        <template #bizOrderNo="{ row }">
          <div class="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.bizOrderNo"
            >
              {{ row.bizOrderNo }}
            </span>
            <span
              class="text-muted-foreground truncate font-mono text-[11px]"
              :title="row.bizType"
            >
              {{ row.bizType }}
            </span>
          </div>
        </template>

        <template #merchantCode="{ row }">
          <div class="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.merchantCode"
            >
              {{ row.merchantCode }}
            </span>
            <Tag
              class="w-fit"
              :color="resolvePayChannelMeta(row.channelType).color"
            >
              {{ resolvePayChannelMeta(row.channelType).label }}
            </Tag>
          </div>
        </template>

        <template #totalAmount="{ row }">
          <div class="flex flex-col leading-tight tabular-nums">
            <span class="text-foreground text-xs font-medium">
              {{ formatMoney(row.totalAmount) }}
            </span>
            <span
              v-if="row.refundedAmount && row.refundedAmount !== '0.00'"
              class="text-muted-foreground text-[11px]"
            >
              退 {{ formatMoney(row.refundedAmount) }}
            </span>
          </div>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveOrderStatusMeta(row.status).color">
            {{ resolveOrderStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #refundStatus="{ row }">
          <Tag :color="resolveOrderRefundStatusMeta(row.refundStatus).color">
            {{ resolveOrderRefundStatusMeta(row.refundStatus).label }}
          </Tag>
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
              @click="emit('viewOrder', row.id)"
            >
              详情
            </Button>
            <Button
              v-if="canOperateOrder"
              class="px-1"
              :data-testid="`pay-order-sync-btn-${row.id}`"
              :loading="syncingId === row.id"
              size="small"
              type="link"
              @click="handleSyncOrder(row)"
            >
              查单
            </Button>
            <Button
              v-if="canOperateOrder && row.status === 'WAITING'"
              class="px-1"
              :data-testid="`pay-order-close-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleCloseOrder(row)"
            >
              关单
            </Button>
            <Button
              v-if="canRefundRow(row)"
              class="px-1"
              danger
              :data-testid="`pay-order-refund-btn-${row.id}`"
              size="small"
              type="link"
              @click="openRefundModal(row)"
            >
              退款
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <PayRefundCreateModal
      v-model:open="refundModalOpen"
      :paid-amount="refundTarget.paidAmount"
      :pay-order-no="refundTarget.payOrderNo"
      :refunded-amount="refundTarget.refundedAmount"
      @refunded="handleRefunded"
    />
  </div>
</template>
