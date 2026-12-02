<script lang="ts" setup>
import type {
  VxeGridPropTypes,
  VxeProxyQueryParams,
} from '#/adapter/vxe-table';
import type { CommonStatus, PostQuery, PostVO } from '#/api';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { deletePostsApi, getPostPageApi, updatePostStatusApi } from '#/api';

import PostFormModal from './components/post-form-modal.vue';

/**
 * 岗位管理视图（`/system/post`）：
 * 基于 `useVbenVxeGrid` 与 `useVbenModal` 实现服务端分页排序检索、行内状态确认切换、单删与批量删除。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'SysPost' });

const { hasAccessByCodes } = useAccess();

const canUpdatePost = computed(() => hasAccessByCodes(['system:post:update']));
const canDeletePost = computed(() => hasAccessByCodes(['system:post:delete']));
const hasRowActions = computed(
  () => canUpdatePost.value || canDeletePost.value,
);

const selectedRows = ref<PostVO[]>([]);
const statusUpdatingId = ref('');

const [PostModal, postModalApi] = useVbenModal({
  connectedComponent: PostFormModal,
});

function buildColumns(): VxeGridPropTypes.Columns<PostVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    {
      field: 'postCode',
      minWidth: 150,
      slots: { default: 'postCode' },
      title: '岗位编码',
    },
    { field: 'postName', minWidth: 160, title: '岗位名称' },
    {
      field: 'sort',
      slots: { default: 'sort' },
      sortable: true,
      title: '排序',
      width: 96,
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 112,
    },
    {
      field: 'remark',
      minWidth: 200,
      slots: { default: 'remark' },
      title: '备注',
    },
    {
      field: 'createTime',
      slots: { default: 'createTime' },
      sortable: true,
      title: '创建时间',
      width: 175,
    },
    {
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      visible: hasRowActions.value,
      width: 156,
    },
  ];
}

function clearSelection(): void {
  selectedRows.value = [];
  void gridApi.grid?.clearCheckboxRow?.();
}

function syncSelection(): void {
  selectedRows.value =
    (gridApi.grid?.getCheckboxRecords?.() as PostVO[] | undefined) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<PostVO, PostQuery>({
  formOptions: {
    collapsed: false,
    schema: [
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          class: 'font-mono',
          'data-testid': 'post-query-code',
          placeholder: '请输入岗位编码',
        },
        fieldName: 'postCode',
        label: '岗位编码',
      },
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          'data-testid': 'post-query-name',
          placeholder: '请输入岗位名称',
        },
        fieldName: 'postName',
        label: '岗位名称',
      },
      {
        component: 'EnumSelect',
        componentProps: {
          allowClear: true,
          'data-testid': 'post-query-status',
          enumName: 'commonStatus',
          placeholder: '全部状态',
          valueType: 'number',
        },
        fieldName: 'status',
        label: '状态',
      },
    ],
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: syncSelection,
    checkboxChange: syncSelection,
  },
  gridOptions: {
    columns: buildColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          clearSelection();
          const query = buildPageQuery(params, formValues);
          const page = await getPostPageApi(query as PostQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

watch(hasRowActions, () => {
  gridApi.setGridOptions({
    columns: buildColumns(),
  });
});

function openCreateModal(): void {
  postModalApi.setData({ mode: 'create' }).open();
}

function openEditModal(row: PostVO): void {
  postModalApi.setData({ mode: 'edit', postId: row.id }).open();
}

function handleToggleStatus(row: PostVO): void {
  if (!canUpdatePost.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}岗位【${row.postName}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updatePostStatusApi(row.id, nextStatus);
        message.success(`已${actionText}岗位【${row.postName}】`);
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示，保留当前列表状态
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: '操作确认',
  });
}

function confirmAndDelete(
  targetIds: string | string[],
  confirmMessage: string,
  successMessage: string,
): void {
  Modal.confirm({
    cancelText: '取消',
    content: confirmMessage,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deletePostsApi(targetIds);
        message.success(successMessage);
        clearSelection();
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示，保留当前选中与列表数据
      }
    },
    title: '删除确认',
  });
}

function handleDeleteSingle(row: PostVO): void {
  confirmAndDelete(
    row.id,
    `确认删除岗位【${row.postName}】（编码：${row.postCode}）吗？`,
    `已删除岗位【${row.postName}】`,
  );
}

function handleBatchDelete(): void {
  if (selectedRows.value.length === 0) {
    return;
  }
  const ids = selectedRows.value.map((item) => item.id);
  confirmAndDelete(
    ids,
    `确认批量删除已选中的 ${ids.length} 条岗位吗？`,
    `已删除选中的 ${ids.length} 条岗位`,
  );
}

async function handleModalSaved(): Promise<void> {
  clearSelection();
  await gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-post-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="['system:post:create']"
              data-testid="post-add-btn"
              type="primary"
              @click="openCreateModal"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增岗位
            </Button>

            <Button
              v-access:code="['system:post:delete']"
              :disabled="selectedRows.length === 0"
              danger
              data-testid="post-batch-delete-btn"
              @click="handleBatchDelete"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
              批量删除{{
                selectedRows.length > 0 ? ` (${selectedRows.length})` : ''
              }}
            </Button>
          </div>
        </template>

        <template #postCode="{ row }">
          <span class="font-mono text-foreground">{{ row.postCode }}</span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #status="{ row }">
          <Switch
            :checked="row.status === 0"
            :data-testid="`post-status-switch-${row.id}`"
            :disabled="!canUpdatePost"
            :loading="statusUpdatingId === row.id"
            checked-children="启用"
            un-checked-children="停用"
            @change="handleToggleStatus(row)"
          />
        </template>

        <template #remark="{ row }">
          <span class="text-muted-foreground">{{
            row.remark?.trim() || '--'
          }}</span>
        </template>

        <template #createTime="{ row }">
          <span class="tabular-nums">{{ row.createTime || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <Button
              v-access:code="['system:post:update']"
              :data-testid="`post-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditModal(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:edit" />
              </template>
              编辑
            </Button>

            <Button
              v-access:code="['system:post:delete']"
              :data-testid="`post-delete-btn-${row.id}`"
              danger
              size="small"
              type="link"
              @click="handleDeleteSingle(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:delete" />
              </template>
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <PostModal @saved="handleModalSaved" />
    </div>
  </Page>
</template>
