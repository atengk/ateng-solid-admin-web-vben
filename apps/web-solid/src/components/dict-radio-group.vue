<script lang="ts" setup>
import type { DictRadioGroupProps } from './types';

import { computed } from 'vue';

import { Radio, RadioButton, RadioGroup } from 'antdv-next';

import { useDict } from '#/utils';

/**
 * 动态字典与静态枚举单选框组：支持 `v-model:value` 绑定与 `number`/`string` 选项值归一化。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'DictRadioGroup' });

const props = withDefaults(defineProps<DictRadioGroupProps>(), {
  code: '',
  dictType: '',
  disabled: false,
  optionType: 'default',
  valueType: undefined,
});

const modelValue = defineModel<number | string | undefined>('value');

const resolvedCode = computed(() =>
  (props.dictType || props.code || '').trim(),
);

const { options } = useDict(resolvedCode, {
  valueType: () => props.valueType,
});

function handleUpdateValue(nextValue: unknown): void {
  modelValue.value = nextValue as number | string | undefined;
}
</script>

<template>
  <RadioGroup
    :disabled="props.disabled"
    :option-type="props.optionType"
    :value="modelValue"
    @update:value="handleUpdateValue"
  >
    <template v-if="props.optionType === 'button'">
      <RadioButton
        v-for="item in options"
        :key="String(item.value)"
        :disabled="item.disabled"
        :value="item.value"
      >
        {{ item.label }}
      </RadioButton>
    </template>
    <template v-else>
      <Radio
        v-for="item in options"
        :key="String(item.value)"
        :disabled="item.disabled"
        :value="item.value"
      >
        {{ item.label }}
      </Radio>
    </template>
  </RadioGroup>
</template>
