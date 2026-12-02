import type { AdminRequestConfig } from '../request';
import type { CommonStatus, PageQuery, PageResult } from '../types';

import { formatBatchPathIds, requestClient } from '../request';
import { createPageResult } from '../types';

/**
 * 租户管理域强类型 API 契约（对齐后端 `SysTenantController`，路径前缀 `/admin/system/tenant`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 顶栏租户切换器可选租户模型 */
export interface TenantOptionVO {
  /** 租户主键（64 位雪花 ID 字符串） */
  id: string;
  /** 租户唯一业务编码 */
  tenantCode: string;
  /** 租户名称 */
  tenantName: string;
  /** 租户状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 租户授权到期时间（为空表示永久有效） */
  expireTime?: null | string;
}

/** 租户分页检索参数（`GET /admin/system/tenant/page`） */
export interface TenantQuery extends PageQuery {
  /** 关联租户套餐主键 */
  packageId?: string;
  /** 租户状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 租户唯一业务编码模糊匹配 */
  tenantCode?: string;
  /** 租户名称模糊匹配 */
  tenantName?: string;
}

/** 租户分页与详情视图对象 */
export interface TenantVO {
  /** 账号配额上限（`-1` 表示不限制，`>= 1` 表示限制数量） */
  accountCount: number;
  /** 创建时间 */
  createTime: string;
  /** 授权过期时间（为空表示永久有效） */
  expireTime?: null | string;
  /** 当前是否已过期 */
  expired?: boolean | null;
  /** 租户主键（平台默认租户为 `'0'`） */
  id: string;
  /** 所绑定套餐当前是否处于停用状态 */
  packageDisabled?: boolean | null;
  /** 关联租户套餐主键（平台默认租户为 `null`） */
  packageId?: null | string;
  /** 关联租户套餐名称 */
  packageName?: null | string;
  /** 是否平台内置默认租户 */
  platformDefault?: boolean | null;
  /** 备注说明 */
  remark?: null | string;
  /** 租户启停状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 租户唯一业务编码（平台默认租户为 `'000000'`） */
  tenantCode: string;
  /** 租户名称 */
  tenantName: string;
  /** 当前已使用有效账号数量 */
  usedAccountCount: number;
}

/** 新增租户及 4 步原子初始化请求载荷（`POST /admin/system/tenant`） */
export interface TenantCreateRequest {
  /** 账号配额上限（`-1` 表示不限，`>= 1` 表示最大有效用户数） */
  accountCount: number;
  /** 默认租户管理员初始密码（须满足全站强口令策略） */
  adminPassword: string;
  /** 默认租户管理员登录账号（2~30 位字母、数字或下划线） */
  adminUsername: string;
  /** 租户过期时间（`yyyy-MM-dd HH:mm:ss`，为空表示永久有效） */
  expireTime?: null | string;
  /** 关联正常启用套餐主键 */
  packageId: string;
  /** 备注说明 */
  remark?: null | string;
  /** 初始状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 租户唯一业务编码（4~32 位字母/数字/下划线/短横线，禁填 `000000`） */
  tenantCode: string;
  /** 租户名称（2~50 字符） */
  tenantName: string;
}

/** 编辑租户请求载荷（`PUT /admin/system/tenant`；`0` 号租户仅传 `id`、`tenantName`、`remark`） */
export interface TenantUpdateRequest {
  /** 账号配额上限（`-1` 表示不限，`>= 1` 表示限制数量） */
  accountCount?: null | number;
  /** 租户过期时间（为空表示永久有效） */
  expireTime?: null | string;
  /** 租户主键 */
  id: string;
  /** 关联租户套餐主键（非 `0` 号租户必填） */
  packageId?: null | string;
  /** 备注说明 */
  remark?: null | string;
  /** 租户状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** 租户编码（只读校验字段） */
  tenantCode?: string;
  /** 租户名称（2~50 字符） */
  tenantName: string;
}

/** 新建租户初始化完成后返回的一次性登录凭据指引视图（`CreateTenantVO`） */
export interface CreateTenantVO {
  /** 初始化完成的默认租户管理员账号 */
  adminUsername: string;
  /** 租户登录业务编码 */
  tenantCode: string;
  /** 新建租户雪花主键 */
  tenantId: string;
  /** 租户名称 */
  tenantName: string;
}

function normalizeTenantVO(item: TenantVO): TenantVO {
  return {
    ...item,
    packageId:
      item.packageId === null || item.packageId === undefined
        ? null
        : item.packageId,
    usedAccountCount: item.usedAccountCount ?? 0,
  };
}

/**
 * 分页查询平台纳管的全部 SaaS 租户列表。
 *
 * @param params 分页与筛选参数
 * @returns 空安全租户分页结果
 */
export async function getTenantPageApi(
  params?: TenantQuery,
): Promise<PageResult<TenantVO>> {
  const page = await requestClient.get<PageResult<TenantVO>>(
    '/admin/system/tenant/page',
    { params },
  );
  return createPageResult(
    (page?.records ?? []).map((item) => normalizeTenantVO(item)),
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 拉取平台超管可供切换的正常未过期租户列表；无数据时保底返回空数组。
 *
 * @returns 可选活跃租户列表
 */
export async function getTenantOptionsApi(): Promise<TenantOptionVO[]> {
  const list = await requestClient.get<TenantOptionVO[]>(
    '/admin/system/tenant/options',
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 按主键查询租户详情（包含 `0` 号平台默认租户）。
 *
 * @param id 租户主键
 * @returns 租户详情视图
 */
export async function getTenantDetailApi(id: string): Promise<TenantVO> {
  const detail = await requestClient.get<TenantVO>(
    `/admin/system/tenant/${encodeURIComponent(id.trim())}`,
  );
  return normalizeTenantVO(detail);
}

/**
 * 新增租户并执行 4 步原子初始化（租户、顶级部门、`tenant_admin` 角色与默认管理员）。
 *
 * @param data 新增租户请求载荷
 * @param config 可选请求配置
 * @returns 新建租户登录指引凭据视图
 */
export async function createTenantApi(
  data: TenantCreateRequest,
  config?: AdminRequestConfig,
): Promise<CreateTenantVO> {
  return await requestClient.post<CreateTenantVO>(
    '/admin/system/tenant',
    data,
    config,
  );
}

/**
 * 修改租户基础信息或变更关联套餐（`0` 号平台默认租户仅允许修改名称与备注）。
 *
 * @param data 编辑租户请求载荷
 * @param config 可选请求配置
 */
export async function updateTenantApi(
  data: TenantUpdateRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/tenant', data, config);
}

/**
 * 切换租户启停状态（`0` 号租户受 `102003` 保护；停用后强退该租户全员在线会话）。
 *
 * @param id 租户主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateTenantStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/tenant/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 批量逻辑删除业务租户并强退全员在线会话（含 `0` 号租户时后端抛出 `102003` 拦截）。
 *
 * @param ids 单个、逗号分隔或数组形式的租户主键集合
 * @param config 可选请求配置
 */
export async function deleteTenantsApi(
  ids: readonly string[] | string,
  config?: AdminRequestConfig,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/system/tenant/${pathIds}`,
    config,
  );
}
