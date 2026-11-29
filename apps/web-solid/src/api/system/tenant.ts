import type { CommonStatus } from '../types';

import { requestClient } from '../request';

/**
 * 租户域只读下拉选项 API（对齐后端 `SysTenantController#options`，路径前缀 `/admin/system/tenant`）。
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
