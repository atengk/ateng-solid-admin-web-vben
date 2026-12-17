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
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-ai-quota-page"
    >
      <Tabs v-model:active-key="activeTab" class="flex h-full min-h-0 flex-col">
        <TabPane v-if="canListQuota" key="policies" tab="双层配额策略">
          <div class="h-full min-h-0 pt-1">
            <AiQuotaPolicyTab v-if="mountedTabs.policies" />
          </div>
        </TabPane>
        <TabPane v-if="canListAudit" key="audit" tab="只读调用审计">
          <div class="h-full min-h-0 pt-1">
            <AiAuditLogTab v-if="mountedTabs.audit" />
          </div>
        </TabPane>
      </Tabs>
    </section>
  </Page>
</template>
