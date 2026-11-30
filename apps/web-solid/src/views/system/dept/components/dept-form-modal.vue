<script lang="ts" setup>
import type { DeptSaveRequest, DeptTreeVO, UserOptionVO } from '#/api';

import { nextTick, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, message } from 'antdv-next';

import { useVbenForm, z } from '#/adapter/form';
import {
  createDeptApi,
  getDeptDetailApi,
  getDeptTreeApi,
  getUserOptionsApi,
  resolveContextualErrorMessage,
  updateDeptApi,
} from '#/api';
import { preloadDicts, ROOT_DEPT_ID } from '#/utils';

import {
  DEPT_EMAIL_PATTERN,
  DEPT_PHONE_PATTERN,
  formatUserOptionLabel,
  mergeCurrentLeaderOption,
} from '../dept-helper';

/**
 * 部门新增与编辑弹窗：
 * 支持 `DeptTreeSelect` 防自环选择（禁用自身及全量子孙）、负责人异步检索与序列号防竞态，
 * 并在编辑态严格调用 `GET /{id}` 加载内存真明文联系电话与电子邮箱（ADR-0007）。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'DeptFormModal' });

const emit = defineEmits<{
  /** 部门新增或修改成功后触发，通知部门树刷新 */
  saved: [];
}>();

/** 部门弹窗打开入参载荷 */
export interface DeptFormModalData {
  /** 编辑模式下的目标部门雪花主键 */
  deptId?: string;
  /** 父视图已缓存的未筛选完整部门树（非空时免重复请求） */
  deptTree?: DeptTreeVO[];
  /** 新增下级时预设的上级部门主键 */
  initialParentId?: string;
  /** 弹窗操作模式（新增或编辑） */
  mode: 'create' | 'edit';
}

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const originalParentId = ref<string | undefined>(undefined);
const fullDeptTree = ref<DeptTreeVO[]>([]);
const leaderOptions = ref<UserOptionVO[]>([]);
const initialLeaderOptions = ref<UserOptionVO[]>([]);
const leaderLoading = ref(false);
const detailLoadFailed = ref(false);
const submitError = ref('');

let openSeq = 0;
let leaderSearchSeq = 0;
let lastLeaderKeyword: null | string = null;

function toSelectOptions(users: readonly UserOptionVO[]) {
  return users.map((item) => ({
    label: formatUserOptionLabel(item),
    value: item.userId,
  }));
}

async function handleSearchLeaders(keyword: string): Promise<void> {
  const normalized = keyword.trim();
  if (normalized === '' && lastLeaderKeyword === '') {
    return;
  }
  if (normalized === '' && initialLeaderOptions.value.length > 0) {
    leaderSearchSeq += 1;
    leaderLoading.value = false;
    leaderOptions.value = [...initialLeaderOptions.value];
    lastLeaderKeyword = '';
    syncLeaderSelectSchema();
    return;
  }

  const seq = ++leaderSearchSeq;
  leaderLoading.value = true;
  syncLeaderSelectSchema();
  try {
    const result = await getUserOptionsApi(normalized || undefined);
    if (seq !== leaderSearchSeq) {
      return;
    }
    leaderOptions.value = result;
    lastLeaderKeyword = normalized;
  } catch {
    if (seq === leaderSearchSeq) {
      leaderOptions.value = [];
      lastLeaderKeyword = null;
    }
  } finally {
    if (seq === leaderSearchSeq) {
      leaderLoading.value = false;
      syncLeaderSelectSchema();
    }
  }
}

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 92,
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'DeptTreeSelect',
      componentProps: {
        allowClear: false,
        includeRoot: true,
        placeholder: '请选择上级部门',
        treeData: [],
      },
      defaultValue: ROOT_DEPT_ID,
      fieldName: 'parentId',
      label: '上级部门',
      rules: z.string('请选择上级部门').trim().min(1, '请选择上级部门'),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'dept-form-name',
        maxlength: 50,
        placeholder: '请输入 2~50 个字符',
      },
      defaultValue: '',
      fieldName: 'deptName',
      label: '部门名称',
      rules: z
        .string('请输入部门名称')
        .trim()
        .min(2, '部门名称长度须在 2~50 个字符之间')
        .max(50, '部门名称长度须在 2~50 个字符之间')
        .refine((val) => !val.includes('/'), '部门名称不能包含路径分隔符 /'),
    },
    {
      component: 'InputNumber',
      componentProps: {
        class: 'w-full tabular-nums',
        'data-testid': 'dept-form-sort',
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
      label: '部门状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'dept-form-leader',
        loading: false,
        options: [],
        placeholder: '输入昵称或账号搜索',
        showSearch: {
          filterOption: false,
          onSearch: handleSearchLeaders,
        },
      },
      defaultValue: undefined,
      fieldName: 'leaderUserId',
      label: '部门负责人',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'dept-form-phone',
        maxlength: 20,
        placeholder: '请输入联系电话',
      },
      defaultValue: '',
      fieldName: 'phone',
      label: '联系电话',
      rules: z
        .string()
        .trim()
        .refine(
          (val) => !val || DEPT_PHONE_PATTERN.test(val),
          '请输入合法联系电话（5~20 位）',
        )
        .nullish(),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'dept-form-email',
        maxlength: 64,
        placeholder: '请输入电子邮箱',
      },
      defaultValue: '',
      fieldName: 'email',
      label: '电子邮箱',
      rules: z
        .string()
        .trim()
        .refine(
          (val) => !val || (val.length <= 64 && DEPT_EMAIL_PATTERN.test(val)),
          '请输入合法电子邮箱（64 字符内）',
        )
        .nullish(),
    },
  ],
  showDefaultActions: false,
});

function syncParentTreeSchema(): void {
  formApi.updateSchema([
    {
      componentProps: {
        allowClear: false,
        currentParentId:
          mode.value === 'edit' ? originalParentId.value : undefined,
        excludeDeptId: mode.value === 'edit' ? editingId.value : undefined,
        includeRoot: true,
        placeholder: '请选择上级部门',
        treeData: fullDeptTree.value,
      },
      fieldName: 'parentId',
    },
  ]);
}

function syncLeaderSelectSchema(): void {
  formApi.updateSchema([
    {
      componentProps: {
        allowClear: true,
        'data-testid': 'dept-form-leader',
        loading: leaderLoading.value,
        options: toSelectOptions(leaderOptions.value),
        placeholder: '输入昵称或账号搜索',
        showSearch: {
          filterOption: false,
          onSearch: handleSearchLeaders,
        },
      },
      fieldName: 'leaderUserId',
    },
  ]);
}

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  originalParentId.value = undefined;
  fullDeptTree.value = [];
  leaderOptions.value = [];
  initialLeaderOptions.value = [];
  leaderLoading.value = false;
  detailLoadFailed.value = false;
  submitError.value = '';
  leaderSearchSeq += 1;
  lastLeaderKeyword = null;
}

const [Modal, modalApi] = useVbenModal<DeptFormModalData>({
  cancelText: '取消',
  class: 'w-[580px]',
  confirmText: '保存部门',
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
  originalParentId.value = undefined;
  leaderOptions.value = [];
  initialLeaderOptions.value = [];
  leaderLoading.value = false;
  detailLoadFailed.value = false;
  submitError.value = '';
  leaderSearchSeq += 1;
  lastLeaderKeyword = null;

  modalApi.setState({
    confirmDisabled: true,
    confirmLoading: false,
    loading: true,
    title: data.mode === 'edit' ? '编辑部门' : '新增部门',
  });

  try {
    let usersLoaded = true;
    const preloadedTree = data.deptTree?.length ? data.deptTree : null;
    const [, tree, users, detail] = await Promise.all([
      preloadDicts(['commonStatus']),
      preloadedTree ? Promise.resolve(preloadedTree) : getDeptTreeApi(),
      getUserOptionsApi().catch(() => {
        usersLoaded = false;
        return [] as UserOptionVO[];
      }),
      data.mode === 'edit' && data.deptId
        ? getDeptDetailApi(data.deptId)
        : Promise.resolve(null),
    ]);

    if (currentSeq !== openSeq) {
      return;
    }

    fullDeptTree.value = tree;
    leaderOptions.value = detail
      ? mergeCurrentLeaderOption(users, detail)
      : [...users];
    initialLeaderOptions.value = [...leaderOptions.value];
    lastLeaderKeyword = usersLoaded ? '' : null;

    if (detail) {
      editingId.value = detail.id;
      originalParentId.value = detail.parentId || ROOT_DEPT_ID;
      syncParentTreeSchema();
      syncLeaderSelectSchema();
      await nextTick();
      await formApi.setValues({
        deptName: detail.deptName ?? '',
        email: detail.email ?? '',
        leaderUserId: detail.leaderUserId || undefined,
        parentId: detail.parentId || ROOT_DEPT_ID,
        phone: detail.phone ?? '',
        sort: detail.sort ?? 0,
        status: detail.status ?? 0,
      });
    } else {
      syncParentTreeSchema();
      syncLeaderSelectSchema();
      await nextTick();
      await formApi.reset({
        values: {
          deptName: '',
          email: '',
          leaderUserId: undefined,
          parentId: data.initialParentId?.trim() || ROOT_DEPT_ID,
          phone: '',
          sort: 0,
          status: 0,
        },
      });
    }

    await formApi.clearValidation();
    if (currentSeq === openSeq) {
      modalApi.setState({ confirmDisabled: false, loading: false });
    }
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载部门详情失败，请关闭重试',
    );
    modalApi.setState({ confirmDisabled: true, loading: false });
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
  const rawLeaderId =
    typeof values.leaderUserId === 'string' ? values.leaderUserId.trim() : '';
  const payload: DeptSaveRequest = {
    deptName: String(values.deptName ?? '').trim(),
    email: String(values.email ?? '').trim() || null,
    id: mode.value === 'edit' ? editingId.value : undefined,
    leaderUserId: rawLeaderId || null,
    parentId: String(values.parentId ?? '').trim() || ROOT_DEPT_ID,
    phone: String(values.phone ?? '').trim() || null,
    sort: Number(values.sort ?? 0),
    status: values.status === 1 ? 1 : 0,
  };

  submitError.value = '';
  modalApi.lock();
  try {
    if (mode.value === 'edit') {
      await updateDeptApi(payload, { silentError: true });
      message.success(`已保存部门【${payload.deptName}】`);
    } else {
      await createDeptApi(payload, { silentError: true });
      message.success(`已新增部门【${payload.deptName}】`);
    }
    emit('saved');
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存部门失败，请核对后重试',
    );
  } finally {
    modalApi.unlock();
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="dept-form-modal">
      <Alert
        v-if="submitError"
        data-testid="dept-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="dept-detail-error"
      >
        未能加载部门详情，请关闭弹窗后重试
      </div>

      <Form v-else />
    </div>
  </Modal>
</template>
