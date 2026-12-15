<script lang="ts" setup>
import { onBeforeUnmount, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button } from 'antdv-next';

import { copyPlainText } from '../sso-server-helper';

/**
 * 统一身份源一次性明文客户端密钥安全回显弹窗（540px）：
 * 仅在创建或轮换机密客户端密钥后展示一次明文 `ssosec_`，禁用遮罩/Esc/右上角误关；
 * 确认保存、关闭弹窗或组件卸载时立即清零局部与弹窗缓存明文密钥。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface SsoOneTimeSecretPayload {
  /** 触发动作类型 */
  action: 'create' | 'rotate';
  /** 客户端公开标识 */
  clientId: string;
  /** 客户端展示名称 */
  clientName: string;
  /** 本次生成的一次性明文主密钥（ssosec_） */
  secret: string;
  /** 下沉副密钥宽限过期时间（轮换且宽限小时 > 0 时存在） */
  secondarySecretExpireTime?: null | string;
}

defineOptions({ name: 'SsoSecretOnceModal' });

const emit = defineEmits<{
  cleared: [];
}>();

const payload = ref<null | SsoOneTimeSecretPayload>(null);

function clearSecretFromMemory(): void {
  if (payload.value !== null) {
    payload.value = null;
    emit('cleared');
  }
}

async function handleCopyClientId(): Promise<void> {
  if (!payload.value?.clientId) {
    return;
  }
  await copyPlainText(payload.value.clientId, '已复制 Client ID');
}

async function handleCopySecret(): Promise<void> {
  if (!payload.value?.secret) {
    return;
  }
  await copyPlainText(payload.value.secret, '已复制客户端一次性密钥明文');
}

const [Modal, modalApi] = useVbenModal<SsoOneTimeSecretPayload>({
  class: 'w-[540px]',
  closable: false,
  closeOnClickModal: false,
  closeOnPressEscape: false,
  destroyOnClose: true,
  fullscreenButton: false,
  onClosed: () => {
    modalApi.setData(null as unknown as SsoOneTimeSecretPayload);
    clearSecretFromMemory();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      modalApi.setData(null as unknown as SsoOneTimeSecretPayload);
      clearSecretFromMemory();
      return;
    }
    const incoming = modalApi.getData();
    if (!incoming?.secret) {
      payload.value = null;
      return;
    }
    payload.value = { ...incoming };
    modalApi.setState({
      title:
        incoming.action === 'create'
          ? '机密客户端创建成功'
          : '客户端密钥已轮换',
    });
    modalApi.setData(null as unknown as SsoOneTimeSecretPayload);
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '客户端一次性密钥凭据',
});

async function handleConfirmAndClear(): Promise<void> {
  clearSecretFromMemory();
  await modalApi.close();
}

onBeforeUnmount(() => {
  modalApi.setData(null as unknown as SsoOneTimeSecretPayload);
  clearSecretFromMemory();
});
</script>

<template>
  <Modal>
    <div
      v-if="payload"
      class="flex flex-col gap-3"
      data-testid="sso-secret-once-dialog"
    >
      <Alert
        show-icon
        title="该客户端密钥明文仅此一次展示，关闭后服务端与当前页面将永久销毁且无法再次查看；如遗失请重新执行密钥轮换。"
        type="warning"
        variant="outlined"
      />

      <div
        class="border-border bg-muted/40 flex flex-col gap-2.5 rounded-md border p-3.5 text-[13px]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">应用名称</span>
          <span class="text-foreground font-medium">{{
            payload.clientName
          }}</span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">Client ID</span>
          <div class="flex items-center gap-1">
            <code class="text-foreground font-mono text-xs">{{
              payload.clientId
            }}</code>
            <Button
              aria-label="复制 Client ID"
              size="small"
              type="link"
              @click="handleCopyClientId"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
            </Button>
          </div>
        </div>

        <div class="flex flex-col gap-1.5 pt-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted-foreground">Client Secret 主密钥</span>
            <Button
              data-testid="sso-secret-once-copy-btn"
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
            data-testid="sso-secret-once-plaintext"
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
          data-testid="sso-secret-once-confirm-btn"
          type="primary"
          @click="handleConfirmAndClear"
        >
          我已妥善保存
        </Button>
      </div>
    </template>
  </Modal>
</template>
