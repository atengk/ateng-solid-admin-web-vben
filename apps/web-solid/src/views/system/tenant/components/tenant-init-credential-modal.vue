<script lang="ts" setup>
import type { CreateTenantVO } from '#/api';

import { ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, message } from 'antdv-next';

import { buildTenantInitCopyText } from '../tenant-helper';

/**
 * 新建租户 4 步原子初始化完成后的登录指引凭据一次性回显弹窗：
 * 展示租户 ID、租户名称、登录业务编码与默认管理员账号，支持一键复制登录指引信息（不落存明文密码）。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'TenantInitCredentialModal' });

const credential = ref<CreateTenantVO | null>(null);

const [Modal, modalApi] = useVbenModal<CreateTenantVO>({
  class: 'w-[480px]',
  confirmText: '完成',
  destroyOnClose: true,
  onClosed: () => {
    credential.value = null;
  },
  onConfirm: async () => {
    await modalApi.close();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      credential.value = modalApi.getData() ?? null;
    }
  },
  showCancelButton: false,
  title: '租户初始化完成',
});

async function handleCopyCredential(): Promise<void> {
  if (!credential.value) {
    return;
  }
  const text = buildTenantInitCopyText(credential.value);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      message.success('已复制租户初始化登录信息');
      return;
    }
    message.warning('当前环境不支持自动剪贴板写入，请手动复制上方编码与账号');
  } catch {
    message.warning('剪贴板写入被拒绝，请手动复制上方编码与账号');
  }
}
</script>

<template>
  <Modal>
    <div
      v-if="credential"
      class="flex flex-col gap-3"
      data-testid="tenant-init-credential-modal"
    >
      <Alert
        show-icon
        title="已完成顶级部门、内置角色 tenant_admin 及默认管理员初始化"
        type="success"
        variant="outlined"
      />

      <div
        class="flex flex-col gap-2 rounded-md border border-border bg-muted/20 p-3 text-xs"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">租户 ID</span>
          <span class="font-mono text-foreground">{{
            credential.tenantId
          }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">租户名称</span>
          <span class="font-medium text-foreground">{{
            credential.tenantName
          }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">登录租户编码</span>
          <span class="font-mono font-semibold text-primary">{{
            credential.tenantCode
          }}</span>
        </div>
        <div class="flex items-center justify-between gap-2">
          <span class="text-muted-foreground">租户管理员账号</span>
          <span class="font-mono font-semibold text-foreground">{{
            credential.adminUsername
          }}</span>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        <p class="m-0 text-xs text-muted-foreground">
          初始密码按您刚才设置的值生效，该管理员首次登录工作台将提示修改初始密码。
        </p>
        <Button
          data-testid="tenant-init-copy-btn"
          size="small"
          type="primary"
          @click="handleCopyCredential"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:copy-document" />
          </template>
          一键复制登录信息
        </Button>
      </div>
    </div>
  </Modal>
</template>
