import type {
  CommonStatus,
  CreateTenantVO,
  TenantCreateRequest,
  TenantPackageOptionVO,
  TenantUpdateRequest,
  TenantVO,
} from '#/api';

import { DEFAULT_TENANT_CODE, DEFAULT_TENANT_ID } from '#/api';

/**
 * 租户管理纯逻辑辅助函数（`0` 号默认租户保护、配额与过期语义计算、停用套餐回显兜底与初始化凭据文本拼装）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

export const PLATFORM_TENANT_ID = DEFAULT_TENANT_ID;
export const PLATFORM_TENANT_CODE = DEFAULT_TENANT_CODE;
export const DEFAULT_TENANT_ACCOUNT_QUOTA = 20;
export const TENANT_PROTECTED_TOOLTIP =
  '平台内置默认租户受系统保护，不可停用或删除';

export const TENANT_CODE_PATTERN = /^[A-Za-z0-9_-]{4,32}$/;
export const ADMIN_USERNAME_PATTERN = /^[A-Za-z0-9_]{2,30}$/;

const EXPIRING_SOON_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

/** 租户账号配额展示摘要 */
export interface TenantQuotaSummary {
  /** 是否已达到或超出账号上限 */
  full: boolean;
  /** 列表展示文本（如 `2 / 不限` 或 `10 / 10`） */
  text: string;
  /** 是否不限配额 */
  unlimited: boolean;
}

/** 租户有效期状态枚举值 */
export type TenantExpireStatus =
  | 'expired'
  | 'expiring'
  | 'normal'
  | 'permanent';

/** 租户表单可选套餐下拉项模型（兼容回显已停用原绑定套餐） */
export interface SelectablePackageOption {
  /** 是否禁用选项（已停用原绑定套餐仅作禁用回显） */
  disabled: boolean;
  /** 套餐雪花主键 */
  id: string;
  /** 展示名称（停用回显自动附加 `(已停用)` 标注） */
  packageName: string;
  /** 套餐状态（`0` 正常、`1` 停用） */
  status: CommonStatus;
}

/** 租户新增/编辑抽屉表单状态 */
export interface TenantDrawerFormState {
  /** 用户账号配额上限（不限时收敛为 `-1`） */
  accountCount: number;
  /** 初始租户管理员密码（仅新增态提交） */
  adminPassword: string;
  /** 初始租户管理员账号（仅新增态提交） */
  adminUsername: string;
  /** 授权截止时间（`YYYY-MM-DD HH:mm:ss`） */
  expireTime: string;
  /** 租户主键（编辑态存在） */
  id?: string;
  /** 关联套餐主键 */
  packageId: string;
  /** 是否永久有效 */
  permanentExpire: boolean;
  /** 备注说明 */
  remark: string;
  /** 租户状态（`0` 启用、`1` 停用） */
  status: CommonStatus;
  /** 租户业务编码 */
  tenantCode: string;
  /** 租户名称 */
  tenantName: string;
  /** 是否不限账号配额 */
  unlimitedAccount: boolean;
}

/**
 * 判断目标租户是否为受系统绝对保护的平台默认租户（`id = '0'` 或编码 `'000000'`）。
 */
export function isProtectedPlatformTenant(
  tenant: Pick<TenantVO, 'id' | 'platformDefault' | 'tenantCode'>,
): boolean {
  return (
    tenant.id === PLATFORM_TENANT_ID ||
    Boolean(tenant.platformDefault) ||
    tenant.tenantCode === PLATFORM_TENANT_CODE
  );
}

/**
 * 生成 6 位随机数字租户编码，严格避开平台保留编码 `000000`。
 */
export function generateRandomTenantCode(): string {
  let code = PLATFORM_TENANT_CODE;
  while (code === PLATFORM_TENANT_CODE) {
    code = String(Math.floor(100_000 + Math.random() * 900_000));
  }
  return code;
}

/**
 * 格式化租户用户配额展示文本并计算是否已满额。
 */
export function formatTenantQuotaSummary(
  usedAccountCount: number,
  accountCount: number,
): TenantQuotaSummary {
  const safeUsed = Number.isFinite(usedAccountCount)
    ? Math.max(0, usedAccountCount)
    : 0;
  if (accountCount === -1) {
    return {
      full: false,
      text: `${safeUsed} / 不限`,
      unlimited: true,
    };
  }
  const safeLimit = Number.isFinite(accountCount) ? accountCount : 0;
  return {
    full: safeLimit > 0 && safeUsed >= safeLimit,
    text: `${safeUsed} / ${safeLimit}`,
    unlimited: false,
  };
}

/**
 * 评估租户授权过期时间的展示语义（永久有效 / 已过期 / 7 日内即将到期 / 正常）。
 */
export function resolveTenantExpireStatus(
  expireTime?: null | string,
  now: Date = new Date(),
  expiredFlag?: boolean | null,
): TenantExpireStatus {
  const trimmed = expireTime?.trim() ?? '';
  if (!trimmed) {
    return 'permanent';
  }
  const parsed = new Date(trimmed.replace(' ', 'T')).getTime();
  if (
    expiredFlag === true ||
    (!Number.isNaN(parsed) && parsed <= now.getTime())
  ) {
    return 'expired';
  }
  if (
    !Number.isNaN(parsed) &&
    parsed - now.getTime() <= EXPIRING_SOON_THRESHOLD_MS
  ) {
    return 'expiring';
  }
  return 'normal';
}

/**
 * 构造租户表单下拉套餐选项；编辑存量租户若原绑定套餐已停用且未在启用选项中返回，保留禁用回显项。
 */
export function buildSelectablePackageOptions(
  activePackages: readonly TenantPackageOptionVO[],
  bound?: {
    packageId?: null | string;
    packageName?: null | string;
  },
): SelectablePackageOption[] {
  const options: SelectablePackageOption[] = activePackages.map((pkg) => ({
    disabled: false,
    id: pkg.id,
    packageName: pkg.packageName,
    status: 0,
  }));

  const boundId = bound?.packageId?.trim() ?? '';
  if (boundId && !options.some((item) => item.id === boundId)) {
    const rawName = bound?.packageName?.trim();
    const displayName = rawName
      ? `${rawName} (已停用)`
      : `套餐 #${boundId} (已停用)`;
    options.push({
      disabled: true,
      id: boundId,
      packageName: displayName,
      status: 1,
    });
  }
  return options;
}

/**
 * 将租户新增抽屉表单状态收敛为 `POST /admin/system/tenant` 请求载荷。
 */
export function buildTenantCreatePayload(
  form: TenantDrawerFormState,
): TenantCreateRequest {
  return {
    accountCount: form.unlimitedAccount ? -1 : form.accountCount,
    adminPassword: form.adminPassword,
    adminUsername: form.adminUsername.trim(),
    expireTime: form.permanentExpire ? null : form.expireTime.trim() || null,
    packageId: form.packageId.trim(),
    remark: form.remark.trim() || null,
    status: form.status,
    tenantCode: form.tenantCode.trim(),
    tenantName: form.tenantName.trim(),
  };
}

/**
 * 将租户编辑抽屉表单状态收敛为 `PUT /admin/system/tenant` 请求载荷；
 * `0` 号平台默认租户严格仅传 `{ id, tenantName, remark }`，杜绝越界篡改受保护字段。
 */
export function buildTenantUpdatePayload(
  form: Omit<TenantDrawerFormState, 'adminPassword' | 'adminUsername'> & {
    id: string;
  },
  isPlatformDefault: boolean,
): TenantUpdateRequest {
  const tenantName = form.tenantName.trim();
  const remark = form.remark.trim() || null;
  if (isPlatformDefault) {
    return {
      id: form.id,
      remark,
      tenantName,
    };
  }
  return {
    accountCount: form.unlimitedAccount ? -1 : form.accountCount,
    expireTime: form.permanentExpire ? null : form.expireTime.trim() || null,
    id: form.id,
    packageId: form.packageId.trim() || null,
    remark,
    status: form.status,
    tenantName,
  };
}

/**
 * 生成新建租户完成后的可复制登录指引纯文本（仅包含租户编码与管理员账号，不落存明文密码）。
 */
export function buildTenantInitCopyText(created: CreateTenantVO): string {
  return [
    `租户名称：${created.tenantName}`,
    `登录租户编码：${created.tenantCode}`,
    `管理员账号：${created.adminUsername}`,
    '初始密码：按创建时设置的初始密码生效（首次登录将提示修改）',
  ].join('\n');
}

/** 租户列表有效期单元格展示摘要 */
export interface TenantExpireBadge {
  /** 警告/失效标签语义色 */
  color?: 'error' | 'warning';
  /** 是否永久有效 */
  isPermanent: boolean;
  /** 状态后缀标签文本（`已过期` / `即将到期`） */
  label?: string;
  /** 主展示文本（日期时间或 `永久有效`） */
  text: string;
}

/**
 * 统一解析表格过期时间列所需的展示文本与警告标签，避免模板重复计算。
 *
 * @param row 含过期字段的租户行对象
 * @returns 有效期主文本及附属标签配置
 */
export function resolveTenantExpireBadge(
  row: Pick<TenantVO, 'expired' | 'expireTime'>,
): TenantExpireBadge {
  const status = resolveTenantExpireStatus(
    row.expireTime,
    undefined,
    row.expired,
  );
  if (status === 'permanent') {
    return { isPermanent: true, text: '永久有效' };
  }
  const text = row.expireTime ?? '';
  if (status === 'expired') {
    return { color: 'error', isPermanent: false, label: '已过期', text };
  }
  if (status === 'expiring') {
    return { color: 'warning', isPermanent: false, label: '即将到期', text };
  }
  return { isPermanent: false, text };
}
