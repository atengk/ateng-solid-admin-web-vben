import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

import { describe, expect, it, vi } from 'vitest';

import { Fallback } from '..';

/**
 * Fallback 异常兜底组件与 403 插画单元测试。
 *
 * @author Ateng
 * @since 2026-11-30
 */

vi.mock('@iconify/vue', () => ({
  Icon: defineComponent({
    name: 'IconifyIconMock',
    setup() {
      return () => h('span', { class: 'mock-icon' });
    },
  }),
  addCollection: vi.fn(),
  addIcon: vi.fn(),
  listIcons: vi.fn(() => []),
}));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
    }),
  };
});

vi.mock('@vben/locales', () => ({
  $t: (key: string) => key,
}));

describe('fallback.vue & icon-403.vue', () => {
  it('renders theme-aware framed 403 illustration with valid responsive sizing', async () => {
    const wrapper = mount(Fallback, {
      props: {
        description: '暂无权限访问当前页面',
        status: '403',
        title: '暂无访问权限',
      },
    });

    await vi.waitFor(async () => {
      await flushPromises();
      expect(wrapper.find('svg[viewBox="0 0 360 240"]').exists()).toBe(true);
    });

    const svg = wrapper.get('svg[viewBox="0 0 360 240"]');
    expect(svg.classes()).toContain('md:w-1/3');
    expect(svg.classes()).not.toContain('md:1/3');

    const markup = svg.html();
    expect(markup).toContain('hsl(var(--popover))');
    expect(markup).toContain('hsl(var(--border))');
    expect(markup).toContain('hsl(var(--primary))');
    expect(markup).not.toContain('#f2f2f2');
  });

  it('uses md:w-1/3 on custom image prop and allows #icon slot override', () => {
    const imageWrapper = mount(Fallback, {
      props: {
        image: 'https://example.com/403.png',
        title: '403',
      },
    });
    const img = imageWrapper.get('img');
    expect(img.classes()).toContain('md:w-1/3');
    expect(img.classes()).not.toContain('md:1/3');

    const slotWrapper = mount(Fallback, {
      props: {
        image: 'https://example.com/403.png',
        status: '403',
      },
      slots: {
        icon: '<div data-testid="custom-fallback-icon">Custom Icon</div>',
      },
    });
    expect(
      slotWrapper.find('[data-testid="custom-fallback-icon"]').exists(),
    ).toBe(true);
    expect(slotWrapper.find('img').exists()).toBe(false);
  });
});
