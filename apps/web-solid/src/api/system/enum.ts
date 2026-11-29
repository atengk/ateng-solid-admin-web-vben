import type { OptionItem } from '../types';

import { requestClient } from '../request';

/**
 * 静态枚举只读 API 契约（对齐后端 `SysEnumController`，路径前缀 `/admin/system/enums`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/**
 * 获取后端已注册的全量静态枚举目录与选项映射。
 *
 * @returns 枚举别名到选项列表的映射表
 */
export async function getAllEnumsApi(): Promise<Record<string, OptionItem[]>> {
  const result = await requestClient.get<Record<string, OptionItem[]>>(
    '/admin/system/enums',
  );
  return result && typeof result === 'object' ? result : {};
}

/**
 * 按枚举别名查询单个静态枚举选项列表。
 *
 * @param name lowerCamelCase 枚举别名（如 `commonStatus`、`configType`）
 * @returns 匹配的选项列表；入参空白或无数据时返回空数组
 */
export async function getEnumByNameApi(name: string): Promise<OptionItem[]> {
  const trimmed = name.trim();
  if (!trimmed) {
    return [];
  }
  const list = await requestClient.get<OptionItem[]>(
    `/admin/system/enums/${encodeURIComponent(trimmed)}`,
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 批量查询多个静态枚举选项映射（对齐后端 `@RequestBody List<String>`）。
 *
 * @param names 静态枚举别名集合
 * @returns 枚举别名到选项列表的映射对象
 */
export async function getEnumsBatchApi(
  names: readonly string[],
): Promise<Record<string, OptionItem[]>> {
  const normalized = [
    ...new Set(names.map((item) => item.trim()).filter(Boolean)),
  ];
  if (normalized.length === 0) {
    return {};
  }
  const result = await requestClient.post<Record<string, OptionItem[]>>(
    '/admin/system/enums/batch',
    normalized,
  );
  return result && typeof result === 'object' ? result : {};
}
