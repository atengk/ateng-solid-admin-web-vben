<script lang="ts" setup>
import type { MenuProps } from 'antdv-next';

import type {
  AsyncExportReceipt,
  ExcelExportButtonProps,
  ExcelExportScope,
} from './types';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Dropdown, message } from 'antdv-next';

import {
  AdminApiError,
  BIZ_INVALID_TENANT_SWITCH,
  BIZ_TENANT_UNAVAILABLE,
  HTTP_STATUS_UNAUTHORIZED,
  resolveContextualErrorMessage,
  saveBlobDownload,
} from '#/api';

/**
 * 受控流式与异步 Excel 导出按钮：
 * 支持同步直接导出（全部 / 勾选）、自适应识别 `AsyncExportReceipt` 回执触发 `@async-queued` 跳过默认成功提示，
 * 以及传入 `asyncExportAction` 时自动升级为含同步与异步四选项的下拉菜单。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'ExcelExportButton' });

const props = withDefaults(defineProps<ExcelExportButtonProps>(), {
  asyncAllText: '后台异步导出全部（≤ 10 万行）',
  asyncExportAction: undefined,
  asyncSelectedText: '后台异步导出勾选',
  disabled: false,
  fallbackFilename: '导出数据.xlsx',
  selectedIds: () => [],
  syncAllText: '导出全部',
  syncSelectedText: '导出勾选',
  testId: 'excel-export',
  text: '导出',
});

const emit = defineEmits<{
  /** 当导出动作返回后台异步任务回执时触发（组件不弹出默认同步导出成功提示） */
  asyncQueued: [receipt: AsyncExportReceipt];
}>();

const exportingScope = ref<
  'async-all' | 'async-selected' | ExcelExportScope | null
>(null);
const selectedCount = computed(() => props.selectedIds?.length ?? 0);
const hasAsyncDropdown = computed(() => Boolean(props.asyncExportAction));

function isAsyncExportReceipt(value: unknown): value is AsyncExportReceipt {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return false;
  }
  if ('blob' in value) {
    return false;
  }
  const candidate = value as Partial<AsyncExportReceipt>;
  return typeof candidate.taskId === 'string' && candidate.taskId.trim() !== '';
}

function handleExportError(error: unknown): void {
  const code = error instanceof AdminApiError ? error.code : undefined;
  if (
    code !== HTTP_STATUS_UNAUTHORIZED &&
    code !== BIZ_TENANT_UNAVAILABLE &&
    code !== BIZ_INVALID_TENANT_SWITCH
  ) {
    message.error(
      resolveContextualErrorMessage(error, '导出数据失败，请稍后重试'),
    );
  }
}

function buildPayload(scope: ExcelExportScope) {
  return scope === 'selected' && selectedCount.value > 0
    ? { ids: [...props.selectedIds], scope: 'selected' as const }
    : { scope: 'all' as const };
}

async function triggerExport(scope: ExcelExportScope): Promise<void> {
  if (props.disabled || exportingScope.value !== null) {
    return;
  }
  if (scope === 'selected' && selectedCount.value === 0) {
    return;
  }
  exportingScope.value = scope;
  try {
    const result = await props.exportAction(buildPayload(scope));
    if (!result) {
      return;
    }
    if (isAsyncExportReceipt(result)) {
      emit('asyncQueued', result);
      return;
    }
    saveBlobDownload(result, props.fallbackFilename);
    message.success('导出数据成功');
  } catch (error) {
    handleExportError(error);
  } finally {
    exportingScope.value = null;
  }
}

async function triggerAsyncExport(scope: ExcelExportScope): Promise<void> {
  if (
    !props.asyncExportAction ||
    props.disabled ||
    exportingScope.value !== null
  ) {
    return;
  }
  if (scope === 'selected' && selectedCount.value === 0) {
    return;
  }
  exportingScope.value = scope === 'selected' ? 'async-selected' : 'async-all';
  try {
    const receipt = await props.asyncExportAction(buildPayload(scope));
    if (isAsyncExportReceipt(receipt)) {
      emit('asyncQueued', receipt);
    }
  } catch (error) {
    handleExportError(error);
  } finally {
    exportingScope.value = null;
  }
}

const dropdownMenu = computed<MenuProps>(() => ({
  items: [
    {
      'data-testid': `${props.testId}-sync-all`,
      disabled: exportingScope.value !== null,
      key: 'sync-all',
      label: props.syncAllText,
    },
    {
      'data-testid': `${props.testId}-sync-selected`,
      disabled: selectedCount.value === 0 || exportingScope.value !== null,
      key: 'sync-selected',
      label:
        selectedCount.value > 0
          ? `${props.syncSelectedText} (${selectedCount.value})`
          : props.syncSelectedText,
    },
    {
      key: 'divider-async',
      type: 'divider',
    },
    {
      'data-testid': `${props.testId}-async-all`,
      disabled: exportingScope.value !== null,
      key: 'async-all',
      label: props.asyncAllText,
    },
    {
      'data-testid': `${props.testId}-async-selected`,
      disabled: selectedCount.value === 0 || exportingScope.value !== null,
      key: 'async-selected',
      label:
        selectedCount.value > 0
          ? `${props.asyncSelectedText} (${selectedCount.value})`
          : props.asyncSelectedText,
    },
  ],
  onClick: ({ key }) => {
    switch (String(key)) {
      case 'async-all': {
        void triggerAsyncExport('all');
        break;
      }
      case 'async-selected': {
        void triggerAsyncExport('selected');
        break;
      }
      case 'sync-all': {
        void triggerExport('all');
        break;
      }
      case 'sync-selected': {
        void triggerExport('selected');
        break;
      }
      default: {
        break;
      }
    }
  },
}));
</script>

<template>
  <Dropdown
    v-if="hasAsyncDropdown"
    :disabled="props.disabled || exportingScope !== null"
    :menu="dropdownMenu"
    :trigger="['click']"
  >
    <Button
      :data-testid="`${props.testId}-btn`"
      :disabled="props.disabled"
      :loading="exportingScope !== null"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:download" />
      </template>
      {{ props.text }}
      <IconifyIcon class="ml-1 size-3.5" icon="ep:arrow-down" />
    </Button>
  </Dropdown>

  <div v-else class="inline-flex flex-wrap items-center gap-1.5">
    <Button
      v-if="selectedCount > 0"
      :data-testid="`${props.testId}-selected-btn`"
      :disabled="props.disabled || exportingScope === 'all'"
      :loading="exportingScope === 'selected'"
      @click="triggerExport('selected')"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:download" />
      </template>
      导出勾选 ({{ selectedCount }})
    </Button>

    <Button
      :data-testid="`${props.testId}-btn`"
      :disabled="props.disabled || exportingScope === 'selected'"
      :loading="exportingScope === 'all'"
      @click="triggerExport('all')"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:download" />
      </template>
      {{ selectedCount > 0 ? '导出全部' : props.text }}
    </Button>
  </div>
</template>
