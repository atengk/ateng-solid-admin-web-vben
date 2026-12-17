import type { SolidModuleDescriptor } from '#/extensions';

/**
 * 企业动态多语言治理扩展（ext-i18n）VBen 生态端模块自注册描述符（零核心静态依赖）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
const extI18nModuleDescriptor: SolidModuleDescriptor = {
  id: 'i18n',
  name: '多语言治理',
  slots: [
    {
      key: 'i18n-login-locale-switcher',
      label: '登录页多语言切换',
      loader: () => import('./components/i18n-locale-switcher-slot.vue'),
      order: 10,
      target: 'login-header-right',
    },
    {
      key: 'i18n-header-locale-switcher',
      label: '顶栏多语言切换',
      loader: () => import('./components/i18n-locale-switcher-slot.vue'),
      order: 20,
      target: 'header-right',
    },
  ],
};

export default extI18nModuleDescriptor;
