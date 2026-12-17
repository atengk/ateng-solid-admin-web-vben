import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores } from '@vben/stores';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoginSloganIllustration } from '#/components';
import { setupI18n } from '#/locales';
import enAuth from '#/locales/langs/en-US/authentication.json';
import enPage from '#/locales/langs/en-US/page.json';
import zhAuth from '#/locales/langs/zh-CN/authentication.json';
import zhPage from '#/locales/langs/zh-CN/page.json';

import { version as packageVersion } from '../../package.json';

const capturedProps = vi.hoisted(() => ({
  authLayout: null as null | Record<string, unknown>,
  basicLayout: null as null | Record<string, unknown>,
  userMenus: [] as Array<{
    handler?: () => void;
    icon?: unknown;
    text: string;
  }>,
}));

vi.mock('@vben/layouts', () => {
  const AuthenticationColorToggle = defineComponent({
    name: 'AuthenticationColorToggleStub',
    setup: () => () => h('div'),
  });

  const AuthenticationLayoutToggle = defineComponent({
    name: 'AuthenticationLayoutToggleStub',
    setup: () => () => h('div'),
  });

  const AuthPageLayout = defineComponent({
    name: 'AuthPageLayoutStub',
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      capturedProps.authLayout = { ...attrs };
      return () =>
        h('div', { 'data-testid': 'auth-page-layout-stub' }, [
          slots.toolbar?.(),
          slots.slogan?.(),
          slots.default?.(),
          slots.copyright?.(),
        ]);
    },
  });

  const ThemeToggle = defineComponent({
    name: 'ThemeToggleStub',
    setup: () => () => h('div'),
  });

  const BasicLayout = defineComponent({
    name: 'BasicLayoutStub',
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      capturedProps.basicLayout = { ...attrs };
      return () =>
        h('div', { 'data-testid': 'basic-layout-stub' }, [
          slots['user-dropdown']?.(),
        ]);
    },
  });

  const LockScreen = defineComponent({
    name: 'LockScreenStub',
    setup: () => () => h('div'),
  });

  const UserDropdown = defineComponent({
    name: 'UserDropdownStub',
    props: {
      menus: {
        default: () => [],
        type: Array,
      },
    },
    setup(props) {
      capturedProps.userMenus = props.menus as Array<{
        handler?: () => void;
        icon?: unknown;
        text: string;
      }>;
      return () =>
        h(
          'div',
          { 'data-testid': 'user-dropdown-stub' },
          capturedProps.userMenus.map((item) =>
            h(
              'button',
              {
                'data-testid': `user-menu-${item.text}`,
                onClick: () => item.handler?.(),
                type: 'button',
              },
              item.text,
            ),
          ),
        );
    },
  });

  return {
    AuthenticationColorToggle,
    AuthenticationLayoutToggle,
    AuthPageLayout,
    BasicLayout,
    LockScreen,
    ThemeToggle,
    UserDropdown,
  };
});

/**
 * 实例品牌字标、透明 Favicon、登录页标语插画与右上角改密入口单测。
 *
 * @author Ateng
 * @since 2026-11-30
 */
describe('brand lockup, transparent favicon, auth slogan, and user dropdown menu', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const webSolidRoot = resolve(currentDir, '../..');

  afterEach(() => {
    capturedProps.authLayout = null;
    capturedProps.basicLayout = null;
    capturedProps.userMenus = [];
  });

  it('keeps Ateng Solid branding, custom zh-CN/en-US slogans, change-password locale, and transparent favicon', () => {
    expect(zhAuth.pageTitle).toBe('稳固底座 · 精密治理');
    expect(zhAuth.pageDesc).toBe('企业级统一认证、多租户与系统运维工作台');
    expect(enAuth.pageTitle.length).toBeGreaterThan(0);
    expect(enAuth.pageDesc.length).toBeGreaterThan(0);
    expect(zhPage.auth.changePassword).toBe('修改密码');
    expect(enPage.auth.changePassword).toBe('Change Password');

    const envContent = readFileSync(resolve(webSolidRoot, '.env'), 'utf8');
    const envExampleContent = readFileSync(
      resolve(webSolidRoot, '.env.example'),
      'utf8',
    );
    expect(envContent).toContain('VITE_APP_TITLE=Ateng Solid 管理后台');
    expect(envExampleContent).toContain('VITE_APP_TITLE=Ateng Solid 管理后台');

    const faviconSvg = readFileSync(
      resolve(webSolidRoot, 'public/favicon.svg'),
      'utf8',
    );
    expect(faviconSvg).not.toContain('<rect');
    expect(faviconSvg).toContain('prefers-color-scheme: dark');
    expect(faviconSvg).toContain('#1d4ed8');
  });

  it('renders custom LoginSloganIllustration SVG and passes Ateng Solid branding to AuthLayout', async () => {
    const { default: AuthLayout } = await import('#/layouts/auth.vue');
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: { render: () => h('div') }, path: '/auth/login' }],
    });
    await router.push('/auth/login');
    await router.isReady();

    const app = createApp({ render: () => h(AuthLayout) });
    await setupI18n(app);
    await initStores(app, { namespace: 'auth-layout-brand-test' });
    app.use(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);
    await nextTick();

    try {
      expect(
        capturedProps.authLayout?.['app-name'] ??
          capturedProps.authLayout?.appName,
      ).toBe('Ateng Solid');
      expect(
        capturedProps.authLayout?.['page-title'] ??
          capturedProps.authLayout?.pageTitle,
      ).toBe('稳固底座 · 精密治理');
      expect(
        container.querySelector('[data-testid="auth-toolbar"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="login-slogan-illustration"]'),
      ).not.toBeNull();
      const expectedVersion = packageVersion.startsWith('v')
        ? packageVersion
        : `v${packageVersion}`;
      expect(
        container
          .querySelector('[data-testid="auth-footer-version"]')
          ?.textContent?.trim(),
      ).toBe(expectedVersion);
    } finally {
      app.unmount();
      container.remove();
    }

    const soloApp = createApp({ render: () => h(LoginSloganIllustration) });
    const soloContainer = document.createElement('div');
    document.body.append(soloContainer);
    soloApp.mount(soloContainer);
    expect(soloContainer.querySelector('svg')).not.toBeNull();
    soloApp.unmount();
    soloContainer.remove();
  });

  it('mounts BasicLayout with Ateng Solid logoText and UserDropdown change-password navigation', async () => {
    const { default: BasicLayoutView } = await import('#/layouts/basic.vue');
    const router = createRouter({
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
    await router.push('/dashboard');
    await router.isReady();

    const app = createApp({ render: () => h(BasicLayoutView) });
    await setupI18n(app);
    await initStores(app, { namespace: 'basic-layout-brand-test' });
    app.use(router);

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);
    await nextTick();

    try {
      expect(
        capturedProps.basicLayout?.['logo-text'] ??
          capturedProps.basicLayout?.logoText,
      ).toBe('Ateng Solid');

      const menuTexts = capturedProps.userMenus.map((item) => item.text);
      expect(menuTexts).toContain('个人中心');
      expect(menuTexts).toContain('修改密码');

      const changePasswordBtn = container.querySelector(
        '[data-testid="user-menu-修改密码"]',
      ) as HTMLButtonElement | null;
      expect(changePasswordBtn).not.toBeNull();
      changePasswordBtn?.click();

      await vi.waitFor(() => {
        expect(router.currentRoute.value.name).toBe('Profile');
        expect(router.currentRoute.value.query).toEqual({ tab: 'password' });
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
