import {
  BIZ_IDEMPOTENT_DUPLICATE,
  BIZ_INVALID_TENANT_SWITCH,
  BIZ_LOGIN_LOCKED,
  BIZ_TENANT_UNAVAILABLE,
  HTTP_STATUS_BAD_GATEWAY,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_GATEWAY_TIMEOUT,
  HTTP_STATUS_INTERNAL_ERROR,
  HTTP_STATUS_SERVICE_UNAVAILABLE,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
} from './types';

/**
 * `/admin/**` 请求业务异常定义、错误码分类与友好友中文文案清洗工具。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 登录防爆破锁定维度字面量 */
export type LoginLockType = 'ACCOUNT' | 'IP';

/** 错误码 101004 携带的防爆破倒计时详情 */
export interface LoginLockDetailVO {
  lockType: LoginLockType;
  remainSeconds: number;
}

export const SERVER_ERROR_MESSAGE = '系统繁忙，请稍后再试';
export const GATEWAY_ERROR_MESSAGE = '网关或后端服务连接异常，请稍后重试';
export const SERVICE_UNAVAILABLE_MESSAGE = '服务暂不可用，请稍后重试';
export const NETWORK_TIMEOUT_MESSAGE = '网络请求超时或服务连接异常，请稍后重试';

const RAW_TRANSPORT_STATUS_PATTERN =
  /^(?:\d{3}\s+)?(?:Bad Gateway|Gateway Time-?out|Service Temporarily Unavailable|Service Unavailable|Internal Server Error)$/i;

const GLOBAL_HANDLED_ERROR_CODES = new Set<number>([
  BIZ_IDEMPOTENT_DUPLICATE,
  BIZ_INVALID_TENANT_SWITCH,
  BIZ_TENANT_UNAVAILABLE,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
]);

export interface AdminApiErrorInit {
  cause?: unknown;
  code: number;
  data?: unknown;
  msg: string;
  status?: number;
  traceId?: string;
}

/**
 * 管理端统一 API 业务/网络异常对象。
 */
export class AdminApiError extends Error {
  public override readonly cause?: unknown;
  public readonly code: number;
  public readonly data?: unknown;
  public readonly msg: string;
  public readonly status?: number;
  public readonly traceId?: string;

  constructor(init: AdminApiErrorInit) {
    super(init.msg || SERVER_ERROR_MESSAGE);
    this.name = 'AdminApiError';
    this.code = init.code;
    this.msg = init.msg || SERVER_ERROR_MESSAGE;
    this.traceId = init.traceId;
    this.data = init.data;
    this.status = init.status;
    this.cause = init.cause;
  }
}

/**
 * 判断未知异常是否为 {@link AdminApiError}。
 */
export function isAdminApiError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError;
}

/**
 * 判断状态码是否属于 5xx 或连接/超时类服务端异常。
 */
export function isServerErrorCode(code: number): boolean {
  return (code >= HTTP_STATUS_INTERNAL_ERROR && code < 600) || code <= 0;
}

/**
 * 判断异常是否为超管跨租户观察视角失效（`100002`）。
 */
export function isInvalidTenantSwitchError(error: unknown): boolean {
  if (error instanceof AdminApiError) {
    return error.code === BIZ_INVALID_TENANT_SWITCH;
  }
  if (error && typeof error === 'object' && 'code' in error) {
    return (error as { code?: unknown }).code === BIZ_INVALID_TENANT_SWITCH;
  }
  return false;
}

/**
 * 判断异常是否为防爆破锁定（`101004`）。
 */
export function isLoginLockedError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError && error.code === BIZ_LOGIN_LOCKED;
}

/**
 * 提取 `101004` 错误中携带的结构化倒计时详情。
 */
export function extractLoginLockDetail(
  error: unknown,
): LoginLockDetailVO | undefined {
  if (!isLoginLockedError(error)) {
    return undefined;
  }
  const detail = error.data as Partial<LoginLockDetailVO> | undefined;
  if (
    detail &&
    (detail.lockType === 'ACCOUNT' || detail.lockType === 'IP') &&
    typeof detail.remainSeconds === 'number'
  ) {
    return {
      lockType: detail.lockType,
      remainSeconds: detail.remainSeconds,
    };
  }
  return undefined;
}

/**
 * 判断原始错误消息是否为空白、HTML 页面或 Axios/网关英文底层报文。
 */
export function isNetworkOrTimeoutMessage(raw: string): boolean {
  return (
    raw.startsWith('timeout of ') ||
    raw === 'Network Error' ||
    raw.includes('ERR_NETWORK') ||
    raw.includes('ECONNABORTED') ||
    raw.includes('ECONNREFUSED') ||
    raw.includes('Failed to fetch')
  );
}

export function isRawTransportErrorMessage(raw: string): boolean {
  if (!raw) {
    return true;
  }
  return (
    isNetworkOrTimeoutMessage(raw) ||
    raw.startsWith('Request failed with status code ') ||
    raw.startsWith('HTTP Request Failed') ||
    raw.startsWith('<') ||
    RAW_TRANSPORT_STATUS_PATTERN.test(raw)
  );
}

/**
 * 将 `5xx`/断网异常收敛为中文友好文案，避免英文栈或 HTML 文本泄漏至前端提示。
 */
export function resolveFriendlyServerErrorMessage(
  code: number,
  rawMsg?: string,
): string {
  const raw = rawMsg?.trim() ?? '';
  if (!isRawTransportErrorMessage(raw)) {
    return raw;
  }
  if (code <= 0 || isNetworkOrTimeoutMessage(raw)) {
    return NETWORK_TIMEOUT_MESSAGE;
  }
  if (
    code === HTTP_STATUS_BAD_GATEWAY ||
    code === HTTP_STATUS_GATEWAY_TIMEOUT
  ) {
    return GATEWAY_ERROR_MESSAGE;
  }
  if (code === HTTP_STATUS_SERVICE_UNAVAILABLE) {
    return SERVICE_UNAVAILABLE_MESSAGE;
  }
  return SERVER_ERROR_MESSAGE;
}

/**
 * 判断异常是否已由全局请求拦截器处理提示或跳转。
 */
export function isGlobalHandledError(error: unknown): boolean {
  if (!(error instanceof AdminApiError)) {
    return false;
  }
  return (
    GLOBAL_HANDLED_ERROR_CODES.has(error.code) || isServerErrorCode(error.code)
  );
}

/**
 * 为表单或卡片内联横幅提取可安全展示的中文诊断文案。
 */
export function resolveContextualErrorMessage(
  error: unknown,
  contextualFallback: string,
): string {
  if (isGlobalHandledError(error)) {
    return contextualFallback;
  }
  if (error instanceof AdminApiError) {
    const raw = error.msg?.trim() ?? '';
    if (isRawTransportErrorMessage(raw)) {
      return contextualFallback;
    }
    return raw;
  }
  if (error instanceof Error) {
    const raw = error.message?.trim() ?? '';
    if (raw && !isRawTransportErrorMessage(raw)) {
      return raw;
    }
  }
  return contextualFallback;
}

/**
 * 并行等待多请求全部完成后汇总结果；若存在失败项，优先抛出非 `100002` 错误以免掩盖 `401` 或服务端异常。
 */
export async function awaitAllSettledRequests<
  const T extends readonly Promise<unknown>[],
>(tasks: T): Promise<{ [K in keyof T]: Awaited<T[K]> }> {
  const results = await Promise.allSettled(tasks);
  const rejected = results.filter(
    (item): item is PromiseRejectedResult => item.status === 'rejected',
  );
  if (rejected.length > 0) {
    const primaryFailure =
      rejected.find((item) => !isInvalidTenantSwitchError(item.reason)) ??
      rejected[0];
    if (primaryFailure) {
      throw primaryFailure.reason;
    }
  }
  return results.map(
    (item) => (item as PromiseFulfilledResult<unknown>).value,
  ) as {
    [K in keyof T]: Awaited<T[K]>;
  };
}
