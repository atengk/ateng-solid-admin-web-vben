<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { CommonStatus, RoleQuery, RoleVO } from '#/api';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { deleteRolesApi, getRolePageApi, updateRoleStatusApi } from '#/api';
import { preloadDicts } from '#/utils';

import RoleDataScopeModal from './components/role-data-scope-modal.vue';
import RoleFormDrawer from './components/role-form-drawer.vue';
import { createRoleColumns, createRoleSearchSchema } from './role-config';
import { isProtectedRole, ROLE_PROTECTED_TOOLTIP } from './role-helper';

/**
 * 角色管理视图（`/system/role`）：
 * 基于 `useVbenVxeGrid`、`useVbenDrawer` 与 `useVbenModal` 实现角色分页检索、
 * `super_admin` 内置保护、菜单权限树半选回显分配以及 5 级 `@DataScope` 数据范围授权。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysRole' });

const { hasAccessByCodes } = useAccess();

const canCreateRole = computed(() => hasAccessByCodes(['system:role:create']));
const canUpdateRole = computed(() => hasAccessByCodes(['system:role:update']));
const canDeleteRole = computed(() => hasAccessByCodes(['system:role:delete']));
const hasRowActions = computed(
  () => canUpdateRole.value || canDeleteRole.value,
);

const selectedRows = ref<RoleVO[]>([]);
const statusUpdatingId = ref('');
const deletableSelectedIds = computed(() =>
  selectedRows.value
    .filter((item) => !isProtectedRole(item))
    .map((item) => item.id),
);

const [RoleDrawer, roleDrawerApi] = useVbenDrawer({
  connectedComponent: RoleFormDrawer,
});

const [RoleDataScope, roleDataScopeApi] = useVbenModal({
  connectedComponent: RoleDataScopeModal,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as RoleVO[] | undefined) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<RoleVO, RoleQuery>({
  formOptions: {
    collapsed: false,
    schema: createRoleSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    checkboxConfig: {
      checkMethod: ({ row }: { row: RoleVO }) => !isProtectedRole(row),
      reserve: false,
    },
    columns: createRoleColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const query = buildPageQuery(params, formValues);
          const [page] = await Promise.all([
            getRolePageApi(query as RoleQuery),
            preloadDicts(['dataScopeType']),
          ]);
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

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createRoleColumns(visible),
  });
});

async function refreshAfterMutation(): Promise<void> {
  clearSelection();
  await gridApi.query();
}

function openCreateDrawer(): void {
  roleDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: RoleVO): void {
  if (isProtectedRole(row)) {
    return;
  }
  roleDrawerApi.setData({ mode: 'edit', roleId: row.id }).open();
}

function openDataScopeModal(row: RoleVO): void {
  if (isProtectedRole(row)) {
    return;
  }
  roleDataScopeApi.setData({ roleId: row.id }).open();
}

function handleToggleStatus(row: RoleVO): void {
  if (
    !canUpdateRole.value ||
    isProtectedRole(row) ||
    statusUpdatingId.value === row.id
  ) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}角色【${row.roleName}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateRoleStatusApi(row.id, nextStatus);
        message.success(`已${actionText}角色【${row.roleName}】`);
        await refreshAfterMutation();
      } catch {
        // 全局拦截器已消费异常提示
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: '操作确认',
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
        await deleteRolesApi(targetIds);
        message.success(successText);
        await refreshAfterMutation();
      } catch {
        // 全局拦截器已完成关联占用提示
      }
    },
    title: '删除确认',
  });
}

function handleDeleteSingle(row: RoleVO): void {
  if (isProtectedRole(row)) {
    return;
  }
  confirmAndDelete(
    row.id,
    `确认删除角色【${row.roleName}】（编码：${row.roleKey}）吗？`,
    `已删除角色【${row.roleName}】`,
  );
}

function handleBatchDelete(): void {
  if (deletableSelectedIds.value.length === 0) {
    return;
  }
  const count = deletableSelectedIds.value.length;
  confirmAndDelete(
    deletableSelectedIds.value,
    `确认批量删除已选中的 ${count} 个角色吗？`,
    `已删除选中的 ${count} 个角色`,
  );
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-role-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canCreateRole"
              data-testid="role-add-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增角色
            </Button>

            <Button
              v-if="canDeleteRole"
              danger
              data-testid="role-batch-delete-btn"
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

        <template #roleKey="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span class="font-mono text-foreground">{{ row.roleKey }}</span>
            <Tag
              v-if="isProtectedRole(row)"
              :data-testid="`role-builtin-badge-${row.id}`"
              color="processing"
            >
              平台内置
            </Tag>
          </span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #status="{ row }">
          <Tooltip
            :title="isProtectedRole(row) ? ROLE_PROTECTED_TOOLTIP : undefined"
          >
            <Switch
              :checked="row.status === 0"
              :data-testid="`role-status-switch-${row.id}`"
              :disabled="!canUpdateRole || isProtectedRole(row)"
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
          <Tooltip
            :title="isProtectedRole(row) ? ROLE_PROTECTED_TOOLTIP : undefined"
          >
            <div class="inline-flex items-center justify-center gap-1">
              <Button
                v-if="canUpdateRole"
                :data-testid="`role-edit-btn-${row.id}`"
                :disabled="isProtectedRole(row)"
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
                v-if="canUpdateRole"
                :data-testid="`role-scope-btn-${row.id}`"
                :disabled="isProtectedRole(row)"
                size="small"
                type="link"
                @click="openDataScopeModal(row)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:key" />
                </template>
                数据权限
              </Button>

              <Button
                v-if="canDeleteRole"
                :data-testid="`role-delete-btn-${row.id}`"
                danger
                :disabled="isProtectedRole(row)"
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
          </Tooltip>
        </template>
      </Grid>

      <RoleDrawer @saved="refreshAfterMutation" />
      <RoleDataScope @saved="refreshAfterMutation" />
    </div>
  </Page>
</template>
