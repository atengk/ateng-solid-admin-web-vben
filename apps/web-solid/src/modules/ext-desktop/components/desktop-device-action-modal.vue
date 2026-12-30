<script lang="ts" setup>
import type { DesktopDeviceVO } from '../api/desktop';

import { computed, reactive, ref, watch } from 'vue';

import { Alert, Button, message, Modal, TextArea } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { revokeDesktopDeviceApi, wipeDesktopDeviceApi } from '../api/desktop';
import {
  formatDeviceOsSummary,
  validateDeviceActionReason,
} from '../desktop-helper';

/**
 * VBen 桌面终端「仅吊销」与「远程安全擦除」二次确认与原因填写弹窗（540px）：
 * 展示目标终端摘要、操作风险提示与可选审计原因（<= 255 字符），
 * 其中远程擦除明确提示下达 129010 指令永久清空本地 Keychain 与离线加密工作空间。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'DesktopDeviceActionModal' });

const props = defineProps<{
  device: DesktopDeviceVO | null;
  mode: 'revoke' | 'wipe';
  open: boolean;
}>();

const emit = defineEmits<{
  completed: [];
  'update:open': [value: boolean];
}>();

const isWipeMode = computed(() => props.mode === 'wipe');
const modalTitle = computed(() =>
  isWipeMode.value ? '发起终端远程安全擦除（高危）' : '吊销桌面终端信任',
);
const confirmButtonLabel = computed(() =>
  isWipeMode.value ? '确认发起远程擦除' : '确认吊销信任',
);

const saving = ref(false);
const submitError = ref('');

const form = reactive({
  reason: '',
});

function resetState(): void {
  saving.value = false;
  submitError.value = '';
  form.reason = '';
}

async function handleSubmit(): Promise<void> {
  const target = props.device;
  if (!target?.id || saving.value) {
    return;
  }
  submitError.value = '';
  const reasonErr = validateDeviceActionReason(form.reason);
  if (reasonErr) {
    submitError.value = reasonErr;
    return;
  }

  const trimmedReason = form.reason.trim();
  const payload = trimmedReason ? { reason: trimmedReason } : {};
  saving.value = true;
  try {
    if (isWipeMode.value) {
      await wipeDesktopDeviceApi(target.id, payload);
      message.success(
        `已向终端【${target.deviceName || target.deviceId}】下达远程安全擦除指令`,
      );
    } else {
      await revokeDesktopDeviceApi(target.id, payload);
      message.success(
        `已吊销终端【${target.deviceName || target.deviceId}】信任并强退会话`,
      );
    }
    emit('update:open', false);
    emit('completed');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isWipeMode.value
        ? '发起远程安全擦除失败，请稍后重试'
        : '吊销桌面终端失败，请稍后重试',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.mode, props.device?.id] as const,
  ([opened]) => {
    if (opened) {
      resetState();
    }
  },
);
</script>

<template>
  <Modal :open="open" :title="modalTitle" :width="540" @cancel="handleClose">
    <div class="flex flex-col gap-3" data-testid="desktop-device-action-dialog">
      <Alert
        v-if="submitError"
        data-testid="desktop-device-action-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Alert
        v-if="isWipeMode"
        data-testid="desktop-device-wipe-alert"
        description="提交后将立即强退该终端全部登录会话，并在客户端下次联网核验时下达 129010 擦除指令，永久清空其本地 Keychain 凭据与离线加密工作空间。严禁对当前正在操作的本机设备发起自擦。"
        show-icon
        title="高危操作：终端将进入待远程擦除（WIPE_PENDING）状态"
        type="error"
      />
      <Alert
        v-else
        data-testid="desktop-device-revoke-alert"
        description="仅阻断该终端继续接入并强制下线，保留其本地离线数据；如需重新启用，后续可执行「恢复信任」并强制轮换防伪密钥。"
        show-icon
        title="吊销终端信任并立即强退会话"
        type="warning"
      />

      <div
        v-if="device"
        class="border-border bg-muted/40 rounded-md border p-3 text-xs"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-foreground font-medium">
            {{ device.deviceName || '未命名桌面终端' }}
          </span>
          <span class="text-muted-foreground">
            {{
              formatDeviceOsSummary(
                device.osType,
                device.osVersion,
                device.arch,
              )
            }}
          </span>
        </div>
        <div
          class="text-muted-foreground mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          <span>
            员工账号：<strong class="text-foreground font-mono">
              {{ device.username }}
            </strong>
          </span>
          <span class="font-mono break-all">
            设备指纹：{{ device.deviceId }}
          </span>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <label
          class="text-foreground text-xs font-medium"
          for="desktop-device-action-reason"
        >
          {{ isWipeMode ? '擦除原因' : '吊销原因' }}
        </label>
        <TextArea
          id="desktop-device-action-reason"
          v-model:value="form.reason"
          data-testid="desktop-device-action-reason-input"
          :maxlength="255"
          :placeholder="
            isWipeMode
              ? '可选，记录安全审计原因（如：员工遗失笔记本电脑、离职交接清库）'
              : '可选，记录吊销原因（如：临时冻结异常接入终端）'
          "
          :rows="3"
          show-count
        />
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          :danger="isWipeMode"
          data-testid="desktop-device-action-confirm-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ confirmButtonLabel }}
        </Button>
      </div>
    </template>
  </Modal>
</template>
