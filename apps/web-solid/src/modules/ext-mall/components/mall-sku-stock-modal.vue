<script lang="ts" setup>
import type {
  MallProductDetailVO,
  MallSkuVO,
  MallStockAdjustMode,
} from '../api/mall';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  InputNumber,
  message,
  Modal,
  Radio,
  RadioGroup,
  Spin,
  Table,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { adjustMallSkuStockApi, getMallProductDetailApi } from '../api/mall';
import {
  formatMallAmount,
  MALL_STOCK_ADJUST_MODE_OPTIONS,
} from '../mall-helper';

/**
 * VBen 后台商品 SKU 快捷调库存弹窗（680px）：
 * 展示商品全量规格实时库存与净销量，支持 SET 覆盖、INCREASE 增加与 DECREASE 扣减原子更新。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallSkuStockModal' });

const props = defineProps<{
  open: boolean;
  productId?: string;
}>();

const emit = defineEmits<{
  adjusted: [];
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const submitting = ref(false);
const submitError = ref('');
const product = ref<MallProductDetailVO | null>(null);
const selectedSkuId = ref('');
let loadSeq = 0;

const form = reactive<{
  mode: MallStockAdjustMode;
  quantity: number;
}>({
  mode: 'INCREASE',
  quantity: 1,
});

const skuColumns = [
  {
    align: 'center' as const,
    dataIndex: 'select',
    key: 'select',
    title: '选择',
    width: 58,
  },
  { dataIndex: 'specLabel', key: 'specLabel', title: '规格名称' },
  { dataIndex: 'skuCode', key: 'skuCode', title: 'SKU 编码', width: 146 },
  {
    align: 'right' as const,
    dataIndex: 'price',
    key: 'price',
    title: '售价',
    width: 92,
  },
  {
    align: 'right' as const,
    dataIndex: 'stock',
    key: 'stock',
    title: '当前库存',
    width: 88,
  },
  {
    align: 'right' as const,
    dataIndex: 'soldCount',
    key: 'soldCount',
    title: '净销量',
    width: 76,
  },
  {
    align: 'center' as const,
    dataIndex: 'status',
    key: 'status',
    title: '状态',
    width: 72,
  },
];

const modalTitle = computed(() =>
  product.value ? `快捷调库存 · ${product.value.spuName}` : '快捷调库存',
);

const selectedSku = computed<MallSkuVO | undefined>(() =>
  product.value?.skus.find((item) => item.id === selectedSkuId.value),
);

const activeModeHint = computed(
  () =>
    MALL_STOCK_ADJUST_MODE_OPTIONS.find((item) => item.value === form.mode)
      ?.hint ?? '',
);

const expectedStock = computed<null | number>(() => {
  if (!selectedSku.value) {
    return null;
  }
  const current = selectedSku.value.stock;
  const qty = Math.trunc(Number(form.quantity ?? 0));
  if (form.mode === 'SET') {
    return qty;
  }
  if (form.mode === 'INCREASE') {
    return current + qty;
  }
  return current - qty;
});

function resetState(): void {
  loadSeq += 1;
  loading.value = false;
  submitting.value = false;
  submitError.value = '';
  product.value = null;
  selectedSkuId.value = '';
  form.mode = 'INCREASE';
  form.quantity = 1;
}

async function loadProduct(): Promise<void> {
  const targetId = props.productId?.trim();
  if (!targetId) {
    resetState();
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  submitError.value = '';
  try {
    const data = await getMallProductDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    product.value = data;
    if (!data.skus.some((item) => item.id === selectedSkuId.value)) {
      selectedSkuId.value = data.skus[0]?.id ?? '';
    }
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载商品规格库存失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (!product.value || !selectedSku.value || submitting.value) {
    return;
  }
  const qty = Math.trunc(Number(form.quantity ?? 0));
  if (form.mode === 'SET' && qty < 0) {
    submitError.value = '覆盖库存数量不能小于 0';
    return;
  }
  if (form.mode !== 'SET' && qty <= 0) {
    submitError.value = '增减库存数量必须大于 0';
    return;
  }
  if (form.mode === 'DECREASE' && qty > selectedSku.value.stock) {
    submitError.value = '扣减数量不能超过当前可售库存';
    return;
  }

  submitting.value = true;
  submitError.value = '';
  try {
    const updated = await adjustMallSkuStockApi(
      product.value.id,
      selectedSku.value.id,
      {
        mode: form.mode,
        quantity: qty,
      },
    );
    const idx = product.value.skus.findIndex((item) => item.id === updated.id);
    if (idx !== -1) {
      product.value.skus[idx] = updated;
    }
    message.success(
      `已调整规格【${updated.specLabel}】库存为 ${updated.stock}`,
    );
    emit('adjusted');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '调整规格库存失败，请检查数量后重试',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    submitting.value = false;
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.productId] as const,
  ([opened]) => {
    if (opened) {
      void loadProduct();
    } else {
      resetState();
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
    :width="680"
    @cancel="handleClose"
  >
    <Spin :spinning="loading">
      <div class="flex flex-col gap-4" data-testid="mall-sku-stock-dialog">
        <Alert
          v-if="submitError"
          data-testid="mall-sku-stock-error"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <template v-if="product">
          <Table
            bordered
            :columns="skuColumns"
            :data-source="product.skus"
            :locale="{ emptyText: '暂无规格 SKU' }"
            :pagination="false"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'select'">
                <Radio
                  :aria-label="`选择规格 ${record.specLabel}`"
                  :checked="selectedSkuId === record.id"
                  @change="selectedSkuId = record.id"
                />
              </template>
              <template v-else-if="column.key === 'skuCode'">
                <span class="font-mono text-xs">{{ record.skuCode }}</span>
              </template>
              <template v-else-if="column.key === 'price'">
                <span class="text-xs tabular-nums">
                  {{ formatMallAmount(record.price) }}
                </span>
              </template>
              <template v-else-if="column.key === 'stock'">
                <span class="text-foreground font-medium tabular-nums">
                  {{ record.stock }}
                </span>
              </template>
              <template v-else-if="column.key === 'soldCount'">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ record.soldCount }}
                </span>
              </template>
              <template v-else-if="column.key === 'status'">
                <Tag :color="record.status === 0 ? 'green' : 'default'">
                  {{ record.status === 0 ? '启用' : '停用' }}
                </Tag>
              </template>
            </template>
          </Table>

          <div
            v-if="selectedSku"
            class="border-border bg-muted/40 flex flex-col gap-3 rounded-md border p-4"
          >
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="text-foreground font-medium">
                目标规格：{{ selectedSku.specLabel }}
              </span>
              <span class="text-muted-foreground font-mono">
                当前库存：{{ selectedSku.stock }}
              </span>
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-foreground text-xs font-medium">调整模式</span>
              <RadioGroup
                v-model:value="form.mode"
                data-testid="mall-stock-mode-group"
              >
                <Radio
                  v-for="item in MALL_STOCK_ADJUST_MODE_OPTIONS"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </Radio>
              </RadioGroup>
              <span class="text-muted-foreground text-xs">
                {{ activeModeHint }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-stock-quantity"
              >
                调整数量
              </label>
              <InputNumber
                id="mall-stock-quantity"
                v-model:value="form.quantity"
                data-testid="mall-stock-quantity-input"
                :max="999_999"
                :min="form.mode === 'SET' ? 0 : 1"
                :precision="0"
              />
              <span
                v-if="expectedStock !== null"
                class="text-xs tabular-nums"
                :class="
                  expectedStock < 0
                    ? 'text-[var(--ant-color-error)]'
                    : 'text-muted-foreground'
                "
              >
                调整后预计库存：<strong>{{ expectedStock }}</strong>
              </span>
            </div>

            <div class="flex justify-end gap-2">
              <Button html-type="button" @click="handleClose">关闭</Button>
              <Button
                data-testid="mall-stock-submit-btn"
                html-type="button"
                :loading="submitting"
                type="primary"
                @click="handleSubmit"
              >
                确认调整库存
              </Button>
            </div>
          </div>
        </template>
      </div>
    </Spin>
  </Modal>
</template>
