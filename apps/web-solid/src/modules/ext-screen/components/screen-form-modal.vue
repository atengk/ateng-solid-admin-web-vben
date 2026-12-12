<script lang="ts" setup>
import type { ScreenDetailVO, ScreenThemeCode } from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import {
  Alert,
  Button,
  Checkbox,
  Input,
  InputNumber,
  message,
  Select,
  Skeleton,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createScreenApi,
  getScreenDetailApi,
  updateScreenApi,
} from '../api/screen-admin';
import { SCREEN_THEME_OPTIONS } from '../screen-helper';

/**
 * 实时数据大屏新建与基础元信息编辑弹窗（580px）：
 * 新建支持勾选「套用 1920x1080 六类指标卡片示例模板（创建即运行）」；
 * 严格使用内存态表单与统一内联错误横幅。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface ScreenFormModalData {
  mode: 'create' | 'edit';
  screenId?: string;
}

defineOptions({ name: 'ScreenFormModal' });

const emit = defineEmits<{
  saved: [detail: ScreenDetailVO, isCreate: boolean];
}>();

interface ScreenFormState {
  applyDefaultTemplate: boolean;
  canvasHeight: number;
  canvasWidth: number;
  description: string;
  screenCode: string;
  screenName: string;
  themeCode: ScreenThemeCode;
}

function createInitialForm(): ScreenFormState {
  return {
    applyDefaultTemplate: true,
    canvasHeight: 1080,
    canvasWidth: 1920,
    description: '',
    screenCode: '',
    screenName: '',
    themeCode: 'ateng-screen-dark',
  };
}

const formState = reactive<ScreenFormState>(createInitialForm());
const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string>('');
const loadedVersion = ref<number | undefined>(undefined);
const detailLoading = ref<boolean>(false);
const detailLoadFailed = ref<boolean>(false);
const submitting = ref<boolean>(false);
const submitError = ref<string>('');
let openSeq = 0;

const modalTitle = computed(() =>
  mode.value === 'create' ? '新建实时数据大屏' : '编辑大屏元信息',
);

const themeSelectOptions = computed(() =>
  SCREEN_THEME_OPTIONS.map((item) => ({
    label: item.label,
    value: item.value,
  })),
);

function resetForm(): void {
  openSeq += 1;
  Object.assign(formState, createInitialForm());
  mode.value = 'create';
  editingId.value = '';
  loadedVersion.value = undefined;
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
}

async function prepareForm(data?: ScreenFormModalData): Promise<void> {
  resetForm();
  const seq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.screenId?.trim() ?? '';

  modalApi.setState({
    title: targetMode === 'create' ? '新建实时数据大屏' : '编辑大屏元信息',
  });

  if (targetMode === 'create') {
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少大屏主键参数，请关闭重试';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getScreenDetailApi(editingId.value);
    if (seq !== openSeq) {
      return;
    }
    loadedVersion.value = detail.version;
    formState.screenName = detail.screenName ?? '';
    formState.screenCode = detail.screenCode ?? '';
    formState.description = detail.description ?? '';
    formState.canvasWidth = detail.canvasWidth || 1920;
    formState.canvasHeight = detail.canvasHeight || 1080;
    formState.themeCode = detail.themeCode || 'ateng-screen-dark';
  } catch (error) {
    if (seq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载大屏详情失败，请关闭重试',
    );
  } finally {
    if (seq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function validateForm(): null | string {
  const name = formState.screenName.trim();
  if (!name) {
    return '请输入大屏名称';
  }
  if (name.length > 120) {
    return '大屏名称长度不能超过 120 个字符';
  }
  if (mode.value === 'create') {
    const code = formState.screenCode.trim();
    if (!code) {
      return '请输入大屏编码';
    }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,63}$/.test(code)) {
      return '编码仅支持字母数字开头，可含下划线与连字符（2~64 位）';
    }
  }
  if (formState.description.length > 500) {
    return '说明长度不能超过 500 个字符';
  }
  return null;
}

async function handleSubmit(): Promise<void> {
  if (submitting.value || detailLoading.value || detailLoadFailed.value) {
    return;
  }
  const validationError = validateForm();
  if (validationError) {
    submitError.value = validationError;
    return;
  }

  submitError.value = '';
  submitting.value = true;
  modalApi.setState({ confirmLoading: true, submitting: true });
  try {
    if (mode.value === 'create') {
      const created = await createScreenApi({
        applyDefaultTemplate: formState.applyDefaultTemplate,
        canvasHeight: formState.canvasHeight,
        canvasWidth: formState.canvasWidth,
        description: formState.description.trim() || undefined,
        screenCode: formState.screenCode.trim(),
        screenName: formState.screenName.trim(),
        themeCode: formState.themeCode,
      });
      message.success(`已新建大屏【${created.screenName}】`);
      emit('saved', created, true);
      await modalApi.close();
      return;
    }

    if (!editingId.value) {
      submitError.value = '缺少有效的大屏主键，无法保存';
      return;
    }
    const updated = await updateScreenApi(editingId.value, {
      canvasHeight: formState.canvasHeight,
      canvasWidth: formState.canvasWidth,
      description: formState.description.trim() || undefined,
      screenName: formState.screenName.trim(),
      themeCode: formState.themeCode,
      version: loadedVersion.value,
    });
    message.success(`已更新大屏【${updated.screenName}】基础配置`);
    emit('saved', updated, false);
    await modalApi.close();
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存大屏配置失败，请检查输入后重试',
    );
  } finally {
    submitting.value = false;
    modalApi.setState({ confirmLoading: false, submitting: false });
  }
}

const [Modal, modalApi] = useVbenModal<ScreenFormModalData>({
  class: 'w-[580px]',
  destroyOnClose: true,
  onClosed: () => {
    resetForm();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      resetForm();
      return;
    }
    void prepareForm(modalApi.getData());
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: modalTitle.value,
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="screen-form-dialog">
      <Alert
        v-if="submitError"
        data-testid="screen-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 5 }" />

      <div v-else class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            大屏名称 <span class="text-red-500">*</span>
          </label>
          <Input
            v-model:value="formState.screenName"
            allow-clear
            data-testid="screen-form-name-input"
            :maxlength="120"
            placeholder="例如：生产运维实时监测驾驶舱"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            大屏编码 <span class="text-red-500">*</span>
          </label>
          <Input
            v-model:value="formState.screenCode"
            allow-clear
            class="font-mono"
            data-testid="screen-form-code-input"
            :disabled="mode === 'edit'"
            :maxlength="64"
            placeholder="租户内唯一编码，如 ops_cockpit_01"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">画布主题</label>
          <Select
            v-model:value="formState.themeCode"
            class="w-full"
            :options="themeSelectOptions"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">基准宽度</label>
            <InputNumber
              v-model:value="formState.canvasWidth"
              class="w-full"
              :max="7680"
              :min="640"
              :step="80"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">基准高度</label>
            <InputNumber
              v-model:value="formState.canvasHeight"
              class="w-full"
              :max="4320"
              :min="480"
              :step="60"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">业务说明</label>
          <TextArea
            v-model:value="formState.description"
            :maxlength="500"
            placeholder="可选，描述该大屏服务的业务域或展示场景"
            :rows="2"
            show-count
          />
        </div>

        <div v-if="mode === 'create'" class="pt-1">
          <Checkbox
            v-model:checked="formState.applyDefaultTemplate"
            data-testid="screen-form-apply-template"
          >
            套用 1920×1080 六类指标卡片示例模板（创建即运行）
          </Checkbox>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button @click="modalApi.close()">取消</Button>
        <Button
          data-testid="screen-form-submit"
          :disabled="detailLoading || detailLoadFailed"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ mode === 'create' ? '确认新建' : '保存修改' }}
        </Button>
      </div>
    </template>
  </Modal>
</template>
