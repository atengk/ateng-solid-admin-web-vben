<script lang="ts" setup>
import type {
  MallBannerLinkType,
  MallBannerSaveRequest,
  MallBannerVO,
} from '../api/mall';
import type { MallFlatCategoryOption } from '../mall-helper';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  message,
  Radio,
  RadioGroup,
  Select,
  Switch,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createMallBannerApi,
  getMallCategoryTreeApi,
  getMallProductPageApi,
  updateMallBannerApi,
} from '../api/mall';
import {
  flattenCategoryOptions,
  MALL_BANNER_LINK_TYPE_OPTIONS,
} from '../mall-helper';
import MallImageUploader from './mall-image-uploader.vue';

/**
 * VBen 后台首页轮播新增与编辑抽屉（600px）：
 * 仅允许上传 banner 目录图片，并强制通过站内白名单选择器绑定商品或分类（严禁自由外链输入）。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallBannerFormDrawer' });

const props = defineProps<{
  banner?: MallBannerVO | null;
  mode: 'create' | 'edit';
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const drawerTitle = computed(() =>
  isEditMode.value ? '编辑首页轮播' : '新增首页轮播',
);

const saving = ref(false);
const submitError = ref('');
const productLoading = ref(false);
const categoryLoading = ref(false);
const productOptions = ref<Array<{ label: string; value: string }>>([]);
const categoryOptions = ref<MallFlatCategoryOption[]>([]);

const form = reactive<{
  enabled: boolean;
  imageKey: string;
  linkTarget: string;
  linkType: MallBannerLinkType;
  previewUrl: string;
  sort: number;
  title: string;
}>({
  enabled: true,
  imageKey: '',
  linkTarget: '',
  linkType: 'NONE',
  previewUrl: '',
  sort: 0,
  title: '',
});

const categorySelectOptions = computed(() =>
  categoryOptions.value.map((item) => ({
    label: item.label,
    value: item.id,
  })),
);

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.title = '';
  form.imageKey = '';
  form.previewUrl = '';
  form.linkType = 'NONE';
  form.linkTarget = '';
  form.sort = 0;
  form.enabled = true;
}

function applyBanner(banner: MallBannerVO): void {
  form.title = banner.title ?? '';
  form.imageKey = banner.imageKey ?? '';
  form.previewUrl = banner.imageUrl ?? '';
  const rawType = banner.linkType?.trim().toUpperCase();
  form.linkType =
    rawType === 'PRODUCT' || rawType === 'CATEGORY' ? rawType : 'NONE';
  form.linkTarget = form.linkType === 'NONE' ? '' : (banner.linkTarget ?? '');
  form.sort = banner.sort ?? 0;
  form.enabled = banner.status === 0;
}

async function loadCategoryTargets(): Promise<void> {
  if (categoryLoading.value) {
    return;
  }
  categoryLoading.value = true;
  try {
    const tree = await getMallCategoryTreeApi();
    categoryOptions.value = flattenCategoryOptions(tree);
  } catch {
    categoryOptions.value = [];
  } finally {
    categoryLoading.value = false;
  }
}

async function searchProductTargets(keyword = ''): Promise<void> {
  productLoading.value = true;
  try {
    const page = await getMallProductPageApi({
      current: 1,
      keyword: keyword.trim() || undefined,
      size: 50,
    });
    productOptions.value = page.records.map((item) => ({
      label: item.spuCode ? `${item.spuName} (${item.spuCode})` : item.spuName,
      value: item.id,
    }));
  } catch {
    productOptions.value = [];
  } finally {
    productLoading.value = false;
  }
}

function handleLinkTypeChange(): void {
  form.linkTarget = '';
  if (form.linkType === 'PRODUCT' && productOptions.value.length === 0) {
    void searchProductTargets('');
  } else if (
    form.linkType === 'CATEGORY' &&
    categoryOptions.value.length === 0
  ) {
    void loadCategoryTargets();
  }
}

function prepareForm(): void {
  resetForm();
  if (isEditMode.value && props.banner) {
    applyBanner(props.banner);
    if (form.linkType === 'PRODUCT') {
      void searchProductTargets('');
    } else if (form.linkType === 'CATEGORY') {
      void loadCategoryTargets();
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (saving.value) {
    return;
  }
  submitError.value = '';
  const title = form.title.trim();
  const imageKey = form.imageKey.trim();
  if (!title) {
    submitError.value = '请输入轮播标题';
    return;
  }
  if (!imageKey) {
    submitError.value = '请上传首页轮播图片';
    return;
  }
  if (form.linkType !== 'NONE' && !form.linkTarget.trim()) {
    submitError.value =
      form.linkType === 'PRODUCT' ? '请选择站内跳转商品' : '请选择站内跳转分类';
    return;
  }

  saving.value = true;
  const payload: MallBannerSaveRequest = {
    imageUrl: imageKey,
    linkTarget: form.linkType === 'NONE' ? null : form.linkTarget.trim(),
    linkType: form.linkType,
    sort: form.sort,
    status: form.enabled ? 0 : 1,
    title,
  };
  try {
    if (isEditMode.value && props.banner) {
      await updateMallBannerApi(props.banner.id, payload);
      message.success('已保存首页轮播配置');
    } else {
      await createMallBannerApi(payload);
      message.success('已新增首页轮播配置');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存轮播配置失败，请检查输入'
        : '新增轮播配置失败，请检查输入',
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
  () => [props.open, props.mode, props.banner?.id] as const,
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
  <Drawer :open="open" :size="600" :title="drawerTitle" @close="handleClose">
    <div class="flex flex-col gap-3" data-testid="mall-banner-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="mall-banner-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-banner-title"
        >
          轮播标题
        </label>
        <Input
          id="mall-banner-title"
          v-model:value="form.title"
          allow-clear
          data-testid="mall-banner-title-input"
          :maxlength="120"
          placeholder="例如：春季精品茶器上新"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">轮播图片</span>
        <MallImageUploader
          v-model="form.imageKey"
          v-model:preview-url="form.previewUrl"
          alt="首页轮播图预览"
          folder="banner"
          test-id="mall-banner-image-uploader"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">站内跳转</span>
        <RadioGroup
          v-model:value="form.linkType"
          data-testid="mall-banner-link-type-group"
          @change="handleLinkTypeChange"
        >
          <Radio
            v-for="item in MALL_BANNER_LINK_TYPE_OPTIONS"
            :key="item.value"
            :value="item.value"
          >
            {{ item.label }}
          </Radio>
        </RadioGroup>
        <span class="text-muted-foreground text-xs">
          仅支持站内白名单跳转（商品详情或商品分类），不支持填写外部链接。
        </span>
      </div>

      <div v-if="form.linkType === 'PRODUCT'" class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-banner-product"
        >
          目标商品
        </label>
        <Select
          id="mall-banner-product"
          v-model:value="form.linkTarget"
          allow-clear
          data-testid="mall-banner-product-select"
          :filter-option="false"
          :loading="productLoading"
          :options="productOptions"
          placeholder="输入商品名称或编码搜索选择"
          show-search
          @search="searchProductTargets"
        />
      </div>

      <div v-else-if="form.linkType === 'CATEGORY'" class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="mall-banner-category"
        >
          目标分类
        </label>
        <Select
          id="mall-banner-category"
          v-model:value="form.linkTarget"
          allow-clear
          data-testid="mall-banner-category-select"
          :loading="categoryLoading"
          option-filter-prop="label"
          :options="categorySelectOptions"
          placeholder="选择要跳转的商品分类"
          show-search
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="mall-banner-sort"
          >
            排序号
          </label>
          <InputNumber
            id="mall-banner-sort"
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
          data-testid="mall-banner-submit-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存轮播' : '创建轮播' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
