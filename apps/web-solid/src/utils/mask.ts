/**
 * 只读展示场景个人敏感信息脱敏工具（对应 `ADR-0007` 列表/概览脱敏显示 + 内存真明文复制）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/**
 * 对手机号码执行掩码脱敏（11 位手机号展示为 `138****8000`）。
 *
 * @param phone 原始手机号
 * @returns 脱敏字符串；空值返回空串
 */
export function maskPhone(phone?: null | string): string {
  const trimmed = typeof phone === 'string' ? phone.trim() : '';
  if (!trimmed) {
    return '';
  }
  if (trimmed.length >= 11) {
    return `${trimmed.slice(0, 3)}****${trimmed.slice(-4)}`;
  }
  if (trimmed.length >= 7) {
    return `${trimmed.slice(0, 2)}****${trimmed.slice(-2)}`;
  }
  if (trimmed.length > 2) {
    return `${trimmed.slice(0, 2)}***`;
  }
  return '***';
}

/**
 * 对电子邮箱执行掩码脱敏（如 `ops@example.com` 展示为 `op***@example.com`）。
 *
 * @param email 原始邮箱地址
 * @returns 脱敏邮箱字符串；空值返回空串
 */
export function maskEmail(email?: null | string): string {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed) {
    return '';
  }
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return '***';
  }
  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex);
  const prefixLength = localPart.length > 2 ? 2 : 1;
  return `${localPart.slice(0, prefixLength)}***${domainPart}`;
}

/**
 * 列表手机号码安全格式化（若服务端 `@FieldSensitive` 已脱敏直接展示，否则前端兜底掩码）。
 *
 * @param phone 原始或已脱敏手机号
 * @param fallback 空值占位文本（默认 `'--'`）
 * @returns 脱敏手机号或占位符
 */
export function formatMaskedPhone(
  phone?: null | string,
  fallback = '--',
): string {
  const trimmed = typeof phone === 'string' ? phone.trim() : '';
  if (!trimmed) {
    return fallback;
  }
  if (trimmed.includes('*')) {
    return trimmed;
  }
  return maskPhone(trimmed) || fallback;
}

/**
 * 列表电子邮箱安全格式化（若服务端 `@FieldSensitive` 已脱敏直接展示，否则前端兜底掩码）。
 *
 * @param email 原始或已脱敏邮箱
 * @param fallback 空值占位文本（默认 `'--'`）
 * @returns 脱敏邮箱或占位符
 */
export function formatMaskedEmail(
  email?: null | string,
  fallback = '--',
): string {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed) {
    return fallback;
  }
  if (trimmed.includes('*')) {
    return trimmed;
  }
  return maskEmail(trimmed) || fallback;
}
