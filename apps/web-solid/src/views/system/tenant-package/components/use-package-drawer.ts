import type { TreeProps } from 'antdv-next';

import type { MenuTreeVO, TenantPackageSaveRequest } from '#/api';

import { computed, nextTick, ref } from 'vue';

import { useVbenDrawer, useVbenModal } from '@vben/common-ui';

import { message } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createTenantPackageApi,
  getMenuTreeApi,
  getTenantPackageDetailApi,
  previewPackageShrinkApi,
  resolveContextualErrorMessage,
  updateTenantPackageApi,
} from '#/api';
import {
  collectSubmittedTreeIds,
  collectTreeNodeIds,
  isTreeAllSelected,
  normalizeUniqueTreeIds,
  preloadDicts,
  resolveInitialCheckedTreeKeys,
} from '#/utils';

import {
  createPackageFormSchema,
  toTenantPackageFormState,
} from '../tenant-package-config';
import {
  buildTenantPackageSavePayload,
  filterPackageAssignableMenus,
  hasRemovedMenuIds,
} from '../tenant-package-helper';
import PackageShrinkConfirmModal from './package-shrink-confirm-modal.vue';

/**
 * 租户套餐抽屉状态机、权限树联动及缩减影响预览编排函数。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 套餐抽屉打开入参载荷 */
export interface PackageFormDrawerData {
  /** 抽屉操作模式（新增或编辑） */
  mode: 'create' | 'edit';
  /** 编辑模式下的目标套餐雪花主键 */
  packageId?: string;
}

/**
 * 封装租户套餐抽屉表单校验、菜单树受控回显及缩减二次确认逻辑。
 *
 * @param onSaved 套餐保存成功后回调
 * @returns 抽屉实例、表单实例及菜单树控制状态
 */
export function usePackageFormDrawer(onSaved: () => void) {
  const mode = ref<'create' | 'edit'>('create');
  const editingId = ref<string | undefined>(undefined);
  const assignableMenuTree = ref<MenuTreeVO[]>([]);
  const originalMenuIds = ref<string[]>([]);
  const checkedMenuKeys = ref<string[]>([]);
  const halfCheckedMenuKeys = ref<string[]>([]);
  const expandedMenuKeys = ref<string[]>([]);
  const menuCheckStrictly = ref(true);
  const detailLoadFailed = ref(false);
  const submitError = ref('');
  const pendingShrinkPayload = ref<null | TenantPackageSaveRequest>(null);

  let openSeq = 0;

  const allMenuIds = computed<string[]>(() =>
    collectTreeNodeIds(assignableMenuTree.value),
  );

  const isAllExpanded = computed<boolean>(
    () =>
      allMenuIds.value.length > 0 &&
      expandedMenuKeys.value.length >= allMenuIds.value.length,
  );

  const isAllSelected = computed<boolean>(() =>
    isTreeAllSelected(
      assignableMenuTree.value,
      checkedMenuKeys.value,
      menuCheckStrictly.value,
    ),
  );

  const [ShrinkModal, shrinkModalApi] = useVbenModal({
    connectedComponent: PackageShrinkConfirmModal,
  });

  const [Form, formApi] = useVbenForm({
    commonConfig: { componentProps: { class: 'w-full' }, labelWidth: 88 },
    layout: 'horizontal',
    schema: createPackageFormSchema(),
    showDefaultActions: false,
  });

  function resetLocalState(): void {
    mode.value = 'create';
    editingId.value = undefined;
    assignableMenuTree.value = [];
    originalMenuIds.value = [];
    checkedMenuKeys.value = [];
    halfCheckedMenuKeys.value = [];
    expandedMenuKeys.value = [];
    menuCheckStrictly.value = true;
    detailLoadFailed.value = false;
    submitError.value = '';
    pendingShrinkPayload.value = null;
  }

  function handleToggleExpandAll(): void {
    expandedMenuKeys.value = isAllExpanded.value ? [] : [...allMenuIds.value];
  }

  function handleToggleSelectAll(): void {
    if (isAllSelected.value) {
      checkedMenuKeys.value = [];
      halfCheckedMenuKeys.value = [];
      return;
    }
    checkedMenuKeys.value = resolveInitialCheckedTreeKeys(
      assignableMenuTree.value,
      allMenuIds.value,
      menuCheckStrictly.value,
    );
    halfCheckedMenuKeys.value = [];
  }

  function handleMenuStrictlyChange(nextLinked: boolean): void {
    const preservedIds = collectSubmittedTreeIds(
      assignableMenuTree.value,
      checkedMenuKeys.value,
      halfCheckedMenuKeys.value,
      !nextLinked,
    );
    checkedMenuKeys.value = resolveInitialCheckedTreeKeys(
      assignableMenuTree.value,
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

  async function initializeDrawer(data: PackageFormDrawerData): Promise<void> {
    openSeq += 1;
    const currentSeq = openSeq;

    resetLocalState();
    mode.value = data.mode;

    drawerApi.setState({
      confirmLoading: false,
      loading: true,
      showConfirmButton: false,
      title: data.mode === 'edit' ? '编辑租户套餐' : '新增租户套餐',
    });

    try {
      const [, rawTree, detail] = await Promise.all([
        preloadDicts(['commonStatus']),
        getMenuTreeApi({ platformOnly: false, status: 0 }),
        data.mode === 'edit' && data.packageId
          ? getTenantPackageDetailApi(data.packageId)
          : Promise.resolve(null),
      ]);

      if (currentSeq !== openSeq) {
        return;
      }

      const cleanTree = filterPackageAssignableMenus(rawTree);
      assignableMenuTree.value = cleanTree;
      expandedMenuKeys.value = collectTreeNodeIds(cleanTree);

      if (detail) {
        editingId.value = detail.id;
        const linked = detail.menuCheckStrictly;
        menuCheckStrictly.value = linked;
        originalMenuIds.value = [...detail.menuIds];
        checkedMenuKeys.value = resolveInitialCheckedTreeKeys(
          cleanTree,
          detail.menuIds,
          linked,
        );
        halfCheckedMenuKeys.value = [];

        await nextTick();
        await formApi.setValues({
          packageName: detail.packageName ?? '',
          remark: detail.remark ?? '',
          status: detail.status ?? 0,
        });
      } else {
        await nextTick();
        await formApi.reset({
          values: {
            packageName: '',
            remark: '',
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
        '加载租户套餐信息失败，请关闭重试',
      );
      drawerApi.setState({ loading: false, showConfirmButton: false });
    }
  }

  async function executePendingShrinkSave(): Promise<boolean> {
    const payload = pendingShrinkPayload.value;
    if (!payload) {
      return false;
    }
    try {
      await updateTenantPackageApi(payload, { silentError: true });
      message.success(
        `已保存租户套餐【${payload.packageName}】，并同步裁剪关联租户越界权限`,
      );
      pendingShrinkPayload.value = null;
      onSaved();
      await drawerApi.close();
      return true;
    } catch (error) {
      submitError.value = resolveContextualErrorMessage(
        error,
        '保存租户套餐失败，请核对后重试',
      );
      pendingShrinkPayload.value = null;
      return false;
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
    const submittedMenuIds = collectSubmittedTreeIds(
      assignableMenuTree.value,
      checkedMenuKeys.value,
      halfCheckedMenuKeys.value,
      menuCheckStrictly.value,
    );
    const payload = buildTenantPackageSavePayload(
      mode.value,
      toTenantPackageFormState(
        editingId.value,
        menuCheckStrictly.value,
        values,
      ),
      submittedMenuIds,
    );

    submitError.value = '';
    drawerApi.lock();
    try {
      if (mode.value === 'create') {
        await createTenantPackageApi(payload, { silentError: true });
        message.success(`已新增租户套餐【${payload.packageName}】`);
        onSaved();
        await drawerApi.close();
        return;
      }

      if (
        editingId.value &&
        hasRemovedMenuIds(originalMenuIds.value, payload.menuIds ?? [])
      ) {
        const preview = await previewPackageShrinkApi(
          {
            newMenuIds: payload.menuIds ?? [],
            packageId: editingId.value,
          },
          { silentError: true },
        );
        if (
          preview.affectedTenantCount > 0 ||
          preview.affectedTenants.length > 0
        ) {
          pendingShrinkPayload.value = payload;
          drawerApi.unlock();
          shrinkModalApi
            .setData({
              confirmAction: executePendingShrinkSave,
              preview,
            })
            .open();
          return;
        }
      }

      await updateTenantPackageApi(payload, { silentError: true });
      message.success(`已保存租户套餐【${payload.packageName}】`);
      onSaved();
      await drawerApi.close();
    } catch (error) {
      submitError.value = resolveContextualErrorMessage(
        error,
        '保存租户套餐失败，请核对后重试',
      );
    } finally {
      drawerApi.unlock();
    }
  }

  const [Drawer, drawerApi] = useVbenDrawer<PackageFormDrawerData>({
    cancelText: '取消',
    class: 'w-[620px]',
    confirmText: '保存套餐',
    destroyOnClose: true,
    onClosed: () => {
      resetLocalState();
    },
    onConfirm: async () => {
      await handleConfirm();
    },
    onOpenChange: (isOpen) => {
      if (isOpen) {
        const data = drawerApi.getData() ?? { mode: 'create' };
        void initializeDrawer(data);
      }
    },
  });

  return {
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
  };
}
