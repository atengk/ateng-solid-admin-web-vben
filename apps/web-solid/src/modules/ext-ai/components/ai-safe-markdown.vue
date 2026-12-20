<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { renderSafeMarkdownFragment } from '../ai-helper';

/**
 * 异步安全 Markdown 渲染组件：
 * 动态加载 `markdown-it` + `dompurify`，以 DOM 片段 `replaceChildren` 挂载（零 `v-html` / `innerHTML`），
 * 并将正文 `[N]` 引用编号转为可点击原生按钮，通过事件委托通知父级打开引用溯源抽屉。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiSafeMarkdown' });

const props = withDefaults(
  defineProps<{
    /** 待渲染的 Markdown 原文。 */
    content: string;
    /** 是否将 `[N]` 文本转为可点击引用角标按钮。 */
    enableCitationButtons?: boolean;
    /** 是否处于流式输出态（开启尾部闪烁光标）。 */
    isStreaming?: boolean;
  }>(),
  {
    enableCitationButtons: true,
    isStreaming: false,
  },
);

const emit = defineEmits<{
  citationClick: [index: number];
}>();

const containerRef = ref<HTMLElement | null>(null);
let renderSeq = 0;
let disposed = false;

async function syncRenderedContent(): Promise<void> {
  const host = containerRef.value;
  if (!host || disposed) {
    return;
  }
  const currentSeq = ++renderSeq;
  if (!props.content) {
    host.replaceChildren();
    return;
  }
  try {
    const fragment = await renderSafeMarkdownFragment(
      props.content,
      props.enableCitationButtons,
    );
    if (disposed || currentSeq !== renderSeq || !containerRef.value) {
      return;
    }
    containerRef.value.replaceChildren(fragment);
  } catch {
    if (!disposed && currentSeq === renderSeq && containerRef.value) {
      containerRef.value.textContent = props.content;
    }
  }
}

function handleContainerClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  const button = target?.closest(
    'button[data-citation-index]',
  ) as HTMLButtonElement | null;
  if (!button) {
    return;
  }
  const rawIdx = Number(button.dataset.citationIndex);
  if (Number.isInteger(rawIdx) && rawIdx > 0) {
    emit('citationClick', rawIdx);
  }
}

watch(
  () => [props.content, props.enableCitationButtons] as const,
  () => {
    void syncRenderedContent();
  },
);

onMounted(() => {
  void syncRenderedContent();
});

onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <div
    ref="containerRef"
    class="ai-safe-markdown text-foreground text-sm leading-7 break-words"
    :class="{ 'ai-safe-markdown--streaming': props.isStreaming }"
    @click="handleContainerClick"
  ></div>
</template>

<style scoped>
.ai-safe-markdown :deep(p) {
  margin: 0.45rem 0;
}

.ai-safe-markdown :deep(p:first-child) {
  margin-top: 0;
}

.ai-safe-markdown :deep(p:last-child) {
  margin-bottom: 0;
}

.ai-safe-markdown :deep(h1),
.ai-safe-markdown :deep(h2),
.ai-safe-markdown :deep(h3),
.ai-safe-markdown :deep(h4) {
  margin: 0.85rem 0 0.4rem;
  font-weight: 600;
  line-height: 1.4;
}

.ai-safe-markdown :deep(h1:first-child),
.ai-safe-markdown :deep(h2:first-child),
.ai-safe-markdown :deep(h3:first-child),
.ai-safe-markdown :deep(h4:first-child) {
  margin-top: 0;
}

.ai-safe-markdown :deep(pre) {
  padding: 0.75rem 0.875rem;
  margin: 0.6rem 0;
  overflow-x: auto;
  font-size: 0.8125rem;
  line-height: 1.6;
  background-color: hsl(var(--muted) / 65%);
  border: 1px solid hsl(var(--border));
  border-radius: 0.625rem;
}

.ai-safe-markdown :deep(code) {
  padding: 0.125rem 0.35rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.8125rem;
  background-color: hsl(var(--muted) / 80%);
  border-radius: 0.25rem;
}

.ai-safe-markdown :deep(pre code) {
  padding: 0;
  background-color: transparent;
}

.ai-safe-markdown :deep(ul),
.ai-safe-markdown :deep(ol) {
  padding-left: 1.4rem;
  margin: 0.5rem 0;
}

.ai-safe-markdown :deep(ul) {
  list-style-type: disc;
}

.ai-safe-markdown :deep(ol) {
  list-style-type: decimal;
}

.ai-safe-markdown :deep(li) {
  margin: 0.35rem 0;
}

.ai-safe-markdown :deep(li > p) {
  margin: 0.2rem 0;
}

.ai-safe-markdown :deep(blockquote) {
  padding-left: 0.75rem;
  margin: 0.55rem 0;
  color: hsl(var(--muted-foreground));
  border-left: 3px solid hsl(var(--border));
}

.ai-safe-markdown :deep(table) {
  width: 100%;
  margin: 0.6rem 0;
  font-size: 0.8125rem;
  border-collapse: collapse;
}

.ai-safe-markdown :deep(th),
.ai-safe-markdown :deep(td) {
  padding: 0.4rem 0.625rem;
  border: 1px solid hsl(var(--border));
}

.ai-safe-markdown :deep(th) {
  font-weight: 600;
  background-color: hsl(var(--muted) / 50%);
}

.ai-safe-markdown :deep(a) {
  color: hsl(var(--primary));
  text-decoration: underline;
}

.ai-safe-markdown :deep(.ai-citation-chip) {
  display: inline-flex;
  align-items: center;
  padding: 0 0.25rem;
  margin: 0 0.1rem;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.25;
  color: hsl(var(--primary));
  cursor: pointer;
  background-color: hsl(var(--primary) / 12%);
  border: 1px solid hsl(var(--primary) / 30%);
  border-radius: 0.25rem;
  transition: background-color 0.15s ease;
}

.ai-safe-markdown :deep(.ai-citation-chip:hover) {
  background-color: hsl(var(--primary) / 20%);
}

.ai-safe-markdown--streaming :deep(> p:last-child)::after,
.ai-safe-markdown--streaming :deep(> h1:last-child)::after,
.ai-safe-markdown--streaming :deep(> h2:last-child)::after,
.ai-safe-markdown--streaming :deep(> h3:last-child)::after,
.ai-safe-markdown--streaming :deep(> h4:last-child)::after,
.ai-safe-markdown--streaming :deep(> blockquote:last-child)::after,
.ai-safe-markdown--streaming :deep(> ul:last-child > li:last-child)::after,
.ai-safe-markdown--streaming :deep(> ol:last-child > li:last-child)::after,
.ai-safe-markdown--streaming :deep(> pre:last-child code)::after {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.15em;
  content: '';
  background-color: hsl(var(--primary));
  border-radius: 1px;
  animation: ai-md-cursor-blink 0.9s steps(2, start) infinite;
}

@keyframes ai-md-cursor-blink {
  to {
    opacity: 0;
  }
}
</style>
