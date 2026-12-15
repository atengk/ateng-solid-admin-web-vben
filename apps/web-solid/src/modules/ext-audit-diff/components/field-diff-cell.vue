<script lang="ts" setup>
import type { FieldDiffChip } from '../audit-diff-helper';

import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Tag } from 'antdv-next';

import {
  formatDiffCollapsedPreview,
  isLongDiffDisplayText,
} from '../audit-diff-helper';

/**
 * 零外部自研组件库原生结构化字段 Diff 单元格渲染器：
 * - 受保护/脱敏项渲染 `ep:lock` 锁盾标识并物理禁用复制按钮；
 * - 集合变更项渲染 `+ 项` / `- 项` 标签组，超出上限折叠为 `+N 项` 展开按钮；
 * - 超长文本按阈值截断并提供内联切换或弹窗全文对照入口；
 * - 普通字段提供复制按钮与短时复制成功反馈。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'FieldDiffCell' });

const props = withDefaults(
  defineProps<{
    chips?: readonly string[];
    collapseLength?: number;
    collapseLines?: number;
    copyable?: boolean;
    copyText?: string;
    displayText?: string;
    emptyValueText?: string;
    expanded?: boolean;
    expandMode?: 'dialog' | 'inline';
    fieldLabel?: string;
    fieldName: string;
    isCopied?: boolean;
    isMasked?: boolean;
    isRedacted?: boolean;
    maxVisibleChips?: number;
    mixedChips?: readonly FieldDiffChip[];
    redactedText?: string;
    side: 'new' | 'old';
    truncated?: boolean;
    truncatedText?: string;
  }>(),
  {
    chips: () => [],
    collapseLength: 120,
    collapseLines: 3,
    copyable: true,
    copyText: '',
    displayText: '',
    emptyValueText: '--',
    expanded: false,
    expandMode: 'inline',
    fieldLabel: '',
    isCopied: false,
    isMasked: false,
    isRedacted: false,
    maxVisibleChips: 8,
    mixedChips: () => [],
    redactedText: '已脱敏保护',
    truncated: false,
    truncatedText: '已截断',
  },
);

const emit = defineEmits<{
  copy: [];
  openDialog: [];
  toggleExpand: [];
}>();

const chipsExpanded = ref(false);

watch(
  () => props.expanded,
  (nextExpanded) => {
    chipsExpanded.value = nextExpanded;
  },
);

const normalizedChips = computed<FieldDiffChip[]>(() => {
  if (props.mixedChips.length > 0) {
    return [...props.mixedChips];
  }
  const kind: FieldDiffChip['kind'] =
    props.side === 'new' ? 'added' : 'removed';
  return props.chips.map((label) => ({ kind, label }));
});

const hasChips = computed<boolean>(() => normalizedChips.value.length > 0);
const isProtected = computed<boolean>(() => props.isMasked || props.isRedacted);

const canCopy = computed<boolean>(
  () => !isProtected.value && props.copyable && props.copyText.length > 0,
);

const chipLimit = computed<number>(() =>
  props.maxVisibleChips > 0 ? Math.floor(props.maxVisibleChips) : 0,
);

const hasOverflowChips = computed<boolean>(
  () => chipLimit.value > 0 && normalizedChips.value.length > chipLimit.value,
);

const visibleChips = computed<FieldDiffChip[]>(() => {
  if (!hasOverflowChips.value || chipsExpanded.value) {
    return normalizedChips.value;
  }
  return normalizedChips.value.slice(0, chipLimit.value);
});

const hiddenChipCount = computed<number>(() =>
  Math.max(0, normalizedChips.value.length - visibleChips.value.length),
);

const isLongText = computed<boolean>(() =>
  isLongDiffDisplayText(
    props.displayText,
    props.collapseLength,
    props.collapseLines,
  ),
);

const renderedText = computed<string>(() => {
  if (!props.displayText) {
    return '';
  }
  if (isLongText.value && !props.expanded) {
    return formatDiffCollapsedPreview(
      props.displayText,
      props.collapseLength,
      props.collapseLines,
    );
  }
  return props.displayText;
});

function toggleChipsExpand(): void {
  chipsExpanded.value = !chipsExpanded.value;
}
</script>

<template>
  <div class="flex min-w-0 items-start justify-between gap-2">
    <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
      <template v-if="isProtected">
        <span
          :data-testid="`field-diff-masked-badge-${fieldName}`"
          class="inline-flex min-w-0 items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-xs break-all text-amber-700 dark:text-amber-300"
        >
          <IconifyIcon class="size-3.5 shrink-0" icon="ep:lock" />
          <span class="break-all">{{ renderedText || redactedText }}</span>
        </span>
      </template>

      <template v-else-if="hasChips">
        <div class="flex flex-wrap items-center gap-1">
          <Tag
            v-for="(chip, idx) in visibleChips"
            :key="`${chip.kind}_${idx}_${chip.label}`"
            class="m-0 text-xs"
            :color="chip.kind === 'added' ? 'success' : 'error'"
          >
            {{ chip.kind === 'added' ? '+ ' : '- ' }}{{ chip.label }}
          </Tag>
          <button
            v-if="hasOverflowChips"
            class="text-primary hover:text-primary/80 focus-visible:ring-primary/30 cursor-pointer border-0 bg-transparent px-1 py-0 text-xs focus-visible:ring-2 focus-visible:outline-none"
            type="button"
            @click="toggleChipsExpand"
          >
            {{ chipsExpanded ? '收起' : `+${hiddenChipCount} 项` }}
          </button>
        </div>
      </template>

      <template v-else-if="displayText">
        <span
          class="font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground"
        >
          {{ renderedText }}
        </span>
      </template>

      <template v-else>
        <span class="text-muted-foreground text-xs">{{ emptyValueText }}</span>
      </template>

      <template v-if="!hasChips && isLongText">
        <button
          v-if="expandMode === 'dialog'"
          :data-testid="`field-diff-expand-${fieldName}`"
          class="text-primary hover:text-primary/80 focus-visible:ring-primary/30 shrink-0 cursor-pointer border-0 bg-transparent px-1 py-0 text-xs focus-visible:ring-2 focus-visible:outline-none"
          type="button"
          @click="emit('openDialog')"
        >
          查看全文
        </button>
        <button
          v-else
          :data-testid="`field-diff-expand-${fieldName}`"
          class="text-primary hover:text-primary/80 focus-visible:ring-primary/30 shrink-0 cursor-pointer border-0 bg-transparent px-1 py-0 text-xs focus-visible:ring-2 focus-visible:outline-none"
          type="button"
          @click="emit('toggleExpand')"
        >
          {{ expanded ? '收起' : '展开' }}
        </button>
      </template>

      <Tag v-if="truncated" class="m-0 shrink-0 text-[11px]" color="warning">
        {{ truncatedText }}
      </Tag>
    </div>

    <button
      v-if="canCopy"
      :aria-label="isCopied ? `已复制${fieldLabel}` : `复制${fieldLabel}`"
      class="text-muted-foreground hover:text-primary focus-visible:ring-primary/30 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border-0 bg-transparent px-1 py-0.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
      :class="isCopied ? 'text-emerald-600 dark:text-emerald-400' : ''"
      :data-testid="`field-diff-copy-${fieldName}-${side}`"
      type="button"
      @click="emit('copy')"
    >
      <IconifyIcon class="size-3.5" icon="ep:copy-document" />
      <span>{{ isCopied ? '已复制' : '复制' }}</span>
    </button>
  </div>
</template>
