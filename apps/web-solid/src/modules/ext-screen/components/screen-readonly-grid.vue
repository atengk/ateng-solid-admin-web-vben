<script lang="ts" setup>
import type { ScreenWidgetConfig } from '../api/types';

import { computed } from 'vue';

import {
  computeReadonlyGridContainerStyle,
  computeReadonlyGridItemStyle,
  FIXED_GRID_COLUMNS,
  sanitizeReadonlyLayout,
} from '../screen-helper';

/**
 * 大屏零 gridstack 像素级同构 CSS Grid 只读渲染器：
 * 严格复刻自研端 `AtengGridReadonlyRenderer` `alignMode: 'gridstack'` 几何公式（`margin = gap / 2`、`24` 列）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ScreenReadonlyGrid' });

const props = withDefaults(
  defineProps<{
    /** 对齐模式：`gridstack` 与编排态严格同构，缺省为 `gridstack` */
    alignMode?: 'css-grid' | 'gridstack';
    /** 基准单元行高（px） */
    cellHeight?: number;
    /** 网格总列数（缺省 24 列） */
    column?: number;
    /** 兼容列数别名 */
    columns?: number;
    /** 网格间距（px） */
    gap?: number;
    /** 编排卡片数组 */
    layout?: ScreenWidgetConfig[];
    /** 网格外边距（px，优先级高于 gap，匹配 margin = gap / 2） */
    margin?: number;
    /** 行高别名 */
    rowHeight?: number;
    /** 是否启用越界/冲突自动寻空清洗 */
    sanitize?: boolean;
  }>(),
  {
    alignMode: 'gridstack',
    cellHeight: undefined,
    column: FIXED_GRID_COLUMNS,
    columns: undefined,
    gap: undefined,
    layout: () => [],
    margin: undefined,
    rowHeight: undefined,
    sanitize: true,
  },
);

const effectiveColumns = computed(() =>
  Math.max(1, Math.floor(props.column ?? props.columns ?? FIXED_GRID_COLUMNS)),
);

const resolvedLayout = computed<ScreenWidgetConfig[]>(() => {
  const source = Array.isArray(props.layout) ? props.layout : [];
  if (source.length === 0) {
    return [];
  }
  if (props.sanitize) {
    return sanitizeReadonlyLayout(source, effectiveColumns.value);
  }
  return source;
});

const containerStyle = computed(() =>
  computeReadonlyGridContainerStyle({
    alignMode: props.alignMode,
    cellHeight: props.cellHeight,
    column: effectiveColumns.value,
    gap: props.gap,
    margin: props.margin,
    rowHeight: props.rowHeight,
  }),
);
</script>

<template>
  <div :style="containerStyle" class="vben-screen-readonly-grid">
    <slot v-if="resolvedLayout.length === 0" name="empty"></slot>
    <template v-else>
      <div
        v-for="(item, index) in resolvedLayout"
        :key="item.id"
        :data-grid-id="String(item.id)"
        :style="computeReadonlyGridItemStyle(item)"
        class="vben-screen-readonly-grid__item"
      >
        <slot :index="index" :item="item"></slot>
      </div>
    </template>
  </div>
</template>
