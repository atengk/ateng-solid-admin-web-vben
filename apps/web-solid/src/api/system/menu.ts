import type { AdminRequestConfig } from '../request';
import type { CommonStatus, MenuType, VisibleStatus } from '../types';

import { requestClient } from '../request';
import { normalizeTreeChildren } from '../types';

/**
 * 菜单权限管理域强类型 API 契约（仅平台默认租户 `'0'` 维护，对齐后端 `SysMenuController`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/**
 * 菜单树检索筛选参数（`GET /admin/system/menu/tree`）。
 */
export interface MenuQuery {
  /** 菜单或按钮名称模糊匹配 */
  title?: string;
  /** 启停状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 是否平台专属筛选（`undefined`=全部，`true`=仅平台专属，`false`=通用可分发） */
  platformOnly?: boolean;
}

/**
 * 菜单权限树节点响应模型。
 */
export interface MenuTreeVO {
  /** 菜单主键（64 位雪花 ID 字符串） */
  id: string;
  /** 父菜单主键（顶级节点为 `'0'`） */
  parentId: string;
  /** 节点类型（M=目录，C=页面菜单，F=按钮权限） */
  menuType: MenuType;
  /** 菜单或按钮显示名称 */
  title: string;
  /** 前端路由组件名称（C 非外链必填 PascalCase，全树唯一） */
  name?: null | string;
  /** 路由路径或外链地址（F 节点为 `null`） */
  path?: null | string;
  /** 前端视图组件相对路径（如 `system/dept/index`） */
  component?: null | string;
  /** 目录默认重定向路径（仅 M 节点有效） */
  redirect?: null | string;
  /** 三段式权限标识（如 `system:dept:list`） */
  perms?: null | string;
  /** 图标名称（兼容无前缀原名与 Iconify 字符串） */
  icon?: null | string;
  /** 显示排序（升序） */
  sort: number;
  /** 侧栏显隐状态（0=显示，1=隐藏） */
  visible: VisibleStatus;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 是否开启 KeepAlive 页面缓存 */
  keepAlive: boolean;
  /** 是否为外部链接 */
  isExternal: boolean;
  /** 是否仅平台默认租户可见维护 */
  platformOnly: boolean;
  /** 创建时间 */
  createTime: string;
  /** 下级菜单权限子树集合（保底为空数组） */
  children: MenuTreeVO[];
}

/**
 * 菜单节点详情响应模型（`GET /admin/system/menu/{id}`）。
 */
export interface MenuVO {
  /** 菜单主键（64 位雪花 ID 字符串） */
  id: string;
  /** 父菜单主键（顶级节点为 `'0'`） */
  parentId: string;
  /** 节点类型（M=目录，C=页面菜单，F=按钮权限） */
  menuType: MenuType;
  /** 菜单或按钮显示名称 */
  title: string;
  /** 前端路由组件名称 */
  name?: null | string;
  /** 路由路径或外链地址 */
  path?: null | string;
  /** 前端视图组件相对路径 */
  component?: null | string;
  /** 目录默认重定向路径 */
  redirect?: null | string;
  /** 三段式权限标识 */
  perms?: null | string;
  /** 图标名称 */
  icon?: null | string;
  /** 显示排序 */
  sort: number;
  /** 侧栏显隐状态（0=显示，1=隐藏） */
  visible: VisibleStatus;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 是否开启 KeepAlive 页面缓存 */
  keepAlive: boolean;
  /** 是否为外部链接 */
  isExternal: boolean;
  /** 是否仅平台默认租户可见维护 */
  platformOnly: boolean;
  /** 创建时间 */
  createTime: string;
}

/**
 * 菜单与按钮权限新增/修改请求载荷（`POST` / `PUT /admin/system/menu`）。
 */
export interface MenuSaveRequest {
  /** 菜单主键（新增留空，修改必填） */
  id?: string;
  /** 父菜单主键（顶级传 `'0'`） */
  parentId: string;
  /** 节点类型（M=目录，C=页面菜单，F=按钮权限） */
  menuType: MenuType;
  /** 菜单或按钮名称（1~50 字符） */
  title: string;
  /** 路由组件名称（C 非外链必填 PascalCase） */
  name?: null | string;
  /** 路由路径或外链地址 */
  path?: null | string;
  /** 前端视图组件相对路径 */
  component?: null | string;
  /** 目录默认重定向路径 */
  redirect?: null | string;
  /** 三段式权限标识 */
  perms?: null | string;
  /** 图标名称 */
  icon?: null | string;
  /** 显示排序（0~9999） */
  sort: number;
  /** 侧栏显隐状态（0=显示，1=隐藏） */
  visible?: VisibleStatus;
  /** 启停状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 是否开启 KeepAlive 页面缓存 */
  keepAlive?: boolean;
  /** 是否为外链菜单 */
  isExternal?: boolean;
  /** 是否仅平台默认租户可见维护 */
  platformOnly?: boolean;
}

/**
 * 递归归一化菜单树节点的 `children` 字段，保证无子节点时恒返回空数组 `[]`。
 *
 * @param nodes 原始菜单树数组
 * @returns 空安全的菜单树数组
 */
export function normalizeMenuTree(nodes?: MenuTreeVO[] | null): MenuTreeVO[] {
  return normalizeTreeChildren(nodes);
}

/**
 * 查询平台菜单与按钮权限树。
 *
 * @param params 菜单名称、状态与平台专属筛选参数
 * @returns 空安全菜单树集合
 */
export async function getMenuTreeApi(
  params?: MenuQuery,
): Promise<MenuTreeVO[]> {
  const tree = await requestClient.get<MenuTreeVO[]>(
    '/admin/system/menu/tree',
    { params },
  );
  return normalizeMenuTree(tree);
}

/**
 * 查询指定菜单节点详情。
 *
 * @param id 菜单雪花主键
 * @returns 菜单详情对象
 */
export async function getMenuDetailApi(id: string): Promise<MenuVO> {
  return await requestClient.get<MenuVO>(
    `/admin/system/menu/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 新增菜单或按钮权限节点。
 *
 * @param data 菜单保存请求载荷
 * @param config 可选请求配置
 * @returns 新建菜单主键（64 位雪花 ID 字符串）
 */
export async function createMenuApi(
  data: MenuSaveRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>('/admin/system/menu', data, config);
}

/**
 * 修改菜单或按钮权限节点。
 *
 * @param data 菜单修改请求载荷
 * @param config 可选请求配置
 */
export async function updateMenuApi(
  data: MenuSaveRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/menu', data, config);
}

/**
 * 切换菜单启停状态。
 *
 * @param id 菜单主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateMenuStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/menu/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 删除指定菜单或按钮权限节点（存在子节点或角色/套餐引用时由后端抛出 `102005`）。
 *
 * @param id 菜单主键
 * @param config 可选请求配置
 */
export async function deleteMenuApi(
  id: string,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/system/menu/${encodeURIComponent(id.trim())}`,
    config,
  );
}
