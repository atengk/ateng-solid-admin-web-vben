<script lang="ts" setup>
import type { TreeProps } from 'antdv-next';

import type { DeptTreeVO } from '#/api';

import { computed, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Input, Tree } from 'antdv-next';

import { collectTreeNodeIds } from '#/utils';

import { filterDeptTreeByKeyword } from '../user-helper';

/**
 * 用户管理左侧部门树过滤边栏：
 * 支持部门关键字实时过滤与点击节点按部门子树联动筛选右侧用户列表。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'UserDeptSidebar' });

const props = defineProps<{
  /** 当前激活筛选的部门主键（用于同步高亮及控制全部重置按钮显隐） */
  activeDeptId?: string;
  /** 当前租户正常部门树数据 */
  deptTree: DeptTreeVO[];
}>();

const emit = defineEmits<{
  /** 重置部门筛选恢复全租户视图事件 */
  clear: [];
  /** 选中部门节点筛选用户事件 */
  select: [dept: { deptName: string; id: string }];
}>();

const keyword = ref('');
const expandedKeys = ref<string[]>([]);

const filteredDeptTree = computed<DeptTreeVO[]>(() =>
  filterDeptTreeByKeyword(props.deptTree, keyword.value),
);

const selectedKeys = computed<string[]>(() =>
  props.activeDeptId ? [props.activeDeptId] : [],
);

watch(
  filteredDeptTree,
  (tree) => {
    expandedKeys.value = collectTreeNodeIds(tree);
  },
  { immediate: true },
);

function findDeptNameById(
  nodes: readonly DeptTreeVO[],
  targetId: string,
): string {
  for (const node of nodes) {
    if (node.id === targetId) {
      return node.deptName;
    }
    if (node.children?.length) {
      const found = findDeptNameById(node.children, targetId);
      if (found) {
        return found;
      }
    }
  }
  return '';
}

const handleSelect: NonNullable<TreeProps['onSelect']> = (keys) => {
  const targetId = keys[0] === undefined ? '' : String(keys[0]).trim();
  if (!targetId) {
    return;
  }
  const deptName = findDeptNameById(props.deptTree, targetId);
  emit('select', { deptName, id: targetId });
};
</script>

<template>
  <aside
    class="flex h-full flex-col gap-2.5 rounded-lg border border-border bg-card p-3"
    data-testid="user-dept-tree-panel"
  >
    <div class="flex items-center justify-between">
      <span class="text-sm font-medium text-foreground">部门架构</span>
      <Button
        v-if="props.activeDeptId"
        data-testid="user-dept-reset-btn"
        size="small"
        type="link"
        @click="emit('clear')"
      >
        全部
      </Button>
    </div>

    <Input
      v-model:value="keyword"
      allow-clear
      data-testid="user-dept-search"
      placeholder="过滤部门名称"
      size="small"
    >
      <template #prefix>
        <IconifyIcon class="size-3.5 text-muted-foreground" icon="ep:search" />
      </template>
    </Input>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <Tree
        v-if="filteredDeptTree.length > 0"
        v-model:expanded-keys="expandedKeys"
        block-node
        :field-names="{
          children: 'children',
          key: 'id',
          title: 'deptName',
        }"
        :selected-keys="selectedKeys"
        :tree-data="filteredDeptTree"
        data-testid="user-dept-tree"
        @select="handleSelect"
      />
      <div v-else class="py-8 text-center text-xs text-muted-foreground">
        暂无匹配部门节点
      </div>
    </div>
  </aside>
</template>
