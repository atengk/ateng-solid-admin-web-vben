<script lang="ts" setup>
import type {
  PayChannelType,
  PayMerchantOptionVO,
  PayReconcileBatchPageQuery,
  PayReconcileBatchVO,
  PayReconcileBillType,
} from '../api/pay';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  message,
  Modal,
  Select,
  Tag,
  Upload,
} from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  getPayMerchantPageApi,
  getPayReconcileBatchPageApi,
  PAY_PERMS,
  triggerPayReconcileApi,
  uploadPayReconcileBillApi,
} from '../api/pay';
import {
  createPayReconcileBatchColumns,
  createPayReconcileBatchSearchSchema,
} from '../pay-config';
import {
  formatFileSize,
  formatMoney,
  getYesterdayDateString,
  normalizeReconcileBatchSearchQuery,
  RECONCILE_BILL_TYPE_OPTIONS,
  resolvePayChannelMeta,
  resolveReconcileBatchStatusMeta,
  resolveReconcileSourceLabel,
  validateReconcileUploadFile,
} from '../pay-helper';
import PayReconcileDiffDrawer from './pay-reconcile-diff-drawer.vue';

/**
 * VBen 日终对账与差异处置页签（Tab 5）：
 * 展示不可变对账批次列表（含来源模式、最新徽标与双边汇总），
 * 支持「触发对账」与「上传对账单文件」（限制 CSV/ZIP/GZIP <= 20MB）弹窗，
 * 并联动差异明细抽屉执行实时复核补账与必填备注人工核销。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayReconcileTab' });

const props = defineProps<{
  /** 当前租户启用态商户下拉选项。 */
  merchantOptions: readonly PayMerchantOptionVO[];
}>();

interface ReconcileMerchantChoice {
  channelType: PayChannelType;
  enabled: boolean;
  id: string;
  merchantCode: string;
  merchantName: string;
}

const { hasAccessByCodes } = useAccess();
const canQueryMerchant = computed(() =>
  hasAccessByCodes([PAY_PERMS.MERCHANT_QUERY]),
);
const canOperate = computed(() =>
  hasAccessByCodes([PAY_PERMS.RECONCILE_OPERATE]),
);

const allMerchantChoices = ref<ReconcileMerchantChoice[]>([]);
const loadedBatchRows = ref<PayReconcileBatchVO[]>([]);
const activeBatchId = ref('');

const effectiveMerchantChoices = computed<ReconcileMerchantChoice[]>(() => {
  if (allMerchantChoices.value.length > 0) {
    return allMerchantChoices.value;
  }
  return props.merchantOptions.map((item) => ({
    channelType: item.channelType,
    enabled: true,
    id: item.id,
    merchantCode: item.merchantCode,
    merchantName: item.merchantName,
  }));
});

const merchantSelectChoices = computed(() =>
  effectiveMerchantChoices.value.map((item) => ({
    label: `${item.merchantName} (${item.merchantCode})${item.enabled ? '' : ' [已停用]'}`,
    value: item.id,
  })),
);

const triggerModalOpen = ref(false);
const triggerSubmitting = ref(false);
const triggerError = ref('');
const triggerForm = reactive<{
  billDate: string;
  billType: PayReconcileBillType;
  injectAmountMismatch: boolean;
  injectChannelOnly: boolean;
  injectDropLocal: boolean;
  injectRefundMismatch: boolean;
  injectStatusMismatch: boolean;
  merchantId: string;
}>({
  billDate: getYesterdayDateString(),
  billType: 'ALL',
  injectAmountMismatch: false,
  injectChannelOnly: false,
  injectDropLocal: false,
  injectRefundMismatch: false,
  injectStatusMismatch: false,
  merchantId: '',
});

const uploadModalOpen = ref(false);
const uploadSubmitting = ref(false);
const uploadError = ref('');
const uploadFile = ref<File | null>(null);
const uploadForm = reactive<{
  billDate: string;
  billType: PayReconcileBillType;
  merchantId: string;
}>({
  billDate: getYesterdayDateString(),
  billType: 'ALL',
  merchantId: '',
});

const triggerMerchant = computed(() =>
  effectiveMerchantChoices.value.find(
    (item) => item.id === triggerForm.merchantId,
  ),
);

const diffDrawerRef = ref<InstanceType<typeof PayReconcileDiffDrawer> | null>(
  null,
);
const [DiffDrawer, diffDrawerApi] = useVbenDrawer({
  connectedComponent: PayReconcileDiffDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  PayReconcileBatchVO,
  PayReconcileBatchPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createPayReconcileBatchSearchSchema(props.merchantOptions),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    cellConfig: {
      height: 60,
    },
    columns: createPayReconcileBatchColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeReconcileBatchSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getPayReconcileBatchPageApi(
            query as PayReconcileBatchPageQuery,
          );
          loadedBatchRows.value = page.records;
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

async function ensureAllMerchantChoices(): Promise<void> {
  if (!canQueryMerchant.value) {
    return;
  }
  try {
    const page = await getPayMerchantPageApi({ current: 1, size: 100 });
    allMerchantChoices.value = page.records.map((item) => ({
      channelType: item.channelType,
      enabled: item.enabled,
      id: item.id,
      merchantCode: item.merchantCode,
      merchantName: item.merchantName,
    }));
  } catch {
    // 降级复用父组件传入的启用态商户选项
  }
}

async function openTriggerModal(): Promise<void> {
  await ensureAllMerchantChoices();
  triggerError.value = '';
  triggerForm.merchantId = effectiveMerchantChoices.value[0]?.id ?? '';
  triggerForm.billDate = getYesterdayDateString();
  triggerForm.billType = 'ALL';
  triggerForm.injectChannelOnly = false;
  triggerForm.injectDropLocal = false;
  triggerForm.injectAmountMismatch = false;
  triggerForm.injectStatusMismatch = false;
  triggerForm.injectRefundMismatch = false;
  triggerModalOpen.value = true;
}

async function handleSubmitTrigger(): Promise<void> {
  if (triggerSubmitting.value) {
    return;
  }
  triggerError.value = '';
  if (!triggerForm.merchantId) {
    triggerError.value = '请选择对账商户';
    return;
  }
  if (!triggerForm.billDate) {
    triggerError.value = '请选择对账日期';
    return;
  }

  triggerSubmitting.value = true;
  try {
    const isMock = triggerMerchant.value?.channelType === 'MOCK';
    const created = await triggerPayReconcileApi({
      billDate: triggerForm.billDate,
      billType: triggerForm.billType,
      merchantId: triggerForm.merchantId,
      ...(isMock
        ? {
            injectAmountMismatch: triggerForm.injectAmountMismatch,
            injectChannelOnly: triggerForm.injectChannelOnly,
            injectDropLocal: triggerForm.injectDropLocal,
            injectRefundMismatch: triggerForm.injectRefundMismatch,
            injectStatusMismatch: triggerForm.injectStatusMismatch,
          }
        : {}),
    });
    message.success(`已生成对账批次 ${created.batchNo}`);
    triggerModalOpen.value = false;
    await gridApi.query();
  } catch (error) {
    triggerError.value = resolveContextualErrorMessage(
      error,
      '触发日终对账失败，请重试',
    );
  } finally {
    triggerSubmitting.value = false;
  }
}

async function openUploadModal(): Promise<void> {
  await ensureAllMerchantChoices();
  uploadError.value = '';
  uploadFile.value = null;
  uploadForm.merchantId = effectiveMerchantChoices.value[0]?.id ?? '';
  uploadForm.billDate = getYesterdayDateString();
  uploadForm.billType = 'ALL';
  uploadModalOpen.value = true;
}

function handleBeforeUpload(file: File): boolean | string {
  uploadError.value = '';
  const errorMessage = validateReconcileUploadFile(file);
  if (errorMessage) {
    uploadFile.value = null;
    uploadError.value = errorMessage;
    return Upload.LIST_IGNORE;
  }
  uploadFile.value = file;
  return false;
}

async function handleSubmitUpload(): Promise<void> {
  if (uploadSubmitting.value) {
    return;
  }
  uploadError.value = '';
  if (!uploadForm.merchantId) {
    uploadError.value = '请选择对账商户';
    return;
  }
  if (!uploadForm.billDate) {
    uploadError.value = '请选择对账日期';
    return;
  }
  const fileError = validateReconcileUploadFile(uploadFile.value);
  if (fileError || !uploadFile.value) {
    uploadError.value = fileError || '请选择对账单文件';
    return;
  }

  uploadSubmitting.value = true;
  try {
    const created = await uploadPayReconcileBillApi({
      billDate: uploadForm.billDate,
      billType: uploadForm.billType,
      file: uploadFile.value,
      merchantId: uploadForm.merchantId,
    });
    message.success(`离线账单核对完成，批次号：${created.batchNo}`);
    uploadModalOpen.value = false;
    await gridApi.query();
  } catch (error) {
    uploadError.value = resolveContextualErrorMessage(
      error,
      '上传并解析离线对账单失败',
    );
  } finally {
    uploadSubmitting.value = false;
  }
}

function openDiffDrawer(row: PayReconcileBatchVO): void {
  activeBatchId.value = row.id;
  diffDrawerApi.setData({ batch: { ...row } }).open();
}

async function handleDiffUpdated(batchId: string): Promise<void> {
  await gridApi.query();
  const refreshed = loadedBatchRows.value.find((item) => item.id === batchId);
  if (refreshed && activeBatchId.value === batchId) {
    diffDrawerRef.value?.updateBatch({ ...refreshed });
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
      <Grid data-testid="pay-reconcile-batch-table">
        <template #toolbar-actions>
          <div v-if="canOperate" class="flex flex-wrap items-center gap-2">
            <Button
              data-testid="pay-reconcile-trigger-btn"
              html-type="button"
              type="primary"
              @click="openTriggerModal"
            >
              触发对账
            </Button>
            <Button
              data-testid="pay-reconcile-upload-btn"
              html-type="button"
              variant="outlined"
              @click="openUploadModal"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:upload-filled" />
              </template>
              上传对账单文件
            </Button>
          </div>
        </template>

        <template #batchNo="{ row }">
          <div class="inline-flex max-w-full items-center gap-1.5">
            <span
              class="text-foreground truncate font-mono text-xs font-medium"
            >
              {{ row.batchNo }}
            </span>
            <Tag v-if="row.latest" color="processing">最新</Tag>
          </div>
        </template>

        <template #billDate="{ row }">
          <span class="text-foreground text-xs tabular-nums">
            {{ row.billDate }}
          </span>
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

        <template #sourceMode="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ resolveReconcileSourceLabel(row.sourceMode) }}
          </span>
        </template>

        <template #channelSummary="{ row }">
          <div class="flex flex-col text-xs leading-tight tabular-nums">
            <span class="text-foreground">{{ row.channelTotalCount }} 笔</span>
            <span class="text-muted-foreground text-[11px]">
              收 {{ formatMoney(row.channelTotalAmount, '') }} / 退
              {{ formatMoney(row.channelRefundAmount, '') }}
            </span>
          </div>
        </template>

        <template #localSummary="{ row }">
          <div class="flex flex-col text-xs leading-tight tabular-nums">
            <span class="text-foreground">{{ row.localTotalCount }} 笔</span>
            <span class="text-muted-foreground text-[11px]">
              收 {{ formatMoney(row.localTotalAmount, '') }} / 退
              {{ formatMoney(row.localRefundAmount, '') }}
            </span>
          </div>
        </template>

        <template #diffCount="{ row }">
          <span class="text-xs tabular-nums">
            <span>{{ row.diffCount }}</span>
            <span class="text-muted-foreground"> / </span>
            <span
              :class="
                row.unresolvedDiffCount > 0
                  ? 'text-destructive font-semibold'
                  : 'text-muted-foreground'
              "
            >
              {{ row.unresolvedDiffCount }}
            </span>
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveReconcileBatchStatusMeta(row.status).color">
            {{ resolveReconcileBatchStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #actions="{ row }">
          <Button
            class="px-1"
            html-type="button"
            size="small"
            type="link"
            @click="openDiffDrawer(row)"
          >
            查看差异
          </Button>
        </template>
      </Grid>
    </div>

    <!-- 手动触发对账弹窗 -->
    <Modal
      v-model:open="triggerModalOpen"
      :destroy-on-hidden="true"
      :footer="null"
      :mask="{ closable: false }"
      title="触发日终对账"
      :width="480"
    >
      <div
        class="flex flex-col gap-3"
        data-testid="pay-reconcile-trigger-dialog"
      >
        <Alert
          v-if="triggerError"
          role="alert"
          show-icon
          :title="triggerError"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            目标商户 <span class="text-destructive">*</span>
          </label>
          <Select
            v-model:value="triggerForm.merchantId"
            class="w-full"
            :options="merchantSelectChoices"
            placeholder="请选择商户"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            对账日期 <span class="text-destructive">*</span>
          </label>
          <DatePicker
            v-model:value="triggerForm.billDate"
            class="w-full"
            format="YYYY-MM-DD"
            placeholder="选择账单日期"
            value-format="YYYY-MM-DD"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">账单类型</label>
          <Select
            v-model:value="triggerForm.billType"
            class="w-full"
            :options="RECONCILE_BILL_TYPE_OPTIONS.map((item) => ({ ...item }))"
          />
        </div>

        <div
          v-if="triggerMerchant?.channelType === 'MOCK'"
          class="flex flex-col gap-1.5"
        >
          <span class="text-foreground text-xs font-medium">差异演练</span>
          <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <Checkbox v-model:checked="triggerForm.injectChannelOnly">
              注入渠道单边
            </Checkbox>
            <Checkbox v-model:checked="triggerForm.injectDropLocal">
              注入本地单边
            </Checkbox>
            <Checkbox v-model:checked="triggerForm.injectAmountMismatch">
              注入金额不符
            </Checkbox>
            <Checkbox v-model:checked="triggerForm.injectStatusMismatch">
              注入状态不符
            </Checkbox>
            <Checkbox v-model:checked="triggerForm.injectRefundMismatch">
              注入退款不符
            </Checkbox>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button
            :disabled="triggerSubmitting"
            html-type="button"
            @click="triggerModalOpen = false"
          >
            取消
          </Button>
          <Button
            data-testid="pay-reconcile-trigger-submit-btn"
            html-type="button"
            :loading="triggerSubmitting"
            type="primary"
            @click="handleSubmitTrigger"
          >
            立即执行对账
          </Button>
        </div>
      </div>
    </Modal>

    <!-- 上传离线对账单文件弹窗 -->
    <Modal
      v-model:open="uploadModalOpen"
      :destroy-on-hidden="true"
      :footer="null"
      :mask="{ closable: false }"
      title="上传离线对账单文件"
      :width="500"
    >
      <div
        class="flex flex-col gap-3"
        data-testid="pay-reconcile-upload-dialog"
      >
        <Alert
          v-if="uploadError"
          data-testid="pay-reconcile-upload-error"
          role="alert"
          show-icon
          :title="uploadError"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            目标商户 <span class="text-destructive">*</span>
          </label>
          <Select
            v-model:value="uploadForm.merchantId"
            class="w-full"
            :options="merchantSelectChoices"
            placeholder="请选择商户"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            对账日期 <span class="text-destructive">*</span>
          </label>
          <DatePicker
            v-model:value="uploadForm.billDate"
            class="w-full"
            format="YYYY-MM-DD"
            placeholder="选择账单日期"
            value-format="YYYY-MM-DD"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">账单类型</label>
          <Select
            v-model:value="uploadForm.billType"
            class="w-full"
            :options="RECONCILE_BILL_TYPE_OPTIONS.map((item) => ({ ...item }))"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            账单文件 <span class="text-destructive">*</span>
          </label>
          <Upload
            accept=".csv,.zip,.gz,.gzip"
            :before-upload="handleBeforeUpload"
            :max-count="1"
            :show-upload-list="false"
          >
            <Button html-type="button" variant="outlined">
              选择本地对账单文件
            </Button>
          </Upload>
          <div class="text-muted-foreground text-xs">
            仅支持 .csv、.zip、.gz、.gzip 格式，单文件大小不超过 20MB。
          </div>
          <div
            v-if="uploadFile"
            class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
          >
            <span class="text-foreground min-w-0 flex-1 truncate">
              已选择：{{ uploadFile.name }}（{{
                formatFileSize(uploadFile.size)
              }}）
            </span>
            <Button
              class="px-1"
              html-type="button"
              size="small"
              type="link"
              @click="uploadFile = null"
            >
              移除
            </Button>
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button
            :disabled="uploadSubmitting"
            html-type="button"
            @click="uploadModalOpen = false"
          >
            取消
          </Button>
          <Button
            data-testid="pay-reconcile-upload-submit-btn"
            :disabled="!uploadFile"
            html-type="button"
            :loading="uploadSubmitting"
            type="primary"
            @click="handleSubmitUpload"
          >
            上传并执行核对
          </Button>
        </div>
      </div>
    </Modal>

    <DiffDrawer ref="diffDrawerRef" @updated="handleDiffUpdated" />
  </div>
</template>
