import type { VNodeChild } from 'vue';

import { h } from 'vue';

import { Tag } from 'antdv-next';

/**
 * TreeSelect 下拉节点富文本渲染与纯文本无障碍播报解耦辅助工具。
 *
 * `@v-c/tree-select` 在配置 `#treeTitleRender` 时会同时覆写选中值 `label`，导致内部 `Polite`
 * 无障碍实时区（`aria-live="polite"`）将 VNode 字符串化为 `"[object Object]"`。
 * 通过为树节点挂载无参 `title` 渲染函数并配合 `:field-names="{ children: 'children', label: 'title', value: 'id' }"`
 * 与 `tree-node-label-prop="label"`，使下拉选项保留丰富标签视觉的同时，选中回显与屏幕阅读器仅读取纯文本 `label`。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 已附加 `TreeSelect` 弹出节点富文本渲染器的树节点结构 */
export type TreeSelectTitledNode<T extends { children?: readonly T[] }> = Omit<
  T,
  'children'
> & {
  /** 下级子节点列表 */
  children: Array<TreeSelectTitledNode<T>>;
  /** 下拉弹出树节点渲染器，保留原始 `label` 纯文本属性供无障碍区与搜索过滤使用 */
  title: () => VNodeChild;
};

/**
 * 为 `TreeSelect` 数据源节点递归挂载弹出节点 `title` 渲染器，同时无损保留原始 `label` 字符串字段。
 *
 * @param nodes 原始选择器树节点数组
 * @param renderTitle 弹出树节点标题渲染函数
 * @returns 已附加 `title` 渲染器的树节点数组
 */
export function attachTreeSelectNodeTitle<
  T extends { children?: readonly T[]; label: string },
>(
  nodes: readonly T[],
  renderTitle: (node: T) => VNodeChild,
): Array<TreeSelectTitledNode<T>> {
  return nodes.map((node) => ({
    ...node,
    children: node.children?.length
      ? attachTreeSelectNodeTitle(node.children, renderTitle)
      : [],
    title: () => renderTitle(node),
  }));
}

/**
 * 渲染带停用状态标签的通用树节点标题（适用于部门树选择器）。
 *
 * @param node 含 `label` 与可选 `status` 的树节点
 * @returns 下拉树节点内容 VNode
 */
export function renderStatusTreeNodeTitle(node: {
  label: string;
  status?: number;
}): VNodeChild {
  return h('div', { class: 'inline-flex items-center gap-1.5' }, [
    h('span', node.label),
    node.status === 1 ? h(Tag, { color: 'default' }, () => '已停用') : null,
  ]);
}
