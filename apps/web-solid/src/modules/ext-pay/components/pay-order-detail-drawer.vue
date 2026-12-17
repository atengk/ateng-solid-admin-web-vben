<script lang="ts" setup>
import type { PayOrderDetailVO, PayRefundItemVO } from '../api/pay';

import { computed, ref } from 'vue';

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
  Table,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  closePayOrderApi,
  getPayOrderDetailApi,
  PAY_PERMS,
  syncPayOrderApi,
  syncPayRefundApi,
} from '../api/pay';
import {
  computeRemainingRefundableCents,
  formatMoney,
  resolveOrderRefundStatusMeta,
  resolveOrderStatusMeta,
  resolvePayChannelMeta,
  resolveRefundStatusMeta,
  resolveTradeSceneLabel,
} from '../pay-helper';
import PayRefundCreateModal from './pay-refund-create-modal.vue';

/**
 * VBen 支付订单详情只读与运维抽屉（740px）：
 * 展示交易金额汇总、业务单据、渠道流水号、关联退款单明细，
 * 并集成主动查单同步、手动关单、原路退款与在途退款查退操作。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface PayOrderDetailDrawerData {
  orderId: string;
}

defineOptions({ name: 'PayOrderDetailDrawer' });

const emit = defineEmits<{
  changed: [];
}>();

const { hasAccessByCodes } = useAccess();
const canOperateOrder = computed(() =>
  hasAccessByCodes([PAY_PERMS.ORDER_OPERATE]),
);
const canCreateRefund = computed(() =>
  hasAccessByCodes([PAY_PERMS.REFUND_CREATE]),
);

const detail = ref<null | PayOrderDetailVO>(null);
const loading = ref(false);
const loadError = ref('');
const actionLoading = ref(false);
const syncingRefundId = ref('');
const refundModalOpen = ref(false);
const activeOrderId = ref('');
let openSeq = 0;

const remainingRefundCents = computed(() => {
  if (!detail.value) {
    return 0;
  }
  return computeRemainingRefundableCents(
    detail.value.paidAmount,
    detail.value.refundedAmount,
  );
});

const canRefundOrder = computed(
  () =>
    canCreateRefund.value &&
    detail.value?.status === 'SUCCESS' &&
    detail.value.refundStatus !== 'FULL' &&
    remainingRefundCents.value > 0,
);

const refundColumns = [
  { dataIndex: 'refundNo', key: 'refundNo', title: '退款单号' },
  {
    align: 'right' as const,
    dataIndex: 'refundAmount',
    key: 'refundAmount',
    title: '金额',
    width: 96,
  },
  {
    align: 'center' as const,
    dataIndex: 'status',
    key: 'status',
    title: '状态',
    width: 92,
  },
  { dataIndex: 'reason', key: 'reason', title: '原因 / 失败摘要' },
  { dataIndex: 'refundTime', key: 'refundTime', title: '时间', width: 142 },
  {
    align: 'center' as const,
    key: 'actions',
    title: '操作',
    width: 84,
  },
];

function clearState(): void {
  openSeq += 1;
  detail.value = null;
  loading.value = false;
  loadError.value = '';
  actionLoading.value = false;
  syncingRefundId.value = '';
  refundModalOpen.value = false;
  activeOrderId.value = '';
}

async function fetchDetail(orderId: string): Promise<void> {
  const targetId = orderId.trim();
  if (!targetId) {
    loadError.value = '缺少支付订单主键，无法加载详情';
    return;
  }
  const currentSeq = openSeq;
  loading.value = true;
  loadError.value = '';
  try {
    const loaded = await getPayOrderDetailApi(targetId);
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
      '加载支付订单详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

async function handleSyncOrder(): Promise<void> {
  if (!detail.value || actionLoading.value) {
    return;
  }
  actionLoading.value = true;
  try {
    detail.value = await syncPayOrderApi(detail.value.id);
    message.success('已同步渠道最新订单状态');
    emit('changed');
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '主动查单同步失败，请稍后重试'),
    );
  } finally {
    actionLoading.value = false;
  }
}

function handleCloseOrder(): void {
  if (!detail.value || actionLoading.value) {
    return;
  }
  const current = detail.value;
  Modal.confirm({
    cancelText: '取消',
    content: `确认关闭待支付订单【${current.payOrderNo}】吗？关闭前系统会先向渠道核实未支付。`,
    okText: '确认关单',
    onOk: async () => {
      try {
        detail.value = await closePayOrderApi(current.id, '管理员手动关单');
        message.success(`已关闭订单【${current.payOrderNo}】`);
        emit('changed');
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '关单失败，请稍后刷新状态'),
        );
      }
    },
    title: '关闭支付订单确认',
  });
}

async function handleSyncRefund(row: PayRefundItemVO): Promise<void> {
  if (syncingRefundId.value) {
    return;
  }
  syncingRefundId.value = row.id;
  try {
    await syncPayRefundApi(row.id);
    message.success(`已同步退款单【${row.refundNo}】状态`);
    if (activeOrderId.value) {
      await fetchDetail(activeOrderId.value);
    }
    emit('changed');
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '同步退款状态失败'));
  } finally {
    syncingRefundId.value = '';
  }
}

async function handleRefunded(): Promise<void> {
  if (activeOrderId.value) {
    await fetchDetail(activeOrderId.value);
  }
  emit('changed');
}

const [Drawer, drawerApi] = useVbenDrawer<PayOrderDetailDrawerData>({
  cancelText: '关闭',
  class: 'w-[740px]',
  destroyOnClose: true,
  onClosed: () => {
    clearState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = drawerApi.getData();
    clearState();
    const orderId = data?.orderId?.trim() ?? '';
    activeOrderId.value = orderId;
    void fetchDetail(orderId);
  },
  showConfirmButton: false,
  title: '支付订单详情',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="pay-order-detail-drawer">
      <Alert
        v-if="loadError"
        role="alert"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="detail">
        <div
          class="border-border bg-muted/40 flex flex-col gap-3 rounded-md border p-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-foreground font-mono text-sm font-semibold">
                {{ detail.payOrderNo }}
              </span>
              <Tag v-if="detail.sandboxTest" color="warning">沙箱</Tag>
              <Tag :color="resolveOrderStatusMeta(detail.status).color">
                {{ resolveOrderStatusMeta(detail.status).label }}
              </Tag>
              <Tag
                :color="resolveOrderRefundStatusMeta(detail.refundStatus).color"
              >
                {{ resolveOrderRefundStatusMeta(detail.refundStatus).label }}
              </Tag>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-if="canOperateOrder"
                html-type="button"
                :loading="actionLoading"
                size="small"
                variant="outlined"
                @click="handleSyncOrder"
              >
                主动查单
              </Button>
              <Button
                v-if="canOperateOrder && detail.status === 'WAITING'"
                :disabled="actionLoading"
                html-type="button"
                size="small"
                variant="outlined"
                @click="handleCloseOrder"
              >
                关闭订单
              </Button>
              <Button
                v-if="canRefundOrder"
                danger
                html-type="button"
                size="small"
                type="primary"
                @click="refundModalOpen = true"
              >
                发起退款
              </Button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground text-xs">应付金额</span>
              <span class="text-foreground text-sm font-semibold tabular-nums">
                {{ formatMoney(detail.totalAmount) }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground text-xs">实付金额</span>
              <span class="text-foreground text-sm font-semibold tabular-nums">
                {{ formatMoney(detail.paidAmount) }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground text-xs">已退金额</span>
              <span class="text-foreground text-sm font-semibold tabular-nums">
                {{ formatMoney(detail.refundedAmount) }}
              </span>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="text-muted-foreground text-xs">可退余额</span>
              <span class="text-primary text-sm font-semibold tabular-nums">
                {{ formatMoney(detail.refundableAmount) }}
              </span>
            </div>
          </div>
        </div>

        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="支付渠道">
            {{ resolvePayChannelMeta(detail.channelType).label }}
          </DescriptionsItem>
          <DescriptionsItem label="商户编码">
            <span class="font-mono text-xs">{{ detail.merchantCode }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="交易场景">
            {{ resolveTradeSceneLabel(detail.tradeScene) }}
          </DescriptionsItem>
          <DescriptionsItem label="业务类型">
            <span class="font-mono text-xs">{{ detail.bizType }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="业务单号">
            <span class="font-mono text-xs">{{ detail.bizOrderNo }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="订单标题">
            {{ detail.subject }}
          </DescriptionsItem>
          <DescriptionsItem label="渠道流水号" :span="2">
            <span class="font-mono text-xs">{{
              detail.channelTradeNo || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="买家脱敏标识">
            <span class="font-mono text-xs">{{
              detail.payerIdentity || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="幂等键">
            <span class="font-mono text-xs">{{
              detail.idempotencyKey || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="创建时间">
            <span class="text-xs tabular-nums">{{
              detail.createTime || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="支付时间">
            <span class="text-xs tabular-nums">{{
              detail.payTime || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="过期时间">
            <span class="text-xs tabular-nums">{{
              detail.expireTime || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="关单时间">
            <span class="text-xs tabular-nums">{{
              detail.closeTime || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem
            v-if="detail.closeReason"
            label="关单原因"
            :span="2"
          >
            {{ detail.closeReason }}
          </DescriptionsItem>
          <DescriptionsItem label="异步回调快照" :span="2">
            <span class="break-all font-mono text-xs">{{
              detail.notifyUrl || '--'
            }}</span>
          </DescriptionsItem>
        </Descriptions>

        <section class="flex flex-col gap-2">
          <h3 class="text-foreground m-0 text-sm font-semibold tabular-nums">
            关联退款记录（{{ detail.refunds.length }}）
          </h3>
          <Table
            bordered
            :columns="refundColumns"
            :data-source="detail.refunds"
            :locale="{ emptyText: '暂无关联退款记录' }"
            :pagination="false"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'refundNo'">
                <span class="font-mono text-xs">{{ record.refundNo }}</span>
              </template>
              <template v-else-if="column.key === 'refundAmount'">
                <span class="tabular-nums">{{
                  formatMoney(record.refundAmount)
                }}</span>
              </template>
              <template v-else-if="column.key === 'status'">
                <Tag :color="resolveRefundStatusMeta(record.status).color">
                  {{ resolveRefundStatusMeta(record.status).label }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'reason'">
                <span class="text-xs">{{
                  record.failReason || record.reason || '--'
                }}</span>
              </template>
              <template v-else-if="column.key === 'refundTime'">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ record.refundTime || record.createTime || '--' }}
                </span>
              </template>
              <template v-else-if="column.key === 'actions'">
                <Button
                  v-if="record.status === 'PENDING'"
                  class="px-1"
                  html-type="button"
                  :loading="syncingRefundId === record.id"
                  size="small"
                  type="link"
                  @click="handleSyncRefund(record as PayRefundItemVO)"
                >
                  查退
                </Button>
                <span v-else class="text-muted-foreground text-xs">--</span>
              </template>
            </template>
          </Table>
        </section>
      </template>
    </div>

    <PayRefundCreateModal
      v-if="detail"
      v-model:open="refundModalOpen"
      :paid-amount="detail.paidAmount"
      :pay-order-no="detail.payOrderNo"
      :refundable-amount="detail.refundableAmount"
      :refunded-amount="detail.refundedAmount"
      @refunded="handleRefunded"
    />
  </Drawer>
</template>
