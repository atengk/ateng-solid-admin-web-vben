<script lang="ts" setup>
import type { MallCategorySaveRequest, MallCategoryTreeVO } from '../api/mall';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  message,
  Select,
  Switch,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { createMallCategoryApi, updateMallCategoryApi } from '../api/mall';
import { MALL_ROOT_CATEGORY_ID } from '../mall-helper';
import MallImageUploader from './mall-image-uploader.vue';

/**
 * VBen 后台两级商品分类新增与编辑抽屉（560px）：
 * 强制最多两级——父分类仅允许选择顶级或一级分类；编辑已含子分类的一级分类时锁定父级不可降级。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallCategoryFormDrawer' });

const props = defineProps<{
  category?: MallCategoryTreeVO | null;
  categoryTree: ReadonlyArray<MallCategoryTreeVO>;
  initialParentId?: string;
  mode: 'create' | 'edit';
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const drawerTitle = computed(() => {
  if (isEditMode.value) {
    return '编辑商品分类';
  }
  return props.initialParentId &&
    props.initialParentId !== MALL_ROOT_CATEGORY_ID
    ? '新增二级子分类'
    : '新增商品分类';
});

const hasChildren = computed(
  () =>
    isEditMode.value &&
    Boolean(props.category?.children && props.category.children.length > 0),
);

const parentOptions = computed(() => [
  { label: '顶级分类（一级）', value: MALL_ROOT_CATEGORY_ID },
  ...props.categoryTree
    .filter(
      (item) =>
        item.parentId === MALL_ROOT_CATEGORY_ID &&
        item.id !== props.category?.id,
    )
    .map((item) => ({ label: item.categoryName, value: item.id })),
]);

const saving = ref(false);
const submitError = ref('');

const form = reactive({
  categoryName: '',
  enabled: true,
  iconKey: '',
  parentId: MALL_ROOT_CATEGORY_ID,
  previewUrl: '',
  sort: 0,
});

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.parentId = MALL_ROOT_CATEGORY_ID;
  form.categoryName = '';
  form.iconKey = '';
  form.previewUrl = '';
  form.sort = 0;
  form.enabled = true;
}

function prepareForm(): void {
  resetForm();
  if (isEditMode.value && props.category) {
    form.parentId = props.category.parentId || MALL_ROOT_CATEGORY_ID;
    form.categoryName = props.category.categoryName ?? '';
    form.iconKey = props.category.iconKey ?? '';
    form.previewUrl = props.category.iconUrl ?? '';
    form.sort = props.category.sort ?? 0;
    form.enabled = props.category.status === 0;
    return;
  }
  form.parentId = props.initialParentId?.trim() || MALL_ROOT_CATEGORY_ID;
}

async function handleSubmit(): Promise<void> {
  if (saving.value) {
    return;
  }
  submitError.value = '';
  const name = form.categoryName.trim();
  if (!name) {
    submitError.value = '请输入分类名称';
    return;
  }
  saving.value = true;
  const payload: MallCategorySaveRequest = {
    categoryName: name,
    iconUrl: form.iconKey.trim() || null,
    parentId: form.parentId || MALL_ROOT_CATEGORY_ID,
    sort: form.sort,
    status: form.enabled ? 0 : 1,
  };
  try {
    if (isEditMode.value && props.category) {
      await updateMallCategoryApi(props.category.id, payload);
      message.success('已保存商品分类');
    } else {
      await createMallCategoryApi(payload);
      message.success('已新增商品分类');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存商品分类失败，请检查输入'
        : '新增商品分类失败，请检查输入',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  resetForm();
  emit('update:open', false);
}

watch(
  () =>
    [
      props.open,
      props.mode,
      props.category?.id,
      props.initialParentId,
    ] as const,
  ([opened]) => {
    if (opened) {
      prepareForm();
    } else {
      resetForm();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer :open="open" :size="560" :title="drawerTitle" @close="handleClose">
    <div class="flex flex-col gap-3" data-testid="mall-category-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="mall-category-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-category-parent"
        >
          上级分类
        </label>
        <Select
          id="mall-category-parent"
          v-model:value="form.parentId"
          data-testid="mall-category-parent-select"
          :disabled="hasChildren"
          :options="parentOptions"
        />
        <span class="text-muted-foreground text-xs">
          {{
            hasChildren
              ? '该一级分类下已存在子分类，不可降级为二级分类。'
              : '商城分类最多支持两级，仅可挂载在一级分类下。'
          }}
        </span>
      </div>

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-category-name"
        >
          分类名称
        </label>
        <Input
          id="mall-category-name"
          v-model:value="form.categoryName"
          allow-clear
          data-testid="mall-category-name-input"
          :maxlength="64"
          placeholder="同级分类名称须保持唯一"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">分类图标</span>
        <MallImageUploader
          v-model="form.iconKey"
          v-model:preview-url="form.previewUrl"
          alt="商品分类图标预览"
          compact
          folder="category"
          test-id="mall-category-icon-uploader"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="mall-category-sort"
          >
            排序号
          </label>
          <InputNumber
            id="mall-category-sort"
            v-model:value="form.sort"
            class="w-full"
            :max="9999"
            :min="0"
          />
        </div>

        <div
          class="border-border flex items-center justify-between rounded-md border px-3 py-2"
        >
          <span class="text-foreground text-xs font-medium">启用状态</span>
          <Switch
            v-model:checked="form.enabled"
            checked-children="启用"
            un-checked-children="停用"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="mall-category-submit-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存分类' : '创建分类' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
