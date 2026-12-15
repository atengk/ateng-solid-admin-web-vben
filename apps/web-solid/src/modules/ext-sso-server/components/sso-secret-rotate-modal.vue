<script lang="ts" setup>
import type { SsoSecretGraceHours } from '../api/sso-server';

import { ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, Button, Radio, RadioGroup } from 'antdv-next';

import { SSO_GRACE_HOURS_OPTIONS } from '../sso-server-helper';

/**
 * 机密客户端双密钥平滑轮换宽限期选择弹窗（500px）：
 * 支持在 0 / 1 / 6 / 24 / 72 小时之间选择旧密钥下沉为副密钥的平滑过渡期。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface SsoSecretRotateModalData {
  clientId: string;
  clientName: string;
  id: string;
}

defineOptions({ name: 'SsoSecretRotateModal' });

const props = defineProps<{
  /** 外部提交加载状态 */
  loading?: boolean;
}>();

const emit = defineEmits<{
  confirm: [
    payload: {
      clientName: string;
      graceHours: SsoSecretGraceHours;
      id: string;
    },
  ];
}>();

const targetId = ref('');
const clientId = ref('');
const clientName = ref('');
const graceHours = ref<SsoSecretGraceHours>(24);

function resetState(): void {
  targetId.value = '';
  clientId.value = '';
  clientName.value = '';
  graceHours.value = 24;
}

const [Modal, modalApi] = useVbenModal<SsoSecretRotateModalData>({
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
    clientId.value = data?.clientId?.trim() ?? '';
    clientName.value = data?.clientName?.trim() ?? '';
    graceHours.value = 24;
  },
  title: '轮换机密客户端密钥',
});

function handleConfirm(): void {
  if (!targetId.value || props.loading) {
    return;
  }
  emit('confirm', {
    clientName: clientName.value,
    graceHours: graceHours.value,
    id: targetId.value,
  });
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="sso-secret-rotate-dialog">
      <div
        class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-[13px]"
      >
        <div class="flex flex-col gap-0.5">
          <span class="text-muted-foreground text-xs">目标客户端</span>
          <strong class="text-foreground font-medium">{{ clientName }}</strong>
        </div>
        <code class="text-muted-foreground font-mono text-xs">{{
          clientId
        }}</code>
      </div>

      <p class="text-muted-foreground m-0 text-xs leading-relaxed">
        轮换后将立即签发全新主密钥（ssosec_）并广播集群缓存失效。保留宽限期时，旧密钥将下沉至副密钥槽位继续兼容令牌交换验签，直至宽限截止或被手工立即吊销。
      </p>

      <div class="flex flex-col gap-2">
        <span class="text-foreground text-[13px] font-medium">
          旧密钥平滑过渡宽限期
        </span>
        <RadioGroup
          v-model:value="graceHours"
          class="flex flex-col gap-2"
          data-testid="sso-secret-rotate-grace-group"
        >
          <Radio
            v-for="item in SSO_GRACE_HOURS_OPTIONS"
            :key="item.value"
            :data-testid="`sso-secret-rotate-grace-${item.value}`"
            :value="item.value"
          >
            {{ item.label }}
          </Radio>
        </RadioGroup>
      </div>

      <Alert
        v-if="graceHours === 0"
        show-icon
        title="选择 0 小时将立即清空旧密钥，尚未同步替换密钥配置的客户端在令牌交换端点会立即认证失败。"
        type="error"
        variant="outlined"
      />
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="props.loading" @click="() => modalApi.close()">
          取消
        </Button>
        <Button
          data-testid="sso-secret-rotate-confirm-btn"
          :loading="props.loading"
          type="primary"
          @click="handleConfirm"
        >
          确认轮换并签发新密钥
        </Button>
      </div>
    </template>
  </Modal>
</template>
