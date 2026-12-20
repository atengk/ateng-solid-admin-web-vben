<script lang="ts" setup>
import type { I18nLanguageVO, I18nMissingSummaryVO } from '../api/i18n';

import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Badge, Button, Empty, message, TabPane, Tabs, Tag } from 'antdv-next';

import { DEFAULT_TENANT_ID } from '#/api';
import { refreshAccessAndRoutes } from '#/router/access';
import { useAuthStore, useTenantStore } from '#/store';
import { clearDictCache } from '#/utils';

import {
  getPublicI18nLanguagesApi,
  listI18nLanguagesApi,
  refreshI18nCacheApi,
} from '../api/i18n';
import I18nLanguageTab from '../components/i18n-language-tab.vue';
import I18nMessageTab from '../components/i18n-message-tab.vue';
import { useI18nRuntime } from '../composables/use-i18n-runtime';
import {
  I18N_PERMS,
  resolveUnhandledI18nErrorMessage,
  translateI18n,
} from '../i18n-helper';

/**
 * 动态多语言治理单页双 Tab 主控视图（`ext/i18n/index` · 菜单 64000）：
 * 承载 Tab 1「语种管理」与 Tab 2「词条管理」，支持权限门控、缺失计数徽标联动与 L2 缓存手动刷新广播。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtI18n' });

type I18nTabKey = 'languages' | 'messages';

const router = useRouter();
const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();
const { refreshPublicLanguages, reloadActiveBundleAfterMutation } =
  useI18nRuntime();

const canListLanguages = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.LANG_LIST]),
);
const canListMessages = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_LIST]),
);
const canRefreshCache = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.CACHE_REFRESH]),
);

const availableTabs = computed<I18nTabKey[]>(() => {
  const tabs: I18nTabKey[] = [];
  if (canListLanguages.value) {
    tabs.push('languages');
  }
  if (canListMessages.value) {
    tabs.push('messages');
  }
  return tabs;
});

const activeTab = ref<I18nTabKey>('languages');
const mountedTabs = ref<Record<I18nTabKey, boolean>>({
  languages: false,
  messages: false,
});

const languages = ref<I18nLanguageVO[]>([]);
const languagesLoading = ref<boolean>(false);
const languagesReady = ref<boolean>(false);
const refreshingCache = ref<boolean>(false);
const missingSummary = ref<I18nMissingSummaryVO | null>(null);
const messageTabRef = ref<InstanceType<typeof I18nMessageTab> | null>(null);

const isPlatformWriteScope = computed<boolean>(
  () =>
    tenantStore.activeTenantId === DEFAULT_TENANT_ID &&
    !tenantStore.isObservingTenant,
);

const missingCount = computed<number>(
  () => missingSummary.value?.totalMissing ?? 0,
);

watch(
  availableTabs,
  (tabs) => {
    const first = tabs[0];
    if (!first) {
      return;
    }
    if (!tabs.includes(activeTab.value)) {
      activeTab.value = first;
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

async function loadLanguages(): Promise<void> {
  if (!canListLanguages.value && !canListMessages.value) {
    languagesReady.value = true;
    return;
  }
  languagesLoading.value = true;
  try {
    if (canListLanguages.value) {
      languages.value = await listI18nLanguagesApi();
    } else {
      const publicRes = await getPublicI18nLanguagesApi();
      languages.value = publicRes.languages;
    }
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '加载语种列表失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    languagesLoading.value = false;
    languagesReady.value = true;
  }
}

async function handleLanguagesChanged(): Promise<void> {
  await loadLanguages();
  await messageTabRef.value?.refresh();
}

async function handleRefreshCache(): Promise<void> {
  if (refreshingCache.value) {
    return;
  }
  refreshingCache.value = true;
  try {
    const result = await refreshI18nCacheApi();
    clearDictCache();
    await Promise.allSettled([
      refreshPublicLanguages(),
      reloadActiveBundleAfterMutation(),
      authStore.isAuthenticated && authStore.isInitialized
        ? refreshAccessAndRoutes(router)
        : Promise.resolve(),
    ]);
    message.success(
      `已刷新 ${result.refreshedLanguages} 个语种共 ${result.refreshedBuckets} 个缓存桶并广播集群失效`,
    );
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '刷新多语言缓存失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    refreshingCache.value = false;
  }
}

function handleMissingSummaryChange(
  summary: I18nMissingSummaryVO | null,
): void {
  missingSummary.value = summary;
}

onMounted(() => {
  void loadLanguages();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="i18n-page"
    >
      <header
        class="bg-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3"
      >
        <div class="flex flex-col gap-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="m-0 text-base font-semibold text-foreground">
              {{ translateI18n('ui.i18n.page.title', '多语言管理') }}
            </h1>
            <Tag :color="isPlatformWriteScope ? 'processing' : 'warning'">
              {{
                isPlatformWriteScope
                  ? translateI18n(
                      'ui.i18n.page.platformScope',
                      '平台基线维护视角',
                    )
                  : translateI18n(
                      'ui.i18n.page.tenantScope',
                      '租户覆写合并视角',
                    )
              }}
            </Tag>
          </div>
          <p class="m-0 text-xs text-muted-foreground">
            {{
              translateI18n(
                'ui.i18n.page.subtitle',
                '统一治理全局 BCP-47 语种、平台基线词条与租户个性覆写，支持原子级 JSON/Excel 导入导出与即时缓存广播。',
              )
            }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="canRefreshCache"
            data-testid="i18n-cache-refresh-btn"
            html-type="button"
            :loading="refreshingCache"
            size="small"
            type="primary"
            @click="handleRefreshCache"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:refresh" />
            </template>
            {{ translateI18n('ui.i18n.msg.refreshCache', '刷新缓存') }}
          </Button>
        </div>
      </header>

      <template v-if="availableTabs.length > 0">
        <div class="bg-card shrink-0 rounded-md px-4 pt-1">
          <Tabs
            v-model:active-key="activeTab"
            class="ext-i18n-tabs"
            data-testid="i18n-tabs"
          >
            <TabPane v-if="canListLanguages" key="languages">
              <template #tab>
                <span data-testid="i18n-tab-languages">
                  {{ translateI18n('ui.i18n.tab.languages', '语种管理') }}
                </span>
              </template>
            </TabPane>

            <TabPane v-if="canListMessages" key="messages">
              <template #tab>
                <span
                  class="inline-flex items-center gap-1.5"
                  data-testid="i18n-tab-messages"
                >
                  <span>{{
                    translateI18n('ui.i18n.tab.messages', '词条管理')
                  }}</span>
                  <Badge
                    v-if="missingCount > 0"
                    class="tabular-nums"
                    :count="missingCount"
                    :overflow-count="999"
                    size="small"
                  />
                </span>
              </template>
            </TabPane>
          </Tabs>
        </div>

        <div class="min-h-0 flex-1 overflow-hidden">
          <div
            v-if="canListLanguages && mountedTabs.languages"
            v-show="activeTab === 'languages'"
            class="h-full"
          >
            <I18nLanguageTab
              :languages="languages"
              :loading="languagesLoading"
              @languages-changed="handleLanguagesChanged"
              @refresh="loadLanguages"
            />
          </div>

          <div
            v-if="canListMessages && mountedTabs.messages"
            v-show="activeTab === 'messages'"
            class="h-full"
          >
            <I18nMessageTab
              ref="messageTabRef"
              :languages="languages"
              :languages-ready="languagesReady"
              @missing-summary-change="handleMissingSummaryChange"
            />
          </div>
        </div>
      </template>

      <div
        v-else
        class="bg-card flex flex-1 items-center justify-center rounded-md p-8"
      >
        <Empty
          :description="
            translateI18n(
              'ui.i18n.page.noPermission',
              '当前账号暂无多语言管理访问权限',
            )
          "
        />
      </div>
    </div>
  </Page>
</template>

<style scoped>
.ext-i18n-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-i18n-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-i18n-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
