<script lang="ts" setup>
import type { ExtFileVO, FileShareVO } from '../api/file';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Input, InputNumber, message, Tag } from 'antdv-next';

import { createAdminFileShareApi } from '../api/file';
import {
  buildPublicFileShareUrl,
  copyPlainText,
  FILE_SHARE_DEFAULT_EXPIRE_DAYS,
  FILE_SHARE_EXPIRE_PRESET_DAYS,
  FILE_SHARE_MAX_DOWNLOADS_CAP,
  FILE_SHARE_MAX_EXPIRE_DAYS,
  formatFileSize,
  formatShareClipboardBundle,
  generateRandomExtractCode,
  resolveBizScopeMeta,
  resolveFileErrorMessage,
  validateShareExtractCode,
} from '../file-helper';

/**
 * VBen 创建受控文件外链分享弹窗：
 * 支持有效期（1~30 天）、可选 4~8 位提取码（含随机生成）与可选下载次数上限；
 * 创建成功后原位切换为分发结果态，支持一键复制公开分享链接与当次回显的提取码。
 *
 * @author Ateng
 * @since 2026-12-30
 */
export interface ExtFileShareCreateModalData {
  file: ExtFileVO;
}

defineOptions({ name: 'ExtFileShareCreateModal' });

const emit = defineEmits<{
  created: [share: FileShareVO];
}>();

const targetFile = ref<ExtFileVO | null>(null);
const errorMessage = ref('');
const createdShare = ref<FileShareVO | null>(null);

const form = reactive<{
  expireDays: number;
  extractCode: string;
  maxDownloads: null | number;
}>({
  expireDays: FILE_SHARE_DEFAULT_EXPIRE_DAYS,
  extractCode: '',
  maxDownloads: null,
});

const createdShareUrl = computed(() =>
  createdShare.value
    ? buildPublicFileShareUrl(createdShare.value.shareCode)
    : '',
);

function resetState(): void {
  form.expireDays = FILE_SHARE_DEFAULT_EXPIRE_DAYS;
  form.extractCode = '';
  form.maxDownloads = null;
  errorMessage.value = '';
  createdShare.value = null;
}

function applyExpireDaysPreset(days: number): void {
  form.expireDays = days;
}

function handleGenerateExtractCode(): void {
  form.extractCode = generateRandomExtractCode(4);
  errorMessage.value = '';
}

function handleMaxDownloadsChange(value: null | number | string): void {
  if (value === null || value === '' || value === undefined) {
    form.maxDownloads = null;
    return;
  }
  const numeric = Number(value);
  form.maxDownloads = Number.isFinite(numeric) ? Math.trunc(numeric) : null;
}

async function handleCopyShareUrl(): Promise<void> {
  await copyPlainText(createdShareUrl.value, '已复制公开分享链接');
}

async function handleCopyExtractCode(): Promise<void> {
  if (!createdShare.value?.extractCode) {
    return;
  }
  await copyPlainText(createdShare.value.extractCode, '已复制提取码');
}

async function handleCopyAll(): Promise<void> {
  const bundle = formatShareClipboardBundle(
    createdShareUrl.value,
    createdShare.value?.extractCode,
  );
  await copyPlainText(
    bundle,
    createdShare.value?.extractCode
      ? '已复制分享链接与提取码'
      : '已复制公开分享链接',
  );
}

const [Modal, modalApi] = useVbenModal<ExtFileShareCreateModalData>({
  cancelText: '取消',
  class: 'w-[540px]',
  confirmText: '生成外链',
  destroyOnClose: true,
  onConfirm: async () => {
    errorMessage.value = '';
    if (!targetFile.value?.id) {
      errorMessage.value = '未选择有效的目标文件';
      return;
    }

    const days = Math.trunc(Number(form.expireDays));
    if (
      !Number.isFinite(days) ||
      days < 1 ||
      days > FILE_SHARE_MAX_EXPIRE_DAYS
    ) {
      errorMessage.value = `有效天数须介于 1 ~ ${FILE_SHARE_MAX_EXPIRE_DAYS} 天之间`;
      return;
    }

    const codeError = validateShareExtractCode(form.extractCode);
    if (codeError) {
      errorMessage.value = codeError;
      return;
    }

    let normalizedMaxDownloads: number | undefined;
    if (form.maxDownloads !== null && form.maxDownloads !== undefined) {
      const parsedMax = Math.trunc(Number(form.maxDownloads));
      if (
        !Number.isFinite(parsedMax) ||
        parsedMax < 1 ||
        parsedMax > FILE_SHARE_MAX_DOWNLOADS_CAP
      ) {
        errorMessage.value = `下载次数上限须介于 1 ~ ${FILE_SHARE_MAX_DOWNLOADS_CAP} 之间`;
        return;
      }
      normalizedMaxDownloads = parsedMax;
    }

    modalApi.lock();
    try {
      const created = await createAdminFileShareApi({
        expireDays: days,
        extractCode: form.extractCode.trim() || undefined,
        fileId: targetFile.value.id,
        maxDownloads: normalizedMaxDownloads,
      });
      createdShare.value = created;
      modalApi.setState({
        cancelText: '完成',
        showConfirmButton: false,
        title: '外链分享已生成',
      });
      message.success('受控外链已生成');
      emit('created', created);
    } catch (error) {
      errorMessage.value = resolveFileErrorMessage(
        error,
        '创建文件外链分享失败，请稍后重试',
      );
    } finally {
      modalApi.unlock();
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      targetFile.value = null;
      resetState();
      return;
    }
    const data = modalApi.getData() as ExtFileShareCreateModalData | undefined;
    resetState();
    targetFile.value = data?.file ?? null;
    modalApi.setState({
      cancelText: '取消',
      confirmText: '生成外链',
      showConfirmButton: true,
      title: '创建受控文件外链',
    });
  },
  title: '创建受控文件外链',
});
</script>

<template>
  <Modal>
    <div
      class="flex flex-col gap-3.5"
      data-testid="ext-file-share-create-dialog"
    >
      <Alert
        v-if="errorMessage"
        :closable="false"
        data-testid="ext-file-share-create-error"
        show-icon
        :title="errorMessage"
        type="error"
      />

      <div
        v-if="targetFile"
        class="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5"
      >
        <div class="flex min-w-0 flex-col gap-0.5">
          <span class="text-foreground truncate text-sm font-medium">
            {{ targetFile.originalName }}
          </span>
          <span class="text-muted-foreground text-xs tabular-nums">
            大小：{{ formatFileSize(targetFile.fileSize) }}
          </span>
        </div>
        <Tag :color="resolveBizScopeMeta(targetFile.bizScope).color">
          {{ resolveBizScopeMeta(targetFile.bizScope).label }}
        </Tag>
      </div>

      <div v-if="!createdShare" class="flex flex-col gap-3">
        <div class="flex flex-col gap-1.5">
          <label
            class="text-foreground text-xs font-medium"
            for="ext-file-share-expire-days"
          >
            有效期（天）*
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <InputNumber
              id="ext-file-share-expire-days"
              v-model:value="form.expireDays"
              class="w-[140px]"
              data-testid="ext-file-share-expire-days"
              :max="FILE_SHARE_MAX_EXPIRE_DAYS"
              :min="1"
              :precision="0"
            />
            <div class="flex flex-wrap items-center gap-1.5">
              <Button
                v-for="days in FILE_SHARE_EXPIRE_PRESET_DAYS"
                :key="days"
                html-type="button"
                size="small"
                :type="form.expireDays === days ? 'primary' : 'default'"
                @click="applyExpireDaysPreset(days)"
              >
                {{ days }} 天
              </Button>
            </div>
          </div>
          <span class="text-muted-foreground text-xs">
            默认 {{ FILE_SHARE_DEFAULT_EXPIRE_DAYS }} 天，最长不超过
            {{ FILE_SHARE_MAX_EXPIRE_DAYS }} 天。
          </span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label
            class="text-foreground text-xs font-medium"
            for="ext-file-share-extract-code"
          >
            提取码（可选）
          </label>
          <div class="flex items-center gap-2">
            <Input
              id="ext-file-share-extract-code"
              v-model:value="form.extractCode"
              allow-clear
              class="font-mono"
              data-testid="ext-file-share-extract-code-input"
              :maxlength="8"
              placeholder="留空免提取码，或填写 4~8 位字母/数字"
            />
            <Button
              data-testid="ext-file-share-gen-code-btn"
              html-type="button"
              @click="handleGenerateExtractCode"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:key" />
              </template>
              随机生成
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label
            class="text-foreground text-xs font-medium"
            for="ext-file-share-max-downloads"
          >
            下载次数上限（可选）
          </label>
          <InputNumber
            id="ext-file-share-max-downloads"
            class="w-full"
            data-testid="ext-file-share-max-downloads-input"
            :max="FILE_SHARE_MAX_DOWNLOADS_CAP"
            :min="1"
            placeholder="留空表示不限次数"
            :precision="0"
            :value="form.maxDownloads ?? undefined"
            @update:value="handleMaxDownloadsChange"
          />
        </div>
      </div>

      <div
        v-else
        class="border-border bg-card flex flex-col gap-3 rounded-md border p-3.5"
        data-testid="ext-file-share-created-result"
      >
        <Alert
          :closable="false"
          show-icon
          title="外链已生效：请立即复制分享信息；关闭后全租户管理列表仅展示提取码保护状态，不再暴露明文。"
          type="success"
        />

        <div class="flex flex-col gap-1.5">
          <span class="text-muted-foreground text-xs font-medium">
            公开分享链接
          </span>
          <div class="flex items-center gap-2">
            <Input
              aria-label="公开分享链接"
              class="font-mono"
              readonly
              :value="createdShareUrl"
            />
            <Button
              data-testid="ext-file-share-copy-link-btn"
              html-type="button"
              @click="handleCopyShareUrl"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:link" />
              </template>
              复制链接
            </Button>
          </div>
        </div>

        <div v-if="createdShare.extractCode" class="flex flex-col gap-1.5">
          <span class="text-muted-foreground text-xs font-medium">
            提取码（仅本次展示）
          </span>
          <div class="flex items-center gap-2">
            <Input
              aria-label="外链提取码"
              class="font-mono"
              data-testid="ext-file-share-created-code"
              readonly
              :value="createdShare.extractCode"
            />
            <Button
              data-testid="ext-file-share-copy-code-btn"
              html-type="button"
              @click="handleCopyExtractCode"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:copy-document" />
              </template>
              复制提取码
            </Button>
          </div>
        </div>

        <div
          class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1 text-xs"
        >
          <span class="tabular-nums">
            有效期至：{{ createdShare.expireTime || '永不过期' }} · 下载上限：{{
              createdShare.maxDownloads ?? '不限'
            }}
          </span>
          <Button
            v-if="createdShare.extractCode"
            data-testid="ext-file-share-copy-all-btn"
            html-type="button"
            size="small"
            type="primary"
            @click="handleCopyAll"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:copy-document" />
            </template>
            复制链接与提取码
          </Button>
        </div>
      </div>
    </div>
  </Modal>
</template>
