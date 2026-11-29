import { defineOverridesPreferences } from '@vben/preferences';

/**
 * 实例品牌与默认偏好单源覆写配置（静态归属当前系统实例，切租户不变标）。
 *
 * @author Ateng
 * @since 2026-11-29
 */
export const overridesPreferences = defineOverridesPreferences({
  app: {
    accessMode: 'backend',
    defaultHomePath: '/dashboard',
    enableRefreshToken: false,
    locale: 'zh-CN',
    loginExpiredMode: 'page',
    name: import.meta.env.VITE_APP_TITLE,
  },
  copyright: {
    companyName: 'ateng-solid',
    companySiteLink: 'https://github.com/atengk/ateng-solid',
    date: '2026',
    enable: true,
    icp: '',
    icpLink: '',
    settingShow: true,
  },
  logo: {
    enable: true,
    source: '/logo.svg',
  },
  theme: {
    builtinType: 'default',
    colorPrimary: '#1d4ed8',
  },
  widget: {
    languageToggle: false,
  },
});
