<script lang="ts" setup>
import type {
  MallAfterSaleAdminPageItemVO,
  MallAfterSaleAdminPageQuery,
} from '../../api/mall';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  confirmMallAfterSaleReceiveApi,
  getMallAfterSalePageApi,
  syncMallAfterSaleRefundApi,
} from '../../api/mall';
import MallAfterSaleDetailDrawer from '../../components/mall-after-sale-detail-drawer.vue';
import {
  createMallAfterSaleColumns,
  createMallAfterSaleSearchSchema,
} from '../../mall-config';
import {
  formatMallAmount,
  MALL_PERMS,
  normalizeMallAfterSaleSearchQuery,
  resolveAfterSaleStatusMeta,
  resolveAfterSaleTypeMeta,
} from '../../mall-helper';

/**
 * VBen 后台售后退款台账页（ext/mall/after-sales/index · 菜单 67500）：
 * 高亮展示退款失败原因标记，并按状态与权限动态暴露审核、确认收货退款与同步退款入口。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'ExtMallAfterSales' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('mall') &&
    hasAccessByCodes([MALL_PERMS.AFTER_SALE_LIST]),
);
const canQueryDetail = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_QUERY]),
);
const canAudit = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_AUDIT]),
);
const canConfirmReceive = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_CONFIRM_RECEIVE]),
);
const canSyncRefund = computed(() =>
  hasAccessByCodes([MALL_PERMS.AFTER_SALE_SYNC_REFUND]),
);

const detailDrawerOpen = ref(false);
const activeAfterSaleId = ref<string | undefined>(undefined);
const actioningId = ref('');

const [Grid, gridApi] = useVbenVxeGrid<
  MallAfterSaleAdminPageItemVO,
  MallAfterSaleAdminPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createMallAfterSaleSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMallAfterSaleColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!extensionReady.value) {
            return normalizePageResponse(createPageResult([], 0));
          }
          const filters = normalizeMallAfterSaleSearchQuery(formValues);
          const query = buildPageQuery(params, filters);
          const page = await getMallAfterSalePageApi(
            query as MallAfterSaleAdminPageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

let shouldRefreshOnActivate = false;
onDeactivated(() => {
  shouldRefreshOnActivate = true;
});
onActivated(() => {
  if (!shouldRefreshOnActivate) {
    return;
  }
  shouldRefreshOnActivate = false;
  if (extensionReady.value) {
    void gridApi.query();
  }
});

function openDetailDrawer(row: MallAfterSaleAdminPageItemVO): void {
  activeAfterSaleId.value = row.id;
  detailDrawerOpen.value = true;
}

function handleConfirmReceive(row: MallAfterSaleAdminPageItemVO): void {
  if (!canConfirmReceive.value || actioningId.value === row.id) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认已收到退货（售后单 ${row.afterSaleNo}）并立即发起原路退款吗？退款成功后系统不会自动回补商品库存。`,
    okText: '确认收货退款',
    onOk: async () => {
      actioningId.value = row.id;
      try {
        await confirmMallAfterSaleReceiveApi(row.id);
        message.success(`售后单【${row.afterSaleNo}】已确认收货并发起退款`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '确认收货退款失败，请稍后重试'),
        );
      } finally {
        actioningId.value = '';
      }
    },
    title: '确认收货并发起退款',
  });
}

async function handleSyncRefund(
  row: MallAfterSaleAdminPageItemVO,
): Promise<void> {
  if (!canSyncRefund.value || actioningId.value === row.id) {
    return;
  }
  actioningId.value = row.id;
  try {
    await syncMallAfterSaleRefundApi(row.id);
    message.success(`已同步售后单【${row.afterSaleNo}】最新退款状态`);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '同步退款状态失败，请稍后重试'),
    );
  } finally {
    actioningId.value = '';
  }
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-mall-after-sales-page"
    >
      <Grid data-testid="mall-after-sales-table">
        <template #toolbar-actions>
          <span
            class="text-muted-foreground text-xs"
            data-testid="mall-after-sales-hint"
          >
            退货退款确认收货后不会自动回补库存；退款失败单支持再次触发原路退款
          </span>
        </template>

        <template #afterSaleNo="{ row }">
          <span class="text-foreground font-mono text-xs font-medium">
            {{ row.afterSaleNo }}
          </span>
        </template>

        <template #orderNo="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.orderNo }}
          </span>
        </template>

        <template #afterSaleType="{ row }">
          <Tag :color="resolveAfterSaleTypeMeta(row.afterSaleType).color">
            {{ resolveAfterSaleTypeMeta(row.afterSaleType).label }}
          </Tag>
        </template>

        <template #refundAmount="{ row }">
          <span class="text-foreground font-medium tabular-nums">
            {{ formatMallAmount(row.refundAmount) }}
          </span>
        </template>

        <template #status="{ row }">
          <div class="flex flex-wrap items-center justify-center gap-1">
            <Tag :color="resolveAfterSaleStatusMeta(row.status).color">
              {{ resolveAfterSaleStatusMeta(row.status).label }}
            </Tag>
            <Tag
              v-if="row.refundFailReason"
              color="error"
              :data-testid="`mall-after-sale-fail-badge-${row.id}`"
            >
              退款失败
            </Tag>
          </div>
        </template>

        <template #retrySeq="{ row }">
          <span class="font-mono text-xs tabular-nums">
            {{ row.retrySeq }}
          </span>
        </template>

        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canQueryDetail"
              :data-testid="`mall-after-sale-detail-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="row.status === 'APPLIED' && canAudit && canQueryDetail"
              :data-testid="`mall-after-sale-audit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              审核
            </Button>
            <Button
              v-if="
                row.status === 'APPROVED' &&
                row.afterSaleType === 'RETURN_REFUND' &&
                canConfirmReceive
              "
              :data-testid="`mall-after-sale-confirm-btn-${row.id}`"
              html-type="button"
              :loading="actioningId === row.id"
              size="small"
              type="link"
              @click="handleConfirmReceive(row)"
            >
              确认收货退款
            </Button>
            <Button
              v-if="row.status === 'REFUNDING' && canSyncRefund"
              :data-testid="`mall-after-sale-sync-btn-${row.id}`"
              html-type="button"
              :loading="actioningId === row.id"
              size="small"
              type="link"
              @click="handleSyncRefund(row)"
            >
              同步退款
            </Button>
          </div>
        </template>
      </Grid>

      <MallAfterSaleDetailDrawer
        v-model:open="detailDrawerOpen"
        :after-sale-id="activeAfterSaleId"
        @updated="gridApi.query()"
      />
    </section>
  </Page>
</template>
