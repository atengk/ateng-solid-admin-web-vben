<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue';

import { Alert, Button, Input, message, Modal, TextArea } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { createPayRefundApi } from '../api/pay';
import {
  computeRemainingRefundableCents,
  formatCentsToYuan,
  formatMoney,
  validateRefundAmount,
} from '../pay-helper';

/**
 * VBen 发起原路退款受控弹窗：
 * 以整数分精确计算订单剩余可退余额并实时拦截超退输入，支持快捷填入全部可退余额与幂等流水号。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayRefundCreateModal' });

const props = defineProps<{
  /** 订单实付金额（元）。 */
  paidAmount: string;
  /** 目标平台支付单号。 */
  payOrderNo: string;
  /** 服务端计算的剩余可退余额（可选）。 */
  refundableAmount?: string;
  /** 订单累计已退金额（元）。 */
  refundedAmount: string;
}>();

const emit = defineEmits<{
  refunded: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const submitting = ref(false);
const submitError = ref('');
const formState = reactive({
  outRefundBizNo: '',
  reason: '',
  refundAmount: '',
});

const remainingCents = computed(() => {
  if (props.refundableAmount !== undefined && props.refundableAmount !== '') {
    return computeRemainingRefundableCents(props.refundableAmount, '0.00');
  }
  return computeRemainingRefundableCents(
    props.paidAmount,
    props.refundedAmount,
  );
});

const remainingYuan = computed(() => formatCentsToYuan(remainingCents.value));

const amountError = computed(() => {
  if (!formState.refundAmount.trim()) {
    return '';
  }
  return validateRefundAmount(formState.refundAmount, remainingYuan.value);
});

function resetForm(): void {
  submitError.value = '';
  formState.refundAmount = '';
  formState.outRefundBizNo = '';
  formState.reason = '';
}

function fillMaxRefundAmount(): void {
  if (remainingCents.value > 0) {
    formState.refundAmount = remainingYuan.value;
    submitError.value = '';
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  submitError.value = '';
  const validationMessage = validateRefundAmount(
    formState.refundAmount,
    remainingYuan.value,
  );
  if (validationMessage) {
    submitError.value = validationMessage;
    return;
  }

  submitting.value = true;
  try {
    await createPayRefundApi({
      outRefundBizNo: formState.outRefundBizNo.trim() || null,
      payOrderNo: props.payOrderNo,
      reason: formState.reason.trim() || null,
      refundAmount: formState.refundAmount.trim(),
    });
    message.success('原路退款申请已提交');
    open.value = false;
    emit('refunded');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '发起原路退款失败，请核对可退余额后重试',
    );
  } finally {
    submitting.value = false;
  }
}

watch(
  open,
  (opened) => {
    if (opened) {
      resetForm();
      if (remainingCents.value > 0) {
        formState.refundAmount = remainingYuan.value;
      }
    }
  },
  { immediate: true },
);
</script>

<template>
  <Modal
    v-model:open="open"
    :after-close="resetForm"
    :destroy-on-hidden="true"
    :footer="null"
    :mask="{ closable: false }"
    title="发起原路退款"
    :width="480"
  >
    <div class="flex flex-col gap-3" data-testid="pay-refund-create-dialog">
      <Alert
        v-if="submitError"
        data-testid="pay-refund-create-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        class="border-border bg-muted/40 grid grid-cols-3 gap-2 rounded-md border p-3 text-xs"
      >
        <div class="flex flex-col gap-0.5">
          <span class="text-muted-foreground">实付金额</span>
          <span class="text-foreground font-medium tabular-nums">
            {{ formatMoney(paidAmount) }}
          </span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-muted-foreground">已退金额</span>
          <span class="text-foreground font-medium tabular-nums">
            {{ formatMoney(refundedAmount) }}
          </span>
        </div>
        <div class="flex flex-col gap-0.5">
          <span class="text-muted-foreground">剩余可退</span>
          <span class="text-primary font-semibold tabular-nums">
            {{ formatMoney(remainingYuan) }}
          </span>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-muted-foreground text-xs font-medium">
          关联支付单号
        </label>
        <div class="text-foreground font-mono text-xs">{{ payOrderNo }}</div>
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">
          退款金额（元） <span class="text-destructive">*</span>
        </label>
        <div class="flex items-center gap-2">
          <Input
            v-model:value="formState.refundAmount"
            :aria-invalid="Boolean(amountError)"
            class="flex-1 tabular-nums"
            data-testid="pay-refund-amount-input"
            inputmode="decimal"
            placeholder="最多两位小数"
          />
          <Button
            :disabled="remainingCents <= 0"
            html-type="button"
            size="small"
            variant="outlined"
            @click="fillMaxRefundAmount"
          >
            全额可退
          </Button>
        </div>
        <span v-if="amountError" class="text-destructive text-xs" role="alert">
          {{ amountError }}
        </span>
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">幂等退款流水</label>
        <Input
          v-model:value="formState.outRefundBizNo"
          allow-clear
          class="font-mono"
          :maxlength="64"
          placeholder="可选，同单防重复申请退款"
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">退款原因</label>
        <TextArea
          v-model:value="formState.reason"
          :maxlength="256"
          placeholder="可选填写退款原因说明"
          :rows="2"
          show-count
        />
      </div>

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button :disabled="submitting" html-type="button" @click="open = false">
          取消
        </Button>
        <Button
          danger
          data-testid="pay-refund-submit-btn"
          :disabled="remainingCents <= 0 || Boolean(amountError)"
          html-type="button"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          确认发起退款
        </Button>
      </div>
    </div>
  </Modal>
</template>
