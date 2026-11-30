import type { DeptTreeVO, UserOptionVO } from '#/api';

import { maskEmail, maskPhone } from '#/utils';

/**
 * 部门管理视图与弹窗共用纯逻辑辅助工具（电话/邮箱校验正则、负责人格式化与列表脱敏兜底）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 部门联系电话校验正则（支持座机与手机号，5~20 位） */
export const DEPT_PHONE_PATTERN = /^[0-9+\-()]{5,20}$/;

/** 部门电子邮箱校验正则（64 字符内基础格式校验） */
export const DEPT_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 格式化部门列表中的负责人列文本。
 *
 * @param dept 含负责人昵称与账号的对象
 * @returns `昵称 (账号)` 或单字段；无负责人时返回 `'--'`
 */
export function formatDeptLeader(
  dept: Pick<DeptTreeVO, 'leaderNickname' | 'leaderUsername'>,
): string {
  const nickname = dept.leaderNickname?.trim();
  const username = dept.leaderUsername?.trim();
  if (nickname && username) {
    return `${nickname} (${username})`;
  }
  return nickname || username || '--';
}

/**
 * 格式化部门负责人下拉选项文本。
 *
 * @param option 轻量化用户选项对象
 * @returns `昵称 (账号)` 或昵称
 */
export function formatUserOptionLabel(option: UserOptionVO): string {
  return option.username
    ? `${option.nickname} (${option.username})`
    : option.nickname;
}

/**
 * 安全展示部门树列表中的联系电话（若服务端 `@FieldSensitive` 已脱敏直接展示，否则前端兜底掩码）。
 *
 * @param phone 列表响应电话字段
 * @returns 脱敏后的联系电话或 `'--'`
 */
export function formatDeptListPhone(phone?: null | string): string {
  const trimmed = typeof phone === 'string' ? phone.trim() : '';
  if (!trimmed) {
    return '--';
  }
  if (trimmed.includes('*')) {
    return trimmed;
  }
  return maskPhone(trimmed) || '--';
}

/**
 * 安全展示部门树列表中的电子邮箱（若服务端 `@FieldSensitive` 已脱敏直接展示，否则前端兜底掩码）。
 *
 * @param email 列表响应邮箱字段
 * @returns 脱敏后的电子邮箱或 `'--'`
 */
export function formatDeptListEmail(email?: null | string): string {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  if (!trimmed) {
    return '--';
  }
  if (trimmed.includes('*')) {
    return trimmed;
  }
  return maskEmail(trimmed) || '--';
}

/**
 * 编辑态加载部门详情后，若当前负责人未出现在首批用户选项中，则补充置顶以保证选择器可正确回显。
 *
 * @param options 现有用户选项数组
 * @param detail 部门详情中的负责人摘要信息
 * @returns 合并后的新用户选项数组
 */
export function mergeCurrentLeaderOption(
  options: readonly UserOptionVO[],
  detail: Pick<
    DeptTreeVO,
    'leaderNickname' | 'leaderUserId' | 'leaderUsername'
  >,
): UserOptionVO[] {
  const userId = detail.leaderUserId?.trim();
  if (!userId) {
    return [...options];
  }
  if (options.some((item) => item.userId === userId)) {
    return [...options];
  }
  return [
    {
      nickname: detail.leaderNickname?.trim() || userId,
      userId,
      username: detail.leaderUsername?.trim() || '',
    },
    ...options,
  ];
}
