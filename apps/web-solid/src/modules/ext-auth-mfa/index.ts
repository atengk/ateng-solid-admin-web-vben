import type { SolidModuleDescriptor } from '#/extensions';

/**
 * VBen {@code ext-auth-mfa} 多因素认证模块自注册描述符（核心零静态依赖）：
 * 异步挂载登录挑战（`login-challenge`）与个人中心 MFA 管理（`profile-tab`）双核心壳位，
 * `54000` 管理台台账页面按 `views/index.vue` -> `/ext/auth-mfa/index.vue` 动态菜单公约自动解析。
 *
 * @author Ateng
 * @since 2026-12-11
 */
const extAuthMfaModuleDescriptor: SolidModuleDescriptor = {
  id: 'auth-mfa',
  name: '多因素认证',
  slots: [
    {
      isAvailable: (context) => context.hasExtension('auth-mfa'),
      key: 'mfa',
      label: '多因素认证',
      loader: () => import('./components/MfaLoginChallenge.vue'),
      order: 10,
      target: 'login-challenge',
    },
    {
      isAvailable: (context) => context.hasExtension('auth-mfa'),
      key: 'mfa',
      label: '多因素认证',
      loader: () => import('./components/MfaProfileTab.vue'),
      order: 25,
      target: 'profile-tab',
    },
  ],
};

export default extAuthMfaModuleDescriptor;
