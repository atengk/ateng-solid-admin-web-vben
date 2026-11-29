import { describe, expect, it } from 'vitest';

import { maskEmail, maskPhone } from '../mask';
import { evaluatePasswordPolicy } from '../password';

describe('mask utilities & strong password policy evaluator', () => {
  it('masks mobile phones and emails safely without leaking plaintext', () => {
    expect(maskPhone('13800138000')).toBe('138****8000');
    expect(maskPhone(' 13800138000 ')).toBe('138****8000');
    expect(maskPhone('12345')).toBe('12***');
    expect(maskPhone('')).toBe('');
    expect(maskPhone(null)).toBe('');

    expect(maskEmail('ops@example.com')).toBe('op***@example.com');
    expect(maskEmail('a@example.com')).toBe('a***@example.com');
    expect(maskEmail('ab@example.com')).toBe('a***@example.com');
    expect(maskEmail('invalid-email')).toBe('***');
    expect(maskEmail('')).toBe('');
    expect(maskEmail(null)).toBe('');
  });

  it('evaluates password length, whitespace/control chars, and 3-of-4 character classes', () => {
    const empty = evaluatePasswordPolicy('');
    expect(empty.valid).toBe(false);
    expect(empty.lengthOk).toBe(false);
    expect(empty.noWhitespace).toBe(false);

    const tooShort = evaluatePasswordPolicy('Ab1!567');
    expect(tooShort.lengthOk).toBe(false);
    expect(tooShort.valid).toBe(false);

    const tooLong = evaluatePasswordPolicy('Ab1!56789012345678901');
    expect(tooLong.length).toBe(21);
    expect(tooLong.lengthOk).toBe(false);
    expect(tooLong.valid).toBe(false);

    const withSpace = evaluatePasswordPolicy('Abcdef 1!');
    expect(withSpace.hasWhitespace).toBe(true);
    expect(withSpace.noWhitespace).toBe(false);
    expect(withSpace.valid).toBe(false);

    const twoClasses = evaluatePasswordPolicy('abcdefgh');
    expect(twoClasses.categoryCount).toBe(1);
    expect(twoClasses.categoriesOk).toBe(false);
    expect(twoClasses.valid).toBe(false);

    const threeClasses = evaluatePasswordPolicy('Abcdef12');
    expect(threeClasses.hasUpper).toBe(true);
    expect(threeClasses.hasLower).toBe(true);
    expect(threeClasses.hasDigit).toBe(true);
    expect(threeClasses.hasSpecial).toBe(false);
    expect(threeClasses.categoryCount).toBe(3);
    expect(threeClasses.valid).toBe(true);

    const fourClasses = evaluatePasswordPolicy('Ateng@2026');
    expect(fourClasses.categoryCount).toBe(4);
    expect(fourClasses.valid).toBe(true);
  });
});
