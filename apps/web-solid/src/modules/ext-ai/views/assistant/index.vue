<script lang="ts" setup>
import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { TabPane, Tabs } from 'antdv-next';

import { useAuthStore } from '#/store';

import { AI_PERMS } from '../../ai-helper';
import AiAssistantTab from '../../components/ai-assistant-tab.vue';
import AiPromptTab from '../../components/ai-prompt-tab.vue';

/**
 * VBen 企业助手与版本化提示词管理双页签页面（ext/ai/assistant/index · 菜单 62300）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtAiAssistant' });

type TabKey = 'assistants' | 'prompts';

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const canListAssistants = computed(() =>
  hasAccessByCodes([AI_PERMS.ASSISTANT_LIST]),
);
const canListPrompts = computed(() => hasAccessByCodes([AI_PERMS.PROMPT_LIST]));
const extensionReady = computed(
  () =>
    authStore.hasExtension('ai') &&
    (canListAssistants.value || canListPrompts.value),
);

const activeTab = ref<TabKey>('assistants');
const mountedTabs = ref<Record<TabKey, boolean>>({
  assistants: false,
  prompts: false,
});

watch(
  [canListAssistants, canListPrompts],
  ([a, p]) => {
    if (a) {
      if (activeTab.value === 'prompts' && p) {
        return;
      }
      activeTab.value = 'assistants';
    } else if (p) {
      activeTab.value = 'prompts';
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
      data-testid="ext-ai-assistant-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs v-model:active-key="activeTab" class="ext-ai-tabs">
          <TabPane
            v-if="canListAssistants"
            key="assistants"
            tab="企业助手管理"
          />
          <TabPane v-if="canListPrompts" key="prompts" tab="版本化提示词库" />
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canListAssistants && mountedTabs.assistants"
          v-show="activeTab === 'assistants'"
          class="h-full"
        >
          <AiAssistantTab />
        </div>
        <div
          v-if="canListPrompts && mountedTabs.prompts"
          v-show="activeTab === 'prompts'"
          class="h-full"
        >
          <AiPromptTab />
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
