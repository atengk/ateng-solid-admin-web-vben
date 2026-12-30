<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { TabPane, Tabs } from 'antdv-next';

import { $t } from '#/locales';

import ExtFileLedgerTab from '../components/ext-file-ledger-tab.vue';
import ExtFileShareTab from '../components/ext-file-share-tab.vue';
import { FILE_PERMS } from '../file-helper';

/**
 * 文件与附件管理 VBen 双 Tab 控制台（动态路由 `ext/file/index`）：
 * - Tab 1「文件台账」：支持来源筛选、安全预览、受权下载、创建外链与批量删除；
 * - Tab 2「外链分享」（仅持有 `ext:file:share:manage` 时可见）：全租户外链保护态监控、复制与撤销。
 *
 * @author Ateng
 * @since 2026-12-04
 */
defineOptions({ name: 'ExtFileIndex' });

type ExtFileTabKey = 'ledger' | 'shares';

const { hasAccessByCodes } = useAccess();

const canViewLedger = computed(() => hasAccessByCodes([FILE_PERMS.LIST]));
const canManageShare = computed(() =>
  hasAccessByCodes([FILE_PERMS.SHARE_MANAGE]),
);

const availableTabs = computed<ExtFileTabKey[]>(() => {
  const tabs: ExtFileTabKey[] = [];
  if (canViewLedger.value) {
    tabs.push('ledger');
  }
  if (canManageShare.value) {
    tabs.push('shares');
  }
  return tabs;
});

const activeTab = ref<ExtFileTabKey>('ledger');
const mountedTabs = ref<Record<ExtFileTabKey, boolean>>({
  ledger: false,
  shares: false,
});
const shareTabRef = ref<InstanceType<typeof ExtFileShareTab> | null>(null);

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

async function handleShareCreated(): Promise<void> {
  if (mountedTabs.value.shares && shareTabRef.value) {
    await shareTabRef.value.refresh();
  }
}
</script>

<template>
  <Page auto-content-height>
    <div
      v-if="availableTabs.length > 0"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="ext-file-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs
          v-model:active-key="activeTab"
          class="ext-file-tabs"
          data-testid="ext-file-tabs"
        >
          <TabPane v-if="canViewLedger" key="ledger">
            <template #tab>
              <span data-testid="ext-file-tab-ledger">
                {{ $t('extFile.tabs.ledger') }}
              </span>
            </template>
          </TabPane>

          <TabPane v-if="canManageShare" key="shares">
            <template #tab>
              <span data-testid="ext-file-tab-shares">
                {{ $t('extFile.tabs.shares') }}
              </span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canViewLedger && mountedTabs.ledger"
          v-show="activeTab === 'ledger'"
          class="h-full"
        >
          <ExtFileLedgerTab @share-created="handleShareCreated" />
        </div>

        <div
          v-if="canManageShare && mountedTabs.shares"
          v-show="activeTab === 'shares'"
          class="h-full"
        >
          <ExtFileShareTab ref="shareTabRef" />
        </div>
      </div>
    </div>

    <div
      v-else
      class="bg-card text-muted-foreground flex h-full items-center justify-center rounded-md p-8 text-sm"
      data-testid="ext-file-no-access"
    >
      当前账号暂无文件管理访问权限。
    </div>
  </Page>
</template>

<style scoped>
.ext-file-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-file-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-file-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
