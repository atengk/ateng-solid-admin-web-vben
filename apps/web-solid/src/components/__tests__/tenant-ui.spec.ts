import type { AdminProfileVO, TenantOptionVO } from '#/api';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { preferences } from '@vben/preferences';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TenantObserveBanner, TenantSwitcher } from '#/components';
import { useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

const tenantUiApiMocks = vi.hoisted(() => ({
  getTenantOptionsApi: vi.fn<() => Promise<TenantOptionVO[]>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getTenantOptionsApi: tenantUiApiMocks.getTenantOptionsApi,
  };
});

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    nickname: '平台超管',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1',
    username: 'superadmin',
    ...overrides,
  };
}

async function mountTenantUiHarness(namespace: string) {
  const testRouter = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        component: { render: () => h('div') },
        name: 'Dashboard',
        path: '/dashboard',
      },
      {
        component: { render: () => h('div') },
        name: 'Profile',
        path: '/profile',
      },
    ],
  });
  await testRouter.push('/dashboard');
  await testRouter.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({
    render: () => h('div', [h(TenantSwitcher), h(TenantObserveBanner)]),
  });
  await initStores(app, { namespace });
  app.use(testRouter);
  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    testRouter,
  };
}

describe('tenantSwitcher & TenantObserveBanner UI behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    registerSolidIcons();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hides switcher and banner when tenantEnabled is false, and shows readonly capsule for tenant users', async () => {
    const { cleanup, container } =
      await mountTenantUiHarness('tenant-ui-normal');

    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();

      // 1. 单租户模式关闭 ➔ 均不渲染
      authStore.setTenantEnabled(false);
      tenantStore.initForUser(createSampleProfile({ tenantEnabled: false }));
      await nextTick();

      expect(
        container.querySelector('[data-testid="tenant-switch-trigger"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="tenant-readonly-capsule"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="tenant-observe-banner"]'),
      ).toBeNull();

      // 2. 开启多租户的普通租户用户 ➔ 仅只读胶囊，无切换器与观察态警示条
      authStore.setTenantEnabled(true);
      tenantStore.initForUser(
        createSampleProfile({
          roles: ['tenant_admin'],
          tenantId: '1001',
          tenantName: '华东示例租户',
        }),
      );
      await nextTick();

      expect(
        container.querySelector('[data-testid="tenant-switch-trigger"]'),
      ).toBeNull();
      const capsule = container.querySelector(
        '[data-testid="tenant-readonly-capsule"]',
      );
      expect(capsule).not.toBeNull();
      expect(capsule?.textContent).toContain('华东示例租户');
      expect(
        container.querySelector('[data-testid="tenant-observe-banner"]'),
      ).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('allows super_admin to filter/switch tenant, renders observe banner keeping static brand, and resets to 0', async () => {
    tenantUiApiMocks.getTenantOptionsApi.mockResolvedValue([
      { id: '1001', tenantCode: 'T1001', tenantName: '华东示例租户' },
      { id: '1002', tenantCode: 'T1002', tenantName: '华南制造租户' },
    ]);

    const { cleanup, container, testRouter } =
      await mountTenantUiHarness('tenant-ui-super');

    try {
      const authStore = useAuthStore();
      const tenantStore = useTenantStore();
      const accessStore = useAccessStore();
      const userStore = useUserStore();

      accessStore.setAccessToken('tok-super');
      authStore.setTenantEnabled(true);
      const superProfile = createSampleProfile();
      userStore.setUserInfo({
        avatar: '',
        homePath: '/dashboard',
        realName: superProfile.nickname,
        roles: superProfile.roles,
        userId: superProfile.userId,
        username: superProfile.username,
      });
      tenantStore.initForUser(superProfile);
      await tenantStore.loadTenantOptions();
      await nextTick();

      const switchSpy = vi.spyOn(tenantStore, 'switchTenant');
      const resetSpy = vi.spyOn(tenantStore, 'resetToPlatform');
      switchSpy.mockImplementation(async (targetId) => {
        if (targetId === '0') {
          tenantStore.recoverToDefaultTenant();
        } else {
          localStorage.setItem('solid-vben-active-tenant-id', targetId);
          tenantStore.initForUser(
            createSampleProfile({
              tenantId: targetId,
              tenantName: '华东示例租户',
            }),
          );
        }
        return true;
      });
      resetSpy.mockImplementation(async () => {
        tenantStore.recoverToDefaultTenant();
        return true;
      });

      const trigger = container.querySelector(
        '[data-testid="tenant-switch-trigger"]',
      ) as HTMLButtonElement | null;
      expect(trigger).not.toBeNull();
      expect(trigger?.textContent).toContain('平台默认租户');

      const originalAppName = preferences.app.name;
      const originalLogoSource = preferences.logo.source;

      // 点击触发浮层，检索并选中 1001
      trigger?.click();
      await nextTick();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="tenant-search-input"]'),
        ).not.toBeNull();
      });

      const searchInput = document.body.querySelector(
        '[data-testid="tenant-search-input"]',
      ) as HTMLInputElement;
      searchInput.value = '华东';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();

      expect(
        document.body.querySelector('[data-testid="tenant-option-1002"]'),
      ).toBeNull();
      const targetBtn = document.body.querySelector(
        '[data-testid="tenant-option-1001"]',
      ) as HTMLButtonElement | null;
      expect(targetBtn).not.toBeNull();
      targetBtn?.click();

      await vi.waitFor(() => {
        expect(switchSpy).toHaveBeenCalledWith('1001', testRouter);
        expect(tenantStore.isObservingTenant).toBe(true);
      });
      await nextTick();

      // 观察态警示条展示当前租户与 X-Tenant-Id，品牌标识静态不变
      const banner = container.querySelector(
        '[data-testid="tenant-observe-banner"]',
      );
      expect(banner).not.toBeNull();
      expect(banner?.textContent).toContain('华东示例租户');
      expect(banner?.textContent).toContain('X-Tenant-Id: 1001');
      expect(preferences.app.name).toBe(originalAppName);
      expect(preferences.logo.source).toBe(originalLogoSource);

      // 一键切回平台默认租户 '0'
      const resetBtn = container.querySelector(
        '[data-testid="tenant-observe-reset-btn"]',
      ) as HTMLButtonElement | null;
      expect(resetBtn).not.toBeNull();
      resetBtn?.click();

      await vi.waitFor(() => {
        expect(resetSpy).toHaveBeenCalledWith(testRouter);
        expect(tenantStore.isObservingTenant).toBe(false);
        expect(
          container.querySelector('[data-testid="tenant-observe-banner"]'),
        ).toBeNull();
      });
    } finally {
      cleanup();
    }
  });
});
