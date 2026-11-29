<script lang="ts" setup>
import type { MenuIconPickerProps } from './types';

import { computed, ref, watch } from 'vue';

import { IconifyIcon, Search } from '@vben/icons';

import { Button, Input, Popover } from 'antdv-next';

import {
  EP_ICON_NAMES,
  resolveVbenMenuIcon,
  SEED_ELEMENT_PLUS_ICONS,
  toCompatibleMenuIcon,
} from '#/utils';

/**
 * 双向兼容菜单图标选择器：
 * 离线展示全部 `ep` 图标集（16 个种子图标置顶），选中自动转为双端兼容格式，并支持手输 `lucide:*` 透传。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'MenuIconPicker' });

const props = withDefaults(defineProps<MenuIconPickerProps>(), {
  allowClear: true,
  disabled: false,
  originalIcon: '',
  placeholder: '请选择或输入图标名称（如 Setting / lucide:shield）',
});

const PAGE_SIZE = 36;

const seedKebabIcons = SEED_ELEMENT_PLUS_ICONS.map((name) =>
  (resolveVbenMenuIcon(name) ?? '').replace(/^ep:/, ''),
).filter(Boolean);
const seedKebabSet = new Set(seedKebabIcons);
const allEpIcons: readonly string[] = [
  ...seedKebabIcons,
  ...EP_ICON_NAMES.filter((name) => !seedKebabSet.has(name)),
];

const modelValue = defineModel<string>('value', { default: '' });

const popoverOpen = ref(false);
const keyword = ref('');
const currentPage = ref(1);

const resolvedPreviewIcon = computed(
  () => resolveVbenMenuIcon(modelValue.value) || 'ep:grid',
);

const filteredIcons = computed(() => {
  const query = keyword.value.trim().toLowerCase();
  if (!query) {
    return allEpIcons;
  }
  return allEpIcons.filter((kebab) => {
    if (kebab.includes(query)) {
      return true;
    }
    const pascal = toCompatibleMenuIcon(`ep:${kebab}`).toLowerCase();
    return pascal.includes(query);
  });
});

const totalPages = computed(() =>
  Math.max(1, Math.ceil(filteredIcons.value.length / PAGE_SIZE)),
);

const pagedIcons = computed(() => {
  const safePage = Math.min(Math.max(1, currentPage.value), totalPages.value);
  const start = (safePage - 1) * PAGE_SIZE;
  return filteredIcons.value.slice(start, start + PAGE_SIZE);
});

watch(keyword, () => {
  currentPage.value = 1;
});

watch(popoverOpen, (opened) => {
  if (opened) {
    currentPage.value = 1;
  }
});

function handleInputUpdate(nextValue: string): void {
  modelValue.value = nextValue ?? '';
}

function handleSelectEpIcon(kebabName: string): void {
  modelValue.value = toCompatibleMenuIcon(
    `ep:${kebabName}`,
    props.originalIcon,
  );
  popoverOpen.value = false;
}

function isIconSelected(kebabName: string): boolean {
  return resolveVbenMenuIcon(modelValue.value) === `ep:${kebabName}`;
}
</script>

<template>
  <Popover
    v-model:open="popoverOpen"
    :trigger="props.disabled ? [] : ['click']"
    placement="bottomLeft"
  >
    <template #content>
      <div class="flex w-80 flex-col gap-2.5" data-testid="menu-icon-popover">
        <Input
          v-model:value="keyword"
          allow-clear
          data-testid="menu-icon-search-input"
          placeholder="搜索图标名称（如 user / OfficeBuilding）"
          size="small"
        >
          <template #prefix>
            <Search class="size-3.5 text-muted-foreground" />
          </template>
        </Input>

        <div
          v-if="pagedIcons.length > 0"
          class="grid max-h-60 grid-cols-6 gap-1.5 overflow-y-auto py-0.5"
        >
          <button
            v-for="iconName in pagedIcons"
            :key="iconName"
            :class="[
              isIconSelected(iconName)
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border bg-background text-foreground hover:border-primary/60 hover:bg-accent',
            ]"
            :data-testid="`menu-icon-option-${iconName}`"
            :title="toCompatibleMenuIcon(`ep:${iconName}`)"
            class="flex h-9 cursor-pointer items-center justify-center rounded border transition-colors"
            type="button"
            @click="handleSelectEpIcon(iconName)"
          >
            <IconifyIcon :icon="`ep:${iconName}`" class="size-4" />
          </button>
        </div>

        <div
          v-else
          class="py-6 text-center text-xs text-muted-foreground"
          data-testid="menu-icon-empty"
        >
          未找到匹配的图标，也可直接在输入框填写标准 Iconify 名称
        </div>

        <div
          class="flex items-center justify-between border-t border-border pt-2 text-xs text-muted-foreground"
        >
          <span class="tabular-nums">
            共 {{ filteredIcons.length }} 个 · 第 {{ currentPage }} /
            {{ totalPages }} 页
          </span>
          <div class="flex items-center gap-1.5">
            <Button
              :disabled="currentPage <= 1"
              data-testid="menu-icon-prev-btn"
              size="small"
              @click="currentPage -= 1"
            >
              上一页
            </Button>
            <Button
              :disabled="currentPage >= totalPages"
              data-testid="menu-icon-next-btn"
              size="small"
              @click="currentPage += 1"
            >
              下一页
            </Button>
          </div>
        </div>
      </div>
    </template>

    <Input
      :allow-clear="props.allowClear"
      :disabled="props.disabled"
      :placeholder="props.placeholder"
      :value="modelValue"
      data-testid="menu-icon-input"
      @update:value="handleInputUpdate"
    >
      <template #prefix>
        <IconifyIcon
          :icon="resolvedPreviewIcon"
          class="size-4 text-muted-foreground"
          data-testid="menu-icon-preview"
        />
      </template>
    </Input>
  </Popover>
</template>
