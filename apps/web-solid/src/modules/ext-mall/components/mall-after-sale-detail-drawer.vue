<script lang="ts" setup>
import type { MallAfterSaleAdminDetailVO } from '../api/mall';

import { computed, reactive, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Divider,
  Drawer,
  Image,
  ImagePreviewGroup,
  message,
  Modal,
  Radio,
  RadioGroup,
  Spin,
  Table,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  auditMallAfterSaleApi,
  confirmMallAfterSaleReceiveApi,
  getMallAfterSaleDetailApi,
  syncMallAfterSaleRefundApi,
} from '../api/mall';
import {
  formatMallAmount,
  MALL_PERMS,
  resolveAfterSaleStatusMeta,
  resolveAfterSaleTypeMeta,
  resolveOrderStatusMeta,
  resolvePayChannelLabel,
} from '../mall-helper';

/**
 * VBen 后台售后退款详情抽屉（820px）：
 * 展示 2 小时预签名私有凭证图预览组、退款失败原因告警与动态状态动作面板
 * （APPLIED 审核、APPROVED+RETURN_REFUND 确认收货退款且不自动回补库存、REFUNDING 手动同步退款）。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallAfterSaleDetailDrawer' });

const props = defineProps<{
  afterSaleId?: string;
  open: boolean;
}>();

const emit = defineEmits<{
  updated: [];
  'update:open': [value: boolean];
}>();

const { hasAccessByCodes } = useAccess();
const canAudit = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_AUDIT]),
);
const canConfirmReceive = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_CONFIRM_RECEIVE]),
);
const canSyncRefund = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_SYNC_REFUND]),
);

const loading = ref(false);
const actionLoading = ref(false);
const errorMsg = ref('');
const actionError = ref('');
const detail = ref<MallAfterSaleAdminDetailVO | null>(null);
let loadSeq = 0;

const auditForm = reactive({
  approved: true,
  auditRemark: '',
  returnInstructions: '',
});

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

const showAuditPanel = computed(
  () => detail.value?.status === 'APPLIED' && canAudit.value,
);

const showConfirmReceivePanel = computed(
  () =>
    detail.value?.status === 'APPROVED' &&
    detail.value?.afterSaleType === 'RETURN_REFUND' &&
    canConfirmReceive.value,
);

const showSyncRefundPanel = computed(
  () => detail.value?.status === 'REFUNDING' && canSyncRefund.value,
);

const showReturnInstructionsField = computed(
  () => auditForm.approved && detail.value?.afterSaleType === 'RETURN_REFUND',
);

function resetAuditForm(): void {
  auditForm.approved = true;
  auditForm.auditRemark = '';
  auditForm.returnInstructions = '';
  actionError.value = '';
}

function resetState(): void {
  loadSeq += 1;
  loading.value = false;
  actionLoading.value = false;
  errorMsg.value = '';
  detail.value = null;
  resetAuditForm();
}

async function loadDetail(): Promise<void> {
  const targetId = props.afterSaleId?.trim();
  if (!targetId) {
    resetState();
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  errorMsg.value = '';
  resetAuditForm();
  try {
    const data = await getMallAfterSaleDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    detail.value = data;
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    errorMsg.value = resolveContextualErrorMessage(
      error,
      '加载售后详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleAuditSubmit(): Promise<void> {
  if (!detail.value || actionLoading.value || !canAudit.value) {
    return;
  }
  actionError.value = '';
  const auditRemark = auditForm.auditRemark.trim();
  const returnInstructions = auditForm.returnInstructions.trim();

  if (!auditForm.approved && !auditRemark) {
    actionError.value = '驳回售后申请时请填写审核备注说明原因';
    return;
  }
  if (showReturnInstructionsField.value && !returnInstructions) {
    actionError.value = '同意退货退款时请填写退货寄回地址与说明';
    return;
  }

  actionLoading.value = true;
  try {
    const updated = await auditMallAfterSaleApi(detail.value.id, {
      approved: auditForm.approved,
      auditRemark: auditRemark || null,
      returnInstructions: showReturnInstructionsField.value
        ? returnInstructions
        : null,
    });
    detail.value = updated;
    resetAuditForm();
    message.success(
      updated.status === 'REJECTED' ? '已驳回售后申请' : '已完成售后审核',
    );
    emit('updated');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '提交售后审核失败，请稍后重试',
    );
    actionError.value = errMsg;
    message.error(errMsg);
  } finally {
    actionLoading.value = false;
  }
}

function handleConfirmReceive(): void {
  if (!detail.value || actionLoading.value || !canConfirmReceive.value) {
    return;
  }
  const current = detail.value;
  Modal.confirm({
    cancelText: '取消',
    content: `确认已收到退货（售后单 ${current.afterSaleNo}）并立即发起原路退款吗？退款成功后系统不会自动回补商品库存。`,
    okText: '确认收货并退款',
    onOk: async () => {
      actionLoading.value = true;
      actionError.value = '';
      try {
        const updated = await confirmMallAfterSaleReceiveApi(current.id);
        detail.value = updated;
        message.success('已确认收货并发起原路退款');
        emit('updated');
      } catch (error) {
        const errMsg = resolveContextualErrorMessage(
          error,
          '确认收货退款失败，请稍后重试',
        );
        actionError.value = errMsg;
        message.error(errMsg);
      } finally {
        actionLoading.value = false;
      }
    },
    title: '确认收货并发起退款',
  });
}

async function handleSyncRefund(): Promise<void> {
  if (!detail.value || actionLoading.value || !canSyncRefund.value) {
    return;
  }
  actionLoading.value = true;
  actionError.value = '';
  try {
    const updated = await syncMallAfterSaleRefundApi(detail.value.id);
    detail.value = updated;
    message.success('已同步最新退款状态');
    emit('updated');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '同步退款状态失败，请稍后重试',
    );
    actionError.value = errMsg;
    message.error(errMsg);
  } finally {
    actionLoading.value = false;
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.afterSaleId] as const,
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
  <Drawer :open="open" :size="820" title="售后退款详情" @close="handleClose">
    <Spin :spinning="loading">
      <div
        class="flex flex-col gap-4"
        data-testid="mall-after-sale-detail-drawer"
      >
        <Alert
          v-if="errorMsg"
          data-testid="mall-after-sale-detail-error"
          role="alert"
          show-icon
          :title="errorMsg"
          type="error"
          variant="outlined"
        />

        <template v-if="detail">
          <Alert
            v-if="detail.refundFailReason"
            data-testid="mall-after-sale-fail-alert"
            :description="detail.refundFailReason"
            role="alert"
            show-icon
            title="上游退款失败原因"
            type="error"
            variant="outlined"
          />

          <Alert
            v-if="actionError"
            role="alert"
            show-icon
            :title="actionError"
            type="error"
            variant="outlined"
          />

          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem label="售后单号">
              <span class="font-mono text-xs">{{ detail.afterSaleNo }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="关联订单号">
              <span class="font-mono text-xs">{{ detail.orderNo }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="售后类型">
              <Tag
                :color="resolveAfterSaleTypeMeta(detail.afterSaleType).color"
              >
                {{ resolveAfterSaleTypeMeta(detail.afterSaleType).label }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem label="售后状态">
              <div class="flex flex-wrap items-center gap-1.5">
                <Tag :color="resolveAfterSaleStatusMeta(detail.status).color">
                  {{ resolveAfterSaleStatusMeta(detail.status).label }}
                </Tag>
                <Tag
                  v-if="detail.orderStatus"
                  :color="resolveOrderStatusMeta(detail.orderStatus).color"
                >
                  订单: {{ resolveOrderStatusMeta(detail.orderStatus).label }}
                </Tag>
              </div>
            </DescriptionsItem>
            <DescriptionsItem label="申请退款金额">
              <strong class="tabular-nums">
                {{ formatMallAmount(detail.refundAmount) }}
              </strong>
            </DescriptionsItem>
            <DescriptionsItem label="退款重试序号">
              <span class="font-mono tabular-nums">{{ detail.retrySeq }}</span>
            </DescriptionsItem>
            <DescriptionsItem :span="2" label="申请原因">
              {{ detail.reason || '--' }}
            </DescriptionsItem>
            <DescriptionsItem :span="2" label="补充说明">
              {{ detail.description || '无' }}
            </DescriptionsItem>
            <DescriptionsItem label="支付渠道">
              {{ resolvePayChannelLabel(detail.payChannel) }}
            </DescriptionsItem>
            <DescriptionsItem label="支付单号">
              <span class="font-mono text-xs">
                {{ detail.payOrderNo || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="支付退款单号">
              <span class="font-mono text-xs">
                {{ detail.payRefundNo || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem label="退款完成时间">
              <span class="tabular-nums">{{ detail.refundTime || '--' }}</span>
            </DescriptionsItem>
            <DescriptionsItem label="退货物流">
              {{ detail.returnCompany || '--' }}
            </DescriptionsItem>
            <DescriptionsItem label="退货单号">
              <span class="font-mono text-xs">
                {{ detail.returnNo || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.returnInstructions"
              :span="2"
              label="退货寄回说明"
            >
              {{ detail.returnInstructions }}
            </DescriptionsItem>
            <DescriptionsItem
              v-if="detail.auditRemark"
              :span="2"
              label="审核备注"
            >
              {{ detail.auditRemark }}
            </DescriptionsItem>
            <DescriptionsItem label="收货人快照">
              {{ detail.receiverName || '--' }}
            </DescriptionsItem>
            <DescriptionsItem label="收货手机号快照">
              <span class="font-mono text-xs">
                {{ detail.receiverPhone || '--' }}
              </span>
            </DescriptionsItem>
            <DescriptionsItem :span="2" label="收货地址快照">
              {{ detail.receiverRegion || '' }}
              {{ detail.receiverAddress || '--' }}
            </DescriptionsItem>
            <DescriptionsItem v-if="detail.member" :span="2" label="申请会员">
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
          </Descriptions>

          <!-- 私有凭证图 -->
          <section class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-foreground text-sm font-semibold">
                售后凭证图片
              </h3>
              <span class="text-muted-foreground text-xs">
                私有桶 2 小时临时预签名地址，逾期请重新打开抽屉刷新
              </span>
            </div>
            <div
              v-if="detail.evidenceUrls.length === 0"
              class="text-muted-foreground border-border rounded-md border border-dashed px-4 py-4 text-center text-xs"
              data-testid="mall-after-sale-evidence-list"
            >
              买家未上传凭证图片
            </div>
            <div
              v-else
              class="flex flex-wrap gap-3"
              data-testid="mall-after-sale-evidence-list"
            >
              <ImagePreviewGroup>
                <Image
                  v-for="(url, idx) in detail.evidenceUrls"
                  :key="detail.evidenceKeys[idx] ?? url"
                  :alt="`售后凭证 ${idx + 1}`"
                  :height="88"
                  preview
                  :src="url"
                  :width="88"
                />
              </ImagePreviewGroup>
            </div>
          </section>

          <!-- 商品明细快照 -->
          <section class="flex flex-col gap-2">
            <h3 class="text-foreground text-sm font-semibold">关联订单商品</h3>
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

          <!-- 动态状态操作面板 -->
          <template
            v-if="
              showAuditPanel || showConfirmReceivePanel || showSyncRefundPanel
            "
          >
            <Divider class="my-1" />

            <!-- APPLIED 审核面板 -->
            <section
              v-if="showAuditPanel"
              class="border-border bg-muted/30 flex flex-col gap-3 rounded-md border p-4"
              data-testid="mall-after-sale-audit-panel"
            >
              <h3 class="text-foreground text-sm font-semibold">
                审核售后申请
              </h3>
              <RadioGroup v-model:value="auditForm.approved">
                <Radio :value="true">
                  {{
                    detail.afterSaleType === 'RETURN_REFUND'
                      ? '同意退货退款（待买家寄回）'
                      : '同意仅退款（立即发起原路退款）'
                  }}
                </Radio>
                <Radio :value="false">驳回申请（主单恢复无售后态）</Radio>
              </RadioGroup>

              <div
                v-if="showReturnInstructionsField"
                class="flex flex-col gap-1"
              >
                <label
                  class="text-foreground text-xs font-medium"
                  for="mall-after-sale-return-instructions"
                >
                  退货寄回地址与说明
                </label>
                <TextArea
                  id="mall-after-sale-return-instructions"
                  v-model:value="auditForm.returnInstructions"
                  data-testid="mall-after-sale-return-instructions-input"
                  :maxlength="500"
                  placeholder="请输入收件人、联系电话、详细寄回地址与注意事项"
                  :rows="3"
                />
              </div>

              <div class="flex flex-col gap-1">
                <label
                  class="text-foreground text-xs font-medium"
                  for="mall-after-sale-audit-remark"
                >
                  审核备注{{ auditForm.approved ? '（选填）' : '（驳回必填）' }}
                </label>
                <TextArea
                  id="mall-after-sale-audit-remark"
                  v-model:value="auditForm.auditRemark"
                  data-testid="mall-after-sale-audit-remark-input"
                  :maxlength="500"
                  placeholder="填写审核意见，驳回时将向买家展示"
                  :rows="2"
                />
              </div>

              <div class="flex justify-end">
                <Button
                  data-testid="mall-after-sale-audit-submit-btn"
                  html-type="button"
                  :loading="actionLoading"
                  type="primary"
                  @click="handleAuditSubmit"
                >
                  提交审核结论
                </Button>
              </div>
            </section>

            <!-- APPROVED + RETURN_REFUND 确认收货退款 -->
            <section
              v-else-if="showConfirmReceivePanel"
              class="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-md border p-4"
            >
              <div class="flex flex-col gap-0.5">
                <h3 class="text-foreground text-sm font-semibold">
                  确认收到退货并发起退款
                </h3>
                <span class="text-muted-foreground text-xs">
                  退款成功后系统不会自动回补商品库存，请自行评估是否通过快捷调库存入库。
                </span>
              </div>
              <Button
                data-testid="mall-after-sale-confirm-receive-btn"
                html-type="button"
                :loading="actionLoading"
                type="primary"
                @click="handleConfirmReceive"
              >
                确认收货退款
              </Button>
            </section>

            <!-- REFUNDING 手动同步退款 -->
            <section
              v-else-if="showSyncRefundPanel"
              class="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-md border p-4"
            >
              <div class="flex flex-col gap-0.5">
                <h3 class="text-foreground text-sm font-semibold">
                  退款处理中
                </h3>
                <span class="text-muted-foreground text-xs">
                  若上游支付通道回调延迟，可手动触发状态同步查询。
                </span>
              </div>
              <Button
                data-testid="mall-after-sale-sync-refund-btn"
                html-type="button"
                :loading="actionLoading"
                type="primary"
                @click="handleSyncRefund"
              >
                同步退款状态
              </Button>
            </section>
          </template>
        </template>
      </div>
    </Spin>
  </Drawer>
</template>
