<script lang="ts" setup>
import type {
  MallOrderAdminPageItemVO,
  MallOrderAdminPageQuery,
} from '../../api/mall';
import type { MallOrderShipTarget } from '../../components/mall-order-ship-modal.vue';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { Button, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { useAuthStore } from '#/store';

import { getMallOrderPageApi } from '../../api/mall';
import MallOrderDetailDrawer from '../../components/mall-order-detail-drawer.vue';
import MallOrderShipModal from '../../components/mall-order-ship-modal.vue';
import {
  createMallOrderColumns,
  createMallOrderSearchSchema,
} from '../../mall-config';
import {
  formatMallAmount,
  formatMallReceiverPhoneDisplay,
  MALL_EXACT_PHONE_HINT,
  MALL_PERMS,
  normalizeMallOrderSearchQuery,
  resolveOrderAfterSaleMeta,
  resolveOrderStatusMeta,
} from '../../mall-helper';

/**
 * VBen 后台商城订单履约台账页（ext/mall/orders/index · 菜单 67400）：
 * 收货手机号仅支持完整 11 位精确查询并列表脱敏展示，高亮迟到支付异常（payAnomaly === 1），
 * 严格区分 PENDING_SHIP（无在途售后）发货与 SHIPPED 修正物流动作。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'ExtMallOrders' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('mall') && hasAccessByCodes([MALL_PERMS.ORDER_LIST]),
);
const canQueryDetail = computed(() =>
  hasAccessByCodes([MALL_PERMS.ORDER_QUERY]),
);
const canShip = computed(() => hasAccessByCodes([MALL_PERMS.ORDER_SHIP]));

const detailDrawerOpen = ref(false);
const activeOrderId = ref<string | undefined>(undefined);

const shipModalOpen = ref(false);
const shipModalMode = ref<'logistics' | 'ship'>('ship');
const activeShipTarget = ref<MallOrderShipTarget | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<
  MallOrderAdminPageItemVO,
  MallOrderAdminPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createMallOrderSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMallOrderColumns(),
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
          const filters = normalizeMallOrderSearchQuery(formValues);
          const query = buildPageQuery(params, filters);
          const page = await getMallOrderPageApi(
            query as MallOrderAdminPageQuery,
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

function openDetailDrawer(row: MallOrderAdminPageItemVO): void {
  activeOrderId.value = row.id;
  detailDrawerOpen.value = true;
}

function openShipModal(
  row: MallOrderAdminPageItemVO,
  mode: 'logistics' | 'ship',
): void {
  shipModalMode.value = mode;
  activeShipTarget.value = {
    id: row.id,
    orderNo: row.orderNo,
    shipCompany: row.shipCompany,
    shipNo: row.shipNo,
  };
  shipModalOpen.value = true;
}

function canShipRow(row: MallOrderAdminPageItemVO): boolean {
  return (
    canShip.value &&
    row.status === 'PENDING_SHIP' &&
    row.afterSaleStatus === 'NONE'
  );
}

function canFixLogisticsRow(row: MallOrderAdminPageItemVO): boolean {
  return canShip.value && row.status === 'SHIPPED';
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-mall-orders-page"
    >
      <Grid data-testid="mall-orders-table">
        <template #toolbar-actions>
          <span
            class="text-muted-foreground text-xs"
            data-testid="mall-orders-phone-hint"
          >
            {{ MALL_EXACT_PHONE_HINT }}
          </span>
        </template>

        <template #orderNo="{ row }">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-foreground font-mono text-xs font-medium">
              {{ row.orderNo }}
            </span>
            <Tag
              v-if="row.payAnomaly === 1"
              color="error"
              :data-testid="`mall-order-anomaly-badge-${row.id}`"
            >
              迟到支付异常
            </Tag>
          </div>
        </template>

        <template #firstItemName="{ row }">
          <div class="flex flex-col leading-tight">
            <span class="text-foreground truncate text-xs">
              {{ row.firstItemName || '--' }}
            </span>
            <span class="text-muted-foreground text-[11px] tabular-nums">
              共 {{ row.itemCount }} 件
            </span>
          </div>
        </template>

        <template #payAmount="{ row }">
          <span class="text-foreground font-medium tabular-nums">
            {{ formatMallAmount(row.payAmount) }}
          </span>
        </template>

        <template #receiverPhone="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ formatMallReceiverPhoneDisplay(row.receiverPhone) }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveOrderStatusMeta(row.status).color">
            {{ resolveOrderStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #afterSaleStatus="{ row }">
          <Tag :color="resolveOrderAfterSaleMeta(row.afterSaleStatus).color">
            {{ resolveOrderAfterSaleMeta(row.afterSaleStatus).label }}
          </Tag>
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
              :data-testid="`mall-order-detail-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="canShipRow(row)"
              :data-testid="`mall-order-ship-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openShipModal(row, 'ship')"
            >
              发货
            </Button>
            <Button
              v-else-if="canFixLogisticsRow(row)"
              :data-testid="`mall-order-logistics-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openShipModal(row, 'logistics')"
            >
              修正物流
            </Button>
          </div>
        </template>
      </Grid>

      <MallOrderDetailDrawer
        v-model:open="detailDrawerOpen"
        :order-id="activeOrderId"
        @updated="gridApi.query()"
      />

      <MallOrderShipModal
        v-model:open="shipModalOpen"
        :mode="shipModalMode"
        :order="activeShipTarget"
        @saved="gridApi.query()"
      />
    </section>
  </Page>
</template>
