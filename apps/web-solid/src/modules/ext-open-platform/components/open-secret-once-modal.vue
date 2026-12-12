<script lang="ts" setup>
import { computed, onBeforeUnmount, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button } from 'antdv-next';

import { copyPlainText } from '../open-platform-helper';

/**
 * 一次性明文密钥安全回显弹窗（540px）：
 * 仅在创建或轮换应用/Webhook 密钥后展示一次明文，禁止遮罩、Esc 或右上角误关；
 * 点击确认保存、弹窗关闭或组件卸载时立即清零局部与弹窗缓存中的明文密钥。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface OneTimeSecretPayload {
  /** 触发动作类型 */
  action: 'create' | 'rotate';
  /** 应用公钥标识（仅应用凭据携带） */
  appKey?: string;
  /** 凭据归属实体类型 */
  kind: 'app' | 'webhook';
  /** 下沉副密钥宽限过期时间（轮换且宽限小时 > 0 时存在） */
  secondarySecretExpireTime?: null | string;
  /** 本次生成的一次性明文主密钥（sk_ / whsec_） */
  secret: string;
  /** 应用名称或订阅名称 */
  targetName: string;
}

defineOptions({ name: 'OpenSecretOnceModal' });

const emit = defineEmits<{
  cleared: [];
}>();

const payload = ref<null | OneTimeSecretPayload>(null);

const secretLabel = computed(() =>
  payload.value?.kind === 'app'
    ? 'AppSecret 主签名密钥'
    : 'WebhookSecret 主签名密钥',
);

function clearSecretFromMemory(): void {
  if (payload.value !== null) {
    payload.value = null;
    emit('cleared');
  }
}

async function handleCopyAppKey(): Promise<void> {
  if (!payload.value?.appKey) {
    return;
  }
  await copyPlainText(payload.value.appKey, '已复制 AppKey');
}

async function handleCopySecret(): Promise<void> {
  if (!payload.value?.secret) {
    return;
  }
  await copyPlainText(payload.value.secret, '已复制一次性密钥明文');
}

const [Modal, modalApi] = useVbenModal<OneTimeSecretPayload>({
  class: 'w-[540px]',
  closable: false,
  closeOnClickModal: false,
  closeOnPressEscape: false,
  destroyOnClose: true,
  fullscreenButton: false,
  onClosed: () => {
    modalApi.setData(null as unknown as OneTimeSecretPayload);
    clearSecretFromMemory();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      modalApi.setData(null as unknown as OneTimeSecretPayload);
      clearSecretFromMemory();
      return;
    }
    const incoming = modalApi.getData();
    if (!incoming?.secret) {
      payload.value = null;
      return;
    }
    payload.value = { ...incoming };
    const kindLabel = incoming.kind === 'app' ? '开放应用' : 'Webhook 订阅';
    const actionLabel =
      incoming.action === 'create' ? '创建成功' : '密钥已轮换';
    modalApi.setState({ title: `${kindLabel}${actionLabel}` });
    modalApi.setData(null as unknown as OneTimeSecretPayload);
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '一次性密钥凭据',
});

async function handleConfirmAndClear(): Promise<void> {
  clearSecretFromMemory();
  await modalApi.close();
}

onBeforeUnmount(() => {
  modalApi.setData(null as unknown as OneTimeSecretPayload);
  clearSecretFromMemory();
});
</script>

<template>
  <Modal>
    <div
      v-if="payload"
      class="flex flex-col gap-3"
      data-testid="open-secret-once-dialog"
    >
      <Alert
        show-icon
        title="该密钥明文仅此一次展示，关闭后服务端与当前页面将永久销毁且无法再次查看；如遗失请重新执行密钥轮换。"
        type="warning"
        variant="outlined"
      />

      <div
        class="border-border bg-muted/40 flex flex-col gap-2.5 rounded-md border p-3.5 text-[13px]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">目标名称</span>
          <span class="text-foreground font-medium">{{
            payload.targetName
          }}</span>
        </div>

        <div
          v-if="payload.kind === 'app' && payload.appKey"
          class="flex items-center justify-between gap-2"
        >
          <span class="text-muted-foreground">AppKey 公钥标识</span>
          <div class="flex items-center gap-1">
            <code class="text-foreground font-mono text-xs">{{
              payload.appKey
            }}</code>
            <Button
              aria-label="复制 AppKey"
              size="small"
              type="link"
              @click="handleCopyAppKey"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5 pt-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted-foreground">{{ secretLabel }}</span>
            <Button
              data-testid="open-secret-once-copy-btn"
              size="small"
              variant="outlined"
              @click="handleCopySecret"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
              复制密钥
            </Button>
          </div>
          <div
            class="border-border bg-card text-foreground block select-all break-all rounded border px-3 py-2 font-mono text-xs leading-relaxed"
            data-testid="open-secret-once-plaintext"
          >
            {{ payload.secret }}
          </div>
        </div>
      </div>

      <p
        v-if="payload.secondarySecretExpireTime"
        class="border-primary/30 bg-primary/5 text-foreground m-0 rounded border px-3 py-2 text-xs"
      >
        原主密钥已下沉为宽限副密钥，宽限截止时间：
        <strong class="font-mono tabular-nums">{{
          payload.secondarySecretExpireTime
        }}</strong>
        ，宽限期内新旧密钥均可校验通过。
      </p>
    </div>

    <template #footer>
      <div class="flex items-center justify-end">
        <Button
          data-testid="open-secret-once-confirm-btn"
          type="primary"
          @click="handleConfirmAndClear"
        >
          我已妥善保存
        </Button>
      </div>
    </template>
  </Modal>
</template>
