<script lang="ts" setup>
import type { AiCitationVO } from '../api/types';

import { Drawer, Tag } from 'antdv-next';

/**
 * 智能对话 RAG 引用溯源详情抽屉：
 * 展示命中的知识库、文档名称、切片 ID、相关性得分与原始切片正文摘录。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiCitationDrawer' });

defineProps<{
  /** 当前选中的引用溯源项。 */
  citation: AiCitationVO | null;
  /** 抽屉显隐状态。 */
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();
</script>

<template>
  <Drawer
    :open="open"
    :width="480"
    title="引用切片来源"
    @close="emit('update:open', false)"
  >
    <div
      v-if="citation"
      class="flex flex-col gap-4"
      data-testid="ai-citation-drawer-body"
    >
      <div class="flex flex-wrap items-center gap-2">
        <Tag color="processing">[{{ citation.index }}]</Tag>
        <span class="text-foreground text-sm font-medium">{{
          citation.docName || `文档 #${citation.docId}`
        }}</span>
        <Tag v-if="typeof citation.score === 'number'" color="success">
          相关度 {{ citation.score.toFixed(3) }}
        </Tag>
      </div>

      <dl
        class="border-border bg-muted/40 text-muted-foreground grid grid-cols-1 gap-1.5 rounded-md border p-3 text-xs"
      >
        <div v-if="citation.kbName" class="flex justify-between gap-2">
          <dt>知识库</dt>
          <dd class="text-foreground m-0 font-medium">{{ citation.kbName }}</dd>
        </div>
        <div class="flex justify-between gap-2">
          <dt>知识库 ID</dt>
          <dd class="text-foreground m-0 font-mono tabular-nums">
            {{ citation.kbId }}
          </dd>
        </div>
        <div class="flex justify-between gap-2">
          <dt>文档 ID</dt>
          <dd class="text-foreground m-0 font-mono tabular-nums">
            {{ citation.docId }}
          </dd>
        </div>
        <div class="flex justify-between gap-2">
          <dt>切片 ID</dt>
          <dd class="text-foreground m-0 font-mono tabular-nums">
            {{ citation.chunkId }}
          </dd>
        </div>
      </dl>

      <div class="flex flex-col gap-1.5">
        <div class="text-muted-foreground text-xs font-medium">切片摘录</div>
        <div
          class="border-border bg-card text-foreground rounded-md border p-3 text-sm leading-relaxed whitespace-pre-wrap"
        >
          {{ citation.snippet }}
        </div>
      </div>
    </div>
  </Drawer>
</template>
