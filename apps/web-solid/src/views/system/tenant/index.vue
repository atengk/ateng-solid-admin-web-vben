<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type {
  CreateTenantVO,
  TenantPackageOptionVO,
  TenantQuery,
  TenantVO,
} from '#/api';

import { computed, onActivated, onMounted, ref, watch } from 'vue';

import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Switch, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, getTenantPageApi } from '#/api';

import TenantFormDrawer from './components/tenant-form-drawer.vue';
import TenantInitCredentialModal from './components/tenant-init-credential-modal.vue';
import {
  createTenantColumns,
  createTenantPackageFilterUpdate,
  createTenantSearchSchema,
} from './tenant-config';
import {
  formatTenantQuotaSummary,
  isProtectedPlatformTenant,
  resolveTenantExpireBadge,
  TENANT_PROTECTED_TOOLTIP,
} from './tenant-helper';
import {
  fetchAssignableTenantPackages,
  syncTenantSwitcherOptions,
  useTenantGovernanceAccess,
  useTenantTableActions,
} from './use-tenant-actions';

/**
 * SaaS 多租户管理视图（`/system/tenant`，仅多租户开启且平台默认租户 `'0'` 可操作）：
 * 实现租户分页检索、`0` 号默认租户绝对保护、配额与有效期语义展示、
 * 新建原子初始化一次性凭据弹窗以及顶栏租户切换下拉实时同步。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysTenant' });

const {
  canCreateTenant,
  canDeleteTenant,
  canUpdateTenant,
  hasRowActions,
  isPlatformMultiTenantActive,
  tenantStore,
} = useTenantGovernanceAccess();

const packageOptions = ref<TenantPackageOptionVO[]>([]);
const selectedRows = ref<TenantVO[]>([]);

const deletableSelectedIds = computed<string[]>(() =>
  selectedRows.value
    .filter((item) => !isProtectedPlatformTenant(item))
    .map((item) => item.id),
);

const [TenantDrawer, tenantDrawerApi] = useVbenDrawer({
  connectedComponent: TenantFormDrawer,
});

const [InitCredentialModal, initCredentialModalApi] = useVbenModal({
  connectedComponent: TenantInitCredentialModal,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as TenantVO[] | undefined) ?? [];
}

async function loadPackageOptions(): Promise<void> {
  const list = await fetchAssignableTenantPackages(
    isPlatformMultiTenantActive.value,
  );
  packageOptions.value = list;
  if (list.length > 0) {
    gridApi.formApi.updateSchema(createTenantPackageFilterUpdate(list));
  }
}

const [Grid, gridApi] = useVbenVxeGrid<TenantVO, TenantQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createTenantSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    checkboxConfig: {
      checkMethod: ({ row }: { row: TenantVO }) =>
        !isProtectedPlatformTenant(row),
      reserve: false,
    },
    columns: createTenantColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          if (!isPlatformMultiTenantActive.value) {
            return normalizePageResponse(createPageResult<TenantVO>());
          }
          const page = await getTenantPageApi(
            buildPageQuery(params, formValues) as TenantQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

async function refreshGridAndSwitcher(): Promise<void> {
  clearSelection();
  await gridApi.query();
  await syncTenantSwitcherOptions(tenantStore);
}

const {
  handleBatchDelete,
  handleDeleteSingle,
  handleToggleStatus,
  statusUpdatingId,
} = useTenantTableActions({
  canUpdateTenant,
  clearSelection,
  deletableSelectedIds,
  onMutationSuccess: refreshGridAndSwitcher,
});

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createTenantColumns(visible),
  });
});

watch(isPlatformMultiTenantActive, (active) => {
  clearSelection();
  if (active) {
    void loadPackageOptions();
    void gridApi.query();
  }
});

let hasActivatedOnce = false;
onMounted(() => {
  void loadPackageOptions();
});
onActivated(() => {
  if (!hasActivatedOnce) {
    hasActivatedOnce = true;
    return;
  }
  if (isPlatformMultiTenantActive.value) {
    void loadPackageOptions();
    void gridApi.query();
  }
});

function openTenantDrawer(mode: 'create' | 'edit', row?: TenantVO): void {
  if (mode === 'create' && !canCreateTenant.value) {
    return;
  }
  if (mode === 'edit' && (!canUpdateTenant.value || !row)) {
    return;
  }
  tenantDrawerApi
    .setData({
      mode,
      packageOptions: packageOptions.value,
      tenantId: row?.id,
    })
    .open();
}

async function handleTenantCreated(payload: CreateTenantVO): Promise<void> {
  initCredentialModalApi.setData(payload).open();
  await refreshGridAndSwitcher();
}
</script>

<template>
  <Page auto-content-height>
    <div class="flex h-full flex-col gap-3" data-testid="sys-tenant-page">
      <Alert
        v-if="!isPlatformMultiTenantActive"
        data-testid="tenant-platform-guard"
        show-icon
        title="当前未开启多租户模式或未处于平台默认租户视角，多租户治理入口已自动收起"
        type="warning"
        variant="outlined"
      />

      <Grid class="min-h-0 flex-1">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canCreateTenant"
              data-testid="tenant-add-btn"
              type="primary"
              @click="openTenantDrawer('create')"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增租户
            </Button>

            <Button
              v-if="canDeleteTenant"
              danger
              data-testid="tenant-batch-delete-btn"
              :disabled="deletableSelectedIds.length === 0"
              @click="handleBatchDelete"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
              批量删除{{
                deletableSelectedIds.length > 0
                  ? ` (${deletableSelectedIds.length})`
                  : ''
              }}
            </Button>
          </div>
        </template>

        <template #id="{ row }">
          <span class="font-mono text-muted-foreground">{{ row.id }}</span>
        </template>

        <template #tenantCode="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span class="font-mono text-foreground">{{ row.tenantCode }}</span>
            <Tag v-if="isProtectedPlatformTenant(row)" color="processing">
              平台默认
            </Tag>
          </span>
        </template>

        <template #packageName="{ row }">
          <Tag v-if="isProtectedPlatformTenant(row)" color="default">
            平台全量免限
          </Tag>
          <span v-else class="inline-flex items-center gap-1.5">
            <span>{{ row.packageName?.trim() || '--' }}</span>
            <Tag v-if="row.packageDisabled" color="warning">已停用</Tag>
          </span>
        </template>

        <template #accountCount="{ row }">
          <span class="inline-flex items-center gap-1 tabular-nums">
            <span
              :class="
                formatTenantQuotaSummary(row.usedAccountCount, row.accountCount)
                  .full
                  ? 'font-medium text-warning'
                  : ''
              "
            >
              {{
                formatTenantQuotaSummary(row.usedAccountCount, row.accountCount)
                  .text
              }}
            </span>
            <Tag
              v-if="
                formatTenantQuotaSummary(row.usedAccountCount, row.accountCount)
                  .full
              "
              color="warning"
            >
              已满额
            </Tag>
          </span>
        </template>

        <template #expireTime="{ row }">
          <span
            v-if="resolveTenantExpireBadge(row).isPermanent"
            class="text-muted-foreground"
          >
            {{ resolveTenantExpireBadge(row).text }}
          </span>
          <span v-else class="inline-flex items-center gap-1.5 tabular-nums">
            <span>{{ resolveTenantExpireBadge(row).text }}</span>
            <Tag
              v-if="resolveTenantExpireBadge(row).label"
              :color="resolveTenantExpireBadge(row).color"
            >
              {{ resolveTenantExpireBadge(row).label }}
            </Tag>
          </span>
        </template>

        <template #status="{ row }">
          <Tooltip
            :title="
              isProtectedPlatformTenant(row)
                ? TENANT_PROTECTED_TOOLTIP
                : undefined
            "
          >
            <Switch
              :checked="row.status === 0"
              :data-testid="`tenant-status-switch-${row.id}`"
              :disabled="!canUpdateTenant || isProtectedPlatformTenant(row)"
              :loading="statusUpdatingId === row.id"
              checked-children="启用"
              un-checked-children="停用"
              @change="handleToggleStatus(row)"
            />
          </Tooltip>
        </template>

        <template #createTime="{ row }">
          <span class="tabular-nums">{{ row.createTime || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <Button
              v-if="canUpdateTenant"
              :data-testid="`tenant-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openTenantDrawer('edit', row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:edit" />
              </template>
              编辑
            </Button>

            <Tooltip
              :title="
                isProtectedPlatformTenant(row)
                  ? TENANT_PROTECTED_TOOLTIP
                  : undefined
              "
            >
              <Button
                v-if="canDeleteTenant"
                danger
                :data-testid="`tenant-delete-btn-${row.id}`"
                :disabled="isProtectedPlatformTenant(row)"
                size="small"
                type="link"
                @click="handleDeleteSingle(row)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:delete" />
                </template>
                删除
              </Button>
            </Tooltip>
          </div>
        </template>
      </Grid>

      <TenantDrawer
        @created="handleTenantCreated"
        @saved="refreshGridAndSwitcher"
      />
      <InitCredentialModal />
    </div>
  </Page>
</template>
