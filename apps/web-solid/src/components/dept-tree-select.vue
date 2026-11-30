<script lang="ts" setup>
import type { DeptTreeSelectProps } from './types';

import type { DeptTreeVO } from '#/api';

import { computed, onMounted, ref, watch } from 'vue';

import { TreeSelect } from 'antdv-next';

import { getDeptOptionsApi } from '#/api';
import { buildDeptSelectorOptions } from '#/utils';

import {
  attachTreeSelectNodeTitle,
  renderStatusTreeNodeTitle,
} from './tree-select-title';

/**
 * 部门树形下拉选择器：
 * 既可脱离外部数据源自动请求 `/admin/system/dept/options`（供用户/筛选表单使用），
 * 也支持消费外部完整树并禁用自身及子孙节点防止自环（供部门编辑弹窗使用）。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'DeptTreeSelect' });

const props = withDefaults(defineProps<DeptTreeSelectProps>(), {
  allowClear: true,
  currentParentId: undefined,
  disabled: false,
  excludeDeptId: undefined,
  includeRoot: false,
  onlyActive: true,
  placeholder: '请选择部门',
  rootLabel: '顶级部门',
  treeData: undefined,
});

const modelValue = defineModel<string | undefined>('value');

const remoteTree = ref<DeptTreeVO[]>([]);
const loading = ref(false);
let loadSeq = 0;

const sourceTree = computed<DeptTreeVO[]>(() =>
  props.treeData === undefined ? remoteTree.value : props.treeData,
);

const treeOptions = computed(() =>
  attachTreeSelectNodeTitle(
    buildDeptSelectorOptions(sourceTree.value, {
      currentParentId: props.currentParentId,
      excludeDeptId: props.excludeDeptId,
      includeRoot: props.includeRoot,
      onlyActive: props.onlyActive,
      rootLabel: props.rootLabel,
    }),
    renderStatusTreeNodeTitle,
  ),
);

async function loadRemoteOptions(): Promise<void> {
  loadSeq += 1;
  const currentSeq = loadSeq;
  loading.value = true;
  try {
    const list = await getDeptOptionsApi();
    if (currentSeq === loadSeq) {
      remoteTree.value = list;
    }
  } catch {
    if (currentSeq === loadSeq) {
      remoteTree.value = [];
    }
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

watch(
  () => props.treeData,
  (externalTree) => {
    if (externalTree === undefined && remoteTree.value.length === 0) {
      void loadRemoteOptions();
    }
  },
);

onMounted(() => {
  if (props.treeData === undefined) {
    void loadRemoteOptions();
  }
});

function handleUpdateValue(nextValue: unknown): void {
  modelValue.value =
    typeof nextValue === 'string' && nextValue.trim() ? nextValue : undefined;
}
</script>

<template>
  <TreeSelect
    :allow-clear="props.allowClear"
    :disabled="props.disabled"
    :field-names="{ children: 'children', label: 'title', value: 'id' }"
    :loading="loading"
    :placeholder="props.placeholder"
    :show-search="{ treeNodeFilterProp: 'label' }"
    :tree-data="treeOptions"
    :value="modelValue"
    class="w-full"
    data-testid="dept-tree-select"
    tree-default-expand-all
    tree-node-label-prop="label"
    @update:value="handleUpdateValue"
  />
</template>
