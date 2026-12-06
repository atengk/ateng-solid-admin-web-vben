import { DEFAULT_TENANT_ID } from '#/api';

/**
 * 同源 Swagger UI 内嵌页签的登录态与租户上下文桥接器。
 *
 * @author Ateng
 * @since 2026-12-06
 */

export interface OpenApiIframeAuthContext {
  followCurrentSession: () => boolean;
  getAccessToken: () => null | string | undefined;
  getActiveTenantId: () => null | string | undefined;
}

export interface SameOriginFetchWindow {
  Headers?: typeof Headers;
  Request?: typeof Request;
  __solidOpenApiFetchWrapped?: boolean;
  fetch?: typeof fetch;
  location?: {
    origin?: string;
  };
}

/**
 * 判定请求目标是否属于同源 `/admin` 管理端接口路径（避免向第三方外链或静态文档资源泄露鉴权凭据）。
 *
 * @param input fetch 首参
 * @param baseOrigin 当前同源窗口 origin
 * @returns 命中同源 `/admin` 前缀时返回解析后的 URL，否则返回 null
 */
export function resolveSameOriginAdminUrl(
  input: RequestInfo | URL,
  baseOrigin: string,
): null | URL {
  if (!baseOrigin) {
    return null;
  }

  let rawUrl: string;
  if (typeof input === 'string') {
    rawUrl = input;
  } else if (input instanceof URL) {
    rawUrl = input.href;
  } else if (typeof input === 'object' && input !== null && 'url' in input) {
    rawUrl = input.url;
  } else {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl, baseOrigin);
  } catch {
    return null;
  }

  if (parsed.origin !== baseOrigin) {
    return null;
  }

  if (parsed.pathname === '/admin' || parsed.pathname.startsWith('/admin/')) {
    return parsed;
  }

  return null;
}

function forwardAdminFetch(
  rawFetch: typeof fetch,
  targetWindow: SameOriginFetchWindow,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  headers?: Headers,
): Promise<Response> {
  const isRequestObject =
    typeof input === 'object' &&
    input !== null &&
    !(input instanceof URL) &&
    'url' in input;
  const nextInit: RequestInit = headers
    ? { ...init, headers, credentials: 'omit' }
    : { ...init, credentials: 'omit' };
  const RequestCtor =
    targetWindow.Request ||
    (typeof Request === 'undefined' ? undefined : Request);
  if (isRequestObject && RequestCtor) {
    return rawFetch(new RequestCtor(input, nextInit));
  }
  return rawFetch(input, nextInit);
}

/**
 * 为同源内嵌 Swagger UI 的 `contentWindow.fetch` 安装请求头注入包装器。
 * - 开启"跟随当前登录态"且请求同源 `/admin/**` 时，动态注入最新裸 `satoken-admin` 与 `X-Tenant-Id`；
 * - 关闭开关时彻底退避（剥离同源隐式 Cookie），由 Swagger UI 原生 `Authorize` 配置接管。
 *
 * @param targetWindow 同源 iframe 的 contentWindow
 * @param context 动态登录态与租户读取上下文
 * @returns 是否成功完成包装（同源且含 fetch 时返回 true，重复调用保持幂等）
 */
export function installSameOriginFetchInterceptor(
  targetWindow: null | SameOriginFetchWindow | undefined,
  context: OpenApiIframeAuthContext,
): boolean {
  if (!targetWindow || typeof targetWindow.fetch !== 'function') {
    return false;
  }

  if (targetWindow.__solidOpenApiFetchWrapped) {
    return true;
  }

  const rawFetch = targetWindow.fetch.bind(targetWindow);
  const windowOrigin =
    typeof window === 'undefined' ? '' : window.location.origin;
  const baseOrigin = targetWindow.location?.origin || windowOrigin;

  const wrappedFetch: typeof fetch = async (input, init) => {
    const currentOrigin = targetWindow.location?.origin || baseOrigin;
    const adminUrl = resolveSameOriginAdminUrl(input, currentOrigin);
    if (!adminUrl) {
      return rawFetch(input, init);
    }

    if (!context.followCurrentSession()) {
      return forwardAdminFetch(rawFetch, targetWindow, input, init);
    }

    const isRequestObject =
      typeof input === 'object' &&
      input !== null &&
      !(input instanceof URL) &&
      'url' in input;
    const HeadersCtor = targetWindow.Headers || Headers;
    const headers = new HeadersCtor(
      isRequestObject && 'headers' in input && input.headers
        ? input.headers
        : undefined,
    );
    if (init?.headers) {
      const overrideHeaders = new HeadersCtor(init.headers);
      overrideHeaders.forEach((value, key) => {
        headers.set(key, value);
      });
    }

    const token = context.getAccessToken()?.trim();
    if (token) {
      headers.set('satoken-admin', token);
    }

    const tenantId = context.getActiveTenantId()?.trim() || DEFAULT_TENANT_ID;
    headers.set('X-Tenant-Id', tenantId);

    return forwardAdminFetch(rawFetch, targetWindow, input, init, headers);
  };
  targetWindow.fetch = wrappedFetch;

  targetWindow.__solidOpenApiFetchWrapped = true;
  return true;
}
