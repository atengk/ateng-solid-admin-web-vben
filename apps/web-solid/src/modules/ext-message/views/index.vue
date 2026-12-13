<script lang="ts" setup>
import type {
  MessageChannelOptionVO,
  MessageTemplateOptionVO,
} from '../api/message';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, TabPane, Tabs } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getMessageChannelOptionsApi,
  getMessageTemplateOptionsApi,
  MESSAGE_PERMS,
} from '../api/message';
import MessageChannelTab from '../components/message-channel-tab.vue';
import MessageLogTab from '../components/message-log-tab.vue';
import MessageSendDrawer from '../components/message-send-drawer.vue';
import MessageTemplateTab from '../components/message-template-tab.vue';

/**
 * VBen 多通道消息中心控制台主视图（三 Tab 懒加载工作台）。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'ExtMessage' });

type MessageTabKey = 'channels' | 'logs' | 'templates';

const { hasAccessByCodes } = useAccess();

const canViewConfig = computed(() => hasAccessByCodes([MESSAGE_PERMS.LIST]));
const canViewLogs = computed(() => hasAccessByCodes([MESSAGE_PERMS.LOG]));

const availableTabs = computed<MessageTabKey[]>(() => {
  const keys: MessageTabKey[] = [];
  if (canViewConfig.value) {
    keys.push('channels', 'templates');
  }
  if (canViewLogs.value) {
    keys.push('logs');
  }
  return keys;
});

const activeTab = ref<MessageTabKey>('channels');
const mountedTabs = ref<Record<MessageTabKey, boolean>>({
  channels: false,
  logs: false,
  templates: false,
});

const channelOptions = ref<MessageChannelOptionVO[]>([]);
const channelOptionsLoaded = ref(false);
const templateOptions = ref<MessageTemplateOptionVO[]>([]);
const templateOptionsLoaded = ref(false);
const logBatchIdFilter = ref('');
const logTabRef = ref<InstanceType<typeof MessageLogTab> | null>(null);

const [SendDrawer, sendDrawerApi] = useVbenDrawer({
  connectedComponent: MessageSendDrawer,
});

async function loadChannelOptions(force = false): Promise<void> {
  if (!canViewConfig.value || (channelOptionsLoaded.value && !force)) {
    return;
  }
  try {
    channelOptions.value = await getMessageChannelOptionsApi();
    channelOptionsLoaded.value = true;
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '加载启用态消息渠道选项失败'),
    );
  }
}

async function loadTemplateOptions(force = false): Promise<void> {
  if (templateOptionsLoaded.value && !force) {
    return;
  }
  try {
    templateOptions.value = await getMessageTemplateOptionsApi();
    templateOptionsLoaded.value = true;
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '加载启用态消息模板选项失败'),
    );
  }
}

function handleChannelsChanged(): void {
  channelOptionsLoaded.value = false;
  if (mountedTabs.value.templates) {
    void loadChannelOptions(true);
  }
}

function handleTemplatesChanged(): void {
  templateOptionsLoaded.value = false;
}

function handleOpenSendDrawer(templateId?: string): void {
  void loadChannelOptions();
  void loadTemplateOptions();
  sendDrawerApi.setData(templateId ? { templateId } : {}).open();
}

function handleMessageSent(): void {
  if (mountedTabs.value.logs) {
    void logTabRef.value?.refresh();
  }
}

function handleViewLogs(batchId: string): void {
  if (!canViewLogs.value) {
    return;
  }
  logBatchIdFilter.value = batchId;
  activeTab.value = 'logs';
  mountedTabs.value.logs = true;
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
    if (tab === 'templates') {
      void loadChannelOptions();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Page auto-content-height>
    <div
      v-if="availableTabs.length > 0"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="message-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs
          v-model:active-key="activeTab"
          class="ext-message-tabs"
          data-testid="message-tabs"
        >
          <TabPane v-if="canViewConfig" key="channels">
            <template #tab>
              <span data-testid="message-tab-channels">发送渠道</span>
            </template>
          </TabPane>

          <TabPane v-if="canViewConfig" key="templates">
            <template #tab>
              <span data-testid="message-tab-templates">消息模板</span>
            </template>
          </TabPane>

          <TabPane v-if="canViewLogs" key="logs">
            <template #tab>
              <span data-testid="message-tab-logs">发送台账</span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canViewConfig && mountedTabs.channels"
          v-show="activeTab === 'channels'"
          class="h-full"
        >
          <MessageChannelTab @changed="handleChannelsChanged" />
        </div>

        <div
          v-if="canViewConfig && mountedTabs.templates"
          v-show="activeTab === 'templates'"
          class="h-full"
        >
          <MessageTemplateTab
            :channel-options="channelOptions"
            @changed="handleTemplatesChanged"
            @send-template="handleOpenSendDrawer"
          />
        </div>

        <div
          v-if="canViewLogs && mountedTabs.logs"
          v-show="activeTab === 'logs'"
          class="h-full"
        >
          <MessageLogTab
            ref="logTabRef"
            :initial-batch-id="logBatchIdFilter"
            @open-send="handleOpenSendDrawer"
          />
        </div>
      </div>

      <SendDrawer
        :channel-options="channelOptions"
        :template-options="templateOptions"
        @sent="handleMessageSent"
        @view-logs="handleViewLogs"
      />
    </div>

    <div
      v-else
      class="bg-card text-muted-foreground flex h-full items-center justify-center rounded-md p-8 text-sm"
      data-testid="message-no-access"
    >
      当前账号暂无消息中心访问权限（需配置列表或日志查看权限）。
    </div>
  </Page>
</template>

<style scoped>
.ext-message-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-message-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-message-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
