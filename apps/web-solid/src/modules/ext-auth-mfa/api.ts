import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * VBen {@code ext-auth-mfa} 多因素认证模块强类型契约、请求封装与备份辅助工具
 * （对齐后端 `/admin/ext/auth-mfa/**` 协议）。
 *
 * @author Ateng
 * @since 2026-12-11
 */

/** 全局 MFA 强制开启策略枚举 */
export type MfaEnforcePolicy = 'ALL_USERS' | 'OPTIONAL' | 'SUPER_ADMIN_ONLY';

/** 二阶段 MFA 登录核验方式编码 */
export type MfaVerifyMethod = 'recovery_code' | 'totp';

/** 个人中心高敏操作二次核验方式编码 */
export type MfaSelfVerifyMode = 'password' | 'totp';

/** 剩余恢复码低水位告警阈值（小于等于该值时触发醒目补齐提醒） */
export const MFA_RECOVERY_LOW_THRESHOLD = 2;

/** 强制首绑 MFA 二维码初始化请求载荷 */
export interface MfaSetupInitRequest {
  /** 登录挑战态颁发的 SETUP 阶段挑战令牌 */
  challengeToken: string;
}

/** 强制首绑 MFA 幂等初始化响应视图 */
export interface MfaSetupInitVO {
  /** 认证器账户标签（username 或 username@tenantCode） */
  account: string;
  /** 动态口令位数 */
  digits: number;
  /** 当前挑战令牌剩余有效秒数 */
  expireSeconds: number;
  /** 签发方显示名称 */
  issuer: string;
  /** 标准 otpauth://totp/ URI */
  otpauthUri: string;
  /** 时间步长周期（秒） */
  period: number;
  /** 无填充大写 Base32 密钥（用于手工录入） */
  secret: string;
}

/** 个人中心当前账号 MFA 状态响应视图 */
export interface PersonalMfaStatusVO {
  /** 激活绑定时间 */
  boundTime?: null | string;
  /** 是否允许自助解绑 */
  canSelfUnbind: boolean;
  /** 当前账号是否已启用 MFA */
  enabled: boolean;
  /** 当前账号是否命中系统全局强制策略 */
  enforceRequired: boolean;
  /** 最近一次二阶段 MFA 验证通过时间 */
  lastVerifiedTime?: null | string;
  /** 最近一次重新生成恢复码时间 */
  recoveryRegeneratedTime?: null | string;
  /** 剩余可用一次性恢复码数量 */
  remainingRecoveryCodes: number;
}

/** 个人中心初始化绑定二维码响应视图 */
export interface MfaBindInitVO {
  /** 认证器账户标签 */
  account: string;
  /** 一次性绑定确认会话令牌 */
  bindToken: string;
  /** 动态口令位数 */
  digits: number;
  /** 绑定会话剩余有效秒数 */
  expireSeconds: number;
  /** 签发方显示名称 */
  issuer: string;
  /** 标准 otpauth://totp/ URI */
  otpauthUri: string;
  /** 时间步长周期（秒） */
  period: number;
  /** 无填充大写 Base32 密钥 */
  secret: string;
}

/** 个人中心绑定激活确认请求载荷 */
export interface MfaBindConfirmRequest {
  /** 初始化绑定颁发的会话令牌 */
  bindToken: string;
  /** 动态口令验证码 */
  totpCode: string;
}

/** 个人中心高敏操作二选一核验请求载荷 */
export interface MfaSelfVerifyRequest {
  /** 动态口令或当前登录密码 */
  verifyCode: string;
  /** 核验方式（totp 或 password） */
  verifyMode: MfaSelfVerifyMode;
}

/** 绑定确认或重新生成后一次性下发的明文恢复码响应视图 */
export interface MfaRecoveryCodesVO {
  /** 一次性明文应急恢复码列表 */
  recoveryCodes: string[];
}

/** 管理台全局 MFA 安全策略摘要响应视图 */
export interface MfaAdminPolicyVO {
  /** 当前全局生效的强制绑定策略编码 */
  enforcePolicy: string;
  /** 豁免二阶段 MFA 挑战的一阶段主授权模式列表 */
  exemptGrantTypes: string[];
}

/** 管理台已启用 MFA 用户台账分页查询参数 */
export interface MfaAdminPageQuery extends PageQuery {
  /** 按登录账号或用户昵称模糊筛选的关键字 */
  keyword?: string;
}

/** 管理台已启用 MFA 用户台账单条记录视图（仅含非敏感脱敏摘要） */
export interface MfaAdminRecordVO {
  /** 激活绑定时间 */
  boundTime?: null | string;
  /** 归属部门名称 */
  deptName?: null | string;
  /** 最近一次二阶段 MFA 验证时间 */
  lastVerifiedTime?: null | string;
  /** 用户昵称 */
  nickname?: null | string;
  /** 最近一次重新生成恢复码时间 */
  recoveryRegeneratedTime?: null | string;
  /** 当前剩余可用一次性恢复码数量 */
  remainingRecoveryCodes: number;
  /** 用户主键（64 位雪花 ID 字符串） */
  userId: string;
  /** 登录账号 */
  username?: null | string;
}

/** 全局安全策略展示元信息 */
export interface MfaPolicyMeta {
  /** 说明文案 */
  description: string;
  /** 中文标签 */
  label: string;
  /** 策略枚举编码 */
  policy: MfaEnforcePolicy;
  /** antdv Tag 语义色彩 */
  tagColor: 'blue' | 'error' | 'orange';
}

/** 登录前扩展 metadata 解析结果 */
export interface MfaLoginMetadata {
  /** 全局强制策略 */
  enforcePolicy: MfaEnforcePolicy;
  /** TOTP 动态口令位数 */
  totpDigits: number;
  /** TOTP 时间步长周期（秒） */
  totpPeriodSeconds: number;
}

const DEFAULT_TOTP_DIGITS = 6;
const DEFAULT_TOTP_PERIOD_SECONDS = 30;

const POLICY_META_MAP: Record<MfaEnforcePolicy, MfaPolicyMeta> = {
  ALL_USERS: {
    description: '所有管理端账号均须启用 MFA 且禁止自助解绑',
    label: '全员强制启用',
    policy: 'ALL_USERS',
    tagColor: 'error',
  },
  OPTIONAL: {
    description: '用户可在个人中心自主选择启用或解绑多因素认证',
    label: '用户自愿开启',
    policy: 'OPTIONAL',
    tagColor: 'blue',
  },
  SUPER_ADMIN_ONLY: {
    description: '拥有 super_admin 角色的账号强制启用 MFA 且禁止自助解绑',
    label: '仅超级管理员强制',
    policy: 'SUPER_ADMIN_ONLY',
    tagColor: 'orange',
  },
};

/**
 * 归一化后端返回的全局强制策略编码为已知字面量。
 */
export function normalizeEnforcePolicy(
  rawPolicy?: null | string,
): MfaEnforcePolicy {
  const upper =
    typeof rawPolicy === 'string' ? rawPolicy.trim().toUpperCase() : '';
  if (upper === 'ALL_USERS') {
    return 'ALL_USERS';
  }
  if (upper === 'SUPER_ADMIN_ONLY') {
    return 'SUPER_ADMIN_ONLY';
  }
  return 'OPTIONAL';
}

/**
 * 获取全局 MFA 强制策略的语义标签、说明与色彩分级信息。
 */
export function formatEnforcePolicyMeta(
  rawPolicy?: null | string,
): MfaPolicyMeta {
  return POLICY_META_MAP[normalizeEnforcePolicy(rawPolicy)];
}

/**
 * 从登录前扩展 metadata 安全提取 `auth-mfa` 非敏感参数。
 */
export function parseMfaLoginMetadata(
  metadata?: null | Readonly<Record<string, unknown>>,
): MfaLoginMetadata {
  const rawPolicy =
    typeof metadata?.enforcePolicy === 'string'
      ? metadata.enforcePolicy
      : undefined;
  const rawDigits = metadata?.totpDigits;
  const rawPeriod = metadata?.totpPeriodSeconds;
  const totpDigits =
    typeof rawDigits === 'number' &&
    Number.isFinite(rawDigits) &&
    rawDigits >= 4 &&
    rawDigits <= 8
      ? Math.trunc(rawDigits)
      : DEFAULT_TOTP_DIGITS;
  const totpPeriodSeconds =
    typeof rawPeriod === 'number' && Number.isFinite(rawPeriod) && rawPeriod > 0
      ? Math.trunc(rawPeriod)
      : DEFAULT_TOTP_PERIOD_SECONDS;

  return {
    enforcePolicy: normalizeEnforcePolicy(rawPolicy),
    totpDigits,
    totpPeriodSeconds,
  };
}

/**
 * 匿名初始化强制首绑 MFA 二维码与 Base32 密钥（同挑战令牌幂等返回，跳过认证头）。
 */
export async function initForcedMfaSetupApi(
  data: MfaSetupInitRequest,
): Promise<MfaSetupInitVO> {
  return await requestClient.post<MfaSetupInitVO>(
    '/admin/ext/auth-mfa/setup/init',
    data,
    {
      silentError: true,
      skipAuthHeader: true,
    } as AdminRequestConfig,
  );
}

/**
 * 查询当前登录账号归属租户下的 MFA 状态与合规摘要。
 */
export async function getPersonalMfaStatusApi(): Promise<PersonalMfaStatusVO> {
  return await requestClient.get<PersonalMfaStatusVO>(
    '/admin/ext/auth-mfa/personal/status',
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 初始化个人中心 TOTP 绑定二维码与临时绑定会话令牌。
 */
export async function initPersonalMfaBindApi(): Promise<MfaBindInitVO> {
  return await requestClient.post<MfaBindInitVO>(
    '/admin/ext/auth-mfa/personal/bind/init',
    undefined,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 确认个人中心 TOTP 绑定并获取一次性明文恢复码。
 */
export async function confirmPersonalMfaBindApi(
  data: MfaBindConfirmRequest,
): Promise<MfaRecoveryCodesVO> {
  const res = await requestClient.post<MfaRecoveryCodesVO>(
    '/admin/ext/auth-mfa/personal/bind/confirm',
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    recoveryCodes: Array.isArray(res?.recoveryCodes) ? res.recoveryCodes : [],
  };
}

/**
 * 在个人中心经二选一高敏核验后自助解绑当前账号 MFA。
 */
export async function unbindPersonalMfaApi(
  data: MfaSelfVerifyRequest,
): Promise<void> {
  await requestClient.post<unknown>(
    '/admin/ext/auth-mfa/personal/unbind',
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 在个人中心经二选一高敏核验后作废旧恢复码并重新生成新批次。
 */
export async function regeneratePersonalRecoveryCodesApi(
  data: MfaSelfVerifyRequest,
): Promise<MfaRecoveryCodesVO> {
  const res = await requestClient.post<MfaRecoveryCodesVO>(
    '/admin/ext/auth-mfa/personal/recovery-codes/regenerate',
    data,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    recoveryCodes: Array.isArray(res?.recoveryCodes) ? res.recoveryCodes : [],
  };
}

/**
 * 获取管理台页头只读全局 MFA 安全策略摘要。
 */
export async function getMfaAdminPolicyApi(): Promise<MfaAdminPolicyVO> {
  const res = await requestClient.get<MfaAdminPolicyVO>(
    '/admin/ext/auth-mfa/admin/policy',
    {
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    enforcePolicy: normalizeEnforcePolicy(res?.enforcePolicy),
    exemptGrantTypes: Array.isArray(res?.exemptGrantTypes)
      ? res.exemptGrantTypes
      : [],
  };
}

/**
 * 分页查询当前工作租户下已启用 MFA 的用户台账。
 */
export async function getMfaAdminPageApi(
  params?: MfaAdminPageQuery,
): Promise<PageResult<MfaAdminRecordVO>> {
  const keyword = params?.keyword?.trim();
  const normalizedParams: MfaAdminPageQuery = {
    ...params,
    keyword: keyword || undefined,
  };
  const page = await requestClient.get<PageResult<MfaAdminRecordVO>>(
    '/admin/ext/auth-mfa/admin/page',
    { params: normalizedParams },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 管理台紧急重置指定用户的 MFA 凭据、恢复码与防重放状态并强退其全部在线会话。
 */
export async function resetUserMfaApi(userId: string): Promise<void> {
  const trimmed = userId.trim();
  if (!trimmed) {
    return;
  }
  await requestClient.post<unknown>(
    `/admin/ext/auth-mfa/admin/${encodeURIComponent(trimmed)}/reset`,
    undefined,
    {
      silentError: true,
    } as AdminRequestConfig,
  );
}

function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }
  const previousFocus = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.top = '0';
  field.style.left = '-9999px';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  try {
    return typeof document.execCommand === 'function'
      ? document.execCommand('copy')
      : false;
  } finally {
    field.remove();
    if (
      previousFocus instanceof HTMLElement &&
      typeof previousFocus.focus === 'function'
    ) {
      previousFocus.focus({ preventScroll: true });
    }
  }
}

/**
 * 将文本写入系统剪贴板（优先使用 Clipboard API，安全上下文受限时降级并恢复原有焦点）。
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const content = text.trim();
  if (!content) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(content);
      return true;
    } catch {
      return legacyCopyText(content);
    }
  }
  return legacyCopyText(content);
}

/**
 * 组装纯文本格式的 MFA 应急恢复码备份文件内容。
 */
export function buildRecoveryCodesBackupText(
  codes: readonly string[],
  accountLabel?: string,
): string {
  const headerLines = [
    'MFA 多因素认证一次性应急恢复码备份',
    accountLabel?.trim() ? `绑定账号：${accountLabel.trim()}` : null,
    '说明：每组恢复码仅可使用一次，请打印或存于离线安全密码库中，切勿泄露给他人。',
    '----------------------------------------',
  ].filter((line): line is string => Boolean(line));

  const codeLines = codes.map(
    (code, idx) => `${String(idx + 1).padStart(2, '0')}. ${code}`,
  );
  return [...headerLines, ...codeLines, ''].join('\n');
}

/**
 * 触发浏览器下载一次性应急恢复码纯文本备份文件，并在触发后释放临时对象 URL。
 */
export function downloadRecoveryCodesTxt(
  codes: readonly string[],
  accountLabel?: string,
): boolean {
  if (
    codes.length === 0 ||
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  const content = buildRecoveryCodesBackupText(codes, accountLabel);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const safeLabel = (accountLabel ?? '')
    .trim()
    .replaceAll(/[^A-Za-z0-9_.-]+/g, '_')
    .replaceAll(/^_+|_+$/g, '');
  const filename = safeLabel
    ? `mfa-recovery-codes-${safeLabel}.txt`
    : 'mfa-recovery-codes.txt';

  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.append(anchor);
  try {
    anchor.click();
    return true;
  } finally {
    anchor.remove();
    if (typeof URL.revokeObjectURL === 'function') {
      queueMicrotask(() => {
        URL.revokeObjectURL(objectUrl);
      });
    }
  }
}
