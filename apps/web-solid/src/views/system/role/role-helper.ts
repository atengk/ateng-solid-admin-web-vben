import type { DataScopeValue, MenuTreeVO, RoleVO } from '#/api';

import {
  collectTreeAncestorIds,
  normalizeUniqueTreeIds,
  resolveInitialCheckedTreeKeys,
} from '#/utils';

/**
 * 角色权限管理纯逻辑辅助函数（超管角色识别、联动态叶子回显防误全选、半选合并及 `CUSTOM` 数据范围校验）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 自定部门数据权限范围常量值 */
export const DATA_SCOPE_CUSTOM: DataScopeValue = 2;

/** 自定部门未勾选时的阻断提示文案 */
export const CUSTOM_DATA_SCOPE_ERROR_MESSAGE =
  '选择自定部门数据权限时，至少需勾选 1 个部门';

/** 内置超管角色操作保护提示文案 */
export const ROLE_PROTECTED_TOOLTIP =
  '平台内置超级管理员角色受系统保护，不可编辑、停用或删除';

/** 角色编码合法格式校验正则 */
export const ROLE_KEY_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

const RESERVED_ROLE_KEYS = new Set(['admin', 'super_admin']);

/**
 * 判断角色编码是否命中系统保留字（`super_admin` / `admin`）。
 *
 * @param roleKey 角色编码文本
 * @returns 命中保留字返回 `true`
 */
export function isReservedRoleKey(roleKey: string): boolean {
  return RESERVED_ROLE_KEYS.has(roleKey.trim().toLowerCase());
}

/**
 * 判断目标角色是否为受保护的平台内置超级管理员角色。
 *
 * @param role 角色列表行或详情对象
 * @returns 若为内置超级管理员角色返回 `true`
 */
export function isProtectedRole(
  role: Pick<RoleVO, 'builtinSuperAdmin' | 'roleKey'>,
): boolean {
  return role.builtinSuperAdmin || role.roleKey === 'super_admin';
}

/**
 * 计算角色编辑抽屉在绑定菜单树时应当传入树组件的初始勾选主键：
 * - 联动态（`menuCheckStrictly = true`）：仅返回末端叶子节点主键，避免传入半选父目录导致兄弟节点被误全选；
 * - 独立态（`menuCheckStrictly = false`）：保留全量去重主键。
 *
 * @param tree 当前租户可授权菜单树
 * @param boundMenuIds 后端返回的角色已绑定菜单主键集合
 * @param menuCheckStrictly 菜单树是否父子联动
 * @returns 适配树组件 `checkedKeys` 的主键数组
 */
export function resolveInitialCheckedMenuKeys(
  tree: readonly MenuTreeVO[],
  boundMenuIds: readonly string[],
  menuCheckStrictly: boolean,
): string[] {
  return resolveInitialCheckedTreeKeys(tree, boundMenuIds, menuCheckStrictly);
}

/**
 * 汇总角色菜单授权提交时的菜单主键集合：
 * - 联动态：合并显式全选节点、树控件上报半选节点以及全选节点的树上祖先目录，确保即使未二次点击树节点也不会丢失半选父目录；
 * - 独立态：仅提交显式勾选节点。
 *
 * @param tree 当前租户可授权菜单树
 * @param checkedKeys 树控件全选节点主键
 * @param halfCheckedKeys 树控件半选父节点主键
 * @param menuCheckStrictly 菜单树是否父子联动
 * @returns 去重后的提交菜单主键列表
 */
export function collectSubmittedMenuIds(
  tree: readonly MenuTreeVO[],
  checkedKeys: readonly string[],
  halfCheckedKeys: readonly string[],
  menuCheckStrictly: boolean,
): string[] {
  const normalizedChecked = normalizeUniqueTreeIds(checkedKeys);
  if (!menuCheckStrictly) {
    return normalizedChecked;
  }
  const ancestorIds = collectTreeAncestorIds(tree, normalizedChecked);
  return normalizeUniqueTreeIds([
    ...normalizedChecked,
    ...halfCheckedKeys,
    ...ancestorIds,
  ]);
}

/**
 * 校验自定部门数据权限（`dataScope = 2`）是否满足至少勾选 1 个部门的业务约束。
 *
 * @param dataScope 数据范围枚举值（1~5）
 * @param deptIds 当前勾选的部门主键数组
 * @returns 校验通过返回 `null`，否则返回阻断提示文案
 */
export function validateCustomDataScope(
  dataScope: DataScopeValue,
  deptIds: readonly string[],
): null | string {
  if (dataScope !== DATA_SCOPE_CUSTOM) {
    return null;
  }
  return normalizeUniqueTreeIds(deptIds).length > 0
    ? null
    : CUSTOM_DATA_SCOPE_ERROR_MESSAGE;
}
