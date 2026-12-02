/**
 * 顶部布局栏组件样式与右侧安全内边距回归测试。
 *
 * @author Ateng
 * @since 2026-11-30
 */
import type { App } from 'vue';

import { createApp, defineComponent, h } from 'vue';

import { afterEach, describe, expect, it } from 'vitest';

import LayoutHeader from '../components/layout-header.vue';

let activeApp: App | undefined;

afterEach(() => {
  activeApp?.unmount();
  activeApp = undefined;
  document.body.innerHTML = '';
});

describe('layoutHeader', () => {
  it('applies symmetric horizontal padding so header actions have breathing room from viewport edges', () => {
    const Consumer = defineComponent(
      () => () =>
        h(LayoutHeader, {
          fullWidth: false,
          height: 50,
          isMobile: false,
          logoVisible: false,
          show: true,
          sidebarWidth: 224,
          theme: 'light',
          width: '100%',
          zIndex: 100,
        }),
    );

    const host = document.createElement('div');
    document.body.append(host);
    activeApp = createApp(Consumer);
    activeApp.mount(host);

    const header = host.querySelector('header');
    expect(header).not.toBeNull();
    expect(header?.classList.contains('pl-2')).toBe(true);
    expect(header?.classList.contains('pr-2')).toBe(true);
  });
});
