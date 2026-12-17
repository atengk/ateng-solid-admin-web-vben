<script lang="ts" setup>
import type { FormInstance, Rule } from 'antdv-next';

import type { CommonStatus } from '#/api';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  RadioGroup,
  Skeleton,
  Switch,
  TextArea,
} from 'antdv-next';

import {
  createI18nLanguageApi,
  getI18nLanguageDetailApi,
  updateI18nLanguageApi,
} from '../api/i18n';
import {
  isValidBcp47LocaleCode,
  resolveUnhandledI18nErrorMessage,
} from '../i18n-helper';

/**
 * 平台全局语种新增与编辑弹窗（520px）：
 * 新增时严格校验 BCP-47 语种标签格式；编辑时锁定 `localeCode` 仅更新展示名称、排序与备注。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nLanguageFormModal' });

const props = defineProps<{
  /** 编辑目标语种主键 */
  languageId?: string;
  /** 表单模式（新增 / 编辑） */
  mode: 'create' | 'edit';
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>('open', { default: false });

const isEdit = computed<boolean>(() => props.mode === 'edit');
const formRef = ref<FormInstance>();
const loadingDetail = ref<boolean>(false);
const saving = ref<boolean>(false);
const submitError = ref<string>('');

const form = reactive({
  displayName: '',
  englishName: '',
  isDefault: false,
  localeCode: '',
  remark: '',
  sort: 10,
  status: 0 as CommonStatus,
});

const rules = computed<Record<string, Rule[]>>(() => ({
  displayName: [
    { message: '请输入母语展示名称', required: true, trigger: 'blur' },
    { max: 64, message: '母语展示名称长度不能超过 64 个字符', trigger: 'blur' },
  ],
  englishName: [
    { max: 64, message: '英文辅助名称长度不能超过 64 个字符', trigger: 'blur' },
  ],
  localeCode: [
    {
      required: !isEdit.value,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        if (isEdit.value) {
          return;
        }
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          throw new Error('请输入 BCP-47 语种编码');
        }
        if (!isValidBcp47LocaleCode(trimmed)) {
          throw new Error('语种编码格式不合法（如 zh-CN、en-US、ja-JP）');
        }
      },
    },
  ],
  remark: [
    { max: 255, message: '备注长度不能超过 255 个字符', trigger: 'blur' },
  ],
}));

function resetForm(): void {
  submitError.value = '';
  form.localeCode = '';
  form.displayName = '';
  form.englishName = '';
  form.sort = 10;
  form.status = 0;
  form.isDefault = false;
  form.remark = '';
  formRef.value?.clearValidate?.();
}

async function loadDetail(): Promise<void> {
  if (!isEdit.value || !props.languageId) {
    resetForm();
    return;
  }
  resetForm();
  loadingDetail.value = true;
  try {
    const detail = await getI18nLanguageDetailApi(props.languageId);
    form.localeCode = detail.localeCode;
    form.displayName = detail.displayName;
    form.englishName = detail.englishName ?? '';
    form.sort = detail.sort ?? 0;
    form.status = detail.status;
    form.isDefault = Boolean(detail.isDefault);
    form.remark = detail.remark ?? '';
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '读取语种详情失败，请稍后重试',
    );
    if (msg) {
      submitError.value = msg;
    }
  } finally {
    loadingDetail.value = false;
  }
}

watch(
  () => [open.value, props.mode, props.languageId] as const,
  ([opened]) => {
    if (opened) {
      void loadDetail();
    } else {
      resetForm();
    }
  },
);

async function handleConfirm(): Promise<void> {
  if (saving.value || loadingDetail.value) {
    return;
  }
  const valid = await formRef.value
    ?.validate()
    .then(() => true)
    .catch(() => false);
  if (!valid) {
    return;
  }
  saving.value = true;
  submitError.value = '';
  try {
    if (isEdit.value && props.languageId) {
      await updateI18nLanguageApi(props.languageId, {
        displayName: form.displayName.trim(),
        englishName: form.englishName.trim() || null,
        remark: form.remark.trim() || null,
        sort: form.sort,
      });
      message.success(`已更新语种【${form.displayName.trim()}】`);
    } else {
      await createI18nLanguageApi({
        displayName: form.displayName.trim(),
        englishName: form.englishName.trim() || null,
        isDefault: form.status === 0 ? form.isDefault : false,
        localeCode: form.localeCode.trim(),
        remark: form.remark.trim() || null,
        sort: form.sort,
        status: form.status,
      });
      message.success(`已新增语种【${form.displayName.trim()}】`);
    }
    open.value = false;
    emit('saved');
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '保存语种配置失败，请核对表单输入',
    );
    if (msg) {
      submitError.value = msg;
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="open"
    destroy-on-hidden
    :footer="null"
    :title="isEdit ? '编辑平台语种' : '新增平台语种'"
    width="520px"
  >
    <div class="flex flex-col gap-3 pt-1">
      <Alert
        v-if="submitError"
        :closable="false"
        data-testid="i18n-lang-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loadingDetail" active :paragraph="{ rows: 4 }" />

      <Form v-else ref="formRef" :model="form" :rules="rules" layout="vertical">
        <FormItem label="语种编码 (BCP-47)" name="localeCode">
          <Input
            v-model:value="form.localeCode"
            class="font-mono"
            data-testid="i18n-lang-code-input"
            :disabled="isEdit"
            :maxlength="32"
            placeholder="如 zh-CN、en-US、ja-JP"
            :readonly="isEdit"
          />
        </FormItem>

        <FormItem label="母语展示名称" name="displayName">
          <Input
            v-model:value="form.displayName"
            data-testid="i18n-lang-display-input"
            :maxlength="64"
            placeholder="如 日本語、Deutsch、Français"
          />
        </FormItem>

        <FormItem label="英文辅助名称" name="englishName">
          <Input
            v-model:value="form.englishName"
            data-testid="i18n-lang-english-input"
            :maxlength="64"
            placeholder="可选，如 Japanese"
          />
        </FormItem>

        <div class="grid grid-cols-2 gap-4">
          <FormItem label="排序号" name="sort">
            <InputNumber
              v-model:value="form.sort"
              class="w-full"
              :max="99999"
              :min="0"
            />
          </FormItem>

          <FormItem v-if="!isEdit" label="启停状态" name="status">
            <RadioGroup v-model:value="form.status">
              <Radio :value="0">启用</Radio>
              <Radio :value="1">停用</Radio>
            </RadioGroup>
          </FormItem>
        </div>

        <FormItem v-if="!isEdit" label="设为系统默认语种">
          <Switch
            v-model:checked="form.isDefault"
            checked-children="是"
            :disabled="form.status !== 0"
            un-checked-children="否"
          />
        </FormItem>

        <FormItem label="备注" name="remark">
          <TextArea
            v-model:value="form.remark"
            :maxlength="255"
            placeholder="可选备注说明"
            :rows="2"
          />
        </FormItem>
      </Form>

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button html-type="button" @click="open = false">取消</Button>
        <Button
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleConfirm"
        >
          {{ isEdit ? '保存配置' : '确认新增' }}
        </Button>
      </div>
    </div>
  </Modal>
</template>
