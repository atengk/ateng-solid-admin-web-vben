import type {
  CommonStatus,
  DeptTreeVO,
  GenderValue,
  PostOptionVO,
  RoleOptionVO,
  UserCreateRequest,
  UserExportRequest,
  UserQuery,
  UserUpdateRequest,
  UserVO,
} from '#/api';
import type { ExcelExportActionParams } from '#/components';

import {
  formatAvatarInitial,
  formatMaskedEmail,
  formatMaskedPhone,
  treeContainsNodeId,
} from '#/utils';

/**
 * 用户管理与 Fesod 导入导出纯逻辑辅助函数（自身/超管保护、部门关键字过滤、停用回显兜底、强口令与精确手机号校验）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 手机号精确查询输入框占位提示 */
export const PHONE_QUERY_PLACEHOLDER = '请输入 11 位手机号';

/** 中国大陆 11 位手机号统一格式校验正则 */
export const CN_MOBILE_PHONE_PATTERN = /^1[3-9]\d{9}$/;

/** 登录账号合法格式校验正则 */
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]{2,30}$/;

/** 用户电子邮箱校验正则 */
export const USER_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 单次同步导入文件体积上限（2MB） */
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** 单次同步导入最大支持行数（500 行） */
export const IMPORT_MAX_ROWS = 500;

/** 后台异步导入文件体积上限（50MB） */
export const ASYNC_IMPORT_MAX_BYTES = 50 * 1024 * 1024;

/** 后台异步导入最大支持行数（10 万行） */
export const ASYNC_IMPORT_MAX_ROWS = 100_000;

/**
 * 判断同步导入错误信息是否属于超出 500 行限制（可用于引导一键转异步导入）。
 */
export function isRowLimitExceededMessage(rawMsg?: null | string): boolean {
  if (typeof rawMsg !== 'string' || !rawMsg.trim()) {
    return false;
  }
  return /(?:500|行数|上限|exceed|too many rows)/i.test(rawMsg);
}

export const USER_PROTECTED_SELF_TIP = '当前登录账号不可停用或删除';
export const USER_PROTECTED_SUPER_TIP = '平台内置超级管理员账号不可停用或删除';
export const USER_EDIT_SUPER_FORBIDDEN_TIP =
  '非平台超级管理员禁止编辑内置超级管理员账号';
export const RESET_PWD_SUPER_FORBIDDEN_TIP =
  '不可越权重置平台内置超级管理员密码';

/** 用户表单归属部门选择器节点模型 */
export interface UserDeptSelectorOption {
  children: UserDeptSelectorOption[];
  disabled: boolean;
  id: string;
  label: string;
  status: CommonStatus;
}

/** 用户表单岗位选项状态模型（含已停用既绑岗位回显标识） */
export interface AssignablePostOption {
  disabled: boolean;
  id: string;
  postCode: string;
  postName: string;
  status: CommonStatus;
}

/** 角色多选框选项状态模型 */
export interface AssignableRoleOption extends RoleOptionVO {
  disabled: boolean;
}

/** 用户表格行受保护状态摘要 */
export interface UserRowProtectionState {
  canEdit: boolean;
  canResetPassword: boolean;
  disableReason: string;
  editDisableReason: string;
  isProtectedSelf: boolean;
  isProtectedSuper: boolean;
  mutableStatusOrDelete: boolean;
}

/** 用户操作权限保护判定上下文 */
export interface UserProtectionContext {
  /** 是否处于平台租户超管视角（允许修改内置超管基础信息） */
  allowPlatformSuperEdit: boolean;
  /** 当前登录用户主键 */
  currentUserId?: null | string;
}

/** 用户表单状态模型 */
export interface UserDrawerFormState {
  deptId?: string;
  email: string;
  gender: GenderValue;
  id?: string;
  nickname: string;
  password: string;
  phone: string;
  postIds: string[];
  remark: string;
  roleIds: string[];
  status: CommonStatus;
  username: string;
}

/**
 * 判定目标用户行受内置超管或当前登录用户自身的保护边界。
 *
 * @param row 用户列表行对象
 * @param currentUserId 当前登录用户主键
 * @param isPlatformSuperView 是否具备平台租户超管治理权限
 * @returns 用户操作受限状态集合
 */
export function resolveUserRowProtection(
  row: Pick<UserVO, 'builtinSuperAdmin' | 'id'>,
  currentUserId?: null | string,
  isPlatformSuperView = true,
): UserRowProtectionState {
  const normalizedCurrentId = currentUserId?.trim() ?? '';
  const isProtectedSelf = Boolean(
    normalizedCurrentId && row.id === normalizedCurrentId,
  );
  const isProtectedSuper = row.builtinSuperAdmin;
  const mutableStatusOrDelete = !isProtectedSuper && !isProtectedSelf;
  const canEdit = !isProtectedSuper || isPlatformSuperView;

  let disableReason = '';
  if (isProtectedSuper) {
    disableReason = USER_PROTECTED_SUPER_TIP;
  } else if (isProtectedSelf) {
    disableReason = USER_PROTECTED_SELF_TIP;
  }

  return {
    canEdit,
    canResetPassword: !isProtectedSuper || isProtectedSelf,
    disableReason,
    editDisableReason: canEdit ? '' : USER_EDIT_SUPER_FORBIDDEN_TIP,
    isProtectedSelf,
    isProtectedSuper,
    mutableStatusOrDelete,
  };
}

/**
 * 基于固定登录上下文构建用户行保护判定闭包，避免列表与操作列重复传递上下文参数。
 *
 * @param ctx 当前登录会话保护上下文
 * @returns 接收单行用户的保护状态解析函数
 */
export function createUserProtectionResolver(ctx: UserProtectionContext) {
  return (
    row: Pick<UserVO, 'builtinSuperAdmin' | 'id'>,
  ): UserRowProtectionState =>
    resolveUserRowProtection(
      row,
      ctx.currentUserId,
      ctx.allowPlatformSuperEdit,
    );
}

/**
 * 判断用户表格行是否允许被复选框勾选。
 *
 * @param row 用户列表行对象
 * @param currentUserId 当前登录用户主键
 * @returns 允许勾选返回 `true`
 */
export function canSelectUserRow(
  row: Pick<UserVO, 'builtinSuperAdmin' | 'id'>,
  currentUserId?: null | string,
): boolean {
  return resolveUserRowProtection(row, currentUserId).mutableStatusOrDelete;
}

/**
 * 安全展示用户列表中的手机号码（服务端已脱敏直接透传，否则前端兜底掩码）。
 */
export function formatUserListPhone(phone?: null | string): string {
  return formatMaskedPhone(phone);
}

/**
 * 安全展示用户列表中的电子邮箱（服务端已脱敏直接透传，否则前端兜底掩码）。
 */
export function formatUserListEmail(email?: null | string): string {
  return formatMaskedEmail(email);
}

/**
 * 提取用户头像降级展示首字。
 */
export function formatUserAvatarInitial(
  nickname?: null | string,
  username?: null | string,
): string {
  return formatAvatarInitial(nickname, username);
}

/**
 * 按关键字过滤部门树（命中节点保留全部祖先路径以便层级定位）。
 *
 * @param nodes 部门树数组
 * @param keyword 搜索关键字
 * @returns 过滤后的部门树副本
 */
export function filterDeptTreeByKeyword(
  nodes: readonly DeptTreeVO[],
  keyword?: null | string,
): DeptTreeVO[] {
  const trimmed = keyword?.trim().toLowerCase() ?? '';
  if (!trimmed) {
    return [...nodes];
  }
  const result: DeptTreeVO[] = [];
  for (const node of nodes) {
    const filteredChildren = filterDeptTreeByKeyword(
      node.children ?? [],
      trimmed,
    );
    const selfMatched = node.deptName.toLowerCase().includes(trimmed);
    if (selfMatched || filteredChildren.length > 0) {
      result.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return result;
}

/**
 * 构造用户表单部门树形选择器选项；若编辑用户的原归属部门已停用且未在可用树内返回，自动注入停用占位回显项。
 */
export function buildUserDeptTreeOptions(
  nodes: readonly DeptTreeVO[],
  currentDeptId?: null | string,
  currentDeptName?: null | string,
): UserDeptSelectorOption[] {
  const activeDeptId = currentDeptId?.trim() || undefined;
  const mapNodes = (items: readonly DeptTreeVO[]): UserDeptSelectorOption[] =>
    items.map((node) => ({
      children: mapNodes(node.children ?? []),
      disabled: node.status !== 0 && node.id !== activeDeptId,
      id: node.id,
      label: node.deptName,
      status: node.status,
    }));

  const mapped = mapNodes(nodes);
  if (activeDeptId && !treeContainsNodeId(nodes, activeDeptId)) {
    mapped.unshift({
      children: [],
      disabled: false,
      id: activeDeptId,
      label: currentDeptName?.trim() || `已停用部门 (${activeDeptId})`,
      status: 1,
    });
  }
  return mapped;
}

/**
 * 构造用户表单岗位多选选项；对存量用户已绑定但现已停用的岗位保留回显并标记停用状态。
 */
export function buildAssignablePostOptions(
  activePosts: readonly PostOptionVO[],
  existingPostIds: readonly string[] = [],
): AssignablePostOption[] {
  const existingMap = new Map<string, PostOptionVO>();
  const result: AssignablePostOption[] = activePosts.map((post) => {
    existingMap.set(post.id, post);
    return {
      ...post,
      disabled: post.status !== 0,
    };
  });
  for (const postId of existingPostIds) {
    const trimmed = postId.trim();
    if (!trimmed || existingMap.has(trimmed)) {
      continue;
    }
    result.push({
      disabled: true,
      id: trimmed,
      postCode: trimmed,
      postName: `岗位 #${trimmed} (已停用)`,
      status: 1,
    });
  }
  return result;
}

/**
 * 过滤可分配角色列表：非平台超管视角隐藏 `super_admin`，内置超管编辑锁定保留自身 `super_admin`。
 */
export function filterAssignableRoles(
  roles: readonly RoleOptionVO[],
  allowSuperAdminAssign: boolean,
  existingRoleIds: readonly string[] = [],
  targetBuiltinSuperAdmin = false,
): AssignableRoleOption[] {
  const assignedSet = new Set(existingRoleIds);
  const result: AssignableRoleOption[] = [];
  for (const role of roles) {
    const isSuperRole = role.roleKey === 'super_admin';
    if (isSuperRole && !allowSuperAdminAssign && !assignedSet.has(role.id)) {
      continue;
    }
    result.push({
      ...role,
      disabled: isSuperRole && targetBuiltinSuperAdmin,
    });
  }
  return result;
}

/**
 * 校验用户列表检索中的 11 位完整手机号精确查询格式。
 *
 * @param phone 手机号筛选输入
 * @returns 校验通过（含空白未填）返回 `null`，否则返回提示信息
 */
export function validateUserPhoneQuery(phone?: null | string): null | string {
  const trimmed = typeof phone === 'string' ? phone.trim() : '';
  if (!trimmed) {
    return null;
  }
  return CN_MOBILE_PHONE_PATTERN.test(trimmed)
    ? null
    : '请输入完整的 11 位手机号码（支持精确查询）';
}

function formatRangeBoundary(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { format?: (fmt: string) => string }).format === 'function'
  ) {
    return (value as { format: (fmt: string) => string }).format(
      'YYYY-MM-DD HH:mm:ss',
    );
  }
  return undefined;
}

/**
 * 归一化用户列表搜索表单值（整理空白与拆分 `createTimeRange` 为 `beginTime` / `endTime`）。
 */
export function normalizeUserSearchQuery(
  formValues: Record<string, unknown>,
): Omit<UserQuery, 'current' | 'deptId' | 'size' | 'sorts'> {
  const username =
    typeof formValues.username === 'string'
      ? formValues.username.trim() || undefined
      : undefined;
  const phone =
    typeof formValues.phone === 'string'
      ? formValues.phone.trim() || undefined
      : undefined;
  const status: CommonStatus | undefined =
    formValues.status === 0 || formValues.status === 1
      ? formValues.status
      : undefined;

  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (
    Array.isArray(formValues.createTimeRange) &&
    formValues.createTimeRange.length === 2
  ) {
    beginTime = formatRangeBoundary(formValues.createTimeRange[0]);
    endTime = formatRangeBoundary(formValues.createTimeRange[1]);
  }

  return {
    beginTime,
    endTime,
    phone,
    status,
    username,
  };
}

/**
 * 将导出的范围/勾选项与当前筛选查询参数收敛为后端 `UserExportRequest`。
 */
export function buildUserExportPayload(
  params: ExcelExportActionParams,
  currentQuery: Partial<UserQuery>,
): UserExportRequest {
  if (
    params.scope === 'selected' &&
    Array.isArray(params.ids) &&
    params.ids.length > 0
  ) {
    const selectedIds = params.ids.map((item) => item.trim()).filter(Boolean);
    if (selectedIds.length > 0) {
      return { ids: selectedIds };
    }
  }

  return {
    beginTime: currentQuery.beginTime?.trim() || undefined,
    deptId: currentQuery.deptId?.trim() || undefined,
    endTime: currentQuery.endTime?.trim() || undefined,
    phone: currentQuery.phone?.trim() || undefined,
    status:
      currentQuery.status === 0 || currentQuery.status === 1
        ? currentQuery.status
        : undefined,
    username: currentQuery.username?.trim() || undefined,
  };
}

/**
 * 将用户表单状态归一化为新增或修改请求载荷（新增留空密码时传递 `null` 由服务端采用系统默认初始密码）。
 */
export function buildUserDrawerPayload(
  mode: 'create' | 'edit',
  form: UserDrawerFormState,
):
  | { data: UserCreateRequest; mode: 'create' }
  | { data: UserUpdateRequest; mode: 'edit' } {
  const shared = {
    deptId: form.deptId?.trim() || null,
    email: form.email.trim() || null,
    gender: form.gender,
    nickname: form.nickname.trim(),
    phone: form.phone.trim() || null,
    postIds: [...form.postIds],
    remark: form.remark.trim() || null,
    roleIds: [...form.roleIds],
    status: form.status,
  };
  if (mode === 'edit' && form.id) {
    return {
      data: { id: form.id, ...shared },
      mode: 'edit',
    };
  }
  return {
    data: {
      password: form.password === '' ? null : form.password,
      username: form.username.trim(),
      ...shared,
    },
    mode: 'create',
  };
}
