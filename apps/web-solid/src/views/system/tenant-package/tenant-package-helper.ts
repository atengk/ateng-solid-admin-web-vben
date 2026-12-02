import type { CommonStatus, MenuTreeVO, TenantPackageSaveRequest } from '#/api';

import { normalizeUniqueTreeIds } from '#/utils';

/**
 * 租户套餐管理纯逻辑辅助函数（主动过滤 `platformOnly`/停用节点双防线、缩减检测与保存载荷构造）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 租户套餐表单状态模型 */
export interface TenantPackageFormState {
  /** 编辑模式下的套餐主键 */
  id?: string;
  /** 菜单树是否父子联动 */
  menuCheckStrictly: boolean;
  /** 套餐名称 */
  packageName: string;
  /** 备注说明 */
  remark: string;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
}

/**
 * 判断单个菜单节点是否应从租户套餐可授权树中排除（平台专属或已停用节点均不得下放）。
 *
 * @param node 菜单树节点
 * @returns 若应排除返回 `true`
 */
export function isExcludedPackageMenuNode(node: MenuTreeVO): boolean {
  const platformFlag: unknown = node.platformOnly;
  const isPlatformOnly =
    platformFlag === true || platformFlag === 1 || platformFlag === '1';
  return isPlatformOnly || node.status !== 0;
}

/**
 * 递归过滤菜单权限树，主动剔除全部 `platformOnly` 节点及停用节点，与后端 `102006` 构成双防线。
 *
 * @param nodes 原始菜单树节点数组
 * @returns 仅含正常非平台专属节点的菜单树副本
 */
export function filterPackageAssignableMenus(
  nodes?: null | readonly MenuTreeVO[],
): MenuTreeVO[] {
  if (!Array.isArray(nodes)) {
    return [];
  }
  const filtered: MenuTreeVO[] = [];
  for (const node of nodes) {
    if (isExcludedPackageMenuNode(node)) {
      continue;
    }
    filtered.push({
      ...node,
      children: filterPackageAssignableMenus(node.children),
    });
  }
  return filtered;
}

/**
 * 判断编辑套餐后待提交的菜单主键集合相对原绑定集合是否移除了至少 1 项菜单。
 *
 * @param originalMenuIds 编辑加载时的原绑定菜单主键列表
 * @param nextMenuIds 当前勾选准备提交的菜单主键列表
 * @returns 存在任意被移除菜单返回 `true`
 */
export function hasRemovedMenuIds(
  originalMenuIds: readonly string[],
  nextMenuIds: readonly string[],
): boolean {
  const normalizedOriginal = normalizeUniqueTreeIds(originalMenuIds);
  if (normalizedOriginal.length === 0) {
    return false;
  }
  const nextSet = new Set(normalizeUniqueTreeIds(nextMenuIds));
  return normalizedOriginal.some((id) => !nextSet.has(id));
}

/**
 * 将套餐表单与树勾选状态封装为标准 {@link TenantPackageSaveRequest} 载荷。
 *
 * @param mode 操作模式（新增或编辑）
 * @param form 套餐表单状态
 * @param menuIds 归一化后的菜单主键集合
 * @returns 套餐保存请求载荷
 */
export function buildTenantPackageSavePayload(
  mode: 'create' | 'edit',
  form: TenantPackageFormState,
  menuIds: readonly string[],
): TenantPackageSaveRequest {
  return {
    id: mode === 'edit' ? form.id : undefined,
    menuCheckStrictly: form.menuCheckStrictly,
    menuIds: normalizeUniqueTreeIds(menuIds),
    packageName: form.packageName.trim(),
    remark: form.remark.trim() || null,
    status: form.status,
  };
}
