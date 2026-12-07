import type { SolidModuleDescriptor } from '#/extensions';

/**
 * 邮箱与短信验证码登录扩展模块 VBen 自注册描述符（挂载 `login-tab` 平级页签壳位）。
 *
 * @author Ateng
 * @since 2026-12-07
 */
const extAuthOtpModule: SolidModuleDescriptor = {
  id: 'auth-otp',
  name: '验证码登录',
  slots: [
    {
      isAvailable: (context) => context.enabledGrantTypes.includes('sms'),
      key: 'sms',
      label: '短信登录',
      loader: () => import('./components/OtpLoginTab.vue'),
      order: 10,
      target: 'login-tab',
    },
    {
      isAvailable: (context) => context.enabledGrantTypes.includes('email'),
      key: 'email',
      label: '邮箱登录',
      loader: () => import('./components/OtpLoginTab.vue'),
      order: 20,
      target: 'login-tab',
    },
  ],
};

export default extAuthOtpModule;
