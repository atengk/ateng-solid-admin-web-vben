import {
  defineOverridesPreferences,
  updatePreferences,
} from '@vben/preferences';

/**
 * 实例品牌与默认偏好单源覆写配置（静态归属当前系统实例，切租户不变标）。
 *
 * @author Ateng
 * @since 2026-11-29
 */
export const overridesPreferences = defineOverridesPreferences({
  app: {
    accessMode: 'backend',
    defaultAvatar: '',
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
  navigation: {
    accordion: false,
  },
  theme: {
    builtinType: 'default',
    colorPrimary: '#1d4ed8',
    mode: 'light',
  },
  widget: {
    languageToggle: false,
    logoutButtonPosition: 'user-dropdown',
    notification: false,
    notificationButtonPosition: 'none',
    timezone: false,
    timezoneButtonPosition: 'none',
  },
});

const PREFERENCE_MIGRATION_VERSION = '2026-12-13-v3';

/**
 * 一次性同步实例默认偏好迁移：清理历史浏览器缓存残留的暗黑默认主题、顶栏/用户菜单内置占位铃铛与时区入口、手风琴折叠与默认卡通头像。
 *
 * @param namespace 应用缓存命名空间
 */
export function applySolidPreferenceMigrations(namespace: string): void {
  const defaultsPatch = {
    app: { defaultAvatar: '' },
    navigation: { accordion: false },
    theme: { mode: 'light' as const },
    widget: {
      notification: false,
      notificationButtonPosition: 'none' as const,
      timezone: false,
      timezoneButtonPosition: 'none' as const,
    },
  };

  if (typeof localStorage === 'undefined') {
    updatePreferences(defaultsPatch);
    return;
  }

  const migrationKey = `${namespace}-solid-pref-migration`;
  try {
    if (localStorage.getItem(migrationKey) === PREFERENCE_MIGRATION_VERSION) {
      return;
    }
    updatePreferences(defaultsPatch);
    localStorage.setItem(migrationKey, PREFERENCE_MIGRATION_VERSION);
  } catch {
    updatePreferences(defaultsPatch);
  }
}
