<script lang="ts" setup>
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { Button, message } from 'antdv-next';

import { useTenantStore } from '#/store';

/**
 * 跨租户观察态通栏警示条：明确标识当前生效的 `X-Tenant-Id` 与观察租户，并提供一键切回平台默认租户入口。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'TenantObserveBanner' });

const router = useRouter();
const tenantStore = useTenantStore();

async function handleResetToPlatform(): Promise<void> {
  try {
    const reset = await tenantStore.resetToPlatform(router);
    if (reset) {
      message.success('已切回平台默认租户');
    }
  } catch {
    // 异常已由请求拦截器统一提示
  }
}
</script>

<template>
  <div
    v-if="tenantStore.isObservingTenant"
    class="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/12 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-200"
    data-testid="tenant-observe-banner"
    role="alert"
  >
    <div class="flex min-w-0 items-center gap-2">
      <IconifyIcon class="size-3.5 shrink-0" icon="ep:warning-filled" />
      <span class="truncate">
        当前正处于跨租户视角：
        <strong class="font-semibold">{{
          tenantStore.activeTenantName
        }}</strong>
        <span class="ml-1 font-mono tabular-nums opacity-85">
          (X-Tenant-Id: {{ tenantStore.activeTenantId }})
        </span>
        ，平台专属菜单已自动隔离隐藏
      </span>
    </div>

    <Button
      :loading="tenantStore.switching"
      data-testid="tenant-observe-reset-btn"
      size="small"
      @click="handleResetToPlatform"
    >
      返回平台默认租户
    </Button>
  </div>
</template>
