import { listIcons } from '@vben/icons';

import { describe, expect, it } from 'vitest';

import {
  EP_ICON_NAMES,
  isKnownEpIcon,
  registerSolidIcons,
  resolveVbenMenuIcon,
  SEED_ELEMENT_PLUS_ICONS,
  toCompatibleMenuIcon,
} from '#/utils';

describe('bidirectional menu icon resolver & offline ep collection', () => {
  it('registers all offline ep icons including all 16 seed menu icons', () => {
    registerSolidIcons();
    const registeredEpIcons = listIcons('', 'ep');
    expect(registeredEpIcons.length).toBeGreaterThan(250);
    expect(EP_ICON_NAMES.length).toBeGreaterThan(250);

    for (const seedIcon of SEED_ELEMENT_PLUS_ICONS) {
      const resolved = resolveVbenMenuIcon(seedIcon);
      expect(resolved).toBeDefined();
      expect(resolved?.startsWith('ep:')).toBe(true);
      const kebabName = resolved?.slice('ep:'.length) ?? '';
      expect(isKnownEpIcon(kebabName)).toBe(true);
      expect(registeredEpIcons).toContain(resolved);
    }
  });

  it('normalizes legacy PascalCase, el-icon-* prefixes, and passes through Iconify or URL icons', () => {
    expect(resolveVbenMenuIcon('OfficeBuilding')).toBe('ep:office-building');
    expect(resolveVbenMenuIcon('UserFilled')).toBe('ep:user-filled');
    expect(resolveVbenMenuIcon('el-icon-user')).toBe('ep:user');
    expect(resolveVbenMenuIcon('el-icon-OfficeBuilding')).toBe(
      'ep:office-building',
    );
    expect(resolveVbenMenuIcon('el-icon-office-building')).toBe(
      'ep:office-building',
    );

    expect(resolveVbenMenuIcon('ep:user')).toBe('ep:user');
    expect(resolveVbenMenuIcon('lucide:shield')).toBe('lucide:shield');
    expect(resolveVbenMenuIcon('ant-design:home-outlined')).toBe(
      'ant-design:home-outlined',
    );
    expect(resolveVbenMenuIcon('https://example.com/icon.svg')).toBe(
      'https://example.com/icon.svg',
    );

    expect(resolveVbenMenuIcon(null)).toBeUndefined();
    expect(resolveVbenMenuIcon(undefined)).toBeUndefined();
    expect(resolveVbenMenuIcon('')).toBeUndefined();
    expect(resolveVbenMenuIcon('   ')).toBeUndefined();
  });

  it('preserves legacy unprefixed icon names when converting back for persistence', () => {
    expect(toCompatibleMenuIcon('ep:office-building', 'OfficeBuilding')).toBe(
      'OfficeBuilding',
    );
    expect(toCompatibleMenuIcon('ep:user-filled', 'el-icon-UserFilled')).toBe(
      'el-icon-UserFilled',
    );
    expect(toCompatibleMenuIcon('ep:office-building')).toBe('OfficeBuilding');
    expect(toCompatibleMenuIcon('ep:user', 'ep:user')).toBe('ep:user');
    expect(toCompatibleMenuIcon('lucide:shield', 'Setting')).toBe(
      'lucide:shield',
    );
    expect(toCompatibleMenuIcon('')).toBe('');

    for (const [legacyName, expectedKebab] of [
      ['DArrowLeft', 'd-arrow-left'],
      ['DArrowRight', 'd-arrow-right'],
      ['DCaret', 'd-caret'],
    ] as const) {
      expect(resolveVbenMenuIcon(legacyName)).toBe(`ep:${expectedKebab}`);
      expect(isKnownEpIcon(expectedKebab)).toBe(true);
      expect(toCompatibleMenuIcon(`ep:${expectedKebab}`)).toBe(legacyName);
    }
  });
});
