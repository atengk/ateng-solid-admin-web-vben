<script lang="ts" setup>
import type {
  PayMerchantOptionVO,
  PayOrderRefundStatus,
  PayOrderStatus,
  PaySandboxMockEventType,
  PaySandboxOrderVO,
  PayTradeScene,
} from '../api/pay';

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  message,
  Modal,
  QRCode,
  Select,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createPaySandboxOrderApi,
  getPayOrderPageApi,
  triggerPaySandboxMockNotifyApi,
} from '../api/pay';
import {
  computeRemainingRefundableCents,
  copyTextToClipboard,
  formatCentsToYuan,
  formatMoney,
  PAY_TRADE_SCENE_OPTIONS,
  resolveOrderRefundStatusMeta,
  resolveOrderStatusMeta,
  resolvePayChannelMeta,
  SANDBOX_POLL_INTERVAL_MS,
  validateSandboxAmount,
} from '../pay-helper';

/**
 * VBen 沙箱收银测试弹窗（复用 antdv-next 原生 <QRCode> 组件渲染 SVG 付款码，零外部自研组件库依赖）：
 * 实时校验真实微信/支付宝通道单笔上限 1.00 元，发起试单后启动 2s 短轮询自动跟踪终态，
 * 仅对 MOCK 商户订单暴露「模拟支付成功」「模拟超时关单」「模拟部分退款」后端代签回调闭环按钮，
 * 关闭弹窗与组件卸载时立即销毁定时器。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PaySandboxModal' });

const props = defineProps<{
  /** 当前租户启用态商户下拉选项。 */
  merchantOptions: readonly PayMerchantOptionVO[];
}>();

const emit = defineEmits<{
  activity: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const form = reactive<{
  amount: string;
  merchantId: string;
  subject: string;
  tradeScene: PayTradeScene;
}>({
  amount: '0.01',
  merchantId: '',
  subject: '支付中心沙箱试单',
  tradeScene: 'NATIVE',
});

const creating = ref(false);
const mockBusyEvent = ref<'' | PaySandboxMockEventType>('');
const submitError = ref('');
const sandboxOrder = ref<null | PaySandboxOrderVO>(null);
const liveOrderStatus = ref<PayOrderStatus>('WAITING');
const liveRefundStatus = ref<PayOrderRefundStatus>('NONE');
const livePaidAmount = ref('0.00');
const liveRefundedAmount = ref('0.00');
const pollingActive = ref(false);
const lastMockFeedback = ref('');

let pollTimer: ReturnType<typeof setInterval> | undefined;
let pollGeneration = 0;

const merchantSelectOptions = computed(() =>
  props.merchantOptions.map((item) => ({
    label: `${item.merchantName} (${item.merchantCode}) · ${resolvePayChannelMeta(item.channelType).label}`,
    value: item.id,
  })),
);

const selectedMerchant = computed(() =>
  props.merchantOptions.find((item) => item.id === form.merchantId),
);

const amountValidationError = computed(() => {
  if (!form.merchantId) {
    return '';
  }
  return validateSandboxAmount(
    selectedMerchant.value?.channelType,
    form.amount,
  );
});

const qrCodeValue = computed(() => {
  const order = sandboxOrder.value;
  if (!order) {
    return '';
  }
  return (order.qrCode || order.payUrl || '').trim();
});

const isMockSandboxOrder = computed(
  () =>
    Boolean(sandboxOrder.value) &&
    sandboxOrder.value?.channelType === 'MOCK' &&
    selectedMerchant.value?.channelType === 'MOCK',
);

const remainingRefundCents = computed(() =>
  computeRemainingRefundableCents(
    livePaidAmount.value,
    liveRefundedAmount.value,
  ),
);

const canMockPay = computed(
  () =>
    isMockSandboxOrder.value &&
    liveOrderStatus.value === 'WAITING' &&
    !mockBusyEvent.value,
);

const canMockClose = computed(
  () =>
    isMockSandboxOrder.value &&
    liveOrderStatus.value === 'WAITING' &&
    !mockBusyEvent.value,
);

const canMockRefund = computed(
  () =>
    isMockSandboxOrder.value &&
    liveOrderStatus.value === 'SUCCESS' &&
    liveRefundStatus.value !== 'FULL' &&
    remainingRefundCents.value > 0 &&
    !mockBusyEvent.value,
);

function stopPolling(): void {
  pollGeneration += 1;
  pollingActive.value = false;
  if (pollTimer !== undefined) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

async function pollOrderStatus(): Promise<void> {
  const order = sandboxOrder.value;
  if (!order || !open.value) {
    stopPolling();
    return;
  }
  const currentGen = pollGeneration;
  try {
    const page = await getPayOrderPageApi({
      current: 1,
      payOrderNo: order.payOrderNo,
      size: 1,
    });
    if (currentGen !== pollGeneration || !open.value) {
      return;
    }
    const latest = page.records.find(
      (item) => item.payOrderNo === order.payOrderNo,
    );
    if (!latest) {
      return;
    }
    liveOrderStatus.value = latest.status;
    liveRefundStatus.value = latest.refundStatus;
    livePaidAmount.value = latest.paidAmount;
    liveRefundedAmount.value = latest.refundedAmount;
    if (latest.status !== 'WAITING') {
      stopPolling();
      emit('activity');
    }
  } catch {
    // 轮询瞬态失败静默忽略，等待下一周期重试
  }
}

function startPolling(): void {
  stopPolling();
  if (
    !sandboxOrder.value ||
    liveOrderStatus.value !== 'WAITING' ||
    !open.value
  ) {
    return;
  }
  pollingActive.value = true;
  pollTimer = setInterval(() => {
    void pollOrderStatus();
  }, SANDBOX_POLL_INTERVAL_MS);
}

function ensureDefaultMerchant(): void {
  if (
    !form.merchantId ||
    !props.merchantOptions.some((item) => item.id === form.merchantId)
  ) {
    form.merchantId = props.merchantOptions[0]?.id ?? '';
  }
}

function resetSandboxState(): void {
  stopPolling();
  submitError.value = '';
  sandboxOrder.value = null;
  liveOrderStatus.value = 'WAITING';
  liveRefundStatus.value = 'NONE';
  livePaidAmount.value = '0.00';
  liveRefundedAmount.value = '0.00';
  lastMockFeedback.value = '';
  mockBusyEvent.value = '';
}

function handleMerchantChange(): void {
  if (sandboxOrder.value) {
    resetSandboxState();
  }
}

async function handleCopyPayLink(): Promise<void> {
  if (!qrCodeValue.value) {
    return;
  }
  const ok = await copyTextToClipboard(qrCodeValue.value);
  if (ok) {
    message.success('已复制付款二维码内容');
  } else {
    message.warning('剪贴板不可用，请手动复制');
  }
}

async function handleCreateOrder(): Promise<void> {
  if (creating.value) {
    return;
  }
  submitError.value = '';
  lastMockFeedback.value = '';

  if (!form.merchantId) {
    submitError.value = '请先选择一个启用态支付商户';
    return;
  }
  const amountError = validateSandboxAmount(
    selectedMerchant.value?.channelType,
    form.amount,
  );
  if (amountError) {
    submitError.value = amountError;
    return;
  }

  stopPolling();
  creating.value = true;
  try {
    const created = await createPaySandboxOrderApi({
      amount: form.amount.trim(),
      merchantId: form.merchantId,
      subject: form.subject.trim() || '支付中心沙箱试单',
      tradeScene: form.tradeScene,
    });
    sandboxOrder.value = created;
    liveOrderStatus.value = created.status;
    liveRefundStatus.value = 'NONE';
    livePaidAmount.value = '0.00';
    liveRefundedAmount.value = '0.00';
    emit('activity');
    if (created.status === 'WAITING') {
      startPolling();
    }
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '发起沙箱试单失败，请核对商户配置',
    );
  } finally {
    creating.value = false;
  }
}

function computePartialRefundYuan(): string {
  const remaining = remainingRefundCents.value;
  if (remaining <= 1) {
    return formatCentsToYuan(remaining);
  }
  return formatCentsToYuan(Math.max(1, Math.floor(remaining / 2)));
}

async function handleTriggerMock(
  eventType: PaySandboxMockEventType,
): Promise<void> {
  const order = sandboxOrder.value;
  if (!order || !isMockSandboxOrder.value || mockBusyEvent.value) {
    return;
  }
  submitError.value = '';
  lastMockFeedback.value = '';
  mockBusyEvent.value = eventType;

  try {
    const refundAmount =
      eventType === 'REFUND' ? computePartialRefundYuan() : undefined;
    let reason: string | undefined;
    if (eventType === 'ORDER_CLOSED') {
      reason = '沙箱模拟超时关单';
    } else if (eventType === 'REFUND') {
      reason = '沙箱模拟部分退款';
    }
    const res = await triggerPaySandboxMockNotifyApi({
      eventType,
      payOrderNo: order.payOrderNo,
      reason,
      refundAmount,
    });
    liveOrderStatus.value = res.orderStatus;
    liveRefundStatus.value = res.orderRefundStatus;
    if (eventType === 'PAYMENT' && res.orderStatus === 'SUCCESS') {
      livePaidAmount.value = order.amount;
      stopPolling();
    } else if (eventType === 'ORDER_CLOSED') {
      stopPolling();
    } else if (eventType === 'REFUND' && refundAmount) {
      const refundedSoFar =
        computeRemainingRefundableCents(liveRefundedAmount.value, '0.00') +
        Math.round(Number(refundAmount) * 100);
      liveRefundedAmount.value = formatCentsToYuan(refundedSoFar);
    }
    lastMockFeedback.value = `已触发 ${eventType} 回调（HTTP ${res.notifyHttpStatus}），当前订单态：${resolveOrderStatusMeta(res.orderStatus).label} / ${resolveOrderRefundStatusMeta(res.orderRefundStatus).label}`;
    message.success('MOCK 模拟回调已执行');
    emit('activity');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '触发 MOCK 模拟回调失败',
    );
  } finally {
    mockBusyEvent.value = '';
  }
}

watch(
  open,
  (opened) => {
    if (opened) {
      ensureDefaultMerchant();
    } else {
      stopPolling();
    }
  },
  { immediate: true },
);

watch(
  () => props.merchantOptions,
  () => {
    if (open.value) {
      ensureDefaultMerchant();
    }
  },
);

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<template>
  <Modal
    v-model:open="open"
    :after-close="resetSandboxState"
    :destroy-on-hidden="true"
    :footer="null"
    :mask="{ closable: false }"
    title="沙箱收银测试"
    :width="640"
  >
    <div class="flex flex-col gap-4" data-testid="pay-sandbox-dialog">
      <Alert
        v-if="submitError"
        data-testid="pay-sandbox-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Alert
        v-if="merchantOptions.length === 0"
        show-icon
        title="当前租户暂无启用态支付商户，请先在「商户通道配置」页签新增并启用商户。"
        type="warning"
        variant="outlined"
      />

      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">测试商户</label>
          <Select
            v-model:value="form.merchantId"
            class="w-full"
            data-testid="pay-sandbox-merchant-select"
            :options="merchantSelectOptions"
            placeholder="请选择启用态支付商户"
            @change="handleMerchantChange"
          />
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">交易场景</label>
            <Select
              v-model:value="form.tradeScene"
              class="w-full"
              :options="PAY_TRADE_SCENE_OPTIONS.map((item) => ({ ...item }))"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              试单金额（元）
            </label>
            <Input
              v-model:value="form.amount"
              :aria-invalid="Boolean(amountValidationError)"
              class="tabular-nums"
              data-testid="pay-sandbox-amount-input"
              inputmode="decimal"
              placeholder="例如：0.01"
            />
            <span
              v-if="amountValidationError"
              class="text-destructive text-xs"
              role="alert"
            >
              {{ amountValidationError }}
            </span>
            <span
              v-else-if="
                selectedMerchant && selectedMerchant.channelType !== 'MOCK'
              "
              class="text-muted-foreground text-xs"
            >
              真实微信/支付宝通道单笔试单上限 1.00 元
            </span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">订单标题</label>
          <Input
            v-model:value="form.subject"
            allow-clear
            :maxlength="128"
            placeholder="支付中心沙箱试单"
          />
        </div>

        <div class="flex justify-end">
          <Button
            data-testid="pay-sandbox-create-btn"
            :disabled="
              merchantOptions.length === 0 || Boolean(amountValidationError)
            "
            html-type="button"
            :loading="creating"
            type="primary"
            @click="handleCreateOrder"
          >
            发起试单并生成收银码
          </Button>
        </div>
      </div>

      <div
        v-if="sandboxOrder"
        class="border-border bg-muted/40 flex flex-col gap-3 rounded-md border p-4"
      >
        <div
          aria-live="polite"
          class="flex flex-wrap items-center justify-between gap-2"
          data-testid="pay-sandbox-order-status"
          role="status"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-foreground font-mono text-xs font-medium">
              {{ sandboxOrder.payOrderNo }}
            </span>
            <Tag :color="resolveOrderStatusMeta(liveOrderStatus).color">
              {{ resolveOrderStatusMeta(liveOrderStatus).label }}
            </Tag>
            <Tag
              v-if="liveRefundStatus !== 'NONE'"
              :color="resolveOrderRefundStatusMeta(liveRefundStatus).color"
            >
              {{ resolveOrderRefundStatusMeta(liveRefundStatus).label }}
            </Tag>
          </div>
          <div class="text-muted-foreground flex items-center gap-2 text-xs">
            <span class="text-foreground font-medium tabular-nums">
              {{ formatMoney(sandboxOrder.amount) }}
            </span>
            <span v-if="pollingActive" class="text-primary">
              每 2s 轮询状态中...
            </span>
          </div>
        </div>

        <div
          class="flex flex-col items-center gap-3 sm:flex-row sm:items-start"
        >
          <div
            class="border-border bg-card flex shrink-0 items-center justify-center rounded-md border p-2"
            data-testid="pay-sandbox-qrcode"
          >
            <QRCode
              v-if="qrCodeValue"
              :bordered="false"
              error-level="M"
              :size="180"
              type="svg"
              :value="qrCodeValue"
            />
            <span v-else class="text-muted-foreground px-4 py-12 text-xs">
              当前场景无扫码链接
            </span>
          </div>

          <div
            class="text-muted-foreground flex min-w-0 flex-1 flex-col gap-2 text-xs"
          >
            <div>
              <span>渠道与商户：</span>
              <span class="text-foreground font-mono">
                {{ resolvePayChannelMeta(sandboxOrder.channelType).label }} /
                {{ sandboxOrder.merchantCode }}
              </span>
            </div>
            <div>
              <span>过期时间：</span>
              <span class="text-foreground tabular-nums">
                {{ sandboxOrder.expireTime || '--' }}
              </span>
            </div>
            <div v-if="qrCodeValue" class="flex flex-col gap-1">
              <span>付款二维码内容：</span>
              <div class="flex items-center gap-2">
                <Input
                  class="font-mono"
                  readonly
                  size="small"
                  :value="qrCodeValue"
                />
                <Button
                  aria-label="复制付款二维码内容"
                  html-type="button"
                  size="small"
                  variant="outlined"
                  @click="handleCopyPayLink"
                >
                  <template #icon>
                    <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                  </template>
                  复制
                </Button>
              </div>
            </div>
            <div
              v-if="lastMockFeedback"
              aria-live="polite"
              class="border-border bg-card text-foreground rounded border px-2.5 py-1.5 text-xs"
              role="status"
            >
              {{ lastMockFeedback }}
            </div>
          </div>
        </div>

        <div
          v-if="isMockSandboxOrder"
          class="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-3"
        >
          <Button
            data-testid="pay-sandbox-mock-pay-btn"
            :disabled="!canMockPay"
            html-type="button"
            :loading="mockBusyEvent === 'PAYMENT'"
            size="small"
            type="primary"
            @click="handleTriggerMock('PAYMENT')"
          >
            模拟支付成功
          </Button>
          <Button
            data-testid="pay-sandbox-mock-close-btn"
            :disabled="!canMockClose"
            html-type="button"
            :loading="mockBusyEvent === 'ORDER_CLOSED'"
            size="small"
            variant="outlined"
            @click="handleTriggerMock('ORDER_CLOSED')"
          >
            模拟超时关单
          </Button>
          <Button
            danger
            data-testid="pay-sandbox-mock-refund-btn"
            :disabled="!canMockRefund"
            html-type="button"
            :loading="mockBusyEvent === 'REFUND'"
            size="small"
            variant="outlined"
            @click="handleTriggerMock('REFUND')"
          >
            模拟部分退款
          </Button>
        </div>
      </div>

      <div class="flex justify-end pt-1">
        <Button html-type="button" @click="open = false">关闭</Button>
      </div>
    </div>
  </Modal>
</template>
