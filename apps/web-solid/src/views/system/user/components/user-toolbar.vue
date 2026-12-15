<script lang="ts" setup>
import type { AsyncExportReceipt, ExcelExportActionParams } from '#/components';

import { IconifyIcon } from '@vben/icons';

import { Button, Tag } from 'antdv-next';

import { ExcelExportButton } from '#/components';

/**
 * 用户管理表格顶部工具栏操作区（新增、批量删除、原子/异步导入、流式/异步导出与部门筛选胶囊）。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'UserToolbar' });

const props = defineProps<{
  activeDeptFilter: null | { deptName: string; id: string };
  asyncExportAction?: (
    params: ExcelExportActionParams,
  ) => Promise<AsyncExportReceipt | null>;
  canCreateUser: boolean;
  canDeleteUser: boolean;
  canExportUser: boolean;
  canImportUser: boolean;
  deletableSelectedCount: number;
  exportAction: (
    params: ExcelExportActionParams,
  ) => Promise<AsyncExportReceipt | Blob | import('#/api').BlobDownloadResult>;
  selectedUserIds: string[];
}>();

const emit = defineEmits<{
  asyncExportQueued: [receipt: AsyncExportReceipt];
  batchDelete: [];
  clearDeptFilter: [];
  create: [];
  openImport: [];
}>();
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <Button
      v-if="props.canCreateUser"
      data-testid="user-add-btn"
      type="primary"
      @click="emit('create')"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:plus" />
      </template>
      新增用户
    </Button>

    <Button
      v-if="props.canDeleteUser"
      danger
      data-testid="user-batch-delete-btn"
      :disabled="props.deletableSelectedCount === 0"
      @click="emit('batchDelete')"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:delete" />
      </template>
      批量删除{{
        props.deletableSelectedCount > 0
          ? ` (${props.deletableSelectedCount})`
          : ''
      }}
    </Button>

    <Button
      v-if="props.canImportUser"
      data-testid="user-import-btn"
      @click="emit('openImport')"
    >
      <template #icon>
        <IconifyIcon class="size-4" icon="ep:upload" />
      </template>
      导入
    </Button>

    <ExcelExportButton
      v-if="props.canExportUser"
      :async-export-action="props.asyncExportAction"
      :export-action="props.exportAction"
      fallback-filename="用户数据.xlsx"
      :selected-ids="props.selectedUserIds"
      test-id="user-export"
      text="导出"
      @async-queued="emit('asyncExportQueued', $event)"
    />

    <Tag
      v-if="props.activeDeptFilter"
      closable
      color="processing"
      data-testid="user-active-dept-capsule"
      @close="emit('clearDeptFilter')"
    >
      筛选部门：{{ props.activeDeptFilter.deptName }}（含下级）
    </Tag>
  </div>
</template>
