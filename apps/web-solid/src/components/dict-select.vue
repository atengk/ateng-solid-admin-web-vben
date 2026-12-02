<script lang="ts" setup>
import type { DictSelectProps } from './types';

import { computed } from 'vue';

import { Select } from 'antdv-next';

import { useDict } from '#/utils';

/**
 * 动态字典下拉选择器：支持 `v-model:value` 双向绑定、并发去重缓存与 `number`/`string` 选项值归一化。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'DictSelect' });

const props = withDefaults(defineProps<DictSelectProps>(), {
  allowClear: true,
  code: '',
  dictType: '',
  disabled: false,
  mode: undefined,
  placeholder: '请选择',
  showSearch: false,
  valueType: undefined,
});

const modelValue = defineModel<
  Array<number | string> | number | string | undefined
>('value');

const resolvedCode = computed(() =>
  (props.dictType || props.code || '').trim(),
);

const { loading, options } = useDict(resolvedCode, {
  valueType: () => props.valueType,
});

function handleUpdateValue(nextValue: unknown): void {
  modelValue.value = nextValue as
    | Array<number | string>
    | number
    | string
    | undefined;
}
</script>

<template>
  <Select
    :allow-clear="props.allowClear"
    :disabled="props.disabled"
    :loading="loading"
    :mode="props.mode"
    :options="options"
    :placeholder="props.placeholder"
    :show-search="props.showSearch"
    :value="modelValue"
    class="w-full"
    option-filter-prop="label"
    @update:value="handleUpdateValue"
  />
</template>
