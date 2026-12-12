<script lang="ts" setup>
import type { GracePeriodHours } from '../api/open-platform';

import { ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, Button, Radio, RadioGroup } from 'antdv-next';

import { GRACE_PERIOD_OPTIONS } from '../open-platform-helper';

/**
 * 双密钥平滑轮换宽限档位选择弹窗（500px）：
 * 支持在 0 / 1 / 6 / 24 / 72 小时之间选择旧主密钥下沉为副密钥的平滑过渡期。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface SecretRotateModalData {
  id: string;
  targetLabel: string;
  targetName: string;
}

defineOptions({ name: 'SecretRotateModal' });

const emit = defineEmits<{
  confirm: [
    payload: {
      gracePeriodHours: GracePeriodHours;
      id: string;
      targetName: string;
    },
  ];
}>();

const targetId = ref('');
const targetLabel = ref('开放应用');
const targetName = ref('');
const gracePeriodHours = ref<GracePeriodHours>(24);
const submitting = ref(false);

function resetState(): void {
  targetId.value = '';
  targetLabel.value = '开放应用';
  targetName.value = '';
  gracePeriodHours.value = 24;
  submitting.value = false;
}

const [Modal, modalApi] = useVbenModal<SecretRotateModalData>({
  class: 'w-[500px]',
  destroyOnClose: true,
  fullscreenButton: false,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = modalApi.getData();
    targetId.value = data?.id?.trim() ?? '';
    targetLabel.value = data?.targetLabel?.trim() || '开放应用';
    targetName.value = data?.targetName?.trim() ?? '';
    gracePeriodHours.value = 24;
    submitting.value = false;
    modalApi.setState({ title: `轮换${targetLabel.value}密钥` });
  },
  title: '轮换密钥',
});

function handleConfirm(): void {
  if (!targetId.value || submitting.value) {
    return;
  }
  emit('confirm', {
    gracePeriodHours: gracePeriodHours.value,
    id: targetId.value,
    targetName: targetName.value,
  });
}

function setSubmitting(loading: boolean): void {
  submitting.value = loading;
  modalApi.setState({ confirmLoading: loading, submitting: loading });
}

async function closeModal(): Promise<void> {
  await modalApi.close();
}

defineExpose({
  closeModal,
  setSubmitting,
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="open-secret-rotate-dialog">
      <div
        class="border-border bg-muted/40 flex items-center justify-between rounded-md border px-3 py-2 text-[13px]"
      >
        <span class="text-muted-foreground">目标{{ targetLabel }}</span>
        <strong class="text-foreground font-medium">{{ targetName }}</strong>
      </div>

      <p class="text-muted-foreground m-0 text-xs leading-relaxed">
        轮换后将立即签发全新主签名密钥并广播集群缓存失效。若保留宽限期，旧主密钥将自动下沉为副密钥，在宽限截止前仍可用于验签/双签过渡。
      </p>

      <div class="flex flex-col gap-2">
        <span class="text-foreground text-[13px] font-medium">
          旧密钥平滑过渡宽限期
        </span>
        <RadioGroup
          v-model:value="gracePeriodHours"
          class="flex flex-col gap-2"
          data-testid="open-secret-rotate-grace-group"
        >
          <Radio
            v-for="item in GRACE_PERIOD_OPTIONS"
            :key="item.value"
            :data-testid="`open-secret-rotate-grace-${item.value}`"
            :value="item.value"
          >
            {{ item.label }}
          </Radio>
        </RadioGroup>
      </div>

      <Alert
        v-if="gracePeriodHours === 0"
        show-icon
        title="选择 0 小时将立即清空旧密钥，合作方未同步更新配置前的所有请求/验签会立即失败。"
        type="error"
        variant="outlined"
      />
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => modalApi.close()">
          取消
        </Button>
        <Button
          data-testid="open-secret-rotate-confirm-btn"
          :loading="submitting"
          type="primary"
          @click="handleConfirm"
        >
          确认轮换并生成新密钥
        </Button>
      </div>
    </template>
  </Modal>
</template>
