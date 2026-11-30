<script lang="ts" setup>
import type { MenuType } from '#/api';

import { Alert, Tag, Tree } from 'antdv-next';

import { TreeSelectionToolbar } from '#/components';

import { usePackageFormDrawer } from './use-package-drawer';

export type { PackageFormDrawerData } from './use-package-drawer';

/**
 * 租户套餐新增/编辑权限分配抽屉：
 * 拉取非平台专属且启用中的菜单树并执行前端二次过滤双防线，
 * 编辑保存检测到移除原绑定菜单时自动调用 `shrink-preview` 弹出受影响租户与清理范围确认框。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'PackageFormDrawer' });

const emit = defineEmits<{
  /** 套餐保存成功后触发，通知列表页刷新 */
  saved: [];
}>();

const MENU_TYPE_TAG_COLOR: Record<
  MenuType,
  'default' | 'processing' | 'success'
> = {
  C: 'success',
  F: 'default',
  M: 'processing',
};

const {
  assignableMenuTree,
  checkedMenuKeys,
  detailLoadFailed,
  Drawer,
  expandedMenuKeys,
  Form,
  handleMenuStrictlyChange,
  handleMenuTreeCheck,
  handleToggleExpandAll,
  handleToggleSelectAll,
  isAllExpanded,
  isAllSelected,
  menuCheckStrictly,
  ShrinkModal,
  submitError,
} = usePackageFormDrawer(() => {
  emit('saved');
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="pkg-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="pkg-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="pkg-detail-error"
      >
        未能加载租户套餐详情，请关闭抽屉后重试
      </div>

      <Form v-else>
        <template #menuIds>
          <div class="flex w-full flex-col gap-2">
            <Alert
              show-icon
              title="已自动排除平台专属菜单（租户管理、租户套餐、菜单管理、数据字典）及停用节点"
              type="info"
              variant="outlined"
            />

            <TreeSelectionToolbar
              v-model:strictly="menuCheckStrictly"
              :all-selected="isAllSelected"
              :expanded-all="isAllExpanded"
              test-id-prefix="pkg-menu"
              @strictly-change="handleMenuStrictlyChange"
              @toggle-expand="handleToggleExpandAll"
              @toggle-select-all="handleToggleSelectAll"
            />

            <div
              class="max-h-[300px] overflow-y-auto rounded-md border border-border bg-muted/20 p-2"
            >
              <!-- antdv-next Tree checkStrictly=true 为独立勾选，与后端 menuCheckStrictly=true（联动态）取反 -->
              <Tree
                v-if="assignableMenuTree.length > 0"
                v-model:expanded-keys="expandedMenuKeys"
                :check-strictly="!menuCheckStrictly"
                :checked-keys="checkedMenuKeys"
                :field-names="{
                  children: 'children',
                  key: 'id',
                  title: 'title',
                }"
                :selectable="false"
                :tree-data="assignableMenuTree"
                checkable
                data-testid="pkg-form-menu-tree"
                @check="handleMenuTreeCheck"
              >
                <template #titleRender="node">
                  <span
                    :data-testid="`pkg-menu-node-${node.id}`"
                    class="inline-flex items-center gap-1.5 text-xs"
                  >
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
                暂无可分发业务菜单
              </div>
            </div>
          </div>
        </template>
      </Form>
    </div>

    <ShrinkModal />
  </Drawer>
</template>
