import type { VNode, VNodeChild } from 'vue';

import { h } from 'vue';

import { ConfigProvider, StyleProvider } from 'antdv-next';

/**
 * antdv-next CSS 级联层（`@layer antd`）隔离辅助函数。
 *
 * 为静态函数式挂载（`message` / `notification` / `Modal.confirm`）与独立 `render()` 浮层
 * 统一补齐 `StyleProvider(layer)`，防止无层 `.anticon` / 共享重置样式覆盖 `@layer antd` 组件规则。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/**
 * 为 `ConfigProvider.config({ holderRender })` 生成的全局配置宿主外包 `<StyleProvider layer>`。
 *
 * @param children `antdv-next` 静态方法内部渲染的 `ConfigProvider` 节点
 * @returns 已包覆级联层上下文的虚拟节点
 */
export function renderLayeredAntdHolder(children: VNodeChild): VNodeChild {
  return h(StyleProvider, { layer: true }, { default: () => children });
}

/**
 * 为独立调用 `render(...)` 挂载的 `antdv-next` 浮层补齐 `<StyleProvider layer>` 与 `<ConfigProvider>` 上下文。
 *
 * 嵌套 `ConfigProvider` 用于将 `StyleProvider(layer)` 传递至 `IconContext`（开启 `zeroRuntime`），
 * 避免 `@antdv-next/icons` 在 `<head>` 注入无层图标样式表。
 *
 * @param renderContent 浮层内容渲染函数
 * @returns 已完成层隔离与上下文包裹的虚拟节点
 */
export function wrapStandaloneAntdOverlay(
  renderContent: () => VNodeChild,
): VNode {
  return h(
    StyleProvider,
    { layer: true },
    {
      default: () => h(ConfigProvider, {}, { default: renderContent }),
    },
  );
}
