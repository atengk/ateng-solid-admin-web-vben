/**
 * 登录与会话回跳地址白名单清洗工具（阻断 Open Redirect、协议注入与登录页嵌套重定向）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

import { LOGIN_PATH } from '@vben/constants';

const REJECTED_REDIRECT_PREFIXES = [
  LOGIN_PATH,
  '/login',
  '/auth',
  '/403',
  '/404',
];
const SAFE_HOST_BASE = 'http://localhost';

function tryDecodeRecursively(raw: string, maxRounds = 2): string | undefined {
  let current = raw;
  for (let i = 0; i < maxRounds; i += 1) {
    try {
      const next = decodeURIComponent(current);
      if (next === current) {
        return current;
      }
      current = next;
    } catch {
      return undefined;
    }
  }
  return current;
}

function hasUnsafeControlOrSlash(candidate: string): boolean {
  if (!candidate.startsWith('/')) {
    return true;
  }
  if (
    candidate.startsWith('//') ||
    candidate.startsWith('/\\') ||
    candidate.includes('\\')
  ) {
    return true;
  }
  return /[\r\n\t\0]/.test(candidate);
}

/**
 * 校验登录或会话回跳的 `redirect` 参数：仅放行站内单斜杠相对路径。
 */
export function sanitizeRedirectTarget(
  rawRedirect: unknown,
): string | undefined {
  const candidate = Array.isArray(rawRedirect) ? rawRedirect[0] : rawRedirect;
  if (typeof candidate !== 'string') {
    return undefined;
  }
  const trimmed = candidate.trim();
  if (!trimmed || hasUnsafeControlOrSlash(trimmed)) {
    return undefined;
  }

  const decoded = tryDecodeRecursively(trimmed);
  if (!decoded || hasUnsafeControlOrSlash(decoded)) {
    return undefined;
  }

  try {
    const parsed = new URL(decoded, SAFE_HOST_BASE);
    if (parsed.origin !== SAFE_HOST_BASE) {
      return undefined;
    }
    const decodedPathname = tryDecodeRecursively(parsed.pathname);
    if (!decodedPathname || hasUnsafeControlOrSlash(decodedPathname)) {
      return undefined;
    }
    if (/^\/[a-z][a-z0-9+.-]*:/i.test(decodedPathname)) {
      return undefined;
    }
    const isRejectedPage = REJECTED_REDIRECT_PREFIXES.some(
      (prefix) =>
        decodedPathname === prefix || decodedPathname.startsWith(`${prefix}/`),
    );
    if (isRejectedPage) {
      return undefined;
    }
    return decoded;
  } catch {
    return undefined;
  }
}

/**
 * 为跳转登录页生成单层白名单 `redirect` 查询参数；已在登录/错误页或目标为默认首页时省略。
 */
export function buildLoginRedirectQuery(
  rawFullPath: unknown,
  defaultHomePath = '/dashboard',
): Record<string, string> {
  const safeRedirect = sanitizeRedirectTarget(rawFullPath);
  if (!safeRedirect || safeRedirect === defaultHomePath) {
    return {};
  }
  return { redirect: safeRedirect };
}

/**
 * 解析认证通过后最终可安全落地的目标路径。
 */
export function resolveSafePostLoginPath(
  rawRedirect: unknown,
  defaultHomePath = '/dashboard',
): string {
  return sanitizeRedirectTarget(rawRedirect) ?? defaultHomePath;
}
