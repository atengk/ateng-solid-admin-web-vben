<script lang="ts" setup>
import type { CSSProperties } from 'vue';

import type { ScreenScaleMode } from '../api/types';

import { computed, onActivated, onMounted, ref, watch } from 'vue';

import { useEventListener, useResizeObserver } from '@vueuse/core';

import { computeScaleBoxMetrics } from '../screen-helper';

/**
 * 大屏自适应等比缩放舞台容器（1:1 复刻自研端 `AtengScaleBox` 缩放公式：`fit` / `width` / `fill`）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ScreenScaleBox' });

const props = withDefaults(
  defineProps<{
    /** 画布背景填充色 */
    background?: string;
    /** 是否禁用缩放（按自然宽度滚动展开） */
    disabled?: boolean;
    /** 基准设计高度 */
    height?: number;
    /** 最大缩放比例限制 */
    maxScale?: number;
    /** 最小缩放比例限制 */
    minScale?: number;
    /** 缩放模式：fit 等比居中 / width 宽度铺满 / fill 双向拉伸 */
    mode?: ScreenScaleMode;
    /** 基准设计宽度 */
    width?: number;
  }>(),
  {
    background: 'transparent',
    disabled: false,
    height: 1080,
    maxScale: undefined,
    minScale: undefined,
    mode: 'fit',
    width: 1920,
  },
);

const emit = defineEmits<{
  scaleChange: [
    payload: {
      containerHeight: number;
      containerWidth: number;
      scale: number;
      scaleX: number;
      scaleY: number;
    },
  ];
}>();

const viewportRef = ref<HTMLElement | null>(null);
const stageRef = ref<HTMLElement | null>(null);
const containerWidth = ref<number>(0);
const containerHeight = ref<number>(0);
const measuredStageHeight = ref<number>(0);

const designWidth = computed(() =>
  Math.max(1, Number.isFinite(props.width) ? props.width : 1920),
);
const designHeight = computed(() =>
  Math.max(1, Number.isFinite(props.height) ? props.height : 1080),
);

const metrics = computed(() =>
  computeScaleBoxMetrics({
    containerHeight: containerHeight.value,
    containerWidth: containerWidth.value,
    disabled: props.disabled,
    height: designHeight.value,
    maxScale: props.maxScale,
    minScale: props.minScale,
    mode: props.mode,
    width: designWidth.value,
  }),
);

function refreshMeasure(): void {
  if (viewportRef.value) {
    containerWidth.value = Math.max(
      0,
      Math.round(viewportRef.value.clientWidth),
    );
    containerHeight.value = Math.max(
      0,
      Math.round(viewportRef.value.clientHeight),
    );
  }
  if (stageRef.value && props.mode === 'width') {
    measuredStageHeight.value = Math.max(
      designHeight.value,
      stageRef.value.scrollHeight,
    );
  }
}

useResizeObserver(viewportRef, (entries) => {
  const entry = entries[0];
  if (entry) {
    containerWidth.value = Math.max(0, Math.round(entry.contentRect.width));
    containerHeight.value = Math.max(0, Math.round(entry.contentRect.height));
  } else {
    refreshMeasure();
  }
});

useResizeObserver(stageRef, (entries) => {
  const entry = entries[0];
  if (entry && props.mode === 'width') {
    measuredStageHeight.value = Math.max(
      designHeight.value,
      Math.round(entry.contentRect.height),
    );
  }
});

if (typeof window !== 'undefined') {
  useEventListener(window, 'resize', refreshMeasure);
}

onMounted(() => {
  refreshMeasure();
});

onActivated(() => {
  refreshMeasure();
});

watch(
  [metrics, containerWidth, containerHeight],
  ([nextMetrics, nextW, nextH]) => {
    emit('scaleChange', {
      containerHeight: nextH,
      containerWidth: nextW,
      scale: nextMetrics.scale,
      scaleX: nextMetrics.scaleX,
      scaleY: nextMetrics.scaleY,
    });
  },
);

const viewportStyle = computed<CSSProperties>(() => ({
  background: props.background,
  boxSizing: 'border-box',
  height: props.disabled ? 'auto' : '100%',
  overflowX: 'hidden',
  overflowY: props.mode === 'width' && !props.disabled ? 'auto' : 'hidden',
  position: 'relative',
  width: '100%',
}));

const spacerStyle = computed<CSSProperties>(() => {
  if (props.disabled) {
    return { height: 'auto', position: 'relative', width: '100%' };
  }
  if (props.mode === 'width') {
    const contentH = Math.max(designHeight.value, measuredStageHeight.value);
    return {
      height: `${Math.round(contentH * metrics.value.scaleY)}px`,
      position: 'relative',
      width: '100%',
    };
  }
  return { height: '100%', position: 'relative', width: '100%' };
});

const stageStyle = computed<CSSProperties>(() => {
  if (props.disabled) {
    return {
      boxSizing: 'border-box',
      height: 'auto',
      position: 'relative',
      width: '100%',
    };
  }
  const { offsetX, offsetY, scaleX, scaleY } = metrics.value;
  return {
    boxSizing: 'border-box',
    height: props.mode === 'width' ? 'auto' : `${designHeight.value}px`,
    left: '0px',
    minHeight: props.mode === 'width' ? `${designHeight.value}px` : undefined,
    position: 'absolute',
    top: '0px',
    transform: `translate(${offsetX}px, ${offsetY}px) scale(${scaleX}, ${scaleY})`,
    transformOrigin: '0 0',
    width: `${designWidth.value}px`,
  };
});

defineExpose({
  containerHeight,
  containerWidth,
  metrics,
  refresh: refreshMeasure,
});
</script>

<template>
  <div ref="viewportRef" :style="viewportStyle" class="vben-scale-box">
    <div :style="spacerStyle" class="vben-scale-box__spacer">
      <div ref="stageRef" :style="stageStyle" class="vben-scale-box__stage">
        <slot
          :container-height="containerHeight"
          :container-width="containerWidth"
          :refresh="refreshMeasure"
          :scale="metrics.scale"
          :scale-x="metrics.scaleX"
          :scale-y="metrics.scaleY"
        ></slot>
      </div>
    </div>
  </div>
</template>
