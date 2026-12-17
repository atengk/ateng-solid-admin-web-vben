import type { Router } from 'vue-router';

import type { I18nBundleVO, I18nLanguageVO } from '../api/i18n';

import type { LocaleContextRefreshReason } from '#/locales';

import { computed, readonly, ref } from 'vue';

import { getSupportLanguages } from '@vben/constants';
import { preferences, updatePreferences } from '@vben/preferences';

import { message } from 'antdv-next';

import { DEFAULT_TENANT_ID } from '#/api';
import {
  applyDynamicLocaleMessages,
  i18n,
  loadLocaleMessages,
  normalizeLocaleCode,
  reapplyDynamicLocaleOverlay,
  registerDynamicMessageOverlay,
  registerLocaleContextRefreshListener,
  syncDynamicSupportedLanguages,
} from '#/locales';
import { refreshAccessAndRoutes } from '#/router/access';
import { useAuthStore, useTenantStore } from '#/store';
import { clearDictCache } from '#/utils';

import {
  fetchPublicI18nBundleApi,
  getPublicI18nLanguagesApi,
} from '../api/i18n';
import { translateI18n } from '../i18n-helper';

/**
 * 企业动态多语言扩展 VBen 端运行时编排（7 天本地快照、ETag/304 复用、5 步原地热切与上下文联动）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const BUNDLE_CACHE_PREFIX = 'solid-vben-i18n-bundle:';
const USER_LOCALE_PREF_KEY = 'solid-vben-i18n-user-locale';
const BUNDLE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_PUBLIC_LANGUAGES_PATH = '/public/ext/i18n/languages';
const DEFAULT_PUBLIC_BUNDLE_PATH = '/public/ext/i18n/bundle';

interface CachedBundleRecord {
  expiresAt: number;
  value: {
    defaultLocale: string;
    etag: string;
    locale: string;
    messages: Record<string, string>;
    tenantId: string;
  };
}

const enabledLanguages = ref<I18nLanguageVO[]>([]);
const defaultLocale = ref<string>('zh-CN');
const bootstrapped = ref<boolean>(false);
const loading = ref<boolean>(false);
const switching = ref<boolean>(false);

const currentLocale = computed<string>(() =>
  normalizeLocaleCode(i18n.global.locale.value || preferences.app.locale),
);

const dynamicMessagesByLocale = new Map<string, Record<string, string>>();
let languagesPath = DEFAULT_PUBLIC_LANGUAGES_PATH;
let bundlePath = DEFAULT_PUBLIC_BUNDLE_PATH;
let inflightBootstrap: null | Promise<void> = null;
let unregisterOverlay: (() => void) | null = null;
let unregisterContextListener: (() => void) | null = null;
let activeScopeKey = '';

function hasStoredUserLocalePreference(): boolean {
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return Boolean(localStorage.getItem(USER_LOCALE_PREF_KEY)?.trim());
  } catch {
    return false;
  }
}

function persistUserLocalePreference(localeCode: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(USER_LOCALE_PREF_KEY, normalizeLocaleCode(localeCode));
  } catch {
    // 本地存储受限时静默忽略
  }
}

function resolveEffectiveTenantScope(): string {
  const authStore = useAuthStore();
  if (!authStore.isAuthenticated) {
    return DEFAULT_TENANT_ID;
  }
  const tenantStore = useTenantStore();
  return tenantStore.activeTenantId?.trim() || DEFAULT_TENANT_ID;
}

function buildSnapshotCacheKey(tenantId: string, localeCode: string): string {
  return `${tenantId || DEFAULT_TENANT_ID}:${normalizeLocaleCode(localeCode)}`;
}

function buildStorageKey(scopeKey: string): string {
  return `${BUNDLE_CACHE_PREFIX}${scopeKey}`;
}

function readCachedBundle(
  tenantId: string,
  localeCode: string,
): CachedBundleRecord['value'] | null {
  if (typeof localStorage === 'undefined') {
    return null;
  }
  const storageKey = buildStorageKey(
    buildSnapshotCacheKey(tenantId, localeCode),
  );
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedBundleRecord>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Date.now() ||
      !parsed.value ||
      typeof parsed.value.messages !== 'object'
    ) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

function writeCachedBundle(
  tenantId: string,
  requestedLocale: string,
  bundle: I18nBundleVO,
): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  const normalizedBundleLocale = normalizeLocaleCode(
    bundle.locale || requestedLocale,
  );
  const record: CachedBundleRecord = {
    expiresAt: Date.now() + BUNDLE_CACHE_TTL_MS,
    value: {
      defaultLocale: normalizeLocaleCode(
        bundle.defaultLocale || defaultLocale.value,
      ),
      etag: bundle.etag ?? '',
      locale: normalizedBundleLocale,
      messages: bundle.messages ?? {},
      tenantId: bundle.tenantId || tenantId || DEFAULT_TENANT_ID,
    },
  };
  try {
    const serialized = JSON.stringify(record);
    localStorage.setItem(
      buildStorageKey(buildSnapshotCacheKey(tenantId, normalizedBundleLocale)),
      serialized,
    );
    const normalizedReq = normalizeLocaleCode(requestedLocale);
    if (normalizedReq !== normalizedBundleLocale) {
      localStorage.setItem(
        buildStorageKey(buildSnapshotCacheKey(tenantId, normalizedReq)),
        serialized,
      );
    }
  } catch {
    // 存储配额受限时静默忽略
  }
}

function removeCachedBundle(tenantId: string, localeCode: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.removeItem(
      buildStorageKey(buildSnapshotCacheKey(tenantId, localeCode)),
    );
  } catch {
    // 存储受限时静默忽略
  }
}

function clearAllBundleSnapshots(): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    const keys: string[] = [];
    for (let idx = 0; idx < localStorage.length; idx += 1) {
      const key = localStorage.key(idx);
      if (key && key.startsWith(BUNDLE_CACHE_PREFIX)) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      localStorage.removeItem(key);
    }
    localStorage.removeItem(USER_LOCALE_PREF_KEY);
  } catch {
    // 存储受限时静默忽略
  }
}

function applyMetadataEndpoints(
  metadata?: Readonly<Record<string, unknown>>,
): void {
  if (!metadata) {
    return;
  }
  if (
    typeof metadata.languagesPath === 'string' &&
    metadata.languagesPath.trim()
  ) {
    languagesPath = metadata.languagesPath.trim();
  }
  if (typeof metadata.bundlePath === 'string' && metadata.bundlePath.trim()) {
    bundlePath = metadata.bundlePath.trim();
  }
  if (
    typeof metadata.defaultLocale === 'string' &&
    metadata.defaultLocale.trim() &&
    !hasStoredUserLocalePreference()
  ) {
    defaultLocale.value = normalizeLocaleCode(metadata.defaultLocale);
  }
}

function ensureOverlayRegistered(): void {
  if (unregisterOverlay) {
    return;
  }
  unregisterOverlay = registerDynamicMessageOverlay((lang: string) => {
    const normalized = normalizeLocaleCode(lang);
    const inMemory = dynamicMessagesByLocale.get(normalized);
    if (inMemory) {
      return inMemory;
    }
    const cached = readCachedBundle(resolveEffectiveTenantScope(), normalized);
    if (cached?.messages) {
      dynamicMessagesByLocale.set(normalized, cached.messages);
      return cached.messages;
    }
    return undefined;
  });
}

function ensureContextListenerRegistered(): void {
  if (unregisterContextListener) {
    return;
  }
  unregisterContextListener = registerLocaleContextRefreshListener(
    async (reason: LocaleContextRefreshReason) => {
      const authStore = useAuthStore();
      const targetLocale = currentLocale.value;
      if (reason === 'logout') {
        dynamicMessagesByLocale.clear();
        activeScopeKey = '';
        if (authStore.hasLoginExtension('i18n')) {
          await fetchAndApplyBundle(targetLocale, DEFAULT_TENANT_ID, {
            replace: true,
            silent: true,
          });
        } else {
          const cachedPlatform = readCachedBundle(
            DEFAULT_TENANT_ID,
            targetLocale,
          );
          if (cachedPlatform?.messages) {
            dynamicMessagesByLocale.set(targetLocale, cachedPlatform.messages);
          }
          await reapplyDynamicLocaleOverlay(targetLocale);
        }
        return;
      }

      if (!authStore.hasExtension('i18n')) {
        return;
      }
      const nextTenantId = resolveEffectiveTenantScope();
      await fetchAndApplyBundle(targetLocale, nextTenantId, {
        replace: true,
        silent: true,
      });
    },
  );
}

async function syncLanguageOptionsToVben(
  languages: I18nLanguageVO[],
): Promise<void> {
  if (languages.length === 0) {
    return;
  }
  try {
    await syncDynamicSupportedLanguages(
      languages.map((item) => ({
        label: item.displayName || item.localeCode,
        value: item.localeCode,
      })),
    );
  } catch {
    // 非标准列表或未初始化阶段不阻断主流程
  }
}

async function ensureLocaleRegisteredInVben(localeCode: string): Promise<void> {
  const normalized = normalizeLocaleCode(localeCode);
  const existing = getSupportLanguages();
  if (existing.some((item) => normalizeLocaleCode(item.value) === normalized)) {
    return;
  }
  const matched = enabledLanguages.value.find(
    (item) => normalizeLocaleCode(item.localeCode) === normalized,
  );
  const nextList = [
    ...existing,
    {
      label: matched?.displayName || normalized,
      value: normalized,
    },
  ];
  await syncDynamicSupportedLanguages(nextList);
}

function storeDynamicMessages(
  requestedLocale: string,
  resolvedLocale: string | undefined,
  messages: Record<string, string>,
): void {
  const normalizedReq = normalizeLocaleCode(requestedLocale);
  dynamicMessagesByLocale.set(normalizedReq, messages);
  if (resolvedLocale) {
    const normalizedRes = normalizeLocaleCode(resolvedLocale);
    if (normalizedRes !== normalizedReq) {
      dynamicMessagesByLocale.set(normalizedRes, messages);
    }
  }
}

/**
 * 携带本地缓存 `ETag` 请求公开 `UI` 语言包，命中 `304` 复用快照，否则刷新存储并即时写入 vue-i18n。
 */
export async function fetchAndApplyBundle(
  targetLocale: string,
  tenantId: string,
  options?: {
    force?: boolean;
    replace?: boolean;
    silent?: boolean;
    skipVueI18nMerge?: boolean;
  },
): Promise<boolean> {
  ensureOverlayRegistered();
  const normalizedTarget = normalizeLocaleCode(targetLocale);
  const cached = options?.force
    ? null
    : readCachedBundle(tenantId, normalizedTarget);

  const commitMessagesToI18n = async (
    messages: Record<string, string>,
  ): Promise<void> => {
    if (options?.skipVueI18nMerge) {
      return;
    }
    if (options?.replace) {
      await reapplyDynamicLocaleOverlay(normalizedTarget);
      return;
    }
    applyDynamicLocaleMessages(normalizedTarget, messages);
  };

  try {
    const result = await fetchPublicI18nBundleApi({
      endpointPath: bundlePath,
      ifNoneMatch: cached?.etag || undefined,
      lang: normalizedTarget,
    });

    if (result.status === 'not-modified') {
      if (cached) {
        storeDynamicMessages(normalizedTarget, cached.locale, cached.messages);
        await commitMessagesToI18n(cached.messages);
        activeScopeKey = buildSnapshotCacheKey(tenantId, normalizedTarget);
        return true;
      }
      const retry = await fetchPublicI18nBundleApi({
        endpointPath: bundlePath,
        lang: normalizedTarget,
      });
      if (retry.status === 'ok') {
        writeCachedBundle(tenantId, normalizedTarget, retry.bundle);
        storeDynamicMessages(
          normalizedTarget,
          retry.bundle.locale,
          retry.bundle.messages,
        );
        await commitMessagesToI18n(retry.bundle.messages);
        activeScopeKey = buildSnapshotCacheKey(tenantId, normalizedTarget);
        return true;
      }
      return false;
    }

    writeCachedBundle(tenantId, normalizedTarget, result.bundle);
    defaultLocale.value = normalizeLocaleCode(
      result.bundle.defaultLocale || defaultLocale.value,
    );
    storeDynamicMessages(
      normalizedTarget,
      result.bundle.locale,
      result.bundle.messages,
    );
    await commitMessagesToI18n(result.bundle.messages);
    activeScopeKey = buildSnapshotCacheKey(tenantId, normalizedTarget);
    return true;
  } catch {
    if (cached) {
      storeDynamicMessages(normalizedTarget, cached.locale, cached.messages);
      await commitMessagesToI18n(cached.messages);
      activeScopeKey = buildSnapshotCacheKey(tenantId, normalizedTarget);
    }
    if (!options?.silent) {
      message.warning(
        translateI18n(
          'ui.i18n.switcher.loadFailed',
          '语言包加载失败，已使用本地回退文案',
        ),
      );
    }
    return false;
  }
}

/**
 * 刷新公开启用语种列表并同步注册到 VBen 支持语言清单与第三语种适配器回退表。
 */
export async function refreshPublicLanguages(): Promise<I18nLanguageVO[]> {
  try {
    const res = await getPublicI18nLanguagesApi(
      { lang: currentLocale.value },
      languagesPath,
    );
    enabledLanguages.value = res.languages ?? [];
    defaultLocale.value = normalizeLocaleCode(res.defaultLocale || 'zh-CN');
    await syncLanguageOptionsToVben(enabledLanguages.value);
    return enabledLanguages.value;
  } catch {
    return enabledLanguages.value;
  }
}

/**
 * 按需初始化动态多语言运行时（仅由扩展插槽或管理页挂载触发；未启用扩展时绝不发起网络请求）。
 *
 * @param metadata 登录前 `loginExtensions` 下发的静态运行元数据（可选）
 */
export async function bootstrapI18nRuntime(
  metadata?: Readonly<Record<string, unknown>>,
): Promise<void> {
  applyMetadataEndpoints(metadata);
  ensureOverlayRegistered();
  ensureContextListenerRegistered();

  const tenantId = resolveEffectiveTenantScope();
  const scopeKey = buildSnapshotCacheKey(tenantId, currentLocale.value);
  if (
    bootstrapped.value &&
    activeScopeKey === scopeKey &&
    enabledLanguages.value.length > 0
  ) {
    return;
  }
  if (inflightBootstrap) {
    return inflightBootstrap;
  }

  loading.value = true;
  inflightBootstrap = (async () => {
    try {
      const hasUserPref = hasStoredUserLocalePreference();
      const langData = await getPublicI18nLanguagesApi(
        hasUserPref ? { lang: currentLocale.value } : undefined,
        languagesPath,
      );
      enabledLanguages.value = langData.languages ?? [];
      defaultLocale.value = normalizeLocaleCode(
        langData.defaultLocale || 'zh-CN',
      );

      const resolved = normalizeLocaleCode(
        langData.resolvedLocale || currentLocale.value,
      );
      const activeTarget = hasUserPref ? currentLocale.value : resolved;
      const needsSwitch = activeTarget !== currentLocale.value;

      // 先拉取远端包缓存再切换语种，确保 loadLocaleMessages 调用 createAppMessageLoader 时能命中动态覆写
      await fetchAndApplyBundle(activeTarget, tenantId, {
        silent: true,
        skipVueI18nMerge: needsSwitch,
      });
      await syncLanguageOptionsToVben(enabledLanguages.value);

      if (needsSwitch) {
        await ensureLocaleRegisteredInVben(activeTarget);
        await loadLocaleMessages(activeTarget);
      }
      bootstrapped.value = true;
    } catch {
      const fallbackSnap = readCachedBundle(tenantId, currentLocale.value);
      if (fallbackSnap?.messages) {
        storeDynamicMessages(
          currentLocale.value,
          fallbackSnap.locale,
          fallbackSnap.messages,
        );
        applyDynamicLocaleMessages(currentLocale.value, fallbackSnap.messages);
      }
    } finally {
      loading.value = false;
      inflightBootstrap = null;
    }
  })();

  return inflightBootstrap;
}

/**
 * 严格执行 5 步原地无刷新热切换界面语言（严禁整页重载）：
 * 1. 确保目标语种与第三语种适配器回退映射已注册；
 * 2. 携带 `If-None-Match` 请求 `/public/ext/i18n/bundle`（命中 `304` 复用快照）；
 * 3. 调用 VBen `loadLocaleMessages` 同步更新 `dayjs`、`antdv-next`、`vxe-table`、`html[lang]`、持久化偏好及融合后的 `setLocaleMessage`；
 * 4. 调用 `clearDictCache()` 广播全量失效，驱动同屏字典/枚举控件立即重拉新语种数据；
 * 5. 已登录态调用 `refreshAccessAndRoutes(router)` 原地重建动态菜单与受保护路由并同步页签标题。
 *
 * @param targetLocale 目标语种标签
 * @param router 可选 Vue Router 实例
 * @returns 是否成功切换
 */
export async function switchLocale(
  targetLocale: string,
  router?: Router,
): Promise<boolean> {
  const normalizedTarget = normalizeLocaleCode(targetLocale);
  if (switching.value) {
    return false;
  }
  const tenantId = resolveEffectiveTenantScope();
  const isSameLocale =
    normalizedTarget === currentLocale.value &&
    i18n.global.locale.value === normalizedTarget;
  if (
    isSameLocale &&
    activeScopeKey === buildSnapshotCacheKey(tenantId, normalizedTarget)
  ) {
    return false;
  }

  switching.value = true;
  try {
    // 1. 注册目标语种及第三语种组件库回退资源
    await ensureLocaleRegisteredInVben(normalizedTarget);
    persistUserLocalePreference(normalizedTarget);

    // 2. 携带 If-None-Match 拉取目标语言包（先更新动态覆写缓存）
    await fetchAndApplyBundle(normalizedTarget, tenantId, {
      skipVueI18nMerge: !isSameLocale,
    });

    // 3. 通过 @vben/locales 原子切换语言包（含远端覆写层）、组件库适配器、html[lang] 与偏好持久化
    if (i18n.global.locale.value === normalizedTarget) {
      updatePreferences({ app: { locale: normalizedTarget } });
      if (typeof document !== 'undefined') {
        document.documentElement.lang = normalizedTarget;
      }
      await reapplyDynamicLocaleOverlay(normalizedTarget);
    } else {
      await loadLocaleMessages(normalizedTarget);
    }

    // 4. 清空并通知所有已挂载字典与枚举消费组件重拉新语种
    clearDictCache();

    // 5. 已登录态原地刷新身份权限、动态路由与页签元数据（保持当前路由不刷新页面）
    const authStore = useAuthStore();
    if (authStore.isAuthenticated && authStore.isInitialized && router) {
      await refreshAccessAndRoutes(router);
    }

    message.success(translateI18n('ui.i18n.switcher.switched', '语言已切换'));
    return true;
  } finally {
    switching.value = false;
  }
}

/**
 * 在管理台修改词条/覆写/还原/刷新缓存后，使本地快照失效并即时热更新当前激活语种包。
 *
 * @param affectedLocale 受影响的语种（省略或为空时固定重载当前语种）
 */
export async function reloadActiveBundleAfterMutation(
  affectedLocale?: string,
): Promise<void> {
  const tenantId = resolveEffectiveTenantScope();
  const active = currentLocale.value;
  if (!affectedLocale || normalizeLocaleCode(affectedLocale) === active) {
    removeCachedBundle(tenantId, active);
    dynamicMessagesByLocale.delete(active);
    await fetchAndApplyBundle(active, tenantId, {
      force: true,
      replace: true,
      silent: true,
    });
  }
}

/** 提供多语言切换器与管理台共享的只读响应式运行时句柄 */
export function useI18nRuntime() {
  return {
    bootstrapped: readonly(bootstrapped),
    bootstrapI18nRuntime,
    currentLocale,
    defaultLocale: readonly(defaultLocale),
    enabledLanguages: readonly(enabledLanguages),
    loading: readonly(loading),
    refreshPublicLanguages,
    reloadActiveBundleAfterMutation,
    switching: readonly(switching),
    switchLocale,
  };
}

/** 清空 `ext-i18n` 运行时缓存与监听器（专供 Vitest 测试隔离使用） */
export function resetI18nRuntimeForTest(): void {
  if (unregisterOverlay) {
    unregisterOverlay();
    unregisterOverlay = null;
  }
  if (unregisterContextListener) {
    unregisterContextListener();
    unregisterContextListener = null;
  }
  dynamicMessagesByLocale.clear();
  clearAllBundleSnapshots();
  enabledLanguages.value = [];
  defaultLocale.value = 'zh-CN';
  bootstrapped.value = false;
  loading.value = false;
  switching.value = false;
  languagesPath = DEFAULT_PUBLIC_LANGUAGES_PATH;
  bundlePath = DEFAULT_PUBLIC_BUNDLE_PATH;
  inflightBootstrap = null;
  activeScopeKey = '';
}
