<script lang="ts" setup>
import type { TreeProps } from 'antdv-next';

import type { DataScopeValue, DeptTreeVO, RoleDataScopeRequest } from '#/api';

import { computed, ref, watch } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message, Tree } from 'antdv-next';

import {
  getDeptOptionsApi,
  getRoleDetailApi,
  resolveContextualErrorMessage,
  updateRoleDataScopeApi,
} from '#/api';
import { EnumSelect, TreeSelectionToolbar } from '#/components';
import {
  collectLinkedFullCheckedIds,
  collectTreeNodeIds,
  isTreeAllSelected,
  normalizeUniqueTreeIds,
  preloadDicts,
  resolveInitialCheckedTreeKeys,
} from '#/utils';

import { DATA_SCOPE_CUSTOM, validateCustomDataScope } from '../role-helper';

/**
 * 角色 5 级 `@DataScope` 数据权限分配弹窗：
 * 仅当选择 `CUSTOM`（2）自定部门权限时动态展示部门权限树，
 * 支持联动态叶子精确回显、联动切换同步及至少勾选 1 个部门的强校验。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'RoleDataScopeModal' });

const emit = defineEmits<{
  /** 数据权限更新成功后触发，通知角色列表刷新 */
  saved: [];
}>();

/** 数据权限弹窗打开入参载荷 */
export interface RoleDataScopeModalData {
  /** 目标角色雪花主键 */
  roleId: string;
}

const roleId = ref('');
const roleName = ref('');
const roleKey = ref('');
const dataScope = ref<DataScopeValue>(1);
const deptCheckStrictly = ref(false);
const deptTreeOptions = ref<DeptTreeVO[]>([]);
const checkedDeptKeys = ref<string[]>([]);
const expandedDeptKeys = ref<string[]>([]);
const detailLoadFailed = ref(false);
const submitError = ref('');
const treeValidationError = ref('');

let openSeq = 0;

const allDeptIds = computed<string[]>(() =>
  collectTreeNodeIds(deptTreeOptions.value),
);

const isAllExpanded = computed<boolean>(
  () =>
    allDeptIds.value.length > 0 &&
    expandedDeptKeys.value.length >= allDeptIds.value.length,
);

const isAllSelected = computed<boolean>(() =>
  isTreeAllSelected(
    deptTreeOptions.value,
    checkedDeptKeys.value,
    deptCheckStrictly.value,
  ),
);

watch(dataScope, () => {
  treeValidationError.value = '';
  submitError.value = '';
});

function handleToggleExpandAll(): void {
  expandedDeptKeys.value = isAllExpanded.value ? [] : [...allDeptIds.value];
}

function handleToggleSelectAll(): void {
  treeValidationError.value = '';
  if (isAllSelected.value) {
    checkedDeptKeys.value = [];
    return;
  }
  checkedDeptKeys.value = resolveInitialCheckedTreeKeys(
    deptTreeOptions.value,
    allDeptIds.value,
    deptCheckStrictly.value,
  );
}

function handleDeptStrictlyChange(nextLinked: boolean): void {
  const preservedIds = collectLinkedFullCheckedIds(
    deptTreeOptions.value,
    checkedDeptKeys.value,
    !nextLinked,
  );
  checkedDeptKeys.value = resolveInitialCheckedTreeKeys(
    deptTreeOptions.value,
    preservedIds,
    nextLinked,
  );
}

const handleDeptTreeCheck: NonNullable<TreeProps['onCheck']> = (checked) => {
  checkedDeptKeys.value = Array.isArray(checked)
    ? normalizeUniqueTreeIds(checked.map(String))
    : normalizeUniqueTreeIds((checked?.checked ?? []).map(String));
  if (treeValidationError.value && checkedDeptKeys.value.length > 0) {
    treeValidationError.value = '';
  }
};

function resetLocalState(): void {
  roleId.value = '';
  roleName.value = '';
  roleKey.value = '';
  dataScope.value = 1;
  deptCheckStrictly.value = false;
  deptTreeOptions.value = [];
  checkedDeptKeys.value = [];
  expandedDeptKeys.value = [];
  detailLoadFailed.value = false;
  submitError.value = '';
  treeValidationError.value = '';
}

const [Modal, modalApi] = useVbenModal<RoleDataScopeModalData>({
  cancelText: '取消',
  class: 'w-[520px]',
  confirmText: '保存权限',
  destroyOnClose: true,
  onClosed: () => {
    resetLocalState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void initializeModal();
    }
  },
});

async function initializeModal(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = modalApi.getData();

  resetLocalState();
  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: '分配数据权限',
  });

  if (!data?.roleId) {
    detailLoadFailed.value = true;
    submitError.value = '缺少目标角色标识，无法加载数据权限';
    modalApi.setState({ confirmDisabled: true, loading: false });
    return;
  }

  try {
    const [, depts, detail] = await Promise.all([
      preloadDicts(['dataScopeType']),
      getDeptOptionsApi(),
      getRoleDetailApi(data.roleId),
    ]);

    if (currentSeq !== openSeq) {
      return;
    }

    roleId.value = detail.id;
    roleName.value = detail.roleName;
    roleKey.value = detail.roleKey;
    dataScope.value = detail.dataScope;
    const linked = Boolean(detail.deptCheckStrictly);
    deptCheckStrictly.value = linked;
    deptTreeOptions.value = depts;
    checkedDeptKeys.value = resolveInitialCheckedTreeKeys(
      depts,
      detail.deptIds,
      linked,
    );
    expandedDeptKeys.value = collectTreeNodeIds(depts);

    modalApi.setState({ confirmDisabled: false, loading: false });
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载角色数据权限失败，请关闭重试',
    );
    modalApi.setState({ confirmDisabled: true, loading: false });
  }
}

async function handleConfirm(): Promise<void> {
  if (detailLoadFailed.value || !roleId.value) {
    return;
  }
  submitError.value = '';
  treeValidationError.value = '';

  const deptIds =
    dataScope.value === DATA_SCOPE_CUSTOM
      ? collectLinkedFullCheckedIds(
          deptTreeOptions.value,
          checkedDeptKeys.value,
          deptCheckStrictly.value,
        )
      : [];
  const validationError = validateCustomDataScope(dataScope.value, deptIds);
  if (validationError) {
    treeValidationError.value = validationError;
    return;
  }

  const payload: RoleDataScopeRequest = {
    dataScope: dataScope.value,
    deptCheckStrictly: deptCheckStrictly.value,
    deptIds,
  };

  modalApi.lock();
  try {
    await updateRoleDataScopeApi(roleId.value, payload, { silentError: true });
    message.success(`已更新角色【${roleName.value}】的数据权限`);
    emit('saved');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '分配角色数据权限失败，请稍后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="role-data-scope-modal">
      <Alert
        v-if="submitError"
        data-testid="role-data-scope-api-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="role-data-scope-detail-error"
      >
        未能加载角色数据权限详情，请关闭弹窗后重试
      </div>

      <div v-else class="flex flex-col gap-3 text-sm">
        <div
          class="grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-2 rounded-md border border-border bg-muted/20 px-3 py-2.5"
        >
          <span class="text-muted-foreground">角色名称</span>
          <span class="font-medium text-foreground">{{
            roleName || '--'
          }}</span>
          <span class="text-muted-foreground">角色编码</span>
          <span class="font-mono text-muted-foreground">{{
            roleKey || '--'
          }}</span>
        </div>

        <div class="grid grid-cols-[80px_1fr] items-center gap-x-3">
          <span class="text-foreground">权限范围</span>
          <EnumSelect
            v-model:value="dataScope"
            :allow-clear="false"
            data-testid="role-data-scope-select"
            enum-name="dataScopeType"
            placeholder="请选择数据权限范围"
            value-type="number"
          />
        </div>

        <div
          v-if="dataScope === DATA_SCOPE_CUSTOM"
          class="grid grid-cols-[80px_1fr] items-start gap-x-3"
        >
          <span class="pt-1 text-foreground">自定部门</span>
          <div class="flex flex-col gap-2">
            <TreeSelectionToolbar
              v-model:strictly="deptCheckStrictly"
              :all-selected="isAllSelected"
              :expanded-all="isAllExpanded"
              test-id-prefix="role-dept"
              @strictly-change="handleDeptStrictlyChange"
              @toggle-expand="handleToggleExpandAll"
              @toggle-select-all="handleToggleSelectAll"
            />

            <Alert
              v-if="treeValidationError"
              data-testid="role-data-scope-error"
              show-icon
              :title="treeValidationError"
              type="error"
              variant="outlined"
            />

            <div
              class="max-h-[240px] overflow-y-auto rounded-md border border-border bg-muted/20 p-2"
            >
              <!-- antdv-next Tree checkStrictly=true 为独立勾选，与后端 deptCheckStrictly=true（联动态）取反 -->
              <Tree
                v-if="deptTreeOptions.length > 0"
                v-model:expanded-keys="expandedDeptKeys"
                :check-strictly="!deptCheckStrictly"
                :checked-keys="checkedDeptKeys"
                :field-names="{
                  children: 'children',
                  key: 'id',
                  title: 'deptName',
                }"
                :selectable="false"
                :tree-data="deptTreeOptions"
                checkable
                data-testid="role-data-scope-dept-tree"
                @check="handleDeptTreeCheck"
              />
              <div
                v-else
                class="py-6 text-center text-xs text-muted-foreground"
              >
                暂无可用部门节点
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Modal>
</template>
