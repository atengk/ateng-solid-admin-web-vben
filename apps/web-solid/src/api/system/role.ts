import type { AdminRequestConfig } from '../request';
import type { CommonStatus, PageQuery, PageResult } from '../types';
import type { MenuTreeVO } from './menu';

import { formatBatchPathIds, requestClient } from '../request';
import { createPageResult, normalizeTreeChildren } from '../types';

/**
 * 角色管理与 5 级 `@DataScope` 数据权限域强类型 API 契约（对齐后端 `SysRoleController`，路径前缀 `/admin/system/role`）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 5 级 `@DataScope` 数据权限范围枚举值（1=全部，2=自定部门，3=本部门，4=本部门及以下，5=仅本人）。
 */
export type DataScopeValue = 1 | 2 | 3 | 4 | 5;

/**
 * 角色分页筛选参数（`GET /admin/system/role/page`）。
 */
export interface RoleQuery extends PageQuery {
  /** 角色编码模糊匹配 */
  roleKey?: string;
  /** 角色名称模糊匹配 */
  roleName?: string;
  /** 角色状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/**
 * 角色分页列表视图对象。
 */
export interface RoleVO {
  /** 是否为平台内置超级管理员角色 */
  builtinSuperAdmin: boolean;
  /** 创建时间 */
  createTime: string;
  /** 数据权限范围（1=ALL，2=CUSTOM，3=DEPT，4=DEPT_AND_CHILD，5=SELF） */
  dataScope: DataScopeValue;
  /** 自定部门树是否父子联动 */
  deptCheckStrictly: boolean;
  /** 角色主键（64 位雪花 ID 字符串） */
  id: string;
  /** 菜单权限树是否父子联动 */
  menuCheckStrictly: boolean;
  /** 备注说明 */
  remark?: null | string;
  /** 角色编码（租户内唯一） */
  roleKey: string;
  /** 角色名称 */
  roleName: string;
  /** 显示排序（升序） */
  sort: number;
  /** 角色状态（0=正常，1=停用） */
  status: CommonStatus;
}

/**
 * 角色详情视图对象（`GET /admin/system/role/{id}`，含已绑定菜单与自定部门主键列表）。
 */
export interface RoleDetailVO extends RoleVO {
  /** 自定部门数据权限关联部门主键集合 */
  deptIds: string[];
  /** 已授权菜单主键集合 */
  menuIds: string[];
}

/**
 * 角色轻量下拉选项视图对象（`GET /admin/system/role/options`）。
 */
export interface RoleOptionVO {
  /** 角色主键（64 位雪花 ID 字符串） */
  id: string;
  /** 角色编码 */
  roleKey: string;
  /** 角色名称 */
  roleName: string;
}

/**
 * 新增或修改角色请求载荷（`POST` / `PUT /admin/system/role`）。
 */
export interface RoleSaveRequest {
  /** 角色主键（新增留空，修改必填） */
  id?: string;
  /** 菜单权限树是否父子联动（默认 `true`） */
  menuCheckStrictly?: boolean;
  /** 授权菜单主键集合 */
  menuIds?: string[];
  /** 管理备注（不超过 500 字符） */
  remark?: null | string;
  /** 角色编码（2~64 位字母、数字、下划线或短横线，禁用 `super_admin` 与 `admin`） */
  roleKey: string;
  /** 角色名称（2~50 个字符） */
  roleName: string;
  /** 显示排序（0~9999） */
  sort: number;
  /** 角色状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/**
 * 角色 5 级数据权限分配请求载荷（`PUT /admin/system/role/{id}/data-scope`）。
 */
export interface RoleDataScopeRequest {
  /** 数据权限范围类型（1~5） */
  dataScope: DataScopeValue;
  /** 自定部门树是否父子联动（默认 `false` 独立勾选） */
  deptCheckStrictly?: boolean;
  /** 自定部门主键集合（当 `dataScope` 为 2 时至少传 1 个部门） */
  deptIds?: string[];
}

/**
 * 分页查询当前工作租户下的角色列表。
 *
 * @param params 分页与筛选参数
 * @returns 空安全角色分页结果
 */
export async function getRolePageApi(
  params?: RoleQuery,
): Promise<PageResult<RoleVO>> {
  const page = await requestClient.get<PageResult<RoleVO>>(
    '/admin/system/role/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 获取当前工作租户下正常启用状态的角色下拉选项（非平台超管视角已过滤 `super_admin`）。
 *
 * @returns 空安全角色选项数组
 */
export async function getRoleOptionsApi(): Promise<RoleOptionVO[]> {
  const list = await requestClient.get<RoleOptionVO[]>(
    '/admin/system/role/options',
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 获取当前工作租户角色授权可勾选的启用菜单树（普通租户仅返回绑定套餐交集且不含 `platform_only` 菜单）。
 *
 * @returns 空安全可授权菜单树
 */
export async function getRoleGrantableMenuTreeApi(): Promise<MenuTreeVO[]> {
  const tree = await requestClient.get<MenuTreeVO[]>(
    '/admin/system/role/menu-tree',
  );
  return normalizeTreeChildren(tree);
}

/**
 * 查询指定角色详情及绑定的菜单、自定部门主键集合。
 *
 * @param id 角色主键
 * @returns 角色详情视图对象
 */
export async function getRoleDetailApi(id: string): Promise<RoleDetailVO> {
  const detail = await requestClient.get<RoleDetailVO>(
    `/admin/system/role/${encodeURIComponent(id.trim())}`,
  );
  return {
    ...detail,
    deptIds: Array.isArray(detail?.deptIds) ? detail.deptIds : [],
    menuIds: Array.isArray(detail?.menuIds) ? detail.menuIds : [],
  };
}

/**
 * 新增角色并绑定菜单权限。
 *
 * @param data 角色新增请求
 * @param config 可选请求配置
 * @returns 新建角色主键（64 位雪花 ID 字符串）
 */
export async function createRoleApi(
  data: RoleSaveRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>('/admin/system/role', data, config);
}

/**
 * 修改角色基本信息与菜单授权（超管角色受后端 `102007` 保护）。
 *
 * @param data 角色修改请求
 * @param config 可选请求配置
 */
export async function updateRoleApi(
  data: RoleSaveRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/role', data, config);
}

/**
 * 切换角色启停状态（超管角色受后端 `102007` 保护）。
 *
 * @param id 角色主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateRoleStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/role/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 分配角色 5 级 `@DataScope` 数据权限范围（`CUSTOM` 模式须至少传入 1 个部门）。
 *
 * @param id 角色主键
 * @param data 数据权限配置请求
 * @param config 可选请求配置
 */
export async function updateRoleDataScopeApi(
  id: string,
  data: RoleDataScopeRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/role/${encodeURIComponent(id.trim())}/data-scope`,
    data,
    config,
  );
}

/**
 * 批量逻辑删除角色（受保护角色或已被用户占用时由后端拦截返回错误）。
 *
 * @param ids 单个、逗号分隔字符串或字符串数组形式的角色主键集合
 * @param config 可选请求配置
 */
export async function deleteRolesApi(
  ids: readonly string[] | string,
  config?: AdminRequestConfig,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/system/role/${pathIds}`, config);
}
