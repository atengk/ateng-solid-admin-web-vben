import type { SocialPreviewVO } from './api';

/**
 * VBen 社交首次登录待绑定凭证的受限 `sessionStorage` 持久化工具。
 * 严格遵循零 `localStorage` 与零 URL Query 明文暴露红线，读取即校验过期态并自动清理。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/** `sessionStorage` 中的 VBen 待绑定临时凭证存储键 */
export const SOCIAL_PENDING_BIND_STORAGE_KEY =
  'solid-vben-ext-auth-social-pending-bind';

/** 暂存于当前浏览器标签页会话的社交首登待绑定上下文 */
export interface PendingSocialBindState {
  bindTicket: string;
  expiresAt: number;
  postLoginRedirect?: string;
  providerKey: string;
  providerType: string;
  socialPreview?: SocialPreviewVO;
  tenantCode?: string;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeSocialPreview(raw: unknown): SocialPreviewVO | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }
  const candidate = raw as Record<string, unknown>;
  const providerKey = normalizeOptionalString(candidate.providerKey);
  const providerType = normalizeOptionalString(candidate.providerType);
  if (!providerKey || !providerType) {
    return undefined;
  }
  return {
    avatar: normalizeOptionalString(candidate.avatar) ?? null,
    nickname: normalizeOptionalString(candidate.nickname) ?? null,
    providerKey,
    providerType,
    username: normalizeOptionalString(candidate.username) ?? null,
  };
}

/**
 * 将社交首登待绑定临时状态写入当前浏览器标签页 `sessionStorage`。
 *
 * @param state 待绑定票据、过期时间与非敏展示摘要
 */
export function savePendingSocialBind(state: PendingSocialBindState): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  const bindTicket = state.bindTicket.trim();
  const providerKey = state.providerKey.trim();
  const providerType = state.providerType.trim();
  if (
    !bindTicket ||
    !providerKey ||
    !providerType ||
    !Number.isFinite(state.expiresAt)
  ) {
    return;
  }

  try {
    sessionStorage.setItem(
      SOCIAL_PENDING_BIND_STORAGE_KEY,
      JSON.stringify({
        bindTicket,
        expiresAt: Math.trunc(state.expiresAt),
        postLoginRedirect: normalizeOptionalString(state.postLoginRedirect),
        providerKey,
        providerType,
        socialPreview: state.socialPreview
          ? normalizeSocialPreview(state.socialPreview)
          : undefined,
        tenantCode: normalizeOptionalString(state.tenantCode),
      }),
    );
  } catch {
    // 会话存储受限时静默忽略
  }
}

/**
 * 读取并校验 `sessionStorage` 中的有效待绑定上下文；损坏或已过期自动清理并返回 `null`。
 *
 * @param now 当前参考时间戳（毫秒 Epoch，默认读取 `Date.now()`）
 * @returns 有效待绑定状态或 `null`
 */
export function readPendingSocialBind(
  now = Date.now(),
): null | PendingSocialBindState {
  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    const raw = sessionStorage.getItem(SOCIAL_PENDING_BIND_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const bindTicket = normalizeOptionalString(parsed?.bindTicket);
    const providerKey = normalizeOptionalString(parsed?.providerKey);
    const providerType = normalizeOptionalString(parsed?.providerType);
    const expiresAt =
      typeof parsed?.expiresAt === 'number' ? parsed.expiresAt : Number.NaN;

    if (
      !bindTicket ||
      !providerKey ||
      !providerType ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= now
    ) {
      clearPendingSocialBind();
      return null;
    }

    return {
      bindTicket,
      expiresAt: Math.trunc(expiresAt),
      postLoginRedirect: normalizeOptionalString(parsed.postLoginRedirect),
      providerKey,
      providerType,
      socialPreview: normalizeSocialPreview(parsed.socialPreview),
      tenantCode: normalizeOptionalString(parsed.tenantCode),
    };
  } catch {
    clearPendingSocialBind();
    return null;
  }
}

/**
 * 立即清除 `sessionStorage` 中残留的 VBen 社交待绑定凭据。
 */
export function clearPendingSocialBind(): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    sessionStorage.removeItem(SOCIAL_PENDING_BIND_STORAGE_KEY);
  } catch {
    // 会话存储受限时静默忽略
  }
}
