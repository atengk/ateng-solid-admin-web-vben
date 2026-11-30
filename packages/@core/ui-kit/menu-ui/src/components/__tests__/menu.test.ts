import type { MenuRecordRaw } from '@vben-core/typings';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { describe, expect, it } from 'vitest';

import MenuView from '../../menu.vue';

const RouterLinkStub = defineComponent({
  name: 'RouterLink',
  props: {
    custom: { default: false, type: Boolean },
    to: { default: '', type: [Object, String] },
  },
  setup(_props, { slots }) {
    return () => slots.default?.({ href: '#' });
  },
});

describe('menu defaultOpeneds behavior', () => {
  it('expands all defaultOpeneds groups when non-accordion menus load asynchronously and respects manual toggle', async () => {
    const menusRef = ref<MenuRecordRaw[]>([]);
    const defaultOpenedsRef = ref<string[]>([]);

    const Host = defineComponent({
      setup() {
        return () =>
          h(MenuView, {
            accordion: false,
            defaultActive: '/dashboard',
            defaultOpeneds: defaultOpenedsRef.value,
            menus: menusRef.value,
            mode: 'vertical',
          });
      },
    });

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({ render: () => h(Host) });
    app.component('RouterLink', RouterLinkStub);
    app.mount(container);

    try {
      // 模拟异步动态路由到达
      menusRef.value = [
        { name: '工作台', path: '/dashboard' },
        {
          children: [{ name: '用户管理', path: '/system/user' }],
          name: '系统管理',
          path: '/system',
        },
        {
          children: [{ name: '登录日志', path: '/audit/login-log' }],
          name: '审计安全',
          path: '/audit',
        },
      ];
      defaultOpenedsRef.value = ['/system', '/audit'];
      await nextTick();
      await nextTick();

      const subMenuNodes = [...container.querySelectorAll('.vben-sub-menu')];
      expect(subMenuNodes).toHaveLength(2);
      expect(subMenuNodes[0]?.classList.contains('is-opened')).toBe(true);
      expect(subMenuNodes[1]?.classList.contains('is-opened')).toBe(true);

      // 手动点击收起首个目录，后续保持收起状态不强制重开
      const firstHeader = subMenuNodes[0]?.querySelector(
        '.vben-sub-menu-content',
      ) as HTMLElement | null;
      firstHeader?.click();
      await nextTick();
      expect(subMenuNodes[0]?.classList.contains('is-opened')).toBe(false);
      expect(subMenuNodes[1]?.classList.contains('is-opened')).toBe(true);
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
