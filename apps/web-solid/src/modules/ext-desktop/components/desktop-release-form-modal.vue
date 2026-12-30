<script lang="ts" setup>
import type {
  DesktopArch,
  DesktopChannel,
  DesktopReleaseCreateRequest,
  DesktopReleaseStatus,
  DesktopReleaseUpdateRequest,
  DesktopReleaseVO,
  DesktopTarget,
} from '../api/desktop';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Input,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Select,
  Spin,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createDesktopReleaseApi,
  getDesktopReleaseDetailApi,
  updateDesktopReleaseApi,
} from '../api/desktop';
import {
  DESKTOP_ARCH_OPTIONS,
  DESKTOP_CHANNEL_OPTIONS,
  DESKTOP_RELEASE_STATUS_OPTIONS,
  DESKTOP_TARGET_OPTIONS,
  validateDesktopDownloadUrl,
  validateEd25519Signature,
  validateMinSupportedVersion,
  validateSemVer,
} from '../desktop-helper';

/**
 * VBen 平台桌面端版本发布新增与编辑弹窗（680px）：
 * 维护通道、目标平台与架构、SemVer 2.0 版本号、可选最低兼容版本、HTTPS 安装包地址、
 * Ed25519 minisign Base64 签名与更新说明；编辑清空可选文本字段规范提交 null。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'DesktopReleaseFormModal' });

const props = defineProps<{
  mode: 'create' | 'edit';
  open: boolean;
  releaseId?: string;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const modalTitle = computed(() =>
  isEditMode.value ? '编辑桌面版本' : '新增桌面版本',
);

const targetSelectOptions = DESKTOP_TARGET_OPTIONS.map((item) => ({ ...item }));
const archSelectOptions = DESKTOP_ARCH_OPTIONS.map((item) => ({ ...item }));

const loading = ref(false);
const loadFailed = ref(false);
const saving = ref(false);
const submitError = ref('');
let loadSeq = 0;

const form = reactive<{
  arch: DesktopArch;
  channel: DesktopChannel;
  downloadUrl: string;
  minSupportedVersion: string;
  releaseNotes: string;
  remark: string;
  signature: string;
  status: DesktopReleaseStatus;
  target: DesktopTarget;
  version: string;
}>({
  arch: 'x86_64',
  channel: 'stable',
  downloadUrl: '',
  minSupportedVersion: '',
  releaseNotes: '',
  remark: '',
  signature: '',
  status: 1,
  target: 'windows',
  version: '',
});

function normalizeChannel(raw?: null | string): DesktopChannel {
  return raw?.trim().toLowerCase() === 'beta' ? 'beta' : 'stable';
}

function normalizeTarget(raw?: null | string): DesktopTarget {
  const key = raw?.trim().toLowerCase();
  if (key === 'darwin' || key === 'linux') {
    return key;
  }
  return 'windows';
}

function normalizeArch(raw?: null | string): DesktopArch {
  return raw?.trim().toLowerCase() === 'aarch64' ? 'aarch64' : 'x86_64';
}

function resetForm(): void {
  loadSeq += 1;
  loading.value = false;
  loadFailed.value = false;
  saving.value = false;
  submitError.value = '';
  form.channel = 'stable';
  form.target = 'windows';
  form.arch = 'x86_64';
  form.version = '';
  form.minSupportedVersion = '';
  form.downloadUrl = '';
  form.signature = '';
  form.releaseNotes = '';
  form.status = 1;
  form.remark = '';
}

function applyDetail(detail: DesktopReleaseVO): void {
  form.channel = normalizeChannel(detail.channel);
  form.target = normalizeTarget(detail.target);
  form.arch = normalizeArch(detail.arch);
  form.version = detail.version ?? '';
  form.minSupportedVersion = detail.minSupportedVersion ?? '';
  form.downloadUrl = detail.downloadUrl ?? '';
  form.signature = detail.signature ?? '';
  form.releaseNotes = detail.releaseNotes ?? '';
  form.status = detail.status === 0 ? 0 : 1;
  form.remark = detail.remark ?? '';
}

async function hydrate(): Promise<void> {
  resetForm();
  if (!isEditMode.value) {
    return;
  }
  const targetId = props.releaseId?.trim();
  if (!targetId) {
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  loadFailed.value = false;
  try {
    const detail = await getDesktopReleaseDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    applyDetail(detail);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    loadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载桌面版本详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (loading.value || loadFailed.value || saving.value) {
    return;
  }
  submitError.value = '';

  const version = form.version.trim();
  const minSupportedVersion = form.minSupportedVersion.trim();
  const downloadUrl = form.downloadUrl.trim();
  const signature = form.signature.trim();
  const releaseNotes = form.releaseNotes.trim();
  const remark = form.remark.trim();

  const versionErr = validateSemVer(version, '版本号', true);
  if (versionErr) {
    submitError.value = versionErr;
    return;
  }
  const minErr = validateMinSupportedVersion(minSupportedVersion, version);
  if (minErr) {
    submitError.value = minErr;
    return;
  }
  const urlErr = validateDesktopDownloadUrl(downloadUrl);
  if (urlErr) {
    submitError.value = urlErr;
    return;
  }
  const sigErr = validateEd25519Signature(signature);
  if (sigErr) {
    submitError.value = sigErr;
    return;
  }
  if (releaseNotes.length > 8000) {
    submitError.value = '更新说明长度不能超过 8000 个字符';
    return;
  }
  if (remark.length > 255) {
    submitError.value = '备注长度不能超过 255 个字符';
    return;
  }

  saving.value = true;
  try {
    if (!isEditMode.value) {
      const payload: DesktopReleaseCreateRequest = {
        arch: form.arch,
        channel: form.channel,
        downloadUrl,
        minSupportedVersion: minSupportedVersion || null,
        releaseNotes: releaseNotes || null,
        remark: remark || null,
        signature,
        status: form.status,
        target: form.target,
        version,
      };
      await createDesktopReleaseApi(payload);
      message.success(
        form.status === 0
          ? `已新增并发布桌面版本 ${version}`
          : `已新增草稿桌面版本 ${version}`,
      );
    } else if (props.releaseId?.trim()) {
      const payload: DesktopReleaseUpdateRequest = {
        arch: form.arch,
        channel: form.channel,
        downloadUrl,
        minSupportedVersion: minSupportedVersion || null,
        releaseNotes: releaseNotes || null,
        remark: remark || null,
        signature,
        status: form.status,
        target: form.target,
        version,
      };
      await updateDesktopReleaseApi(props.releaseId.trim(), payload);
      message.success(`已保存桌面版本 ${version}`);
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存桌面版本失败，请检查输入'
        : '创建桌面版本失败，请检查输入',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  resetForm();
  emit('update:open', false);
}

watch(
  () => [props.open, props.mode, props.releaseId] as const,
  ([opened]) => {
    if (opened) {
      void hydrate();
    } else {
      resetForm();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Modal :open="open" :title="modalTitle" :width="680" @cancel="handleClose">
    <Spin :spinning="loading">
      <div
        class="flex flex-col gap-3"
        data-testid="desktop-release-form-dialog"
      >
        <Alert
          v-if="submitError"
          data-testid="desktop-release-form-error"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">发布通道</span>
            <RadioGroup
              v-model:value="form.channel"
              button-style="solid"
              data-testid="desktop-release-channel-group"
            >
              <RadioButton
                v-for="item in DESKTOP_CHANNEL_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.value }}
              </RadioButton>
            </RadioGroup>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">发布状态</span>
            <RadioGroup
              v-model:value="form.status"
              button-style="solid"
              data-testid="desktop-release-status-group"
            >
              <RadioButton
                v-for="item in DESKTOP_RELEASE_STATUS_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </RadioButton>
            </RadioGroup>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="desktop-release-target"
            >
              目标平台
            </label>
            <Select
              id="desktop-release-target"
              v-model:value="form.target"
              data-testid="desktop-release-target-select"
              :options="targetSelectOptions"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="desktop-release-arch"
            >
              目标架构
            </label>
            <Select
              id="desktop-release-arch"
              v-model:value="form.arch"
              data-testid="desktop-release-arch-select"
              :options="archSelectOptions"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="desktop-release-version"
            >
              版本号
            </label>
            <Input
              id="desktop-release-version"
              v-model:value="form.version"
              allow-clear
              autocapitalize="none"
              autocorrect="off"
              class="font-mono"
              data-testid="desktop-release-version-input"
              :maxlength="32"
              placeholder="例如：1.2.0 或 1.2.0-beta.1"
              spellcheck="false"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="desktop-release-min-version"
            >
              最低兼容版本
            </label>
            <Input
              id="desktop-release-min-version"
              v-model:value="form.minSupportedVersion"
              allow-clear
              autocapitalize="none"
              autocorrect="off"
              class="font-mono"
              data-testid="desktop-release-min-version-input"
              :maxlength="32"
              placeholder="可选，低于此版本强制更新"
              spellcheck="false"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="desktop-release-url"
          >
            安装包地址
          </label>
          <Input
            id="desktop-release-url"
            v-model:value="form.downloadUrl"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="desktop-release-url-input"
            :maxlength="1024"
            placeholder="例如：https://releases.example.com/desktop/1.2.0/app-x64.msi.zip"
            spellcheck="false"
          />
          <span class="text-muted-foreground text-xs">
            默认仅允许 https:// 协议外部制品地址（兼容企业内网 HTTPS 制品库）。
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="desktop-release-signature"
          >
            Ed25519 签名
          </label>
          <TextArea
            id="desktop-release-signature"
            v-model:value="form.signature"
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="desktop-release-signature-input"
            :maxlength="2048"
            placeholder="粘贴 Tauri 构建产物对应的 .sig 文件 Base64 签名原文"
            :rows="4"
            show-count
            spellcheck="false"
          />
          <span class="text-muted-foreground text-xs">
            用于 Tauri v2 Updater 校验安装包完整性，须为有效 Base64 编码文本。
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="desktop-release-notes"
          >
            更新说明
          </label>
          <TextArea
            id="desktop-release-notes"
            v-model:value="form.releaseNotes"
            data-testid="desktop-release-notes-input"
            :maxlength="8000"
            placeholder="可选，向桌面端用户展示的本次版本更新亮点与修复内容"
            :rows="3"
            show-count
          />
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="desktop-release-remark"
          >
            内部备注
          </label>
          <TextArea
            id="desktop-release-remark"
            v-model:value="form.remark"
            data-testid="desktop-release-remark-input"
            :maxlength="255"
            placeholder="可选，内部发版说明或灰度批次标记"
            :rows="2"
            show-count
          />
        </div>
      </div>
    </Spin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="desktop-release-submit-btn"
          :disabled="loading || loadFailed"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存版本' : '创建版本' }}
        </Button>
      </div>
    </template>
  </Modal>
</template>
