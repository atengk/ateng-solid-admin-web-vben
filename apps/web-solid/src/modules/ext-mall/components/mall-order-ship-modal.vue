<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue';

import { Alert, AutoComplete, Button, Input, message, Modal } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { shipMallOrderApi, updateMallOrderLogisticsApi } from '../api/mall';
import { MALL_SHIP_COMPANY_OPTIONS } from '../mall-helper';

export interface MallOrderShipTarget {
  id: string;
  orderNo: string;
  shipCompany?: null | string;
  shipNo?: null | string;
}

/**
 * VBen 后台订单发货与已发货态修正物流弹窗（520px）：
 * 仅在 PENDING_SHIP 且无在途售后时执行发货，SHIPPED 态执行物流信息修正。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallOrderShipModal' });

const props = defineProps<{
  mode: 'logistics' | 'ship';
  open: boolean;
  order?: MallOrderShipTarget | null;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isLogisticsMode = computed(() => props.mode === 'logistics');
const modalTitle = computed(() =>
  isLogisticsMode.value ? '修正物流信息' : '订单发货',
);

const companyOptions = MALL_SHIP_COMPANY_OPTIONS.map((value) => ({ value }));

const submitting = ref(false);
const submitError = ref('');

const form = reactive({
  shipCompany: '',
  shipNo: '',
});

function prepareForm(): void {
  submitting.value = false;
  submitError.value = '';
  if (isLogisticsMode.value && props.order) {
    form.shipCompany = props.order.shipCompany ?? '';
    form.shipNo = props.order.shipNo ?? '';
  } else {
    form.shipCompany = '';
    form.shipNo = '';
  }
}

async function handleSubmit(): Promise<void> {
  if (!props.order || submitting.value) {
    return;
  }
  const shipCompany = form.shipCompany.trim();
  const shipNo = form.shipNo.trim();
  if (!shipCompany) {
    submitError.value = '请输入或选择物流公司';
    return;
  }
  if (!shipNo) {
    submitError.value = '请输入物流单号';
    return;
  }

  submitting.value = true;
  submitError.value = '';
  try {
    if (isLogisticsMode.value) {
      await updateMallOrderLogisticsApi(props.order.id, {
        shipCompany,
        shipNo,
      });
      message.success(`已修正订单【${props.order.orderNo}】物流信息`);
    } else {
      await shipMallOrderApi(props.order.id, {
        shipCompany,
        shipNo,
      });
      message.success(`订单【${props.order.orderNo}】已发货`);
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isLogisticsMode.value
        ? '修正物流信息失败，请稍后重试'
        : '订单发货失败，请核对订单状态后重试',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    submitting.value = false;
  }
}

function handleClose(): void {
  submitError.value = '';
  emit('update:open', false);
}

watch(
  () => [props.open, props.mode, props.order?.id] as const,
  ([opened]) => {
    if (opened) {
      prepareForm();
    } else {
      submitError.value = '';
    }
  },
  { immediate: true },
);
</script>

<template>
  <Modal
    :footer="null"
    :open="open"
    :title="modalTitle"
    :width="520"
    @cancel="handleClose"
  >
    <div class="flex flex-col gap-3" data-testid="mall-order-ship-dialog">
      <div
        v-if="order"
        class="border-border bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-xs"
      >
        <span class="text-muted-foreground">订单号</span>
        <span class="text-foreground font-mono font-medium">
          {{ order.orderNo }}
        </span>
      </div>

      <Alert
        v-if="submitError"
        data-testid="mall-order-ship-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-order-ship-company"
        >
          物流公司
        </label>
        <AutoComplete
          id="mall-order-ship-company"
          v-model:value="form.shipCompany"
          allow-clear
          data-testid="mall-order-ship-company-input"
          :options="companyOptions"
          placeholder="选择或输入承运物流公司"
        />
      </div>

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-order-ship-no"
        >
          物流单号
        </label>
        <Input
          id="mall-order-ship-no"
          v-model:value="form.shipNo"
          allow-clear
          data-testid="mall-order-ship-no-input"
          :maxlength="64"
          placeholder="输入运单号"
        />
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <Button :disabled="submitting" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="mall-order-ship-submit-btn"
          html-type="button"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ isLogisticsMode ? '保存物流信息' : '确认发货' }}
        </Button>
      </div>
    </div>
  </Modal>
</template>
