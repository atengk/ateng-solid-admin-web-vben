<script lang="ts" setup>
import type { WorkflowTaskHistoryVO } from '../api/types';

import { Tag } from 'antdv-next';

import { resolveActionMeta } from '../workflow-helper';

/**
 * 不可变审批流转历史时间轴组件。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowHistoryTimeline' });

const props = withDefaults(
  defineProps<{
    histories?: readonly WorkflowTaskHistoryVO[];
  }>(),
  {
    histories: () => [],
  },
);
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="wf-history-timeline">
    <div
      v-if="props.histories.length === 0"
      class="text-muted-foreground py-8 text-center text-xs"
    >
      暂无审批流转记录
    </div>

    <ol v-else class="relative m-0 flex list-none flex-col gap-3 p-0 pl-4">
      <div
        aria-hidden="true"
        class="bg-border absolute top-2 bottom-2 left-1.5 w-px"
      ></div>
      <li
        v-for="item in props.histories"
        :key="item.id"
        class="border-border bg-card relative rounded-md border px-3 py-2.5 text-xs"
      >
        <span
          aria-hidden="true"
          class="bg-primary ring-background absolute top-3.5 -left-[13px] size-2.5 rounded-full ring-2"
        ></span>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <Tag :color="resolveActionMeta(item.actionType).color">
              {{ item.actionLabel || resolveActionMeta(item.actionType).label }}
            </Tag>
            <span class="text-foreground font-medium">
              {{ item.nodeName || item.nodeId || '流程节点' }}
            </span>
          </div>
          <span class="text-muted-foreground tabular-nums">
            {{ item.operateTime || '--' }}
          </span>
        </div>

        <div
          class="text-muted-foreground mt-1.5 flex flex-wrap gap-x-3 gap-y-1"
        >
          <span>
            操作人：<strong class="text-foreground font-medium">{{
              item.operatorName ||
              (item.operatorId ? `#${item.operatorId}` : '系统')
            }}</strong>
          </span>
          <span v-if="item.targetUserName">
            目标人：{{ item.targetUserName }}
          </span>
          <span v-if="item.targetNodeId">
            目标节点：{{ item.targetNodeId }}
          </span>
        </div>

        <div
          v-if="item.comment"
          class="bg-muted/40 text-foreground mt-1.5 rounded px-2 py-1"
        >
          {{ item.comment }}
        </div>
      </li>
    </ol>
  </div>
</template>
