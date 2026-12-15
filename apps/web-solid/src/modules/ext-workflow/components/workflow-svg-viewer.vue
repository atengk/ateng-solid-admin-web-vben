<script lang="ts" setup>
import type {
  ProcessGraph,
  WorkflowTaskHistoryVO,
  WorkflowTaskVO,
} from '../api/types';
import type {
  SvgNodeRenderItem,
  WorkflowSvgStatus,
} from '../workflow-svg-layout';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Popover, Tag } from 'antdv-next';

import {
  resolveActionMeta,
  resolveNodeTypeLabel,
  resolveSignTypeLabel,
} from '../workflow-helper';
import { buildWorkflowSvgLayout } from '../workflow-svg-layout';

/**
 * 纯原生 `<svg>` 流程图运行态渲染器（零第三方图库依赖）：
 * 支持鼠标拖拽平移与滚轮缩放、五态着色（当前节点带减少动效兼容脉冲）、
 * 优先还原 `pointsList` 折线锚点，点击或键盘触发节点弹出审计浮层。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowSvgViewer' });

const props = withDefaults(
  defineProps<{
    graph?: null | ProcessGraph;
    height?: string;
    histories?: readonly WorkflowTaskHistoryVO[];
    nodeStatusMap?: null | Record<string, string>;
    pendingTasks?: readonly WorkflowTaskVO[];
  }>(),
  {
    graph: undefined,
    height: '380px',
    histories: () => [],
    nodeStatusMap: undefined,
    pendingTasks: () => [],
  },
);

const STATUS_STYLE_MAP: Readonly<
  Record<
    WorkflowSvgStatus,
    { badge: string; border: string; fill: string; label: string; text: string }
  >
> = {
  completed: {
    badge: '#16a34a',
    border: '#22c55e',
    fill: '#f0fdf4',
    label: '已完成',
    text: '#14532d',
  },
  current: {
    badge: '#2563eb',
    border: '#3b82f6',
    fill: '#eff6ff',
    label: '审批中',
    text: '#1e3a8a',
  },
  pending: {
    badge: '#94a3b8',
    border: '#cbd5e1',
    fill: '#ffffff',
    label: '待到达',
    text: '#334155',
  },
  rejected: {
    badge: '#dc2626',
    border: '#ef4444',
    fill: '#fef2f2',
    label: '已驳回/退回',
    text: '#7f1d1d',
  },
  terminated: {
    badge: '#64748b',
    border: '#94a3b8',
    fill: '#f1f5f9',
    label: '已终止/撤回',
    text: '#334155',
  },
};

const layout = computed(() =>
  buildWorkflowSvgLayout(
    props.graph,
    props.nodeStatusMap,
    props.histories,
    props.pendingTasks,
  ),
);

const zoom = ref(1);
const panX = ref(0);
const panY = ref(0);
const isDragging = ref(false);
let dragStartX = 0;
let dragStartY = 0;
let dragOriginPanX = 0;
let dragOriginPanY = 0;

const selectedNodeId = ref<null | string>(null);
const popoverOpen = ref(false);
const popoverAnchor = ref({ left: 16, top: 16 });
const stageRef = ref<HTMLElement | null>(null);

const selectedNode = computed<null | SvgNodeRenderItem>(() => {
  if (!selectedNodeId.value) {
    return null;
  }
  return (
    layout.value.nodes.find((item) => item.nodeId === selectedNodeId.value) ??
    null
  );
});

const zoomPercent = computed(() => Math.round(zoom.value * 100));

function clampZoom(next: number): number {
  return Math.max(0.35, Math.min(2.2, Number(next.toFixed(2))));
}

function handleZoomIn(): void {
  zoom.value = clampZoom(zoom.value + 0.15);
}

function handleZoomOut(): void {
  zoom.value = clampZoom(zoom.value - 0.15);
}

function handleResetView(): void {
  zoom.value = 1;
  panX.value = 0;
  panY.value = 0;
}

function handleWheel(event: WheelEvent): void {
  const delta = event.deltaY < 0 ? 0.1 : -0.1;
  zoom.value = clampZoom(zoom.value + delta);
}

function handlePointerDown(event: PointerEvent): void {
  const target = event.target as HTMLElement | null;
  if (target?.closest('[data-wf-node-id]')) {
    return;
  }
  isDragging.value = true;
  dragStartX = event.clientX;
  dragStartY = event.clientY;
  dragOriginPanX = panX.value;
  dragOriginPanY = panY.value;
  (event.currentTarget as HTMLElement | null)?.setPointerCapture?.(
    event.pointerId,
  );
}

function handlePointerMove(event: PointerEvent): void {
  if (!isDragging.value) {
    return;
  }
  panX.value = dragOriginPanX + (event.clientX - dragStartX);
  panY.value = dragOriginPanY + (event.clientY - dragStartY);
}

function handlePointerUp(): void {
  isDragging.value = false;
}

function handleNodeActivate(node: SvgNodeRenderItem, event: Event): void {
  event.stopPropagation();
  const stageRect = stageRef.value?.getBoundingClientRect();
  const currentTarget = event.currentTarget as null | SVGGElement;
  const nodeRect = currentTarget?.getBoundingClientRect();
  if (stageRect && nodeRect) {
    popoverAnchor.value = {
      left: Math.max(
        16,
        Math.min(
          stageRect.width - 16,
          nodeRect.left - stageRect.left + nodeRect.width / 2,
        ),
      ),
      top: Math.max(
        16,
        Math.min(stageRect.height - 16, nodeRect.top - stageRect.top),
      ),
    };
  }
  selectedNodeId.value = node.nodeId;
  popoverOpen.value = true;
}

function getDiamondPoints(node: SvgNodeRenderItem): string {
  const cx = node.centerX;
  const cy = node.centerY;
  const rx = node.width / 2;
  const ry = node.height / 2;
  return `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`;
}

function getSvgStatusTagColor(
  status: WorkflowSvgStatus,
): 'default' | 'error' | 'processing' | 'success' {
  switch (status) {
    case 'completed': {
      return 'success';
    }
    case 'current': {
      return 'processing';
    }
    case 'rejected': {
      return 'error';
    }
    default: {
      return 'default';
    }
  }
}

function truncateText(text: string, maxLen = 11): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}
</script>

<template>
  <div
    class="border-border bg-card flex w-full flex-col overflow-hidden rounded-md border"
    data-testid="wf-svg-viewer"
  >
    <div
      class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
    >
      <div class="flex flex-wrap items-center gap-3 text-[11px]">
        <span
          v-for="(meta, key) in STATUS_STYLE_MAP"
          :key="key"
          class="text-muted-foreground inline-flex items-center gap-1"
        >
          <span
            class="inline-block size-2 rounded-full"
            :style="{ backgroundColor: meta.badge }"
          ></span>
          {{ meta.label }}
        </span>
      </div>

      <div class="flex items-center gap-1">
        <Button
          aria-label="缩小流程图"
          size="small"
          type="text"
          @click="handleZoomOut"
        >
          <IconifyIcon class="size-3.5" icon="ep:zoom-out" />
        </Button>
        <span
          class="text-muted-foreground min-w-[40px] text-center text-xs tabular-nums"
        >
          {{ zoomPercent }}%
        </span>
        <Button
          aria-label="放大流程图"
          size="small"
          type="text"
          @click="handleZoomIn"
        >
          <IconifyIcon class="size-3.5" icon="ep:zoom-in" />
        </Button>
        <Button
          aria-label="复位流程图视图"
          size="small"
          type="text"
          @click="handleResetView"
        >
          <IconifyIcon class="size-3.5" icon="ep:refresh" />
        </Button>
      </div>
    </div>

    <div
      ref="stageRef"
      class="wf-svg-stage relative w-full overflow-hidden select-none"
      :class="isDragging ? 'cursor-grabbing' : 'cursor-grab'"
      :style="{ height: props.height }"
      @pointercancel="handlePointerUp"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @wheel.prevent="handleWheel"
    >
      <div
        v-if="layout.nodes.length === 0"
        class="text-muted-foreground flex h-full items-center justify-center text-xs"
      >
        暂无可预览的流程拓扑节点
      </div>

      <div
        v-else
        class="flex h-full w-full items-center justify-center transition-transform duration-75"
        :style="{
          transform: `translate(${panX}px, ${panY}px) scale(${zoom})`,
          transformOrigin: 'center center',
        }"
      >
        <svg
          class="max-h-full max-w-full"
          data-testid="wf-svg-canvas"
          role="img"
          :viewBox="layout.viewBox"
        >
          <title>审批流程图运行态</title>
          <defs>
            <marker
              id="wf-arrow-pending"
              markerHeight="8"
              markerWidth="8"
              orient="auto"
              refX="7"
              refY="4"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="#94a3b8" />
            </marker>
            <marker
              id="wf-arrow-completed"
              markerHeight="8"
              markerWidth="8"
              orient="auto"
              refX="7"
              refY="4"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="#22c55e" />
            </marker>
          </defs>

          <!-- 连线层 -->
          <g v-for="edge in layout.edges" :key="edge.edgeId">
            <polyline
              :data-edge-id="edge.edgeId"
              :data-fallback-routing="
                edge.usedFallbackRouting ? 'true' : 'false'
              "
              fill="none"
              :marker-end="
                edge.status === 'completed'
                  ? 'url(#wf-arrow-completed)'
                  : 'url(#wf-arrow-pending)'
              "
              :points="edge.pointsAttr"
              :stroke="edge.status === 'completed' ? '#22c55e' : '#94a3b8'"
              :stroke-dasharray="edge.isDefault ? '5 4' : undefined"
              :stroke-width="edge.status === 'completed' ? 2.4 : 1.6"
            />
            <g v-if="edge.label">
              <rect
                fill="#ffffff"
                height="18"
                opacity="0.92"
                rx="4"
                :width="Math.max(36, edge.label.length * 12 + 12)"
                :x="edge.labelX - Math.max(36, edge.label.length * 12 + 12) / 2"
                :y="edge.labelY - 11"
              />
              <text
                dominant-baseline="middle"
                fill="#475569"
                font-size="11"
                text-anchor="middle"
                :x="edge.labelX"
                :y="edge.labelY - 2"
              >
                {{ edge.label }}
              </text>
            </g>
          </g>

          <!-- 节点层 -->
          <g
            v-for="node in layout.nodes"
            :key="node.nodeId"
            class="wf-svg-node cursor-pointer outline-none"
            :data-node-status="node.status"
            :data-wf-node-id="node.nodeId"
            role="button"
            tabindex="0"
            @click="handleNodeActivate(node, $event)"
            @keydown.enter.prevent="handleNodeActivate(node, $event)"
            @keydown.space.prevent="handleNodeActivate(node, $event)"
          >
            <!-- 当前节点呼吸高亮环 -->
            <rect
              v-if="
                node.status === 'current' &&
                node.nodeType !== 'EXCLUSIVE_GATEWAY' &&
                node.nodeType !== 'PARALLEL_GATEWAY'
              "
              class="wf-node-pulse"
              fill="none"
              :height="node.height + 10"
              :rx="
                node.nodeType === 'START' || node.nodeType === 'END'
                  ? (node.height + 10) / 2
                  : 12
              "
              stroke="#3b82f6"
              stroke-width="2"
              :width="node.width + 10"
              :x="node.x - 5"
              :y="node.y - 5"
            />

            <!-- 开始 / 结束胶囊节点 -->
            <template
              v-if="node.nodeType === 'START' || node.nodeType === 'END'"
            >
              <rect
                :fill="STATUS_STYLE_MAP[node.status].fill"
                :height="node.height"
                :rx="node.height / 2"
                :stroke="STATUS_STYLE_MAP[node.status].border"
                :stroke-width="node.status === 'current' ? 2.4 : 1.8"
                :width="node.width"
                :x="node.x"
                :y="node.y"
              />
              <text
                dominant-baseline="middle"
                :fill="STATUS_STYLE_MAP[node.status].text"
                font-size="13"
                font-weight="600"
                text-anchor="middle"
                :x="node.centerX"
                :y="node.centerY"
              >
                {{ truncateText(node.nodeName, 9) }}
              </text>
            </template>

            <!-- 排他 / 并行菱形网关节点 -->
            <template
              v-else-if="
                node.nodeType === 'EXCLUSIVE_GATEWAY' ||
                node.nodeType === 'PARALLEL_GATEWAY'
              "
            >
              <polygon
                :fill="STATUS_STYLE_MAP[node.status].fill"
                :points="getDiamondPoints(node)"
                :stroke="STATUS_STYLE_MAP[node.status].border"
                stroke-width="1.8"
              />
              <text
                dominant-baseline="middle"
                :fill="STATUS_STYLE_MAP[node.status].text"
                font-size="18"
                font-weight="700"
                text-anchor="middle"
                :x="node.centerX"
                :y="node.centerY - 5"
              >
                {{ node.nodeType === 'PARALLEL_GATEWAY' ? '+' : '×' }}
              </text>
              <text
                dominant-baseline="middle"
                fill="#475569"
                font-size="11"
                text-anchor="middle"
                :x="node.centerX"
                :y="node.centerY + 14"
              >
                {{ truncateText(node.nodeName, 8) }}
              </text>
            </template>

            <!-- 审批 / 抄送 / 服务卡片节点 -->
            <template v-else>
              <rect
                :fill="STATUS_STYLE_MAP[node.status].fill"
                :height="node.height"
                rx="8"
                :stroke="STATUS_STYLE_MAP[node.status].border"
                :stroke-width="node.status === 'current' ? 2.4 : 1.6"
                :width="node.width"
                :x="node.x"
                :y="node.y"
              />
              <rect
                :fill="STATUS_STYLE_MAP[node.status].badge"
                height="6"
                rx="3"
                :width="node.width - 16"
                :x="node.x + 8"
                :y="node.y + 6"
              />
              <text
                dominant-baseline="middle"
                :fill="STATUS_STYLE_MAP[node.status].text"
                font-size="13"
                font-weight="600"
                text-anchor="middle"
                :x="node.centerX"
                :y="node.y + 34"
              >
                {{ truncateText(node.nodeName, 11) }}
              </text>
              <text
                dominant-baseline="middle"
                fill="#64748b"
                font-size="11"
                text-anchor="middle"
                :x="node.centerX"
                :y="node.y + 53"
              >
                {{ resolveNodeTypeLabel(node.nodeType) }}
                <template
                  v-if="node.nodeType === 'USER_TASK' && node.node.signType"
                >
                  · {{ resolveSignTypeLabel(node.node.signType) }}
                </template>
              </text>
            </template>

            <!-- 离职/停用待办人警告红点 -->
            <circle
              v-if="node.hasInactiveAssignee"
              cx="0"
              cy="0"
              fill="#dc2626"
              r="7"
              stroke="#ffffff"
              stroke-width="2"
              :transform="`translate(${node.x + node.width - 6}, ${node.y + 6})`"
            />
          </g>
        </svg>
      </div>

      <!-- 节点详情审计 Popover 锚点 -->
      <Popover
        v-model:open="popoverOpen"
        :arrow="false"
        placement="top"
        trigger="click"
      >
        <div
          class="pointer-events-none absolute size-1"
          :style="{
            left: `${popoverAnchor.left}px`,
            top: `${popoverAnchor.top}px`,
          }"
        ></div>
        <template #title>
          <div class="flex items-center justify-between gap-2 pr-1">
            <span class="font-medium">{{
              selectedNode?.nodeName || '节点详情'
            }}</span>
            <Tag
              v-if="selectedNode"
              :color="getSvgStatusTagColor(selectedNode.status)"
            >
              {{ STATUS_STYLE_MAP[selectedNode.status].label }}
            </Tag>
          </div>
        </template>
        <template #content>
          <div
            v-if="selectedNode"
            class="flex max-h-72 w-72 flex-col gap-2 overflow-y-auto text-xs"
            data-testid="wf-svg-node-popover"
          >
            <div class="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1">
              <span>
                类型：{{ resolveNodeTypeLabel(selectedNode.nodeType) }}
              </span>
              <span v-if="selectedNode.nodeType === 'USER_TASK'">
                模式：{{ resolveSignTypeLabel(selectedNode.node.signType) }}
              </span>
            </div>

            <div
              v-if="selectedNode.pendingTasks.length > 0"
              class="border-border flex flex-col gap-1 border-t pt-2"
            >
              <div class="text-foreground font-medium">当前待办处理人</div>
              <div
                v-for="task in selectedNode.pendingTasks"
                :key="task.id"
                class="flex items-center justify-between gap-2"
              >
                <span>{{ task.assigneeName || `#${task.assigneeId}` }}</span>
                <Tag v-if="task.assigneeInactive" color="error">
                  已停用/离职
                </Tag>
                <Tag v-else color="processing">待处理</Tag>
              </div>
            </div>

            <div
              v-if="selectedNode.auditRecords.length > 0"
              class="border-border flex flex-col gap-1.5 border-t pt-2"
            >
              <div class="text-foreground font-medium">审批流转记录</div>
              <div
                v-for="record in selectedNode.auditRecords"
                :key="record.id"
                class="bg-muted/40 rounded px-2 py-1.5"
              >
                <div class="flex items-center justify-between gap-2">
                  <Tag :color="resolveActionMeta(record.actionType).color">
                    {{
                      record.actionLabel ||
                      resolveActionMeta(record.actionType).label
                    }}
                  </Tag>
                  <span class="text-muted-foreground tabular-nums">
                    {{ record.operateTime || '--' }}
                  </span>
                </div>
                <div class="mt-1">
                  {{ record.operatorName || '系统' }}
                  <span
                    v-if="record.targetUserName"
                    class="text-muted-foreground"
                  >
                    → {{ record.targetUserName }}
                  </span>
                </div>
                <div v-if="record.comment" class="text-muted-foreground mt-0.5">
                  意见：{{ record.comment }}
                </div>
              </div>
            </div>

            <div
              v-else-if="selectedNode.pendingTasks.length === 0"
              class="text-muted-foreground border-border border-t pt-2"
            >
              暂无该节点的历史流转记录。
            </div>
          </div>
        </template>
      </Popover>
    </div>
  </div>
</template>

<style scoped>
.wf-svg-stage {
  background-image: radial-gradient(
    circle,
    rgb(148 163 184 / 22%) 1px,
    transparent 1px
  );
  background-size: 16px 16px;
}

.wf-svg-node:focus-visible {
  filter: drop-shadow(0 0 6px rgb(37 99 235 / 60%));
}

.wf-node-pulse {
  transform-origin: center;
  transform-box: fill-box;
  animation: wf-pulse 1.8s ease-in-out infinite;
}

@keyframes wf-pulse {
  0%,
  100% {
    opacity: 0.9;
    stroke-width: 2;
  }

  50% {
    opacity: 0.35;
    stroke-width: 4;
  }
}

@media (prefers-reduced-motion: reduce) {
  .wf-node-pulse {
    opacity: 0.85;
    animation: none;
  }
}
</style>
