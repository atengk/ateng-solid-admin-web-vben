import type { DictDataOptionVO, GenderValue, SelectOption } from '#/api';

import { getDictDataByTypeApi } from '#/api';

/**
 * 轻量动态字典内存缓存工具：支持并发相同键去重与切租户/登出 epoch 级防污染失效。
 *
 * @author Ateng
 * @since 2026-11-29
 */

const dictCacheMap = new Map<string, DictDataOptionVO[]>();
const inFlightMap = new Map<string, Promise<DictDataOptionVO[]>>();
const typeEpochMap = new Map<string, number>();
let globalEpoch = 0;

/**
 * 性别默认兜底选项（仅在字典接口短暂异常或离线降级时使用）。
 */
export const DEFAULT_GENDER_OPTIONS: readonly SelectOption<GenderValue>[] = [
  { label: '男', value: '0' },
  { label: '女', value: '1' },
  { label: '未知', value: '2' },
];

/**
 * 清除全部或指定类型的字典内存缓存，并精准递增失效代次以阻断在途旧请求回写污染。
 *
 * @param dictType 可选字典类型编码；不传时清空全量缓存
 */
export function clearDictCache(dictType?: string): void {
  const trimmed = dictType?.trim();
  if (trimmed) {
    typeEpochMap.set(trimmed, (typeEpochMap.get(trimmed) ?? 0) + 1);
    dictCacheMap.delete(trimmed);
    inFlightMap.delete(trimmed);
    return;
  }
  globalEpoch += 1;
  typeEpochMap.clear();
  dictCacheMap.clear();
  inFlightMap.clear();
}

/**
 * 按字典类型拉取并缓存启用中的动态字典明细（相同类型并发请求自动合并）。
 *
 * @param dictType 字典类型编码
 * @returns 启用中的字典明细列表
 */
export async function getDictData(
  dictType: string,
): Promise<DictDataOptionVO[]> {
  const normalized = dictType.trim();
  if (!normalized) {
    return [];
  }

  const cached = dictCacheMap.get(normalized);
  if (cached) {
    return [...cached];
  }

  const pending = inFlightMap.get(normalized);
  if (pending) {
    return await pending;
  }

  const requestGlobalEpoch = globalEpoch;
  const requestTypeEpoch = typeEpochMap.get(normalized) ?? 0;
  const task = getDictDataByTypeApi(normalized)
    .then((items) => {
      const normalizedItems = Array.isArray(items) ? items : [];
      const sameEpoch =
        globalEpoch === requestGlobalEpoch &&
        (typeEpochMap.get(normalized) ?? 0) === requestTypeEpoch;
      if (sameEpoch) {
        dictCacheMap.set(normalized, normalizedItems);
      }
      return [...normalizedItems];
    })
    .finally(() => {
      if (inFlightMap.get(normalized) === task) {
        inFlightMap.delete(normalized);
      }
    });

  inFlightMap.set(normalized, task);
  return await task;
}

/**
 * 将后端动态字典明细转换为通用表单选择项。
 *
 * @param items 字典明细列表
 * @returns 通用 `{ label, value }` 选项数组
 */
export function toDictSelectOptions(
  items: readonly DictDataOptionVO[],
): SelectOption<string>[] {
  return items.map((item) => ({
    label: item.dictLabel,
    value: item.dictValue,
  }));
}
