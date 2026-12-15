import type { SolidModuleDescriptor } from '#/extensions';

/**
 * VBen {@code ext-sso-server} 企业统一身份源（OAuth 2.0 / OIDC 1.0 Core IdP）模块自注册描述符（核心零静态依赖）：
 * 注册全屏零菜单认证豁免授权确认页 `/sso/consent` 与个人中心「已授权应用」页签，
 * `61000` 三 Tab 管理台页面按 `views/index.vue` -> `/ext/sso-server/index.vue` 动态菜单公约自动解析。
 *
 * @author Ateng
 * @since 2026-12-15
 */
const extSsoServerModuleDescriptor: SolidModuleDescriptor = {
  id: 'sso-server',
  name: '统一身份源',
  protectedRoutes: [
    {
      component: () => import('./views/consent.vue'),
      meta: {
        allowZeroMenuAuth: true,
        hideInBreadcrumb: true,
        hideInMenu: true,
        hideInTab: true,
        noBasicLayout: true,
        title: '应用授权确认',
      },
      name: 'ExtSsoServerConsent',
      path: '/sso/consent',
    },
  ],
  slots: [
    {
      allowZeroMenuAuth: true,
      isAvailable: (context) => context.hasExtension('sso-server'),
      key: 'sso-grants',
      label: '已授权应用',
      loader: () => import('./components/profile-sso-grants-tab.vue'),
      order: 30,
      target: 'profile-tab',
    },
  ],
};

export default extSsoServerModuleDescriptor;
