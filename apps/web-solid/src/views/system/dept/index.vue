<script lang="ts" setup>
import type {
  VxeGridPropTypes,
  VxeProxyQueryParams,
} from '#/adapter/vxe-table';
import type { CommonStatus, DeptQuery, DeptTreeVO } from '#/api';

import { computed, nextTick, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag, Tooltip } from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteDeptApi, getDeptTreeApi, updateDeptStatusApi } from '#/api';
import { ROOT_DEPT_ID } from '#/utils';

import DeptFormModal from './components/dept-form-modal.vue';
import {
  formatDeptLeader,
  formatDeptListEmail,
  formatDeptListPhone,
} from './dept-helper';

/**
 * 组织部门树管理视图（`/system/dept`）：
 * 采用无分页 `VxeTable` 树形列表呈现组织层级（支持展开/折叠切换与列表脱敏电话安全展示），
 * 并提供停用节点防挂载校验、二次确认状态切换与编辑防自环弹窗。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'SysDept' });

const { hasAccessByCodes } = useAccess();

const canCreateDept = computed(() => hasAccessByCodes(['system:dept:create']));
const canUpdateDept = computed(() => hasAccessByCodes(['system:dept:update']));
const canDeleteDept = computed(() => hasAccessByCodes(['system:dept:delete']));
const hasRowActions = computed(
  () => canCreateDept.value || canUpdateDept.value || canDeleteDept.value,
);

const fullDeptTree = ref<DeptTreeVO[]>([]);
const isAllExpanded = ref(true);
const statusUpdatingId = ref('');
let pendingExpandAll = true;

const [DeptModal, deptModalApi] = useVbenModal({
  connectedComponent: DeptFormModal,
});

function buildColumns(): VxeGridPropTypes.Columns<DeptTreeVO> {
  return [
    {
      align: 'left',
      field: 'deptName',
      minWidth: 220,
      slots: { default: 'deptName' },
      title: '部门名称',
      treeNode: true,
    },
    {
      field: 'sort',
      slots: { default: 'sort' },
      title: '排序',
      width: 88,
    },
    {
      field: 'leaderNickname',
      minWidth: 160,
      slots: { default: 'leader' },
      title: '部门负责人',
    },
    {
      field: 'phone',
      slots: { default: 'phone' },
      title: '联系电话',
      width: 145,
    },
    {
      field: 'email',
      minWidth: 165,
      slots: { default: 'email' },
      title: '电子邮箱',
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 108,
    },
    {
      field: 'createTime',
      slots: { default: 'createTime' },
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
      width: 240,
    },
  ];
}

function hasActiveFilter(formValues: Record<string, unknown>): boolean {
  const name =
    typeof formValues.deptName === 'string' ? formValues.deptName.trim() : '';
  return Boolean(name) || formValues.status !== undefined;
}

async function applyTreeExpansion(expanded: boolean): Promise<void> {
  await nextTick();
  await gridApi.grid?.setAllTreeExpand?.(expanded);
}

const [Grid, gridApi] = useVbenVxeGrid<DeptTreeVO, DeptQuery>({
  formOptions: {
    collapsed: false,
    schema: [
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          'data-testid': 'dept-query-name',
          placeholder: '请输入部门名称',
        },
        fieldName: 'deptName',
        label: '部门名称',
      },
      {
        component: 'EnumSelect',
        componentProps: {
          allowClear: true,
          'data-testid': 'dept-query-status',
          enumName: 'commonStatus',
          placeholder: '全部状态',
          valueType: 'number',
        },
        fieldName: 'status',
        label: '部门状态',
      },
    ],
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: buildColumns(),
    height: 'auto',
    pagerConfig: {
      enabled: false,
    },
    proxyConfig: {
      ajax: {
        query: async (
          _params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const deptName =
            typeof formValues.deptName === 'string'
              ? formValues.deptName.trim() || undefined
              : undefined;
          const status =
            formValues.status === 0 || formValues.status === 1
              ? formValues.status
              : undefined;
          const tree = await getDeptTreeApi({ deptName, status });
          const unfiltered = !hasActiveFilter(formValues);
          if (unfiltered) {
            fullDeptTree.value = tree;
          }
          pendingExpandAll = !unfiltered || isAllExpanded.value;
          return tree;
        },
        querySuccess: () => {
          void applyTreeExpansion(pendingExpandAll);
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
    treeConfig: {
      childrenField: 'children',
      expandAll: true,
      rowField: 'id',
      transform: false,
    },
  },
});

watch(hasRowActions, () => {
  gridApi.setGridOptions({
    columns: buildColumns(),
  });
});

async function handleToggleExpandAll(): Promise<void> {
  isAllExpanded.value = !isAllExpanded.value;
  await applyTreeExpansion(isAllExpanded.value);
}

function openCreateModal(initialParentId = ROOT_DEPT_ID): void {
  deptModalApi
    .setData({
      deptTree: fullDeptTree.value,
      initialParentId,
      mode: 'create',
    })
    .open();
}

function openEditModal(row: DeptTreeVO): void {
  deptModalApi
    .setData({
      deptId: row.id,
      deptTree: fullDeptTree.value,
      mode: 'edit',
    })
    .open();
}

function handleToggleStatus(row: DeptTreeVO): void {
  if (!canUpdateDept.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 1 ? '停用' : '启用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}部门【${row.deptName}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateDeptStatusApi(row.id, nextStatus);
        message.success(`已${actionText}部门【${row.deptName}】`);
        fullDeptTree.value = [];
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示，保留当前列表状态
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: `确认${actionText}部门`,
  });
}

function handleDelete(row: DeptTreeVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除部门【${row.deptName}】？删除前须确保不存在下级部门与关联用户。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDeptApi(row.id);
        message.success(`已删除部门【${row.deptName}】`);
        fullDeptTree.value = [];
        await gridApi.query();
      } catch {
        // 全局拦截器已完成错误提示（如 102005 存在子部门或关联用户）
      }
    },
    title: '确认删除部门',
  });
}

async function handleModalSaved(): Promise<void> {
  fullDeptTree.value = [];
  await gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-dept-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="['system:dept:create']"
              data-testid="dept-add-btn"
              type="primary"
              @click="openCreateModal(ROOT_DEPT_ID)"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增部门
            </Button>

            <Button
              data-testid="dept-expand-toggle-btn"
              @click="handleToggleExpandAll"
            >
              <template #icon>
                <IconifyIcon
                  :icon="isAllExpanded ? 'ep:fold' : 'ep:expand'"
                  class="size-4"
                />
              </template>
              {{ isAllExpanded ? '折叠全部' : '展开全部' }}
            </Button>
          </div>
        </template>

        <template #deptName="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span
              :class="{
                'font-medium text-foreground': row.parentId === ROOT_DEPT_ID,
              }"
            >
              {{ row.deptName }}
            </span>
            <Tag v-if="row.parentId === ROOT_DEPT_ID" color="processing">
              顶级
            </Tag>
          </span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #leader="{ row }">
          <span>{{ formatDeptLeader(row) }}</span>
        </template>

        <template #phone="{ row }">
          <span class="font-mono text-foreground">{{
            formatDeptListPhone(row.phone)
          }}</span>
        </template>

        <template #email="{ row }">
          <span class="font-mono text-foreground">{{
            formatDeptListEmail(row.email)
          }}</span>
        </template>

        <template #status="{ row }">
          <Switch
            :checked="row.status === 0"
            :data-testid="`dept-status-switch-${row.id}`"
            :disabled="!canUpdateDept"
            :loading="statusUpdatingId === row.id"
            checked-children="启用"
            un-checked-children="停用"
            @change="handleToggleStatus(row)"
          />
        </template>

        <template #createTime="{ row }">
          <span class="tabular-nums">{{ row.createTime || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <span v-access:code="['system:dept:create']" class="inline-flex">
              <Tooltip
                v-if="row.status !== 0"
                placement="top"
                title="已停用部门不可挂载下级部门"
              >
                <span>
                  <Button
                    :data-testid="`dept-add-child-btn-${row.id}`"
                    disabled
                    size="small"
                    type="link"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:plus" />
                    </template>
                    新增下级
                  </Button>
                </span>
              </Tooltip>
              <Button
                v-else
                :data-testid="`dept-add-child-btn-${row.id}`"
                size="small"
                type="link"
                @click="openCreateModal(row.id)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:plus" />
                </template>
                新增下级
              </Button>
            </span>

            <Button
              v-access:code="['system:dept:update']"
              :data-testid="`dept-edit-btn-${row.id}`"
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
              v-access:code="['system:dept:delete']"
              :data-testid="`dept-delete-btn-${row.id}`"
              danger
              size="small"
              type="link"
              @click="handleDelete(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:delete" />
              </template>
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <DeptModal @saved="handleModalSaved" />
    </div>
  </Page>
</template>
