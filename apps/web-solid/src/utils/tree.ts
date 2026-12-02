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

/**
 * 收集通用树结构中的全部节点雪花主键（深度优先，可用于全选或全量展开）。
 *
 * @param nodes 树节点列表
 * @returns 树中全部有效节点主键数组
 */
export function collectTreeNodeIds(nodes: readonly TreeNodeLike[]): string[] {
  const result: string[] = [];
  const walk = (items: readonly TreeNodeLike[]): void => {
    for (const item of items) {
      if (item.id) {
        result.push(item.id);
      }
      if (item.children?.length) {
        walk(item.children);
      }
    }
  };
  if (Array.isArray(nodes)) {
    walk(nodes);
  }
  return result;
}

/**
 * 判断通用树结构中是否存在指定主键的节点。
 *
 * @param nodes 树节点列表
 * @param targetId 目标节点主键
 * @returns 命中节点返回 `true`
 */
export function treeContainsNodeId(
  nodes: readonly TreeNodeLike[],
  targetId?: null | string,
): boolean {
  const trimmed = targetId?.trim();
  if (!trimmed || !Array.isArray(nodes)) {
    return false;
  }
  return nodes.some(
    (item) =>
      item.id === trimmed ||
      (Boolean(item.children?.length) &&
        treeContainsNodeId(item.children ?? [], trimmed)),
  );
}

/**
 * 收集给定目标节点主键集合在树中的所有祖先节点主键（不含目标节点本身，用于联动态补全半选父目录）。
 *
 * @param nodes 完整树节点列表
 * @param targetIds 已选目标节点主键集合
 * @returns 去重后的祖先节点主键集合
 */
export function collectTreeAncestorIds(
  nodes: readonly TreeNodeLike[],
  targetIds: readonly string[],
): Set<string> {
  const targetSet = new Set(targetIds.map((id) => id.trim()).filter(Boolean));
  const ancestors = new Set<string>();
  if (targetSet.size === 0 || !Array.isArray(nodes)) {
    return ancestors;
  }

  const walk = (items: readonly TreeNodeLike[], path: string[]): void => {
    for (const item of items) {
      if (targetSet.has(item.id)) {
        for (const ancestorId of path) {
          ancestors.add(ancestorId);
        }
      }
      if (item.children?.length) {
        walk(item.children, [...path, item.id]);
      }
    }
  };
  walk(nodes, []);
  return ancestors;
}

/**
 * 将树节点主键列表去重并剔除空白字符串，保持原有顺序。
 *
 * @param keys 原始主键数组
 * @returns 去重后的字符串主键数组
 */
export function normalizeUniqueTreeIds(
  keys?: null | readonly (number | string)[],
): string[] {
  if (!Array.isArray(keys)) {
    return [];
  }
  const seen = new Set<string>();
  for (const raw of keys) {
    const trimmed = String(raw ?? '').trim();
    if (trimmed) {
      seen.add(trimmed);
    }
  }
  return [...seen];
}

/**
 * 收集树结构中所有末端叶子节点的主键集合。
 *
 * @param nodes 树节点列表
 * @returns 叶子节点主键集合
 */
export function collectTreeLeafIdSet(
  nodes: readonly TreeNodeLike[],
): Set<string> {
  const leafSet = new Set<string>();
  const walk = (items: readonly TreeNodeLike[]): void => {
    for (const item of items) {
      if (!item.children || item.children.length === 0) {
        if (item.id) {
          leafSet.add(item.id);
        }
      } else {
        walk(item.children);
      }
    }
  };
  if (Array.isArray(nodes)) {
    walk(nodes);
  }
  return leafSet;
}

/**
 * 计算树组件在联动态（`strictly = true`）或独立态（`strictly = false`）下应传入的初始勾选主键：
 * - 联动态仅传入末端叶子节点主键，防止半选父节点触发子孙全选导致兄弟节点误选；
 * - 独立态原样返回去重主键。
 *
 * @param nodes 树节点列表
 * @param boundIds 服务端已绑定节点主键集合
 * @param strictly 是否开启父子联动
 * @returns 适配树控件 `checkedKeys` 的主键数组
 */
export function resolveInitialCheckedTreeKeys(
  nodes: readonly TreeNodeLike[],
  boundIds: readonly string[],
  strictly: boolean,
): string[] {
  const normalized = normalizeUniqueTreeIds(boundIds);
  if (!strictly) {
    return normalized;
  }
  const leafSet = collectTreeLeafIdSet(nodes);
  return normalized.filter((id) => leafSet.has(id));
}

/**
 * 判断联动态或独立态树勾选是否已覆盖整棵树全部可选节点。
 *
 * @param nodes 树节点列表
 * @param checkedKeys 当前已勾选主键数组
 * @param strictly 是否处于父子联动模式
 * @returns 已全部选中返回 `true`
 */
export function isTreeAllSelected(
  nodes: readonly TreeNodeLike[],
  checkedKeys: readonly string[],
  strictly: boolean,
): boolean {
  const checkedSet = new Set(normalizeUniqueTreeIds(checkedKeys));
  if (checkedSet.size === 0) {
    return false;
  }
  if (!strictly) {
    const allIds = collectTreeNodeIds(nodes);
    return allIds.length > 0 && allIds.every((id) => checkedSet.has(id));
  }
  const leafIds = [...collectTreeLeafIdSet(nodes)];
  return leafIds.length > 0 && leafIds.every((id) => checkedSet.has(id));
}

/**
 * 在联动态下根据全选节点推导其所有被完全覆盖的父级节点（所有子孙均被勾选时提升父节点），
 * 避免仅传叶子回显后直接保存时丢失全选父目录；半选父节点不会被提升。
 *
 * @param nodes 树节点列表
 * @param checkedKeys 当前已全选节点主键
 * @param strictly 是否处于父子联动模式
 * @returns 去重后的完整全选节点主键数组
 */
export function collectLinkedFullCheckedIds(
  nodes: readonly TreeNodeLike[],
  checkedKeys: readonly string[],
  strictly: boolean,
): string[] {
  const checkedSet = new Set(normalizeUniqueTreeIds(checkedKeys));
  if (!strictly || checkedSet.size === 0 || !Array.isArray(nodes)) {
    return [...checkedSet];
  }

  const walk = (item: TreeNodeLike): boolean => {
    const children = item.children ?? [];
    if (children.length === 0) {
      return checkedSet.has(item.id);
    }
    const allChildrenChecked = children.every((child) => walk(child));
    if (allChildrenChecked) {
      checkedSet.add(item.id);
      return true;
    }
    return false;
  };

  for (const root of nodes) {
    walk(root);
  }
  return [...checkedSet];
}

/**
 * 汇总树控件提交时的主键集合：
 * - 联动态（`strictly = true`）：合并显式全选节点、树控件上报半选节点以及全选节点在树上的祖先目录节点；
 * - 独立态（`strictly = false`）：仅保留显式勾选节点。
 *
 * @param nodes 树节点列表
 * @param checkedKeys 树控件全选节点主键
 * @param halfCheckedKeys 树控件半选父节点主键
 * @param strictly 是否处于父子联动模式
 * @returns 去重后的提交主键数组
 */
export function collectSubmittedTreeIds(
  nodes: readonly TreeNodeLike[],
  checkedKeys: readonly string[],
  halfCheckedKeys: readonly string[],
  strictly: boolean,
): string[] {
  const normalizedChecked = normalizeUniqueTreeIds(checkedKeys);
  if (!strictly) {
    return normalizedChecked;
  }
  const ancestorIds = collectTreeAncestorIds(nodes, normalizedChecked);
  return normalizeUniqueTreeIds([
    ...normalizedChecked,
    ...halfCheckedKeys,
    ...ancestorIds,
  ]);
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
