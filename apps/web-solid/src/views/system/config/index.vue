<script lang="ts" setup>
import type {
  VxeGridPropTypes,
  VxeProxyQueryParams,
} from '#/adapter/vxe-table';
import type { ConfigQuery, ConfigVO } from '#/api';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { deleteConfigsApi, getConfigPageApi } from '#/api';
import { preloadDicts } from '#/utils';

import ConfigFormModal from './components/config-form-modal.vue';

/**
 * 系统参数管理视图（`/system/config`）：
 * 实现租户级系统参数分页检索、内置参数（`Y`）禁删与禁选保护、以及初始口令强校验编辑。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'SysConfig' });

const { hasAccessByCodes } = useAccess();

const canUpdateConfig = computed(() =>
  hasAccessByCodes(['system:config:update']),
);
const canDeleteConfig = computed(() =>
  hasAccessByCodes(['system:config:delete']),
);
const hasRowActions = computed(
  () => canUpdateConfig.value || canDeleteConfig.value,
);

const selectedRows = ref<ConfigVO[]>([]);
const deletableSelectedIds = computed(() =>
  selectedRows.value
    .filter((item) => item.configType !== 'Y')
    .map((item) => item.id),
);

const [ConfigModal, configModalApi] = useVbenModal({
  connectedComponent: ConfigFormModal,
});

function buildColumns(): VxeGridPropTypes.Columns<ConfigVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    { field: 'configName', minWidth: 160, title: '参数名称' },
    {
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'configKey',
      minWidth: 200,
      title: '参数键名',
    },
    {
      field: 'configValue',
      minWidth: 180,
      slots: { default: 'configValue' },
      title: '参数键值',
    },
    {
      cellRender: { name: 'CellDictTag', props: { code: 'configType' } },
      field: 'configType',
      title: '参数类型',
      width: 112,
    },
    {
      field: 'remark',
      minWidth: 160,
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
    (gridApi.grid?.getCheckboxRecords?.() as ConfigVO[] | undefined) ?? [];
}

const [Grid, gridApi] = useVbenVxeGrid<ConfigVO, ConfigQuery>({
  formOptions: {
    collapsed: false,
    schema: [
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          'data-testid': 'config-query-name',
          placeholder: '请输入参数名称',
        },
        fieldName: 'configName',
        label: '参数名称',
      },
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          class: 'font-mono',
          'data-testid': 'config-query-key',
          placeholder: '请输入参数键名',
        },
        fieldName: 'configKey',
        label: '参数键名',
      },
      {
        component: 'EnumSelect',
        componentProps: {
          allowClear: true,
          'data-testid': 'config-query-type',
          enumName: 'configType',
          placeholder: '全部类型',
          valueType: 'string',
        },
        fieldName: 'configType',
        label: '参数类型',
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
    checkboxConfig: {
      checkMethod: ({ row }: { row: ConfigVO }) => row.configType !== 'Y',
      reserve: false,
    },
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
          const [page] = await Promise.all([
            getConfigPageApi(query as ConfigQuery),
            preloadDicts(['configType']),
          ]);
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
  configModalApi.setData({ mode: 'create' }).open();
}

function openEditModal(row: ConfigVO): void {
  configModalApi.setData({ configId: row.id, mode: 'edit' }).open();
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
        await deleteConfigsApi(targetIds);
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

function handleDeleteSingle(row: ConfigVO): void {
  if (row.configType === 'Y') {
    return;
  }
  confirmAndDelete(
    row.id,
    `确认删除系统参数【${row.configName}】（键名：${row.configKey}）吗？`,
    `已删除参数【${row.configName}】`,
  );
}

function handleBatchDelete(): void {
  const ids = deletableSelectedIds.value;
  if (ids.length === 0) {
    return;
  }
  confirmAndDelete(
    ids,
    `确认批量删除已选中的 ${ids.length} 条系统参数吗？`,
    `已删除选中的 ${ids.length} 条系统参数`,
  );
}

async function handleModalSaved(): Promise<void> {
  clearSelection();
  await gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-config-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="['system:config:create']"
              data-testid="config-add-btn"
              type="primary"
              @click="openCreateModal"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增参数
            </Button>

            <Button
              v-access:code="['system:config:delete']"
              :disabled="deletableSelectedIds.length === 0"
              danger
              data-testid="config-batch-delete-btn"
              @click="handleBatchDelete"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
              批量删除{{
                deletableSelectedIds.length > 0
                  ? ` (${deletableSelectedIds.length})`
                  : ''
              }}
            </Button>
          </div>
        </template>

        <template #configValue="{ row }">
          <span class="font-mono text-muted-foreground">{{
            row.configValue
          }}</span>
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
              v-access:code="['system:config:update']"
              :data-testid="`config-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditModal(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:edit" />
              </template>
              编辑
            </Button>

            <span v-access:code="['system:config:delete']" class="inline-flex">
              <Tooltip
                v-if="row.configType === 'Y'"
                title="系统内置核心参数受保护，禁止删除"
              >
                <span>
                  <Button
                    :data-testid="`config-delete-btn-${row.id}`"
                    danger
                    disabled
                    size="small"
                    type="link"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:delete" />
                    </template>
                    删除
                  </Button>
                </span>
              </Tooltip>

              <Button
                v-else
                :data-testid="`config-delete-btn-${row.id}`"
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
            </span>
          </div>
        </template>
      </Grid>

      <ConfigModal @saved="handleModalSaved" />
    </div>
  </Page>
</template>
