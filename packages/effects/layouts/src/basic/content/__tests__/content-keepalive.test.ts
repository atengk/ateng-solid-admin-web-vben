import type { RouteRecordRaw } from 'vue-router';

import { createApp, defineComponent, h, nextTick, watch } from 'vue';
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  useRoute,
} from 'vue-router';

import { updatePreferences } from '@vben/preferences';
import { getTabKey, initStores, useTabbarStore } from '@vben/stores';
import { cloneDeep, resetStaticRoutes } from '@vben/utils';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { transformComponent } from '../../../hooks';
import LayoutContent from '../content.vue';

/**
 * 复现与回归验证 `LayoutContent` 在动态路由重建、组件复用与 `<Transition>` + `<KeepAlive>` 嵌套下
 * 触发 `parentComponent.ctx.deactivate is not a function` 运行时崩溃的场景。
 *
 * @author Ateng
 * @since 2026-11-30
 */

const DashboardComp = defineComponent({
  name: 'DashboardStub',
  setup: () => () => h('div', { 'data-testid': 'page-dashboard' }, 'Dashboard'),
});

function createStaticRoutes(
  LayoutShell: ReturnType<typeof defineComponent>,
): RouteRecordRaw[] {
  return [
    {
      children: [
        {
          component: () => Promise.resolve(DashboardComp),
          meta: { affixTab: true, keepAlive: true, title: '工作台' },
          name: 'Dashboard',
          path: '/dashboard',
        },
      ],
      component: () => Promise.resolve(LayoutShell),
      name: 'Root',
      path: '/',
      redirect: '/dashboard',
    },
    {
      component: {
        render: () => h('div', { 'data-testid': 'page-404' }, '404'),
      },
      meta: { hideInTab: true, title: '404' },
      name: 'FallbackNotFound',
      path: '/:path(.*)*',
    },
  ];
}

function createSysMenuComponent() {
  return defineComponent({
    name: 'SysMenu',
    setup: () => () => h('div', { 'data-testid': 'page-sys-menu' }, '菜单管理'),
  });
}

function createSysPostComponent() {
  return defineComponent({
    name: 'SysPost',
    setup: () => () => h('div', { 'data-testid': 'page-sys-post' }, '岗位管理'),
  });
}

function createSysUserComponent() {
  return defineComponent({
    name: 'SysUser',
    setup: () => () => h('div', { 'data-testid': 'page-sys-user' }, '用户管理'),
  });
}

function createOnlineSessionComponent() {
  return defineComponent({
    name: 'OnlineSession',
    setup: () => () => h('div', { 'data-testid': 'page-online' }, '在线会话'),
  });
}

async function flushUi() {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  await nextTick();
}

async function mountLayoutContentHarness() {
  const capturedErrors: unknown[] = [];

  const LayoutShell = defineComponent({
    name: 'LayoutShellStub',
    setup() {
      const route = useRoute();
      const tabbarStore = useTabbarStore();

      watch(
        () => route.fullPath,
        () => {
          const matchedMeta = route.matched[route.matched.length - 1]?.meta;
          tabbarStore.addTab({
            ...route,
            key: getTabKey(route),
            meta: matchedMeta || route.meta,
          });
        },
        { immediate: true },
      );

      return () => h(LayoutContent);
    },
  });

  const staticRoutes = createStaticRoutes(LayoutShell);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: cloneDeep(staticRoutes),
  });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .fade-slide-enter-active,
    .fade-slide-leave-active {
      transition: opacity 40ms ease;
    }
  `;
  document.head.append(styleEl);

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(RouterView) });
  app.config.errorHandler = (err) => {
    capturedErrors.push(err);
  };
  await initStores(app, { namespace: `content-ka-${Date.now()}` });
  app.use(router);

  updatePreferences({
    tabbar: { enable: true, keepAlive: true },
    transition: { enable: true, name: 'fade-slide' },
  });

  await router.push('/dashboard');
  await router.isReady();
  app.mount(container);
  await flushUi();

  return {
    app,
    capturedErrors,
    cleanup: () => {
      app.unmount();
      container.remove();
      styleEl.remove();
    },
    container,
    router,
    staticRoutes,
    tabbarStore: useTabbarStore(),
  };
}

describe('layoutContent KeepAlive & Transition navigation stability', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('switches cleanly from a dynamic route reusing a keepAlive page component back to SysMenu without deactivate crash', async () => {
    const {
      capturedErrors,
      cleanup,
      container,
      router,
      staticRoutes,
      tabbarStore,
    } = await mountLayoutContentHarness();

    const SysMenuComp = createSysMenuComponent();
    const SysPostComp = createSysPostComponent();

    const mountDynamicRoutes = (includeQaMenu: boolean) => {
      resetStaticRoutes(router, staticRoutes);
      const staticRoot = staticRoutes.find((item) => item.name === 'Root');
      if (staticRoot) {
        if (router.hasRoute('Root')) {
          router.removeRoute('Root');
        }
        const rootClone = cloneDeep(staticRoot);
        rootClone.children = rootClone.children ?? [];
        rootClone.children.push(
          {
            // 复现 @vben/access generateRoutes 对 keepAlive 路由每次重建生成新包装组件实例的行为
            component: async () =>
              defineComponent({
                name: 'SysMenu',
                setup: () => () => h(SysMenuComp),
              }),
            meta: { keepAlive: true, title: '菜单管理' },
            name: 'SysMenu',
            path: '/system/menu',
          },
          {
            component: async () =>
              defineComponent({
                name: 'SysPost',
                setup: () => () => h(SysPostComp),
              }),
            meta: { keepAlive: true, title: '岗位管理' },
            name: 'SysPost',
            path: '/system/post',
          },
        );
        if (includeQaMenu) {
          rootClone.children.push({
            component: async () =>
              defineComponent({
                name: 'QaSubMenu',
                setup: () => () => h(SysPostComp),
              }),
            meta: { keepAlive: true, title: 'QA子菜单' },
            name: 'QaSubMenu',
            path: '/qa-menu/sub',
          });
        }
        router.addRoute(rootClone);
      }
    };

    try {
      mountDynamicRoutes(false);
      await router.push('/system/menu');
      await flushUi();

      // 模拟在菜单管理新增动态子菜单并重建路由后进入 /qa-menu/sub
      mountDynamicRoutes(true);
      await router.push('/qa-menu/sub');
      await flushUi();
      expect(
        container.querySelector('[data-testid="page-sys-post"]'),
      ).not.toBeNull();

      // 切回 /system/menu：不应发生 parentComponent.ctx.deactivate 崩溃或双视图残留
      await router.push('/system/menu');
      await flushUi();
      await new Promise((resolve) => setTimeout(resolve, 100));
      await flushUi();

      expect(capturedErrors).toEqual([]);
      expect(tabbarStore.tabs.some((tab) => tab.path === '/system/menu')).toBe(
        true,
      );
      expect(
        container.querySelector('[data-testid="page-sys-menu"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="page-sys-post"]'),
      ).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('switches from non-keepAlive route back to keepAlive route after dynamic route reset without deactivate crash', async () => {
    const {
      capturedErrors,
      cleanup,
      container,
      router,
      staticRoutes,
      tabbarStore,
    } = await mountLayoutContentHarness();

    const SysUserComp = createSysUserComponent();
    const OnlineComp = createOnlineSessionComponent();

    const mountTenantRoutes = (includeOnline: boolean) => {
      resetStaticRoutes(router, staticRoutes);
      const staticRoot = staticRoutes.find((item) => item.name === 'Root');
      if (staticRoot) {
        if (router.hasRoute('Root')) {
          router.removeRoute('Root');
        }
        const rootClone = cloneDeep(staticRoot);
        rootClone.children = rootClone.children ?? [];
        rootClone.children.push({
          component: async () =>
            defineComponent({
              name: 'SysUser',
              setup: () => () => h(SysUserComp),
            }),
          meta: { keepAlive: true, title: '用户管理' },
          name: 'SysUser',
          path: '/system/user',
        });
        if (includeOnline) {
          rootClone.children.push({
            component: async () => OnlineComp,
            meta: { keepAlive: false, title: '在线会话' },
            name: 'OnlineSession',
            path: '/system/online',
          });
        }
        router.addRoute(rootClone);
      }
    };

    try {
      mountTenantRoutes(true);
      await router.push('/system/user');
      await flushUi();

      // 模拟跨租户切换：清理页签并卸载重装路由，再切回平台默认租户
      tabbarStore.tabs = tabbarStore.tabs.filter((tab) =>
        Boolean(tab.meta?.affixTab),
      );
      await tabbarStore.updateCacheTabs();
      mountTenantRoutes(false);
      await router.push('/dashboard');
      await flushUi();

      // 切回平台默认租户（重新挂载 SysUser 和 OnlineSession）
      tabbarStore.tabs = tabbarStore.tabs.filter((tab) =>
        Boolean(tab.meta?.affixTab),
      );
      await tabbarStore.updateCacheTabs();
      mountTenantRoutes(true);
      await router.push('/system/online');
      await flushUi();
      expect(
        container.querySelector('[data-testid="page-online"]'),
      ).not.toBeNull();

      // 从 keepAlive=false 的 /system/online 切回 keepAlive=true 的 /system/user
      await router.push('/system/user');
      await flushUi();
      await new Promise((resolve) => setTimeout(resolve, 100));
      await flushUi();

      expect(capturedErrors).toEqual([]);
      expect(tabbarStore.tabs.some((tab) => tab.path === '/system/user')).toBe(
        true,
      );
      expect(
        container.querySelector('[data-testid="page-sys-user"]'),
      ).not.toBeNull();
      expect(container.querySelector('[data-testid="page-online"]')).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('aligns transformComponent name with route.name without mutating shared component definitions', () => {
    const SharedPost = defineComponent({
      name: 'SysPost',
      setup: () => () => h('div', 'post'),
    });
    const postVNode = h(SharedPost);
    const qaVNode = h(SharedPost);

    const sameNameResult = transformComponent(postVNode, {
      name: 'SysPost',
    } as never);
    const aliasedResult = transformComponent(qaVNode, {
      name: 'QaSubMenu',
    } as never);
    const aliasedResultAgain = transformComponent(h(SharedPost), {
      name: 'QaSubMenu',
    } as never);

    expect(sameNameResult).toBe(postVNode);
    expect((aliasedResult?.type as { name?: string })?.name).toBe('QaSubMenu');
    expect(aliasedResult?.type).toBe(aliasedResultAgain?.type);
    expect(SharedPost.name).toBe('SysPost');
  });

  it('switches cleanly when an existing keepAlive route changes its underlying component on route rebuild', async () => {
    const { capturedErrors, cleanup, container, router, staticRoutes } =
      await mountLayoutContentHarness();

    const SysPostComp = createSysPostComponent();
    const SysUserComp = createSysUserComponent();

    const mountRouteWithComponent = (
      comp: ReturnType<typeof defineComponent>,
    ) => {
      resetStaticRoutes(router, staticRoutes);
      const staticRoot = staticRoutes.find((item) => item.name === 'Root');
      if (staticRoot) {
        if (router.hasRoute('Root')) {
          router.removeRoute('Root');
        }
        const rootClone = cloneDeep(staticRoot);
        rootClone.children = rootClone.children ?? [];
        rootClone.children.push({
          component: async () => comp,
          meta: { keepAlive: true, title: '复用菜单' },
          name: 'QaSubMenu',
          path: '/qa-menu/sub',
        });
        router.addRoute(rootClone);
      }
    };

    try {
      mountRouteWithComponent(SysPostComp);
      await router.push('/qa-menu/sub');
      await flushUi();
      expect(
        container.querySelector('[data-testid="page-sys-post"]'),
      ).not.toBeNull();

      await router.push('/dashboard');
      await flushUi();

      // 修改同路由名/同路径菜单指向新组件，切回时不触发 deactivate 崩溃且正确渲染新组件
      mountRouteWithComponent(SysUserComp);
      await router.push('/qa-menu/sub');
      await flushUi();

      expect(capturedErrors).toEqual([]);
      expect(
        container.querySelector('[data-testid="page-sys-user"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="page-sys-post"]'),
      ).toBeNull();
    } finally {
      cleanup();
    }
  });
});
