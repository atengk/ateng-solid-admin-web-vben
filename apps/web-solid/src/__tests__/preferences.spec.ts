import {
  initPreferences,
  preferences,
  updatePreferences,
} from '@vben/preferences';

import { afterEach, describe, expect, it } from 'vitest';

import {
  applySolidPreferenceMigrations,
  overridesPreferences,
} from '../preferences';

describe('web-solid preferences defaults & migration', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('disables header/user-dropdown timezone button, disables accordion sidebar, and clears cartoon defaultAvatar', async () => {
    expect(overridesPreferences.app?.defaultAvatar).toBe('');
    expect(overridesPreferences.navigation?.accordion).toBe(false);
    expect(overridesPreferences.widget?.timezone).toBe(false);
    expect(overridesPreferences.widget?.timezoneButtonPosition).toBe('none');

    const namespace = `pref-spec-${Date.now()}`;
    await initPreferences({
      namespace,
      overrides: overridesPreferences,
    });

    // 模拟浏览器历史缓存带来的旧默认值，确认首次迁移可一次性纠正且不覆盖后续主动调整
    updatePreferences({
      app: { defaultAvatar: 'https://example.com/old-mascot.webp' },
      navigation: { accordion: true },
      widget: { timezone: true, timezoneButtonPosition: 'header' },
    });

    applySolidPreferenceMigrations(namespace);
    expect(preferences.app.defaultAvatar).toBe('');
    expect(preferences.navigation.accordion).toBe(false);
    expect(preferences.widget.timezone).toBe(false);
    expect(preferences.widget.timezoneButtonPosition).toBe('none');

    updatePreferences({ navigation: { accordion: true } });
    applySolidPreferenceMigrations(namespace);
    expect(preferences.navigation.accordion).toBe(true);
  });
});
