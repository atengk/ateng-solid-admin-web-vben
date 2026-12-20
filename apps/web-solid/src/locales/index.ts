import type { Locale } from 'antdv-next/dist/locale/index';

import type { App } from 'vue';

import type { LanguageOption } from '@vben/constants';
import type { LocaleMessages, LocaleSetupOptions } from '@vben/locales';

import { ref } from 'vue';

import { setSupportLanguages } from '@vben/constants';
import {
  $t,
  $te,
  setupI18n as coreSetup,
  createDayjsLocale,
  createMessageLoader,
  createUiLocale,
  defineLocaleConfig,
  i18n,
  loadLocaleMessages,
} from '@vben/locales';
import { vxeLocaleAdapter, vxeLocales } from '@vben/plugins/vxe-table/locales';
import {
  preferences,
  preferencesManager,
  updatePreferences,
} from '@vben/preferences';

import dayjs from 'dayjs';

import {
  clearDynamicMessageOverlays,
  createAppMessageLoader,
  expandDottedMessages,
  mergeLocaleMessages,
  registerDynamicMessageOverlay,
  resolveFallbackStaticLocale,
} from './extension-locales';

/**
 * 登录、登出与跨租户切换等上下文变化通知原因。
 */
export type LocaleContextRefreshReason = 'login' | 'logout' | 'tenant-switch';

type LocaleContextRefreshListener = (
  reason: LocaleContextRefreshReason,
) => Promise<void> | void;

const STANDARD_I18N_KEY_PATTERN = /^[a-z][a-zA-Z0-9_-]*(\.[a-zA-Z0-9_-]+)+$/;

const { adapter: ui, locale: antdLocale } = createUiLocale<Locale>();

const coreLocaleModules = import.meta.glob('./langs/**/*.json');
const extensionLocaleModules = import.meta.glob(
  '../modules/ext-*/locales/**/*.json',
);

const BASE_LOCALE_RESOURCES = {
  'en-US': {
    dayjs: () => import('dayjs/locale/en'),
    ui: () => import('antdv-next/dist/locale/en_US'),
    vxe: vxeLocales['en-US'],
  },
  'zh-CN': {
    dayjs: () => import('dayjs/locale/zh-cn'),
    ui: () => import('antdv-next/dist/locale/zh_CN'),
    vxe: vxeLocales['zh-CN'],
  },
} as const;

type RuntimeLanguageEntry = {
  label: string;
  resources: (typeof BASE_LOCALE_RESOURCES)[keyof typeof BASE_LOCALE_RESOURCES];
};

const runtimeLocaleLanguages: Record<string, RuntimeLanguageEntry> = {
  'en-US': {
    label: 'English',
    resources: BASE_LOCALE_RESOURCES['en-US'],
  },
  'zh-CN': {
    label: '简体中文',
    resources: BASE_LOCALE_RESOURCES['zh-CN'],
  },
};

const appLoadMessages = createAppMessageLoader(
  createMessageLoader(coreLocaleModules),
  extensionLocaleModules,
);

const localeConfig = defineLocaleConfig({
  adapters: {
    dayjs: createDayjsLocale(dayjs.locale),
    ui,
    vxe: vxeLocaleAdapter,
  },
  fallbackLocale: 'en-US',
  languages: runtimeLocaleLanguages,
  loadMessages: appLoadMessages,
});

const contextRefreshListeners = new Set<LocaleContextRefreshListener>();
const appliedDynamicKeysByLocale = new Map<string, Set<string>>();
const dynamicMessagesVersion = ref<number>(0);

export type AppLocale = keyof typeof BASE_LOCALE_RESOURCES;

/**
 * 将异构语种标签统一归一化为规范 BCP-47 写法（如 `zh_cn` -> `zh-CN`、`ja_jp` -> `ja-JP`）。
 *
 * @param raw 原始语种标签
 * @returns 归一化后的 BCP-47 语种标签
 */
export function normalizeLocaleCode(raw?: null | string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return preferences.app.locale || 'zh-CN';
  }
  const parts = trimmed.replaceAll('_', '-').split('-').filter(Boolean);
  if (parts.length === 0) {
    return preferences.app.locale || 'zh-CN';
  }
  return parts
    .map((segment, index) => {
      if (index === 0) {
        return segment.toLowerCase();
      }
      if (segment.length === 4 && /^[a-z]+$/i.test(segment)) {
        return segment.charAt(0).toUpperCase() + segment.slice(1).toLowerCase();
      }
      if (segment.length === 2 && /^[a-z]+$/i.test(segment)) {
        return segment.toUpperCase();
      }
      if (/^\d{3}$/.test(segment)) {
        return segment;
      }
      return segment.toLowerCase();
    })
    .join('-');
}

/**
 * 为第三语种自动按 `zh* -> zh-CN` / 其余 `-> en-US` 映射组件库适配器资源，防止切语崩溃。
 *
 * @param localeCode 目标语种编码
 * @param label 可选语种显示名称
 */
export function ensureLocaleAdapterResources(
  localeCode: string,
  label?: string,
): void {
  const normalized = normalizeLocaleCode(localeCode);
  const fallbackBase = resolveFallbackStaticLocale(normalized);
  const existing = runtimeLocaleLanguages[normalized];
  if (existing) {
    if (label?.trim()) {
      existing.label = label.trim();
    }
    return;
  }
  runtimeLocaleLanguages[normalized] = {
    label: label?.trim() || normalized,
    resources: BASE_LOCALE_RESOURCES[fallbackBase],
  };
}

/**
 * 将后端下发的启用语种同步至 VBen 支持语言注册表，并补齐第三语种组件库资源回退映射。
 *
 * @param languages 待注册的支持语言选项列表
 * @returns 注册表更新是否完成
 */
export async function syncDynamicSupportedLanguages(
  languages: LanguageOption[],
): Promise<boolean> {
  if (!Array.isArray(languages) || languages.length === 0) {
    return false;
  }
  const normalizedList: LanguageOption[] = [];
  const seen = new Set<string>();
  for (const item of languages) {
    const code = normalizeLocaleCode(item.value);
    if (!code || seen.has(code)) {
      continue;
    }
    seen.add(code);
    const label = item.label?.trim() || code;
    ensureLocaleAdapterResources(code, label);
    normalizedList.push({ label, value: code });
  }
  if (normalizedList.length === 0) {
    return false;
  }
  return await setSupportLanguages(normalizedList);
}

function collectFlatMessageKeys(
  obj: Record<string, unknown>,
  prefix = '',
  target: Set<string> = new Set(),
): Set<string> {
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      collectFlatMessageKeys(value as Record<string, unknown>, nextKey, target);
    } else {
      target.add(nextKey);
    }
  }
  return target;
}

function omitDottedKeys(
  source: LocaleMessages,
  keysToRemove: ReadonlySet<string>,
  prefix = '',
): LocaleMessages {
  if (keysToRemove.size === 0) {
    return mergeLocaleMessages({}, source);
  }
  const cleaned: LocaleMessages = {};
  for (const [key, value] of Object.entries(source)) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (keysToRemove.has(nextPath)) {
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = omitDottedKeys(
        value as LocaleMessages,
        keysToRemove,
        nextPath,
      );
      if (Object.keys(nested).length > 0) {
        cleaned[key] = nested;
      }
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/**
 * 通过 `i18n.global.mergeLocaleMessage` 即时热更新指定语种的动态词条（支持扁平点分与嵌套结构）。
 *
 * @param locale 目标语种编码
 * @param messages 待合并词条映射表
 */
export function applyDynamicLocaleMessages(
  locale: string,
  messages: Record<string, unknown>,
): void {
  const normalizedLocale = normalizeLocaleCode(locale);
  const expanded = expandDottedMessages(messages);
  const nextKeys = collectFlatMessageKeys(expanded);
  const tracked = appliedDynamicKeysByLocale.get(normalizedLocale) ?? new Set();
  for (const key of nextKeys) {
    tracked.add(key);
  }
  appliedDynamicKeysByLocale.set(normalizedLocale, tracked);
  i18n.global.mergeLocaleMessage(normalizedLocale, expanded);
  dynamicMessagesVersion.value += 1;
}

/**
 * 在删除/还原覆写或上下文切换后重新融合静态基线与最新动态覆写（完整保留框架内置共享消息）。
 *
 * @param locale 目标语种编码
 */
export async function reapplyDynamicLocaleOverlay(
  locale: string,
): Promise<void> {
  const normalizedLocale = normalizeLocaleCode(locale);
  if (i18n.global.locale.value !== normalizedLocale) {
    return;
  }
  const existing = i18n.global.getLocaleMessage(normalizedLocale) ?? {};
  const previousDynamicKeys =
    appliedDynamicKeysByLocale.get(normalizedLocale) ?? new Set<string>();
  const cleaned = omitDottedKeys(existing, previousDynamicKeys);
  const freshAppMessages = (await appLoadMessages(normalizedLocale)) ?? {};
  const merged = mergeLocaleMessages(cleaned, freshAppMessages);
  i18n.global.setLocaleMessage(normalizedLocale, merged);
  appliedDynamicKeysByLocale.set(normalizedLocale, new Set());
  dynamicMessagesVersion.value += 1;
}

/**
 * 注册登录、登出或跨租户切换上下文刷新监听器（核心层零静态依赖具体扩展模块）。
 *
 * @param listener 上下文变更回调
 * @returns 注销清理函数
 */
export function registerLocaleContextRefreshListener(
  listener: LocaleContextRefreshListener,
): () => void {
  contextRefreshListeners.add(listener);
  return () => {
    contextRefreshListeners.delete(listener);
  };
}

/**
 * 广播登录、登出或跨租户切换通知，驱动已激活的多语言扩展按需重拉语言包。
 *
 * @param reason 触发原因
 */
export async function notifyLocaleContextChanged(
  reason: LocaleContextRefreshReason,
): Promise<void> {
  await Promise.all(
    [...contextRefreshListeners].map(async (listener) => {
      try {
        await listener(reason);
      } catch {
        // 单扩展刷新异常不阻断主认证/切租户流程
      }
    }),
  );
}

async function setupI18n(app: App, options: LocaleSetupOptions = {}) {
  await coreSetup(app, {
    ...localeConfig,
    defaultLocale: preferencesManager.getInitialPreferences().app.locale,
    initialLocale: preferences.app.locale,
    // 仅对标准点分命名空间 key（如 page.*、common.*）启用缺失警告，抑制动态中文菜单原生标题刷屏
    missingWarn: import.meta.env.PROD ? false : STANDARD_I18N_KEY_PATTERN,
    ...options,
    onLocaleChanged(locale) {
      if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
      }
      if (preferences.app.locale !== locale) {
        updatePreferences({ app: { locale } });
      }
      return options.onLocaleChanged?.(locale);
    },
  });
}

export {
  $t,
  $te,
  antdLocale,
  clearDynamicMessageOverlays,
  createAppMessageLoader,
  dynamicMessagesVersion,
  expandDottedMessages,
  i18n,
  loadLocaleMessages,
  registerDynamicMessageOverlay,
  resolveFallbackStaticLocale,
  setupI18n,
};
export type {
  CreateAppMessageLoaderOptions,
  DynamicMessageOverlayLoader,
} from './extension-locales';
