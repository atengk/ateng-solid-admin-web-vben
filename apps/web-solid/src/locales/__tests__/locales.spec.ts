/* eslint-disable vue/one-component-per-file */
import { createApp } from 'vue';

import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createAppMessageLoader,
  createExtensionLocaleLoader,
  expandDottedMessages,
  mergeLocaleMessages,
} from '../extension-locales';
import {
  $t,
  $te,
  antdLocale,
  applyDynamicLocaleMessages,
  clearDynamicMessageOverlays,
  i18n,
  loadLocaleMessages,
  reapplyDynamicLocaleOverlay,
  registerDynamicMessageOverlay,
  resolveFallbackStaticLocale,
  setupI18n,
  syncDynamicSupportedLanguages,
} from '../index';

/**
 * 校验应用国际化配置：对后端原生中文标题等非标准 i18n key 收敛缺词告警，
 * 验证扩展模块多目录结构语言包的自动发现、深度合并与核心译文优先覆盖策略。
 *
 * @author Ateng
 * @since 2026-11-30
 */
describe('apps/web-solid locales missingWarn filtering & extension bundle merge', () => {
  afterEach(() => {
    clearDynamicMessageOverlays();
    vi.restoreAllMocks();
  });

  it('suppresses missingWarn for raw Chinese titles while still warning on missing dotted keys', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const app = createApp({});
    await setupI18n(app);

    expect($t('组织权限')).toBe('组织权限');
    expect($t('用户管理')).toBe('用户管理');
    expect($t('QA子菜单')).toBe('QA子菜单');
    expect(warnSpy).not.toHaveBeenCalled();

    expect($t('page.auth.profile')).toBe('个人中心');
    expect(warnSpy).not.toHaveBeenCalled();

    expect($t('page.unknown.missingKey')).toBe('page.unknown.missingKey');
    // 已启用 fallbackLocale: 'en-US' 时，当前语种与回退语种会各触发一次 missingWarn（均为标准点分 key）
    expect(warnSpy).toHaveBeenCalled();
    expect(
      warnSpy.mock.calls.every((args) =>
        String(args[0]).includes('page.unknown.missingKey'),
      ),
    ).toBe(true);
  });

  it('discovers and deep-merges ext-* locale files safely with core overrides winning', async () => {
    const extensionLoader = createExtensionLocaleLoader({
      '../modules/ext-alpha/locales/langs/zh-CN/extAlpha.json': async () => ({
        default: { title: 'Alpha扩展', nested: { a: '1', shared: 'ext' } },
      }),
      '../modules/ext-alpha/locales/zh-CN/extra.json': async () => ({
        default: { label: '直接语言目录' },
      }),
      '../modules/ext-beta/locales/zh-CN.json': async () => ({
        default: { betaOnly: { hello: '你好Beta' } },
      }),
      '../modules/ignored-dir/locales/zh-CN/bad.json': async () => ({
        default: { bad: 'ignored' },
      }),
    });

    const extZh = await extensionLoader('zh-CN');
    expect(extZh).toEqual({
      betaOnly: { hello: '你好Beta' },
      extAlpha: { nested: { a: '1', shared: 'ext' }, title: 'Alpha扩展' },
      extra: { label: '直接语言目录' },
    });
    expect(await extensionLoader('fr-FR')).toBeUndefined();

    // 原型污染防御校验（包括新增嵌套命名空间内部污染键清洗）
    const safeMerged = mergeLocaleMessages(
      { page: { auth: { login: '核心登录' } } },
      JSON.parse(
        '{"__proto__":{"polluted":true},"page":{"extKey":"扩展值"},"newScope":{"__proto__":{"deepPolluted":true},"label":"安全标签"}}',
      ),
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).deepPolluted).toBeUndefined();
    expect(safeMerged).toEqual({
      newScope: { label: '安全标签' },
      page: { auth: { login: '核心登录' }, extKey: '扩展值' },
    });

    // 端到端通过 createAppMessageLoader + setupI18n + $t 验证核心译文覆盖及共享 {0} 参数插值消息共存
    const loadMessages = createAppMessageLoader(
      {
        './langs/zh-CN/page.json': async () => ({
          default: {
            auth: { login: '核心登录', profile: '个人中心' },
            extCoreKey: '核心覆盖胜出',
          },
        }),
      },
      {
        '../modules/ext-demo/locales/langs/zh-CN/page.json': async () => ({
          default: {
            auth: { login: '扩展尝试覆盖失败' },
            demoTitle: '扩展示例标题',
            extCoreKey: '扩展值被覆盖',
          },
        }),
      },
    );

    const app = createApp({});
    await setupI18n(app, { loadMessages });
    expect($t('page.auth.login')).toBe('核心登录');
    expect($t('page.extCoreKey')).toBe('核心覆盖胜出');
    expect($t('page.demoTitle')).toBe('扩展示例标题');
    expect($t('authentication.codeTip', [4])).toContain('4');
  });

  it('expands dotted remote UI messages safely, lets dynamic overlay win on locale switch, and falls back smoothly for 3rd locales', async () => {
    // 1. 点分展开与原型污染防御
    const expanded = expandDottedMessages(
      JSON.parse(
        '{"__proto__.polluted":"bad","a.constructor.b":"bad","ui.i18n.page.title":"多言語管理","ui.login.submit":"サインイン"}',
      ) as Record<string, unknown>,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(expanded).toEqual({
      ui: {
        i18n: { page: { title: '多言語管理' } },
        login: { submit: 'サインイン' },
      },
    });

    // 2. 第三语种回退推断（zh* -> zh-CN, 其余 -> en-US）
    expect(resolveFallbackStaticLocale('zh-TW')).toBe('zh-CN');
    expect(resolveFallbackStaticLocale('zh-Hant-HK')).toBe('zh-CN');
    expect(resolveFallbackStaticLocale('ja-JP')).toBe('en-US');

    // 3. 动态远端覆写钩子：切换语言时不被底层 setLocaleMessage 抹除，同键覆盖本地静态 JSON
    const remoteBundles: Record<string, Record<string, string>> = {
      'en-US': {
        'page.auth.login': 'Dynamic Remote Sign In',
        'ui.i18n.page.title': 'Multilingual Center',
      },
      'ja-JP': {
        'page.auth.login': 'ログイン',
        'ui.i18n.page.title': '多言語管理',
      },
      'zh-CN': {
        'page.auth.login': '动态覆写登录',
        'ui.i18n.page.title': '动态多语言中心',
      },
    };
    const unregister = registerDynamicMessageOverlay(
      (lang) => remoteBundles[lang],
    );

    try {
      const app = createApp({});
      await setupI18n(app);
      expect($t('page.auth.login')).toBe('动态覆写登录');
      expect($t('ui.i18n.page.title')).toBe('动态多语言中心');

      // 切换为 en-US，动态远端词条通过 createAppMessageLoader 合并并在 setLocaleMessage 后继续胜出
      await loadLocaleMessages('en-US');
      expect($t('page.auth.login')).toBe('Dynamic Remote Sign In');
      expect($t('ui.i18n.page.title')).toBe('Multilingual Center');
      expect(document.documentElement.lang).toBe('en-US');

      // 切回 zh-CN，仍完整保留远端动态词条
      await loadLocaleMessages('zh-CN');
      expect($t('page.auth.login')).toBe('动态覆写登录');

      // 后台保存词条后立即调用 mergeLocaleMessage 热更新当前激活语种
      applyDynamicLocaleMessages('zh-CN', {
        'ui.i18n.page.title': '实时热更新标题',
      });
      expect($t('ui.i18n.page.title')).toBe('实时热更新标题');

      // 还原/删除动态词条后重新融合静态基线，清理已删除的动态键并保留剩余动态词条
      remoteBundles['zh-CN'] = {
        'ui.i18n.page.title': '动态多语言中心',
      };
      await reapplyDynamicLocaleOverlay('zh-CN');
      expect($t('page.auth.login')).toBe('登录');
      expect($t('ui.i18n.page.title')).toBe('动态多语言中心');

      // 注册并切换到第三语种 ja-JP（适配器平滑回退 en-US 不崩溃，同时可读取 ja-JP 动态词条）
      await syncDynamicSupportedLanguages([
        { label: '简体中文', value: 'zh-CN' },
        { label: 'English', value: 'en-US' },
        { label: '日本語', value: 'ja-JP' },
      ]);
      await loadLocaleMessages('ja-JP');
      expect(i18n.global.locale.value).toBe('ja-JP');
      expect(document.documentElement.lang).toBe('ja-JP');
      expect($te('ui.i18n.page.title')).toBe(true);
      expect($t('ui.i18n.page.title')).toBe('多言語管理');
      expect(antdLocale.value).toBeDefined();
      expect(dayjs.locale()).toBe('en');

      // 切回中文默认态恢复测试环境
      await loadLocaleMessages('zh-CN');
    } finally {
      unregister();
    }
  });
});
