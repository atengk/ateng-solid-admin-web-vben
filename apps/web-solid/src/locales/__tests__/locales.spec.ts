import { createApp } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { $t, setupI18n } from '../index';

/**
 * 校验应用国际化配置：对后端原生中文标题等非标准 i18n key 收敛缺词告警，
 * 同时保留标准点分命名空间 key 的缺词检查。
 *
 * @author Ateng
 * @since 2026-11-30
 */
describe('apps/web-solid locales missingWarn filtering', () => {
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
});
