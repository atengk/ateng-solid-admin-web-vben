import type { BlobDownloadResult } from '../download';
import type { AdminRequestConfig } from '../request';
import type { CommonStatus, PageQuery, PageResult } from '../types';

import { requestBlobDownload } from '../download';
import { formatBatchPathIds, requestClient } from '../request';
import { createPageResult } from '../types';

/**
 * 用户管理与 Fesod Excel 导入导出域强类型 API 契约（对齐后端 `SysUserController` 与 `SysUserImportExportController`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 批量用户 Excel 原子导入专用长超时（120 秒） */
export const USER_IMPORT_TIMEOUT_MS = 120_000;

/**
 * 用户下拉选择器轻量化视图对象（`GET /admin/system/user/options`）。
 */
export interface UserOptionVO {
  /** 用户昵称 */
  nickname: string;
  /** 用户主键（64 位雪花 ID 字符串） */
  userId: string;
  /** 登录账号 */
  username: string;
}

/**
 * 用户分页列表查询参数（`GET /admin/system/user/page`）。
 */
export interface UserQuery extends PageQuery {
  /** 创建时间起始边界（`yyyy-MM-dd HH:mm:ss`） */
  beginTime?: string;
  /** 归属部门主键（含全部下级子孙部门） */
  deptId?: string;
  /** 创建时间截止边界（`yyyy-MM-dd HH:mm:ss`） */
  endTime?: string;
  /** 完整 11 位手机号码（后端按确定性加密精确匹配） */
  phone?: string;
  /** 账号启停状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 登录账号或用户昵称模糊关键字 */
  username?: string;
}

/**
 * 用户核心基础视图字段（列表按 `@FieldSensitive` 出界脱敏，详情返回内存真明文）。
 */
export interface UserBaseVO {
  /** 头像预览访问地址 */
  avatar?: null | string;
  /** 是否为平台内置超级管理员账号 */
  builtinSuperAdmin: boolean;
  /** 创建时间 */
  createTime: string;
  /** 归属部门主键（64 位雪花 ID 字符串） */
  deptId?: null | string;
  /** 归属部门名称 */
  deptName?: null | string;
  /** 电子邮箱 */
  email?: null | string;
  /** 性别字典编码 */
  gender?: null | string;
  /** 用户主键（64 位雪花 ID 字符串） */
  id: string;
  /** 最近登录时间 */
  loginDate?: null | string;
  /** 最近登录 IP */
  loginIp?: null | string;
  /** 用户昵称 */
  nickname: string;
  /** 手机号码 */
  phone?: null | string;
  /** 最近改密时间（为空表示初始或重置密码状态） */
  pwdUpdateTime?: null | string;
  /** 备注信息 */
  remark?: null | string;
  /** 账号状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 所属租户主键（64 位雪花 ID 字符串） */
  tenantId: string;
  /** 登录账号 */
  username: string;
}

/** 用户分页列表响应模型 */
export type UserVO = UserBaseVO;

/**
 * 用户详情视图对象（`GET /admin/system/user/{id}`）。
 */
export interface UserDetailVO extends UserBaseVO {
  /** 已绑定岗位主键集合 */
  postIds: string[];
  /** 已分配角色主键集合 */
  roleIds: string[];
}

/**
 * 用户表单持久化公共可变字段（新增与修改共用）。
 */
export interface UserMutableFields {
  /** 归属部门主键 */
  deptId?: null | string;
  /** 电子邮箱真明文 */
  email?: null | string;
  /** 性别字典值 */
  gender?: string;
  /** 用户昵称 */
  nickname: string;
  /** 手机号码真明文 */
  phone?: null | string;
  /** 关联岗位主键集合 */
  postIds?: string[];
  /** 备注信息 */
  remark?: null | string;
  /** 关联角色主键集合 */
  roleIds?: string[];
  /** 账号状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/**
 * 新增管理端用户请求载荷（`POST /admin/system/user`）。
 */
export interface UserCreateRequest extends UserMutableFields {
  /** 初始登录密码（留空由后端按 `sys.user.initPassword` 初始化） */
  password?: null | string;
  /** 登录账号 */
  username: string;
}

/**
 * 修改管理端用户请求载荷（`PUT /admin/system/user`，禁止修改账号与密码）。
 */
export interface UserUpdateRequest extends UserMutableFields {
  /** 目标用户主键 */
  id: string;
}

/**
 * 管理员重置用户密码请求载荷（`PUT /admin/system/user/{id}/reset-password`）。
 */
export interface UserResetPasswordRequest {
  /** 新密码明文（可选） */
  password?: null | string;
}

/**
 * 用户 Excel 流式导出请求载荷（`POST /admin/system/user/export`）。
 */
export interface UserExportRequest {
  /** 创建时间起始边界 */
  beginTime?: string;
  /** 归属部门主键 */
  deptId?: string;
  /** 创建时间截止边界 */
  endTime?: string;
  /** 已勾选待导出的用户主键列表 */
  ids?: string[];
  /** 完整 11 位手机号码 */
  phone?: string;
  /** 账号启停状态 */
  status?: CommonStatus;
  /** 登录账号或用户昵称模糊关键字 */
  username?: string;
}

/**
 * Excel 批量用户导入单行校验错误明细。
 */
export interface ImportErrorVO {
  /** 出错列名或定位范围 */
  columnName?: string;
  /** 可读中文错误原因 */
  errorMessage: string;
  /** 出错单元格原始文本值 */
  rawValue?: null | string;
  /** 物理行号（1-based，表头为 1，首行数据为 2） */
  rowNum: number;
}

/**
 * Excel 批量用户导入汇总响应模型（`POST /admin/system/user/import`）。
 */
export interface ImportResultVO {
  /** 行级错误明细列表 */
  errors: ImportErrorVO[];
  /** 校验失败条目总数 */
  failCount: number;
  /** 标红批注工作簿暂存下载令牌（有效期 15 分钟） */
  feedbackToken?: null | string;
  /** 实际成功落库行数 */
  successCount: number;
  /** 解析到的总数据行数 */
  totalCount: number;
}

/**
 * 模糊检索当前租户下正常启用状态的用户下拉选项（供部门负责人异步搜索等受权场景消费）。
 *
 * @param keyword 账号或昵称模糊关键字（可选）
 * @returns 匹配的用户选项数组（空响应保底返回 `[]`）
 */
export async function getUserOptionsApi(
  keyword?: string,
): Promise<UserOptionVO[]> {
  const trimmed = keyword?.trim();
  const list = await requestClient.get<UserOptionVO[]>(
    '/admin/system/user/options',
    {
      params: trimmed ? { keyword: trimmed } : undefined,
    },
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 分页查询当前工作租户下符合 5 级 `@DataScope` 与部门子树约束的用户列表。
 *
 * @param params 分页、部门联动与精确手机号筛选参数
 * @returns 空安全用户分页结果
 */
export async function getUserPageApi(
  params?: UserQuery,
): Promise<PageResult<UserVO>> {
  const page = await requestClient.get<PageResult<UserVO>>(
    '/admin/system/user/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询指定用户详情（遵循 ADR-0007 返回内存真明文联系方式及已绑定角色/岗位主键列表）。
 *
 * @param id 用户主键
 * @returns 用户详情视图对象
 */
export async function getUserDetailApi(id: string): Promise<UserDetailVO> {
  const detail = await requestClient.get<UserDetailVO>(
    `/admin/system/user/${encodeURIComponent(id.trim())}`,
  );
  return {
    ...detail,
    postIds: Array.isArray(detail?.postIds) ? detail.postIds : [],
    roleIds: Array.isArray(detail?.roleIds) ? detail.roleIds : [],
  };
}

/**
 * 新增管理端用户（受租户套餐配额护栏约束）。
 *
 * @param data 新增用户请求载荷
 * @param config 可选请求配置
 * @returns 新建用户主键（64 位雪花 ID 字符串）
 */
export async function createUserApi(
  data: UserCreateRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>('/admin/system/user', data, config);
}

/**
 * 修改管理端用户信息。
 *
 * @param data 修改用户请求载荷
 * @param config 可选请求配置
 */
export async function updateUserApi(
  data: UserUpdateRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/user', data, config);
}

/**
 * 切换用户启停状态（内置超管与当前登录账号受后端 `102007` 保护）。
 *
 * @param id 用户主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateUserStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/user/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 重置指定用户登录密码（置空 `pwd_update_time` 并强退在线会话）。
 *
 * @param id 目标用户主键
 * @param data 新密码载荷（可选）
 * @param config 可选请求配置
 */
export async function resetUserPasswordApi(
  id: string,
  data?: UserResetPasswordRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/user/${encodeURIComponent(id.trim())}/reset-password`,
    data ?? {},
    config,
  );
}

/**
 * 批量逻辑删除用户（超管与当前登录用户自身禁止删除）。
 *
 * @param ids 单个、逗号分隔字符串或字符串数组形式的用户主键集合
 * @param config 可选请求配置
 */
export async function deleteUsersApi(
  ids: readonly string[] | string,
  config?: AdminRequestConfig,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/system/user/${pathIds}`, config);
}

/**
 * 下载 9 列用户导入 Excel 标准模板（带鉴权头与租户头，支持 `Content-Disposition` 文件名解析与 JSON 报错嗅探）。
 *
 * @param config 可选请求配置
 * @returns 模板二进制响应封装
 */
export async function downloadUserImportTemplateApi(
  config?: AdminRequestConfig,
): Promise<BlobDownloadResult> {
  return await requestBlobDownload(
    'GET',
    '/admin/system/user/import/template',
    '用户导入模板.xlsx',
    { config },
  );
}

/**
 * 上传 Excel 工作簿（`.xlsx <= 2MB / <= 500 行`）执行整批原子用户导入（强制启用 120 秒长超时）。
 *
 * @param file 待导入的 Excel 文件
 * @param config 可选请求配置
 * @returns 导入校验汇总与标红批注下载令牌
 */
export async function importUsersApi(
  file: File,
  config?: AdminRequestConfig,
): Promise<ImportResultVO> {
  const formData = new FormData();
  formData.append('file', file);
  const result = await requestClient.post<ImportResultVO>(
    '/admin/system/user/import',
    formData,
    {
      silentError: true,
      ...config,
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(config?.headers as Record<string, string> | undefined),
      },
      timeout: config?.timeout ?? USER_IMPORT_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return {
    ...result,
    errors: Array.isArray(result?.errors) ? result.errors : [],
    feedbackToken: result?.feedbackToken ?? null,
  };
}

/**
 * 按批注令牌经受控 `requestClient` 拉取标红批注错误工作簿（附带认证头与租户头，支持 JSON 报错嗅探）。
 *
 * @param feedbackToken 32 位批注下载令牌
 * @param config 可选请求配置
 * @returns 批注工作簿二进制响应封装
 */
export async function downloadImportFeedbackApi(
  feedbackToken: string,
  config?: AdminRequestConfig,
): Promise<BlobDownloadResult> {
  return await requestBlobDownload(
    'GET',
    `/admin/system/user/import/feedback/${encodeURIComponent(feedbackToken.trim())}`,
    '用户导入批注反馈.xlsx',
    { config },
  );
}

/**
 * 按当前筛选条件或勾选主键集合流式导出用户数据（手机/邮箱服务端脱敏，不含密码列）。
 *
 * @param data 导出筛选条件或选中主键集合
 * @param config 可选请求配置
 * @returns 导出工作簿二进制响应封装
 */
export async function exportUsersApi(
  data?: UserExportRequest,
  config?: AdminRequestConfig,
): Promise<BlobDownloadResult> {
  return await requestBlobDownload(
    'POST',
    '/admin/system/user/export',
    '用户数据.xlsx',
    { config, data },
  );
}
