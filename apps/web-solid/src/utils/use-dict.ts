import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue';

import type { AntTagColor, DictOptionItem } from './dict';

import type { SelectOption } from '#/api';

import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue';

import {
  DICT_INVALIDATION_ALL,
  findDictOption,
  getDictLabel,
  getEnumOptions,
  loadDictOptions,
  mapOptionItemToDictOption,
  normalizeDictOptionValue,
  subscribeDictInvalidation,
} from './dict';

/**
 * 响应式字典与静态枚举组合式函数（`useDict` / `useEnum`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 响应式字典/枚举 Hook 配置项 */
export interface UseDictOptions {
  /** 是否在初始化时立即拉取数据（默认 `true`） */
  immediate?: boolean;
  /** 选项值归一化目标类型（`'number'` | `'string'`） */
  valueType?: MaybeRefOrGetter<'number' | 'string' | undefined>;
}

/** 响应式字典/枚举 Hook 返回契约 */
export interface UseDictReturn {
  /** 按原始或数字值查找匹配的完整字典项 */
  findItem: (value: unknown) => DictOptionItem | undefined;
  /** 解析指定值对应的展示标签，空值回退 `fallback` */
  getLabel: (value: unknown, fallback?: string) => string;
  /** 解析指定值对应的 `antdv-next` Tag 语义色系 */
  getTagColor: (value: unknown) => AntTagColor;
  /** 归一化后的响应式字典/枚举全量项 */
  items: ComputedRef<DictOptionItem[]>;
  /** 当前是否处于加载状态 */
  loading: Readonly<Ref<boolean>>;
  /** 适配 `Select` / `RadioGroup` 的标准选项数组 */
  options: ComputedRef<SelectOption[]>;
  /** 主动重新拉取字典/枚举数据 */
  refresh: () => Promise<DictOptionItem[]>;
}

function createReactiveDictState(
  loader: (code: string) => Promise<DictOptionItem[]>,
  codeSource: MaybeRefOrGetter<string>,
  options: UseDictOptions & { subscribeInvalidation?: boolean } = {},
): UseDictReturn {
  const rawItems = shallowRef<DictOptionItem[]>([]);
  const loading = ref(false);
  let loadSeq = 0;

  const items = computed<DictOptionItem[]>(() => {
    const targetValueType = toValue(options.valueType);
    return rawItems.value.map((item) => ({
      ...item,
      value: normalizeDictOptionValue(item.value, targetValueType),
    }));
  });

  const selectOptions = computed<SelectOption[]>(() =>
    items.value.map((item) => ({
      disabled: item.disabled,
      label: item.label,
      value: item.value,
    })),
  );

  async function refresh(): Promise<DictOptionItem[]> {
    loadSeq += 1;
    const currentSeq = loadSeq;
    const code = toValue(codeSource).trim();
    if (!code) {
      rawItems.value = [];
      loading.value = false;
      return [];
    }

    loading.value = true;
    try {
      const loaded = await loader(code);
      if (currentSeq === loadSeq) {
        rawItems.value = loaded;
      }
      return currentSeq === loadSeq ? items.value : [];
    } catch {
      if (currentSeq === loadSeq) {
        rawItems.value = [];
      }
      return [];
    } finally {
      if (currentSeq === loadSeq) {
        loading.value = false;
      }
    }
  }

  watch(
    () => toValue(codeSource).trim(),
    (nextCode, prevCode) => {
      if (prevCode !== undefined && nextCode !== prevCode) {
        rawItems.value = [];
      }
      void refresh();
    },
    { immediate: options.immediate !== false },
  );

  const findItem = (value: unknown): DictOptionItem | undefined =>
    findDictOption(items.value, value);

  const getLabel = (value: unknown, fallback = '--'): string =>
    getDictLabel(items.value, value, fallback);

  const getTagColor = (value: unknown): AntTagColor =>
    findDictOption(items.value, value)?.tagColor ?? 'processing';

  if (options.subscribeInvalidation && getCurrentScope()) {
    const unsubscribe = subscribeDictInvalidation((invalidatedCode) => {
      const currentCode = toValue(codeSource).trim();
      if (
        currentCode &&
        (invalidatedCode === DICT_INVALIDATION_ALL ||
          currentCode === invalidatedCode)
      ) {
        void refresh();
      }
    });
    onScopeDispose(unsubscribe);
  }

  return {
    findItem,
    getLabel,
    getTagColor,
    items,
    loading,
    options: selectOptions,
    refresh,
  };
}

/**
 * 响应式消费动态字典或静态枚举（自动按命名空间加载、缓存并支持 Tag 色系与标签查找）。
 *
 * @param code 动态字典类型编码（snake_case）或静态枚举别名（lowerCamelCase），支持响应式引用
 * @param options 可选配置（延迟加载与值类型归一化）
 * @returns 响应式字典选项集合与查找助手
 */
export function useDict(
  code: MaybeRefOrGetter<string>,
  options?: UseDictOptions,
): UseDictReturn {
  return createReactiveDictState(loadDictOptions, code, {
    ...options,
    subscribeInvalidation: true,
  });
}

/**
 * 响应式显式消费后端静态枚举（直接走 `/admin/system/enums/{name}` 缓存链路）。
 *
 * @param enumName 静态枚举别名（如 `commonStatus`、`configType`）
 * @param options 可选配置（延迟加载与值类型归一化）
 * @returns 响应式静态枚举选项集合与查找助手
 */
export function useEnum(
  enumName: MaybeRefOrGetter<string>,
  options?: UseDictOptions,
): UseDictReturn {
  return createReactiveDictState(
    async (name) => {
      const list = await getEnumOptions(name);
      return list.map((item) => mapOptionItemToDictOption(item, name));
    },
    enumName,
    {
      ...options,
      subscribeInvalidation: true,
    },
  );
}
