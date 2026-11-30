import type { ComputedRef } from 'vue';

import type { CommonStatus, TenantPackageOptionVO, TenantVO } from '#/api';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';

import { message, Modal } from 'antdv-next';

import {
  DEFAULT_TENANT_ID,
  deleteTenantsApi,
  getTenantPackageOptionsApi,
  updateTenantStatusApi,
} from '#/api';
import { useAuthSessionStore, useTenantStore } from '#/store';

import { isProtectedPlatformTenant } from './tenant-helper';

/**
 * SaaS 租户列表状态切换、删除确认、启用套餐下拉同步及顶栏切换联动函数（`0` 号平台默认租户绝对受保护）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

export interface UseTenantTableActionsOptions {
  /** 是否具有租户编辑权限 */
  canUpdateTenant: ComputedRef<boolean>;
  /** 清空已选行回调 */
  clearSelection: () => void;
  /** 可删除的已勾选业务租户主键列表 */
  deletableSelectedIds: ComputedRef<string[]>;
  /** 变更成功后统一刷新表格并同步顶栏租户切换列表 */
  onMutationSuccess: () => Promise<void>;
}

/**
 * 同步顶栏超级管理员租户切换下拉列表，避免增删改启停后菜单过期。
 *
 * @param tenantStore 租户切换状态仓库
 */
export async function syncTenantSwitcherOptions(tenantStore: {
  isSuperAdminTenantSwitchAllowed: boolean;
  loadTenantOptions: () => Promise<unknown>;
}): Promise<void> {
  if (!tenantStore.isSuperAdminTenantSwitchAllowed) {
    return;
  }
  try {
    await tenantStore.loadTenantOptions();
  } catch {
    // 顶栏租户选项刷新属非阻塞副作用，异常由全局拦截器提示，保留当前已加载列表避免干扰主操作
  }
}

/**
 * 拉取启用状态的租户套餐列表；非多租户平台默认视角直接返回空列表。
 *
 * @param isPlatformActive 当前是否开启多租户且处于平台默认租户 `'0'`
 * @returns 启用状态的租户套餐下拉选项列表
 */
export async function fetchAssignableTenantPackages(
  isPlatformActive: boolean,
): Promise<TenantPackageOptionVO[]> {
  if (!isPlatformActive) {
    return [];
  }
  try {
    return await getTenantPackageOptionsApi();
  } catch {
    // 辅助筛选选项降级为空数组；主抽屉打开时会按需再次拉取并展示显式错误 Banner
    return [];
  }
}

/**
 * 封装租户启停与删除交互确认逻辑。
 *
 * @param options 列表操作权限、刷新回调与选行清理控制项
 * @returns 状态切换、单删、批删处理函数与更新中主键引用
 */
export function useTenantTableActions(options: UseTenantTableActionsOptions) {
  const statusUpdatingId = ref('');

  function handleToggleStatus(row: TenantVO): void {
    if (
      !options.canUpdateTenant.value ||
      isProtectedPlatformTenant(row) ||
      statusUpdatingId.value === row.id
    ) {
      return;
    }
    const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
    const actionText = nextStatus === 0 ? '启用' : '停用';
    const content =
      nextStatus === 1
        ? `停用租户【${row.tenantName}】（编码：${row.tenantCode}）后，该租户下所有在线账号将被立即强制下线且无法再登录，确认执行？`
        : `确认启用租户【${row.tenantName}】（编码：${row.tenantCode}）吗？`;

    Modal.confirm({
      cancelText: '取消',
      content,
      okText: `确认${actionText}`,
      onOk: async () => {
        statusUpdatingId.value = row.id;
        try {
          await updateTenantStatusApi(row.id, nextStatus);
          message.success(
            nextStatus === 1
              ? `已停用租户【${row.tenantName}】并强制下线其在线会话`
              : `已启用租户【${row.tenantName}】`,
          );
          await options.onMutationSuccess();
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
          await deleteTenantsApi(targetIds);
          message.success(successText);
          options.clearSelection();
          await options.onMutationSuccess();
        } catch {
          // 全局拦截器已完成异常提示
        }
      },
      title: '删除租户确认',
    });
  }

  function handleDeleteSingle(row: TenantVO): void {
    if (isProtectedPlatformTenant(row)) {
      return;
    }
    confirmAndDelete(
      row.id,
      `删除租户【${row.tenantName}】（编码：${row.tenantCode}）后，该租户下所有在线账号将被立即强制下线且无法再登录，确认删除？`,
      `已删除租户【${row.tenantName}】并强退关联在线会话`,
    );
  }

  function handleBatchDelete(): void {
    const ids = options.deletableSelectedIds.value;
    if (ids.length === 0) {
      return;
    }
    confirmAndDelete(
      ids,
      `确认删除选中的 ${ids.length} 个业务租户？删除后关联租户下所有在线账号将被立即强制下线且无法再登录。`,
      `已删除选中的 ${ids.length} 个业务租户`,
    );
  }

  return {
    handleBatchDelete,
    handleDeleteSingle,
    handleToggleStatus,
    statusUpdatingId,
  };
}

/**
 * 聚合平台多租户治理权限与当前激活租户上下文守卫状态。
 *
 * @returns 增改删权限计算属性及租户仓库实例
 */
export function useTenantGovernanceAccess() {
  const { hasAccessByCodes } = useAccess();
  const authSessionStore = useAuthSessionStore();
  const tenantStore = useTenantStore();

  const isPlatformMultiTenantActive = computed<boolean>(
    () =>
      authSessionStore.tenantEnabled &&
      tenantStore.activeTenantId === DEFAULT_TENANT_ID,
  );
  const canCreateTenant = computed<boolean>(
    () =>
      isPlatformMultiTenantActive.value &&
      hasAccessByCodes(['system:tenant:create']),
  );
  const canUpdateTenant = computed<boolean>(
    () =>
      isPlatformMultiTenantActive.value &&
      hasAccessByCodes(['system:tenant:update']),
  );
  const canDeleteTenant = computed<boolean>(
    () =>
      isPlatformMultiTenantActive.value &&
      hasAccessByCodes(['system:tenant:delete']),
  );
  const hasRowActions = computed<boolean>(
    () => canUpdateTenant.value || canDeleteTenant.value,
  );

  return {
    canCreateTenant,
    canDeleteTenant,
    canUpdateTenant,
    hasRowActions,
    isPlatformMultiTenantActive,
    tenantStore,
  };
}
