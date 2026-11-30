import type {
  DictDataOptionVO,
  GenderValue,
  OptionItem,
  SelectOption,
  TagType,
} from '#/api';

/**
 * 动态字典与静态枚举映射常量、标签色系归一化与选项查找格式化工具。
 *
 * @author Ateng
 * @since 2026-11-30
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
  logStatus: {
    '0': 'success',
    '1': 'danger',
  },
  operateType: {
    '0': 'info',
    '1': 'primary',
    '2': 'warning',
    '3': 'danger',
    '4': 'info',
    '5': 'primary',
    '6': 'primary',
    '7': 'success',
    '8': 'info',
    '9': 'success',
    '10': 'danger',
  },
};

/** 性别默认兜底选项（仅在字典接口短暂异常或离线降级时使用） */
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

/**
 * 将动态字典明细模型转换为统一 {@link DictOptionItem} 结构。
 *
 * @param item 后端动态字典明细条目
 * @returns 归一化后的字典选项条目
 */
export function mapDictDataToDictOption(
  item: DictDataOptionVO,
): DictOptionItem {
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
