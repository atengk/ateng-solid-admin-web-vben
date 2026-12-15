<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { DeptTreeVO, UserQuery, UserVO } from '#/api';
import type { AsyncExportReceipt, ExcelExportActionParams } from '#/components';

import { computed, onActivated, onMounted, ref, watch } from 'vue';

import { SUPER_ADMIN_ROLE, useAccess } from '@vben/access';
import { ColPage, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { useUserStore } from '@vben/stores';

import { Avatar, message, Switch, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import {
  DEFAULT_TENANT_ID,
  downloadImportFeedbackApi,
  downloadUserImportTemplateApi,
  exportUsersApi,
  getDeptOptionsApi,
  getUserPageApi,
  importUsersApi,
} from '#/api';
import {
  notifyAsyncTaskAttached,
  submitAsyncTaskViaBridge,
} from '#/extensions';
import { useAuthStore, useTenantStore } from '#/store';
import { treeContainsNodeId } from '#/utils';

import UserDeptSidebar from './components/user-dept-sidebar.vue';
import UserFormDrawer from './components/user-form-drawer.vue';
import UserImportModal from './components/user-import-modal.vue';
import UserResetPwdModal from './components/user-reset-pwd-modal.vue';
import UserRowActions from './components/user-row-actions.vue';
import UserToolbar from './components/user-toolbar.vue';
import { useUserTableActions } from './use-user-actions';
import { createUserColumns, createUserSearchSchema } from './user-config';
import {
  buildUserExportPayload,
  canSelectUserRow,
  createUserProtectionResolver,
  formatUserAvatarInitial,
  formatUserListEmail,
  formatUserListPhone,
  normalizeUserSearchQuery,
} from './user-helper';

/**
 * 用户管理视图（`/system/user`）：
 * 采用 `ColPage` 左部门树右用户表分栏布局，集成 11 位精确手机号查询校验、列表脱敏展示、
 * 超管与当前用户保护、详情真明文编辑、强口令重置以及 Fesod Excel 原子导入批注下载与流式导出。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysUser' });

const { hasAccessByCodes } = useAccess();
const authStore = useAuthStore();
const userStore = useUserStore();
const tenantStore = useTenantStore();

const taskCenterEnabled = computed(() => authStore.hasExtension('task-center'));

const canCreateUser = computed(() => hasAccessByCodes(['system:user:create']));
const canUpdateUser = computed(() => hasAccessByCodes(['system:user:update']));
const canDeleteUser = computed(() => hasAccessByCodes(['system:user:delete']));
const canImportUser = computed(() => hasAccessByCodes(['system:user:import']));
const canExportUser = computed(() => hasAccessByCodes(['system:user:export']));
const hasRowActions = computed(
  () => canUpdateUser.value || canDeleteUser.value,
);

const currentUserId = computed<string | undefined>(
  () => userStore.userInfo?.userId,
);
const allowPlatformSuperEdit = computed<boolean>(
  () =>
    tenantStore.activeTenantId === DEFAULT_TENANT_ID &&
    userStore.userRoles.includes(SUPER_ADMIN_ROLE),
);
const protectRow = computed(() =>
  createUserProtectionResolver({
    allowPlatformSuperEdit: allowPlatformSuperEdit.value,
    currentUserId: currentUserId.value,
  }),
);

const deptTree = ref<DeptTreeVO[]>([]);
const activeDeptFilter = ref<null | { deptName: string; id: string }>(null);
const lastAppliedQuery = ref<Partial<UserQuery>>({});
const selectedRows = ref<UserVO[]>([]);
const statusUpdatingId = ref('');
const importModalOpen = ref(false);

const selectedUserIds = computed<string[]>(() =>
  selectedRows.value.map((item) => item.id),
);
const deletableSelectedIds = computed<string[]>(() =>
  selectedRows.value
    .filter((item) => canSelectUserRow(item, currentUserId.value))
    .map((item) => item.id),
);

const [UserDrawer, userDrawerApi] = useVbenDrawer({
  connectedComponent: UserFormDrawer,
});

const [ResetPwdModal, resetPwdModalApi] = useVbenModal({
  connectedComponent: UserResetPwdModal,
});

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as undefined | UserVO[]) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<UserVO, UserQuery>({
  formOptions: {
    collapsed: false,
    compact: false,
    handleReset: async () => {
      await gridApi.formApi.reset();
      gridApi.formApi.setLatestSubmissionValues({});
      lastAppliedQuery.value = {};
      activeDeptFilter.value = null;
      clearSelection();
      await gridApi.reload({});
    },
    schema: createUserSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    checkboxConfig: {
      checkMethod: ({ row }: { row: UserVO }) =>
        canSelectUserRow(row, currentUserId.value),
      reserve: false,
    },
    columns: createUserColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const filters = normalizeUserSearchQuery(formValues);
          const mergedFilters: UserQuery = {
            ...filters,
            deptId: activeDeptFilter.value?.id,
          };
          lastAppliedQuery.value = mergedFilters;
          const query = buildPageQuery(
            params,
            mergedFilters as Record<string, unknown>,
          );
          const page = await getUserPageApi(query as UserQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

const { handleBatchDelete, handleDeleteSingle, handleToggleStatus } =
  useUserTableActions({
    canUpdateUser,
    clearSelection,
    currentUserId,
    deletableSelectedIds,
    reloadGrid: () => gridApi.query(),
    statusUpdatingId,
  });

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createUserColumns(visible),
  });
});

async function loadDeptTree(): Promise<void> {
  try {
    const tree = await getDeptOptionsApi();
    deptTree.value = tree;
    if (
      activeDeptFilter.value &&
      !treeContainsNodeId(tree, activeDeptFilter.value.id)
    ) {
      activeDeptFilter.value = null;
    }
  } catch {
    deptTree.value = [];
  }
}

let hasActivatedOnce = false;
onMounted(() => {
  void loadDeptTree();
});
onActivated(() => {
  if (!hasActivatedOnce) {
    hasActivatedOnce = true;
    return;
  }
  void loadDeptTree().then(() => gridApi.query());
});

function handleDeptSelect(dept: { deptName: string; id: string }): void {
  activeDeptFilter.value = dept;
  clearSelection();
  void gridApi.reload();
}

function handleClearDeptFilter(triggerSearch = true): void {
  activeDeptFilter.value = null;
  if (triggerSearch) {
    clearSelection();
    void gridApi.reload();
  }
}

function openCreateDrawer(): void {
  userDrawerApi
    .setData({
      deptOptions: deptTree.value,
      initialDeptId: activeDeptFilter.value?.id,
      mode: 'create',
    })
    .open();
}

function openEditDrawer(row: UserVO): void {
  if (!protectRow.value(row).canEdit) {
    return;
  }
  userDrawerApi
    .setData({
      deptOptions: deptTree.value,
      mode: 'edit',
      userId: row.id,
    })
    .open();
}

function openResetPwdModal(row: UserVO): void {
  if (!protectRow.value(row).canResetPassword) {
    return;
  }
  resetPwdModalApi.setData({ user: row }).open();
}

async function handleExportExcel(params: ExcelExportActionParams) {
  return await exportUsersApi(
    buildUserExportPayload(params, lastAppliedQuery.value),
  );
}

async function handleAsyncExportExcel(
  params: ExcelExportActionParams,
): Promise<AsyncExportReceipt> {
  const payload = buildUserExportPayload(params, lastAppliedQuery.value);
  return await submitAsyncTaskViaBridge({
    params: payload as Record<string, unknown>,
    taskCode: 'sys_user_export',
    taskName:
      params.scope === 'selected' ? '用户勾选异步导出' : '用户全量异步导出',
  });
}

async function handleAsyncExportQueued(
  receipt: AsyncExportReceipt,
): Promise<void> {
  message.success(receipt.message || '已加入后台异步导出任务');
  await notifyAsyncTaskAttached(receipt.taskId);
}

async function handleTableReload(): Promise<void> {
  clearSelection();
  await gridApi.query();
}
</script>

<template>
  <ColPage
    auto-content-height
    :left-collapsed-width="0"
    left-collapsible
    :left-max-width="32"
    :left-min-width="15"
    :left-width="20"
    resizable
    :right-width="80"
    split-line
  >
    <template #left>
      <UserDeptSidebar
        :active-dept-id="activeDeptFilter?.id"
        :dept-tree="deptTree"
        @clear="handleClearDeptFilter(true)"
        @select="handleDeptSelect"
      />
    </template>

    <div class="flex h-full min-w-0 flex-col" data-testid="sys-user-page">
      <Grid>
        <template #toolbar-actions>
          <UserToolbar
            :active-dept-filter="activeDeptFilter"
            :async-export-action="
              taskCenterEnabled ? handleAsyncExportExcel : undefined
            "
            :can-create-user="canCreateUser"
            :can-delete-user="canDeleteUser"
            :can-export-user="canExportUser"
            :can-import-user="canImportUser"
            :deletable-selected-count="deletableSelectedIds.length"
            :export-action="handleExportExcel"
            :selected-user-ids="selectedUserIds"
            @async-export-queued="handleAsyncExportQueued"
            @batch-delete="handleBatchDelete"
            @clear-dept-filter="handleClearDeptFilter(true)"
            @create="openCreateDrawer"
            @open-import="importModalOpen = true"
          />
        </template>

        <template #username="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span class="font-mono text-foreground">{{ row.username }}</span>
            <Tag v-if="row.builtinSuperAdmin" color="processing">内置</Tag>
          </span>
        </template>

        <template #avatar="{ row }">
          <Avatar :size="26" :src="row.avatar || undefined">
            {{ formatUserAvatarInitial(row.nickname, row.username) }}
          </Avatar>
        </template>

        <template #deptName="{ row }">
          <span>{{ row.deptName?.trim() || '--' }}</span>
        </template>

        <template #phone="{ row }">
          <span class="font-mono">{{ formatUserListPhone(row.phone) }}</span>
        </template>

        <template #email="{ row }">
          <span class="font-mono">{{ formatUserListEmail(row.email) }}</span>
        </template>

        <template #status="{ row }">
          <Tooltip :title="protectRow(row).disableReason || undefined">
            <Switch
              :checked="row.status === 0"
              :data-testid="`user-status-switch-${row.id}`"
              :disabled="
                !canUpdateUser || Boolean(protectRow(row).disableReason)
              "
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
          <UserRowActions
            :protection="protectRow(row)"
            :row="row"
            @delete="handleDeleteSingle"
            @edit="openEditDrawer"
            @reset-password="openResetPwdModal"
          />
        </template>
      </Grid>

      <UserDrawer @saved="handleTableReload" />
      <ResetPwdModal @saved="handleTableReload" />
      <UserImportModal
        v-model:open="importModalOpen"
        :feedback-action="downloadImportFeedbackApi"
        feedback-file-name="用户导入批注反馈.xlsx"
        :import-action="importUsersApi"
        :task-center-enabled="taskCenterEnabled"
        :template-action="downloadUserImportTemplateApi"
        template-file-name="用户导入模板.xlsx"
        @imported="handleTableReload"
      />
    </div>
  </ColPage>
</template>
