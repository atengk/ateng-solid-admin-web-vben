<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Check, ChevronDown, IconifyIcon, Search } from '@vben/icons';

import { Input, message, Popover } from 'antdv-next';

import { DEFAULT_TENANT_CODE, DEFAULT_TENANT_ID } from '#/api';
import { DEFAULT_TENANT_NAME, useAuthStore, useTenantStore } from '#/store';

/**
 * 顶栏租户切换与租户归属展示组件（超管可检索切换，普通租户仅只读展示，单租户关闭时整体不渲染）。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'TenantSwitcher' });

interface TenantCandidateItem {
  id: string;
  tenantCode?: string;
  tenantName: string;
}

const router = useRouter();
const authStore = useAuthStore();
const tenantStore = useTenantStore();

const popoverOpen = ref(false);
const keyword = ref('');
const loadingOptions = ref(false);

const candidateTenants = computed<TenantCandidateItem[]>(() => {
  const list: TenantCandidateItem[] = [
    {
      id: DEFAULT_TENANT_ID,
      tenantCode: DEFAULT_TENANT_CODE,
      tenantName: DEFAULT_TENANT_NAME,
    },
    ...tenantStore.tenantOptions.filter(
      (option) => option.id !== DEFAULT_TENANT_ID,
    ),
  ];

  const normalized = keyword.value.trim().toLowerCase();
  if (!normalized) {
    return list;
  }

  return list.filter(
    (item) =>
      item.tenantName.toLowerCase().includes(normalized) ||
      item.id.toLowerCase().includes(normalized) ||
      (item.tenantCode?.toLowerCase().includes(normalized) ?? false),
  );
});

async function ensureTenantOptionsLoaded(): Promise<void> {
  if (!tenantStore.isSuperAdminTenantSwitchAllowed || loadingOptions.value) {
    return;
  }
  loadingOptions.value = true;
  try {
    await tenantStore.loadTenantOptions();
  } catch {
    // 加载失败时保留默认平台租户候选项
  } finally {
    loadingOptions.value = false;
  }
}

onMounted(() => {
  if (
    tenantStore.isSuperAdminTenantSwitchAllowed &&
    tenantStore.tenantOptions.length === 0
  ) {
    void ensureTenantOptionsLoaded();
  }
});

watch(popoverOpen, (opened) => {
  if (opened) {
    keyword.value = '';
    void ensureTenantOptionsLoaded();
  }
});

async function handleSelectTenant(targetTenantId: string): Promise<void> {
  popoverOpen.value = false;
  if (targetTenantId === tenantStore.activeTenantId || tenantStore.switching) {
    return;
  }
  try {
    const switched = await tenantStore.switchTenant(targetTenantId, router);
    if (switched) {
      message.success(`已切换工作租户为 ${tenantStore.activeTenantName}`);
    }
  } catch {
    // 网络或业务异常已由请求拦截器统一提示
  }
}
</script>

<template>
  <template v-if="authStore.tenantEnabled">
    <Popover
      v-if="tenantStore.isSuperAdminTenantSwitchAllowed"
      v-model:open="popoverOpen"
      placement="bottomRight"
      trigger="click"
    >
      <template #content>
        <div class="flex w-64 flex-col gap-2">
          <Input
            v-model:value="keyword"
            allow-clear
            data-testid="tenant-search-input"
            placeholder="搜索租户名称或编码"
            size="small"
          >
            <template #prefix>
              <Search class="size-3.5 text-muted-foreground" />
            </template>
          </Input>

          <div class="max-h-56 overflow-y-auto">
            <div
              v-if="candidateTenants.length === 0"
              class="py-3 text-center text-xs text-muted-foreground"
            >
              {{ loadingOptions ? '正在加载租户...' : '无匹配租户' }}
            </div>

            <button
              v-for="item in candidateTenants"
              :key="item.id"
              :data-testid="`tenant-option-${item.id}`"
              class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border-none bg-transparent px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent"
              type="button"
              @click="handleSelectTenant(item.id)"
            >
              <span class="flex min-w-0 flex-col">
                <span class="truncate font-medium">{{ item.tenantName }}</span>
                <span
                  class="font-mono text-[11px] tabular-nums text-muted-foreground"
                >
                  {{ item.tenantCode ? `${item.tenantCode} · ` : ''
                  }}{{ item.id }}
                </span>
              </span>
              <Check
                v-if="item.id === tenantStore.activeTenantId"
                class="size-3.5 shrink-0 text-primary"
              />
            </button>
          </div>
        </div>
      </template>

      <button
        class="mr-1.5 inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors"
        :class="[
          tenantStore.isObservingTenant
            ? 'border-amber-500/50 bg-amber-500/12 font-semibold text-amber-700 hover:border-amber-500 dark:text-amber-300'
            : 'border-border bg-muted/40 text-foreground hover:border-primary',
        ]"
        :disabled="tenantStore.switching"
        data-testid="tenant-switch-trigger"
        type="button"
      >
        <IconifyIcon class="size-3.5 shrink-0" icon="ep:office-building" />
        <span class="max-w-32 truncate">{{
          tenantStore.activeTenantName
        }}</span>
        <span class="font-mono text-[11px] tabular-nums opacity-75">
          ({{ tenantStore.activeTenantId }})
        </span>
        <ChevronDown class="size-3 opacity-70" />
      </button>
    </Popover>

    <span
      v-else
      aria-readonly="true"
      class="mr-1.5 inline-flex h-7.5 items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground select-none"
      data-testid="tenant-readonly-capsule"
    >
      <IconifyIcon class="size-3.5 shrink-0" icon="ep:office-building" />
      <span class="max-w-36 truncate">{{ tenantStore.activeTenantName }}</span>
    </span>
  </template>
</template>
