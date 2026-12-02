<script lang="ts" setup>
import { nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createDictTypeApi,
  getDictTypeDetailApi,
  resolveContextualErrorMessage,
  updateDictTypeApi,
} from '#/api';
import { clearDictCache, preloadDicts } from '#/utils';

import {
  createDictTypeCodeComponentProps,
  createDictTypeFormSchema,
} from '../dict-config';
import { buildDictTypePayloadFromValues } from '../dict-helper';

/**
 * 动态字典类型新增与编辑弹窗（`480px`）：
 * 编辑态拉取真实详情并锁定 `dictType` 只读不可更改，保存成功后精准清除客户端字典缓存。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'DictTypeFormModal' });

const emit = defineEmits<{
  /** 字典类型保存成功后触发，附带受影响的字典编码 */
  saved: [dictType: string];
}>();

/** 字典类型表单弹窗打开入参载荷 */
export interface DictTypeFormModalData {
  /** 编辑目标字典类型主键 */
  dictTypeId?: string;
  /** 操作模式（新增或编辑） */
  mode: 'create' | 'edit';
}

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const detailLoadFailed = ref(false);
const submitError = ref('');
let openSeq = 0;

const [Form, formApi] = useVbenForm({
  commonConfig: { componentProps: { class: 'w-full' }, labelWidth: 92 },
  layout: 'horizontal',
  schema: createDictTypeFormSchema(() => mode.value),
  showDefaultActions: false,
});

function syncDictTypeCodeField(isEdit: boolean): void {
  formApi.updateSchema([
    {
      componentProps: createDictTypeCodeComponentProps(isEdit),
      description: isEdit
        ? '字典类型编码创建后锁定只读，避免破坏业务引用一致性'
        : undefined,
      fieldName: 'dictType',
    },
  ]);
}

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<DictTypeFormModalData>({
  cancelText: '取消',
  class: 'w-[480px]',
  closeOnClickModal: false,
  confirmText: '保存字典类型',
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
  const data = modalApi.getData() ?? { mode: 'create' };

  mode.value = data.mode;
  editingId.value = undefined;
  detailLoadFailed.value = false;
  submitError.value = '';

  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: data.mode === 'edit' ? '编辑字典类型' : '新增字典类型',
  });

  await preloadDicts(['commonStatus']);
  if (currentSeq !== openSeq) {
    return;
  }

  const isEdit = data.mode === 'edit' && Boolean(data.dictTypeId);
  syncDictTypeCodeField(isEdit);

  if (isEdit && data.dictTypeId) {
    try {
      const detail = await getDictTypeDetailApi(data.dictTypeId);
      if (currentSeq !== openSeq) {
        return;
      }
      editingId.value = detail.id;
      await nextTick();
      await formApi.setValues({
        dictName: detail.dictName ?? '',
        dictType: detail.dictType ?? '',
        remark: detail.remark ?? '',
        status: detail.status ?? 0,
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
        '加载字典类型详情失败，请关闭重试',
      );
      modalApi.setState({ confirmDisabled: true, loading: false });
    }
    return;
  }

  await nextTick();
  await formApi.reset({
    values: {
      dictName: '',
      dictType: '',
      remark: '',
      status: 0,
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
  const payload = buildDictTypePayloadFromValues(
    mode.value,
    editingId.value,
    values,
  );

  submitError.value = '';
  modalApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateDictTypeApi(payload, { silentError: true });
      message.success(`已保存字典类型【${payload.dictName}】`);
    } else {
      await createDictTypeApi(payload, { silentError: true });
      message.success(`已新增字典类型【${payload.dictName}】`);
    }
    if (payload.dictType) {
      clearDictCache(payload.dictType);
    }
    emit('saved', payload.dictType ?? '');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存字典类型失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="dict-type-form-modal">
      <Alert
        v-if="submitError"
        data-testid="dict-type-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="dict-type-detail-error"
      >
        未能加载字典类型详情，请关闭弹窗后重试
      </div>

      <Form v-else />
    </div>
  </Modal>
</template>
