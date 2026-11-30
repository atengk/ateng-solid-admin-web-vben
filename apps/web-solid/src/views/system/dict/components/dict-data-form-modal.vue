<script lang="ts" setup>
import { computed, nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message, Radio, RadioGroup, Switch, Tag } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createDictDataApi,
  getDictDataDetailApi,
  resolveContextualErrorMessage,
  updateDictDataApi,
} from '#/api';
import { clearDictCache, normalizeTagType, preloadDicts } from '#/utils';

import { createDictDataFormSchema } from '../dict-config';
import {
  buildDictDataPayloadFromValues,
  DICT_TAG_TYPE_OPTIONS,
  resolveDictPreviewTag,
} from '../dict-helper';

/**
 * 动态字典明细新增与编辑弹窗（`520px`）：
 * 集成 6 档语义回显样式选择器、实时 `<Tag>` 样式预览区及同字典互斥默认项开关，
 * 保存成功后即时清理对应编码字典缓存。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'DictDataFormModal' });

const emit = defineEmits<{
  /** 字典明细保存成功后触发，附带所属字典类型编码 */
  saved: [dictType: string];
}>();

/** 字典明细弹窗打开入参载荷 */
export interface DictDataFormModalData {
  /** 编辑目标字典数据主键 */
  dictDataId?: string;
  /** 所属字典类型编码（锁定只读） */
  dictType: string;
  /** 操作模式（新增或编辑） */
  mode: 'create' | 'edit';
}

const mode = ref<'create' | 'edit'>('create');
const activeDictType = ref('');
const editingId = ref<string | undefined>(undefined);
const previewLabel = ref('');
const previewTagType = ref('');
const previewCssClass = ref('');
const detailLoadFailed = ref(false);
const submitError = ref('');
let openSeq = 0;

const previewTag = computed(() =>
  resolveDictPreviewTag(
    previewLabel.value,
    previewTagType.value,
    previewCssClass.value,
  ),
);

const [Form, formApi] = useVbenForm({
  commonConfig: { componentProps: { class: 'w-full' }, labelWidth: 92 },
  handleValuesChange: (values) => {
    previewLabel.value =
      typeof values.dictLabel === 'string' ? values.dictLabel : '';
    previewTagType.value =
      typeof values.tagType === 'string' ? values.tagType : '';
    previewCssClass.value =
      typeof values.cssClass === 'string' ? values.cssClass : '';
  },
  layout: 'horizontal',
  schema: createDictDataFormSchema(),
  showDefaultActions: false,
});

function resetLocalState(): void {
  mode.value = 'create';
  activeDictType.value = '';
  editingId.value = undefined;
  previewLabel.value = '';
  previewTagType.value = '';
  previewCssClass.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<DictDataFormModalData>({
  cancelText: '取消',
  class: 'w-[520px]',
  closeOnClickModal: false,
  confirmText: '保存字典数据',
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
  const data = modalApi.getData() ?? { dictType: '', mode: 'create' };

  mode.value = data.mode;
  activeDictType.value = data.dictType;
  editingId.value = undefined;
  previewLabel.value = '';
  previewTagType.value = '';
  previewCssClass.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';

  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: data.mode === 'edit' ? '编辑字典数据' : '新增字典数据',
  });

  await preloadDicts(['commonStatus']);
  if (currentSeq !== openSeq) {
    return;
  }

  if (data.mode === 'edit' && data.dictDataId) {
    try {
      const detail = await getDictDataDetailApi(data.dictDataId);
      if (currentSeq !== openSeq) {
        return;
      }
      editingId.value = detail.id;
      activeDictType.value = detail.dictType;
      const normalizedTag = normalizeTagType(detail.tagType) ?? '';
      previewLabel.value = detail.dictLabel ?? '';
      previewTagType.value = normalizedTag;
      previewCssClass.value = detail.cssClass ?? '';

      await nextTick();
      await formApi.setValues({
        cssClass: detail.cssClass ?? '',
        dictLabel: detail.dictLabel ?? '',
        dictType: detail.dictType ?? data.dictType,
        dictValue: detail.dictValue ?? '',
        isDefault: detail.isDefault === 1 ? 1 : 0,
        remark: detail.remark ?? '',
        sort: detail.sort ?? 0,
        status: detail.status ?? 0,
        tagType: normalizedTag,
      });
      await formApi.clearValidation();
      modalApi.setState({ confirmDisabled: false, loading: false });
    } catch (error) {
      if (currentSeq !== openSeq) {
        return;
      }
      detailLoadFailed.value = true;
      submitError.value = resolveContextualErrorMessage(
        error,
        '加载字典数据详情失败，请关闭重试',
      );
      modalApi.setState({ confirmDisabled: true, loading: false });
    }
    return;
  }

  await nextTick();
  await formApi.reset({
    values: {
      cssClass: '',
      dictLabel: '',
      dictType: data.dictType,
      dictValue: '',
      isDefault: 0,
      remark: '',
      sort: 0,
      status: 0,
      tagType: '',
    },
  });
  await formApi.clearValidation();
  if (currentSeq === openSeq) {
    modalApi.setState({ confirmDisabled: false, loading: false });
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
  const payload = buildDictDataPayloadFromValues(
    mode.value,
    editingId.value,
    activeDictType.value,
    values,
  );

  submitError.value = '';
  modalApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateDictDataApi(payload, { silentError: true });
      message.success(`已保存字典项【${payload.dictLabel}】`);
    } else {
      await createDictDataApi(payload, { silentError: true });
      message.success(`已新增字典项【${payload.dictLabel}】`);
    }
    clearDictCache(payload.dictType);
    emit('saved', payload.dictType);
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存字典数据失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="dict-data-form-modal">
      <Alert
        v-if="submitError"
        data-testid="dict-data-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="dict-data-detail-error"
      >
        未能加载字典数据详情，请关闭弹窗后重试
      </div>

      <template v-else>
        <div
          class="flex min-h-10 items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2"
          data-testid="dict-data-preview"
        >
          <span class="shrink-0 text-xs font-medium text-muted-foreground">
            样式实时预览
          </span>
          <Tag :class="previewTag.cssClass" :color="previewTag.color">
            {{ previewTag.label }}
          </Tag>
        </div>

        <Form>
          <template #tagType="slotProps">
            <RadioGroup
              class="flex flex-wrap gap-y-1.5"
              data-testid="dict-data-form-tag-type"
              :value="slotProps.modelValue ?? ''"
              @update:value="
                (val) => slotProps.componentField['onUpdate:modelValue'](val)
              "
            >
              <Radio
                v-for="opt in DICT_TAG_TYPE_OPTIONS"
                :key="opt.value"
                :data-testid="opt.testId"
                :value="opt.value"
              >
                {{ opt.label }}
              </Radio>
            </RadioGroup>
          </template>

          <template #isDefault="slotProps">
            <div class="flex flex-col items-start gap-1">
              <Switch
                :checked="slotProps.modelValue === 1"
                checked-children="默认"
                data-testid="dict-data-form-default"
                un-checked-children="否"
                @change="
                  (checked) =>
                    slotProps.componentField['onUpdate:modelValue'](
                      checked ? 1 : 0,
                    )
                "
              />
              <span class="text-xs text-muted-foreground">
                同一字典类型下仅允许一个默认项，开启后保存时将自动取消同类型其他默认项
              </span>
            </div>
          </template>
        </Form>
      </template>
    </div>
  </Modal>
</template>
