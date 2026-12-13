<script lang="ts" setup>
import type { MessageVariableSchema } from '../api/message';
import type { TemplatePlaceholderValidation } from '../message-helper';

import { computed, nextTick, ref, watch } from 'vue';

import { Alert, Tag, TextArea, Tooltip } from 'antdv-next';

import {
  validateTemplatePlaceholders,
  VARIABLE_KEY_PATTERN,
} from '../message-helper';

/**
 * 轻量自研模板变量编辑器（基于 VBen 与 Antdv-Next 生态实现，零外部私有 UI 包依赖）：
 * 提供声明变量芯片一键光标插入、扁平 `${var}` 占位符提取、未声明变量/`a.b` 嵌套路径/`$!{...}` 裸语法实时阻断校验。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'TemplateVariableEditor' });

const props = withDefaults(
  defineProps<{
    /** 根容器测试锚点标识 */
    dataTestid?: string;
    /** 是否禁用编辑与芯片插入 */
    disabled?: boolean;
    /** 最大输入字符数 */
    maxlength?: number;
    /** 模板正文绑定值 */
    modelValue: string;
    /** 正文输入框占位提示 */
    placeholder?: string;
    /** 文本域行数 */
    rows?: number;
    /** 已声明的变量 Schema 列表 */
    variables: readonly MessageVariableSchema[];
  }>(),
  {
    dataTestid: 'message-template-editor',
    disabled: false,
    maxlength: undefined,
    placeholder:
      '请输入模板正文，使用 $' +
      '{varName} 扁平占位符或点击上方变量芯片插入光标位置',
    rows: 6,
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  validationChange: [validation: TemplatePlaceholderValidation];
}>();

const editorWrapRef = ref<HTMLElement | null>(null);
const hasTrackedCursor = ref(false);
const lastSelectionStart = ref(0);
const lastSelectionEnd = ref(0);

interface NormalizedVariableChip {
  defaultValue: string;
  exampleValue: string;
  key: string;
  label: string;
  required: boolean;
}

const normalizedVariables = computed<NormalizedVariableChip[]>(() => {
  const seen = new Set<string>();
  const result: NormalizedVariableChip[] = [];
  for (const item of props.variables) {
    const key = item.key?.trim() ?? '';
    if (!key || !VARIABLE_KEY_PATTERN.test(key) || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push({
      defaultValue: item.defaultValue?.trim() ?? '',
      exampleValue: item.exampleValue?.trim() ?? '',
      key,
      label: item.label?.trim() ?? '',
      required: item.required !== false,
    });
  }
  return result;
});

const declaredKeys = computed<string[]>(() =>
  normalizedVariables.value.map((item) => item.key),
);

const validation = computed<TemplatePlaceholderValidation>(() =>
  validateTemplatePlaceholders(props.modelValue ?? '', declaredKeys.value),
);

const diagnosticMessages = computed<string[]>(() => {
  const issues: string[] = [];
  if (validation.value.dottedPaths.length > 0) {
    issues.push(
      `禁止使用嵌套点号路径（仅支持扁平 \${var}）：${validation.value.dottedPaths.join('、')}`,
    );
  }
  if (validation.value.quietNotations.length > 0) {
    issues.push(
      `禁止使用高危静默语法 $!{...}：${validation.value.quietNotations.join('、')}`,
    );
  }
  if (validation.value.invalidTokens.length > 0) {
    issues.push(
      `存在非法占位符格式：${validation.value.invalidTokens.join('、')}`,
    );
  }
  if (validation.value.undeclaredVariables.length > 0) {
    issues.push(
      `引用了未声明的变量：${validation.value.undeclaredVariables.map((key) => `\${${key}}`).join('、')}`,
    );
  }
  return issues;
});

watch(
  validation,
  (nextValidation) => {
    emit('validationChange', nextValidation);
  },
  { immediate: true },
);

function getTextareaElement(): HTMLTextAreaElement | null {
  return editorWrapRef.value?.querySelector('textarea') ?? null;
}

function formatVariableToken(key: string): string {
  return `\${${key}}`;
}

function buildChipTooltip(item: NormalizedVariableChip): string {
  const parts: string[] = [
    item.label ? `${item.label} (\${${item.key}})` : `\${${item.key}}`,
    item.required ? '必填' : '可选',
  ];
  if (item.exampleValue) {
    parts.push(`示例：${item.exampleValue}`);
  } else if (item.defaultValue) {
    parts.push(`默认：${item.defaultValue}`);
  }
  return parts.join(' · ');
}

function syncCursorPosition(): void {
  const textarea = getTextareaElement();
  if (!textarea) {
    return;
  }
  hasTrackedCursor.value = true;
  lastSelectionStart.value = textarea.selectionStart ?? 0;
  lastSelectionEnd.value = textarea.selectionEnd ?? lastSelectionStart.value;
}

function handleValueUpdate(value?: number | string): void {
  emit('update:modelValue', value === undefined ? '' : String(value));
  syncCursorPosition();
}

function clampCursorIndex(index: number, maxLength: number): number {
  if (!Number.isFinite(index) || index < 0) {
    return 0;
  }
  return Math.min(Math.trunc(index), maxLength);
}

function resolveInsertionRange(
  currentText: string,
  textarea: HTMLTextAreaElement | null,
): { end: number; start: number } {
  const len = currentText.length;
  if (textarea && document.activeElement === textarea) {
    const start = clampCursorIndex(textarea.selectionStart ?? len, len);
    const end = clampCursorIndex(textarea.selectionEnd ?? start, len);
    return {
      end: Math.max(start, end),
      start,
    };
  }
  if (hasTrackedCursor.value) {
    const start = clampCursorIndex(lastSelectionStart.value, len);
    const end = clampCursorIndex(lastSelectionEnd.value, len);
    return {
      end: Math.max(start, end),
      start,
    };
  }
  if (textarea && (textarea.selectionStart ?? 0) > 0) {
    const start = clampCursorIndex(textarea.selectionStart, len);
    const end = clampCursorIndex(textarea.selectionEnd ?? start, len);
    return {
      end: Math.max(start, end),
      start,
    };
  }
  return { end: len, start: len };
}

async function insertVariable(key: string): Promise<void> {
  if (props.disabled) {
    return;
  }
  const token = `\${${key}}`;
  const currentText = props.modelValue ?? '';
  const textarea = getTextareaElement();
  const { end, start } = resolveInsertionRange(currentText, textarea);
  const nextValue = `${currentText.slice(0, start)}${token}${currentText.slice(end)}`;
  const nextCursor = start + token.length;

  hasTrackedCursor.value = true;
  lastSelectionStart.value = nextCursor;
  lastSelectionEnd.value = nextCursor;

  emit('update:modelValue', nextValue);
  await nextTick();

  const freshTextarea = getTextareaElement();
  if (freshTextarea) {
    freshTextarea.focus();
    freshTextarea.setSelectionRange(nextCursor, nextCursor);
  }
}
</script>

<template>
  <div
    class="border-border bg-card flex w-full flex-col gap-2 rounded-md border p-2.5"
    :data-testid="props.dataTestid"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-muted-foreground text-xs font-medium">
        可用变量（点击插入光标位置）
      </span>
      <span
        v-if="normalizedVariables.length === 0"
        class="text-muted-foreground text-xs"
      >
        尚未声明变量，请在上方变量表中添加后点击插入
      </span>
      <div v-else class="flex flex-wrap items-center gap-1.5">
        <Tooltip
          v-for="item in normalizedVariables"
          :key="item.key"
          :title="buildChipTooltip(item)"
        >
          <button
            class="border-primary/30 bg-primary/10 text-primary hover:bg-primary/15 focus-visible:ring-primary/40 inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
            :data-testid="`message-template-var-chip-${item.key}`"
            :disabled="props.disabled"
            type="button"
            @click="insertVariable(item.key)"
            @mousedown.prevent
          >
            <code class="font-mono">{{ formatVariableToken(item.key) }}</code>
            <span v-if="item.label" class="text-foreground/80">
              {{ item.label }}
            </span>
          </button>
        </Tooltip>
      </div>
    </div>

    <div
      ref="editorWrapRef"
      @blur.capture="syncCursorPosition"
      @click.capture="syncCursorPosition"
      @keyup.capture="syncCursorPosition"
      @mouseup.capture="syncCursorPosition"
      @select.capture="syncCursorPosition"
    >
      <TextArea
        aria-label="模板正文编辑器"
        data-testid="message-template-editor-textarea"
        :disabled="props.disabled"
        :maxlength="props.maxlength"
        :placeholder="props.placeholder"
        :rows="props.rows"
        :value="props.modelValue"
        @update:value="handleValueUpdate"
      />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="text-muted-foreground flex items-center gap-2 tabular-nums">
        <span>已声明 {{ declaredKeys.length }} 个</span>
        <span>·</span>
        <span>正文引用 {{ validation.usedVariables.length }} 个</span>
      </div>
      <Tag :color="validation.valid ? 'success' : 'warning'">
        {{ validation.valid ? '扁平占位符校验通过' : '存在占位符异常' }}
      </Tag>
    </div>

    <Alert
      v-if="diagnosticMessages.length > 0"
      data-testid="message-template-editor-alert"
      role="alert"
      show-icon
      type="warning"
      variant="outlined"
    >
      <template #title>
        <div class="flex flex-col gap-0.5 text-xs">
          <span v-for="msg in diagnosticMessages" :key="msg">{{ msg }}</span>
        </div>
      </template>
    </Alert>
  </div>
</template>
