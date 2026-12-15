import type {
  SsoClientStatus,
  SsoClientType,
  SsoClientVO,
  SsoJwkOverviewVO,
  SsoSecretGraceHours,
} from './api/sso-server';

import { message } from 'antdv-next';

/**
 * VBen 统一身份源（ext-sso-server）权限码、Scope 语义字典、URI/Origin 校验、
 * 安全回调地址清洗、接入配置片段生成及剪贴板反馈工具集合。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 统一身份源菜单按钮权限码（对齐服务端 sys_menu 61001 ~ 61007） */
export const SSO_SERVER_PERMS = {
  CREATE: 'ext:sso-server:create',
  DELETE: 'ext:sso-server:delete',
  LIST: 'ext:sso-server:list',
  REVOKE_GRANT: 'ext:sso-server:revoke-grant',
  ROTATE_KEY: 'ext:sso-server:rotate-key',
  ROTATE_SECRET: 'ext:sso-server:rotate-secret',
  UPDATE: 'ext:sso-server:update',
} as const;

export const MAX_SSO_URI_ITEMS = 20;
export const MAX_SSO_SCOPE_ITEMS = 30;
export const MAX_SSO_SCOPE_LENGTH = 64;
export const MIN_ACCESS_TTL_SECONDS = 60;
export const MAX_ACCESS_TTL_SECONDS = 86_400;
export const MIN_REFRESH_TTL_SECONDS = 300;
export const MAX_REFRESH_TTL_SECONDS = 7_776_000;
export const CLIENT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,63}$/i;

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', '[::1]', 'localhost']);

export type AntTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

export interface SelectOption<T> {
  description?: string;
  label: string;
  value: T;
}

export interface TagVisualMeta {
  color: AntTagColor;
  label: string;
}

export interface ScopeMeta {
  description: string;
  label: string;
  required?: boolean;
  scope: string;
}

export const STANDARD_OIDC_SCOPES: readonly ScopeMeta[] = [
  {
    description:
      '读取用户唯一标识（sub）及所属租户标识（tenant_id / tenant_code）',
    label: '基础身份标识 (openid)',
    required: true,
    scope: 'openid',
  },
  {
    description: '读取用户名、昵称、头像地址与性别信息',
    label: '个人基础资料 (profile)',
    scope: 'profile',
  },
  {
    description: '读取已绑定的电子邮箱地址',
    label: '电子邮箱 (email)',
    scope: 'email',
  },
  {
    description: '读取已绑定的手机号码',
    label: '手机号码 (phone)',
    scope: 'phone',
  },
];

const STANDARD_SCOPE_MAP = new Map<string, ScopeMeta>(
  STANDARD_OIDC_SCOPES.map((item) => [item.scope, item]),
);

export const SSO_CLIENT_TYPE_OPTIONS: readonly SelectOption<SsoClientType>[] = [
  {
    description:
      '适用于拥有安全后端的服务端应用（Web 后端、微服务等），签发客户端密钥',
    label: '机密客户端 (CONFIDENTIAL)',
    value: 'CONFIDENTIAL',
  },
  {
    description:
      '适用于浏览器 SPA、移动端与桌面端应用，无客户端密钥且强制 PKCE S256',
    label: '公开客户端 (PUBLIC)',
    value: 'PUBLIC',
  },
];

export const SSO_CLIENT_STATUS_OPTIONS: readonly SelectOption<SsoClientStatus>[] =
  [
    { label: '正常', value: 0 },
    { label: '停用', value: 1 },
  ];

export const SSO_AUTH_METHOD_OPTIONS: readonly SelectOption<string>[] = [
  { label: 'HTTP Basic (client_secret_basic)', value: 'client_secret_basic' },
  { label: '表单 POST (client_secret_post)', value: 'client_secret_post' },
];

export const SSO_GRANT_TYPE_OPTIONS: readonly SelectOption<string>[] = [
  { label: '授权码模式 (authorization_code)', value: 'authorization_code' },
  { label: '刷新令牌 (refresh_token)', value: 'refresh_token' },
  { label: '客户端凭据 (client_credentials)', value: 'client_credentials' },
];

export const SSO_GRACE_HOURS_OPTIONS: readonly SelectOption<SsoSecretGraceHours>[] =
  [
    { label: '0 小时（立即作废旧密钥）', value: 0 },
    { label: '1 小时', value: 1 },
    { label: '6 小时', value: 6 },
    { label: '24 小时（推荐默认）', value: 24 },
    { label: '72 小时', value: 72 },
  ];

export const SSO_DISCOVERY_ENDPOINT_META: readonly {
  key: string;
  label: string;
  method: string;
}[] = [
  { key: 'discovery', label: 'OIDC Discovery 文档', method: 'GET' },
  { key: 'jwks', label: 'JWKS 公钥集合', method: 'GET' },
  { key: 'authorize', label: '授权端点', method: 'GET' },
  { key: 'token', label: '令牌交换端点', method: 'POST' },
  { key: 'userinfo', label: '用户信息端点', method: 'GET / POST' },
  { key: 'revoke', label: '令牌吊销端点', method: 'POST' },
  { key: 'logout', label: 'RP 单点登出端点', method: 'GET / POST' },
];

/**
 * 解析 Scope 展示元数据（覆盖标准 4 Scope 与扩展自定义 Scope）。
 *
 * @param scope Scope 标识
 * @returns 中文标签与权限描述
 */
export function resolveScopeMeta(scope: string): ScopeMeta {
  const normalized = scope.trim();
  const matched = STANDARD_SCOPE_MAP.get(normalized);
  if (matched) {
    return matched;
  }
  return {
    description: `访问扩展授权范围 ${normalized}`,
    label: normalized,
    scope: normalized,
  };
}

/**
 * 解析客户端类型标签样式。
 *
 * @param clientType 客户端类型
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveClientTypeMeta(
  clientType?: null | string,
): TagVisualMeta {
  if (String(clientType).toUpperCase() === 'PUBLIC') {
    return { color: 'warning', label: '公开端' };
  }
  return { color: 'processing', label: '机密端' };
}

/**
 * 解析客户端启停状态标签样式。
 *
 * @param status 客户端状态（0 正常 / 1 停用）
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveClientStatusMeta(status?: null | number): TagVisualMeta {
  if (status === 1) {
    return { color: 'default', label: '停用' };
  }
  return { color: 'success', label: '正常' };
}

/**
 * 解析 JWK 签名密钥状态标签样式。
 *
 * @param status 密钥状态
 * @returns antdv-next Tag 渲染元信息
 */
export function resolveJwkStatusMeta(status?: null | string): TagVisualMeta {
  switch (status) {
    case 'ACTIVE': {
      return { color: 'success', label: '签发中 (ACTIVE)' };
    }
    case 'RETIRED_VERIFY_ONLY': {
      return { color: 'warning', label: '宽限验签 (RETIRED)' };
    }
    default: {
      return { color: 'default', label: '已过期 (EXPIRED)' };
    }
  }
}

/**
 * 判断机密客户端是否存在仍在有效期内的副密钥。
 *
 * @param client 客户端安全视图
 * @param nowMs 当前基准毫秒时间戳
 * @returns 是否处于副密钥宽限期
 */
export function hasActiveSecondarySecret(
  client: Pick<
    SsoClientVO,
    'secondarySecretExpireTime' | 'secondarySecretMask'
  >,
  nowMs = Date.now(),
): boolean {
  if (!client.secondarySecretMask?.trim()) {
    return false;
  }
  const expireRaw = client.secondarySecretExpireTime?.trim();
  if (!expireRaw) {
    return true;
  }
  const normalized = expireRaw.includes('T')
    ? expireRaw
    : expireRaw.replace(' ', 'T');
  const expireMs = Date.parse(normalized);
  if (!Number.isFinite(expireMs)) {
    return true;
  }
  return expireMs > nowMs;
}

/**
 * 格式化副密钥或 JWK 宽限期剩余可读时长。
 *
 * @param expireTime 过期时间字符串
 * @param nowMs 基准毫秒时间戳
 * @returns 剩余时长文案
 */
export function formatGraceRemaining(
  expireTime?: null | string,
  nowMs = Date.now(),
): string {
  const raw = expireTime?.trim();
  if (!raw) {
    return '宽限中';
  }
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const expireMs = Date.parse(normalized);
  if (!Number.isFinite(expireMs)) {
    return '宽限中';
  }
  const diffMs = expireMs - nowMs;
  if (diffMs <= 0) {
    return '已过期';
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  if (totalMinutes < 1) {
    return '不足 1 分钟';
  }
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    return hours > 0 ? `剩余 ${days} 天 ${hours} 小时` : `剩余 ${days} 天`;
  }
  if (hours > 0) {
    return minutes > 0
      ? `剩余 ${hours} 小时 ${minutes} 分钟`
      : `剩余 ${hours} 小时`;
  }
  return `剩余 ${minutes} 分钟`;
}

/**
 * 解析多行输入文本为去重去空后的字符串数组。
 *
 * @param raw 多行文本
 * @returns 归一化条目列表
 */
export function parseMultiLineEntries(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * 将字符串数组格式化为多行文本。
 *
 * @param items 条目列表
 * @returns 换行拼接文本
 */
export function formatMultiLineEntries(
  items?: null | readonly string[],
): string {
  if (!Array.isArray(items) || items.length === 0) {
    return '';
  }
  return items.join('\n');
}

/**
 * 解析外部 Scope 输入（支持逗号、空格或换行分隔）并与标准勾选合集去重合并。
 *
 * @param selectedStandard 已勾选标准 Scope
 * @param extraRaw 额外自定义 Scope 输入文本
 * @returns 合并后的去重 Scope 列表
 */
export function mergeClientAllowedScopes(
  selectedStandard: readonly string[],
  extraRaw: string,
): string[] {
  const merged = new Set<string>();
  for (const item of selectedStandard) {
    const trimmed = item.trim();
    if (trimmed) {
      merged.add(trimmed);
    }
  }
  for (const token of extraRaw.split(/[\s,，]+/)) {
    const trimmed = token.trim();
    if (trimmed) {
      merged.add(trimmed);
    }
  }
  return [...merged];
}

/**
 * 校验精确回调 URI 或登出回调 URI 列表（禁通配符与片段，仅放行 https:// 与本地回环 http://）。
 *
 * @param uris URI 列表
 * @param options 校验选项
 * @returns 错误提示文案，通过返回 undefined
 */
export function validateExactUriList(
  uris: readonly string[],
  options: { label: string; required: boolean },
): string | undefined {
  if (uris.length === 0) {
    return options.required ? `请至少填写一条${options.label}` : undefined;
  }
  if (uris.length > MAX_SSO_URI_ITEMS) {
    return `${options.label}不能超过 ${MAX_SSO_URI_ITEMS} 条`;
  }
  for (const raw of uris) {
    if (raw.includes('*') || raw.includes('#')) {
      return `${options.label}禁止包含通配符 * 或片段 #：${raw}`;
    }
    try {
      const parsed = new URL(raw);
      const scheme = parsed.protocol.toLowerCase();
      const host = parsed.hostname.toLowerCase();
      if (scheme === 'https:') {
        continue;
      }
      if (scheme === 'http:' && LOOPBACK_HOSTS.has(host)) {
        continue;
      }
      return `${options.label}须使用 https://（本地开发仅限 localhost / 127.0.0.1 / [::1] 的 http://）：${raw}`;
    } catch {
      return `${options.label}格式不合法：${raw}`;
    }
  }
  return undefined;
}

/**
 * 校验规范化 CORS Origin 列表（禁通配符、路径、查询串、用户信息与片段）。
 *
 * @param origins Origin 列表
 * @returns 错误提示文案，通过返回 undefined
 */
export function validateOriginList(
  origins: readonly string[],
): string | undefined {
  if (origins.length > MAX_SSO_URI_ITEMS) {
    return `允许跨域来源（CORS Origins）不能超过 ${MAX_SSO_URI_ITEMS} 条`;
  }
  for (const raw of origins) {
    if (raw.includes('*') || raw.includes('?') || raw.includes('#')) {
      return `Origin 禁止包含通配符、查询串或片段：${raw}`;
    }
    try {
      const parsed = new URL(raw);
      if (parsed.username || parsed.password) {
        return `Origin 禁止包含认证用户信息：${raw}`;
      }
      if (parsed.pathname && parsed.pathname !== '/') {
        return `Origin 禁止包含业务路径：${raw}`;
      }
      const scheme = parsed.protocol.toLowerCase();
      const host = parsed.hostname.toLowerCase();
      if (scheme === 'https:') {
        continue;
      }
      if (scheme === 'http:' && LOOPBACK_HOSTS.has(host)) {
        continue;
      }
      return `Origin 须为 https://（本地开发仅限回环 http://）：${raw}`;
    } catch {
      return `Origin 格式不合法：${raw}`;
    }
  }
  return undefined;
}

/**
 * 校验客户端可选图标地址（仅允许 http(s):// 或单斜杠相对路径）。
 *
 * @param rawLogoUrl 原始图标地址
 * @returns 错误提示文案，通过返回 undefined
 */
export function validateLogoUrl(
  rawLogoUrl?: null | string,
): string | undefined {
  const trimmed = rawLogoUrl?.trim() ?? '';
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.length > 512) {
    return '应用图标地址长度不能超过 512 个字符';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return undefined;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return undefined;
  }
  return '应用图标地址仅允许 http(s):// 或以 / 开头的站内路径';
}

/**
 * 校验授权同意页外跳应用端回调 URL（严格拦截 javascript:/data: 等伪协议）。
 *
 * @param rawUrl 后端返回的 redirectTo 地址
 * @returns 安全 URL；非法协议或格式返回 null
 */
export function resolveSafeExternalRedirectUrl(
  rawUrl?: null | string,
): null | string {
  const trimmed = rawUrl?.trim();
  if (!trimmed || /[\r\n\t\0]/.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol !== 'https:' && protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * 构造只读 OIDC 客户端接入参考配置 JSON（严禁输出私钥、明文密钥或交互式 PKCE 调试器）。
 *
 * @param client 客户端视图
 * @param overview Discovery 与端点摘要
 * @returns 只读接入配置对象
 */
export function buildClientIntegrationSnippet(
  client: SsoClientVO,
  overview?: null | SsoJwkOverviewVO,
): Record<string, unknown> {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const issuer =
    overview?.issuer?.trim() || origin || 'https://sso.example.com';
  return {
    allowedOrigins: client.allowedOrigins,
    authorizedGrantTypes: client.authorizedGrantTypes,
    clientId: client.clientId,
    clientType: client.clientType,
    discoveryUrl:
      overview?.endpoints?.discovery ||
      `${issuer}/.well-known/openid-configuration`,
    issuer,
    jwksUri: overview?.endpoints?.jwks || `${issuer}/.well-known/jwks.json`,
    pkceMethod: client.requirePkce ? 'S256' : 'optional',
    postLogoutRedirectUris: client.postLogoutRedirectUris,
    redirectUris: client.redirectUris,
    requirePkce: client.requirePkce,
    scopes: client.allowedScopes,
    tokenEndpointAuthMethods: client.tokenEndpointAuthMethods,
  };
}

/**
 * 构造符合 RFC 7517 结构的只读 JWKS JSON 文档对象。
 *
 * @param publicJwks 公钥条目集合
 * @returns 标准 JWKS 包装对象
 */
export function buildJwksDocument(
  publicJwks: readonly Record<string, unknown>[],
): { keys: readonly Record<string, unknown>[] } {
  return { keys: publicJwks };
}

/**
 * 执行标准浏览器外部回调重定向（独立导出以支撑测试间谍替换）。
 */
export const browserNavigation = {
  assign(safeUrl: string): void {
    window.location.assign(safeUrl);
  },
};

/**
 * 安全写入系统剪贴板并弹出一致的 antdv-next 消息反馈。
 *
 * @param text 待复制纯文本
 * @param successMessage 成功提示文案
 * @returns 写入成功返回 true，不支持或失败返回 false
 */
export async function copyPlainText(
  text: string,
  successMessage: string,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(trimmed);
      message.success(successMessage);
      return true;
    }
    message.warning('当前浏览器环境不支持自动复制，请手动选择复制');
    return false;
  } catch {
    message.warning('剪贴板写入被拒绝，请手动选择复制');
    return false;
  }
}
