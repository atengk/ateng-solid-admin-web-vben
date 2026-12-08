import type { AdminRequestConfig } from '#/api';

import { requestClient } from '#/api';

/**
 * VBen 第三方社交登录扩展 API 契约、公开渠道元信息解析与安全头像过滤工具。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/**
 * 社交授权回调静态公开路径（全端前后端统一锚点）。
 */
export const SOCIAL_CALLBACK_PATH = '/auth/social/callback';

/**
 * 社交登录扩展业务错误码集合（与后端 ExtAuthSocialResultCode `113001~113012` 对齐）。
 */
export const SOCIAL_ERROR_EXTENSION_DISABLED = 113_001;
export const SOCIAL_ERROR_PROVIDER_UNAVAILABLE = 113_002;
export const SOCIAL_ERROR_REDIRECT_URI_INVALID = 113_003;
export const SOCIAL_ERROR_STATE_INVALID = 113_004;
export const SOCIAL_ERROR_TICKET_INVALID = 113_005;
export const SOCIAL_ERROR_ACCOUNT_ALREADY_BOUND = 113_006;
export const SOCIAL_ERROR_CHANNEL_ALREADY_BOUND = 113_007;
export const SOCIAL_ERROR_BINDING_NOT_FOUND = 113_008;
export const SOCIAL_ERROR_BIND_PRINCIPAL_MISMATCH = 113_009;
export const SOCIAL_ERROR_STORE_UNAVAILABLE = 113_010;
export const SOCIAL_ERROR_EXCHANGE_FAILED = 113_011;
export const SOCIAL_ERROR_SNAPSHOT_USER_REJECTED = 113_012;

/**
 * 登录绑定提交失败时需自动撤回登录覆盖层与暂存绑定凭据的错误码列表。
 */
export const SOCIAL_OVERLAY_CLEAR_ERROR_CODES = [
  SOCIAL_ERROR_TICKET_INVALID,
  SOCIAL_ERROR_ACCOUNT_ALREADY_BOUND,
  SOCIAL_ERROR_CHANNEL_ALREADY_BOUND,
] as const;

/** 支持的第三方社交平台协议类型枚举 */
export type SocialProviderType =
  | 'DINGTALK'
  | 'FEISHU'
  | 'GITEE'
  | 'GITHUB'
  | 'OIDC'
  | 'WECHAT_OPEN'
  | 'WECOM';

/** 社交授权意图模式 */
export type SocialAuthorizeMode = 'bind' | 'login';

/** 社交回调分流结果状态枚举 */
export type SocialCallbackStatus =
  | 'BIND_REQUIRED'
  | 'BOUND'
  | 'CANCELLED'
  | 'LOGIN_READY';

/** 登录前 `login-config` 暴露的公开非密社交渠道描述符 */
export interface SocialPublicProviderVO {
  displayName: string;
  icon: string;
  providerKey: string;
  providerType: string;
  sort: number;
}

/** 申请社交授权跳转链接请求体（POST /admin/ext/auth-social/authorize） */
export interface SocialAuthorizeRequest {
  mode?: SocialAuthorizeMode;
  postLoginRedirect?: string;
  providerKey: string;
  redirectUri?: string;
  tenantCode?: string;
}

/** 社交授权链接申请响应视图（SocialAuthorizeVO） */
export interface SocialAuthorizeVO {
  authorizeUrl: string;
}

/** 社交授权回调换码与分流校验请求体（POST /admin/ext/auth-social/callback） */
export interface SocialCallbackRequest {
  authCode?: string;
  code?: string;
  error?: string;
  errorDescription?: string;
  providerKey?: string;
  state: string;
}

/** 首登待绑定界面非敏外部社交账号预览快照（SocialPreviewVO） */
export interface SocialPreviewVO {
  avatar?: null | string;
  nickname?: null | string;
  providerKey: string;
  providerType: string;
  username?: null | string;
}

/** 社交授权回调分流响应视图（SocialCallbackVO） */
export interface SocialCallbackVO {
  bindTicket?: null | string;
  expireSeconds?: null | number;
  loginTicket?: null | string;
  message?: null | string;
  mode: string;
  postLoginRedirect?: null | string;
  socialPreview?: null | SocialPreviewVO;
  status: string;
  tenantCode?: null | string;
}

/** 个人中心当前已绑定第三方社交账号展示视图（SocialBindingVO） */
export interface SocialBindingVO {
  boundTime?: null | string;
  externalAvatar?: null | string;
  externalNickname?: null | string;
  externalUsername?: null | string;
  lastLoginTime?: null | string;
  providerKey: string;
  providerType: string;
}

const PROVIDER_DISPLAY_LABEL_MAP: Readonly<Record<string, string>> = {
  DINGTALK: '钉钉',
  FEISHU: '飞书',
  GITEE: 'Gitee',
  GITHUB: 'GitHub',
  OIDC: 'OIDC',
  WECHAT_OPEN: '微信',
  WECOM: '企业微信',
};

const DEFAULT_PROVIDER_SORT = 100;

/**
 * 解析并排序后端 `login-config` 下发的公开社交渠道列表。
 *
 * @param metadata 登录扩展公开元数据对象（`loginExtensionMetadata['auth-social']`）
 * @returns 去重并按 `sort ASC, providerKey ASC` 排序的渠道列表
 */
export function parsePublicSocialProviders(
  metadata?: null | Readonly<Record<string, unknown>>,
): SocialPublicProviderVO[] {
  const rawList = metadata?.providers;
  if (!Array.isArray(rawList)) {
    return [];
  }

  const seen = new Set<string>();
  const parsed: SocialPublicProviderVO[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const candidate = item as Record<string, unknown>;
    const rawKey =
      typeof candidate.providerKey === 'string'
        ? candidate.providerKey.trim().toLowerCase()
        : '';
    const rawType =
      typeof candidate.providerType === 'string'
        ? candidate.providerType.trim().toUpperCase()
        : '';
    if (!rawKey || !rawType || seen.has(rawKey)) {
      continue;
    }
    seen.add(rawKey);
    const displayName =
      typeof candidate.displayName === 'string' && candidate.displayName.trim()
        ? candidate.displayName.trim()
        : resolveSocialProviderLabel(rawType, rawKey);
    const icon =
      typeof candidate.icon === 'string' && candidate.icon.trim()
        ? candidate.icon.trim().toLowerCase()
        : rawType.toLowerCase();
    const sort =
      typeof candidate.sort === 'number' && Number.isFinite(candidate.sort)
        ? Math.trunc(candidate.sort)
        : DEFAULT_PROVIDER_SORT;

    parsed.push({
      displayName,
      icon,
      providerKey: rawKey,
      providerType: rawType,
      sort,
    });
  }

  return parsed.toSorted((left, right) => {
    if (left.sort !== right.sort) {
      return left.sort - right.sort;
    }
    return left.providerKey.localeCompare(right.providerKey);
  });
}

/**
 * 基于当前运行环境或指定 Origin 生成后端认可的 `/auth/social/callback` 动态回调地址。
 *
 * @param origin 可选显式 Origin，缺省读取 `window.location.origin`
 * @returns 完整动态回调 URL；无可用 Origin 时返回空串
 */
export function buildSocialCallbackRedirectUri(origin?: string): string {
  let candidate = '';
  if (typeof origin === 'string') {
    candidate = origin.trim();
  } else if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
  ) {
    candidate = window.location.origin.trim();
  }
  if (!candidate) {
    return '';
  }
  return `${candidate.replace(/\/+$/, '')}${SOCIAL_CALLBACK_PATH}`;
}

/**
 * 根据社交平台协议枚举解析中文展示名，未知协议回退渠道标识。
 *
 * @param providerType 平台协议类型枚举字符串
 * @param fallback 回退展示文案
 * @returns 面向用户的平台名称
 */
export function resolveSocialProviderLabel(
  providerType?: null | string,
  fallback = '第三方账号',
): string {
  const normalized =
    typeof providerType === 'string' ? providerType.trim().toUpperCase() : '';
  return (
    (normalized ? PROVIDER_DISPLAY_LABEL_MAP[normalized] : undefined) ??
    fallback
  );
}

/**
 * 过滤并清洗外部社交头像链接，仅放行 `http://` 或 `https://` 协议地址。
 *
 * @param rawUrl 第三方平台返回的头像 URL
 * @returns 安全的 `http(s)` 链接；非法或非安全协议返回 `undefined`
 */
export function sanitizeExternalAvatarUrl(
  rawUrl?: null | string,
): string | undefined {
  if (typeof rawUrl !== 'string') {
    return undefined;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return undefined;
  }
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : undefined;
}

/**
 * 申请第三方社交授权跳转 URL（未登录扫码与已登录主动绑定共用入口）。
 *
 * @param data 渠道标识、模式、可选租户编码及动态回调参数
 * @returns 拼接完成的第三方授权地址
 */
export async function requestSocialAuthorizeApi(
  data: SocialAuthorizeRequest,
): Promise<SocialAuthorizeVO> {
  const isBindMode = data.mode === 'bind';
  return await requestClient.post<SocialAuthorizeVO>(
    '/admin/ext/auth-social/authorize',
    data,
    {
      silentError: true,
      skipAuthHeader: !isBindMode,
    } as AdminRequestConfig,
  );
}

/**
 * 提交第三方回调参数完成服务端 state 消费、换码与四态结果分流。
 *
 * @param data 回调 Query 中的 state、code/authCode 或取消 error 参数
 * @returns 回调状态、一次性票据与非敏外部账号预览
 */
export async function submitSocialCallbackApi(
  data: SocialCallbackRequest,
): Promise<SocialCallbackVO> {
  return await requestClient.post<SocialCallbackVO>(
    '/admin/ext/auth-social/callback',
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 查询当前登录主体归属租户下已绑定的社交账号列表（空集合保底）。
 *
 * @returns 当前用户已绑定的社交渠道视图列表
 */
export async function getSocialBindingsApi(): Promise<SocialBindingVO[]> {
  const list = await requestClient.get<SocialBindingVO[]>(
    '/admin/ext/auth-social/bindings',
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 解绑当前登录主体在指定社交渠道的绑定记录。
 *
 * @param providerKey 社交渠道配置键（小写）
 */
export async function unbindSocialAccountApi(
  providerKey: string,
): Promise<void> {
  const normalized = providerKey.trim();
  if (!normalized) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/ext/auth-social/bindings/${encodeURIComponent(normalized)}`,
  );
}
