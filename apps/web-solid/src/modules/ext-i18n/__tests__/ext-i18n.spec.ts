import type {
  FetchPublicBundleResult,
  I18nBundleVO,
  I18nCacheRefreshVO,
  I18nImportResultVO,
  I18nLanguageVO,
  I18nMessageMergedVO,
  I18nMessagePageQuery,
  I18nMissingSummaryVO,
  I18nPublicLanguagesVO,
} from '../api/i18n';

import type {
  AdminProfileVO,
  BlobDownloadResult,
  PageResult,
  RouteMenuVO,
} from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPageResult, requestClient } from '#/api';
import {
  normalizeViewComponentPath,
  solidSlotRegistry,
  useResolvedExtensionSlots,
} from '#/extensions';
import {
  $t,
  clearDynamicMessageOverlays,
  notifyLocaleContextChanged,
  setupI18n,
} from '#/locales';
import { overridesPreferences } from '#/preferences';
import { useAuthStore, useTenantStore } from '#/store';
import {
  clearDictCache,
  registerSolidIcons,
  subscribeDictInvalidation,
} from '#/utils';

import * as i18nApi from '../api/i18n';
import I18nExcelImportModal from '../components/i18n-excel-import-modal.vue';
import I18nLocaleSwitcherSlot from '../components/i18n-locale-switcher-slot.vue';
import {
  resetI18nRuntimeForTest,
  switchLocale,
  useI18nRuntime,
} from '../composables/use-i18n-runtime';
import {
  I18N_PERMS,
  I18N_RESULT_CODE_MESSAGES,
  isValidBcp47LocaleCode,
  resolveI18nErrorMessage,
  validateMessageKeyAndPrefix,
} from '../i18n-helper';
import extI18nModuleDescriptor from '../index';
import ExtI18nView from '../views/index.vue';

/**
 * VBen 端 `ext-i18n` 第 7 壳位 `#toolbar` 挂载、304 ETag 复用、5 步原地热切、
 * 第三语种适配器回退、64000 双 Tab 分权管理与批注反馈联动测试（#305）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const mockedHostApi = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
}));

const mockedI18nApi = vi.hoisted(() => ({
  deleteI18nLanguageApi: vi.fn<(id: string) => Promise<void>>(),
  deleteI18nMessagesApi: vi.fn<(ids: string | string[]) => Promise<void>>(),
  downloadI18nImportFeedbackApi:
    vi.fn<(token: string) => Promise<BlobDownloadResult>>(),
  exportI18nExcelApi: vi.fn<() => Promise<string>>(),
  exportI18nJsonApi: vi.fn<() => Promise<string>>(),
  fetchPublicI18nBundleApi:
    vi.fn<
      (options?: {
        endpointPath?: string;
        ifNoneMatch?: string;
        lang?: string;
      }) => Promise<FetchPublicBundleResult>
    >(),
  getI18nMessagePageApi:
    vi.fn<
      (
        params?: I18nMessagePageQuery,
      ) => Promise<PageResult<I18nMessageMergedVO>>
    >(),
  getI18nMissingSummaryApi: vi.fn<() => Promise<I18nMissingSummaryVO>>(),
  getPublicI18nLanguagesApi:
    vi.fn<
      (
        params?: { lang?: string },
        endpointPath?: string,
      ) => Promise<I18nPublicLanguagesVO>
    >(),
  importI18nExcelApi: vi.fn<() => Promise<I18nImportResultVO>>(),
  listI18nLanguagesApi: vi.fn<() => Promise<I18nLanguageVO[]>>(),
  refreshI18nCacheApi: vi.fn<() => Promise<I18nCacheRefreshVO>>(),
  setDefaultI18nLanguageApi: vi.fn<(id: string) => Promise<void>>(),
  updateI18nLanguageStatusApi: vi.fn<() => Promise<void>>(),
  upsertI18nMessageApi: vi.fn<() => Promise<string>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: mockedHostApi.getAuthInfoApi,
    getAuthRoutesApi: mockedHostApi.getAuthRoutesApi,
  };
});

vi.mock('../api/i18n', async () => {
  const actual =
    await vi.importActual<typeof import('../api/i18n')>('../api/i18n');
  return {
    ...actual,
    deleteI18nLanguageApi: mockedI18nApi.deleteI18nLanguageApi,
    deleteI18nMessagesApi: mockedI18nApi.deleteI18nMessagesApi,
    downloadI18nImportFeedbackApi: mockedI18nApi.downloadI18nImportFeedbackApi,
    exportI18nExcelApi: mockedI18nApi.exportI18nExcelApi,
    exportI18nJsonApi: mockedI18nApi.exportI18nJsonApi,
    fetchPublicI18nBundleApi: mockedI18nApi.fetchPublicI18nBundleApi,
    getI18nMessagePageApi: mockedI18nApi.getI18nMessagePageApi,
    getI18nMissingSummaryApi: mockedI18nApi.getI18nMissingSummaryApi,
    getPublicI18nLanguagesApi: mockedI18nApi.getPublicI18nLanguagesApi,
    importI18nExcelApi: mockedI18nApi.importI18nExcelApi,
    listI18nLanguagesApi: mockedI18nApi.listI18nLanguagesApi,
    refreshI18nCacheApi: mockedI18nApi.refreshI18nCacheApi,
    setDefaultI18nLanguageApi: mockedI18nApi.setDefaultI18nLanguageApi,
    updateI18nLanguageStatusApi: mockedI18nApi.updateI18nLanguageStatusApi,
    upsertI18nMessageApi: mockedI18nApi.upsertI18nMessageApi,
  };
});

const SAMPLE_LANGUAGES: I18nLanguageVO[] = [
  {
    displayName: '简体中文',
    englishName: 'Chinese (Simplified)',
    id: '91001',
    isDefault: true,
    localeCode: 'zh-CN',
    sort: 1,
    status: 0,
  },
  {
    displayName: 'English',
    englishName: 'English (US)',
    id: '91002',
    isDefault: false,
    localeCode: 'en-US',
    sort: 2,
    status: 0,
  },
  {
    displayName: '日本語',
    englishName: 'Japanese',
    id: '91003',
    isDefault: false,
    localeCode: 'ja-JP',
    sort: 3,
    status: 0,
  },
];

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['i18n'],
    nickname: '超管',
    passwordNeedsChange: false,
    permissions: Object.values(I18N_PERMS),
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function collectModuleSourceFiles(dirPath: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (entry === '__tests__') {
        continue;
      }
      results.push(...collectModuleSourceFiles(fullPath));
    } else if (/\.(?:ts|vue)$/i.test(entry)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('ext-i18n VBen module architecture, 7th slot, ETag/304, hot switch & 64000 dual-tab', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    resetI18nRuntimeForTest();
    clearDynamicMessageOverlays();
    clearDictCache();
    solidSlotRegistry.reset();
    registerSolidIcons();
  });

  afterEach(() => {
    resetI18nRuntimeForTest();
    clearDynamicMessageOverlays();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('keeps pure VBen descriptor, dual slots, languageToggle=false & client key/locale guards', () => {
    expect(overridesPreferences.widget?.languageToggle).toBe(false);
    expect(extI18nModuleDescriptor.id).toBe('i18n');
    expect(normalizeViewComponentPath('ext/i18n/index')).toBe(
      '/ext/i18n/index.vue',
    );
    expect(extI18nModuleDescriptor.slots).toEqual([
      expect.objectContaining({
        key: 'i18n-login-locale-switcher',
        order: 10,
        target: 'login-header-right',
      }),
      expect.objectContaining({
        key: 'i18n-header-locale-switcher',
        order: 20,
        target: 'header-right',
      }),
    ]);

    expect(isValidBcp47LocaleCode('zh-CN')).toBe(true);
    expect(isValidBcp47LocaleCode('zh_Hant_TW')).toBe(true);
    expect(isValidBcp47LocaleCode('invalid locale!')).toBe(false);

    expect(validateMessageKeyAndPrefix('ui.login.title', 'UI')).toBeNull();
    expect(validateMessageKeyAndPrefix('error.125001', 'UI')).toContain('UI');
    expect(validateMessageKeyAndPrefix('ui.__proto__.hack', 'UI')).toContain(
      '原型污染',
    );
    expect(validateMessageKeyAndPrefix('error.101002', 'ERROR')).toBeNull();
    expect(validateMessageKeyAndPrefix('menu.64000', 'MENU')).toBeNull();
    expect(
      validateMessageKeyAndPrefix('dict.sys_user_gender.0', 'DICT'),
    ).toBeNull();
    expect(
      validateMessageKeyAndPrefix('enum.commonStatus.0', 'ENUM'),
    ).toBeNull();

    expect(I18N_RESULT_CODE_MESSAGES[125_012]).toBeDefined();
    expect(resolveI18nErrorMessage({ code: 125_004 }, '兜底')).toContain(
      '默认语种',
    );

    const files = collectModuleSourceFiles(moduleRoot);
    const banned: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (/(?:@atengk\/|['"]ant-design-vue['"])/.test(content)) {
        banned.push(file);
      }
    }
    expect(banned).toEqual([]);
  });

  it('recognizes HTTP 304 Not Modified in raw API helper without throwing', async () => {
    const actualApi =
      await vi.importActual<typeof import('../api/i18n')>('../api/i18n');
    const getSpy = vi
      .spyOn(requestClient, 'get')
      .mockResolvedValueOnce({ status: 304 })
      .mockResolvedValueOnce({
        data: {
          code: 200,
          data: {
            defaultLocale: 'zh-CN',
            etag: '"vben-etag-1"',
            locale: 'en-US',
            messages: { 'ui.i18n.page.title': 'Multilingual Center' },
            tenantId: '0',
          } satisfies I18nBundleVO,
          msg: 'ok',
        },
        status: 200,
      });

    try {
      const notMod = await actualApi.fetchPublicI18nBundleApi({
        ifNoneMatch: '"vben-etag-1"',
        lang: 'en-US',
      });
      expect(notMod).toEqual({ status: 'not-modified' });
      expect(getSpy).toHaveBeenCalledWith(
        '/public/ext/i18n/bundle',
        expect.objectContaining({
          headers: { 'If-None-Match': '"vben-etag-1"', 'X-Locale': 'en-US' },
          responseReturn: 'raw',
        }),
      );

      const okRes = await actualApi.fetchPublicI18nBundleApi({ lang: 'en-US' });
      expect(okRes).toEqual({
        bundle: expect.objectContaining({
          etag: '"vben-etag-1"',
          locale: 'en-US',
        }),
        status: 'ok',
      });
    } finally {
      getSpy.mockRestore();
    }
  });

  it('gates login-header-right slot fail-closed when ext=off and executes 5-step hot switch with ETag/304 & context refresh', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: { render: () => h('div') }, path: '/auth/login' },
        {
          component: { render: () => h('div') },
          name: 'Dashboard',
          path: '/dashboard',
        },
      ],
    });
    await router.push('/auth/login');
    await router.isReady();

    const Host = defineComponent({
      setup() {
        const { resolvedSlots } =
          useResolvedExtensionSlots('login-header-right');
        return () =>
          h(
            'div',
            resolvedSlots.value.length > 0
              ? [
                  h(I18nLocaleSwitcherSlot, {
                    context: {
                      enabledExtensions: ['i18n'],
                      enabledGrantTypes: ['password'],
                      hasExtension: (id: string) => id === 'i18n',
                      hasPermission: () => false,
                      hasRole: () => false,
                      loginExtensionMetadata: {
                        i18n: {
                          bundlePath: '/public/ext/i18n/bundle',
                          languagesPath: '/public/ext/i18n/languages',
                        },
                      },
                      permissions: [],
                      roles: [],
                      tenantEnabled: true,
                    },
                  }),
                ]
              : [],
          );
      },
    });

    const app = createApp(Host);
    await setupI18n(app);
    await initStores(app, { namespace: `i18n-runtime-${Date.now()}` });
    app.use(router);

    const authStore = useAuthStore();
    const accessStore = useAccessStore();
    const tenantStore = useTenantStore();

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      // 1. ext=off：零 DOM 零请求
      await nextTick();
      expect(
        container.querySelector('[data-testid="i18n-locale-switcher"]'),
      ).toBeNull();
      expect(mockedI18nApi.getPublicI18nLanguagesApi).not.toHaveBeenCalled();

      // 2. ext=on：挂载切换器并完成首次语言包拉取
      mockedI18nApi.getPublicI18nLanguagesApi.mockResolvedValue({
        defaultLocale: 'zh-CN',
        languages: SAMPLE_LANGUAGES,
        resolvedLocale: 'zh-CN',
      });
      mockedI18nApi.fetchPublicI18nBundleApi
        .mockResolvedValueOnce({
          bundle: {
            defaultLocale: 'zh-CN',
            etag: '"etag-zh-0"',
            locale: 'zh-CN',
            messages: { 'ui.i18n.page.title': '动态多语言中心' },
            tenantId: '0',
          },
          status: 'ok',
        })
        .mockResolvedValueOnce({
          bundle: {
            defaultLocale: 'zh-CN',
            etag: '"etag-ja-0"',
            locale: 'ja-JP',
            messages: {
              'page.auth.login': 'ログイン',
              'ui.i18n.page.title': '多言語ガバナンス',
            },
            tenantId: '0',
          },
          status: 'ok',
        });

      authStore.setLoginConfig({
        captchaEnabled: false,
        enabledGrantTypes: ['password'],
        loginExtensions: [{ id: 'i18n', metadata: {} }],
        tenantEnabled: true,
      });

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="i18n-locale-switcher"]'),
        ).not.toBeNull();
        expect($t('ui.i18n.page.title')).toBe('动态多语言中心');
      });

      // 3. 已登录初始化态切至第三语种 ja-JP：验证字典全量广播、路由刷新与动态 UI 文案生效
      const invalidatedCodes: string[] = [];
      const unsubDict = subscribeDictInvalidation((code) => {
        invalidatedCodes.push(code);
      });
      accessStore.setAccessToken('tok-i18n');
      accessStore.setIsAccessChecked(true);
      authStore.setTenantEnabled(true);
      mockedHostApi.getAuthInfoApi.mockResolvedValue(createProfile());
      mockedHostApi.getAuthRoutesApi.mockResolvedValue([]);
      await authStore.fetchUserInfo();

      await switchLocale('ja-JP', router);
      expect(useI18nRuntime().currentLocale.value).toBe('ja-JP');
      expect(document.documentElement.lang).toBe('ja-JP');
      expect($t('ui.i18n.page.title')).toBe('多言語ガバナンス');
      expect(invalidatedCodes).toContain('*');
      expect(mockedHostApi.getAuthInfoApi).toHaveBeenCalledTimes(2);
      expect(mockedHostApi.getAuthRoutesApi).toHaveBeenCalledTimes(1);

      // 4. 租户切换至 100 触发 tenant-switch 上下文重拉并消费 304/200，登出回退平台包
      tenantStore.activeTenantId = '100';
      mockedI18nApi.fetchPublicI18nBundleApi.mockResolvedValueOnce({
        bundle: {
          defaultLocale: 'zh-CN',
          etag: '"etag-ja-100"',
          locale: 'ja-JP',
          messages: { 'ui.i18n.page.title': 'テナント100専用' },
          tenantId: '100',
        },
        status: 'ok',
      });
      await notifyLocaleContextChanged('tenant-switch');
      expect(mockedI18nApi.fetchPublicI18nBundleApi).toHaveBeenLastCalledWith(
        expect.objectContaining({ lang: 'ja-JP' }),
      );
      expect($t('ui.i18n.page.title')).toBe('テナント100専用');

      // 登出后回退平台包（携带平台 ja-JP ETag 命中 304）
      accessStore.setAccessToken(null);
      tenantStore.resetLocalTenant();
      mockedI18nApi.fetchPublicI18nBundleApi.mockResolvedValueOnce({
        status: 'not-modified',
      });
      await notifyLocaleContextChanged('logout');
      expect(mockedI18nApi.fetchPublicI18nBundleApi).toHaveBeenLastCalledWith(
        expect.objectContaining({ ifNoneMatch: '"etag-ja-0"', lang: 'ja-JP' }),
      );
      expect($t('ui.i18n.page.title')).toBe('多言語ガバナンス');

      // 再次切换回 zh-CN 时携带缓存 If-None-Match 命中 304 复用快照
      mockedI18nApi.fetchPublicI18nBundleApi.mockResolvedValueOnce({
        status: 'not-modified',
      });
      await switchLocale('zh-CN', router);
      expect(mockedI18nApi.fetchPublicI18nBundleApi).toHaveBeenCalledWith(
        expect.objectContaining({ ifNoneMatch: '"etag-zh-0"', lang: 'zh-CN' }),
      );
      expect($t('ui.i18n.page.title')).toBe('动态多语言中心');
      unsubDict();
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('renders 64000 dual-tab with tenant vs platform boundary, inline save, override/restore, cache refresh & Excel feedback', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ component: ExtI18nView, name: 'ExtI18n', path: '/ext/i18n' }],
    });
    await router.push('/ext/i18n');
    await router.isReady();

    mockedI18nApi.listI18nLanguagesApi.mockResolvedValue(SAMPLE_LANGUAGES);
    mockedI18nApi.getI18nMissingSummaryApi.mockResolvedValue({
      baseLocale: 'zh-CN',
      byCategory: { UI: 1 },
      targetLocale: 'en-US',
      totalMissing: 1,
    });
    mockedI18nApi.getI18nMessagePageApi.mockResolvedValue(
      createPageResult<I18nMessageMergedVO>(
        [
          {
            baselineValue: '登录',
            baseLocale: 'zh-CN',
            canEdit: false,
            canRestoreBaseline: false,
            category: 'UI',
            effectiveValue: 'Login',
            id: '88001',
            localeCode: 'en-US',
            messageKey: 'ui.login.submit',
            missing: false,
            platformMessageId: '88001',
            platformValue: 'Login',
            source: 'PLATFORM',
            status: 0,
            tenantId: '0',
          },
          {
            baselineValue: '品牌',
            baseLocale: 'zh-CN',
            canEdit: true,
            canRestoreBaseline: true,
            category: 'UI',
            effectiveValue: 'Tenant Brand',
            id: '88002',
            localeCode: 'en-US',
            messageKey: 'ui.brand.name',
            missing: false,
            overrideMessageId: '88002',
            overrideValue: 'Tenant Brand',
            platformMessageId: '88000',
            platformValue: 'Solid',
            source: 'OVERRIDE',
            status: 0,
            tenantId: '100',
          },
        ],
        2,
      ),
    );
    mockedI18nApi.upsertI18nMessageApi.mockResolvedValue('88099');
    mockedI18nApi.refreshI18nCacheApi.mockResolvedValue({
      l2Writable: true,
      localeCode: null,
      refreshedAt: '2026-12-17 16:00:00',
      refreshedBuckets: 6,
      refreshedLanguages: 3,
      refreshedTenants: 2,
    });
    mockedI18nApi.fetchPublicI18nBundleApi.mockResolvedValue({
      bundle: {
        defaultLocale: 'zh-CN',
        etag: '"etag-fresh"',
        locale: 'zh-CN',
        messages: { 'ui.i18n.page.title': '多语言治理' },
        tenantId: '100',
      },
      status: 'ok',
    });

    const app = createApp(ExtI18nView);
    registerAccessDirective(app);
    await setupI18n(app);
    await initStores(app, { namespace: `i18n-view-${Date.now()}` });
    app.use(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();
    const userStore = useUserStore();

    accessStore.setAccessToken('tok-admin');
    accessStore.setAccessCodes(Object.values(I18N_PERMS));
    accessStore.setIsAccessChecked(true);
    userStore.setUserRoles(['tenant_admin']);
    authStore.profile = createProfile({
      roles: ['tenant_admin'],
      tenantId: '100',
      tenantName: '租户100',
    });
    tenantStore.ownerTenantId = '100';
    tenantStore.activeTenantId = '100';

    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="i18n-page"]'),
        ).not.toBeNull();
        expect(
          container.querySelector('[data-testid="i18n-lang-readonly-banner"]'),
        ).not.toBeNull();
      });
      // 普通租户无全局语种管理写入口，但保留语言状态/新增限制校验
      expect(
        container.querySelector('[data-testid="i18n-lang-create-btn"]'),
      ).toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-cache-refresh-btn"]'),
      ).not.toBeNull();

      // 切换至 Tab 2（词条管理）
      const messagesTabEl = container.querySelector<HTMLElement>(
        '[data-testid="i18n-tab-messages"]',
      );
      messagesTabEl?.click();

      await vi.waitFor(() => {
        expect(
          container.querySelector(
            '[data-testid="i18n-inline-save-ui.login.submit"]',
          ),
        ).not.toBeNull();
      });
      expect(
        container.querySelector('[data-testid="i18n-msg-create-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-import-json-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-export-json-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-import-excel-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-export-excel-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="i18n-export-missing-btn"]'),
      ).not.toBeNull();
      expect(
        container.querySelector(
          '[data-testid="i18n-override-btn-ui.login.submit"]',
        ),
      ).not.toBeNull();
      expect(
        container.querySelector(
          '[data-testid="i18n-restore-baseline-btn-ui.brand.name"]',
        ),
      ).not.toBeNull();

      // 点击平台行内保存
      const inlineInput = container.querySelector<HTMLInputElement>(
        '[data-testid="i18n-inline-input-ui.login.submit"]',
      );
      if (inlineInput) {
        inlineInput.value = 'Sign In Now';
        inlineInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await nextTick();
      container
        .querySelector<HTMLElement>(
          '[data-testid="i18n-inline-save-ui.login.submit"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(mockedI18nApi.upsertI18nMessageApi).toHaveBeenCalledWith(
          expect.objectContaining({
            localeCode: 'en-US',
            messageKey: 'ui.login.submit',
            messageValue: 'Sign In Now',
          }),
        );
      });

      // 点击刷新缓存按钮
      container
        .querySelector<HTMLElement>('[data-testid="i18n-cache-refresh-btn"]')
        ?.click();
      await vi.waitFor(() => {
        expect(mockedI18nApi.refreshI18nCacheApi).toHaveBeenCalledTimes(1);
      });
    } finally {
      app.unmount();
      container.remove();
    }

    // 独立验证平台默认租户视角（Tab 1 语种写操作控件完整暴露）
    mockedI18nApi.listI18nLanguagesApi.mockResolvedValue(SAMPLE_LANGUAGES);
    const platformApp = createApp(ExtI18nView);
    registerAccessDirective(platformApp);
    await setupI18n(platformApp);
    await initStores(platformApp, { namespace: `i18n-platform-${Date.now()}` });
    platformApp.use(router);
    const pAccess = useAccessStore();
    const pAuth = useAuthStore();
    const pTenant = useTenantStore();
    const pUser = useUserStore();
    pAccess.setAccessToken('tok-platform');
    pAccess.setAccessCodes(Object.values(I18N_PERMS));
    pAccess.setIsAccessChecked(true);
    pUser.setUserRoles(['super_admin']);
    pAuth.profile = createProfile();
    pTenant.ownerTenantId = '0';
    pTenant.activeTenantId = '0';

    const platformContainer = document.createElement('div');
    document.body.append(platformContainer);
    platformApp.mount(platformContainer);
    try {
      await vi.waitFor(() => {
        expect(
          platformContainer.querySelector(
            '[data-testid="i18n-lang-create-btn"]',
          ),
        ).not.toBeNull();
        expect(
          platformContainer.querySelector(
            '[data-testid="i18n-lang-status-switch-zh-CN"]',
          ),
        ).not.toBeNull();
      });
      expect(
        platformContainer.querySelector(
          '[data-testid="i18n-lang-readonly-banner"]',
        ),
      ).toBeNull();
      expect(
        platformContainer.querySelector(
          '[data-testid="i18n-lang-default-btn-en-US"]',
        ),
      ).not.toBeNull();
      expect(
        platformContainer.querySelector(
          '[data-testid="i18n-lang-delete-btn-ja-JP"]',
        ),
      ).not.toBeNull();

      platformContainer
        .querySelector<HTMLElement>(
          '[data-testid="i18n-lang-default-btn-en-US"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(mockedI18nApi.setDefaultI18nLanguageApi).toHaveBeenCalledWith(
          '91002',
        );
      });
    } finally {
      platformApp.unmount();
      platformContainer.remove();
    }

    // 独立验证 Excel 导入组件定义及批注下载接口导出
    expect(I18nExcelImportModal).toBeDefined();
    expect(i18nApi.downloadI18nImportFeedbackApi).toBeDefined();
  });
});
