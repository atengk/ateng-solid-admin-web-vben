<script lang="ts" setup>
import type { UploadProps } from 'antdv-next';

import type {
  I18nImportErrorVO,
  I18nImportResultVO,
  I18nLanguageVO,
} from '../api/i18n';
import type {
  I18nImportConflictStrategy,
  I18nMessageCategory,
} from '../i18n-helper';

import { reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Form,
  FormItem,
  message,
  Modal,
  Radio,
  RadioGroup,
  Select,
  SelectOption,
  Table,
  TextArea,
  Upload,
  UploadDragger,
} from 'antdv-next';

import { importI18nJsonFileApi, importI18nJsonPayloadApi } from '../api/i18n';
import {
  I18N_CATEGORY_OPTIONS,
  I18N_CONFLICT_STRATEGY_OPTIONS,
  MAX_JSON_IMPORT_BYTES,
  resolveUnhandledI18nErrorMessage,
} from '../i18n-helper';

/**
 * JSON 语言包原子校验导入弹窗（620px）：
 * 支持 `.json` 文件上传（≤ 2MB）与 JSON 文本直接粘贴两种提交方式；
 * 服务端整批原子校验，若任一条失败则零入库并展示键路径级明细表。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nJsonImportModal' });

const props = defineProps<{
  /** 默认选中目标语种 */
  defaultLocaleCode?: string;
  /** 可选语种清单 */
  languages: I18nLanguageVO[];
}>();

const emit = defineEmits<{
  imported: [info: { category: I18nMessageCategory; localeCode: string }];
}>();

const open = defineModel<boolean>('open', { default: false });

const inputMode = ref<'file' | 'text'>('file');
const importing = ref<boolean>(false);
const importError = ref<string>('');
const validationErrors = ref<I18nImportErrorVO[]>([]);

const JSON_TEXT_PLACEHOLDER =
  '例如：{ "ui": { "login": { "submit": "Sign In" } } }';

const form = reactive({
  category: 'UI' as I18nMessageCategory,
  conflictStrategy: 'OVERWRITE' as I18nImportConflictStrategy,
  localeCode: '',
  rawJson: '',
});

const errorColumns = [
  {
    customRender: ({ record }: { record: I18nImportErrorVO }) =>
      record.keyPath || '--',
    dataIndex: 'keyPath',
    ellipsis: true,
    key: 'keyPath',
    title: '键路径',
    width: 180,
  },
  {
    dataIndex: 'errorMessage',
    key: 'errorMessage',
    title: '校验失败原因',
  },
];

function resetState(): void {
  importError.value = '';
  validationErrors.value = [];
  importing.value = false;
  inputMode.value = 'file';
  form.localeCode =
    props.defaultLocaleCode ||
    props.languages.find((item) => item.status === 0)?.localeCode ||
    'zh-CN';
  form.category = 'UI';
  form.conflictStrategy = 'OVERWRITE';
  form.rawJson = '';
}

watch(open, (opened) => {
  if (opened) {
    resetState();
  }
});

function handleImportResult(result: I18nImportResultVO): void {
  if (result.failCount > 0 || result.errors.length > 0) {
    validationErrors.value = result.errors;
    importError.value = `整批校验未通过（共 ${result.totalCount} 条，失败 ${result.failCount} 条），本次导入已原子回滚零入库`;
    return;
  }
  message.success(
    `JSON 导入成功：新增 ${result.createdCount} 条，更新 ${result.updatedCount} 条，跳过 ${result.skippedCount} 条`,
  );
  open.value = false;
  emit('imported', { category: form.category, localeCode: form.localeCode });
}

function validateBeforeUpload(file: File): boolean | string {
  if (!file.name.trim().toLowerCase().endsWith('.json')) {
    importError.value = '仅支持上传 .json 格式语言包文件';
    return Upload.LIST_IGNORE;
  }
  if (file.size > MAX_JSON_IMPORT_BYTES) {
    importError.value = 'JSON 导入文件大小不能超过 2MB';
    return Upload.LIST_IGNORE;
  }
  importError.value = '';
  return true;
}

const handleCustomRequest: NonNullable<UploadProps['customRequest']> = async (
  options,
) => {
  if (importing.value) {
    return;
  }
  const rawFile = options.file;
  const uploadFile =
    rawFile instanceof File
      ? rawFile
      : new File([rawFile as BlobPart], 'locale.json', {
          type: 'application/json',
        });

  importing.value = true;
  importError.value = '';
  validationErrors.value = [];
  try {
    const result = await importI18nJsonFileApi(uploadFile, {
      category: form.category,
      conflictStrategy: form.conflictStrategy,
      localeCode: form.localeCode,
    });
    handleImportResult(result);
    options.onSuccess?.(result);
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      'JSON 语言包导入失败，请核对文件格式与体积上限',
    );
    if (msg) {
      importError.value = msg;
    }
    options.onError?.(
      error instanceof Error ? error : new Error(msg ?? '导入失败'),
    );
  } finally {
    importing.value = false;
  }
};

async function handleTextConfirm(): Promise<void> {
  if (importing.value) {
    return;
  }
  const trimmed = form.rawJson.trim();
  if (!trimmed) {
    importError.value = '请输入 JSON 文本内容后再提交导入';
    return;
  }
  importing.value = true;
  importError.value = '';
  validationErrors.value = [];
  try {
    const result = await importI18nJsonPayloadApi({
      category: form.category,
      conflictStrategy: form.conflictStrategy,
      localeCode: form.localeCode,
      rawJson: trimmed,
    });
    handleImportResult(result);
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      'JSON 文本导入失败，请核对语法与键值规范',
    );
    if (msg) {
      importError.value = msg;
    }
  } finally {
    importing.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="open"
    destroy-on-hidden
    :footer="null"
    title="导入 JSON 语言包"
    width="620px"
  >
    <div class="flex flex-col gap-3 pt-1">
      <Alert
        :closable="false"
        show-icon
        title="支持嵌套或平铺 JSON；单次限制 ≤ 2MB / ≤ 10 层深度 / ≤ 5,000 条，仅接受非空白文本值且全批原子校验。"
        type="info"
        variant="outlined"
      />

      <Form :model="form" layout="vertical">
        <div class="grid grid-cols-3 gap-3">
          <FormItem label="目标语种">
            <Select v-model:value="form.localeCode" class="w-full">
              <SelectOption
                v-for="lang in languages"
                :key="lang.localeCode"
                :disabled="lang.status !== 0"
                :value="lang.localeCode"
              >
                {{ lang.displayName }} ({{ lang.localeCode }})
              </SelectOption>
            </Select>
          </FormItem>

          <FormItem label="目标分类">
            <Select v-model:value="form.category" class="w-full">
              <SelectOption
                v-for="cat in I18N_CATEGORY_OPTIONS"
                :key="cat.value"
                :value="cat.value"
              >
                {{ cat.label }}
              </SelectOption>
            </Select>
          </FormItem>

          <FormItem label="冲突策略">
            <Select v-model:value="form.conflictStrategy" class="w-full">
              <SelectOption
                v-for="item in I18N_CONFLICT_STRATEGY_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </SelectOption>
            </Select>
          </FormItem>
        </div>

        <FormItem label="导入方式">
          <RadioGroup v-model:value="inputMode">
            <Radio value="file">上传 .json 文件</Radio>
            <Radio value="text">粘贴 JSON 文本</Radio>
          </RadioGroup>
        </FormItem>
      </Form>

      <Alert
        v-if="importError"
        :closable="false"
        data-testid="i18n-json-import-error"
        show-icon
        :title="importError"
        type="error"
        variant="outlined"
      />

      <div v-if="inputMode === 'file'" data-testid="i18n-json-upload">
        <UploadDragger
          accept=".json"
          :before-upload="validateBeforeUpload"
          :custom-request="handleCustomRequest"
          :disabled="importing"
          :multiple="false"
          :show-upload-list="false"
        >
          <div class="flex flex-col items-center gap-1.5 py-5 text-center">
            <IconifyIcon class="size-8 text-primary" icon="ep:upload-filled" />
            <div class="text-sm font-medium text-foreground">
              {{
                importing
                  ? '正在校验并原子导入 JSON 语言包...'
                  : '将 .json 文件拖到此处，或点击选择文件'
              }}
            </div>
            <div class="text-xs text-muted-foreground">
              支持平铺或嵌套对象，文件大小不超过 2MB
            </div>
          </div>
        </UploadDragger>
      </div>

      <TextArea
        v-else
        v-model:value="form.rawJson"
        class="font-mono"
        data-testid="i18n-json-raw-input"
        :placeholder="JSON_TEXT_PLACEHOLDER"
        :rows="8"
      />

      <Table
        v-if="validationErrors.length > 0"
        bordered
        :columns="errorColumns"
        data-testid="i18n-json-errors-table"
        :data-source="validationErrors"
        :pagination="false"
        :row-key="
          (record: I18nImportErrorVO, index?: number) =>
            `${index ?? 0}-${record.keyPath ?? ''}`
        "
        :scroll="{ y: 220 }"
        size="small"
      />

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button html-type="button" @click="open = false">关闭</Button>
        <Button
          v-if="inputMode === 'text'"
          data-testid="i18n-json-submit-btn"
          html-type="button"
          :loading="importing"
          type="primary"
          @click="handleTextConfirm"
        >
          执行导入
        </Button>
      </div>
    </div>
  </Modal>
</template>
