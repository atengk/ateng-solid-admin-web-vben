import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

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
import { OFFLINE_ICON_SUBSETS } from '#/utils/offline-icon-subsets';

const nodeRequire = createRequire(import.meta.url);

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
    expect(resolveVbenMenuIcon('Globe')).toBe('lucide:globe');
    expect(resolveVbenMenuIcon('el-icon-Globe')).toBe('lucide:globe');
    expect(toCompatibleMenuIcon('lucide:globe', 'Globe')).toBe('Globe');
    expect(resolveVbenMenuIcon('Laptop')).toBe('lucide:laptop');
    expect(resolveVbenMenuIcon('el-icon-Laptop')).toBe('lucide:laptop');
    expect(toCompatibleMenuIcon('lucide:laptop', 'Laptop')).toBe('Laptop');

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

  it('registers offline subsets for lucide, mdi, ant-design, and fluent-mdl2 matching @iconify/json', () => {
    registerSolidIcons();

    const expectedByPrefix = {
      'ant-design': ['upload-outlined'],
      'fluent-mdl2': ['world-clock'],
      lucide: ['globe', 'laptop', 'layout-dashboard', 'shield', 'user'],
      mdi: ['home-outline', 'keyboard-esc'],
    } as const;

    const jsonDir = join(
      dirname(nodeRequire.resolve('@iconify/json/package.json')),
      'json',
    );

    for (const [prefix, iconNames] of Object.entries(expectedByPrefix)) {
      const registered = listIcons('', prefix);
      const subset = OFFLINE_ICON_SUBSETS.find(
        (item) => item.prefix === prefix,
      );
      const sourceJson = JSON.parse(
        readFileSync(join(jsonDir, `${prefix}.json`), 'utf8'),
      ) as {
        height?: number;
        icons: Record<string, { body: string }>;
        width?: number;
      };

      expect(subset).toBeDefined();
      expect(subset?.width).toBe(sourceJson.width);
      expect(subset?.height).toBe(sourceJson.height);

      for (const name of iconNames) {
        expect(registered).toContain(`${prefix}:${name}`);
        expect(subset?.icons[name]?.body).toBe(sourceJson.icons[name]?.body);
      }
    }
  });
});
