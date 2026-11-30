import type { AdminRequestConfig } from '../request';
import type { CommonStatus } from '../types';

import { requestClient } from '../request';
import { normalizeTreeChildren } from '../types';

/**
 * 部门管理域强类型 API 契约（对齐后端 `SysDeptController`，路径前缀 `/admin/system/dept`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/**
 * 部门树检索筛选参数（`GET /admin/system/dept/tree`）。
 */
export interface DeptQuery {
  /** 部门名称模糊匹配关键字 */
  deptName?: string;
  /** 部门状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/**
 * 部门树节点响应模型（列表联系电话与邮箱经服务端 `@FieldSensitive` 动态脱敏）。
 */
export interface DeptTreeVO {
  /** 部门主键（64 位雪花 ID 字符串） */
  id: string;
  /** 上级部门主键（顶级部门为 `'0'`） */
  parentId: string;
  /** 祖级路径链（如 `'0,100'`） */
  ancestors: string;
  /** 部门名称 */
  deptName: string;
  /** 显示排序（升序） */
  sort: number;
  /** 部门负责人用户主键（64 位雪花 ID 字符串） */
  leaderUserId?: null | string;
  /** 部门负责人昵称 */
  leaderNickname?: null | string;
  /** 部门负责人账号 */
  leaderUsername?: null | string;
  /** 联系电话（树列表出界脱敏） */
  phone?: null | string;
  /** 电子邮箱（树列表出界脱敏） */
  email?: null | string;
  /** 部门状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 创建时间 */
  createTime: string;
  /** 子部门集合（保底为空数组） */
  children: DeptTreeVO[];
}

/**
 * 部门详情响应模型（`GET /admin/system/dept/{id}`，包含编辑态所需内存真明文联系方式）。
 */
export interface DeptVO {
  /** 部门主键（64 位雪花 ID 字符串） */
  id: string;
  /** 上级部门主键（顶级部门为 `'0'`） */
  parentId: string;
  /** 祖级路径链 */
  ancestors: string;
  /** 部门名称 */
  deptName: string;
  /** 显示排序 */
  sort: number;
  /** 部门负责人用户主键（64 位雪花 ID 字符串） */
  leaderUserId?: null | string;
  /** 部门负责人昵称 */
  leaderNickname?: null | string;
  /** 部门负责人账号 */
  leaderUsername?: null | string;
  /** 联系电话（内存真明文） */
  phone?: null | string;
  /** 电子邮箱（内存真明文） */
  email?: null | string;
  /** 部门状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 创建时间 */
  createTime: string;
}

/**
 * 新增与修改部门请求载荷（`POST` / `PUT /admin/system/dept`）。
 */
export interface DeptSaveRequest {
  /** 部门主键（新增留空，修改必填） */
  id?: string;
  /** 上级部门主键（顶级部门传 `'0'`） */
  parentId: string;
  /** 部门名称（2~50 字符） */
  deptName: string;
  /** 显示排序（0~9999） */
  sort: number;
  /** 部门负责人用户主键（传 `null` 可清空绑定） */
  leaderUserId?: null | string;
  /** 联系电话真明文（传 `null` 可清空绑定） */
  phone?: null | string;
  /** 电子邮箱真明文（传 `null` 可清空绑定） */
  email?: null | string;
  /** 部门状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/**
 * 递归归一化部门树节点的 `children` 字段，保证无子节点时恒返回空数组 `[]`。
 *
 * @param nodes 原始部门树数组
 * @returns 空安全的部门树数组
 */
export function normalizeDeptTree(nodes?: DeptTreeVO[] | null): DeptTreeVO[] {
  return normalizeTreeChildren(nodes);
}

/**
 * 查询当前工作租户下的部门树列表（带筛选条件时后端自动保留祖先链路）。
 *
 * @param params 部门名称与状态筛选参数
 * @returns 空安全部门树集合
 */
export async function getDeptTreeApi(
  params?: DeptQuery,
): Promise<DeptTreeVO[]> {
  const tree = await requestClient.get<DeptTreeVO[]>(
    '/admin/system/dept/tree',
    { params },
  );
  return normalizeDeptTree(tree);
}

/**
 * 获取当前工作租户下正常启用状态的部门下拉选项树（仅依赖登录态，供各业务选择器消费）。
 *
 * @returns 空安全正常部门选项树集合
 */
export async function getDeptOptionsApi(): Promise<DeptTreeVO[]> {
  const tree = await requestClient.get<DeptTreeVO[]>(
    '/admin/system/dept/options',
  );
  return normalizeDeptTree(tree);
}

/**
 * 查询指定部门详情（遵循 ADR-0007 返回内存真明文联系电话与电子邮箱）。
 *
 * @param id 部门雪花主键
 * @returns 部门详情对象
 */
export async function getDeptDetailApi(id: string): Promise<DeptVO> {
  return await requestClient.get<DeptVO>(
    `/admin/system/dept/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 新增部门节点。
 *
 * @param data 部门保存请求载荷
 * @param config 可选请求配置
 * @returns 新建部门主键（64 位雪花 ID 字符串）
 */
export async function createDeptApi(
  data: DeptSaveRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>('/admin/system/dept', data, config);
}

/**
 * 修改部门节点（变更上级时由后端事务级联重算子孙 `ancestors`）。
 *
 * @param data 部门修改请求载荷
 * @param config 可选请求配置
 */
export async function updateDeptApi(
  data: DeptSaveRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/dept', data, config);
}

/**
 * 切换部门启停状态。
 *
 * @param id 部门主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateDeptStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/dept/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 删除指定部门节点（存在子部门或关联用户时由后端抛出 `102005`）。
 *
 * @param id 部门主键
 * @param config 可选请求配置
 */
export async function deleteDeptApi(
  id: string,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/system/dept/${encodeURIComponent(id.trim())}`,
    config,
  );
}
