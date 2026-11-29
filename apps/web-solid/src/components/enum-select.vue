<script lang="ts" setup>
import type { EnumSelectProps } from './types';

import { Select } from 'antdv-next';

import { useEnum } from '#/utils';

/**
 * 静态代码枚举下拉选择器：直接对接 `/admin/system/enums/{name}` 缓存链路并支持值类型转换。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'EnumSelect' });

const props = withDefaults(defineProps<EnumSelectProps>(), {
  allowClear: true,
  disabled: false,
  mode: undefined,
  placeholder: '请选择',
  showSearch: false,
  valueType: undefined,
});

const modelValue = defineModel<
  Array<number | string> | number | string | undefined
>('value');

const { loading, options } = useEnum(() => props.enumName, {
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
