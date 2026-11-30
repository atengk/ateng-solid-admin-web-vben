/**
 * 头像地址归一化与降级首字提取辅助工具（全站统一与用户管理列表保持一致）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 提取用户头像降级展示首字（优先取昵称首字，其次取登录账号首字，兜底 `'U'`）。
 *
 * @param nickname 用户昵称
 * @param username 登录账号
 * @returns 大写首字符
 */
export function formatAvatarInitial(
  nickname?: null | string,
  username?: null | string,
): string {
  const source = nickname?.trim() || username?.trim() || 'U';
  return source.slice(0, 1).toUpperCase();
}

/**
 * 归一化用户头像地址（空白串视同未设置并返回 `undefined`，以触发首字头像兜底）。
 *
 * @param avatar 原始头像 URL
 * @returns 有效头像地址或 `undefined`
 */
export function normalizeAvatarSrc(avatar?: null | string): string | undefined {
  const trimmed = avatar?.trim();
  return trimmed || undefined;
}
