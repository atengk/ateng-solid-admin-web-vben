<script lang="ts" setup>
/**
 * 开放平台控制台主视图（四 Tab 懒加载工作台）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
import type {
  OpenAppVO,
  OpenPlatformScopeDefinition,
  OpenWebhookEventDefinition,
} from '../api/open-platform';

import { computed, onMounted, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { message, TabPane, Tabs } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getOpenAppPageApi,
  getOpenPlatformScopesApi,
  getOpenWebhookEventTypesApi,
} from '../api/open-platform';
import OpenAppTab from '../components/open-app-tab.vue';
import OpenCallLogTab from '../components/open-call-log-tab.vue';
import OpenWebhookLogTab from '../components/open-webhook-log-tab.vue';
import OpenWebhookTab from '../components/open-webhook-tab.vue';
import { OPEN_PLATFORM_PERMS } from '../open-platform-helper';

defineOptions({ name: 'ExtOpenPlatform' });

type OpenPlatformTabKey = 'apps' | 'call-logs' | 'webhook-logs' | 'webhooks';

const { hasAccessByCodes } = useAccess();

const canViewApps = computed(() =>
  hasAccessByCodes([OPEN_PLATFORM_PERMS.LIST]),
);
const canViewWebhooks = computed(
  () =>
    hasAccessByCodes([OPEN_PLATFORM_PERMS.LIST]) ||
    hasAccessByCodes([OPEN_PLATFORM_PERMS.WEBHOOK]),
);
const canViewCallLogs = computed(() =>
  hasAccessByCodes([OPEN_PLATFORM_PERMS.LOG]),
);
const canViewWebhookLogs = computed(() =>
  hasAccessByCodes([OPEN_PLATFORM_PERMS.LOG]),
);

const availableTabs = computed<OpenPlatformTabKey[]>(() => {
  const keys: OpenPlatformTabKey[] = [];
  if (canViewApps.value) {
    keys.push('apps');
  }
  if (canViewWebhooks.value) {
    keys.push('webhooks');
  }
  if (canViewCallLogs.value) {
    keys.push('call-logs');
  }
  if (canViewWebhookLogs.value) {
    keys.push('webhook-logs');
  }
  return keys;
});

const activeTab = ref<OpenPlatformTabKey>('apps');
const mountedTabs = ref<Record<OpenPlatformTabKey, boolean>>({
  apps: false,
  'call-logs': false,
  'webhook-logs': false,
  webhooks: false,
});

const appOptions = ref<OpenAppVO[]>([]);
const scopes = ref<OpenPlatformScopeDefinition[]>([]);
const scopesLoading = ref(false);
const scopesLoaded = ref(false);
const eventTypes = ref<OpenWebhookEventDefinition[]>([]);
const eventTypesLoading = ref(false);
const eventTypesLoaded = ref(false);

async function loadAppOptions() {
  if (!canViewApps.value && !canViewCallLogs.value && !canViewWebhooks.value) {
    return;
  }
  if (!canViewApps.value) {
    appOptions.value = [];
    return;
  }
  try {
    const result = await getOpenAppPageApi({ current: 1, size: 200 });
    appOptions.value = Array.isArray(result?.records) ? result.records : [];
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '加载开放平台应用选项失败'),
    );
  }
}

async function ensureScopesLoaded() {
  if (scopesLoaded.value || scopesLoading.value || !canViewApps.value) {
    return;
  }
  scopesLoading.value = true;
  try {
    const list = await getOpenPlatformScopesApi();
    scopes.value = Array.isArray(list) ? list : [];
    scopesLoaded.value = true;
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '加载开放平台 Scope 元数据失败'),
    );
  } finally {
    scopesLoading.value = false;
  }
}

async function ensureEventTypesLoaded() {
  if (
    eventTypesLoaded.value ||
    eventTypesLoading.value ||
    (!canViewWebhooks.value && !canViewWebhookLogs.value)
  ) {
    return;
  }
  eventTypesLoading.value = true;
  try {
    const list = await getOpenWebhookEventTypesApi();
    eventTypes.value = Array.isArray(list) ? list : [];
    eventTypesLoaded.value = true;
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '加载 Webhook 事件目录失败'),
    );
  } finally {
    eventTypesLoading.value = false;
  }
}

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
    if (tab === 'apps') {
      void ensureScopesLoaded();
    }
    if (tab === 'webhooks' || tab === 'webhook-logs') {
      void ensureEventTypesLoaded();
    }
  },
  { immediate: true },
);

onMounted(() => {
  void loadAppOptions();
});
</script>

<template>
  <Page auto-content-height>
    <div
      v-if="availableTabs.length > 0"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="open-platform-page"
    >
      <div class="shrink-0 rounded-md bg-card px-4 pt-1">
        <Tabs
          v-model:active-key="activeTab"
          class="open-platform-tabs"
          data-testid="open-platform-tabs"
        >
          <TabPane v-if="canViewApps" key="apps">
            <template #tab>
              <span data-testid="open-platform-tab-apps">第三方应用</span>
            </template>
          </TabPane>

          <TabPane v-if="canViewWebhooks" key="webhooks">
            <template #tab>
              <span data-testid="open-platform-tab-webhooks">Webhook 订阅</span>
            </template>
          </TabPane>

          <TabPane v-if="canViewCallLogs" key="call-logs">
            <template #tab>
              <span data-testid="open-platform-tab-call-logs">
                API 调用日志
              </span>
            </template>
          </TabPane>

          <TabPane v-if="canViewWebhookLogs" key="webhook-logs">
            <template #tab>
              <span data-testid="open-platform-tab-webhook-logs">
                Webhook 投递日志
              </span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canViewApps && mountedTabs.apps"
          v-show="activeTab === 'apps'"
          class="h-full"
        >
          <OpenAppTab
            :scopes="scopes"
            :scopes-loading="scopesLoading"
            @apps-changed="loadAppOptions"
          />
        </div>

        <div
          v-if="canViewWebhooks && mountedTabs.webhooks"
          v-show="activeTab === 'webhooks'"
          class="h-full"
        >
          <OpenWebhookTab
            :app-options="appOptions"
            :event-types="eventTypes"
            :event-types-loading="eventTypesLoading"
          />
        </div>

        <div
          v-if="canViewCallLogs && mountedTabs['call-logs']"
          v-show="activeTab === 'call-logs'"
          class="h-full"
        >
          <OpenCallLogTab :app-options="appOptions" />
        </div>

        <div
          v-if="canViewWebhookLogs && mountedTabs['webhook-logs']"
          v-show="activeTab === 'webhook-logs'"
          class="h-full"
        >
          <OpenWebhookLogTab :event-types="eventTypes" />
        </div>
      </div>
    </div>

    <div
      v-else
      class="flex h-full items-center justify-center rounded-md bg-card p-8 text-sm text-muted-foreground"
      data-testid="open-platform-no-access"
    >
      当前账号暂无开放平台访问权限（需配置列表或日志查看权限）。
    </div>
  </Page>
</template>

<style scoped>
.open-platform-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.open-platform-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.open-platform-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
