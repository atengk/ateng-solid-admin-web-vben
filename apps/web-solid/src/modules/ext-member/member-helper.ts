import type {
  MemberClientChannelType,
  MemberClientPageQuery,
  MemberGenderValue,
  MemberQrCodeEnvVersion,
  MemberRegisterChannel,
  MemberStatusValue,
  MemberUserPageQuery,
} from './api/member';

import { AdminApiError, DEFAULT_TENANT_ID } from '#/api';
import { formatAvatarInitial, formatMaskedPhone } from '#/utils';

/**
 * VBen 端 C 端会员中心权限常量、错误码、枚举标签映射与纯函数校验工具。
 *
 * @author Ateng
 * @since 2026-12-24
 */

/** 会员中心 10 项细粒度权限编码（1:1 对齐后端菜单种子 66100~66205）。 */
export const MEMBER_PERMS = {
  CLIENT_CREATE: 'ext:member:client:create',
  CLIENT_DELETE: 'ext:member:client:delete',
  CLIENT_LIST: 'ext:member:client:list',
  CLIENT_PROBE: 'ext:member:client:probe',
  CLIENT_QRCODE: 'ext:member:client:qrcode',
  CLIENT_UPDATE: 'ext:member:client:update',
  USER_KICKOUT: 'ext:member:user:kickout',
  USER_LIST: 'ext:member:user:list',
  USER_QUERY: 'ext:member:user:query',
  USER_UPDATE: 'ext:member:user:update',
} as const;

/** 会员中心关键业务错误码（独占号段 127000 ~ 127999）。 */
export const MEMBER_ERROR_CODES = {
  CLIENT_APP_ID_DUPLICATE: 127_007,
  CLIENT_HAS_IDENTITIES: 127_010,
  CLIENT_PLATFORM_SHARED_FORBIDDEN: 127_009,
  CLIENT_SECRET_REQUIRED: 127_011,
  WECHAT_QRCODE_FAILED: 127_016,
} as const;

/** 精确手机号检索统一占位文案。 */
export const EXACT_PHONE_PLACEHOLDER = '输入完整 11 位手机号精确查询';

/** 精确手机号检索持久提示文案。 */
export const EXACT_PHONE_HINT =
  '手机号采用确定性加密存储，请输入完整 11 位手机号精确查询';

/** 停用会员二次确认提示语。 */
export const MEMBER_DISABLE_CONFIRM_TIP = '停用将立即踢除全部端在线会话';

/** 终端应用已绑定身份禁止删除提示语。 */
export const CLIENT_DELETE_BOUND_ALERT =
  '该终端应用已绑定会员身份，禁止删除。如需停止接入，请改用「停用」状态开关。';

/** 会员状态下拉选项。 */
export const MEMBER_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MemberStatusValue;
}> = [
  { label: '正常', value: 0 },
  { label: '停用', value: 1 },
];

/** 终端应用状态下拉选项。 */
export const MEMBER_CLIENT_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MemberStatusValue;
}> = [
  { label: '启用', value: 0 },
  { label: '停用', value: 1 },
];

/** 会员注册渠道筛选选项。 */
export const MEMBER_REGISTER_CHANNEL_OPTIONS: ReadonlyArray<{
  label: string;
  value: MemberRegisterChannel;
}> = [
  { label: '微信小程序', value: 'WECHAT_MP' },
  { label: '短信验证码', value: 'SMS' },
  { label: '模拟登录', value: 'MOCK' },
];

/** 终端应用渠道类型选项（首期开放微信小程序）。 */
export const MEMBER_CLIENT_CHANNEL_OPTIONS: ReadonlyArray<{
  label: string;
  value: MemberClientChannelType;
}> = [{ label: '微信小程序', value: 'WECHAT_MP' }];

/** 小程序码目标版本选项。 */
export const MEMBER_QR_ENV_VERSION_OPTIONS: ReadonlyArray<{
  description: string;
  label: string;
  value: MemberQrCodeEnvVersion;
}> = [
  {
    description: '已发布线上正式版',
    label: '正式版 (release)',
    value: 'release',
  },
  { description: '当前体验版预览', label: '体验版 (trial)', value: 'trial' },
  {
    description: '开发调试预览版',
    label: '开发版 (develop)',
    value: 'develop',
  },
];

export interface MemberTagMeta {
  color: string;
  label: string;
}

const REGISTER_CHANNEL_META: Readonly<Record<string, MemberTagMeta>> = {
  MOCK: { color: 'orange', label: '模拟登录' },
  SMS: { color: 'blue', label: '短信验证码' },
  WECHAT_MP: { color: 'green', label: '微信小程序' },
};

const CLIENT_CHANNEL_META: Readonly<Record<string, MemberTagMeta>> = {
  ALIPAY_MP: { color: 'blue', label: '支付宝小程序' },
  APPLE: { color: 'default', label: 'Apple 登录' },
  WECHAT_APP: { color: 'green', label: '微信移动应用' },
  WECHAT_MP: { color: 'green', label: '微信小程序' },
};

const GENDER_LABELS: Readonly<Record<MemberGenderValue, string>> = {
  0: '男',
  1: '女',
  2: '未知',
};

/** 解析会员性别展示文案。 */
export function resolveGenderLabel(gender: number): string {
  if (gender === 0 || gender === 1 || gender === 2) {
    return GENDER_LABELS[gender];
  }
  return GENDER_LABELS[2];
}

/** 解析会员注册渠道标签元数据。 */
export function resolveRegisterChannelMeta(
  channel?: null | string,
): MemberTagMeta {
  const key = channel?.trim().toUpperCase() ?? '';
  return (
    REGISTER_CHANNEL_META[key] ?? {
      color: 'default',
      label: key || '未知渠道',
    }
  );
}

/** 解析终端应用渠道类型标签元数据。 */
export function resolveClientChannelMeta(
  channel?: null | string,
): MemberTagMeta {
  const key = channel?.trim().toUpperCase() ?? '';
  return (
    CLIENT_CHANNEL_META[key] ?? {
      color: 'default',
      label: key || '未知渠道',
    }
  );
}

/** 判断当前工作租户是否为平台默认租户（仅 '0' 允许配置跨租户共享应用）。 */
export function isPlatformTenantWorkspace(
  activeTenantId?: null | string,
): boolean {
  return (activeTenantId?.trim() ?? '') === DEFAULT_TENANT_ID;
}

/** 判断异常是否命中「终端应用已绑定会员身份禁止删除（127010）」。 */
export function isClientHasIdentitiesError(error: unknown): boolean {
  if (error instanceof AdminApiError) {
    return error.code === MEMBER_ERROR_CODES.CLIENT_HAS_IDENTITIES;
  }
  if (error && typeof error === 'object' && 'code' in error) {
    return (
      (error as { code?: unknown }).code ===
      MEMBER_ERROR_CODES.CLIENT_HAS_IDENTITIES
    );
  }
  return false;
}

/** 校验微信小程序码 scene 参数（必填且不超过 32 个字符）。 */
export function validateQrCodeScene(scene?: null | string): string {
  const trimmed = scene?.trim() ?? '';
  if (!trimmed) {
    return '请输入 scene 场景参数';
  }
  if (trimmed.length > 32) {
    return 'scene 场景参数长度不能超过 32 个字符';
  }
  return '';
}

/** 校验可选公开扩展配置 JSON（留空合法；非空须为合法 JSON 对象）。 */
export function validateOptionalPublicConfigJson(raw?: null | string): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return '';
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return '公开配置必须为合法的 JSON 对象（如 {}）';
    }
    return '';
  } catch {
    return '公开配置 JSON 语法不合法，请检查括号与引号';
  }
}

/** 生成安全的小程序码本地下载文件名。 */
export function buildQrCodeFilename(
  appId?: null | string,
  scene?: null | string,
): string {
  const safeAppId = (appId?.trim() || 'client').replaceAll(/[^\w-]/g, '_');
  const safeScene = (scene?.trim() || 'code')
    .replaceAll(/[^\w-]/g, '_')
    .slice(0, 24);
  return `wechat-qrcode-${safeAppId}-${safeScene}.png`;
}

/** 格式化列表侧会员手机号展示（复用核心脱敏工具，空值展示「未绑定」）。 */
export function formatMemberPhoneDisplay(phone?: null | string): string {
  return formatMaskedPhone(phone, '未绑定');
}

/** 提取会员头像占位字符（优先取昵称首字符，空回退「会」）。 */
export function resolveMemberAvatarFallback(nickname?: null | string): string {
  const trimmed = nickname?.trim() ?? '';
  if (!trimmed) {
    return '会';
  }
  return formatAvatarInitial(trimmed) || '会';
}

function readOptionalTrimmed(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

/** 归一化会员列表查询条件（拆解注册时间区间并清理空白串）。 */
export function normalizeMemberUserSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MemberUserPageQuery> {
  const range = Array.isArray(formValues.createTimeRange)
    ? formValues.createTimeRange
    : undefined;
  const statusVal = formValues.status;
  return {
    createTimeEnd: readOptionalTrimmed(range?.[1]),
    createTimeStart: readOptionalTrimmed(range?.[0]),
    memberNo: readOptionalTrimmed(formValues.memberNo),
    nickname: readOptionalTrimmed(formValues.nickname),
    phone: readOptionalTrimmed(formValues.phone),
    registerChannel: readOptionalTrimmed(
      formValues.registerChannel,
    ) as MemberUserPageQuery['registerChannel'],
    status: statusVal === 0 || statusVal === 1 ? statusVal : undefined,
  };
}

/** 归一化终端应用列表查询条件。 */
export function normalizeMemberClientSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MemberClientPageQuery> {
  const statusVal = formValues.status;
  return {
    appId: readOptionalTrimmed(formValues.appId),
    channelType: readOptionalTrimmed(
      formValues.channelType,
    ) as MemberClientPageQuery['channelType'],
    clientName: readOptionalTrimmed(formValues.clientName),
    status: statusVal === 0 || statusVal === 1 ? statusVal : undefined,
  };
}

/** 安全写入系统剪贴板。 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const value = text.trim();
  if (
    !value ||
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.writeText
  ) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
