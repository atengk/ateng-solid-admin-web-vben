<script lang="ts" setup>
import type {
  ScreenThemeCode,
  ScreenWidgetConfig,
  ScreenWidgetMetricResultVO,
  TimeSeriesMetricData,
} from '../api/types';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';

import { IconifyIcon } from '@vben/icons';
import { echarts } from '@vben/plugins/echarts';

import { useResizeObserver } from '@vueuse/core';
import { Tooltip } from 'antdv-next';

import {
  buildWidgetChartOption,
  ensureScreenEChartsThemes,
  extractKpiData,
  extractRankRows,
  formatMetricNumber,
  formatScreenTimestamp,
  normalizeCardType,
} from '../screen-helper';

/**
 * 实时数据大屏标准 6 类可视化卡片渲染器（纯 VBen 生态且零 `gridstack` 依赖）：
 * 支持 KPI 指标卡、折线趋势图、柱状对比图、环形饼图、仪表盘与排行榜，
 * 内置时序滑窗缓冲、ECharts 透明底主题隔离及 CSS Containment 重绘优化。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ScreenWidgetCard' });

const props = withDefaults(
  defineProps<{
    /** 是否处于首帧加载态 */
    loading?: boolean;
    /** 是否处于实时运行/投屏态（启用时序滑窗增量截断） */
    realtime?: boolean;
    /** 卡片当前指标采样或实时推流结果 */
    result?: null | ScreenWidgetMetricResultVO;
    /** 画布当前主题编码 */
    theme?: ScreenThemeCode;
    /** 卡片画布配置节点 */
    widget: ScreenWidgetConfig;
  }>(),
  {
    loading: false,
    realtime: false,
    result: null,
    theme: 'ateng-screen-dark',
  },
);

ensureScreenEChartsThemes();

const chartContainerRef = ref<HTMLElement | null>(null);
const streamCategories = ref<string[]>([]);
const streamSeries = ref<Array<{ data: number[]; name: string }>>([]);
let chartInstance: echarts.ECharts | null = null;
let currentThemeName: ScreenThemeCode = props.theme;
let lastChartSignature = '';

const cardType = computed(() => normalizeCardType(props.widget.data?.cardType));
const visualConfig = computed(() => props.widget.data?.visualConfig ?? {});
const isLightTheme = computed(() => props.theme === 'ateng-light');
const isChartCard = computed(
  () =>
    cardType.value === 'line' ||
    cardType.value === 'bar' ||
    cardType.value === 'pie' ||
    cardType.value === 'gauge',
);
const maxWindowPoints = computed(() =>
  Math.max(5, Math.min(240, visualConfig.value.maxPoints ?? 30)),
);

watch(
  () =>
    [
      props.result,
      props.realtime,
      cardType.value,
      maxWindowPoints.value,
    ] as const,
  ([incoming, realtimeEnabled, type, limit]) => {
    if (!realtimeEnabled || (type !== 'line' && type !== 'bar')) {
      streamCategories.value = [];
      streamSeries.value = [];
      return;
    }
    const rawData = incoming?.data;
    if (!rawData || typeof rawData !== 'object' || !('categories' in rawData)) {
      return;
    }
    const tsData = rawData as TimeSeriesMetricData;
    const incomingCategories = tsData.categories ?? [];
    const incomingSeries = tsData.series ?? [];

    // 后端每次推送完整多点窗口快照时整窗替换（单点增量才追加），避免时间轴回跳及窗口定期截断重置
    if (streamCategories.value.length === 0 || incomingCategories.length > 1) {
      const sliceStart = Math.max(0, incomingCategories.length - limit);
      streamCategories.value = incomingCategories.slice(sliceStart);
      streamSeries.value = incomingSeries.map((item) => ({
        data: (item.values ?? [])
          .slice(sliceStart)
          .map((value) => Number(value) || 0),
        name: item.name,
      }));
      return;
    }

    const nextCategories = [...streamCategories.value];
    const nextSeries = streamSeries.value.map((item) => ({
      data: [...item.data],
      name: item.name,
    }));

    incomingCategories.forEach((cat, idx) => {
      if (nextCategories[nextCategories.length - 1] === cat) {
        return;
      }
      nextCategories.push(cat);
      incomingSeries.forEach((serie, sIdx) => {
        const target = nextSeries[sIdx] ?? { data: [], name: serie.name };
        target.data.push(Number(serie.values?.[idx]) || 0);
        nextSeries[sIdx] = target;
      });
    });

    if (nextCategories.length > limit) {
      const overflow = nextCategories.length - limit;
      nextCategories.splice(0, overflow);
      for (const s of nextSeries) {
        s.data.splice(0, overflow);
      }
    }

    streamCategories.value = nextCategories;
    streamSeries.value = nextSeries;
  },
  { immediate: true },
);

const chartOption = computed(() => {
  if (!isChartCard.value) {
    return null;
  }
  const hasStream =
    props.realtime &&
    (cardType.value === 'line' || cardType.value === 'bar') &&
    streamCategories.value.length > 0;
  return buildWidgetChartOption(
    cardType.value,
    visualConfig.value,
    props.result,
    props.theme,
    hasStream
      ? {
          categories: streamCategories.value,
          series: streamSeries.value,
        }
      : null,
  );
});

const kpiData = computed(() => extractKpiData(props.result));
const kpiFormattedValue = computed(() =>
  formatMetricNumber(kpiData.value?.value, visualConfig.value.decimals),
);
const kpiUnit = computed(
  () => visualConfig.value.unit?.trim() || kpiData.value?.unit?.trim() || '',
);
const kpiTrendDirection = computed<'down' | 'flat' | 'up'>(() => {
  const trend = kpiData.value?.trend?.toLowerCase() ?? '';
  if (trend.includes('up') || trend.includes('rise') || trend === '+') {
    return 'up';
  }
  if (trend.includes('down') || trend.includes('fall') || trend === '-') {
    return 'down';
  }
  const deltaStr = String(kpiData.value?.delta ?? '');
  if (deltaStr.startsWith('+')) {
    return 'up';
  }
  if (deltaStr.startsWith('-')) {
    return 'down';
  }
  return 'flat';
});

const kpiTargetRatio = computed<null | number>(() => {
  if (!kpiData.value?.target) {
    return null;
  }
  const currentVal = Number(kpiData.value.value);
  const targetVal = Number(kpiData.value.target);
  if (
    !Number.isFinite(currentVal) ||
    !Number.isFinite(targetVal) ||
    targetVal <= 0
  ) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round((currentVal / targetVal) * 100)));
});
const kpiAccentColor = computed(
  () =>
    visualConfig.value.accentColor ||
    (isLightTheme.value ? '#0284c7' : '#38bdf8'),
);

const rankRows = computed(() =>
  extractRankRows(props.result, visualConfig.value),
);

const cardShellStyle = computed(() => {
  if (isLightTheme.value) {
    return {
      backgroundColor: 'rgba(255, 255, 255, 0.96)',
      borderColor: 'rgba(15, 23, 42, 0.12)',
      color: '#0f172a',
    };
  }
  return {
    backgroundColor: 'rgba(15, 23, 42, 0.84)',
    borderColor: 'rgba(148, 163, 184, 0.18)',
    color: '#f8fafc',
  };
});

function disposeChart(): void {
  if (chartInstance) {
    chartInstance.dispose();
    chartInstance = null;
  }
  lastChartSignature = '';
}

function renderChart(): void {
  const option = chartOption.value;
  const el = chartContainerRef.value;
  if (!option || !el || props.loading) {
    return;
  }
  let isFreshInstance = false;
  if (!chartInstance || currentThemeName !== props.theme) {
    disposeChart();
    ensureScreenEChartsThemes();
    chartInstance = echarts.init(el, props.theme);
    currentThemeName = props.theme;
    isFreshInstance = true;
  }

  const seriesCount = Array.isArray(option.series) ? option.series.length : 0;
  const signature = `${cardType.value}:${seriesCount}`;
  const isStructuralChange =
    isFreshInstance || signature !== lastChartSignature;
  const useIncrementalMerge = props.realtime && !isStructuralChange;
  lastChartSignature = signature;

  if (useIncrementalMerge) {
    chartInstance.setOption(
      { ...option, animationDuration: 0 },
      { lazyUpdate: true, notMerge: false },
    );
    return;
  }
  chartInstance.setOption(option, { notMerge: true });
}

useResizeObserver(chartContainerRef, () => {
  if (chartInstance && chartContainerRef.value) {
    chartInstance.resize();
  }
});

watch(
  [chartOption, () => props.theme, () => props.loading, isChartCard],
  async () => {
    if (!isChartCard.value || props.loading) {
      disposeChart();
      return;
    }
    await nextTick();
    renderChart();
  },
);

onMounted(() => {
  if (isChartCard.value && !props.loading) {
    renderChart();
  }
});

onBeforeUnmount(() => {
  disposeChart();
});
</script>

<template>
  <article
    :style="cardShellStyle"
    class="screen-widget-card flex h-full w-full flex-col rounded-xl border p-3"
  >
    <header class="mb-2 flex shrink-0 items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <span
          :style="{ backgroundColor: kpiAccentColor }"
          class="inline-block h-3 w-1 shrink-0 rounded-full"
        ></span>
        <h3 class="m-0 truncate text-[13px] leading-tight font-semibold">
          {{ widget.data.title || '未命名卡片' }}
        </h3>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <span
          v-if="result?.sampledAt"
          :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
          :title="result.sampledAt"
          class="font-mono text-[11px] tabular-nums"
        >
          {{ formatScreenTimestamp(result.sampledAt) }}
        </span>
        <Tooltip v-if="result?.errorMsg" :title="result.errorMsg">
          <span class="inline-flex items-center text-amber-400">
            <IconifyIcon class="size-3.5" icon="ep:warning-filled" />
          </span>
        </Tooltip>
      </div>
    </header>

    <div class="min-h-0 flex-1 overflow-hidden">
      <div
        v-if="loading && !result"
        class="flex h-full flex-col justify-between gap-2.5 py-2"
      >
        <div
          :class="isLightTheme ? 'bg-slate-200/80' : 'bg-slate-700/35'"
          class="h-4 w-28 animate-pulse rounded"
        ></div>
        <div
          :class="isLightTheme ? 'bg-slate-100/90' : 'bg-slate-800/45'"
          class="flex-1 animate-pulse rounded-lg"
        ></div>
        <div
          :class="isLightTheme ? 'bg-slate-200/70' : 'bg-slate-700/30'"
          class="h-3 w-20 animate-pulse rounded"
        ></div>
      </div>

      <div
        v-else-if="result?.errorMsg && !result?.data"
        class="flex h-full flex-col items-center justify-center gap-1 text-center text-xs opacity-80"
      >
        <IconifyIcon class="size-5 text-amber-400" icon="ep:warning-filled" />
        <span>{{ result.errorMsg }}</span>
      </div>

      <div
        v-else-if="cardType === 'kpi'"
        class="flex h-full flex-col justify-between py-1"
      >
        <div class="flex items-baseline gap-2">
          <span
            :style="{ color: kpiAccentColor }"
            class="font-mono text-[32px] leading-none font-bold tracking-tight tabular-nums"
          >
            {{ kpiFormattedValue }}
          </span>
          <span
            v-if="kpiUnit"
            :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
            class="text-xs font-medium"
          >
            {{ kpiUnit }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span
            v-if="
              visualConfig.showTrend !== false &&
              kpiData?.delta !== undefined &&
              kpiData?.delta !== null
            "
            :class="
              kpiTrendDirection === 'down'
                ? 'border-rose-500/30 bg-rose-500/15 text-rose-400'
                : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
            "
            class="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
          >
            <IconifyIcon
              v-if="kpiTrendDirection === 'up'"
              class="size-3"
              icon="ep:top"
            />
            <IconifyIcon
              v-else-if="kpiTrendDirection === 'down'"
              class="size-3"
              icon="ep:bottom"
            />
            {{ kpiData.delta }}%
          </span>

          <span
            v-if="visualConfig.showSubtitle !== false && kpiData?.subtitle"
            :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
            class="truncate"
          >
            {{ kpiData.subtitle }}
          </span>
        </div>

        <div v-if="kpiTargetRatio !== null" class="flex flex-col gap-1 pt-1">
          <div
            :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
            class="flex items-center justify-between text-[11px] tabular-nums"
          >
            <span>目标达成</span>
            <span>{{ kpiTargetRatio }}%</span>
          </div>
          <div
            :class="isLightTheme ? 'bg-slate-900/10' : 'bg-slate-400/15'"
            class="h-1.5 w-full overflow-hidden rounded-full"
          >
            <div
              :style="{
                backgroundColor: kpiAccentColor,
                width: `${kpiTargetRatio}%`,
              }"
              class="h-full rounded-full transition-all duration-300"
            ></div>
          </div>
        </div>
      </div>

      <div
        v-else-if="cardType === 'rank'"
        class="flex h-full flex-col justify-center gap-2 overflow-y-auto pr-1"
      >
        <div
          v-if="rankRows.length === 0"
          class="flex h-full items-center justify-center text-xs opacity-65"
        >
          暂无排行数据
        </div>
        <div
          v-for="(row, idx) in rankRows"
          :key="`${row.label}-${idx}`"
          class="flex flex-col gap-1"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex min-w-0 items-center gap-1.5">
              <span
                class="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-[11px] font-bold"
                :class="
                  idx < 3
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'bg-slate-500/20 opacity-75'
                "
              >
                {{ idx + 1 }}
              </span>
              <span class="truncate">{{ row.label }}</span>
            </div>
            <span class="shrink-0 font-mono font-semibold tabular-nums">
              {{ formatMetricNumber(row.value, visualConfig.decimals)
              }}{{ row.unit }}
            </span>
          </div>
          <div
            class="h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20"
          >
            <div
              class="h-full rounded-full transition-all duration-300"
              :style="{
                backgroundColor: kpiAccentColor,
                width: `${row.ratio}%`,
              }"
            ></div>
          </div>
        </div>
      </div>

      <div
        v-else-if="chartOption"
        ref="chartContainerRef"
        class="size-full min-h-[120px]"
      ></div>
    </div>
  </article>
</template>

<style scoped>
.screen-widget-card {
  contain: layout style paint;
  content-visibility: auto;
  transition: border-color 150ms ease;
}
</style>
