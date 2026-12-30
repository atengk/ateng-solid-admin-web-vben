import type { OnlineSessionQuery, OnlineSessionVO } from '#/api';

/**
 * 在线会话治理纯逻辑辅助函数：剩余有效期格式化、临期预警判定、终端标签格式化与自身会话自踢护栏。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 在线会话后端最大扫描上限 */
export const MAX_ONLINE_SCAN_LIMIT = 2000;

/** 临期预警阈值（秒） */
export const EXPIRING_SOON_SECONDS = 300;

/** 尝试强退自身会话时服务端兜底拦截业务错误码 */
export const CODE_CANNOT_KICKOUT_SELF = 101_007;

/** 自身会话禁止强退提示文案 */
export const SELF_SESSION_PROTECTED_TIP = '不可强退当前正在使用的会话';

/** 登录终端筛选下拉选项 */
export const ONLINE_DEVICE_OPTIONS = [
  { label: 'PC 网页端', value: 'WEB' },
  { label: '桌面工作台', value: 'DESKTOP' },
] as const;

/**
 * 将在线会话令牌剩余有效期（秒）格式化为人类易读时长。
 *
 * @param seconds 剩余有效秒数（`-1` 表示长期有效）
 * @returns 易读时长文本
 */
export function formatRemainingTimeout(seconds: number): string {
  if (seconds === -1) {
    return '长期有效';
  }
  if (seconds <= 0) {
    return '即将失效';
  }
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) {
    return `${hours}小时${mins}分`;
  }
  if (mins > 0) {
    return `${mins}分${secs}秒`;
  }
  return `${secs}秒`;
}

/**
 * 判断在线会话是否处于临期即将过期阈值内（`0 ~ 300s`）。
 *
 * @param seconds 剩余有效秒数
 * @returns 是否需要琥珀色临期预警
 */
export function isSessionExpiringSoon(seconds: number): boolean {
  return seconds >= 0 && seconds <= EXPIRING_SOON_SECONDS;
}

/**
 * 归一化后端登录终端标识为友好展示文案。
 *
 * @param device 原始登录终端标识
 * @returns 友好终端名称
 */
export function formatDeviceLabel(device?: null | string): string {
  const trimmed = device?.trim();
  const normalized = trimmed?.toLowerCase();
  if (
    !trimmed ||
    normalized === 'web' ||
    normalized === 'default' ||
    normalized === 'def'
  ) {
    return 'PC 网页端';
  }
  if (normalized === 'desktop') {
    return '桌面工作台';
  }
  return trimmed;
}

/**
 * 解析登录终端语义标签配色（桌面工作台高亮为 processing，其余默认中性色）。
 *
 * @param device 原始登录终端标识
 * @returns antdv-next Tag 颜色枚举
 */
export function resolveDeviceTagColor(
  device?: null | string,
): 'default' | 'processing' {
  return device?.trim().toLowerCase() === 'desktop' ? 'processing' : 'default';
}

/**
 * 判定目标在线会话是否允许执行强退（严禁强退当前请求所属自身会话）。
 *
 * @param row 在线会话行对象
 * @returns 允许强退返回 `true`，当前会话返回 `false`
 */
export function canKickoutOnlineSession(
  row: Pick<OnlineSessionVO, 'currentSession'>,
): boolean {
  return !row.currentSession;
}

/**
 * 归一化在线会话搜索表单值，清理前后空白避免无效筛选参数。
 *
 * @param formValues 原始搜索表单值
 * @returns 对齐 `OnlineSessionQuery` 的查询条件
 */
export function normalizeOnlineSessionQuery(
  formValues: Record<string, unknown>,
): Omit<OnlineSessionQuery, 'current' | 'size' | 'sorts'> {
  const username =
    typeof formValues.username === 'string'
      ? formValues.username.trim() || undefined
      : undefined;
  const clientIp =
    typeof formValues.clientIp === 'string'
      ? formValues.clientIp.trim() || undefined
      : undefined;
  const loginDevice =
    typeof formValues.loginDevice === 'string'
      ? formValues.loginDevice.trim() || undefined
      : undefined;
  const deviceId =
    typeof formValues.deviceId === 'string'
      ? formValues.deviceId.trim() || undefined
      : undefined;

  return {
    clientIp,
    deviceId,
    loginDevice,
    username,
  };
}
