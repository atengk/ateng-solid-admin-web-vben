<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { CommonStatus, TenantPackageQuery, TenantPackageVO } from '#/api';

import { computed, onActivated, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import {
  createPageResult,
  DEFAULT_TENANT_ID,
  deleteTenantPackagesApi,
  getTenantPackagePageApi,
  updateTenantPackageStatusApi,
} from '#/api';
import { useAuthSessionStore, useTenantStore } from '#/store';

import PackageFormDrawer from './components/package-form-drawer.vue';
import {
  createPackageColumns,
  createPackageSearchSchema,
} from './tenant-package-config';

/**
 * 租户套餐管理视图（`/system/tenant-package`，仅多租户开启且平台默认租户 `'0'` 可操作）：
 * 实现套餐分页检索、排除平台专属菜单分配抽屉、缩减权限影响范围预览裁剪及引用保护删除。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysTenantPackage' });

const { hasAccessByCodes } = useAccess();
const authSessionStore = useAuthSessionStore();
const tenantStore = useTenantStore();

const isPlatformMultiTenantActive = computed<boolean>(
  () =>
    authSessionStore.tenantEnabled &&
    tenantStore.activeTenantId === DEFAULT_TENANT_ID,
);

const canCreatePackage = computed<boolean>(
  () =>
    isPlatformMultiTenantActive.value &&
    hasAccessByCodes(['system:tenant-package:create']),
);
const canUpdatePackage = computed<boolean>(
  () =>
    isPlatformMultiTenantActive.value &&
    hasAccessByCodes(['system:tenant-package:update']),
);
const canDeletePackage = computed<boolean>(
  () =>
    isPlatformMultiTenantActive.value &&
    hasAccessByCodes(['system:tenant-package:delete']),
);
const hasRowActions = computed<boolean>(
  () => canUpdatePackage.value || canDeletePackage.value,
);

const selectedRows = ref<TenantPackageVO[]>([]);
const statusUpdatingId = ref('');

const [PackageDrawer, packageDrawerApi] = useVbenDrawer({
  connectedComponent: PackageFormDrawer,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as TenantPackageVO[] | undefined) ??
    [];
}

const [Grid, gridApi] = useVbenVxeGrid<TenantPackageVO, TenantPackageQuery>({
  formOptions: {
    collapsed: false,
    schema: createPackageSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    checkboxConfig: {
      reserve: false,
    },
    columns: createPackageColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          if (!isPlatformMultiTenantActive.value) {
            return normalizePageResponse(createPageResult<TenantPackageVO>());
          }
          const query = buildPageQuery(params, formValues);
          const page = await getTenantPackagePageApi(
            query as TenantPackageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createPackageColumns(visible),
  });
});

watch(isPlatformMultiTenantActive, (active) => {
  clearSelection();
  if (active) {
    void gridApi.query();
  }
});

let hasActivatedOnce = false;
onActivated(() => {
  if (!hasActivatedOnce) {
    hasActivatedOnce = true;
    return;
  }
  clearSelection();
  if (isPlatformMultiTenantActive.value) {
    void gridApi.query();
  }
});

async function refreshAfterMutation(): Promise<void> {
  clearSelection();
  await gridApi.query();
}

function openCreateDrawer(): void {
  if (!canCreatePackage.value) {
    return;
  }
  packageDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: TenantPackageVO): void {
  if (!canUpdatePackage.value) {
    return;
  }
  packageDrawerApi.setData({ mode: 'edit', packageId: row.id }).open();
}

function handleToggleStatus(row: TenantPackageVO): void {
  if (!canUpdatePackage.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';
  const content =
    nextStatus === 1
      ? `确认停用套餐【${row.packageName}】吗？停用不影响已绑定存量租户继续运行，仅禁止后续新建或变更租户时新选。`
      : `确认启用套餐【${row.packageName}】吗？`;

  Modal.confirm({
    cancelText: '取消',
    content,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateTenantPackageStatusApi(row.id, nextStatus);
        message.success(`已${actionText}租户套餐【${row.packageName}】`);
        await refreshAfterMutation();
      } catch {
        // 全局拦截器已完成异常提示
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: `${actionText}确认`,
  });
}

function confirmAndDelete(
  targetIds: readonly string[] | string,
  content: string,
  successText: string,
): void {
  Modal.confirm({
    cancelText: '取消',
    content,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteTenantPackagesApi(targetIds);
        message.success(successText);
        await refreshAfterMutation();
      } catch {
        // 全局拦截器已完成关联绑定提示
      }
    },
    title: '删除确认',
  });
}

function handleDeleteSingle(row: TenantPackageVO): void {
  confirmAndDelete(
    row.id,
    `确认删除租户套餐【${row.packageName}】吗？若仍被租户绑定将拦截删除。`,
    `已删除租户套餐【${row.packageName}】`,
  );
}

function handleBatchDelete(): void {
  const targetIds = selectedRows.value.map((item) => item.id);
  if (targetIds.length === 0) {
    return;
  }
  confirmAndDelete(
    targetIds,
    `确认批量删除已选中的 ${targetIds.length} 个租户套餐吗？`,
    `已删除选中的 ${targetIds.length} 个租户套餐`,
  );
}
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full flex-col gap-3"
      data-testid="sys-tenant-package-page"
    >
      <Alert
        v-if="!isPlatformMultiTenantActive"
        data-testid="pkg-platform-guard"
        show-icon
        title="当前未开启多租户模式或未处于平台默认租户视角，租户套餐治理已自动禁用"
        type="warning"
        variant="outlined"
      />

      <Grid class="min-h-0 flex-1">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canCreatePackage"
              data-testid="pkg-add-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增套餐
            </Button>

            <Button
              v-if="canDeletePackage"
              danger
              data-testid="pkg-batch-delete-btn"
              :disabled="selectedRows.length === 0"
              @click="handleBatchDelete"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
              批量删除{{
                selectedRows.length > 0 ? ` (${selectedRows.length})` : ''
              }}
            </Button>
          </div>
        </template>

        <template #menuCount="{ row }">
          <span class="font-mono tabular-nums">{{ row.menuCount }}</span>
        </template>

        <template #tenantCount="{ row }">
          <Tag
            v-if="row.tenantCount > 0"
            class="tabular-nums"
            color="processing"
          >
            {{ row.tenantCount }} 个租户
          </Tag>
          <span v-else class="font-mono text-muted-foreground">0</span>
        </template>

        <template #status="{ row }">
          <Switch
            :checked="row.status === 0"
            :data-testid="`pkg-status-switch-${row.id}`"
            :disabled="!canUpdatePackage"
            :loading="statusUpdatingId === row.id"
            checked-children="启用"
            un-checked-children="停用"
            @change="handleToggleStatus(row)"
          />
        </template>

        <template #remark="{ row }">
          <span class="text-muted-foreground">{{
            row.remark?.trim() || '--'
          }}</span>
        </template>

        <template #createTime="{ row }">
          <span class="tabular-nums">{{ row.createTime || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <Button
              v-if="canUpdatePackage"
              :data-testid="`pkg-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:edit" />
              </template>
              编辑
            </Button>

            <Button
              v-if="canDeletePackage"
              danger
              :data-testid="`pkg-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleDeleteSingle(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:delete" />
              </template>
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <PackageDrawer @saved="refreshAfterMutation" />
    </div>
  </Page>
</template>
