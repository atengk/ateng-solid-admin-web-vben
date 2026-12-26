<script lang="ts" setup>
import type {
  MallProductPageItemVO,
  MallProductPageQuery,
  MallSaleStatus,
} from '../../api/mall';
import type { MallFlatCategoryOption } from '../../mall-helper';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, onMounted, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Image, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  deleteMallProductApi,
  getMallCategoryTreeApi,
  getMallProductPageApi,
  updateMallProductStatusApi,
} from '../../api/mall';
import MallProductFormDrawer from '../../components/mall-product-form-drawer.vue';
import MallSkuStockModal from '../../components/mall-sku-stock-modal.vue';
import {
  createMallProductColumns,
  createMallProductSearchSchema,
} from '../../mall-config';
import {
  flattenCategoryOptions,
  formatMallPriceRange,
  isProductDeleteBlockedError,
  isProductOnSaleInvalidError,
  MALL_PERMS,
  normalizeMallProductSearchQuery,
  PRODUCT_DELETE_BLOCKED_ALERT,
  PRODUCT_ON_SALE_INVALID_ALERT,
  resolveSaleStatusMeta,
} from '../../mall-helper';

/**
 * VBen 后台商品管理页（ext/mall/products/index · 菜单 67300）：
 * 聚合商品 SPU/SKU 编辑抽屉与快捷调库存弹窗；上下架触发 128012 或删除触发 128011 时弹出语义化引导提示。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'ExtMallProducts' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('mall') &&
    hasAccessByCodes([MALL_PERMS.PRODUCT_LIST]),
);
const canCreate = computed(() => hasAccessByCodes([MALL_PERMS.PRODUCT_CREATE]));
const canUpdate = computed(() => hasAccessByCodes([MALL_PERMS.PRODUCT_UPDATE]));
const canToggleStatus = computed(() =>
  hasAccessByCodes([MALL_PERMS.PRODUCT_STATUS]),
);
const canAdjustStock = computed(() =>
  hasAccessByCodes([MALL_PERMS.PRODUCT_STOCK]),
);
const canDelete = computed(() => hasAccessByCodes([MALL_PERMS.PRODUCT_DELETE]));

const categoryOptions = ref<MallFlatCategoryOption[]>([]);
const statusUpdatingId = ref('');

const formDrawerOpen = ref(false);
const formDrawerMode = ref<'create' | 'edit'>('create');
const activeProductId = ref<string | undefined>(undefined);

const stockModalOpen = ref(false);
const stockProductId = ref<string | undefined>(undefined);

const [Grid, gridApi] = useVbenVxeGrid<
  MallProductPageItemVO,
  MallProductPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createMallProductSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMallProductColumns(),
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
          const filters = normalizeMallProductSearchQuery(formValues);
          const query = buildPageQuery(params, filters);
          const page = await getMallProductPageApi(
            query as MallProductPageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

async function loadCategoryOptions(): Promise<void> {
  if (!extensionReady.value) {
    return;
  }
  try {
    const tree = await getMallCategoryTreeApi();
    const flattened = flattenCategoryOptions(tree);
    categoryOptions.value = flattened;
    gridApi.formApi?.updateSchema?.([
      {
        componentProps: {
          allowClear: true,
          filterOption: true,
          optionFilterProp: 'label',
          options: flattened.map((item) => ({
            label: item.label,
            value: item.id,
          })),
          placeholder: '全部分类',
          showSearch: true,
        },
        fieldName: 'categoryId',
      },
    ]);
  } catch {
    categoryOptions.value = [];
  }
}

let shouldRefreshOnActivate = false;
onMounted(() => {
  void loadCategoryOptions();
});
onDeactivated(() => {
  shouldRefreshOnActivate = true;
});
onActivated(() => {
  if (!shouldRefreshOnActivate) {
    return;
  }
  shouldRefreshOnActivate = false;
  if (extensionReady.value) {
    void loadCategoryOptions().then(() => gridApi.query());
  }
});

function openCreateDrawer(): void {
  formDrawerMode.value = 'create';
  activeProductId.value = undefined;
  formDrawerOpen.value = true;
}

function openEditDrawer(row: MallProductPageItemVO): void {
  formDrawerMode.value = 'edit';
  activeProductId.value = row.id;
  formDrawerOpen.value = true;
}

function openStockModal(row: MallProductPageItemVO): void {
  stockProductId.value = row.id;
  stockModalOpen.value = true;
}

async function handleToggleSaleStatus(
  row: MallProductPageItemVO,
  nextOnSale: boolean,
): Promise<void> {
  if (!canToggleStatus.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: MallSaleStatus = nextOnSale ? 'ON_SALE' : 'OFF_SALE';
  if (row.saleStatus === nextStatus) {
    return;
  }
  statusUpdatingId.value = row.id;
  try {
    await updateMallProductStatusApi(row.id, nextStatus);
    row.saleStatus = nextStatus;
    message.success(
      nextOnSale
        ? `已上架商品【${row.spuName}】`
        : `已下架商品【${row.spuName}】`,
    );
    await gridApi.query();
  } catch (error) {
    if (isProductOnSaleInvalidError(error)) {
      Modal.warning({
        content: PRODUCT_ON_SALE_INVALID_ALERT,
        okText: '我知道了',
        title: '无法上架商品',
      });
      return;
    }
    message.error(
      resolveContextualErrorMessage(error, '切换商品上下架状态失败，请重试'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleDelete(row: MallProductPageItemVO): void {
  if (!canDelete.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除商品【${row.spuName}】吗？上架中或存在在途订单/售后单的商品无法删除。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMallProductApi(row.id);
        message.success(`已删除商品【${row.spuName}】`);
        await gridApi.query();
      } catch (error) {
        if (isProductDeleteBlockedError(error)) {
          Modal.warning({
            content: PRODUCT_DELETE_BLOCKED_ALERT,
            okText: '我知道了',
            title: '禁止删除商品',
          });
          return;
        }
        message.error(
          resolveContextualErrorMessage(error, '删除商品失败，请稍后重试'),
        );
      }
    },
    title: '删除商品确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-mall-products-page"
    >
      <Grid data-testid="mall-products-table">
        <template #toolbar-actions>
          <Button
            v-if="canCreate"
            data-testid="mall-product-add-btn"
            html-type="button"
            type="primary"
            @click="openCreateDrawer"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新增商品
          </Button>
        </template>

        <template #spuName="{ row }">
          <div class="flex items-center gap-2">
            <Image
              v-if="row.coverUrl"
              :alt="row.spuName"
              :height="40"
              preview
              :src="row.coverUrl"
              :width="40"
            />
            <div class="flex min-w-0 flex-col leading-tight">
              <span class="text-foreground truncate font-medium">
                {{ row.spuName }}
              </span>
              <span class="text-muted-foreground font-mono text-[11px]">
                {{ row.spuCode }}
              </span>
            </div>
          </div>
        </template>

        <template #specMode="{ row }">
          <Tag :color="row.specMode === 'MULTI' ? 'blue' : 'default'">
            {{ row.specMode === 'MULTI' ? '多规格' : '单规格' }}
          </Tag>
        </template>

        <template #priceRange="{ row }">
          <span class="text-foreground font-medium tabular-nums">
            {{ formatMallPriceRange(row.minPrice, row.maxPrice) }}
          </span>
        </template>

        <template #totalStock="{ row }">
          <span class="tabular-nums">{{ row.totalStock }}</span>
        </template>

        <template #salesCount="{ row }">
          <span class="text-muted-foreground tabular-nums">
            {{ row.salesCount }}
          </span>
        </template>

        <template #isRecommended="{ row }">
          <Tag :color="row.isRecommended === 1 ? 'processing' : 'default'">
            {{ row.isRecommended === 1 ? '推荐' : '常规' }}
          </Tag>
        </template>

        <template #saleStatus="{ row }">
          <div class="flex items-center justify-center gap-1">
            <Switch
              :aria-label="`切换商品 ${row.spuName} 上下架（${resolveSaleStatusMeta(row.saleStatus).label}）`"
              :checked="row.saleStatus === 'ON_SALE'"
              checked-children="上架"
              :data-testid="`mall-product-status-switch-${row.id}`"
              :disabled="!canToggleStatus || statusUpdatingId === row.id"
              :loading="statusUpdatingId === row.id"
              size="small"
              un-checked-children="下架"
              @change="(val) => handleToggleSaleStatus(row, Boolean(val))"
            />
          </div>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canUpdate"
              :data-testid="`mall-product-edit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canAdjustStock"
              :data-testid="`mall-product-stock-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openStockModal(row)"
            >
              调库存
            </Button>
            <Button
              v-if="canDelete"
              danger
              :data-testid="`mall-product-delete-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="handleDelete(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <MallProductFormDrawer
        v-model:open="formDrawerOpen"
        :category-options="categoryOptions"
        :mode="formDrawerMode"
        :product-id="activeProductId"
        @saved="gridApi.query()"
      />

      <MallSkuStockModal
        v-model:open="stockModalOpen"
        :product-id="stockProductId"
        @adjusted="gridApi.query()"
      />
    </section>
  </Page>
</template>
