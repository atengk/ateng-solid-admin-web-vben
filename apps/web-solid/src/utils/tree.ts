import type { CommonStatus, DeptTreeVO } from '#/api';

/**
 * 通用树形结构遍历、子树主键收集与部门防环树选择器构造工具。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 顶级部门虚拟根节点主键（与后端约定 `'0'` 对齐） */
export const ROOT_DEPT_ID = '0';

const DEFAULT_ROOT_DEPT_LABEL = '顶级部门';

/** 带 `id` 与 `children` 的基础树节点约束 */
export interface TreeNodeLike {
  /** 下级子节点列表 */
  children?: readonly TreeNodeLike[];
  /** 节点雪花主键 */
  id: string;
}

/** 适配 `antdv-next` `TreeSelect` 的部门选择器选项节点 */
export interface DeptSelectorOption {
  /** 部门主键（顶级虚拟节点为 `'0'`） */
  id: string;
  /** 部门显示名称 */
  label: string;
  /** 是否禁选（编辑态自身及子孙防自环，或非当前上级的停用部门） */
  disabled: boolean;
  /** 状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 下级子节点列表 */
  children: DeptSelectorOption[];
}

/** 构造部门树选择器选项时的防环与停用过滤参数 */
export interface BuildDeptSelectorOptionsInput {
  /** 当前编辑部门既有上级主键（允许保留已停用原上级直到用户主动变更） */
  currentParentId?: null | string;
  /** 待排除部门主键（编辑态自动禁用自身及全部子孙防自环） */
  excludeDeptId?: null | string;
  /** 是否在顶部追加虚拟根节点 `'0'` */
  includeRoot?: boolean;
  /** 是否默认禁用非当前上级的已停用部门（默认 `true`） */
  onlyActive?: boolean;
  /** 虚拟根节点展示文案（默认 `顶级部门`） */
  rootLabel?: string;
}

function collectDescendants(node: TreeNodeLike, collector: Set<string>): void {
  collector.add(node.id);
  for (const child of node.children ?? []) {
    collectDescendants(child, collector);
  }
}

/**
 * 收集目标节点及其全部子孙节点主键集合（用于编辑树节点时屏蔽自身与子孙以防止自环）。
 *
 * @param nodes 完整树节点集合
 * @param targetId 目标节点主键
 * @returns 包含目标节点及全量子孙主键的集合；无匹配时返回空集合
 */
export function collectTreeSubtreeIds(
  nodes: readonly TreeNodeLike[],
  targetId?: null | string,
): Set<string> {
  const result = new Set<string>();
  const trimmed = targetId?.trim();
  if (!trimmed || !Array.isArray(nodes) || nodes.length === 0) {
    return result;
  }

  const walk = (items: readonly TreeNodeLike[]): boolean => {
    for (const item of items) {
      if (item.id === trimmed) {
        collectDescendants(item, result);
        return true;
      }
      if (item.children?.length && walk(item.children)) {
        return true;
      }
    }
    return false;
  };

  walk(nodes);
  return result;
}

/**
 * 构造上级部门树选择器数据源：
 * 支持可选 `'0'` 虚拟顶级节点、编辑态禁用自身与全量子孙防自环，以及禁用非当前上级的停用部门。
 *
 * @param nodes 完整部门树集合
 * @param options 防环与根/停用过滤参数
 * @returns 适配 `antdv-next` `TreeSelect` 的部门选择器树数组
 */
export function buildDeptSelectorOptions(
  nodes: readonly DeptTreeVO[],
  options: BuildDeptSelectorOptionsInput = {},
): DeptSelectorOption[] {
  const {
    currentParentId,
    excludeDeptId,
    includeRoot = false,
    onlyActive = true,
    rootLabel,
  } = options;
  const forbiddenIds = collectTreeSubtreeIds(nodes, excludeDeptId);
  const currentParent = currentParentId?.trim() || undefined;

  const mapNodes = (items: readonly DeptTreeVO[]): DeptSelectorOption[] =>
    items.map((item) => {
      const isForbiddenSubtree = forbiddenIds.has(item.id);
      const isInactiveDisallowed =
        onlyActive && item.status !== 0 && item.id !== currentParent;
      return {
        children: mapNodes(item.children ?? []),
        disabled: isForbiddenSubtree || isInactiveDisallowed,
        id: item.id,
        label: item.deptName,
        status: item.status,
      };
    });

  const mapped = Array.isArray(nodes) ? mapNodes(nodes) : [];
  if (!includeRoot) {
    return mapped;
  }

  return [
    {
      children: [],
      disabled: false,
      id: ROOT_DEPT_ID,
      label: rootLabel?.trim() || DEFAULT_ROOT_DEPT_LABEL,
      status: 0,
    },
    ...mapped,
  ];
}
