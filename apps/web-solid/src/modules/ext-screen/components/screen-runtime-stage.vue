<script lang="ts" setup>
import type { ScreenSchema, ScreenWidgetMetricResultVO } from '../api/types';
import type { ScreenLiveConnectionState } from '../composables/use-screen-live-stream';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Empty } from 'antdv-next';

import { formatScreenTimestamp } from '../screen-helper';
import ScreenReadonlyGrid from './screen-readonly-grid.vue';
import ScreenScaleBox from './screen-scale-box.vue';
import ScreenWidgetCard from './screen-widget-card.vue';

/**
 * 大屏零 gridstack 全屏运行态舞台组件（基于像素级同构 `ScreenScaleBox` 与 `ScreenReadonlyGrid`）。
 * 按画布主题显式隔离明暗 `color-scheme` 与前背景色，提供实时状态徽标与全屏切换控制。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ScreenRuntimeStage' });

const props = withDefaults(
  defineProps<{
    /** 实时传输连接状态 */
    connectionState: ScreenLiveConnectionState;
    /** 最近一次数据更新时间 */
    lastUpdatedAt?: string;
    /** 各卡片最新指标数据字典（键为 `widget.id`） */
    metricsMap: Readonly<Record<string, ScreenWidgetMetricResultVO>>;
    /** 运行视角标签（如“草稿实时预览” / “公开投屏”） */
    modeBadge?: string;
    /** 标准化后的画布 `Schema v1` */
    schema: ScreenSchema;
    /** 大屏名称 */
    screenName: string;
    /** 是否展示手动刷新与浏览器全屏按钮 */
    showControls?: boolean;
    /** 首帧数据是否仍在加载中 */
    snapshotLoading?: boolean;
  }>(),
  {
    lastUpdatedAt: '',
    modeBadge: '',
    showControls: true,
    snapshotLoading: false,
  },
);

const emit = defineEmits<{
  refresh: [];
}>();

const stageRootRef = ref<HTMLElement | null>(null);

const canvas = computed(() => props.schema.canvas);
const isLightTheme = computed(() => canvas.value.theme === 'ateng-light');

const layoutItems = computed(() =>
  props.schema.widgets.map((widget) => ({ ...widget })),
);

const statusBadgeMeta = computed(() => {
  switch (props.connectionState) {
    case 'connecting': {
      return { label: '正在建连...', tone: 'connecting' };
    }
    case 'live': {
      return { label: 'WS 实时推流', tone: 'live' };
    }
    case 'polling': {
      return { label: '轮询刷新中', tone: 'polling' };
    }
    case 'reconnecting': {
      return { label: '重连降级轮询', tone: 'warn' };
    }
    case 'stopped':
    case 'unavailable': {
      return { label: '连接已停止', tone: 'stopped' };
    }
    default: {
      return { label: '就绪', tone: 'connecting' };
    }
  }
});

async function toggleNativeFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !stageRootRef.value) {
    return;
  }
  try {
    await (document.fullscreenElement
      ? document.exitFullscreen()
      : stageRootRef.value.requestFullscreen());
  } catch {
    // 无手势或浏览器限制全屏时静默降级
  }
}
</script>

<template>
  <div
    ref="stageRootRef"
    :style="{
      backgroundColor: canvas.backgroundColor,
      color: isLightTheme ? '#0f172a' : '#f8fafc',
      colorScheme: isLightTheme ? 'light' : 'dark',
    }"
    class="screen-runtime-stage relative flex h-screen w-screen flex-col overflow-hidden"
    data-testid="screen-runtime-stage"
  >
    <ScreenScaleBox
      :background="canvas.backgroundColor"
      data-testid="screen-runtime-scale-box"
      :height="canvas.height"
      :mode="canvas.scaleMode"
      :width="canvas.width"
    >
      <div class="box-border flex size-full flex-col px-5 py-4">
        <header
          v-if="canvas.showHeader"
          :style="
            isLightTheme
              ? {
                  backgroundColor: 'rgba(255, 255, 255, 0.92)',
                  borderColor: 'rgba(15, 23, 42, 0.1)',
                }
              : {
                  backgroundColor: 'rgba(15, 23, 42, 0.8)',
                  borderColor: 'rgba(148, 163, 184, 0.18)',
                }
          "
          class="mb-3 flex shrink-0 items-center justify-between gap-4 rounded-xl border px-5 py-3 backdrop-blur-md"
        >
          <div class="flex min-w-0 flex-col gap-0.5">
            <div class="flex items-center gap-2.5">
              <h1 class="m-0 truncate text-xl font-bold tracking-tight">
                {{ screenName }}
              </h1>
              <span
                v-if="modeBadge"
                class="shrink-0 rounded bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-400"
              >
                {{ modeBadge }}
              </span>
            </div>
            <p
              v-if="canvas.subtitle"
              :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
              class="m-0 truncate text-xs"
            >
              {{ canvas.subtitle }}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-3">
            <span
              v-if="lastUpdatedAt"
              :class="isLightTheme ? 'text-slate-500' : 'text-slate-400'"
              :title="lastUpdatedAt"
              class="font-mono text-xs tabular-nums"
            >
              更新于 {{ formatScreenTimestamp(lastUpdatedAt) }}
            </span>

            <span
              :class="`is-${statusBadgeMeta.tone}`"
              class="status-pill inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
              data-testid="screen-ws-status-badge"
            >
              <span class="status-dot size-1.5 rounded-full"></span>
              {{ statusBadgeMeta.label }}
            </span>

            <div
              v-if="showControls"
              :class="{ 'is-dark-stage': !isLightTheme }"
              class="screen-stage-actions flex items-center gap-1.5"
            >
              <slot name="actions"></slot>

              <Button
                aria-label="立即刷新指标快照"
                size="small"
                title="立即刷新指标快照"
                @click="emit('refresh')"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:refresh" />
                </template>
              </Button>
              <Button
                aria-label="切换浏览器全屏"
                size="small"
                title="切换浏览器全屏"
                @click="toggleNativeFullscreen"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:full-screen" />
                </template>
              </Button>
            </div>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-y-auto">
          <ScreenReadonlyGrid
            align-mode="gridstack"
            :cell-height="canvas.rowHeight"
            :column="canvas.columns"
            :gap="canvas.gap"
            :layout="layoutItems"
          >
            <template #default="{ item }">
              <div
                :data-testid="`screen-runtime-widget-${item.id}`"
                class="size-full"
              >
                <ScreenWidgetCard
                  :loading="snapshotLoading"
                  :realtime="true"
                  :result="metricsMap[String(item.id)]"
                  :theme="canvas.theme"
                  :widget="item"
                />
              </div>
            </template>

            <template #empty>
              <div
                class="flex h-full min-h-[360px] items-center justify-center"
              >
                <Empty description="当前大屏尚未编排任何指标卡片" />
              </div>
            </template>
          </ScreenReadonlyGrid>
        </div>
      </div>
    </ScreenScaleBox>
  </div>
</template>

<style scoped>
.status-pill.is-live {
  color: #34d399;
  background-color: rgb(16 185 129 / 14%);
  border-color: rgb(16 185 129 / 35%);
}

.status-pill.is-live .status-dot {
  background-color: #10b981;
}

.status-pill.is-polling,
.status-pill.is-connecting {
  color: #38bdf8;
  background-color: rgb(56 189 248 / 14%);
  border-color: rgb(56 189 248 / 35%);
}

.status-pill.is-polling .status-dot,
.status-pill.is-connecting .status-dot {
  background-color: #38bdf8;
}

.status-pill.is-warn {
  color: #fbbf24;
  background-color: rgb(245 158 11 / 14%);
  border-color: rgb(245 158 11 / 35%);
}

.status-pill.is-warn .status-dot {
  background-color: #f59e0b;
}

.status-pill.is-stopped {
  color: #fb7185;
  background-color: rgb(244 63 94 / 14%);
  border-color: rgb(244 63 94 / 35%);
}

.status-pill.is-stopped .status-dot {
  background-color: #f43f5e;
}

.screen-stage-actions.is-dark-stage :deep(.ant-btn) {
  color: #cbd5e1;
  background-color: rgb(30 41 59 / 72%);
  border-color: rgb(148 163 184 / 25%);
}

.screen-stage-actions.is-dark-stage :deep(.ant-btn:hover),
.screen-stage-actions.is-dark-stage :deep(.ant-btn:focus-visible) {
  color: #38bdf8;
  background-color: rgb(56 189 248 / 14%);
  border-color: rgb(56 189 248 / 45%);
}
</style>
