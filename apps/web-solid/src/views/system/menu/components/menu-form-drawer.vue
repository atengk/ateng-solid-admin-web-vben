<script lang="ts" setup>
import type { MenuFormDraft, MenuParentSelectorOption } from '../menu-helper';

import type { MenuTreeVO, MenuType } from '#/api';

import { computed, h, nextTick, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  message,
  Radio,
  RadioGroup,
  Switch,
  Tag,
  TreeSelect,
} from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createMenuApi,
  getMenuDetailApi,
  getMenuTreeApi,
  resolveContextualErrorMessage,
  updateMenuApi,
} from '#/api';
import { attachTreeSelectNodeTitle } from '#/components';
import { preloadDicts } from '#/utils';

import { createMenuFormSchema } from '../menu-form-schema';
import {
  buildMenuParentOptions,
  findMenuNodeById,
  getAllowedMenuTypesForEdit,
  isMenuParentPlatformOnly,
  MENU_TYPE_OPTIONS,
  MENU_TYPE_TAG_COLOR,
  ROOT_MENU_ID,
  sanitizeMenuSavePayload,
} from '../menu-helper';

/**
 * 菜单权限新增/编辑动态表单抽屉：
 * 依据节点类型（目录 M / 菜单 C / 按钮 F）与外链开关动态联动字段校验，
 * 保护拓扑防自环与子节点降级约束，集成双向兼容 `MenuIconPicker` 无损保留存量图标格式。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'MenuFormDrawer' });

const emit = defineEmits<{
  /** 菜单或按钮保存成功后触发，通知页面刷新树列表与即时重建路由 */
  saved: [];
}>();

/** 菜单抽屉打开入参载荷 */
export interface MenuFormDrawerData {
  /** 新增子节点时预填的节点类型 */
  initialMenuType?: MenuType;
  /** 新增时预填的父菜单主键 */
  initialParentId?: string;
  /** 编辑模式下的目标菜单主键 */
  menuId?: string;
  /** 父视图已缓存的全量菜单树（非空时免重复拉取） */
  menuTree?: MenuTreeVO[];
  /** 抽屉操作模式（新增或编辑） */
  mode: 'create' | 'edit';
}

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const originalIcon = ref('');
const fullMenuTree = ref<MenuTreeVO[]>([]);
const currentMenuType = ref<MenuType>('M');
const currentParentId = ref(ROOT_MENU_ID);
const currentIsExternal = ref(false);
const detailLoadFailed = ref(false);
const submitError = ref('');

let isInitializing = false;
let openSeq = 0;

function renderMenuParentNodeTitle(node: MenuParentSelectorOption) {
  return h('div', { class: 'inline-flex items-center gap-1.5' }, [
    h('span', node.label),
    node.id === ROOT_MENU_ID
      ? null
      : h(Tag, { color: MENU_TYPE_TAG_COLOR[node.menuType as MenuType] }, () =>
          node.menuType === 'M' ? '目录' : '菜单',
        ),
    node.platformOnly ? h(Tag, { color: 'warning' }, () => '平台专属') : null,
  ]);
}

const parentTreeOptions = computed(() =>
  attachTreeSelectNodeTitle(
    buildMenuParentOptions(
      fullMenuTree.value,
      currentMenuType.value,
      mode.value === 'edit' ? editingId.value : undefined,
    ),
    renderMenuParentNodeTitle,
  ),
);

const allowedMenuTypes = computed<MenuType[]>(() => {
  if (mode.value !== 'edit' || !editingId.value) {
    return ['M', 'C', 'F'];
  }
  const currentNode = findMenuNodeById(fullMenuTree.value, editingId.value);
  return getAllowedMenuTypesForEdit(currentNode);
});

const parentInheritedPlatformOnly = computed<boolean>(() =>
  isMenuParentPlatformOnly(fullMenuTree.value, currentParentId.value),
);

const DRAWER_TYPE_LABELS: Record<MenuType, string> = {
  C: '菜单',
  F: '按钮权限',
  M: '目录',
};

const drawerTitle = computed<string>(() => {
  const action = mode.value === 'edit' ? '编辑' : '新增';
  return `${action}${DRAWER_TYPE_LABELS[currentMenuType.value]}`;
});

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 96,
  },
  handleValuesChange: (values) => {
    const nextType = values.menuType;
    if (nextType === 'M' || nextType === 'C' || nextType === 'F') {
      currentMenuType.value = nextType;
    }
    currentParentId.value =
      typeof values.parentId === 'string' ? values.parentId : '';
    currentIsExternal.value = Boolean(values.isExternal);
  },
  layout: 'horizontal',
  schema: createMenuFormSchema({
    getMenuTree: () => fullMenuTree.value,
  }),
  showDefaultActions: false,
});

watch(drawerTitle, (nextTitle) => {
  drawerApi.setState({ title: nextTitle });
});

watch(parentInheritedPlatformOnly, (inherited) => {
  if (!isInitializing && inherited) {
    void formApi.setFieldValue('platformOnly', true);
  }
});

watch(
  [currentMenuType, currentIsExternal],
  async ([nextType, external], [prevType]) => {
    formApi.updateSchema([
      {
        fieldName: 'path',
        label: nextType === 'C' && external ? '外链地址' : '路由路径',
      },
    ]);

    if (isInitializing) {
      return;
    }

    if (nextType !== prevType) {
      if (nextType === 'F') {
        const parentNode = findMenuNodeById(
          fullMenuTree.value,
          currentParentId.value,
        );
        if (!parentNode || parentNode.menuType !== 'C') {
          currentParentId.value = '';
          await formApi.setFieldValue('parentId', '');
        }
        await formApi.setFieldValue('isExternal', false);
        await formApi.setFieldValue('keepAlive', false);
      } else {
        const parentNode = findMenuNodeById(
          fullMenuTree.value,
          currentParentId.value,
        );
        if (parentNode && parentNode.menuType !== 'M') {
          currentParentId.value = ROOT_MENU_ID;
          await formApi.setFieldValue('parentId', ROOT_MENU_ID);
        } else if (!currentParentId.value) {
          currentParentId.value = ROOT_MENU_ID;
          await formApi.setFieldValue('parentId', ROOT_MENU_ID);
        }
        if (nextType === 'C' && prevType !== 'C' && mode.value === 'create') {
          await formApi.setFieldValue('keepAlive', true);
        }
      }
      await nextTick();
      await formApi.clearValidation();
      return;
    }

    if (external) {
      await formApi.setFieldValue('keepAlive', false);
    }
    await nextTick();
    await formApi.clearValidation();
  },
);

function updateIconPickerOriginal(): void {
  formApi.updateSchema([
    {
      componentProps: {
        allowClear: true,
        originalIcon: originalIcon.value,
        placeholder: '点击检索或输入图标名称（如 Setting / lucide:shield）',
      },
      fieldName: 'icon',
    },
  ]);
}

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  originalIcon.value = '';
  fullMenuTree.value = [];
  currentMenuType.value = 'M';
  currentParentId.value = ROOT_MENU_ID;
  currentIsExternal.value = false;
  detailLoadFailed.value = false;
  submitError.value = '';
  isInitializing = false;
}

const [Drawer, drawerApi] = useVbenDrawer<MenuFormDrawerData>({
  cancelText: '取消',
  class: 'w-[540px]',
  confirmText: '保存菜单',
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
  isInitializing = true;

  mode.value = data.mode;
  editingId.value = undefined;
  originalIcon.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';

  const initType: MenuType = data.initialMenuType ?? 'M';
  const initParent =
    data.initialParentId?.trim() || (initType === 'F' ? '' : ROOT_MENU_ID);
  currentMenuType.value = initType;
  currentParentId.value = initParent;
  currentIsExternal.value = false;

  drawerApi.setState({
    showConfirmButton: false,
    confirmLoading: false,
    loading: true,
    title: drawerTitle.value,
  });

  try {
    const preloadedTree = data.menuTree?.length ? data.menuTree : null;
    const [, tree, detail] = await Promise.all([
      preloadDicts(['visibleStatus', 'commonStatus']),
      preloadedTree ? Promise.resolve(preloadedTree) : getMenuTreeApi(),
      data.mode === 'edit' && data.menuId
        ? getMenuDetailApi(data.menuId)
        : Promise.resolve(null),
    ]);

    if (currentSeq !== openSeq) {
      return;
    }

    fullMenuTree.value = tree;

    if (detail) {
      editingId.value = detail.id;
      originalIcon.value = detail.icon ?? '';
      currentMenuType.value = detail.menuType;
      currentParentId.value = detail.parentId || ROOT_MENU_ID;
      currentIsExternal.value = detail.isExternal;
      updateIconPickerOriginal();

      const inherited = isMenuParentPlatformOnly(tree, currentParentId.value);
      await nextTick();
      await formApi.setValues({
        component: detail.component ?? '',
        icon: detail.icon ?? '',
        isExternal: detail.isExternal,
        keepAlive: detail.keepAlive,
        menuType: detail.menuType,
        name: detail.name ?? '',
        parentId: detail.parentId || ROOT_MENU_ID,
        path: detail.path ?? '',
        perms: detail.perms ?? '',
        platformOnly: inherited ? true : detail.platformOnly,
        redirect: detail.redirect ?? '',
        sort: detail.sort ?? 0,
        status: detail.status ?? 0,
        title: detail.title ?? '',
        visible: detail.visible ?? 0,
      });
    } else {
      originalIcon.value = '';
      updateIconPickerOriginal();
      const inherited = isMenuParentPlatformOnly(tree, initParent);
      await nextTick();
      await formApi.reset({
        values: {
          component: '',
          icon: '',
          isExternal: false,
          keepAlive: initType === 'C',
          menuType: initType,
          name: '',
          parentId: initParent,
          path: '',
          perms: '',
          platformOnly: inherited,
          redirect: '',
          sort: 0,
          status: 0,
          title: '',
          visible: 0,
        },
      });
    }

    await nextTick();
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
      '加载菜单详情失败，请关闭重试',
    );
    drawerApi.setState({ showConfirmButton: false, loading: false });
  } finally {
    if (currentSeq === openSeq) {
      await nextTick();
      if (currentSeq === openSeq) {
        isInitializing = false;
      }
    }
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
  const draft: MenuFormDraft = {
    component: String(values.component ?? ''),
    icon: String(values.icon ?? ''),
    id: editingId.value,
    isExternal: Boolean(values.isExternal),
    keepAlive: Boolean(values.keepAlive),
    menuType: (values.menuType as MenuType) ?? currentMenuType.value,
    mode: mode.value,
    name: String(values.name ?? ''),
    parentId: String(values.parentId ?? ''),
    path: String(values.path ?? ''),
    perms: String(values.perms ?? ''),
    platformOnly: Boolean(
      parentInheritedPlatformOnly.value || values.platformOnly,
    ),
    redirect: String(values.redirect ?? ''),
    sort: Number(values.sort ?? 0),
    status: values.status === 1 ? 1 : 0,
    title: String(values.title ?? ''),
    visible: values.visible === 1 ? 1 : 0,
  };

  const payload = sanitizeMenuSavePayload(draft, originalIcon.value);

  submitError.value = '';
  drawerApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateMenuApi(payload, { silentError: true });
      message.success(`已保存菜单【${payload.title}】`);
    } else {
      await createMenuApi(payload, { silentError: true });
      message.success(`已新增菜单【${payload.title}】`);
    }
    emit('saved');
    await drawerApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存菜单失败，请核对后重试',
    );
  } finally {
    drawerApi.unlock();
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="menu-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="menu-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="menu-detail-error"
      >
        未能加载菜单详情，请关闭抽屉后重试
      </div>

      <Form v-else>
        <template #menuType="slotProps">
          <RadioGroup
            :value="slotProps.modelValue"
            data-testid="menu-form-type"
            @update:value="
              (val) => slotProps.componentField['onUpdate:modelValue'](val)
            "
          >
            <Radio
              v-for="item in MENU_TYPE_OPTIONS"
              :key="item.value"
              :data-testid="`menu-form-type-${item.value}`"
              :disabled="!allowedMenuTypes.includes(item.value)"
              :value="item.value"
            >
              {{ item.label }}
            </Radio>
          </RadioGroup>
        </template>

        <template #parentId="slotProps">
          <TreeSelect
            :allow-clear="false"
            :field-names="{
              children: 'children',
              label: 'title',
              value: 'id',
            }"
            :placeholder="
              currentMenuType === 'F'
                ? '请选择所属页面菜单'
                : '请选择上级目录或根目录'
            "
            :show-search="{ treeNodeFilterProp: 'label' }"
            :tree-data="parentTreeOptions"
            :value="slotProps.modelValue || undefined"
            class="w-full"
            data-testid="menu-form-parent"
            tree-default-expand-all
            tree-node-label-prop="label"
            @update:value="
              (val) => slotProps.componentField['onUpdate:modelValue'](val)
            "
          />
        </template>

        <template #platformOnly="slotProps">
          <div class="flex flex-col items-start gap-1">
            <Switch
              :checked="Boolean(slotProps.modelValue)"
              :disabled="parentInheritedPlatformOnly"
              checked-children="仅平台"
              data-testid="menu-form-platform-only"
              un-checked-children="通用"
              @update:checked="
                (checked) =>
                  slotProps.componentField['onUpdate:modelValue'](checked)
              "
            />
            <p
              v-if="parentInheritedPlatformOnly"
              class="m-0 text-xs leading-relaxed text-amber-600 dark:text-amber-400"
              data-testid="menu-platform-locked-hint"
            >
              继承自上级平台专属节点，不可降级为通用可分发菜单
            </p>
          </div>
        </template>
      </Form>
    </div>
  </Drawer>
</template>
