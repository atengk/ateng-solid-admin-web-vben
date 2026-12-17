<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocSealPageItemVO,
  DocumentSealScope,
} from '../api/document';

import { computed, onBeforeUnmount, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Input,
  InputNumber,
  message,
  RadioButton,
  RadioGroup,
  TextArea,
} from 'antdv-next';

import { createDocSealApi, DOC_PERMS, updateDocSealApi } from '../api/document';
import {
  DEFAULT_VISUAL_SEAL_DISCLAIMER,
  formatDocFileSize,
  resolveDocErrorMessage,
  validateSealUploadFile,
} from '../document-helper';

/**
 * VBen 视觉印章新增上传（PNG/WEBP ≤ 2MB）与编辑默认磅值尺寸抽屉（520px）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface DocSealFormDrawerData {
  capabilities: DocCapabilitiesVO;
  mode: 'create' | 'edit';
  sealItem: DocSealPageItemVO | null;
}

defineOptions({ name: 'DocSealFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

const { hasAccessByCodes } = useAccess();
const canManagePublic = computed(() =>
  hasAccessByCodes([DOC_PERMS.SEAL_MANAGE]),
);
const canManagePersonal = computed(() =>
  hasAccessByCodes([DOC_PERMS.SEAL_PERSONAL]),
);

const mode = ref<'create' | 'edit'>('create');
const activeSeal = ref<DocSealPageItemVO | null>(null);
const maxSealBytes = ref(2 * 1024 * 1024);
const disclaimerText = ref(DEFAULT_VISUAL_SEAL_DISCLAIMER);

const errorMessage = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);
const selectedFile = ref<File | null>(null);
const previewObjectUrl = ref('');

const form = reactive<{
  defaultHeightPt: number;
  defaultWidthPt: number;
  remark: string;
  sealCode: string;
  sealName: string;
  sealScope: DocumentSealScope;
}>({
  defaultHeightPt: 119,
  defaultWidthPt: 119,
  remark: '',
  sealCode: '',
  sealName: '',
  sealScope: 'TENANT_PUBLIC',
});

function revokePreview(): void {
  if (
    previewObjectUrl.value &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(previewObjectUrl.value);
  }
  previewObjectUrl.value = '';
}

function resetState(data: DocSealFormDrawerData): void {
  revokePreview();
  mode.value = data.mode;
  activeSeal.value = data.sealItem;
  maxSealBytes.value = data.capabilities.maxSealBytes;
  disclaimerText.value =
    data.capabilities.visualSealDisclaimer || DEFAULT_VISUAL_SEAL_DISCLAIMER;
  selectedFile.value = null;
  errorMessage.value = '';

  if (data.mode === 'edit' && data.sealItem) {
    form.sealCode = data.sealItem.sealCode;
    form.sealName = data.sealItem.sealName;
    form.sealScope = data.sealItem.sealScope;
    form.defaultWidthPt = Number(data.sealItem.defaultWidthPt) || 119;
    form.defaultHeightPt = Number(data.sealItem.defaultHeightPt) || 119;
    form.remark = data.sealItem.remark ?? '';
  } else {
    form.sealCode = '';
    form.sealName = '';
    form.sealScope = canManagePublic.value ? 'TENANT_PUBLIC' : 'PERSONAL';
    form.defaultWidthPt = 119;
    form.defaultHeightPt = 119;
    form.remark = '';
  }
}

function triggerFilePick(): void {
  fileInputRef.value?.click();
}

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  const msg = validateSealUploadFile(file, maxSealBytes.value);
  if (msg) {
    errorMessage.value = msg;
    return;
  }
  revokePreview();
  errorMessage.value = '';
  selectedFile.value = file;
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    previewObjectUrl.value = URL.createObjectURL(file);
  }
}

const [Drawer, drawerApi] = useVbenDrawer<DocSealFormDrawerData>({
  class: 'w-[520px]',
  destroyOnClose: true,
  onConfirm: async () => {
    errorMessage.value = '';
    if (!form.sealName.trim()) {
      errorMessage.value = '请填写印章名称';
      return;
    }

    drawerApi.lock();
    try {
      if (mode.value === 'create') {
        if (!form.sealCode.trim()) {
          errorMessage.value = '请填写印章编码';
          return;
        }
        if (!selectedFile.value) {
          errorMessage.value = '请上传 PNG 或 WEBP 透明印章图片';
          return;
        }
        const fd = new FormData();
        fd.append('file', selectedFile.value);
        fd.append('sealCode', form.sealCode.trim());
        fd.append('sealName', form.sealName.trim());
        fd.append('sealScope', form.sealScope);
        fd.append('defaultWidthPt', String(form.defaultWidthPt));
        fd.append('defaultHeightPt', String(form.defaultHeightPt));
        if (form.remark.trim()) {
          fd.append('remark', form.remark.trim());
        }
        await createDocSealApi(fd);
        message.success('视觉印章上传成功');
      } else if (activeSeal.value) {
        await updateDocSealApi(activeSeal.value.id, {
          defaultHeightPt: form.defaultHeightPt,
          defaultWidthPt: form.defaultWidthPt,
          remark: form.remark.trim() || undefined,
          sealName: form.sealName.trim(),
          version: activeSeal.value.version,
        });
        message.success('视觉印章配置已保存');
      }
      emit('saved');
      drawerApi.close();
    } catch (error) {
      errorMessage.value = resolveDocErrorMessage(
        error,
        mode.value === 'create' ? '上传视觉印章失败' : '保存视觉印章失败',
      );
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      revokePreview();
      return;
    }
    const data = drawerApi.getData() as DocSealFormDrawerData | undefined;
    if (!data) {
      return;
    }
    resetState(data);
    drawerApi.setState({
      title: data.mode === 'create' ? '上传视觉印章' : '编辑视觉印章',
    });
  },
  title: '上传视觉印章',
});

onBeforeUnmount(() => {
  revokePreview();
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="doc-seal-drawer">
      <Alert
        :closable="false"
        role="alert"
        show-icon
        :title="disclaimerText"
        type="warning"
      />

      <Alert
        v-if="errorMessage"
        :closable="false"
        show-icon
        :title="errorMessage"
        type="error"
      />

      <div class="flex flex-col gap-3">
        <div v-if="mode === 'create'" class="flex flex-col gap-1.5">
          <span class="text-foreground text-xs font-medium">
            印章图片（PNG / WEBP ≤ 2MB）*
          </span>
          <input
            ref="fileInputRef"
            accept=".png,.webp,image/png,image/webp"
            class="sr-only"
            type="file"
            @change="handleFileChange"
          />
          <button
            class="border-border bg-muted/20 hover:border-primary flex w-full cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 text-left transition-colors"
            type="button"
            @click="triggerFilePick"
          >
            <img
              v-if="previewObjectUrl"
              alt="待上传印章本地预览"
              class="border-border bg-background h-12 w-12 shrink-0 rounded border object-contain p-1"
              :src="previewObjectUrl"
            />
            <IconifyIcon
              v-else
              class="text-muted-foreground size-6 shrink-0"
              icon="ep:upload-filled"
            />
            <span class="text-muted-foreground text-xs">
              {{
                selectedFile
                  ? `${selectedFile.name}（${formatDocFileSize(selectedFile.size)}）`
                  : '点击上传透明背景 PNG / WEBP 图片（严禁 SVG）'
              }}
            </span>
          </button>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium" for="seal-code">
            印章编码 *
          </label>
          <Input
            id="seal-code"
            v-model:value="form.sealCode"
            class="font-mono"
            :disabled="mode === 'edit'"
            placeholder="例如 official_seal"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium" for="seal-name">
            印章名称 *
          </label>
          <Input
            id="seal-name"
            v-model:value="form.sealName"
            placeholder="例如 公司合同专用章"
          />
        </div>

        <div v-if="mode === 'create'" class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">印章作用域</span>
          <RadioGroup v-model:value="form.sealScope">
            <RadioButton v-if="canManagePublic" value="TENANT_PUBLIC">
              租户企业公章
            </RadioButton>
            <RadioButton v-if="canManagePersonal" value="PERSONAL">
              我的个人签名章
            </RadioButton>
          </RadioGroup>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              默认宽度（pt）
            </span>
            <InputNumber
              v-model:value="form.defaultWidthPt"
              class="w-full"
              :max="400"
              :min="20"
            />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              默认高度（pt）
            </span>
            <InputNumber
              v-model:value="form.defaultHeightPt"
              class="w-full"
              :max="400"
              :min="20"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium" for="seal-remark">
            备注说明
          </label>
          <TextArea
            id="seal-remark"
            v-model:value="form.remark"
            :rows="2"
            placeholder="可选备注"
          />
        </div>
      </div>
    </div>
  </Drawer>
</template>
