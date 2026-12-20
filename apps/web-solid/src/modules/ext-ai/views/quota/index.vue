<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { TabPane, Tabs } from 'antdv-next';

import { useAuthStore } from '#/store';

import { AI_PERMS } from '../../ai-helper';
import AiAuditLogTab from '../../components/ai-audit-log-tab.vue';
import AiQuotaPolicyTab from '../../components/ai-quota-policy-tab.vue';

/**
 * VBen 双层配额与只读调用审计双页签页面（ext/ai/quota/index · 菜单 62500）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtAiQuota' });

type TabKey = 'audit' | 'policies';

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const canListQuota = computed(() => hasAccessByCodes([AI_PERMS.QUOTA_LIST]));
const canListAudit = computed(() => hasAccessByCodes([AI_PERMS.AUDIT_LIST]));
const extensionReady = computed(
  () =>
    authStore.hasExtension('ai') && (canListQuota.value || canListAudit.value),
);

const activeTab = ref<TabKey>('policies');
const mountedTabs = ref<Record<TabKey, boolean>>({
  audit: false,
  policies: false,
});

watch(
  [canListQuota, canListAudit],
  ([q, a]) => {
    if (q) {
      if (activeTab.value === 'audit' && a) {
        return;
      }
      activeTab.value = 'policies';
    } else if (a) {
      activeTab.value = 'audit';
    }
  },
  { immediate: true },
);

watch(
  activeTab,
  (tab) => {
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="ext-ai-quota-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs v-model:active-key="activeTab" class="ext-ai-tabs">
          <TabPane v-if="canListQuota" key="policies" tab="双层配额策略" />
          <TabPane v-if="canListAudit" key="audit" tab="只读调用审计" />
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canListQuota && mountedTabs.policies"
          v-show="activeTab === 'policies'"
          class="h-full"
        >
          <AiQuotaPolicyTab />
        </div>
        <div
          v-if="canListAudit && mountedTabs.audit"
          v-show="activeTab === 'audit'"
          class="h-full"
        >
          <AiAuditLogTab />
        </div>
      </div>
    </section>
  </Page>
</template>

<style scoped>
.ext-ai-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-ai-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-ai-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
