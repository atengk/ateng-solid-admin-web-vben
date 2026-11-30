<script lang="ts" setup>
import type { ExcelExportButtonProps, ExcelExportScope } from './types';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, message } from 'antdv-next';

import {
  AdminApiError,
  BIZ_INVALID_TENANT_SWITCH,
  BIZ_TENANT_UNAVAILABLE,
  HTTP_STATUS_UNAUTHORIZED,
  resolveContextualErrorMessage,
  saveBlobDownload,
} from '#/api';

/**
 * 受控流式 Excel 导出按钮：
 * 支持无勾选项直接导出当前筛选全量，以及存在勾选行时一键导出勾选行或全量数据，
 * 自动按响应头 `Content-Disposition` 落盘并防止流式异常落地为损坏文件。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'ExcelExportButton' });

const props = withDefaults(defineProps<ExcelExportButtonProps>(), {
  disabled: false,
  fallbackFilename: '导出数据.xlsx',
  selectedIds: () => [],
  testId: 'excel-export',
  text: '导出',
});

const exportingScope = ref<ExcelExportScope | null>(null);
const selectedCount = computed(() => props.selectedIds?.length ?? 0);

async function triggerExport(scope: ExcelExportScope): Promise<void> {
  if (props.disabled || exportingScope.value !== null) {
    return;
  }
  exportingScope.value = scope;
  try {
    const payload =
      scope === 'selected' && selectedCount.value > 0
        ? { ids: [...props.selectedIds], scope: 'selected' as const }
        : { scope: 'all' as const };
    const result = await props.exportAction(payload);
    saveBlobDownload(result, props.fallbackFilename);
  } catch (error) {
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
  } finally {
    exportingScope.value = null;
  }
}
</script>

<template>
  <div class="inline-flex flex-wrap items-center gap-1.5">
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
