import type {
  DictDataOptionVO,
  GenderValue,
  OptionItem,
  SelectOption,
  TagType,
} from '#/api';

import {
  getDictDataByTypeApi,
  getEnumByNameApi,
  getEnumsBatchApi,
} from '#/api';

/**
 * 统一动态字典与静态枚举缓存工具、并发去重与 `tag_type` 语义映射。
 *
 * 约定命名空间正交：静态枚举采用 lowerCamelCase（含大写字母，如 `commonStatus`、`configType`），
 * 动态业务字典采用 snake_case（如 `sys_user_gender`）；切租户与登出时通过 `clearDictCache()` 统一清空并递增代次防污染。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** `antdv-next` Tag 语义色系类型 */
export type AntTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

/** 统一归一化后的字典/枚举选项项 */
export interface DictOptionItem<
  T extends number | string = number | string,
> extends SelectOption<T> {
  /** 可选扩展类名 */
  cssClass?: string;
  /** 是否默认选中项 */
  isDefault?: boolean;
  /** 原始后端记录引用 */
  raw?: DictDataOptionVO | OptionItem;
  /** 映射后的 `antdv-next` Tag 色系 */
  tagColor: AntTagColor;
  /** 归一化后的后端原始标签语义 */
  tagType?: TagType;
}

/** 后端 5 类 `tag_type` 到 `antdv-next` Tag 色系映射真源 */
export const DICT_TAG_COLOR_MAP: Readonly<
  Record<Exclude<TagType, ''>, AntTagColor>
> = {
  danger: 'error',
  info: 'default',
  primary: 'processing',
  success: 'success',
  warning: 'warning',
};

const STATIC_ENUM_TAG_TYPE_FALLBACKS: Readonly<
  Record<string, Readonly<Record<string, TagType>>>
> = {
  commonStatus: {
    '0': 'success',
    '1': 'danger',
  },
  configType: {
    N: 'info',
    Y: 'primary',
  },
};

interface EpochCacheBucket<T> {
  cacheMap: Map<string, T[]>;
  getGlobalEpoch: () => number;
  inFlightMap: Map<string, Promise<T[]>>;
  typeEpochMap: Map<string, number>;
}

const dictCacheMap = new Map<string, DictDataOptionVO[]>();
const inFlightMap = new Map<string, Promise<DictDataOptionVO[]>>();
const typeEpochMap = new Map<string, number>();
let globalEpoch = 0;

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

/**
 * 性别默认兜底选项（仅在字典接口短暂异常或离线降级时使用）。
 */
export const DEFAULT_GENDER_OPTIONS: readonly SelectOption<GenderValue>[] = [
  { label: '男', value: '0' },
  { label: '女', value: '1' },
  { label: '未知', value: '2' },
];

/**
 * 判断编码是否属于静态代码枚举（lowerCamelCase 含大写字母，与 snake_case 动态字典正交）。
 *
 * @param code 字典类型编码或静态枚举别名
 * @returns 若为 lowerCamelCase 静态枚举别名则返回 `true`
 */
export function isStaticEnumCode(code: string): boolean {
  return /[A-Z]/.test(code.trim());
}

/**
 * 归一化后端字典或枚举扩展中的 `tagType` 语义类型，过滤 `'default'`、空白及未知值。
 *
 * @param raw 原始标签样式串
 * @returns 合法的后端标签语义类型；非法或默认值返回 `undefined`
 */
export function normalizeTagType(raw?: null | string): TagType | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'default') {
    return undefined;
  }
  return trimmed in DICT_TAG_COLOR_MAP
    ? (trimmed as Exclude<TagType, ''>)
    : undefined;
}

/**
 * 将后端 5 类 `tag_type`（`primary`/`success`/`warning`/`danger`/`info`）精确映射为 `antdv-next` Tag 色系；
 * 空白或未知值统一兜底为 `'processing'`。
 *
 * @param raw 后端 `tag_type` 原值
 * @returns 对应的 `antdv-next` Tag 色系值
 */
export function mapTagTypeToAntColor(raw?: null | string): AntTagColor {
  const normalized = normalizeTagType(raw);
  if (!normalized) {
    return 'processing';
  }
  return DICT_TAG_COLOR_MAP[normalized] ?? 'processing';
}

function readExtraString(
  extra: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  const val = extra?.[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

/**
 * 将后端静态枚举选项项映射为统一 {@link DictOptionItem} 模型。
 *
 * @param item 后端静态枚举条目
 * @param enumName 所属静态枚举别名
 * @returns 归一化后的字典选项条目
 */
export function mapOptionItemToDictOption(
  item: OptionItem,
  enumName: string,
): DictOptionItem {
  const rawTag =
    readExtraString(item.extra, 'tagType') ??
    readExtraString(item.extra, 'listClass') ??
    STATIC_ENUM_TAG_TYPE_FALLBACKS[enumName]?.[String(item.code)];
  const tagType = normalizeTagType(rawTag);
  const cssClass = readExtraString(item.extra, 'cssClass');
  return {
    cssClass,
    disabled: Boolean(item.disabled),
    label: item.label,
    raw: item,
    tagColor: mapTagTypeToAntColor(tagType),
    tagType,
    value: item.code,
  };
}

function mapDictDataToDictOption(item: DictDataOptionVO): DictOptionItem {
  const tagType = normalizeTagType(item.tagType);
  const cssClass = item.cssClass?.trim() || undefined;
  return {
    cssClass,
    disabled: item.status !== 0,
    isDefault: item.isDefault === 1,
    label: item.dictLabel,
    raw: item,
    tagColor: mapTagTypeToAntColor(tagType),
    tagType,
    value: item.dictValue,
  };
}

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
 * @param enumName 可选静态枚举别名；不传时清空全部枚举缓存
 */
export function clearEnumCache(enumName?: string): void {
  const trimmed = enumName?.trim();
  if (trimmed) {
    enumEpochMap.set(trimmed, (enumEpochMap.get(trimmed) ?? 0) + 1);
    enumCacheMap.delete(trimmed);
    enumInFlightMap.delete(trimmed);
    return;
  }
  globalEnumEpoch += 1;
  enumEpochMap.clear();
  enumCacheMap.clear();
  enumInFlightMap.clear();
}

/**
 * 清除全部或指定类型的字典/枚举内存缓存，并精准递增失效代次以阻断在途旧请求回写污染。
 *
 * @param dictType 可选字典类型或枚举别名；不传时同时清空全部动态字典与静态枚举缓存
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
    return;
  }
  globalEpoch += 1;
  typeEpochMap.clear();
  dictCacheMap.clear();
  inFlightMap.clear();
  clearEnumCache();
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

/**
 * 按目标类型规范化选项值（支持 `'number'` 与 `'string'`，非有限数值安全回退原值）。
 *
 * @param value 原始选项值
 * @param valueType 目标转换类型
 * @returns 转换后的选项值
 */
export function normalizeDictOptionValue(
  value: number | string,
  valueType?: 'number' | 'string',
): number | string {
  if (valueType === 'number') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  }
  if (valueType === 'string') {
    return String(value);
  }
  return value;
}

function toPrimitiveDictKey(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value === '' ? undefined : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
}

/**
 * 在归一化选项集合中按值查找匹配项（兼容 `'0'` 与 `0` 的跨类型等值匹配）。
 *
 * @param items 已加载的字典/枚举选项列表
 * @param value 待查找的选项值
 * @returns 匹配的字典选项；未匹配返回 `undefined`
 */
export function findDictOption<T extends number | string>(
  items: readonly DictOptionItem<T>[],
  value: unknown,
): DictOptionItem<T> | undefined {
  const target = toPrimitiveDictKey(value);
  if (target === undefined) {
    return undefined;
  }
  return items.find((item) => String(item.value) === target);
}

/**
 * 解析字典/枚举值的展示文本；未命中且值为空时返回兜底占位符。
 *
 * @param items 已加载的字典/枚举选项列表
 * @param value 目标字段值
 * @param fallback 值为空时的默认占位文本
 * @returns 匹配标签、原始非空文本或兜底占位符
 */
export function getDictLabel(
  items: readonly DictOptionItem[],
  value: unknown,
  fallback = '--',
): string {
  const matched = findDictOption(items, value);
  if (matched) {
    return matched.label;
  }
  const primitiveKey = toPrimitiveDictKey(value);
  return primitiveKey ?? fallback;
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
