<script lang="ts" setup>
import type { TreeProps } from 'antdv-next';

import type { MenuTreeVO, MenuType, RoleSaveRequest } from '#/api';

import { computed, nextTick, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { Alert, message, Tag, Tree } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createRoleApi,
  getRoleDetailApi,
  getRoleGrantableMenuTreeApi,
  resolveContextualErrorMessage,
  updateRoleApi,
} from '#/api';
import { TreeSelectionToolbar } from '#/components';
import {
  collectTreeNodeIds,
  isTreeAllSelected,
  normalizeUniqueTreeIds,
  preloadDicts,
} from '#/utils';

import { createRoleFormSchema } from '../role-config';
import {
  collectSubmittedMenuIds,
  resolveInitialCheckedMenuKeys,
} from '../role-helper';

/**
 * 角色新增与编辑权限分配抽屉：
 * 集成租户套餐收敛后的可授权菜单树，处理联动态叶子节点精确回显、半选父目录合并提交与保留编码校验。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'RoleFormDrawer' });

const emit = defineEmits<{
  /** 角色保存成功后触发，通知列表页刷新 */
  saved: [];
}>();

/** 角色抽屉打开入参载荷 */
export interface RoleFormDrawerData {
  /** 抽屉操作模式（新增或编辑） */
  mode: 'create' | 'edit';
  /** 编辑模式下的目标角色主键 */
  roleId?: string;
}

const MENU_TYPE_TAG_COLOR: Record<
  MenuType,
  'default' | 'processing' | 'success'
> = {
  C: 'success',
  F: 'default',
  M: 'processing',
};

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const grantableMenuTree = ref<MenuTreeVO[]>([]);
const checkedMenuKeys = ref<string[]>([]);
const halfCheckedMenuKeys = ref<string[]>([]);
const expandedMenuKeys = ref<string[]>([]);
const menuCheckStrictly = ref(true);
const detailLoadFailed = ref(false);
const submitError = ref('');

let openSeq = 0;

const allMenuIds = computed<string[]>(() =>
  collectTreeNodeIds(grantableMenuTree.value),
);

const isAllExpanded = computed<boolean>(
  () =>
    allMenuIds.value.length > 0 &&
    expandedMenuKeys.value.length >= allMenuIds.value.length,
);

const isAllSelected = computed<boolean>(() =>
  isTreeAllSelected(
    grantableMenuTree.value,
    checkedMenuKeys.value,
    menuCheckStrictly.value,
  ),
);

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 88,
  },
  layout: 'horizontal',
  schema: createRoleFormSchema(),
  showDefaultActions: false,
});

function handleToggleExpandAll(): void {
  expandedMenuKeys.value = isAllExpanded.value ? [] : [...allMenuIds.value];
}

function handleToggleSelectAll(): void {
  if (isAllSelected.value) {
    checkedMenuKeys.value = [];
    halfCheckedMenuKeys.value = [];
    return;
  }
  checkedMenuKeys.value = resolveInitialCheckedMenuKeys(
    grantableMenuTree.value,
    allMenuIds.value,
    menuCheckStrictly.value,
  );
  halfCheckedMenuKeys.value = [];
}

function handleMenuStrictlyChange(nextLinked: boolean): void {
  const preservedIds = collectSubmittedMenuIds(
    grantableMenuTree.value,
    checkedMenuKeys.value,
    halfCheckedMenuKeys.value,
    !nextLinked,
  );
  checkedMenuKeys.value = resolveInitialCheckedMenuKeys(
    grantableMenuTree.value,
    preservedIds,
    nextLinked,
  );
  halfCheckedMenuKeys.value = [];
}

const handleMenuTreeCheck: NonNullable<TreeProps['onCheck']> = (
  checked,
  info,
) => {
  if (Array.isArray(checked)) {
    checkedMenuKeys.value = normalizeUniqueTreeIds(checked.map(String));
    halfCheckedMenuKeys.value = normalizeUniqueTreeIds(
      (info?.halfCheckedKeys ?? []).map(String),
    );
  } else {
    checkedMenuKeys.value = normalizeUniqueTreeIds(
      (checked?.checked ?? []).map(String),
    );
    halfCheckedMenuKeys.value = [];
  }
};

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  grantableMenuTree.value = [];
  checkedMenuKeys.value = [];
  halfCheckedMenuKeys.value = [];
  expandedMenuKeys.value = [];
  menuCheckStrictly.value = true;
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Drawer, drawerApi] = useVbenDrawer<RoleFormDrawerData>({
  cancelText: '取消',
  class: 'w-[540px]',
  confirmText: '保存角色',
  destroyOnClose: true,
  onClosed: () => {
    resetLocalState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void initializeDrawer();
    }
  },
});

async function initializeDrawer(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = drawerApi.getData() ?? { mode: 'create' };

  resetLocalState();
  mode.value = data.mode;

  drawerApi.setState({
    confirmLoading: false,
    loading: true,
    showConfirmButton: false,
    title: data.mode === 'edit' ? '编辑角色' : '新增角色',
  });

  try {
    const [, tree, detail] = await Promise.all([
      preloadDicts(['commonStatus']),
      getRoleGrantableMenuTreeApi(),
      data.mode === 'edit' && data.roleId
        ? getRoleDetailApi(data.roleId)
        : Promise.resolve(null),
    ]);

    if (currentSeq !== openSeq) {
      return;
    }

    grantableMenuTree.value = tree;
    expandedMenuKeys.value = collectTreeNodeIds(tree);

    if (detail) {
      editingId.value = detail.id;
      const linked = Boolean(detail.menuCheckStrictly);
      menuCheckStrictly.value = linked;
      checkedMenuKeys.value = resolveInitialCheckedMenuKeys(
        tree,
        detail.menuIds,
        linked,
      );
      halfCheckedMenuKeys.value = [];

      await nextTick();
      await formApi.setValues({
        remark: detail.remark ?? '',
        roleKey: detail.roleKey ?? '',
        roleName: detail.roleName ?? '',
        sort: detail.sort ?? 0,
        status: detail.status ?? 0,
      });
    } else {
      await nextTick();
      await formApi.reset({
        values: {
          remark: '',
          roleKey: '',
          roleName: '',
          sort: 0,
          status: 0,
        },
      });
    }

    await formApi.clearValidation();
    if (currentSeq === openSeq) {
      drawerApi.setState({ loading: false, showConfirmButton: true });
    }
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载角色信息失败，请关闭重试',
    );
    drawerApi.setState({ loading: false, showConfirmButton: false });
  }
}

async function handleConfirm(): Promise<void> {
  if (detailLoadFailed.value) {
    return;
  }
  const { valid } = await formApi.validate();
  if (!valid) {
    return;
  }

  const values = await formApi.getValues();
  const payload: RoleSaveRequest = {
    id: mode.value === 'edit' ? editingId.value : undefined,
    menuCheckStrictly: menuCheckStrictly.value,
    menuIds: collectSubmittedMenuIds(
      grantableMenuTree.value,
      checkedMenuKeys.value,
      halfCheckedMenuKeys.value,
      menuCheckStrictly.value,
    ),
    remark: String(values.remark ?? '').trim() || null,
    roleKey: String(values.roleKey ?? '').trim(),
    roleName: String(values.roleName ?? '').trim(),
    sort: Number(values.sort ?? 0),
    status: values.status === 1 ? 1 : 0,
  };

  submitError.value = '';
  drawerApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateRoleApi(payload, { silentError: true });
      message.success(`已保存角色【${payload.roleName}】`);
    } else {
      await createRoleApi(payload, { silentError: true });
      message.success(`已新增角色【${payload.roleName}】`);
    }
    emit('saved');
    await drawerApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存角色失败，请核对后重试',
    );
  } finally {
    drawerApi.unlock();
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="role-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="role-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="role-detail-error"
      >
        未能加载角色详情，请关闭抽屉后重试
      </div>

      <Form v-else>
        <template #menuIds>
          <div class="flex w-full flex-col gap-2">
            <TreeSelectionToolbar
              v-model:strictly="menuCheckStrictly"
              :all-selected="isAllSelected"
              :expanded-all="isAllExpanded"
              test-id-prefix="role-menu"
              @strictly-change="handleMenuStrictlyChange"
              @toggle-expand="handleToggleExpandAll"
              @toggle-select-all="handleToggleSelectAll"
            />

            <div
              class="max-h-[280px] overflow-y-auto rounded-md border border-border bg-muted/20 p-2"
            >
              <!-- antdv-next Tree checkStrictly=true 为独立勾选，与后端 menuCheckStrictly=true（联动态）取反 -->
              <Tree
                v-if="grantableMenuTree.length > 0"
                v-model:expanded-keys="expandedMenuKeys"
                :check-strictly="!menuCheckStrictly"
                :checked-keys="checkedMenuKeys"
                :field-names="{
                  children: 'children',
                  key: 'id',
                  title: 'title',
                }"
                :selectable="false"
                :tree-data="grantableMenuTree"
                checkable
                data-testid="role-form-menu-tree"
                @check="handleMenuTreeCheck"
              >
                <template #titleRender="node">
                  <span class="inline-flex items-center gap-1.5 text-xs">
                    <span class="text-foreground">{{ node.title }}</span>
                    <Tag
                      v-if="node.menuType"
                      :color="MENU_TYPE_TAG_COLOR[node.menuType as MenuType]"
                    >
                      {{ node.menuType }}
                    </Tag>
                  </span>
                </template>
              </Tree>
              <div
                v-else
                class="py-6 text-center text-xs text-muted-foreground"
              >
                暂无可授权菜单
              </div>
            </div>
          </div>
        </template>
      </Form>
    </div>
  </Drawer>
</template>
