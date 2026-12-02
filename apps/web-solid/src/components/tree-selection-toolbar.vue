<script lang="ts" setup>
import type { TreeSelectionToolbarProps } from './types';

import { Button, Checkbox } from 'antdv-next';

/**
 * 树形权限选择器顶部工具栏：提供一键展开/折叠、全选/全不选及父子联动双向开关。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'TreeSelectionToolbar' });

const props = defineProps<TreeSelectionToolbarProps>();

const emit = defineEmits<{
  /** 切换父子联动状态后触发（用于重算叶子回显或已选节点） */
  strictlyChange: [value: boolean];
  /** 切换全部展开或折叠 */
  toggleExpand: [];
  /** 切换全选或全不选 */
  toggleSelectAll: [];
}>();

const strictly = defineModel<boolean>('strictly', { default: false });

function handleStrictlyUpdate(checked: unknown): void {
  const next = Boolean(checked);
  strictly.value = next;
  emit('strictlyChange', next);
}
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <Button
        :data-testid="`${props.testIdPrefix}-expand-btn`"
        size="small"
        @click="emit('toggleExpand')"
      >
        {{ props.expandedAll ? '折叠全部' : '展开全部' }}
      </Button>
      <Button
        :data-testid="`${props.testIdPrefix}-select-all-btn`"
        size="small"
        @click="emit('toggleSelectAll')"
      >
        {{ props.allSelected ? '全不选' : '全选' }}
      </Button>
    </div>

    <Checkbox
      :checked="strictly"
      :data-testid="`${props.testIdPrefix}-strictly`"
      @update:checked="handleStrictlyUpdate"
    >
      父子联动
    </Checkbox>
  </div>
</template>
