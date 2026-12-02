import type {
  InternalAxiosRequestConfig,
  RequestClientConfig,
  RequestClientOptions,
} from '@vben/request';

import { useAppConfig } from '@vben/hooks';
import { isCancel, RequestClient } from '@vben/request';

import {
  AdminApiError,
  isAdminApiError,
  isRawTransportErrorMessage,
  isServerErrorCode,
  resolveFriendlyServerErrorMessage,
} from './error';
import { formatBatchPathIds, serializeAdminQueryParams } from './query';
import {
  AUTH_TOKEN_HEADER,
  BIZ_IDEMPOTENT_DUPLICATE,
  BIZ_INVALID_TENANT_SWITCH,
  BIZ_LOGIN_LOCKED,
  BIZ_TENANT_UNAVAILABLE,
  DEFAULT_TENANT_ID,
  HTTP_STATUS_NOT_FOUND,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
  SUCCESS_CODE,
  TENANT_ID_HEADER,
} from './types';

/**
 * `/admin/**` HTTP 客户端工厂与 4 段确定性拦截链（裸 `satoken-admin`、`X-Tenant-Id`、Blob JSON 嗅探、`Result<T>` 解包与会话/租户异常单飞分发）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

const SESSION_EXPIRED_MESSAGE = '登录状态已失效，请重新登录';
const TENANT_EXPIRED_MESSAGE = '当前所属租户已停用或已过期，请联系平台管理员';
const INVALID_TENANT_SWITCH_MESSAGE =
  '目标租户不存在、已停用或已过期，已自动切回平台默认租户';
const RATE_LIMIT_MESSAGE = '操作过于频繁，请稍后再试';
const TOAST_COALESCE_MS = 2000;
const DEFAULT_API_TIMEOUT_MS = 15_000;

/**
 * 扩展管理端单次请求配置项。
 */
export interface AdminRequestConfig<
  T = unknown,
> extends RequestClientConfig<T> {
  /** 是否抑制全局错误弹窗（由调用方自行内联处理，如登录页异常） */
  silentError?: boolean;
  /** 是否跳过自动注入 `satoken-admin` 认证头（如匿名验证码接口） */
  skipAuthHeader?: boolean;
}

/**
 * 上层运行时处理器注册契约（由 `bootstrap.ts` 挂载后注入，解耦 API 层与 Store/Router/UI 依赖）。
 */
export interface RequestRuntimeHandlers {
  getAccessToken?: () => null | string | undefined;
  getActiveTenantId?: () => null | string | undefined;
  getLocale?: () => string | undefined;
  onErrorMessage?: (msg: string, error: AdminApiError) => void;
  onInvalidTenantSwitch?: (msg: string) => Promise<void> | void;
  onUnauthorized?: (
    reason: '401' | '101005',
    msg: string,
  ) => Promise<void> | void;
}

interface AxiosErrorLike {
  code?: string;
  config?: AdminRequestConfig & InternalAxiosRequestConfig;
  message?: string;
  response?: {
    config?: AdminRequestConfig & InternalAxiosRequestConfig;
    data?: unknown;
    headers?: Record<string, unknown>;
    status?: number;
  };
}

let runtimeHandlers: RequestRuntimeHandlers = {};
let isHandlingUnauthorized = false;
let lastUnauthorizedAt = -TOAST_COALESCE_MS;
let lastRateLimitAt = -TOAST_COALESCE_MS;
let lastInvalidTenantAt = -TOAST_COALESCE_MS;
let lastServerErrorAt = -TOAST_COALESCE_MS;

/**
 * 注册请求运行时的认证、租户与全局提示处理器。
 */
export function registerRequestHandlers(
  handlers: RequestRuntimeHandlers,
): void {
  runtimeHandlers = handlers;
}

/**
 * 清空 401/101005 强退提示的节流冷却窗口（用户重新登录成功后调用）。
 */
export function resetSessionExpiredCooldown(): void {
  lastUnauthorizedAt = -TOAST_COALESCE_MS;
}

/**
 * 重置运行时处理器与防重入节流状态（专供离线单测在用例间重置环境）。
 */
export function resetRequestRuntimeState(): void {
  runtimeHandlers = {};
  isHandlingUnauthorized = false;
  lastUnauthorizedAt = -TOAST_COALESCE_MS;
  lastRateLimitAt = -TOAST_COALESCE_MS;
  lastInvalidTenantAt = -TOAST_COALESCE_MS;
  lastServerErrorAt = -TOAST_COALESCE_MS;
}

export { formatBatchPathIds, serializeAdminQueryParams };

function stringifyHeaderValue(val: unknown): string {
  if (typeof val === 'string') {
    return val;
  }
  if (typeof val === 'number' || typeof val === 'boolean') {
    return String(val);
  }
  return '';
}

export function getHeaderValue(headers: unknown, targetKey: string): string {
  if (!headers || typeof headers !== 'object') {
    return '';
  }
  const lowered = targetKey.toLowerCase();
  if (
    typeof (headers as { get?: (key: string) => unknown }).get === 'function'
  ) {
    const val = (headers as { get: (key: string) => unknown }).get(lowered);
    return stringifyHeaderValue(val);
  }
  for (const [key, val] of Object.entries(headers as Record<string, unknown>)) {
    if (key.toLowerCase() === lowered) {
      return stringifyHeaderValue(val);
    }
  }
  return '';
}

function isJsonContentType(headers: unknown): boolean {
  const contentType = getHeaderValue(headers, 'content-type').toLowerCase();
  return contentType.includes('application/json');
}

function isLoginEndpointUrl(url?: string): boolean {
  return Boolean(url && /\/admin\/auth\/login(?:[/?#]|$)/.test(url));
}

function wasAuthenticatedRequest(
  config: (AdminRequestConfig & InternalAxiosRequestConfig) | undefined,
): boolean {
  const url = config?.url ?? '';
  if (isLoginEndpointUrl(url) || config?.skipAuthHeader) {
    return false;
  }
  if (getHeaderValue(config?.headers, AUTH_TOKEN_HEADER)) {
    return true;
  }
  return Boolean(runtimeHandlers.getAccessToken?.());
}

async function parseBlobError(
  blob: Blob,
  status: number | undefined,
  cause: unknown,
): Promise<AdminApiError | undefined> {
  try {
    const text = await blob.text();
    const parsed = JSON.parse(text) as {
      code?: unknown;
      data?: unknown;
      msg?: unknown;
      traceId?: unknown;
    };
    if (parsed && typeof parsed === 'object' && 'code' in parsed) {
      const numericCode = Number(parsed.code);
      return new AdminApiError({
        cause,
        code: Number.isFinite(numericCode) ? numericCode : (status ?? 500),
        data: parsed.data,
        msg: typeof parsed.msg === 'string' ? parsed.msg : '',
        status,
        traceId:
          typeof parsed.traceId === 'string' ? parsed.traceId : undefined,
      });
    }
  } catch {
    // 非合法 JSON 文本时回退常规异常归一分支
  }
  return undefined;
}

async function throwIfBlobJsonError(
  data: unknown,
  status: number | undefined,
  headers: unknown,
  rawSource: unknown,
): Promise<void> {
  if (
    typeof Blob === 'undefined' ||
    !(data instanceof Blob) ||
    !isJsonContentType(headers)
  ) {
    return;
  }
  const parsedErr = await parseBlobError(data, status, rawSource);
  if (parsedErr) {
    throw parsedErr;
  }
}

function resolveClientHttpFallbackMessage(
  code: number,
  rawMsg: string,
): string {
  const trimmed = rawMsg.trim();
  if (!isRawTransportErrorMessage(trimmed)) {
    return trimmed;
  }
  if (code === HTTP_STATUS_NOT_FOUND) {
    return '请求的接口资源不存在';
  }
  return '请求失败，请检查参数或稍后重试';
}

function normalizeError(error: unknown): AdminApiError {
  if (isAdminApiError(error)) {
    if (isServerErrorCode(error.code)) {
      const friendlyMsg = resolveFriendlyServerErrorMessage(
        error.code,
        error.msg,
      );
      if (friendlyMsg !== error.msg) {
        return new AdminApiError({
          cause: error.cause,
          code: error.code,
          data: error.data,
          msg: friendlyMsg,
          status: error.status,
          traceId: error.traceId,
        });
      }
    }
    return error;
  }

  const errLike = (error ?? {}) as AxiosErrorLike;
  const status = errLike.response?.status;
  const respData = errLike.response?.data as
    | undefined
    | {
        code?: unknown;
        data?: unknown;
        msg?: unknown;
        traceId?: unknown;
      };

  let code = status ?? 0;
  let rawMsg = typeof errLike.message === 'string' ? errLike.message : '';
  let data: unknown;
  let traceId: string | undefined;

  if (respData && typeof respData === 'object' && 'code' in respData) {
    const parsedCode = Number(respData.code);
    if (Number.isFinite(parsedCode)) {
      code = parsedCode;
    }
    if (typeof respData.msg === 'string') {
      rawMsg = respData.msg;
    }
    data = respData.data;
    traceId =
      typeof respData.traceId === 'string' ? respData.traceId : undefined;
  }

  const finalMsg =
    isServerErrorCode(code) || code <= 0
      ? resolveFriendlyServerErrorMessage(code, rawMsg)
      : resolveClientHttpFallbackMessage(code, rawMsg);

  return new AdminApiError({
    cause: error,
    code,
    data,
    msg: finalMsg,
    status,
    traceId,
  });
}

function extractRequestConfig(
  error: unknown,
  normalized: AdminApiError,
): (AdminRequestConfig & InternalAxiosRequestConfig) | undefined {
  const rawErr = error as AxiosErrorLike | undefined;
  const causeErr = normalized.cause as AxiosErrorLike | undefined;
  return (
    rawErr?.config ??
    rawErr?.response?.config ??
    causeErr?.config ??
    causeErr?.response?.config
  );
}

function emitCoalesced(lastAt: number, fn: () => void): number {
  const now = Date.now();
  if (now - lastAt < TOAST_COALESCE_MS) {
    return lastAt;
  }
  fn();
  return now;
}

function triggerUnauthorized(reason: '401' | '101005', msg: string): void {
  const now = Date.now();
  if (isHandlingUnauthorized || now - lastUnauthorizedAt < TOAST_COALESCE_MS) {
    return;
  }
  isHandlingUnauthorized = true;
  lastUnauthorizedAt = now;

  let task: Promise<unknown>;
  try {
    task = Promise.resolve(runtimeHandlers.onUnauthorized?.(reason, msg));
  } catch {
    isHandlingUnauthorized = false;
    return;
  }

  void task
    .catch(() => {
      // 隔离上层会话清理异常，避免锁死后续登出重登恢复
    })
    .finally(() => {
      isHandlingUnauthorized = false;
    });
}

/**
 * 构建对齐后端 `/admin/**` 契约的请求客户端实例。
 */
export function createAdminRequestClient(
  baseURL: string,
  options?: RequestClientOptions,
): RequestClient {
  const client = new RequestClient({
    paramsSerializer: (params: Record<string, unknown>) =>
      serializeAdminQueryParams(params ?? {}),
    responseReturn: 'data',
    timeout: DEFAULT_API_TIMEOUT_MS,
    ...options,
    baseURL,
  });
  if (options?.adapter) {
    client.instance.defaults.adapter = options.adapter;
  }

  // 1. 请求拦截器：注入裸 satoken-admin 与 X-Tenant-Id
  client.addRequestInterceptor({
    fulfilled: (config) => {
      const adminConfig = config as AdminRequestConfig &
        InternalAxiosRequestConfig;
      const token = runtimeHandlers.getAccessToken?.()?.trim();
      if (!adminConfig.skipAuthHeader && token) {
        adminConfig.headers[AUTH_TOKEN_HEADER] = token;
      }
      const tenantId = runtimeHandlers.getActiveTenantId?.()?.trim();
      adminConfig.headers[TENANT_ID_HEADER] = tenantId || DEFAULT_TENANT_ID;

      const locale = runtimeHandlers.getLocale?.()?.trim();
      if (locale) {
        adminConfig.headers['Accept-Language'] = locale;
      }
      return adminConfig;
    },
  });

  // 2. 响应拦截器阶段一：Blob 下载双态 JSON 异常前置嗅探（覆盖 HTTP 200 与 4xx/5xx）
  client.addResponseInterceptor({
    fulfilled: async (response) => {
      const isBlobRequest =
        response.config?.responseType === 'blob' ||
        (typeof Blob !== 'undefined' && response.data instanceof Blob);
      if (isBlobRequest) {
        await throwIfBlobJsonError(
          response.data,
          response.status,
          response.headers,
          response,
        );
      }
      return response;
    },
    rejected: async (error: unknown) => {
      const errLike = error as AxiosErrorLike | undefined;
      const resp = errLike?.response;
      if (resp) {
        await throwIfBlobJsonError(resp.data, resp.status, resp.headers, error);
      }
      throw error;
    },
  });

  // 3. 响应拦截器阶段二：Result<T> 统一解包（成功码 200）
  client.addResponseInterceptor({
    fulfilled: (response) => {
      const { config, data: responseData, status } = response;
      const returnMode = config?.responseReturn ?? 'data';
      if (returnMode === 'raw') {
        return response;
      }
      if (
        config?.responseType === 'blob' ||
        (typeof Blob !== 'undefined' && responseData instanceof Blob)
      ) {
        return responseData;
      }
      if (returnMode === 'body') {
        return responseData;
      }
      if (
        status >= 200 &&
        status < 400 &&
        responseData &&
        typeof responseData === 'object' &&
        (responseData as { code?: unknown }).code === SUCCESS_CODE
      ) {
        return (responseData as { data?: unknown }).data;
      }

      const payload = (responseData ?? {}) as {
        code?: unknown;
        data?: unknown;
        msg?: unknown;
        traceId?: unknown;
      };
      const code = Number(payload.code ?? status);
      throw new AdminApiError({
        cause: response,
        code: Number.isFinite(code) ? code : status,
        data: payload.data,
        msg: typeof payload.msg === 'string' ? payload.msg : '',
        status,
        traceId:
          typeof payload.traceId === 'string' ? payload.traceId : undefined,
      });
    },
  });

  // 4. 响应拦截器阶段三：异常归一、单飞登出/切租户回退与防重复报错
  client.addResponseInterceptor({
    rejected: (error: unknown) => {
      if (isCancel(error)) {
        return Promise.reject(error);
      }

      const normalized = normalizeError(error);
      const reqConfig = extractRequestConfig(error, normalized);
      const isLoginReq = isLoginEndpointUrl(reqConfig?.url);
      const authenticated = wasAuthenticatedRequest(reqConfig);

      if (normalized.code === HTTP_STATUS_UNAUTHORIZED && !isLoginReq) {
        triggerUnauthorized('401', SESSION_EXPIRED_MESSAGE);
        return Promise.reject(normalized);
      }

      if (normalized.code === BIZ_TENANT_UNAVAILABLE && authenticated) {
        triggerUnauthorized('101005', normalized.msg || TENANT_EXPIRED_MESSAGE);
        return Promise.reject(normalized);
      }

      if (normalized.code === BIZ_INVALID_TENANT_SWITCH) {
        const msg = normalized.msg || INVALID_TENANT_SWITCH_MESSAGE;
        lastInvalidTenantAt = emitCoalesced(lastInvalidTenantAt, () => {
          void Promise.resolve(
            runtimeHandlers.onInvalidTenantSwitch?.(msg),
          ).catch(() => {
            // 隔离上层租户恢复异常
          });
        });
        return Promise.reject(normalized);
      }

      if (normalized.code === BIZ_LOGIN_LOCKED || reqConfig?.silentError) {
        return Promise.reject(normalized);
      }

      if (
        normalized.code === HTTP_STATUS_TOO_MANY_REQUESTS ||
        normalized.code === BIZ_IDEMPOTENT_DUPLICATE
      ) {
        lastRateLimitAt = emitCoalesced(lastRateLimitAt, () => {
          runtimeHandlers.onErrorMessage?.(RATE_LIMIT_MESSAGE, normalized);
        });
      } else if (isServerErrorCode(normalized.code)) {
        lastServerErrorAt = emitCoalesced(lastServerErrorAt, () => {
          runtimeHandlers.onErrorMessage?.(normalized.msg, normalized);
        });
      } else {
        runtimeHandlers.onErrorMessage?.(normalized.msg, normalized);
      }

      return Promise.reject(normalized);
    },
  });

  return client;
}

const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);

/**
 * `/admin/**` 单例业务请求客户端（默认解包 Result.data）。
 */
export const requestClient = createAdminRequestClient(apiURL, {
  responseReturn: 'data',
});
