<script lang="ts" setup>
import type { MemberClientVO, MemberQrCodeEnvVersion } from '../api/member';

import { computed, onUnmounted, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
} from 'antdv-next';

import { resolveContextualErrorMessage, saveBlobDownload } from '#/api';

import { generateMemberClientQrCodeApi } from '../api/member';
import {
  buildQrCodeFilename,
  MEMBER_QR_ENV_VERSION_OPTIONS,
  validateQrCodeScene,
} from '../member-helper';

/**
 * VBen 实时微信小程序码生成、预览与本地下载弹窗：
 * 使用 `responseType: 'blob'` 并配合双态 JSON 异常嗅探，
 * 在关闭与卸载时确定性释放 `URL.createObjectURL` 句柄。
 *
 * @author Ateng
 * @since 2026-12-24
 */
defineOptions({ name: 'MemberClientQrcodeModal' });

const props = defineProps<{
  client: MemberClientVO | null;
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const modalTitle = computed(() =>
  props.client ? `生成小程序码 · ${props.client.clientName}` : '生成小程序码',
);
const envVersionOptions = MEMBER_QR_ENV_VERSION_OPTIONS.map((item) => ({
  label: item.label,
  value: item.value,
}));

const generating = ref(false);
const errorMessage = ref('');
const qrBlob = ref<Blob | null>(null);
const previewObjectUrl = ref('');

const form = reactive<{
  envVersion: MemberQrCodeEnvVersion;
  page: string;
  scene: string;
  width: number;
}>({
  envVersion: 'release',
  page: '',
  scene: '',
  width: 430,
});

function revokePreviewUrl(): void {
  if (
    previewObjectUrl.value &&
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    URL.revokeObjectURL(previewObjectUrl.value);
  }
  previewObjectUrl.value = '';
  qrBlob.value = null;
}

function resetState(): void {
  revokePreviewUrl();
  errorMessage.value = '';
  generating.value = false;
  form.scene = '';
  form.page = '';
  form.envVersion = 'release';
  form.width = 430;
}

async function handleGenerate(): Promise<void> {
  if (!props.client || generating.value) {
    return;
  }
  const sceneError = validateQrCodeScene(form.scene);
  if (sceneError) {
    errorMessage.value = sceneError;
    return;
  }
  if (form.page.trim().length > 128) {
    errorMessage.value = '页面路径长度不能超过 128 个字符';
    return;
  }

  generating.value = true;
  errorMessage.value = '';
  revokePreviewUrl();

  try {
    const blob = await generateMemberClientQrCodeApi(props.client.id, {
      envVersion: form.envVersion,
      page: form.page.trim() || undefined,
      scene: form.scene.trim(),
      width: form.width,
    });
    qrBlob.value = blob;
    if (
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      previewObjectUrl.value = URL.createObjectURL(blob);
    }
    message.success('小程序码已生成');
  } catch (error) {
    const msg = resolveContextualErrorMessage(
      error,
      '生成小程序码失败，请核对参数与微信配置',
    );
    errorMessage.value = msg;
    message.error(msg);
  } finally {
    generating.value = false;
  }
}

function handleDownload(): void {
  if (!qrBlob.value || !props.client) {
    return;
  }
  const filename = buildQrCodeFilename(props.client.appId, form.scene);
  try {
    saveBlobDownload(qrBlob.value, filename);
    message.success(`已触发下载：${filename}`);
  } catch {
    message.warning('当前环境不支持自动下载文件');
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.client?.id] as const,
  ([opened]) => {
    if (opened) {
      resetState();
    } else {
      revokePreviewUrl();
    }
  },
);

onUnmounted(() => {
  revokePreviewUrl();
});
</script>

<template>
  <Modal
    :footer="null"
    :open="open"
    :title="modalTitle"
    :width="540"
    @cancel="handleClose"
  >
    <div class="flex flex-col gap-3" data-testid="member-client-qrcode-dialog">
      <div
        v-if="client"
        class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      >
        <span class="text-foreground font-medium">{{ client.clientName }}</span>
        <code class="font-mono">{{ client.appId }}</code>
      </div>

      <Alert
        v-if="errorMessage"
        data-testid="member-qrcode-error"
        role="alert"
        show-icon
        :title="errorMessage"
        type="error"
        variant="outlined"
      />

      <form class="flex flex-col gap-3" @submit.prevent="handleGenerate">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-qrcode-scene"
          >
            scene 参数
          </label>
          <Input
            id="member-qrcode-scene"
            v-model:value="form.scene"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="member-qrcode-scene-input"
            :maxlength="32"
            placeholder="例如：t=1001&s=home"
            show-count
            spellcheck="false"
          />
          <span class="text-muted-foreground text-xs">
            必填，最大 32 个字符；结果实时生成不落库。
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-qrcode-page"
          >
            目标页面路径
          </label>
          <Input
            id="member-qrcode-page"
            v-model:value="form.page"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="member-qrcode-page-input"
            :maxlength="128"
            placeholder="选填，如 pages/home/index（勿带前导斜杠）"
            spellcheck="false"
          />
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-qrcode-env"
            >
              小程序版本
            </label>
            <Select
              id="member-qrcode-env"
              v-model:value="form.envVersion"
              data-testid="member-qrcode-env-select"
              :options="envVersionOptions"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-qrcode-width"
            >
              图片宽度(px)
            </label>
            <InputNumber
              id="member-qrcode-width"
              v-model:value="form.width"
              class="w-full"
              :max="1280"
              :min="280"
              :step="10"
            />
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <Button html-type="button" @click="handleClose">关闭</Button>
          <Button
            data-testid="member-qrcode-generate-btn"
            html-type="submit"
            :loading="generating"
            type="primary"
          >
            生成小程序码
          </Button>
        </div>
      </form>

      <div
        v-if="previewObjectUrl"
        class="border-border bg-muted/40 flex flex-col items-center gap-3 rounded-md border p-4"
        data-testid="member-qrcode-preview-panel"
      >
        <img
          alt="实时生成的微信小程序码预览"
          class="border-border bg-background h-52 w-52 rounded border object-contain"
          data-testid="member-qrcode-preview-img"
          :src="previewObjectUrl"
        />
        <Button
          data-testid="member-qrcode-download-btn"
          html-type="button"
          variant="outlined"
          @click="handleDownload"
        >
          下载 PNG 小程序码
        </Button>
      </div>
    </div>
  </Modal>
</template>
