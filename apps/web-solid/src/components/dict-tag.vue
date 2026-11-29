<script lang="ts" setup>
import type { DictTagProps } from './types';

import { computed } from 'vue';

import { Tag } from 'antdv-next';

import { useDict } from '#/utils';

/**
 * 统一字典/枚举状态标签组件：按 `tag_type` 五色语义自动渲染 `antdv-next` Tag，空值输出兜底占位符。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'DictTag' });

const props = withDefaults(defineProps<DictTagProps>(), {
  fallback: '--',
  value: undefined,
});

const { findItem } = useDict(() => props.code);

const matched = computed(() => findItem(props.value));
const hasRawValue = computed(
  () => props.value !== null && props.value !== undefined && props.value !== '',
);
</script>

<template>
  <Tag
    v-if="matched"
    :class="matched.cssClass"
    :color="matched.tagColor"
    data-testid="dict-tag"
  >
    {{ matched.label }}
  </Tag>
  <span
    v-else-if="hasRawValue"
    class="text-xs text-muted-foreground"
    data-testid="dict-tag-raw"
  >
    {{ String(props.value) }}
  </span>
  <span
    v-else
    class="text-xs text-muted-foreground"
    data-testid="dict-tag-empty"
  >
    {{ props.fallback }}
  </span>
</template>
