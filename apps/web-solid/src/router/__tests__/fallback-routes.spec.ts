import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '#/router/routes';
import { useAuthStore } from '#/store';
import ForbiddenView from '#/views/_core/fallback/forbidden.vue';
import NotFoundView from '#/views/_core/fallback/not-found.vue';

/**
 * `/403` 与 `/404` 条件工作区嵌入布局及分流按钮行为单元测试。
 *
 * @author Ateng
 * @since 2026-11-30
 */

vi.mock('@iconify/vue', () => ({
  Icon: {
    render: () => h('span', { class: 'mock-icon' }),
  },
  addCollection: vi.fn(),
  addIcon: vi.fn(),
  listIcons: vi.fn(() => []),
}));

vi.mock('#/layouts/basic.vue', () => ({
  default: {
    render: () =>
      h('div', { 'data-testid': 'mock-basic-layout' }, [h(RouterView)]),
  },
}));

vi.mock('#/layouts/auth.vue', () => ({
  default: {
    render: () => h('div', { 'data-testid': 'mock-auth-layout' }),
  },
}));

vi.mock('#/views/dashboard/index.vue', () => ({
  default: {
    render: () => h('div', { 'data-testid': 'mock-dashboard-view' }),
  },
}));

describe('fallback routes conditional layout & actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('keeps static leaf route names and hideInTab meta under FallbackLayout', () => {
    expect(ForbiddenView).toBeTruthy();
    expect(NotFoundView).toBeTruthy();

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });

    const resolved403 = router.resolve('/403');
    expect(resolved403.name).toBe('Forbidden');
    expect(resolved403.meta.hideInTab).toBe(true);
    expect(resolved403.matched[0]?.name).toBe('ForbiddenLayout');

    const resolved404 = router.resolve('/not-existing/resource');
    expect(resolved404.name).toBe('FallbackNotFound');
    expect(resolved404.meta.hideInTab).toBe(true);
    expect(resolved404.matched[0]?.name).toBe('FallbackNotFoundLayout');
  });

  it('embeds BasicLayout for authenticated users with menus on /403 and /404 while preserving fullscreen zero-menu isolation', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [...routes],
    });

    await router.push('/403');
    await router.isReady();

    const app = createApp({ render: () => h(RouterView) });
    await initStores(app, { namespace: 'fallback-layout-test' });
    app.use(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    accessStore.setAccessToken('tok-admin');
    authStore.setHasAccessibleMenus(true);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      // 1. 正常已登录且有菜单态访问 /403：嵌入 BasicLayout，主操作为返回工作台 + 返回上一页
      await nextTick();
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="mock-basic-layout"]'),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="forbidden-home-btn"]'),
        ).not.toBeNull();
      });
      expect(
        container.querySelector('[data-testid="forbidden-back-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="forbidden-logout-btn"]'),
      ).toBeNull();

      // 2. 正常已登录且有菜单态访问未知路径（/404）：嵌入 BasicLayout，显示中文标题与双返回按钮
      await router.push('/unknown-page-check');
      await nextTick();
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="notfound-home-btn"]'),
        ).not.toBeNull();
      });
      expect(
        container.querySelector('[data-testid="mock-basic-layout"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="notfound-back-btn"]'),
      ).not.toBeNull();
      expect(container.textContent).toContain('404 · 页面不存在');

      // 3. 零菜单账号访问 /403：剥离 BasicLayout 保持全屏安全隔离，仅展示 [个人中心] 与 [退出登录]
      authStore.setHasAccessibleMenus(false);
      await router.push('/403');
      await nextTick();
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="forbidden-profile-btn"]'),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="forbidden-logout-btn"]'),
        ).not.toBeNull();
      });
      expect(
        container.querySelector('[data-testid="mock-basic-layout"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="forbidden-home-btn"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="forbidden-back-btn"]'),
      ).toBeNull();

      const profileBtn = container.querySelector(
        '[data-testid="forbidden-profile-btn"]',
      ) as HTMLButtonElement | null;
      profileBtn?.click();
      await vi.waitFor(() => {
        expect(router.currentRoute.value.path).toBe('/profile');
      });
      await router.push('/403');
      await nextTick();

      // 4. 未登录态留在 /403：不嵌入 BasicLayout
      accessStore.setAccessToken(null);
      await nextTick();
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="mock-basic-layout"]'),
        ).toBeNull();
      });
    } finally {
      app.unmount();
      container.remove();
    }
  }, 15_000);
});
