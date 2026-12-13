<script lang="ts" setup>
import { onBeforeUnmount, ref } from 'vue';

/**
 * 服务端异常全局提示内容组件（VBen 端）：
 * 对齐原生端交互规范，以等宽徽章分离展示 TraceId，并提供带“已复制”反馈的复制按钮与关闭入口。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'TraceErrorToast' });

const props = defineProps<{
  /** 对用户展示的友好异常提示文案 */
  message: string;
  /** 手动关闭当前全局提示的回调 */
  onClose?: () => void;
  /** 服务端响应携带的链路追踪标识 */
  traceId: string;
}>();

const COPY_FEEDBACK_MS = 1800;

const copied = ref(false);
let resetTimer: ReturnType<typeof setTimeout> | undefined;

function clearResetTimer(): void {
  if (resetTimer !== undefined) {
    clearTimeout(resetTimer);
    resetTimer = undefined;
  }
}

function writeClipboardFallback(text: string): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', 'true');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

async function handleCopyTraceId(): Promise<void> {
  let success: boolean;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(props.traceId);
      success = true;
    } catch {
      success = writeClipboardFallback(props.traceId);
    }
  } else {
    success = writeClipboardFallback(props.traceId);
  }

  if (!success) {
    return;
  }
  copied.value = true;
  clearResetTimer();
  resetTimer = setTimeout(() => {
    copied.value = false;
    resetTimer = undefined;
  }, COPY_FEEDBACK_MS);
}

onBeforeUnmount(() => {
  clearResetTimer();
});
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-2 text-[13px] leading-5">
    <span class="text-foreground font-medium">{{ props.message }}</span>
    <span
      class="border-border bg-muted/70 text-foreground inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-xs select-all"
    >
      <span class="text-muted-foreground select-none">TraceId</span>
      <span>{{ props.traceId }}</span>
    </span>
    <button
      class="inline-flex cursor-pointer items-center rounded border px-2 py-0.5 text-xs font-medium transition-colors"
      :class="
        copied
          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          : 'border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive hover:text-white'
      "
      data-testid="trace-error-copy-btn"
      type="button"
      @click.stop="handleCopyTraceId"
    >
      {{ copied ? '已复制' : '复制 TraceId' }}
    </button>
    <button
      v-if="props.onClose"
      aria-label="关闭提示"
      class="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex size-5 cursor-pointer items-center justify-center rounded text-sm leading-none transition-colors"
      data-testid="trace-error-close-btn"
      type="button"
      @click.stop="props.onClose()"
    >
      ×
    </button>
  </span>
</template>
