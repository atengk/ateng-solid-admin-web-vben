import type { SolidModuleDescriptor } from '#/extensions';

import { parsePublicSocialProviders, SOCIAL_CALLBACK_PATH } from './api';

/**
 * 第三方社交登录、首登实名绑定与个人中心解绑 VBen 模块自注册描述符（核心零静态依赖）。
 *
 * @author Ateng
 * @since 2026-12-08
 */
const extAuthSocialModule: SolidModuleDescriptor = {
  id: 'auth-social',
  name: '社交登录',
  publicRoutes: [
    {
      component: () => import('./views/SocialCallbackView.vue'),
      meta: {
        title: '社交账号授权回调',
      },
      name: 'ExtAuthSocialCallback',
      path: SOCIAL_CALLBACK_PATH,
    },
  ],
  slots: [
    {
      isAvailable: (context) =>
        context.hasExtension('auth-social') &&
        parsePublicSocialProviders(
          context.loginExtensionMetadata['auth-social'],
        ).length > 0,
      key: 'social-login',
      loader: () => import('./components/SocialLoginExtra.vue'),
      order: 10,
      target: 'login-extra',
    },
    {
      isAvailable: (context) => context.hasExtension('auth-social'),
      key: 'social',
      label: '社交账号绑定',
      loader: () => import('./components/SocialProfileTab.vue'),
      order: 20,
      target: 'profile-tab',
    },
  ],
};

export default extAuthSocialModule;
