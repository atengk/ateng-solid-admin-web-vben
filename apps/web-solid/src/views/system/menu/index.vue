<script lang="ts" setup>
import type {
  VxeGridPropTypes,
  VxeProxyQueryParams,
} from '#/adapter/vxe-table';
import type { CommonStatus, MenuQuery, MenuTreeVO } from '#/api';

import { computed, nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag, Tooltip } from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteMenuApi, getMenuTreeApi, updateMenuStatusApi } from '#/api';
import { DictTag } from '#/components';
import { refreshAccessAndRoutes } from '#/router/access';
import { preloadDicts, resolveVbenMenuIcon } from '#/utils';

import MenuFormDrawer from './components/menu-form-drawer.vue';
import {
  getDefaultChildMenuType,
  MENU_TYPE_LABEL_MAP,
  MENU_TYPE_TAG_COLOR,
  ROOT_MENU_ID,
} from './menu-helper';

/**
 * 菜单权限树管理视图（`/system/menu`）：
 * 采用无分页 `VxeTable` 树形列表呈现平台 M/C/F 权限树，集成双向兼容图标预览、平台专属标注与动态表单抽屉；
 * 每次新增、修改、启停或删除成功后即时同步重建用户权限与侧栏路由，无需刷新整页。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'SysMenu' });

const router = useRouter();
const { hasAccessByCodes } = useAccess();

const canCreateMenu = computed(() => hasAccessByCodes(['system:menu:create']));
const canUpdateMenu = computed(() => hasAccessByCodes(['system:menu:update']));
const canDeleteMenu = computed(() => hasAccessByCodes(['system:menu:delete']));
const hasRowActions = computed(
  () => canCreateMenu.value || canUpdateMenu.value || canDeleteMenu.value,
);

const fullMenuTree = ref<MenuTreeVO[]>([]);
const isAllExpanded = ref(true);
const statusUpdatingId = ref('');
let pendingExpandAll = true;

const [MenuDrawer, menuDrawerApi] = useVbenDrawer({
  connectedComponent: MenuFormDrawer,
});

function buildColumns(): VxeGridPropTypes.Columns<MenuTreeVO> {
  return [
    {
      align: 'left',
      field: 'title',
      minWidth: 210,
      slots: { default: 'title' },
      title: '名称',
      treeNode: true,
    },
    {
      field: 'menuType',
      slots: { default: 'menuType' },
      title: '类型',
      width: 78,
    },
    {
      field: 'path',
      minWidth: 130,
      slots: { default: 'path' },
      title: '路由路径',
    },
    {
      field: 'component',
      minWidth: 150,
      slots: { default: 'component' },
      title: '组件标识',
    },
    {
      field: 'perms',
      minWidth: 145,
      slots: { default: 'perms' },
      title: '权限标识',
    },
    {
      field: 'sort',
      slots: { default: 'sort' },
      title: '排序',
      width: 72,
    },
    {
      field: 'visible',
      slots: { default: 'visible' },
      title: '显隐',
      width: 82,
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 96,
    },
    {
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      visible: hasRowActions.value,
      width: 236,
    },
  ];
}

function hasActiveFilter(formValues: Record<string, unknown>): boolean {
  const title =
    typeof formValues.title === 'string' ? formValues.title.trim() : '';
  return (
    Boolean(title) ||
    formValues.status !== undefined ||
    typeof formValues.platformOnly === 'boolean'
  );
}

async function applyTreeExpansion(expanded: boolean): Promise<void> {
  await nextTick();
  await gridApi.grid?.setAllTreeExpand?.(expanded);
}

const [Grid, gridApi] = useVbenVxeGrid<MenuTreeVO, MenuQuery>({
  formOptions: {
    collapsed: false,
    schema: [
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          'data-testid': 'menu-query-title',
          placeholder: '请输入菜单或按钮名称',
        },
        fieldName: 'title',
        label: '菜单名称',
      },
      {
        component: 'EnumSelect',
        componentProps: {
          allowClear: true,
          'data-testid': 'menu-query-status',
          enumName: 'commonStatus',
          placeholder: '全部状态',
          valueType: 'number',
        },
        fieldName: 'status',
        label: '状态',
      },
      {
        component: 'Select',
        componentProps: {
          allowClear: true,
          'data-testid': 'menu-query-platform-only',
          options: [
            { label: '仅平台专属', value: true },
            { label: '租户可分发', value: false },
          ],
          placeholder: '全部归属',
        },
        fieldName: 'platformOnly',
        label: '平台归属',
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
          const title =
            typeof formValues.title === 'string'
              ? formValues.title.trim() || undefined
              : undefined;
          const status =
            formValues.status === 0 || formValues.status === 1
              ? formValues.status
              : undefined;
          const platformOnly =
            typeof formValues.platformOnly === 'boolean'
              ? formValues.platformOnly
              : undefined;

          const [, tree] = await Promise.all([
            preloadDicts(['visibleStatus']),
            getMenuTreeApi({ platformOnly, status, title }),
          ]);
          const unfiltered = !hasActiveFilter(formValues);
          if (unfiltered) {
            fullMenuTree.value = tree;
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

async function syncSidebarRoutes(): Promise<void> {
  try {
    await refreshAccessAndRoutes(router);
  } catch {
    // 侧栏动态路由即时重建失败仅降级警告，不破坏主写操作成功提示
    message.warning('菜单变更已生效，但侧边栏导航刷新失败，请稍后刷新页面');
  }
}

async function refreshAfterMenuMutation(): Promise<void> {
  fullMenuTree.value = [];
  await Promise.all([gridApi.query(), syncSidebarRoutes()]);
}

function openCreateDrawer(parent?: MenuTreeVO): void {
  menuDrawerApi
    .setData({
      initialMenuType: getDefaultChildMenuType(parent),
      initialParentId: parent?.id ?? ROOT_MENU_ID,
      menuTree: fullMenuTree.value,
      mode: 'create',
    })
    .open();
}

function openEditDrawer(row: MenuTreeVO): void {
  menuDrawerApi
    .setData({
      menuId: row.id,
      menuTree: fullMenuTree.value,
      mode: 'edit',
    })
    .open();
}

function handleToggleStatus(row: MenuTreeVO): void {
  if (!canUpdateMenu.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}菜单【${row.title}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateMenuStatusApi(row.id, nextStatus);
        message.success(`已${actionText}菜单【${row.title}】`);
        await refreshAfterMenuMutation();
      } catch {
        // 全局拦截器已完成异常提示，保留当前列表状态
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: '操作确认',
  });
}

function handleDelete(row: MenuTreeVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除节点【${row.title}】吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMenuApi(row.id);
        message.success(`已删除节点【${row.title}】`);
        await refreshAfterMenuMutation();
      } catch {
        // 全局拦截器已完成异常提示（如 102005 存在子节点或被角色/套餐引用）
      }
    },
    title: '删除确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-menu-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canCreateMenu"
              data-testid="menu-add-btn"
              type="primary"
              @click="openCreateDrawer()"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增菜单
            </Button>

            <Button
              data-testid="menu-expand-toggle-btn"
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

        <template #title="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <IconifyIcon
              v-if="resolveVbenMenuIcon(row.icon)"
              :data-resolved-icon="resolveVbenMenuIcon(row.icon)"
              :icon="resolveVbenMenuIcon(row.icon)!"
              class="size-4 text-muted-foreground"
            />
            <span class="font-medium text-foreground">{{ row.title }}</span>
            <Tag v-if="row.platformOnly" color="warning">平台专属</Tag>
            <Tag v-if="row.isExternal" color="default">外链</Tag>
          </span>
        </template>

        <template #menuType="{ row }">
          <Tag :color="MENU_TYPE_TAG_COLOR[row.menuType]">
            {{ MENU_TYPE_LABEL_MAP[row.menuType] }}
          </Tag>
        </template>

        <template #path="{ row }">
          <span class="font-mono text-muted-foreground">{{
            row.path || '--'
          }}</span>
        </template>

        <template #component="{ row }">
          <span v-if="row.name || row.component" class="font-mono">
            {{ row.name ? `${row.name} · ` : '' }}{{ row.component || '' }}
          </span>
          <span v-else class="text-muted-foreground">--</span>
        </template>

        <template #perms="{ row }">
          <code v-if="row.perms" class="font-mono text-xs text-foreground">
            {{ row.perms }}
          </code>
          <span v-else class="text-muted-foreground">--</span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #visible="{ row }">
          <DictTag
            v-if="row.menuType !== 'F'"
            code="visibleStatus"
            :value="row.visible"
          />
          <span v-else class="text-muted-foreground">--</span>
        </template>

        <template #status="{ row }">
          <Switch
            :checked="row.status === 0"
            :data-testid="`menu-status-switch-${row.id}`"
            :disabled="!canUpdateMenu"
            :loading="statusUpdatingId === row.id"
            checked-children="启用"
            un-checked-children="停用"
            @change="handleToggleStatus(row)"
          />
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <span
              v-if="canCreateMenu && row.menuType !== 'F'"
              class="inline-flex"
            >
              <Tooltip
                v-if="row.status !== 0"
                placement="top"
                title="已停用菜单不可挂载下级节点"
              >
                <span>
                  <Button
                    :data-testid="`menu-add-child-btn-${row.id}`"
                    disabled
                    size="small"
                    type="link"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:plus" />
                    </template>
                    新增
                  </Button>
                </span>
              </Tooltip>
              <Button
                v-else
                :data-testid="`menu-add-child-btn-${row.id}`"
                size="small"
                type="link"
                @click="openCreateDrawer(row)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:plus" />
                </template>
                新增
              </Button>
            </span>

            <Button
              v-if="canUpdateMenu"
              :data-testid="`menu-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:edit" />
              </template>
              编辑
            </Button>

            <Button
              v-if="canDeleteMenu"
              :data-testid="`menu-delete-btn-${row.id}`"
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

      <MenuDrawer @saved="refreshAfterMenuMutation" />
    </div>
  </Page>
</template>
