<script lang="ts" setup>
import type {
  MemberAppPlatform,
  MemberAppVersionCreateRequest,
  MemberAppVersionStatus,
  MemberAppVersionUpdateRequest,
  MemberAppVersionVO,
} from '../api/member';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Input,
  InputNumber,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Spin,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createMemberAppVersionApi,
  getMemberAppVersionDetailApi,
  updateMemberAppVersionApi,
} from '../api/member';
import {
  MEMBER_APP_PLATFORM_OPTIONS,
  MEMBER_APP_VERSION_STATUS_OPTIONS,
  validateAppDownloadUrl,
  validateAppVersionCodes,
} from '../member-helper';

/**
 * VBen 原生 App 三态版本发布新增与编辑弹窗（600px）：
 * 维护 ANDROID / IOS 平台版本号、递增构建号、最低兼容构建号与商店白名单下载链接；
 * 前置校验 minSupportedCode <= versionCode 与 https:// / itms-apps:// / market:// 白名单协议。
 *
 * @author Ateng
 * @since 2026-12-28
 */
defineOptions({ name: 'MemberAppVersionFormModal' });

const props = defineProps<{
  mode: 'create' | 'edit';
  open: boolean;
  versionId?: string;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const isEditMode = computed(() => props.mode === 'edit');
const modalTitle = computed(() =>
  isEditMode.value ? '编辑应用版本' : '新增应用版本',
);

const loading = ref(false);
const loadFailed = ref(false);
const saving = ref(false);
const submitError = ref('');
let loadSeq = 0;

const form = reactive<{
  downloadUrl: string;
  minSupportedCode: number | undefined;
  platform: MemberAppPlatform;
  remark: string;
  status: MemberAppVersionStatus;
  updateLog: string;
  versionCode: number | undefined;
  versionName: string;
}>({
  downloadUrl: '',
  minSupportedCode: 1,
  platform: 'ANDROID',
  remark: '',
  status: 1,
  updateLog: '',
  versionCode: 1,
  versionName: '',
});

function resetForm(): void {
  loadSeq += 1;
  loading.value = false;
  loadFailed.value = false;
  saving.value = false;
  submitError.value = '';
  form.platform = 'ANDROID';
  form.versionName = '';
  form.versionCode = 1;
  form.minSupportedCode = 1;
  form.downloadUrl = '';
  form.status = 1;
  form.updateLog = '';
  form.remark = '';
}

function applyDetail(detail: MemberAppVersionVO): void {
  form.platform = detail.platform === 'IOS' ? 'IOS' : 'ANDROID';
  form.versionName = detail.versionName ?? '';
  form.versionCode = detail.versionCode > 0 ? detail.versionCode : 1;
  form.minSupportedCode =
    detail.minSupportedCode > 0 ? detail.minSupportedCode : 1;
  form.downloadUrl = detail.downloadUrl ?? '';
  form.status = detail.status === 0 ? 0 : 1;
  form.updateLog = detail.updateLog ?? '';
  form.remark = detail.remark ?? '';
}

async function hydrate(): Promise<void> {
  resetForm();
  if (!isEditMode.value) {
    return;
  }
  const targetId = props.versionId?.trim();
  if (!targetId) {
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  loadFailed.value = false;
  try {
    const detail = await getMemberAppVersionDetailApi(targetId);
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
      '加载应用版本详情失败，请关闭后重试',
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

  const versionName = form.versionName.trim();
  const downloadUrl = form.downloadUrl.trim();
  const updateLog = form.updateLog.trim();
  const remark = form.remark.trim();

  if (!versionName) {
    submitError.value = '请输入展示版本号';
    return;
  }
  if (versionName.length > 32) {
    submitError.value = '展示版本号长度不能超过 32 个字符';
    return;
  }
  const codesError = validateAppVersionCodes(
    form.versionCode,
    form.minSupportedCode,
  );
  if (codesError) {
    submitError.value = codesError;
    return;
  }
  const urlError = validateAppDownloadUrl(downloadUrl);
  if (urlError) {
    submitError.value = urlError;
    return;
  }
  if (updateLog.length > 1000) {
    submitError.value = '更新日志长度不能超过 1000 个字符';
    return;
  }
  if (remark.length > 500) {
    submitError.value = '备注长度不能超过 500 个字符';
    return;
  }

  const versionCode = form.versionCode as number;
  const minSupportedCode = form.minSupportedCode as number;

  saving.value = true;
  try {
    if (!isEditMode.value) {
      const payload: MemberAppVersionCreateRequest = {
        downloadUrl,
        minSupportedCode,
        platform: form.platform,
        remark: remark || null,
        status: form.status,
        updateLog: updateLog || null,
        versionCode,
        versionName,
      };
      await createMemberAppVersionApi(payload);
      message.success(
        form.status === 0
          ? `已新增并发布版本 ${versionName}`
          : `已新增草稿版本 ${versionName}`,
      );
    } else if (props.versionId?.trim()) {
      const payload: MemberAppVersionUpdateRequest = {
        downloadUrl,
        minSupportedCode,
        platform: form.platform,
        remark: remark || null,
        status: form.status,
        updateLog: updateLog || null,
        versionCode,
        versionName,
      };
      await updateMemberAppVersionApi(props.versionId.trim(), payload);
      message.success(`已保存版本 ${versionName}`);
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存应用版本失败，请检查输入'
        : '创建应用版本失败，请检查输入',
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
  () => [props.open, props.mode, props.versionId] as const,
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
  <Modal :open="open" :title="modalTitle" :width="600" @cancel="handleClose">
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3" data-testid="member-version-form-dialog">
        <Alert
          v-if="submitError"
          data-testid="member-version-form-error"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">运行平台</span>
          <RadioGroup
            v-model:value="form.platform"
            button-style="solid"
            data-testid="member-version-platform-group"
          >
            <RadioButton
              v-for="item in MEMBER_APP_PLATFORM_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </RadioButton>
          </RadioGroup>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-version-name"
          >
            展示版本号
          </label>
          <Input
            id="member-version-name"
            v-model:value="form.versionName"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="member-version-name-input"
            :maxlength="32"
            placeholder="例如：1.2.0"
            spellcheck="false"
          />
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-version-code"
            >
              版本构建号
            </label>
            <InputNumber
              id="member-version-code"
              v-model:value="form.versionCode"
              class="w-full"
              data-testid="member-version-code-input"
              :max="999_999_999"
              :min="1"
              :precision="0"
              :step="1"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-version-min-code"
            >
              最低支持构建号
            </label>
            <InputNumber
              id="member-version-min-code"
              v-model:value="form.minSupportedCode"
              class="w-full"
              data-testid="member-version-min-code-input"
              :max="999_999_999"
              :min="1"
              :precision="0"
              :step="1"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-version-url"
          >
            下载/商店链接
          </label>
          <Input
            id="member-version-url"
            v-model:value="form.downloadUrl"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="member-version-url-input"
            :maxlength="512"
            placeholder="例如：https://apps.example.com/release 或 itms-apps://apps.apple.com/app/id..."
            spellcheck="false"
          />
          <span class="text-muted-foreground text-xs">
            仅允许 https://、itms-apps:// 或 market:// 白名单协议地址。
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">发布状态</span>
          <RadioGroup
            v-model:value="form.status"
            button-style="solid"
            data-testid="member-version-status-group"
          >
            <RadioButton
              v-for="item in MEMBER_APP_VERSION_STATUS_OPTIONS"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </RadioButton>
          </RadioGroup>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-version-log"
          >
            更新日志
          </label>
          <TextArea
            id="member-version-log"
            v-model:value="form.updateLog"
            data-testid="member-version-log-input"
            :maxlength="1000"
            placeholder="可选，面向用户展示的版本更新亮点说明"
            :rows="3"
            show-count
          />
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-version-remark"
          >
            备注
          </label>
          <TextArea
            id="member-version-remark"
            v-model:value="form.remark"
            data-testid="member-version-remark-input"
            :maxlength="500"
            placeholder="可选，内部发布记录或灰度范围说明"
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
          data-testid="member-version-submit-btn"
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
