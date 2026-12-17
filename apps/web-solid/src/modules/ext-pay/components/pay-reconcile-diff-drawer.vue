<script lang="ts" setup>
import type {
  PayReconcileBatchVO,
  PayReconcileDiffType,
  PayReconcileDiffVO,
  PayReconcileHandleStatus,
} from '../api/pay';

import { computed, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Input,
  message,
  Modal,
  Pagination,
  RadioButton,
  RadioGroup,
  Select,
  Table,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getPayReconcileDiffPageApi,
  handlePayReconcileDiffApi,
  PAY_PERMS,
  syncFixPayReconcileDiffApi,
} from '../api/pay';
import {
  canSyncFixReconcileDiff,
  formatMoney,
  RECONCILE_DIFF_TYPE_OPTIONS,
  RECONCILE_HANDLE_STATUS_OPTIONS,
  resolvePayChannelMeta,
  resolveReconcileDiffTypeMeta,
  resolveReconcileHandleStatusMeta,
} from '../pay-helper';

/**
 * VBen 日终对账差异明细抽屉（880px）：
 * 支持按差异类型、处置状态与订单号筛选，对 STATUS_MISMATCH / syncFixable 提供一键「实时复核补账」，
 * 对全部 PENDING 差异提供强制备注的人工核销（HANDLED / IGNORED）处置闭环。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface PayReconcileDiffDrawerData {
  batch: PayReconcileBatchVO;
}

defineOptions({ name: 'PayReconcileDiffDrawer' });

const emit = defineEmits<{
  updated: [batchId: string];
}>();

const { hasAccessByCodes } = useAccess();
const canOperate = computed(() =>
  hasAccessByCodes([PAY_PERMS.RECONCILE_OPERATE]),
);

const activeBatch = ref<null | PayReconcileBatchVO>(null);
const loading = ref(false);
const syncingDiffId = ref('');
const records = ref<PayReconcileDiffVO[]>([]);
const total = ref(0);
const currentPage = ref(1);
const pageSize = ref(10);

const filters = reactive<{
  diffType?: PayReconcileDiffType;
  handleStatus?: PayReconcileHandleStatus;
  payOrderNo: string;
}>({
  diffType: undefined,
  handleStatus: undefined,
  payOrderNo: '',
});

const handleModalOpen = ref(false);
const handleSubmitting = ref(false);
const handleError = ref('');
const activeDiff = ref<null | PayReconcileDiffVO>(null);
const handleForm = reactive<{
  handleRemark: string;
  handleStatus: 'HANDLED' | 'IGNORED';
}>({
  handleRemark: '',
  handleStatus: 'HANDLED',
});

const diffColumns = computed(() => {
  const base = [
    {
      align: 'center' as const,
      dataIndex: 'diffType',
      key: 'diffType',
      title: '差异类型',
      width: 102,
    },
    { dataIndex: 'payOrderNo', key: 'payOrderNo', title: '关联单号' },
    {
      align: 'right' as const,
      key: 'amounts',
      title: '渠道 / 本地金额',
      width: 128,
    },
    {
      align: 'center' as const,
      key: 'states',
      title: '渠道 / 本地状态',
      width: 120,
    },
    {
      align: 'center' as const,
      dataIndex: 'handleStatus',
      key: 'handleStatus',
      title: '处置状态',
      width: 102,
    },
    {
      dataIndex: 'handleRemark',
      key: 'handleRemark',
      title: '备注说明',
      width: 126,
    },
  ];
  if (canOperate.value) {
    base.push({
      align: 'center' as const,
      key: 'actions',
      title: '操作',
      width: 148,
    } as (typeof base)[number]);
  }
  return base;
});

function clearState(): void {
  activeBatch.value = null;
  records.value = [];
  total.value = 0;
  currentPage.value = 1;
  pageSize.value = 10;
  filters.diffType = undefined;
  filters.handleStatus = undefined;
  filters.payOrderNo = '';
  syncingDiffId.value = '';
  handleModalOpen.value = false;
  handleSubmitting.value = false;
  handleError.value = '';
  activeDiff.value = null;
}

async function loadDiffs(resetPage = false): Promise<void> {
  const batch = activeBatch.value;
  if (!batch) {
    records.value = [];
    total.value = 0;
    return;
  }
  if (resetPage) {
    currentPage.value = 1;
  }
  loading.value = true;
  try {
    const page = await getPayReconcileDiffPageApi({
      batchId: batch.id,
      current: currentPage.value,
      diffType: filters.diffType,
      handleStatus: filters.handleStatus,
      payOrderNo: filters.payOrderNo.trim() || undefined,
      size: pageSize.value,
    });
    records.value = page.records;
    total.value = page.total;
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '加载对账差异明细失败'));
    records.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function resetFilters(): void {
  filters.diffType = undefined;
  filters.handleStatus = undefined;
  filters.payOrderNo = '';
  void loadDiffs(true);
}

function handlePageChange(page: number, size: number): void {
  const sizeChanged = size !== pageSize.value;
  currentPage.value = sizeChanged ? 1 : page;
  pageSize.value = size;
  void loadDiffs(false);
}

async function handleSyncFix(row: PayReconcileDiffVO): Promise<void> {
  if (
    !canOperate.value ||
    !canSyncFixReconcileDiff(row) ||
    syncingDiffId.value
  ) {
    return;
  }
  syncingDiffId.value = row.id;
  try {
    const updated = await syncFixPayReconcileDiffApi(row.id);
    message.success(
      `复核完成，当前处置状态：${resolveReconcileHandleStatusMeta(updated.handleStatus).label}`,
    );
    await loadDiffs();
    if (activeBatch.value) {
      emit('updated', activeBatch.value.id);
    }
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '实时复核补账失败'));
  } finally {
    syncingDiffId.value = '';
  }
}

function openHandleModal(row: PayReconcileDiffVO): void {
  activeDiff.value = row;
  handleForm.handleStatus = 'HANDLED';
  handleForm.handleRemark = '';
  handleError.value = '';
  handleModalOpen.value = true;
}

async function submitHandleDiff(): Promise<void> {
  const diff = activeDiff.value;
  if (!diff || handleSubmitting.value) {
    return;
  }
  const remark = handleForm.handleRemark.trim();
  if (!remark) {
    handleError.value = '请填写人工核销或忽略备注说明';
    return;
  }

  handleSubmitting.value = true;
  handleError.value = '';
  try {
    await handlePayReconcileDiffApi(diff.id, {
      handleRemark: remark,
      handleStatus: handleForm.handleStatus,
    });
    message.success(
      handleForm.handleStatus === 'HANDLED'
        ? '已标记为人工核销'
        : '已标记为忽略差异',
    );
    handleModalOpen.value = false;
    await loadDiffs();
    if (activeBatch.value) {
      emit('updated', activeBatch.value.id);
    }
  } catch (error) {
    handleError.value = resolveContextualErrorMessage(
      error,
      '处置对账差异失败，请重试',
    );
  } finally {
    handleSubmitting.value = false;
  }
}

const [Drawer, drawerApi] = useVbenDrawer<PayReconcileDiffDrawerData>({
  cancelText: '关闭',
  class: 'w-[880px]',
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
    if (data?.batch) {
      activeBatch.value = { ...data.batch };
      void loadDiffs(true);
    }
  },
  showConfirmButton: false,
  title: '对账差异明细',
});

defineExpose({
  updateBatch: (batch: PayReconcileBatchVO) => {
    if (activeBatch.value?.id === batch.id) {
      activeBatch.value = { ...batch };
    }
  },
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="pay-reconcile-diff-drawer">
      <div
        v-if="activeBatch"
        class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-foreground font-mono font-medium">
            {{ activeBatch.batchNo }}
          </span>
          <Tag :color="resolvePayChannelMeta(activeBatch.channelType).color">
            {{ resolvePayChannelMeta(activeBatch.channelType).label }}
          </Tag>
          <span class="font-mono">{{ activeBatch.merchantCode }}</span>
          <span class="tabular-nums">{{ activeBatch.billDate }}</span>
        </div>
        <div class="flex items-center gap-3 tabular-nums">
          <span>总差异 {{ activeBatch.diffCount }} 笔</span>
          <span class="text-foreground font-medium">
            未决 {{ activeBatch.unresolvedDiffCount }} 笔
          </span>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Select
          v-model:value="filters.diffType"
          allow-clear
          class="w-[140px]"
          :options="
            RECONCILE_DIFF_TYPE_OPTIONS.map((item) => ({
              label: item.label,
              value: item.value,
            }))
          "
          placeholder="差异类型"
          @change="() => loadDiffs(true)"
        />
        <Select
          v-model:value="filters.handleStatus"
          allow-clear
          class="w-[140px]"
          :options="
            RECONCILE_HANDLE_STATUS_OPTIONS.map((item) => ({
              label: item.label,
              value: item.value,
            }))
          "
          placeholder="处置状态"
          @change="() => loadDiffs(true)"
        />
        <Input
          v-model:value="filters.payOrderNo"
          allow-clear
          class="w-[200px] font-mono"
          placeholder="按平台支付单号筛选"
          @press-enter="() => loadDiffs(true)"
        />
        <Button
          html-type="button"
          type="primary"
          variant="outlined"
          @click="() => loadDiffs(true)"
        >
          筛选
        </Button>
        <Button html-type="button" @click="resetFilters">重置</Button>
      </div>

      <Table
        bordered
        :columns="diffColumns"
        :data-source="records"
        :loading="loading"
        :locale="{ emptyText: '当前批次无差异记录' }"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'diffType'">
            <Tag :color="resolveReconcileDiffTypeMeta(record.diffType).color">
              {{ resolveReconcileDiffTypeMeta(record.diffType).label }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'payOrderNo'">
            <div class="flex flex-col font-mono text-xs leading-tight">
              <span class="text-foreground">{{
                record.payOrderNo || '--'
              }}</span>
              <span
                v-if="record.refundNo"
                class="text-muted-foreground text-[11px]"
              >
                退: {{ record.refundNo }}
              </span>
            </div>
          </template>
          <template v-else-if="column.key === 'amounts'">
            <div class="flex flex-col text-xs leading-tight tabular-nums">
              <span>渠: {{ formatMoney(record.channelAmount) }}</span>
              <span class="text-muted-foreground">
                本: {{ formatMoney(record.localAmount) }}
              </span>
            </div>
          </template>
          <template v-else-if="column.key === 'states'">
            <div class="flex flex-col text-xs leading-tight">
              <span>{{ record.channelState || '--' }}</span>
              <span class="text-muted-foreground">{{
                record.localState || '--'
              }}</span>
            </div>
          </template>
          <template v-else-if="column.key === 'handleStatus'">
            <Tag
              :color="
                resolveReconcileHandleStatusMeta(record.handleStatus).color
              "
            >
              {{ resolveReconcileHandleStatusMeta(record.handleStatus).label }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'handleRemark'">
            <span class="text-xs">{{ record.handleRemark || '--' }}</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div
              class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Button
                v-if="canSyncFixReconcileDiff(record as PayReconcileDiffVO)"
                class="px-1"
                :data-testid="`pay-reconcile-diff-sync-fix-btn-${record.id}`"
                html-type="button"
                :loading="syncingDiffId === record.id"
                size="small"
                type="link"
                @click="handleSyncFix(record as PayReconcileDiffVO)"
              >
                实时补账
              </Button>
              <Button
                v-if="record.handleStatus === 'PENDING'"
                class="px-1"
                :data-testid="`pay-reconcile-diff-handle-btn-${record.id}`"
                html-type="button"
                size="small"
                type="link"
                @click="openHandleModal(record as PayReconcileDiffVO)"
              >
                核销处置
              </Button>
              <span
                v-if="record.handleStatus !== 'PENDING'"
                class="text-muted-foreground text-xs"
              >
                已闭环
              </span>
            </div>
          </template>
        </template>
      </Table>

      <div v-if="total > 0" class="flex justify-end">
        <Pagination
          :current="currentPage"
          :page-size="pageSize"
          :page-size-options="['10', '20', '50']"
          show-size-changer
          size="small"
          :total="total"
          @change="handlePageChange"
        />
      </div>
    </div>

    <Modal
      v-model:open="handleModalOpen"
      :destroy-on-hidden="true"
      :footer="null"
      :mask="{ closable: false }"
      title="人工核销对账差异"
      :width="440"
    >
      <div class="flex flex-col gap-3">
        <Alert
          v-if="handleError"
          role="alert"
          show-icon
          :title="handleError"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-1">
          <span class="text-muted-foreground text-xs font-medium">
            关联单号
          </span>
          <span class="text-foreground font-mono text-xs">
            {{ activeDiff?.payOrderNo || activeDiff?.refundNo || '--' }}
          </span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">处置结论</label>
          <RadioGroup
            v-model:value="handleForm.handleStatus"
            button-style="solid"
          >
            <RadioButton value="HANDLED">已处理 (HANDLED)</RadioButton>
            <RadioButton value="IGNORED">忽略差异 (IGNORED)</RadioButton>
          </RadioGroup>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            处置备注 <span class="text-destructive">*</span>
          </label>
          <TextArea
            v-model:value="handleForm.handleRemark"
            data-testid="pay-reconcile-diff-handle-remark-input"
            :maxlength="500"
            placeholder="必填：记录财务核对依据或忽略原因"
            :rows="3"
            show-count
          />
        </div>

        <div class="flex items-center justify-end gap-2 pt-2">
          <Button
            :disabled="handleSubmitting"
            html-type="button"
            @click="handleModalOpen = false"
          >
            取消
          </Button>
          <Button
            data-testid="pay-reconcile-diff-handle-confirm-btn"
            html-type="button"
            :loading="handleSubmitting"
            type="primary"
            @click="submitHandleDiff"
          >
            确认提交核销
          </Button>
        </div>
      </div>
    </Modal>
  </Drawer>
</template>
