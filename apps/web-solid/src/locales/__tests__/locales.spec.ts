/* eslint-disable vue/one-component-per-file */
import { createApp } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createAppMessageLoader,
  createExtensionLocaleLoader,
  mergeLocaleMessages,
} from '../extension-locales';
import { $t, setupI18n } from '../index';

/**
 * 校验应用国际化配置：对后端原生中文标题等非标准 i18n key 收敛缺词告警，
 * 验证扩展模块多目录结构语言包的自动发现、深度合并与核心译文优先覆盖策略。
 *
 * @author Ateng
 * @since 2026-11-30
 */
describe('apps/web-solid locales missingWarn filtering & extension bundle merge', () => {
  afterEach(() => {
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
    expect(warnSpy).toHaveBeenCalledTimes(1);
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
});
