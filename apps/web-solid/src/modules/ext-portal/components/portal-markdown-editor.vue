<script lang="ts" setup>
import type { PortalMediaFolder } from '../api/portal';

import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, message, Segmented, Tooltip } from 'antdv-next';

import { uploadPortalMediaApi } from '../api/portal';
import {
  renderSafePortalMarkdownFragment,
  resolvePortalErrorMessage,
  validatePortalImageFile,
} from '../portal-helper';

/**
 * VBen 门户自研零外部依赖双栏 Markdown 编辑器：
 * 基于已内置 `markdown-it`（`html: false`）+ `dompurify` 清洗为 `DocumentFragment` 并通过
 * `replaceChildren` 渲染预览（杜绝原始 HTML 直插），内置快捷工具栏、
 * 图片按钮与剪贴板粘贴直传（前置阻断 `.svg` 与 `> 5MB`），自动适配 VBen 明暗主题令牌。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalMarkdownEditor' });

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    folder?: PortalMediaFolder;
    minHeight?: number;
    modelValue?: null | string;
    placeholder?: string;
    testId?: string;
  }>(),
  {
    disabled: false,
    folder: 'entry',
    minHeight: 340,
    modelValue: '',
    placeholder: '支持标准 Markdown 语法，可直接粘贴或点击工具栏插入图片...',
    testId: 'portal-markdown-editor',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

type ViewMode = 'edit' | 'preview' | 'split';

const viewMode = ref<ViewMode>('split');
const uploadingImage = ref(false);
const textareaRef = ref<HTMLTextAreaElement | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
const previewHostRef = ref<HTMLElement | null>(null);

const viewModeOptions = [
  { label: '双栏', value: 'split' },
  { label: '源码', value: 'edit' },
  { label: '预览', value: 'preview' },
];

let renderSeq = 0;
let disposed = false;

async function syncPreview(): Promise<void> {
  const host = previewHostRef.value;
  if (!host || disposed) {
    return;
  }
  const currentSeq = ++renderSeq;
  const content = props.modelValue ?? '';
  if (!content.trim()) {
    host.replaceChildren();
    return;
  }
  try {
    const fragment = await renderSafePortalMarkdownFragment(content);
    if (disposed || currentSeq !== renderSeq || !previewHostRef.value) {
      return;
    }
    previewHostRef.value.replaceChildren(fragment);
  } catch {
    if (!disposed && currentSeq === renderSeq && previewHostRef.value) {
      previewHostRef.value.textContent = content;
    }
  }
}

function handleInput(event: Event): void {
  const target = event.target as HTMLTextAreaElement;
  emit('update:modelValue', target.value);
}

/** 在光标处插入或包裹 Markdown 语法片段。 */
function insertSnippet(
  prefix: string,
  suffix = '',
  placeholderText = '',
): void {
  if (props.disabled) {
    return;
  }
  const current = props.modelValue ?? '';
  const el = textareaRef.value;
  if (!el) {
    emit('update:modelValue', `${current}${prefix}${placeholderText}${suffix}`);
    return;
  }
  const start = el.selectionStart ?? current.length;
  const end = el.selectionEnd ?? current.length;
  const selected = current.slice(start, end) || placeholderText;
  const nextVal = `${current.slice(0, start)}${prefix}${selected}${suffix}${current.slice(end)}`;
  emit('update:modelValue', nextVal);
  void nextTick(() => {
    el.focus();
    const cursorPos = start + prefix.length + selected.length;
    el.setSelectionRange(cursorPos, cursorPos);
  });
}

async function uploadAndInsertImage(file: File): Promise<void> {
  const validationError = validatePortalImageFile(file);
  if (validationError) {
    message.warning(validationError);
    return;
  }
  uploadingImage.value = true;
  try {
    const res = await uploadPortalMediaApi(file, props.folder);
    const alt = file.name.replace(/\.[^.]+$/, '') || '图片';
    insertSnippet(`![${alt}](${res.previewUrl})`, '\n');
    message.success('图片已上传并插入正文');
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '图片上传失败，请稍后重试'));
  } finally {
    uploadingImage.value = false;
  }
}

function triggerImagePicker(): void {
  if (props.disabled || uploadingImage.value) {
    return;
  }
  fileInputRef.value?.click();
}

async function handleImageFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  await uploadAndInsertImage(file);
}

async function handlePaste(event: ClipboardEvent): Promise<void> {
  if (props.disabled) {
    return;
  }
  const items = event.clipboardData?.items;
  if (!items) {
    return;
  }
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) {
        event.preventDefault();
        await uploadAndInsertImage(file);
        return;
      }
    }
  }
}

watch(
  () => [props.modelValue, viewMode.value] as const,
  () => {
    if (viewMode.value !== 'edit') {
      void nextTick(() => syncPreview());
    }
  },
);

onMounted(() => {
  void syncPreview();
});

onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <div
    class="portal-md-editor border-border bg-background flex flex-col overflow-hidden rounded-md border"
    :data-testid="props.testId"
  >
    <!-- 顶部编辑工具栏 -->
    <div
      class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 border-b px-2.5 py-1.5"
    >
      <div class="flex flex-wrap items-center gap-1">
        <Tooltip title="二级标题">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('## ', '\n', '章节标题')"
          >
            H2
          </Button>
        </Tooltip>
        <Tooltip title="粗体">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('**', '**', '加粗内容')"
          >
            B
          </Button>
        </Tooltip>
        <Tooltip title="斜体">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('*', '*', '斜体内容')"
          >
            I
          </Button>
        </Tooltip>
        <Tooltip title="引用">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('> ', '\n', '引用说明')"
          >
            <IconifyIcon class="size-3.5" icon="lucide:quote" />
          </Button>
        </Tooltip>
        <Tooltip title="无序列表">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('- ', '\n', '列表项')"
          >
            <IconifyIcon class="size-3.5" icon="lucide:list" />
          </Button>
        </Tooltip>
        <Tooltip title="代码块">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('```ts\n', '\n```\n', '// 示例代码')"
          >
            <IconifyIcon class="size-3.5" icon="lucide:code-2" />
          </Button>
        </Tooltip>
        <Tooltip title="插入链接">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="insertSnippet('[', '](https://example.com)', '链接文案')"
          >
            <IconifyIcon class="size-3.5" icon="lucide:link" />
          </Button>
        </Tooltip>
        <Tooltip title="插入表格">
          <Button
            :disabled="props.disabled"
            html-type="button"
            size="small"
            type="text"
            @click="
              insertSnippet(
                '| 参数 | 说明 |\n| :--- | :--- |\n| 字段名 | 业务含义 |\n',
              )
            "
          >
            <IconifyIcon class="size-3.5" icon="lucide:table" />
          </Button>
        </Tooltip>
        <Tooltip title="上传图片（≤5MB，禁止 SVG）">
          <Button
            :data-testid="`${props.testId}-upload-image`"
            :disabled="props.disabled || uploadingImage"
            html-type="button"
            :loading="uploadingImage"
            size="small"
            type="text"
            @click="triggerImagePicker"
          >
            <IconifyIcon class="size-3.5" icon="lucide:image-plus" />
          </Button>
        </Tooltip>
        <input
          ref="fileInputRef"
          accept=".jpg,.jpeg,.png,.webp,.gif,.ico,image/jpeg,image/png,image/webp,image/gif,image/x-icon"
          class="hidden"
          :data-testid="`${props.testId}-file-input`"
          type="file"
          @change="handleImageFileChange"
        />
      </div>

      <Segmented
        v-model:value="viewMode"
        :options="viewModeOptions"
        size="small"
      />
    </div>

    <!-- 双栏主体区 -->
    <div
      class="grid flex-1"
      :class="
        viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
      "
      :style="{ minHeight: `${props.minHeight}px` }"
    >
      <div
        v-show="viewMode !== 'preview'"
        class="border-border flex flex-col"
        :class="
          viewMode === 'split' ? 'border-b md:border-r md:border-b-0' : ''
        "
      >
        <textarea
          ref="textareaRef"
          aria-label="Markdown 正文编辑器"
          class="text-foreground placeholder:text-muted-foreground h-full min-h-[260px] w-full flex-1 resize-none bg-transparent p-3 font-mono text-xs leading-6 outline-none"
          :data-testid="`${props.testId}-textarea`"
          :disabled="props.disabled"
          :placeholder="props.placeholder"
          :value="props.modelValue ?? ''"
          @input="handleInput"
          @paste="handlePaste"
        ></textarea>
      </div>

      <div
        v-show="viewMode !== 'edit'"
        class="bg-muted/15 relative overflow-y-auto p-3"
      >
        <div
          v-show="!(props.modelValue ?? '').trim()"
          class="text-muted-foreground text-xs"
        >
          实时安全预览区（已开启 markdown-it 禁裸 HTML 与 DOMPurify XSS 清洗）
        </div>
        <div
          ref="previewHostRef"
          class="portal-md-preview text-foreground text-sm leading-7 break-words"
          :data-testid="`${props.testId}-preview`"
        ></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.portal-md-preview :deep(h1),
.portal-md-preview :deep(h2),
.portal-md-preview :deep(h3),
.portal-md-preview :deep(h4) {
  margin: 0.85rem 0 0.45rem;
  font-weight: 600;
  line-height: 1.4;
}

.portal-md-preview :deep(h1:first-child),
.portal-md-preview :deep(h2:first-child),
.portal-md-preview :deep(h3:first-child) {
  margin-top: 0;
}

.portal-md-preview :deep(p) {
  margin: 0.45rem 0;
}

.portal-md-preview :deep(pre) {
  padding: 0.75rem;
  margin: 0.6rem 0;
  overflow-x: auto;
  font-size: 0.8125rem;
  background-color: hsl(var(--muted) / 65%);
  border: 1px solid hsl(var(--border));
  border-radius: 0.5rem;
}

.portal-md-preview :deep(code) {
  padding: 0.125rem 0.35rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.8125rem;
  background-color: hsl(var(--muted) / 80%);
  border-radius: 0.25rem;
}

.portal-md-preview :deep(pre code) {
  padding: 0;
  background-color: transparent;
}

.portal-md-preview :deep(ul),
.portal-md-preview :deep(ol) {
  padding-left: 1.4rem;
  margin: 0.5rem 0;
}

.portal-md-preview :deep(ul) {
  list-style-type: disc;
}

.portal-md-preview :deep(ol) {
  list-style-type: decimal;
}

.portal-md-preview :deep(blockquote) {
  padding-left: 0.75rem;
  margin: 0.55rem 0;
  color: hsl(var(--muted-foreground));
  border-left: 3px solid hsl(var(--border));
}

.portal-md-preview :deep(table) {
  width: 100%;
  margin: 0.6rem 0;
  font-size: 0.8125rem;
  border-collapse: collapse;
}

.portal-md-preview :deep(th),
.portal-md-preview :deep(td) {
  padding: 0.4rem 0.625rem;
  border: 1px solid hsl(var(--border));
}

.portal-md-preview :deep(th) {
  font-weight: 600;
  background-color: hsl(var(--muted) / 50%);
}

.portal-md-preview :deep(a) {
  color: hsl(var(--primary));
  text-decoration: underline;
}

.portal-md-preview :deep(img) {
  max-width: 100%;
  margin: 0.5rem 0;
  border-radius: 0.375rem;
}
</style>
