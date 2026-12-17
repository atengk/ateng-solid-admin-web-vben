import type { DictOptionItem } from './dict-format';

import type { DictDataOptionVO, OptionItem } from '#/api';

import {
  getDictDataByTypeApi,
  getEnumByNameApi,
  getEnumsBatchApi,
} from '#/api';

import {
  isStaticEnumCode,
  mapDictDataToDictOption,
  mapOptionItemToDictOption,
} from './dict-format';

export * from './dict-format';

/**
 * 统一动态字典与静态枚举缓存工具、并发去重与精准失效通知。
 *
 * 约定命名空间正交：静态枚举采用 lowerCamelCase（含大写字母，如 `commonStatus`、`configType`），
 * 动态业务字典采用 snake_case（如 `sys_user_gender`）；切租户与登出时通过 `clearDictCache()` 统一清空并递增代次防污染。
 *
 * @author Ateng
 * @since 2026-11-29
 */

interface EpochCacheBucket<T> {
  cacheMap: Map<string, T[]>;
  getGlobalEpoch: () => number;
  inFlightMap: Map<string, Promise<T[]>>;
  typeEpochMap: Map<string, number>;
}

type DictInvalidationListener = (dictType: string) => void;

/** 全量字典/枚举缓存失效广播通配标识 */
export const DICT_INVALIDATION_ALL = '*';

const dictCacheMap = new Map<string, DictDataOptionVO[]>();
const inFlightMap = new Map<string, Promise<DictDataOptionVO[]>>();
const typeEpochMap = new Map<string, number>();
const dictInvalidationListeners = new Set<DictInvalidationListener>();
let globalEpoch = 0;

function notifyDictInvalidation(dictType: string): void {
  for (const listener of [...dictInvalidationListeners]) {
    listener(dictType);
  }
}

/**
 * 订阅指定字典编码精准缓存失效事件（用于同屏消费控件实时刷新），返回取消订阅清理函数。
 *
 * @param listener 接收失效字典编码的监听回调
 * @returns 退订清理函数
 */
export function subscribeDictInvalidation(
  listener: DictInvalidationListener,
): () => void {
  dictInvalidationListeners.add(listener);
  return () => {
    dictInvalidationListeners.delete(listener);
  };
}

const enumCacheMap = new Map<string, OptionItem[]>();
const enumInFlightMap = new Map<string, Promise<OptionItem[]>>();
const enumEpochMap = new Map<string, number>();
let globalEnumEpoch = 0;

const dictCacheBucket: EpochCacheBucket<DictDataOptionVO> = {
  cacheMap: dictCacheMap,
  getGlobalEpoch: () => globalEpoch,
  inFlightMap,
  typeEpochMap,
};

const enumCacheBucket: EpochCacheBucket<OptionItem> = {
  cacheMap: enumCacheMap,
  getGlobalEpoch: () => globalEnumEpoch,
  inFlightMap: enumInFlightMap,
  typeEpochMap: enumEpochMap,
};

async function loadWithEpochCache<T>(
  bucket: EpochCacheBucket<T>,
  rawKey: string,
  fetcher: (normalizedKey: string) => Promise<T[]>,
): Promise<T[]> {
  const normalized = rawKey.trim();
  if (!normalized) {
    return [];
  }

  const cached = bucket.cacheMap.get(normalized);
  if (cached) {
    return [...cached];
  }

  const pending = bucket.inFlightMap.get(normalized);
  if (pending) {
    return await pending;
  }

  const requestGlobalEpoch = bucket.getGlobalEpoch();
  const requestKeyEpoch = bucket.typeEpochMap.get(normalized) ?? 0;
  const task = fetcher(normalized)
    .then((items) => {
      const normalizedItems = Array.isArray(items) ? items : [];
      const sameEpoch =
        bucket.getGlobalEpoch() === requestGlobalEpoch &&
        (bucket.typeEpochMap.get(normalized) ?? 0) === requestKeyEpoch;
      if (sameEpoch) {
        bucket.cacheMap.set(normalized, normalizedItems);
      }
      return [...normalizedItems];
    })
    .finally(() => {
      if (bucket.inFlightMap.get(normalized) === task) {
        bucket.inFlightMap.delete(normalized);
      }
    });

  bucket.inFlightMap.set(normalized, task);
  return await task;
}

/**
 * 清除全部或指定静态枚举内存缓存，并递增失效代次阻断旧在途响应回写。
 *
 * @param enumName 可选静态枚举别名；不传时清空全部枚举缓存并广播全量失效事件
 * @param silentAll 内部联动标志（为 `true` 时由上层统一触发全量广播，避免重复通知）
 */
export function clearEnumCache(enumName?: string, silentAll = false): void {
  const trimmed = enumName?.trim();
  if (trimmed) {
    enumEpochMap.set(trimmed, (enumEpochMap.get(trimmed) ?? 0) + 1);
    enumCacheMap.delete(trimmed);
    enumInFlightMap.delete(trimmed);
    notifyDictInvalidation(trimmed);
    return;
  }
  globalEnumEpoch += 1;
  enumEpochMap.clear();
  enumCacheMap.clear();
  enumInFlightMap.clear();
  if (!silentAll) {
    notifyDictInvalidation(DICT_INVALIDATION_ALL);
  }
}

/**
 * 清除全部或指定类型的字典/枚举内存缓存，并精准递增失效代次以阻断在途旧请求回写污染；
 * 无论指定具体编码还是无参全量清空，均会广播失效通知驱动同屏已挂载消费控件自动重拉刷新。
 *
 * @param dictType 可选字典类型或枚举别名；不传时清空全部字典与枚举缓存并广播 `DICT_INVALIDATION_ALL`
 */
export function clearDictCache(dictType?: string): void {
  const trimmed = dictType?.trim();
  if (trimmed) {
    if (isStaticEnumCode(trimmed)) {
      clearEnumCache(trimmed);
      return;
    }
    typeEpochMap.set(trimmed, (typeEpochMap.get(trimmed) ?? 0) + 1);
    dictCacheMap.delete(trimmed);
    inFlightMap.delete(trimmed);
    notifyDictInvalidation(trimmed);
    return;
  }
  globalEpoch += 1;
  typeEpochMap.clear();
  dictCacheMap.clear();
  inFlightMap.clear();
  clearEnumCache(undefined, true);
  notifyDictInvalidation(DICT_INVALIDATION_ALL);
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
  return await loadWithEpochCache(
    dictCacheBucket,
    dictType,
    getDictDataByTypeApi,
  );
}

/**
 * 按枚举别名拉取并缓存静态枚举选项（支持相同键并发去重与代次防污染）。
 *
 * @param enumName 静态枚举别名
 * @returns 静态枚举选项数组
 */
export async function getEnumOptions(enumName: string): Promise<OptionItem[]> {
  return await loadWithEpochCache(enumCacheBucket, enumName, getEnumByNameApi);
}

/**
 * 批量获取多个静态枚举选项映射；优先命中本地缓存与在途请求，仅合并补查缺失别名。
 *
 * @param enumNames 静态枚举别名集合
 * @returns 枚举别名到选项数组的映射对象
 */
export async function getEnumsBatch(
  enumNames: readonly string[],
): Promise<Record<string, OptionItem[]>> {
  const uniqueNames = [
    ...new Set(enumNames.map((item) => item.trim()).filter(Boolean)),
  ];
  const result: Record<string, OptionItem[]> = {};
  if (uniqueNames.length === 0) {
    return result;
  }

  const pendingNames: Array<{ name: string; task: Promise<OptionItem[]> }> = [];
  const namesToFetch: string[] = [];

  for (const name of uniqueNames) {
    const cached = enumCacheMap.get(name);
    if (cached) {
      result[name] = [...cached];
      continue;
    }
    const pending = enumInFlightMap.get(name);
    if (pending) {
      pendingNames.push({ name, task: pending });
      continue;
    }
    namesToFetch.push(name);
  }

  if (namesToFetch.length > 0) {
    const requestGlobalEpoch = globalEnumEpoch;
    const requestNameEpochs = new Map<string, number>();
    for (const name of namesToFetch) {
      requestNameEpochs.set(name, enumEpochMap.get(name) ?? 0);
    }

    const batchTask = getEnumsBatchApi(namesToFetch);

    for (const name of namesToFetch) {
      const itemTask = batchTask
        .then((batchMap) => {
          const rawList = batchMap[name];
          const normalizedItems = Array.isArray(rawList) ? rawList : [];
          const sameEpoch =
            globalEnumEpoch === requestGlobalEpoch &&
            (enumEpochMap.get(name) ?? 0) === requestNameEpochs.get(name);
          if (sameEpoch) {
            enumCacheMap.set(name, normalizedItems);
          }
          return [...normalizedItems];
        })
        .finally(() => {
          if (enumInFlightMap.get(name) === itemTask) {
            enumInFlightMap.delete(name);
          }
        });
      enumInFlightMap.set(name, itemTask);
      pendingNames.push({ name, task: itemTask });
    }
  }

  const settled = await Promise.all(
    pendingNames.map(async ({ name, task }) => ({
      items: await task,
      name,
    })),
  );
  for (const entry of settled) {
    result[entry.name] = entry.items;
  }

  return result;
}

/**
 * 统一加载并归一化动态字典或静态枚举选项（自动根据编码命名空间分发）。
 *
 * @param code 动态字典类型编码或静态枚举别名
 * @returns 归一化选项列表
 */
export async function loadDictOptions(code: string): Promise<DictOptionItem[]> {
  const normalized = code.trim();
  if (!normalized) {
    return [];
  }
  if (isStaticEnumCode(normalized)) {
    const items = await getEnumOptions(normalized);
    return items.map((item) => mapOptionItemToDictOption(item, normalized));
  }
  const items = await getDictData(normalized);
  return items.map((item) => mapDictDataToDictOption(item));
}

/**
 * 从内存缓存同步读取已加载的字典或枚举归一化选项；未命中缓存时返回空数组。
 *
 * @param code 动态字典类型编码或静态枚举别名
 * @returns 已缓存的归一化选项数组（未命中返回 `[]`）
 */
export function getCachedDictOptions(code: string): DictOptionItem[] {
  const normalized = code.trim();
  if (!normalized) {
    return [];
  }
  if (isStaticEnumCode(normalized)) {
    const cachedEnum = enumCacheMap.get(normalized);
    return cachedEnum
      ? cachedEnum.map((item) => mapOptionItemToDictOption(item, normalized))
      : [];
  }
  const cachedDict = dictCacheMap.get(normalized);
  return cachedDict
    ? cachedDict.map((item) => mapDictDataToDictOption(item))
    : [];
}

/**
 * 并发预热所需字典与静态枚举缓存（静态枚举自动合并批量拉取）；单键失败静默降级以免阻塞主视图加载。
 *
 * @param codes 待预热的字典编码或静态枚举别名集合
 */
export async function preloadDicts(codes: readonly string[]): Promise<void> {
  const uniqueCodes = [
    ...new Set(codes.map((code) => code.trim()).filter(Boolean)),
  ];
  if (uniqueCodes.length === 0) {
    return;
  }

  const enumCodes: string[] = [];
  const dictCodes: string[] = [];
  for (const code of uniqueCodes) {
    if (isStaticEnumCode(code)) {
      enumCodes.push(code);
    } else {
      dictCodes.push(code);
    }
  }

  await Promise.all([
    enumCodes.length > 0
      ? getEnumsBatch(enumCodes).catch(() => ({}))
      : Promise.resolve({}),
    ...dictCodes.map((code) => getDictData(code).catch(() => [])),
  ]);
}
