<script lang="ts" setup>
import type {
  MallBinaryFlag,
  MallDetailBlockDTO,
  MallDetailBlockType,
  MallProductDetailVO,
  MallProductSaveRequest,
  MallSaleStatus,
  MallSkuSaveItemDTO,
  MallSpecGroupDTO,
  MallSpecMode,
} from '../api/mall';
import type {
  EditableMallSkuRow,
  MallFlatCategoryOption,
} from '../mall-helper';

import { computed, reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Divider,
  Drawer,
  Image,
  Input,
  InputNumber,
  message,
  Radio,
  RadioGroup,
  Select,
  Spin,
  Switch,
  Table,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createMallProductApi,
  getMallProductDetailApi,
  updateMallProductApi,
} from '../api/mall';
import {
  containsForbiddenHtml,
  generateCartesianSkus,
  MALL_SALE_STATUS_OPTIONS,
  MALL_SPEC_MODE_OPTIONS,
  moveArrayItem,
} from '../mall-helper';
import MallImageUploader from './mall-image-uploader.vue';

interface EditableSliderItem {
  id: string;
  key: string;
  url: string;
}

interface EditableSpecGroup {
  id: string;
  name: string;
  valuesText: string;
}

interface EditableDetailBlock {
  caption: string;
  content: string;
  id: string;
  imageKey: string;
  imageUrl: string;
  type: MallDetailBlockType;
}

/**
 * VBen 后台商品 SPU 与多规格 SKU 单事务聚合新增/编辑抽屉（1080px）：
 * 编辑既有 SKU 时锁定库存与销量为只读并省略提交 stock 字段，避免覆盖实时交易库存；
 * 商品详情仅支持 TEXT/IMAGE 纯结构化图文块，前端前置拦截 HTML 标签与脚本协议。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'MallProductFormDrawer' });

const props = defineProps<{
  categoryOptions: ReadonlyArray<MallFlatCategoryOption>;
  mode: 'create' | 'edit';
  open: boolean;
  productId?: string;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const drawerTitle = computed(() =>
  isEditMode.value ? '编辑商品' : '新增商品',
);

const loading = ref(false);
const saving = ref(false);
const submitError = ref('');
let loadSeq = 0;
let localUid = 0;

function nextLocalId(prefix: string): string {
  localUid += 1;
  return `${prefix}-${localUid}`;
}

const form = reactive<{
  categoryId: string | undefined;
  coverKey: string;
  coverUrl: string;
  isRecommended: boolean;
  saleStatus: MallSaleStatus;
  sort: number;
  specMode: MallSpecMode;
  spuCode: string;
  spuName: string;
  subtitle: string;
}>({
  categoryId: undefined,
  coverKey: '',
  coverUrl: '',
  isRecommended: false,
  saleStatus: 'DRAFT',
  sort: 0,
  specMode: 'SINGLE',
  spuCode: '',
  spuName: '',
  subtitle: '',
});

const sliderItems = ref<EditableSliderItem[]>([]);
const pendingSliderKey = ref('');
const pendingSliderUrl = ref('');
const specGroups = ref<EditableSpecGroup[]>([]);
const skuRows = ref<EditableMallSkuRow[]>([]);
const detailBlocks = ref<EditableDetailBlock[]>([]);

const categorySelectOptions = computed(() =>
  props.categoryOptions.map((item) => ({
    label: item.label,
    value: item.id,
  })),
);

const skuColumns = [
  { dataIndex: 'specLabel', key: 'specLabel', title: '规格', width: 150 },
  { dataIndex: 'skuCode', key: 'skuCode', title: 'SKU 编码', width: 150 },
  { dataIndex: 'price', key: 'price', title: '售价(元)', width: 112 },
  {
    dataIndex: 'marketPrice',
    key: 'marketPrice',
    title: '划线价(元)',
    width: 112,
  },
  { dataIndex: 'stock', key: 'stock', title: '可用库存', width: 118 },
  {
    align: 'right' as const,
    dataIndex: 'soldCount',
    key: 'soldCount',
    title: '净销量',
    width: 72,
  },
  { dataIndex: 'image', key: 'image', title: '规格图', width: 130 },
  {
    align: 'center' as const,
    dataIndex: 'status',
    key: 'status',
    title: '状态',
    width: 76,
  },
];

function createDefaultSingleSku(): EditableMallSkuRow {
  return {
    imageKey: '',
    imageUrl: '',
    marketPrice: null,
    price: 0,
    rowKey: nextLocalId('single-sku'),
    skuCode: '',
    soldCount: 0,
    specLabel: '默认规格',
    specValues: [],
    status: 0,
    stock: 0,
  };
}

function resetForm(): void {
  loadSeq += 1;
  loading.value = false;
  saving.value = false;
  submitError.value = '';
  form.categoryId = undefined;
  form.spuName = '';
  form.subtitle = '';
  form.spuCode = '';
  form.coverKey = '';
  form.coverUrl = '';
  form.sort = 0;
  form.isRecommended = false;
  form.saleStatus = 'DRAFT';
  form.specMode = 'SINGLE';
  sliderItems.value = [];
  pendingSliderKey.value = '';
  pendingSliderUrl.value = '';
  specGroups.value = [];
  skuRows.value = [createDefaultSingleSku()];
  detailBlocks.value = [];
}

function applyDetail(detail: MallProductDetailVO): void {
  form.categoryId = detail.categoryId || undefined;
  form.spuName = detail.spuName ?? '';
  form.subtitle = detail.subtitle ?? '';
  form.spuCode = detail.spuCode ?? '';
  form.coverKey = detail.coverKey ?? '';
  form.coverUrl = detail.coverUrl ?? '';
  form.sort = detail.sort ?? 0;
  form.isRecommended = detail.isRecommended === 1;
  const rawSale = detail.saleStatus?.trim().toUpperCase();
  form.saleStatus =
    rawSale === 'ON_SALE' || rawSale === 'OFF_SALE' ? rawSale : 'DRAFT';
  const rawMode = detail.specMode?.trim().toUpperCase();
  form.specMode = rawMode === 'MULTI' ? 'MULTI' : 'SINGLE';

  sliderItems.value = detail.sliderImageKeys.map((key, index) => ({
    id: nextLocalId('slider'),
    key,
    url: detail.sliderImages[index] ?? '',
  }));

  specGroups.value = detail.specSchema.map((group) => ({
    id: nextLocalId('spec-group'),
    name: group.name,
    valuesText: group.values.join(', '),
  }));

  skuRows.value = detail.skus.map((sku) => ({
    id: sku.id,
    imageKey: sku.imageKey ?? '',
    imageUrl: sku.imageUrl ?? '',
    marketPrice: sku.marketPrice ?? null,
    price: sku.price,
    rowKey: `sku-${sku.id}`,
    skuCode: sku.skuCode,
    soldCount: sku.soldCount,
    specLabel: sku.specLabel,
    specValues: sku.specValues.map((item) => ({ ...item })),
    status: sku.status,
    stock: sku.stock,
  }));

  if (skuRows.value.length === 0 && form.specMode === 'SINGLE') {
    skuRows.value = [createDefaultSingleSku()];
  }

  detailBlocks.value = detail.detailBlocks.map((block) => ({
    caption: block.caption ?? '',
    content: block.content ?? '',
    id: nextLocalId('block'),
    imageKey: block.imageKey ?? '',
    imageUrl: block.imageUrl ?? '',
    type: block.type?.trim().toUpperCase() === 'IMAGE' ? 'IMAGE' : 'TEXT',
  }));
}

async function loadDetailIfNeeded(): Promise<void> {
  resetForm();
  if (!isEditMode.value) {
    return;
  }
  const targetId = props.productId?.trim();
  if (!targetId) {
    submitError.value = '缺少商品 ID，无法加载详情';
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  try {
    const detail = await getMallProductDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    applyDetail(detail);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载商品详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

function handleSliderUploaded(payload: {
  objectKey: string;
  url: string;
}): void {
  if (!payload.objectKey) {
    return;
  }
  sliderItems.value.push({
    id: nextLocalId('slider'),
    key: payload.objectKey,
    url: payload.url,
  });
  pendingSliderKey.value = '';
  pendingSliderUrl.value = '';
}

function moveSliderItem(index: number, direction: 'down' | 'up'): void {
  sliderItems.value = moveArrayItem(sliderItems.value, index, direction);
}

function removeSliderItem(index: number): void {
  sliderItems.value = sliderItems.value.filter((_, idx) => idx !== index);
}

function handleSpecModeChange(): void {
  if (form.specMode === 'MULTI') {
    if (specGroups.value.length === 0) {
      specGroups.value.push({
        id: nextLocalId('spec-group'),
        name: '',
        valuesText: '',
      });
    }
    return;
  }
  if (skuRows.value.length === 0) {
    skuRows.value = [createDefaultSingleSku()];
  }
}

function addSpecGroup(): void {
  specGroups.value.push({
    id: nextLocalId('spec-group'),
    name: '',
    valuesText: '',
  });
}

function removeSpecGroup(index: number): void {
  specGroups.value = specGroups.value.filter((_, idx) => idx !== index);
}

function parseSpecGroups(): MallSpecGroupDTO[] {
  return specGroups.value
    .map((group) => ({
      name: group.name.trim(),
      values: group.valuesText
        .split(/[,，\n]+/)
        .map((val) => val.trim())
        .filter((val) => val.length > 0),
    }))
    .filter((group) => group.name.length > 0 && group.values.length > 0);
}

function handleGenerateSkus(): void {
  const parsed = parseSpecGroups();
  if (parsed.length === 0) {
    submitError.value = '请先填写至少一组有效的规格名与规格值';
    return;
  }
  submitError.value = '';
  skuRows.value = generateCartesianSkus(parsed, skuRows.value);
}

function addDetailBlock(type: MallDetailBlockType): void {
  detailBlocks.value.push({
    caption: '',
    content: '',
    id: nextLocalId('block'),
    imageKey: '',
    imageUrl: '',
    type,
  });
}

function moveDetailBlock(index: number, direction: 'down' | 'up'): void {
  detailBlocks.value = moveArrayItem(detailBlocks.value, index, direction);
}

function removeDetailBlock(index: number): void {
  detailBlocks.value = detailBlocks.value.filter((_, idx) => idx !== index);
}

function handleSkuStatusChange(
  row: EditableMallSkuRow,
  checked: boolean,
): void {
  row.status = checked ? 0 : 1;
}

function validateAndBuildPayload(): MallProductSaveRequest | null {
  const categoryId = form.categoryId?.trim() ?? '';
  const spuName = form.spuName.trim();
  const subtitle = form.subtitle.trim();
  const coverKey = form.coverKey.trim();

  if (!categoryId) {
    submitError.value = '请选择所属商品分类';
    return null;
  }
  if (!spuName) {
    submitError.value = '请输入商品名称';
    return null;
  }
  if (containsForbiddenHtml(spuName) || containsForbiddenHtml(subtitle)) {
    submitError.value = '商品名称或副标题禁止包含 HTML 标签或脚本协议';
    return null;
  }
  if (!coverKey) {
    submitError.value = '请上传商品主图';
    return null;
  }
  if (skuRows.value.length === 0) {
    submitError.value =
      form.specMode === 'MULTI'
        ? '请先生成至少一条多规格 SKU'
        : '请至少保留一条默认规格 SKU';
    return null;
  }

  for (const sku of skuRows.value) {
    if (!Number.isFinite(Number(sku.price)) || Number(sku.price) < 0) {
      submitError.value = `规格【${sku.specLabel}】售价不能为负数`;
      return null;
    }
    if (!sku.id && (!Number.isFinite(Number(sku.stock)) || sku.stock < 0)) {
      submitError.value = `新增规格【${sku.specLabel}】初始库存不能为负数`;
      return null;
    }
  }

  if (form.saleStatus === 'ON_SALE') {
    const hasValidSku = skuRows.value.some(
      (sku) => sku.status === 0 && Number(sku.price) > 0,
    );
    if (!hasValidSku) {
      submitError.value =
        '上架商品至少需要一个处于启用状态且售价大于 0 的规格（SKU）';
      return null;
    }
  }

  const normalizedBlocks: MallDetailBlockDTO[] = [];
  for (const block of detailBlocks.value) {
    if (block.type === 'TEXT') {
      const content = block.content.trim();
      if (!content) {
        continue;
      }
      if (containsForbiddenHtml(content)) {
        submitError.value = '商品详情文本块禁止包含 HTML 标签或脚本协议';
        return null;
      }
      normalizedBlocks.push({ content, type: 'TEXT' });
    } else {
      const imageKey = block.imageKey.trim();
      const caption = block.caption.trim();
      if (!imageKey) {
        submitError.value = '详情图片块请先上传图片或移除空白块';
        return null;
      }
      if (containsForbiddenHtml(caption)) {
        submitError.value = '详情图片说明禁止包含 HTML 标签或脚本协议';
        return null;
      }
      normalizedBlocks.push({
        caption: caption || null,
        imageUrl: imageKey,
        type: 'IMAGE',
      });
    }
  }

  const normalizedSkus: MallSkuSaveItemDTO[] = skuRows.value.map((sku) => {
    const base: MallSkuSaveItemDTO = {
      imageUrl: sku.imageKey.trim() || null,
      marketPrice: sku.marketPrice === null ? null : Number(sku.marketPrice),
      price: Number(sku.price),
      skuCode: sku.skuCode.trim() || null,
      specLabel: sku.specLabel.trim() || '默认规格',
      specValues: sku.specValues.map((item) => ({ ...item })),
      status: sku.status,
    };
    if (sku.id) {
      // 编辑既有 SKU 严禁携带 stock，避免覆盖并发下单扣减的实时库存
      base.id = sku.id;
    } else {
      base.stock = Math.max(0, Math.trunc(Number(sku.stock || 0)));
    }
    return base;
  });

  const parsedSpecSchema = form.specMode === 'MULTI' ? parseSpecGroups() : [];

  return {
    categoryId,
    coverUrl: coverKey,
    detailBlocks: normalizedBlocks,
    isRecommended: (form.isRecommended ? 1 : 0) as MallBinaryFlag,
    saleStatus: form.saleStatus,
    skus: normalizedSkus,
    sliderImages: sliderItems.value.map((item) => item.key),
    sort: form.sort,
    specMode: form.specMode,
    specSchema: parsedSpecSchema,
    spuCode: form.spuCode.trim() || null,
    spuName,
    subtitle: subtitle || null,
  };
}

async function handleSubmit(): Promise<void> {
  if (saving.value || loading.value) {
    return;
  }
  submitError.value = '';
  const payload = validateAndBuildPayload();
  if (!payload) {
    return;
  }

  saving.value = true;
  try {
    if (isEditMode.value && props.productId) {
      await updateMallProductApi(props.productId, payload);
      message.success('已保存商品信息');
    } else {
      await createMallProductApi(payload);
      message.success('已创建商品');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存商品失败，请检查输入'
        : '新增商品失败，请检查输入',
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
  () => [props.open, props.mode, props.productId] as const,
  ([opened]) => {
    if (opened) {
      void loadDetailIfNeeded();
    } else {
      resetForm();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer :open="open" :size="1080" :title="drawerTitle" @close="handleClose">
    <Spin :spinning="loading">
      <div class="flex flex-col gap-4" data-testid="mall-product-form-drawer">
        <Alert
          v-if="submitError"
          data-testid="mall-product-form-error"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <!-- 基础信息 -->
        <section class="flex flex-col gap-3">
          <h3 class="text-foreground text-sm font-semibold">基础信息</h3>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-product-category"
              >
                所属分类
              </label>
              <Select
                id="mall-product-category"
                v-model:value="form.categoryId"
                allow-clear
                data-testid="mall-product-category-select"
                option-filter-prop="label"
                :options="categorySelectOptions"
                placeholder="选择商品所属分类"
                show-search
              />
            </div>

            <div class="flex flex-col gap-1">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-product-code"
              >
                SPU 编码（选填）
              </label>
              <Input
                id="mall-product-code"
                v-model:value="form.spuCode"
                allow-clear
                :maxlength="64"
                placeholder="留空由服务端自动生成"
              />
            </div>

            <div class="flex flex-col gap-1 md:col-span-2">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-product-name"
              >
                商品名称
              </label>
              <Input
                id="mall-product-name"
                v-model:value="form.spuName"
                allow-clear
                data-testid="mall-product-name-input"
                :maxlength="120"
                placeholder="请输入清晰简洁的商品标题（禁止 HTML 标签）"
              />
            </div>

            <div class="flex flex-col gap-1 md:col-span-2">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-product-subtitle"
              >
                商品副标题（选填）
              </label>
              <Input
                id="mall-product-subtitle"
                v-model:value="form.subtitle"
                allow-clear
                :maxlength="180"
                placeholder="用于展示卖点摘要"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label
                class="text-foreground text-xs font-medium"
                for="mall-product-sort"
              >
                排序号
              </label>
              <InputNumber
                id="mall-product-sort"
                v-model:value="form.sort"
                class="w-full"
                :max="9999"
                :min="0"
              />
            </div>

            <div
              class="border-border flex items-center justify-between rounded-md border px-3 py-2"
            >
              <span class="text-foreground text-xs font-medium">首页推荐</span>
              <Switch
                v-model:checked="form.isRecommended"
                checked-children="推荐"
                un-checked-children="常规"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">上架状态</span>
            <RadioGroup
              v-model:value="form.saleStatus"
              data-testid="mall-product-sale-status-group"
            >
              <Radio
                v-for="item in MALL_SALE_STATUS_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </Radio>
            </RadioGroup>
          </div>
        </section>

        <Divider class="my-1" />

        <!-- 封面与轮播画廊 -->
        <section class="flex flex-col gap-3">
          <h3 class="text-foreground text-sm font-semibold">
            商品主图与轮播图
          </h3>
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">商品主图</span>
            <MallImageUploader
              v-model="form.coverKey"
              v-model:preview-url="form.coverUrl"
              alt="商品主图预览"
              folder="product"
              test-id="mall-product-cover-uploader"
            />
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-foreground text-xs font-medium">
              详情轮播画廊（支持排序与移除）
            </span>
            <div class="flex flex-wrap items-center gap-3">
              <div
                v-for="(item, idx) in sliderItems"
                :key="item.id"
                class="border-border bg-muted/30 flex flex-col items-center gap-1 rounded-md border p-2"
              >
                <Image
                  v-if="item.url"
                  :alt="`轮播图 ${idx + 1}`"
                  :height="68"
                  preview
                  :src="item.url"
                  :width="68"
                />
                <span v-else class="text-muted-foreground text-xs">
                  已上传
                </span>
                <div class="flex items-center gap-1">
                  <Button
                    :aria-label="`前移轮播图 ${idx + 1}`"
                    :disabled="idx === 0"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="moveSliderItem(idx, 'up')"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:arrow-left" />
                  </Button>
                  <Button
                    :aria-label="`后移轮播图 ${idx + 1}`"
                    :disabled="idx === sliderItems.length - 1"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="moveSliderItem(idx, 'down')"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:arrow-right" />
                  </Button>
                  <Button
                    :aria-label="`删除轮播图 ${idx + 1}`"
                    danger
                    html-type="button"
                    size="small"
                    type="text"
                    @click="removeSliderItem(idx)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:delete" />
                  </Button>
                </div>
              </div>

              <MallImageUploader
                v-model="pendingSliderKey"
                v-model:preview-url="pendingSliderUrl"
                alt="添加轮播图"
                button-text="添加轮播图"
                compact
                folder="product"
                test-id="mall-product-slider-uploader"
                @uploaded="handleSliderUploaded"
              />
            </div>
          </div>
        </section>

        <Divider class="my-1" />

        <!-- 规格与 SKU -->
        <section class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-foreground text-sm font-semibold">规格与 SKU</h3>
            <RadioGroup
              v-model:value="form.specMode"
              data-testid="mall-product-spec-mode-group"
              @change="handleSpecModeChange"
            >
              <Radio
                v-for="item in MALL_SPEC_MODE_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </Radio>
            </RadioGroup>
          </div>

          <div
            v-if="form.specMode === 'MULTI'"
            class="border-border bg-muted/30 flex flex-col gap-2 rounded-md border p-3"
          >
            <div
              v-for="(group, idx) in specGroups"
              :key="group.id"
              class="grid grid-cols-1 items-center gap-2 md:grid-cols-12"
            >
              <div class="md:col-span-3">
                <Input
                  v-model:value="group.name"
                  placeholder="规格名，如颜色"
                />
              </div>
              <div class="md:col-span-8">
                <Input
                  v-model:value="group.valuesText"
                  placeholder="多个规格值用逗号分隔，如：墨黑, 素白"
                />
              </div>
              <div class="flex justify-end md:col-span-1">
                <Button
                  :aria-label="`删除规格组 ${idx + 1}`"
                  danger
                  html-type="button"
                  size="small"
                  type="text"
                  @click="removeSpecGroup(idx)"
                >
                  <IconifyIcon class="size-3.5" icon="ep:delete" />
                </Button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              <Button html-type="button" size="small" @click="addSpecGroup">
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:plus" />
                </template>
                添加规格组
              </Button>
              <Button
                data-testid="mall-product-generate-skus-btn"
                html-type="button"
                size="small"
                type="primary"
                @click="handleGenerateSkus"
              >
                生成规格组合
              </Button>
              <span class="text-muted-foreground text-xs">
                重新生成时会按规格指纹保留既有 SKU 的 ID、售价、库存与净销量。
              </span>
            </div>
          </div>

          <Table
            bordered
            :columns="skuColumns"
            :data-source="skuRows"
            :locale="{ emptyText: '暂无 SKU，请先添加或生成规格组合' }"
            :pagination="false"
            row-key="rowKey"
            :scroll="{ x: 900 }"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'specLabel'">
                <span class="text-foreground text-xs font-medium">
                  {{ record.specLabel }}
                </span>
              </template>
              <template v-else-if="column.key === 'skuCode'">
                <Input
                  v-model:value="record.skuCode"
                  :maxlength="64"
                  placeholder="留空自动生成"
                  size="small"
                />
              </template>
              <template v-else-if="column.key === 'price'">
                <InputNumber
                  v-model:value="record.price"
                  class="w-full"
                  :min="0"
                  :precision="2"
                  size="small"
                />
              </template>
              <template v-else-if="column.key === 'marketPrice'">
                <InputNumber
                  v-model:value="record.marketPrice"
                  class="w-full"
                  :min="0"
                  :precision="2"
                  placeholder="可选"
                  size="small"
                />
              </template>
              <template v-else-if="column.key === 'stock'">
                <div v-if="record.id" class="flex flex-col leading-tight">
                  <span
                    class="text-foreground font-mono text-xs font-medium tabular-nums"
                    :data-testid="`mall-sku-stock-readonly-${record.id}`"
                  >
                    {{ record.stock }}
                  </span>
                  <span class="text-muted-foreground text-[11px]">
                    请走快捷调库存
                  </span>
                </div>
                <InputNumber
                  v-else
                  v-model:value="record.stock"
                  class="w-full"
                  :max="999_999"
                  :min="0"
                  :precision="0"
                  size="small"
                />
              </template>
              <template v-else-if="column.key === 'soldCount'">
                <span
                  class="text-muted-foreground font-mono text-xs tabular-nums"
                  :data-testid="
                    record.id ? `mall-sku-sold-${record.id}` : undefined
                  "
                >
                  {{ record.soldCount }}
                </span>
              </template>
              <template v-else-if="column.key === 'image'">
                <MallImageUploader
                  v-model="record.imageKey"
                  v-model:preview-url="record.imageUrl"
                  :alt="`${record.specLabel}规格图`"
                  button-text="上传"
                  compact
                  folder="sku"
                  :test-id="`mall-sku-image-${record.rowKey}`"
                />
              </template>
              <template v-else-if="column.key === 'status'">
                <Switch
                  :checked="record.status === 0"
                  checked-children="启"
                  size="small"
                  un-checked-children="停"
                  @change="
                    (val) =>
                      handleSkuStatusChange(
                        record as EditableMallSkuRow,
                        Boolean(val),
                      )
                  "
                />
              </template>
            </template>
          </Table>
        </section>

        <Divider class="my-1" />

        <!-- 纯结构化详情块 -->
        <section class="flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h3 class="text-foreground text-sm font-semibold">
                纯结构化图文详情块
              </h3>
              <span class="text-muted-foreground text-xs">
                仅支持 TEXT 与 IMAGE 块，严禁 HTML 标签与脚本协议
              </span>
            </div>
            <div class="flex items-center gap-2">
              <Button
                data-testid="mall-detail-add-text-btn"
                html-type="button"
                size="small"
                @click="addDetailBlock('TEXT')"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:document" />
                </template>
                添加文本块
              </Button>
              <Button
                data-testid="mall-detail-add-image-btn"
                html-type="button"
                size="small"
                @click="addDetailBlock('IMAGE')"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:picture" />
                </template>
                添加图片块
              </Button>
            </div>
          </div>

          <div
            v-if="detailBlocks.length === 0"
            class="border-border text-muted-foreground rounded-md border border-dashed px-4 py-6 text-center text-xs"
          >
            暂未配置商品详情块，可点击右上角按钮添加文本块或图片块。
          </div>

          <div v-else class="flex flex-col gap-3">
            <div
              v-for="(block, idx) in detailBlocks"
              :key="block.id"
              class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-muted-foreground font-mono text-xs">
                    #{{ idx + 1 }}
                  </span>
                  <Tag :color="block.type === 'IMAGE' ? 'blue' : 'default'">
                    {{ block.type === 'IMAGE' ? '图片块' : '文本块' }}
                  </Tag>
                </div>
                <div class="flex items-center gap-1">
                  <Button
                    :aria-label="`上移详情块 ${idx + 1}`"
                    :data-testid="`mall-detail-block-up-${idx}`"
                    :disabled="idx === 0"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="moveDetailBlock(idx, 'up')"
                  >
                    上移
                  </Button>
                  <Button
                    :aria-label="`下移详情块 ${idx + 1}`"
                    :disabled="idx === detailBlocks.length - 1"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="moveDetailBlock(idx, 'down')"
                  >
                    下移
                  </Button>
                  <Button
                    :aria-label="`删除详情块 ${idx + 1}`"
                    danger
                    html-type="button"
                    size="small"
                    type="text"
                    @click="removeDetailBlock(idx)"
                  >
                    删除
                  </Button>
                </div>
              </div>

              <div v-if="block.type === 'TEXT'" class="flex flex-col gap-1">
                <TextArea
                  v-model:value="block.content"
                  :data-testid="`mall-detail-block-text-${idx}`"
                  :maxlength="2000"
                  placeholder="请输入纯文本卖点描述（严禁输入 HTML 标签或脚本协议）"
                  :rows="3"
                />
                <span
                  v-if="containsForbiddenHtml(block.content)"
                  class="text-xs text-[var(--ant-color-error)]"
                >
                  检测到疑似 HTML 标签或脚本协议，保存前请移除。
                </span>
              </div>

              <div v-else class="flex flex-col gap-2">
                <MallImageUploader
                  v-model="block.imageKey"
                  v-model:preview-url="block.imageUrl"
                  :alt="`详情图片块 ${idx + 1}`"
                  folder="product"
                  :test-id="`mall-detail-block-image-${idx}`"
                />
                <Input
                  v-model:value="block.caption"
                  allow-clear
                  :maxlength="200"
                  placeholder="图片说明文字（选填，严禁 HTML 标签）"
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </Spin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="mall-product-submit-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存商品' : '创建商品' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
