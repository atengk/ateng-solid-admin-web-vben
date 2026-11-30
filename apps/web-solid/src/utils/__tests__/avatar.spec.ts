import { describe, expect, it } from 'vitest';

import { formatAvatarInitial, normalizeAvatarSrc } from '../avatar';

describe('avatar utils', () => {
  it('extracts uppercase initial from nickname first and falls back to username or U', () => {
    expect(formatAvatarInitial('超级管理员', 'admin')).toBe('超');
    expect(formatAvatarInitial('  alice ', 'alice01')).toBe('A');
    expect(formatAvatarInitial('', 'ops_user')).toBe('O');
    expect(formatAvatarInitial(null, '   ')).toBe('U');
    expect(formatAvatarInitial(undefined, undefined)).toBe('U');
  });

  it('normalizes blank avatar urls to undefined so text initial renders consistently', () => {
    expect(normalizeAvatarSrc(null)).toBeUndefined();
    expect(normalizeAvatarSrc(undefined)).toBeUndefined();
    expect(normalizeAvatarSrc('')).toBeUndefined();
    expect(normalizeAvatarSrc('   ')).toBeUndefined();
    expect(normalizeAvatarSrc('  https://example.com/a.png  ')).toBe(
      'https://example.com/a.png',
    );
  });
});
