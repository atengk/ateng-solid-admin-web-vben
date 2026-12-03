import type { Locale } from 'antdv-next/dist/locale/index';

import type { App } from 'vue';

import type { LocaleSetupOptions } from '@vben/locales';

import {
  $t,
  setupI18n as coreSetup,
  createDayjsLocale,
  createMessageLoader,
  createUiLocale,
  defineLocaleConfig,
} from '@vben/locales';
import { vxeLocaleAdapter, vxeLocales } from '@vben/plugins/vxe-table/locales';
import {
  preferences,
  preferencesManager,
  updatePreferences,
} from '@vben/preferences';

import dayjs from 'dayjs';

import { createAppMessageLoader } from './extension-locales';

const STANDARD_I18N_KEY_PATTERN = /^[a-z][a-zA-Z0-9_-]*(\.[a-zA-Z0-9_-]+)+$/;

const { adapter: ui, locale: antdLocale } = createUiLocale<Locale>();

const coreLocaleModules = import.meta.glob('./langs/**/*.json');
const extensionLocaleModules = import.meta.glob(
  '../modules/ext-*/locales/**/*.json',
);

const localeConfig = defineLocaleConfig({
  adapters: {
    dayjs: createDayjsLocale(dayjs.locale),
    ui,
    vxe: vxeLocaleAdapter,
  },
  languages: {
    'zh-CN': {
      label: '简体中文',
      resources: {
        dayjs: () => import('dayjs/locale/zh-cn'),
        ui: () => import('antdv-next/dist/locale/zh_CN'),
        vxe: vxeLocales['zh-CN'],
      },
    },
    'en-US': {
      label: 'English',
      resources: {
        dayjs: () => import('dayjs/locale/en'),
        ui: () => import('antdv-next/dist/locale/en_US'),
        vxe: vxeLocales['en-US'],
      },
    },
  },
  loadMessages: createAppMessageLoader(
    createMessageLoader(coreLocaleModules),
    extensionLocaleModules,
  ),
});

export type AppLocale = keyof typeof localeConfig.languages;

async function setupI18n(app: App, options: LocaleSetupOptions = {}) {
  await coreSetup(app, {
    ...localeConfig,
    defaultLocale: preferencesManager.getInitialPreferences().app.locale,
    initialLocale: preferences.app.locale,
    // 仅对标准点分命名空间 key（如 page.*、common.*）启用缺失警告，抑制动态中文菜单原生标题刷屏
    missingWarn: import.meta.env.PROD ? false : STANDARD_I18N_KEY_PATTERN,
    ...options,
    onLocaleChanged(locale) {
      if (preferences.app.locale !== locale) {
        updatePreferences({ app: { locale } });
      }
      return options.onLocaleChanged?.(locale);
    },
  });
}

export { $t, antdLocale, setupI18n };
