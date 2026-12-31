<script lang="ts" setup>
import type {
  PortalCategoryVO,
  PortalDownloadAdminVO,
  PortalDownloadSaveRequest,
  PortalDownloadUploadVO,
} from '../api/portal';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Switch,
  TabPane,
  Tabs,
  TextArea,
} from 'antdv-next';

import {
  createPortalDownloadApi,
  updatePortalDownloadApi,
} from '../api/portal';
import {
  flattenPortalCategoryOptions,
  resolvePortalErrorMessage,
} from '../portal-helper';
import PortalDownloadUploader from './portal-download-uploader.vue';
import PortalMediaUploader from './portal-media-uploader.vue';

/**
 * VBen 门户公开资料新增/编辑弹窗：
 * 集成 50MB 原始二进制流上传器、封面图 5MB 上传与多语种标题摘要表单。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalDownloadFormModal' });

const props = withDefaults(
  defineProps<{
    categories?: PortalCategoryVO[];
    defaultLocale?: string;
    downloadItem?: null | PortalDownloadAdminVO;
    enabledLocales?: string[];
    mode: 'create' | 'edit';
    open: boolean;
  }>(),
  {
    categories: () => [],
    defaultLocale: 'zh-CN',
    downloadItem: null,
    enabledLocales: () => ['zh-CN', 'en-US'],
  },
);

const emit = defineEmits<{
  saved: [item: PortalDownloadAdminVO];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const saving = ref(false);
const submitError = ref('');
const activeLocale = ref('zh-CN');

const form = reactive<{
  categoryId: null | string;
  coverKey: string;
  coverUrl: string;
  fileExt: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  sort: number;
  status: boolean;
  summaryI18n: Record<string, string>;
  titleI18n: Record<string, string>;
  versionLabel: string;
}>({
  categoryId: null,
  coverKey: '',
  coverUrl: '',
  fileExt: '',
  fileKey: '',
  fileName: '',
  fileSize: 0,
  sort: 10,
  status: true,
  summaryI18n: {},
  titleI18n: {},
  versionLabel: '',
});

const locales = computed(() => {
  const list =
    props.enabledLocales.length > 0 ? props.enabledLocales : ['zh-CN'];
  return list.includes(props.defaultLocale)
    ? list
    : [props.defaultLocale, ...list];
});

const categoryOptions = computed(() =>
  flattenPortalCategoryOptions(props.categories, props.defaultLocale).map(
    (item) => ({
      label: item.label,
      value: item.id,
    }),
  ),
);

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.categoryId = null;
  form.coverKey = '';
  form.coverUrl = '';
  form.fileKey = '';
  form.fileName = '';
  form.fileExt = '';
  form.fileSize = 0;
  form.versionLabel = '';
  form.sort = 10;
  form.status = true;
  form.titleI18n = {};
  form.summaryI18n = {};
  for (const locale of locales.value) {
    form.titleI18n[locale] = '';
    form.summaryI18n[locale] = '';
  }
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
}

function applyItem(item: PortalDownloadAdminVO): void {
  form.categoryId = item.categoryId ?? null;
  form.coverKey = item.coverKey ?? '';
  form.coverUrl = item.coverUrl ?? '';
  form.fileKey = item.fileKey ?? '';
  form.fileName = item.fileName ?? '';
  form.fileExt = item.fileExt ?? '';
  form.fileSize = Number(item.fileSize ?? 0);
  form.versionLabel = item.versionLabel ?? '';
  form.sort = Number(item.sort ?? 10);
  form.status = item.status === 1;
  form.titleI18n = {};
  form.summaryI18n = {};
  for (const locale of locales.value) {
    form.titleI18n[locale] = item.titleI18n[locale] ?? '';
    form.summaryI18n[locale] = item.summaryI18n[locale] ?? '';
  }
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
}

function handleFileUploaded(payload: PortalDownloadUploadVO): void {
  form.fileKey = payload.objectKey;
  form.fileName = payload.fileName;
  form.fileExt = payload.fileExt;
  form.fileSize = payload.fileSize;
  if (!form.titleI18n[props.defaultLocale]?.trim()) {
    form.titleI18n[props.defaultLocale] = payload.fileName.replace(
      /\.[^.]+$/,
      '',
    );
  }
}

function handleFileCleared(): void {
  form.fileKey = '';
  form.fileName = '';
  form.fileExt = '';
  form.fileSize = 0;
}

async function handleSubmit(): Promise<void> {
  if (saving.value) {
    return;
  }
  submitError.value = '';
  if (!form.fileKey.trim()) {
    submitError.value = '请先通过原始流上传公开资料文件';
    return;
  }
  if (!form.titleI18n[props.defaultLocale]?.trim()) {
    submitError.value = `请填写默认语种（${props.defaultLocale}）资料名称`;
    return;
  }

  const payload: PortalDownloadSaveRequest = {
    categoryId: form.categoryId || null,
    coverKey: form.coverKey.trim() || null,
    fileExt: form.fileExt.trim(),
    fileKey: form.fileKey.trim(),
    fileName: form.fileName.trim(),
    fileSize: form.fileSize,
    sort: form.sort,
    status: form.status ? 1 : 0,
    summaryI18n: { ...form.summaryI18n },
    titleI18n: { ...form.titleI18n },
    versionLabel: form.versionLabel.trim() || null,
  };

  saving.value = true;
  try {
    const saved =
      isEditMode.value && props.downloadItem
        ? await updatePortalDownloadApi(props.downloadItem.id, payload)
        : await createPortalDownloadApi(payload);
    message.success(isEditMode.value ? '资料已更新' : '资料已发布到下载中心');
    emit('update:open', false);
    emit('saved', saved);
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '保存公开资料失败');
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

watch(
  () => [props.open, props.mode, props.downloadItem?.id] as const,
  ([opened]) => {
    if (!opened) {
      return;
    }
    resetForm();
    if (isEditMode.value && props.downloadItem) {
      applyItem(props.downloadItem);
    }
  },
  { immediate: true },
);
</script>

<template>
  <Modal
    :footer="null"
    :open="props.open"
    :title="isEditMode ? '编辑公开资料' : '新增公开资料'"
    :width="680"
    @cancel="emit('update:open', false)"
  >
    <div class="flex flex-col gap-3" data-testid="portal-download-form-modal">
      <Alert
        v-if="submitError"
        data-testid="portal-download-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">
          资料源文件（50MB 原始流直传）
        </span>
        <PortalDownloadUploader
          :file-ext="form.fileExt"
          :file-key="form.fileKey"
          :file-name="form.fileName"
          :file-size="form.fileSize"
          test-id="portal-download-modal-uploader"
          @cleared="handleFileCleared"
          @uploaded="handleFileUploaded"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">所属分类</label>
          <Select
            v-model:value="form.categoryId"
            allow-clear
            :options="categoryOptions"
            placeholder="选择资料分类"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">版本标签</label>
          <Input
            v-model:value="form.versionLabel"
            allow-clear
            placeholder="如 v2.4 / 2026版"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">排序号</label>
          <InputNumber
            v-model:value="form.sort"
            class="w-full"
            :max="9999"
            :min="0"
          />
        </div>
      </div>

      <div class="flex items-center gap-3 text-xs">
        <span class="text-foreground font-medium">公开上线</span>
        <Switch
          v-model:checked="form.status"
          checked-children="上线"
          un-checked-children="下线"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">资料封面图</span>
        <PortalMediaUploader
          v-model="form.coverKey"
          v-model:preview-url="form.coverUrl"
          compact
          folder="download"
          test-id="portal-download-cover-uploader"
        />
      </div>

      <div class="border-border rounded-md border p-3">
        <Tabs v-model:active-key="activeLocale" size="small">
          <TabPane
            v-for="locale in locales"
            :key="locale"
            :tab="locale === props.defaultLocale ? `${locale} (默认)` : locale"
          />
        </Tabs>
        <div class="mt-2 flex flex-col gap-2">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              资料名称（{{ activeLocale }}）
            </label>
            <Input
              v-model:value="form.titleI18n[activeLocale]"
              allow-clear
              data-testid="portal-download-title-input"
              placeholder="例如：企业级多租户架构白皮书"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              资料简介（{{ activeLocale }}）
            </label>
            <TextArea
              v-model:value="form.summaryI18n[activeLocale]"
              :rows="2"
              placeholder="简介说明文档适用对象与核心章节"
            />
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <Button
          :disabled="saving"
          html-type="button"
          @click="emit('update:open', false)"
        >
          取消
        </Button>
        <Button
          data-testid="portal-download-submit-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存修改' : '确认发布' }}
        </Button>
      </div>
    </div>
  </Modal>
</template>
