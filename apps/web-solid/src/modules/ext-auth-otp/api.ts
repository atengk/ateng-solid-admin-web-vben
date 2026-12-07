import type { AdminRequestConfig } from '#/api';

import { isAdminApiError, requestClient } from '#/api';

/**
 * VBen 邮箱/短信验证码登录扩展模块 API 契约与限流冷却解析工具。
 *
 * @author Ateng
 * @since 2026-12-07
 */

/** 验证码发送与登录通道字面量 */
export type OtpChannel = 'email' | 'sms';

/** 验证码发送冷却错误码（对应后端 OTP_SEND_COOLDOWN） */
export const OTP_ERROR_SEND_COOLDOWN = 112_005;

/** 发送登录一次性验证码请求载荷（POST /admin/ext/auth-otp/send） */
export interface SendOtpRequest {
  captchaCode?: string;
  captchaKey?: string;
  channel: OtpChannel;
  target: string;
  tenantCode?: string;
}

/** 发送登录一次性验证码成功响应视图对象 */
export interface SendOtpVO {
  expireSeconds: number;
  maskedTarget: string;
  resendCooldownSeconds: number;
}

/** 112005 发送冷却异常携带的剩余等待秒数载体 */
export interface OtpCooldownDetailVO {
  retryAfterSeconds: number;
}

/**
 * 从发送接口抛出的 AdminApiError 中提取 `112005` 冷却剩余秒数。
 *
 * @param error 捕获到的异常对象
 * @returns 命中 `112005` 且含有效正秒数时返回向上取整后的秒数，否则返回 undefined
 */
export function extractRetryAfterSeconds(error: unknown): number | undefined {
  if (!isAdminApiError(error) || error.code !== OTP_ERROR_SEND_COOLDOWN) {
    return undefined;
  }
  const detail = error.data as Partial<OtpCooldownDetailVO> | undefined;
  const rawSeconds = detail?.retryAfterSeconds;
  if (
    typeof rawSeconds !== 'number' ||
    !Number.isFinite(rawSeconds) ||
    rawSeconds <= 0
  ) {
    return undefined;
  }
  return Math.max(1, Math.ceil(rawSeconds));
}

/**
 * 匿名申请发送登录一次性验证码（短信/邮箱）。
 *
 * @param data 发码通道、目标、可选租户编码与图形验证码凭据
 * @returns 脱敏目标、有效期与重发冷却秒数
 */
export async function sendOtpCodeApi(data: SendOtpRequest): Promise<SendOtpVO> {
  return await requestClient.post<SendOtpVO>('/admin/ext/auth-otp/send', data, {
    silentError: true,
    skipAuthHeader: true,
  } as AdminRequestConfig);
}
