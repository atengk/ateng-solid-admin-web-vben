import type { MenuRecordRaw } from '@vben/types';

import { isHttpUrl } from '@vben/utils';

/**
 * 工作台快捷导航展示上限
 */
export const DASHBOARD_MAX_SHORTCUTS = 12;

/**
 * 工作台快捷导航条目
 *
 * @author Ateng
 * @since 2026-11-30
 */
export interface DashboardShortcutItem {
  /** 路由路径或外链地址 */
  path: string;
  /** 菜单显示标题 */
  title: string;
  /** 菜单图标标识 */
  icon?: string;
  /** 所属一级分组标题 */
  groupTitle?: string;
  /** 是否外链菜单 */
  isExternal?: boolean;
  /** 是否平台专属菜单（仅平台默认租户可见） */
  platformOnly?: boolean;
}

/**
 * 根据当前小时解析时段问候语
 *
 * @param now 当前时间对象
 * @returns 时段问候语
 */
export function resolveGreetingText(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) {
    return '早上好';
  }
  if (hour < 18) {
    return '下午好';
  }
  return '晚上好';
}

/**
 * 将后端下发的侧边栏菜单树扁平化为工作台快捷导航卡片列表
 *
 * @param menus 当前用户可访问的菜单树
 * @param maxCount 最大展示数量，默认 12
 * @returns 排除工作台自身及隐藏菜单后的扁平快捷入口列表
 */
export function flattenDashboardShortcuts(
  menus: readonly MenuRecordRaw[],
  maxCount: number = DASHBOARD_MAX_SHORTCUTS,
): DashboardShortcutItem[] {
  if (!Array.isArray(menus) || menus.length === 0 || maxCount <= 0) {
    return [];
  }

  const result: DashboardShortcutItem[] = [];

  const walk = (nodes: readonly MenuRecordRaw[], rootGroupTitle?: string) => {
    for (const node of nodes) {
      if (result.length >= maxCount) {
        return;
      }
      if (node.show === false) {
        continue;
      }

      const visibleChildren = Array.isArray(node.children)
        ? node.children.filter((child) => child.show !== false)
        : [];

      if (visibleChildren.length > 0) {
        walk(visibleChildren, rootGroupTitle || node.name);
        continue;
      }

      if (!node.path || node.path === '/dashboard') {
        continue;
      }

      result.push({
        groupTitle: rootGroupTitle,
        icon: typeof node.icon === 'string' ? node.icon : undefined,
        isExternal: isHttpUrl(node.path),
        path: node.path,
        platformOnly: Boolean(node.platformOnly),
        title: node.name || node.path,
      });
    }
  };

  walk(menus);
  return result;
}

/**
 * 递归判定可访问菜单树中是否包含指定站内可见菜单路径。
 *
 * @param menus 当前用户可访问的菜单树
 * @param targetPath 目标路由路径（如 `'/system/online'`）
 * @returns 菜单树中存在且处于展示态时返回 `true`
 */
export function hasAccessibleMenuPath(
  menus: readonly MenuRecordRaw[],
  targetPath: string,
): boolean {
  const normalizedTarget = targetPath.trim();
  if (!Array.isArray(menus) || menus.length === 0 || !normalizedTarget) {
    return false;
  }

  for (const node of menus) {
    if (node.show === false) {
      continue;
    }
    if (node.path === normalizedTarget) {
      return true;
    }
    if (
      Array.isArray(node.children) &&
      node.children.length > 0 &&
      hasAccessibleMenuPath(node.children, normalizedTarget)
    ) {
      return true;
    }
  }
  return false;
}
