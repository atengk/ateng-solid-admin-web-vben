<script lang="ts" setup>
import type { PostSaveRequest } from '#/api';

import { nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message } from 'antdv-next';

import { useVbenForm, z } from '#/adapter/form';
import {
  createPostApi,
  getPostDetailApi,
  resolveContextualErrorMessage,
  updatePostApi,
} from '#/api';
import { preloadDicts } from '#/utils';

/**
 * 岗位新增与编辑弹窗：
 * 采用 VBen `useVbenModal` + `useVbenForm`，编辑态从详情接口加载内存真明文，失败内联展示保留草稿。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'PostFormModal' });

const emit = defineEmits<{
  /** 岗位新增或修改成功后触发，通知列表页刷新数据 */
  saved: [];
}>();

/** 岗位弹窗打开入参载荷 */
export interface PostFormModalData {
  /** 弹窗操作模式（新增或编辑） */
  mode: 'create' | 'edit';
  /** 编辑模式下的目标岗位雪花主键 */
  postId?: string;
}

const POST_CODE_PATTERN = /^[A-Za-z0-9_-]{2,64}$/;

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const detailLoadFailed = ref(false);
const submitError = ref('');
let openSeq = 0;

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 88,
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'post-form-code',
        maxlength: 64,
        placeholder: '例如 CTO、PM、HR_BP',
      },
      defaultValue: '',
      fieldName: 'postCode',
      label: '岗位编码',
      rules: z
        .string()
        .trim()
        .regex(
          POST_CODE_PATTERN,
          '岗位编码须为 2~64 位字母、数字、下划线或短横线',
        ),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'post-form-name',
        maxlength: 50,
        placeholder: '请输入 2~50 个字符',
      },
      defaultValue: '',
      fieldName: 'postName',
      label: '岗位名称',
      rules: z
        .string()
        .trim()
        .min(2, '岗位名称长度须在 2~50 个字符之间')
        .max(50, '岗位名称长度须在 2~50 个字符之间'),
    },
    {
      component: 'InputNumber',
      componentProps: {
        class: 'w-full tabular-nums',
        'data-testid': 'post-form-sort',
        max: 9999,
        min: 0,
        precision: 0,
      },
      defaultValue: 0,
      fieldName: 'sort',
      label: '显示排序',
      rules: z
        .number('请输入显示排序（0~9999 整数）')
        .int('显示排序须为整数')
        .min(0, '显示排序不能小于 0')
        .max(9999, '显示排序不能大于 9999'),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '岗位状态',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'post-form-remark',
        maxlength: 500,
        placeholder: '可选填写岗位职责补充说明',
        rows: 3,
        showCount: true,
      },
      defaultValue: '',
      fieldName: 'remark',
      label: '备注',
      labelClass: 'self-start pt-1',
      rules: z
        .string()
        .trim()
        .max(500, '备注长度不能超过 500 个字符')
        .nullish(),
    },
  ],
  showDefaultActions: false,
});

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<PostFormModalData>({
  cancelText: '取消',
  class: 'w-[500px]',
  confirmText: '保存岗位',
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
    title: data.mode === 'edit' ? '编辑岗位' : '新增岗位',
  });

  await preloadDicts(['commonStatus']);
  if (currentSeq !== openSeq) {
    return;
  }

  if (data.mode === 'edit' && data.postId) {
    try {
      const detail = await getPostDetailApi(data.postId);
      if (currentSeq !== openSeq) {
        return;
      }
      editingId.value = detail.id;
      await nextTick();
      await formApi.setValues({
        postCode: detail.postCode ?? '',
        postName: detail.postName ?? '',
        remark: detail.remark ?? '',
        sort: detail.sort ?? 0,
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
        '加载岗位详情失败，请关闭重试',
      );
      modalApi.setState({ confirmDisabled: true, loading: false });
    }
    return;
  }

  await nextTick();
  await formApi.reset({
    values: {
      postCode: '',
      postName: '',
      remark: '',
      sort: 0,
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
  const payload: PostSaveRequest = {
    id: mode.value === 'edit' ? editingId.value : undefined,
    postCode: String(values.postCode ?? '').trim(),
    postName: String(values.postName ?? '').trim(),
    remark: String(values.remark ?? '').trim() || null,
    sort: Number(values.sort ?? 0),
    status: values.status === 1 ? 1 : 0,
  };

  submitError.value = '';
  modalApi.lock();
  try {
    if (mode.value === 'edit') {
      await updatePostApi(payload, { silentError: true });
      message.success(`已保存岗位【${payload.postName}】`);
    } else {
      await createPostApi(payload, { silentError: true });
      message.success(`已新增岗位【${payload.postName}】`);
    }
    emit('saved');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存岗位失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="post-form-modal">
      <Alert
        v-if="submitError"
        data-testid="post-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="post-detail-error"
      >
        未能加载岗位详情，请关闭弹窗后重试
      </div>

      <Form v-else />
    </div>
  </Modal>
</template>
