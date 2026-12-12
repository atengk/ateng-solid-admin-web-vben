<script lang="ts" setup>
import { computed, onBeforeUnmount, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Tag } from 'antdv-next';

import { buildAbsoluteShareUrl, copyPlainText } from '../screen-helper';

/**
 * 投屏分享一次性明文链接安全展示弹窗（540px）：
 * 禁止遮罩点击、Esc 或右上角误关闭；确认、关闭或组件卸载时立即清零局部与弹窗缓存中的明文并触发 `cleared`。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface OneTimeShareUrlPayload {
  expireTime?: null | string;
  passcodeRequired: boolean;
  shareName: string;
  sharePath: string;
  shareToken: string;
}

defineOptions({ name: 'ScreenShareOnceModal' });

const emit = defineEmits<{
  cleared: [];
}>();

const payload = ref<null | OneTimeShareUrlPayload>(null);

const fullShareUrl = computed(() =>
  payload.value ? buildAbsoluteShareUrl(payload.value.sharePath) : '',
);

function clearShareFromMemory(): void {
  if (payload.value !== null) {
    payload.value = null;
    emit('cleared');
  }
}

async function handleCopyUrl(): Promise<void> {
  if (!fullShareUrl.value) {
    return;
  }
  await copyPlainText(fullShareUrl.value, '已复制完整投屏访问链接');
}

const [Modal, modalApi] = useVbenModal<OneTimeShareUrlPayload>({
  class: 'w-[540px]',
  closable: false,
  closeOnClickModal: false,
  closeOnPressEscape: false,
  destroyOnClose: true,
  fullscreenButton: false,
  onClosed: () => {
    modalApi.setData(null as unknown as OneTimeShareUrlPayload);
    clearShareFromMemory();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      modalApi.setData(null as unknown as OneTimeShareUrlPayload);
      clearShareFromMemory();
      return;
    }
    const incoming = modalApi.getData();
    if (!incoming?.sharePath) {
      payload.value = null;
      return;
    }
    payload.value = { ...incoming };
    modalApi.setData(null as unknown as OneTimeShareUrlPayload);
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '投屏分享链接已生成',
});

async function handleConfirmAndClear(): Promise<void> {
  clearShareFromMemory();
  await modalApi.close();
}

onBeforeUnmount(() => {
  modalApi.setData(null as unknown as OneTimeShareUrlPayload);
  clearShareFromMemory();
});
</script>

<template>
  <Modal>
    <div
      v-if="payload"
      class="flex flex-col gap-3"
      data-testid="screen-share-once-dialog"
    >
      <Alert
        show-icon
        title="完整投屏链接仅在此刻展示一次，关闭弹窗后服务端与页面均不可再次找回；如遗失请撤销后重新创建。"
        type="warning"
        variant="outlined"
      />

      <div
        class="border-border bg-muted/40 flex flex-col gap-2.5 rounded-md border p-3.5 text-[13px]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">分享名称</span>
          <span class="text-foreground font-medium">{{
            payload.shareName
          }}</span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">访问保护</span>
          <Tag :color="payload.passcodeRequired ? 'warning' : 'success'">
            {{ payload.passcodeRequired ? '需要查看口令' : '免口令直通' }}
          </Tag>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">有效期至</span>
          <span class="font-mono text-xs tabular-nums">
            {{ payload.expireTime || '长期有效' }}
          </span>
        </div>

        <div class="flex flex-col gap-1.5 pt-1">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted-foreground">完整公开投屏地址</span>
            <Button
              data-testid="screen-share-once-copy-btn"
              size="small"
              variant="outlined"
              @click="handleCopyUrl"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
              复制链接
            </Button>
          </div>

          <div
            class="border-border bg-card text-foreground block select-all break-all rounded border px-3 py-2 font-mono text-xs leading-relaxed"
            data-testid="screen-share-once-url"
          >
            {{ fullShareUrl }}
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end">
        <Button
          data-testid="screen-share-once-confirm-btn"
          type="primary"
          @click="handleConfirmAndClear"
        >
          我已妥善保存链接
        </Button>
      </div>
    </template>
  </Modal>
</template>
