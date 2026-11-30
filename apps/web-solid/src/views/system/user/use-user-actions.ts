import type { ComputedRef, Ref } from 'vue';

import type { CommonStatus, UserVO } from '#/api';

import { message, Modal } from 'antdv-next';

import { deleteUsersApi, updateUserStatusApi } from '#/api';

import { canSelectUserRow } from './user-helper';

/**
 * 用户管理列表状态切换与删除交互确认动作组合函数。
 *
 * @author Ateng
 * @since 2026-11-30
 */

export interface UseUserTableActionsOptions {
  /** 是否具有用户修改权限 */
  canUpdateUser: ComputedRef<boolean>;
  /** 清空已选行回调 */
  clearSelection: () => void;
  /** 当前登录用户主键 */
  currentUserId: ComputedRef<string | undefined>;
  /** 当前可批量删除的主键列表 */
  deletableSelectedIds: ComputedRef<string[]>;
  /** 重新加载表格数据回调 */
  reloadGrid: () => Promise<unknown>;
  /** 正在更新状态的目标用户主键状态引用 */
  statusUpdatingId: Ref<string>;
}

/**
 * 封装用户启停切换、单条删除与批量删除二次确认操作，保持主页面视图精简清晰。
 */
export function useUserTableActions(options: UseUserTableActionsOptions) {
  function handleToggleStatus(row: UserVO): void {
    if (
      !options.canUpdateUser.value ||
      !canSelectUserRow(row, options.currentUserId.value) ||
      options.statusUpdatingId.value === row.id
    ) {
      return;
    }
    const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
    const actionText = nextStatus === 0 ? '启用' : '停用';

    Modal.confirm({
      cancelText: '取消',
      content: `确认要${actionText}用户【${row.nickname}】（账号：${row.username}）吗？`,
      okText: `确认${actionText}`,
      onOk: async () => {
        options.statusUpdatingId.value = row.id;
        try {
          await updateUserStatusApi(row.id, nextStatus);
          message.success(`已${actionText}用户【${row.nickname}】`);
          await options.reloadGrid();
        } catch {
          // 全局拦截器已完成异常提示
        } finally {
          options.statusUpdatingId.value = '';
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
          await deleteUsersApi(targetIds);
          message.success(successText);
          options.clearSelection();
          await options.reloadGrid();
        } catch {
          // 全局拦截器已完成异常提示
        }
      },
      title: '删除确认',
    });
  }

  function handleDeleteSingle(row: UserVO): void {
    if (!canSelectUserRow(row, options.currentUserId.value)) {
      return;
    }
    confirmAndDelete(
      row.id,
      `确认删除用户【${row.nickname}】（账号：${row.username}）吗？`,
      `已删除用户【${row.nickname}】`,
    );
  }

  function handleBatchDelete(): void {
    const ids = options.deletableSelectedIds.value;
    if (ids.length === 0) {
      return;
    }
    confirmAndDelete(
      ids,
      `确认批量删除已选中的 ${ids.length} 位用户吗？`,
      `已删除选中的 ${ids.length} 位用户`,
    );
  }

  return {
    handleBatchDelete,
    handleDeleteSingle,
    handleToggleStatus,
  };
}
