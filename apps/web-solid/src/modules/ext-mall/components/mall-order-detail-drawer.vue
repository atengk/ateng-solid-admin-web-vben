<script lang="ts" setup>
import type { MallOrderAdminDetailVO } from '../api/mall';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Divider,
  Drawer,
  Image,
  message,
  Spin,
  Table,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { getMallOrderDetailApi, updateMallOrderRemarkApi } from '../api/mall';
import {
  copyTextToClipboard,
  formatMallAmount,
  MALL_PERMS,
  resolveAfterSaleStatusMeta,
  resolveAfterSaleTypeMeta,
  resolveOrderAfterSaleMeta,
  resolveOrderStatusMeta,
  resolvePayChannelLabel,
} from '../mall-helper';

/**
 * VBen 后台商城订单详情抽屉（800px）：
 * 遵循 ADR-0007 展示明文收货手机号与复制入口，置顶高亮迟到支付异常横幅（payAnomaly === 1），
 * 展示不可变商品明细快照、关联售后记录与受控商家备注编辑表单。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallOrderDetailDrawer' });

const props = defineProps<{
  open: boolean;
  orderId?: string;
}>();

const emit = defineEmits<{
  updated: [];
  'update:open': [value: boolean];
}>();

const { hasAccessByCodes } = useAccess();
const canEditRemark = computed(() =>
  hasAccessByCodes([MALL_PERMS.ORDER_REMARK]),
);

const loading = ref(false);
const savingRemark = ref(false);
const errorMsg = ref('');
const detail = ref<MallOrderAdminDetailVO | null>(null);
const remarkDraft = ref('');
let loadSeq = 0;

const itemColumns = [
  { dataIndex: 'spuName', key: 'spuName', title: '商品快照' },
  { dataIndex: 'specLabel', key: 'specLabel', title: '规格', width: 130 },
  {
    align: 'right' as const,
    dataIndex: 'unitPrice',
    key: 'unitPrice',
    title: '单价',
    width: 92,
  },
  {
    align: 'right' as const,
    dataIndex: 'qty',
    key: 'qty',
    title: '数量',
    width: 66,
  },
  {
    align: 'right' as const,
    dataIndex: 'subtotal',
    key: 'subtotal',
    title: '小计',
    width: 98,
  },
];

const afterSaleColumns = [
  { dataIndex: 'afterSaleNo', key: 'afterSaleNo', title: '售后单号' },
  {
    align: 'center' as const,
    dataIndex: 'afterSaleType',
    key: 'afterSaleType',
    title: '类型',
    width: 96,
  },
  {
    align: 'right' as const,
    dataIndex: 'refundAmount',
    key: 'refundAmount',
    title: '退款金额',
    width: 100,
  },
  {
    align: 'center' as const,
    dataIndex: 'status',
    key: 'status',
    title: '状态',
    width: 108,
  },
  {
    dataIndex: 'createTime',
    key: 'createTime',
    title: '申请时间',
    width: 156,
  },
];

function resetState(): void {
  loadSeq += 1;
  loading.value = false;
  savingRemark.value = false;
  errorMsg.value = '';
  detail.value = null;
  remarkDraft.value = '';
}

async function loadDetail(): Promise<void> {
  const targetId = props.orderId?.trim();
  if (!targetId) {
    resetState();
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  errorMsg.value = '';
  try {
    const data = await getMallOrderDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    detail.value = data;
    remarkDraft.value = data.merchantRemark ?? '';
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    errorMsg.value = resolveContextualErrorMessage(
      error,
      '加载订单详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleCopyPhone(): Promise<void> {
  const phone = detail.value?.receiverPhone?.trim() ?? '';
  if (!phone) {
    return;
  }
  const ok = await copyTextToClipboard(phone);
  if (ok) {
    message.success('已复制收货手机号');
  } else {
    message.warning('当前环境不支持自动复制，请手动选择复制');
  }
}

async function handleSaveRemark(): Promise<void> {
  if (!detail.value || savingRemark.value || !canEditRemark.value) {
    return;
  }
  savingRemark.value = true;
  try {
    const updated = await updateMallOrderRemarkApi(detail.value.id, {
      merchantRemark: remarkDraft.value.trim() || null,
    });
    detail.value = updated;
    remarkDraft.value = updated.merchantRemark ?? '';
    message.success('已保存商家备注');
    emit('updated');
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '保存商家备注失败，请稍后重试'),
    );
  } finally {
    savingRemark.value = false;
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.orderId] as const,
  ([opened]) => {
    if (opened) {
      void loadDetail();
    } else {
      resetState();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer :open="open" :size="800" title="订单详情" @close="handleClose">
    <Spin :spinning="loading">
      <div class="flex flex-col gap-4" data-testid="mall-order-detail-drawer">
        <Alert
          v-if="errorMsg"
          data-testid="mall-order-detail-error"
          role="alert"
          show-icon
          :title="errorMsg"
          type="error"
          variant="outlined"
        />

        <template v-if="detail">
          <Alert
            v-if="detail.payAnomaly === 1"
            data-testid="mall-order-detail-anomaly-alert"
            description="该订单在超时关闭后收到上游支付成功回调（迟到支付异常），系统未自动恢复发货状态，请核实后及时线下或原路退款。"
            role="alert"
            show-icon
            title="迟到支付异常告警"
            type="error"
            variant="outlined"
          />

          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem label="订单号">
              <span class="font-mono text-xs">{{ detail.orderNo }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="订单状态">
              <div class="flex flex-wrap items-center gap-1.5">
                <Tag :color="resolveOrderStatusMeta(detail.status).color">
                  {{ resolveOrderStatusMeta(detail.status).label }}
                </Tag>
                <Tag
                  :color="
                    resolveOrderAfterSaleMeta(detail.afterSaleStatus).color
                  "
                >
                  {{ resolveOrderAfterSaleMeta(detail.afterSaleStatus).label }}
                </Tag>
              </div>
            </DescriptionsItem>
            <DescriptionsItem label="商品总额">
              <span class="tabular-nums">
                {{ formatMallAmount(detail.goodsAmount) }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="运费 / 实付">
              <span class="tabular-nums">
                {{ formatMallAmount(detail.freightAmount) }} /
                <strong>{{ formatMallAmount(detail.payAmount) }}</strong>
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="支付渠道">
              {{ resolvePayChannelLabel(detail.payChannel) }}
            </DescriptionsItem>
            <DescriptionsItem label="支付单号">
              <span class="font-mono text-xs">
                {{ detail.payOrderNo || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="下单时间">
              <span class="tabular-nums">{{ detail.createTime || '--' }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="支付时间">
              <span class="tabular-nums">{{ detail.payTime || '--' }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="收货人">
              {{ detail.receiverName || '--' }}
            </DescriptionsItem>
            <DescriptionsItem label="收货手机号">
              <div class="flex items-center gap-2">
                <span
                  class="font-mono text-xs"
                  data-testid="mall-order-detail-phone"
                >
                  {{ detail.receiverPhone || '--' }}
                </span>
                <Button
                  v-if="detail.receiverPhone"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handleCopyPhone"
                >
                  复制
                </Button>
              </div>
            </DescriptionsItem>
            <DescriptionsItem :span="2" label="收货地址">
              {{ detail.receiverRegion }} {{ detail.receiverAddress }}
            </DescriptionsItem>
            <DescriptionsItem label="发货物流">
              {{ detail.shipCompany || '--' }}
            </DescriptionsItem>
            <DescriptionsItem label="物流单号">
              <span class="font-mono text-xs">
                {{ detail.shipNo || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem v-if="detail.member" :span="2" label="下单会员">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <span class="font-medium">{{ detail.member.nickname }}</span>
                <span class="text-muted-foreground font-mono">
                  {{ detail.member.memberNo }}
                </span>
                <span class="text-muted-foreground font-mono">
                  ID: {{ detail.member.memberId }}
                </span>
              </div>
            </DescriptionsItem>
            <DescriptionsItem :span="2" label="买家留言">
              {{ detail.buyerRemark || '无' }}
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.closeReason"
              :span="2"
              label="关闭原因"
            >
              {{ detail.closeReason }}
            </DescriptionsItem>
          </Descriptions>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground text-sm font-semibold">
              商品明细快照（不可变）
            </h3>
            <Table
              bordered
              :columns="itemColumns"
              :data-source="detail.items"
              :locale="{ emptyText: '暂无商品明细' }"
              :pagination="false"
              row-key="id"
              size="small"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'spuName'">
                  <div class="flex items-center gap-2">
                    <Image
                      v-if="record.imageUrl"
                      :alt="record.spuName"
                      :height="36"
                      preview
                      :src="record.imageUrl"
                      :width="36"
                    />
                    <span class="text-foreground text-xs">
                      {{ record.spuName }}
                    </span>
                  </div>
                </template>
                <template v-else-if="column.key === 'unitPrice'">
                  <span class="text-xs tabular-nums">
                    {{ formatMallAmount(record.unitPrice) }}
                  </span>
                </template>
                <template v-else-if="column.key === 'subtotal'">
                  <span class="text-xs font-medium tabular-nums">
                    {{ formatMallAmount(record.subtotal) }}
                  </span>
                </template>
              </template>
            </Table>
          </section>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground text-sm font-semibold">关联售后记录</h3>
            <Table
              bordered
              :columns="afterSaleColumns"
              :data-source="detail.afterSales"
              :locale="{ emptyText: '暂无关联售后单' }"
              :pagination="false"
              row-key="id"
              size="small"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'afterSaleNo'">
                  <span class="font-mono text-xs">
                    {{ record.afterSaleNo }}
                  </span>
                </template>
                <template v-else-if="column.key === 'afterSaleType'">
                  <Tag
                    :color="
                      resolveAfterSaleTypeMeta(record.afterSaleType).color
                    "
                  >
                    {{ resolveAfterSaleTypeMeta(record.afterSaleType).label }}
                  </Tag>
                </template>
                <template v-else-if="column.key === 'refundAmount'">
                  <span class="text-xs tabular-nums">
                    {{ formatMallAmount(record.refundAmount) }}
                  </span>
                </template>
                <template v-else-if="column.key === 'status'">
                  <Tag :color="resolveAfterSaleStatusMeta(record.status).color">
                    {{ resolveAfterSaleStatusMeta(record.status).label }}
                  </Tag>
                </template>
                <template v-else-if="column.key === 'createTime'">
                  <span class="text-muted-foreground text-xs tabular-nums">
                    {{ record.createTime || '--' }}
                  </span>
                </template>
              </template>
            </Table>
          </section>

          <Divider class="my-1" />

          <section class="flex flex-col gap-2">
            <label
              class="text-foreground text-sm font-semibold"
              for="mall-order-remark-input"
            >
              商家内部备注
            </label>
            <template v-if="canEditRemark">
              <TextArea
                id="mall-order-remark-input"
                v-model:value="remarkDraft"
                data-testid="mall-order-remark-input"
                :maxlength="500"
                placeholder="仅后台运营可见，用于记录履约跟进或异常沟通结果"
                :rows="3"
              />
              <div class="flex justify-end">
                <Button
                  data-testid="mall-order-remark-save-btn"
                  html-type="button"
                  :loading="savingRemark"
                  type="primary"
                  @click="handleSaveRemark"
                >
                  保存备注
                </Button>
              </div>
            </template>
            <p v-else class="text-muted-foreground text-xs">
              {{ detail.merchantRemark || '暂无商家备注' }}
            </p>
          </section>
        </template>
      </div>
    </Spin>
  </Drawer>
</template>
