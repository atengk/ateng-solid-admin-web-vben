<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { TabPane, Tabs } from 'antdv-next';

import { useAuthStore, useTenantStore } from '#/store';

import SsoClientTab from '../components/sso-client-tab.vue';
import SsoGrantTab from '../components/sso-grant-tab.vue';
import SsoKeyTab from '../components/sso-key-tab.vue';
import { SSO_SERVER_PERMS } from '../sso-server-helper';

/**
 * VBen 统一身份源控制台主视图（`/ext/sso-server` · 菜单 `61000`）：
 * 按权限与平台视角门控自适应渲染「客户端应用」、「授权记录」与仅平台 `61007` 可见的「密钥管理」三 Tab 工作台。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtSsoServer' });

type SsoServerTabKey = 'clients' | 'grants' | 'keys';

const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();

const canViewList = computed<boolean>(() =>
  hasAccessByCodes([SSO_SERVER_PERMS.LIST]),
);

const isPlatformView = computed<boolean>(() => {
  const profileTenant = authStore.profile?.tenantId?.trim();
  if (profileTenant && profileTenant !== '0') {
    return false;
  }
  return tenantStore.activeTenantId === '0' && !tenantStore.isObservingTenant;
});

const canManageSigningKeys = computed<boolean>(
  () => hasAccessByCodes([SSO_SERVER_PERMS.ROTATE_KEY]) && isPlatformView.value,
);

const availableTabs = computed<SsoServerTabKey[]>(() => {
  const keys: SsoServerTabKey[] = [];
  if (canViewList.value) {
    keys.push('clients', 'grants');
  }
  if (canManageSigningKeys.value) {
    keys.push('keys');
  }
  return keys;
});

const activeTab = ref<SsoServerTabKey>('clients');
const mountedTabs = ref<Record<SsoServerTabKey, boolean>>({
  clients: false,
  grants: false,
  keys: false,
});

watch(
  availableTabs,
  (tabs) => {
    const firstTab = tabs[0];
    if (!firstTab) {
      return;
    }
    if (!tabs.includes(activeTab.value)) {
      activeTab.value = firstTab;
    }
  },
  { immediate: true },
);

watch(
  activeTab,
  (tab) => {
    if (!availableTabs.value.includes(tab)) {
      return;
    }
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);
</script>

<template>
  <Page auto-content-height>
    <div
      v-if="availableTabs.length > 0"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="sso-server-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs
          v-model:active-key="activeTab"
          class="sso-server-tabs"
          data-testid="sso-server-tabs"
        >
          <TabPane v-if="canViewList" key="clients">
            <template #tab>
              <span data-testid="sso-server-tab-clients">客户端应用</span>
            </template>
          </TabPane>

          <TabPane v-if="canViewList" key="grants">
            <template #tab>
              <span data-testid="sso-server-tab-grants">授权记录</span>
            </template>
          </TabPane>

          <TabPane v-if="canManageSigningKeys" key="keys">
            <template #tab>
              <span data-testid="sso-server-tab-keys">密钥管理</span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canViewList && mountedTabs.clients"
          v-show="activeTab === 'clients'"
          class="h-full"
        >
          <SsoClientTab />
        </div>

        <div
          v-if="canViewList && mountedTabs.grants"
          v-show="activeTab === 'grants'"
          class="h-full"
        >
          <SsoGrantTab />
        </div>

        <div
          v-if="canManageSigningKeys && mountedTabs.keys"
          v-show="activeTab === 'keys'"
          class="h-full"
        >
          <SsoKeyTab />
        </div>
      </div>
    </div>

    <div
      v-else
      class="bg-card text-muted-foreground flex h-full items-center justify-center rounded-md p-8 text-sm"
      data-testid="sso-server-no-access"
    >
      当前账号暂无统一身份源管理权限。
    </div>
  </Page>
</template>

<style scoped>
.sso-server-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.sso-server-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.sso-server-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
