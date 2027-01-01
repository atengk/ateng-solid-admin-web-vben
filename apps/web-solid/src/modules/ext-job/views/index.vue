<script setup lang="ts">
import type { ExtJobMetaVO } from '../api/job';
import type {
  JobEmbedBridgeHandle,
  JobEmbedCapabilities,
} from '../embed-sdk-loader';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';

import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';
import { preferences, usePreferences } from '@vben/preferences';
import { useAccessStore } from '@vben/stores';

import { Alert, Button, Spin, Tag } from 'antdv-next';

import { useTenantStore } from '#/store';

import { getExtJobMetaApi } from '../api/job';
import { loadJobEmbedSdk } from '../embed-sdk-loader';

/**
 * 分布式任务调度中心 VBen 同源嵌入主视图：
 * 1. 拉取 GET /admin/ext/job/meta 获取同源控制台入口、自定义认证/租户请求头及本节点 Worker 状态；
 * 2. 同源按需加载官方 embed-sdk.js（window.AtengJobEmbed）并建立 9 消息免登桥接；
 * 3. 实时联动 VBen 明暗主题、主色、访问令牌与多租户观察视角，卸载时完整销毁桥接会话。
 *
 * @author Ateng
 * @since 2027-01-01
 */

defineOptions({
  name: 'ExtJobConsole',
});

const { isDark } = usePreferences();
const accessStore = useAccessStore();
const tenantStore = useTenantStore();

const loading = ref<boolean>(true);
const errorMessage = ref<string>('');
const meta = ref<ExtJobMetaVO | null>(null);
const consoleReady = ref<boolean>(false);
const capabilities = ref<JobEmbedCapabilities | null>(null);
const consoleContainerRef = ref<HTMLDivElement | null>(null);

let bridgeHandle: JobEmbedBridgeHandle | null = null;
let loadSeq = 0;

function resolveHostPrimaryColor(): string | undefined {
  const raw = preferences.theme.colorPrimary?.trim();
  return raw || undefined;
}

function resolveEffectiveJobTenant(currentMeta: ExtJobMetaVO): string {
  if (!currentMeta.multiTenantEnabled || !currentMeta.canSwitchTenant) {
    return currentMeta.initialTenantScope;
  }
  return tenantStore.activeTenantId?.trim() || currentMeta.initialTenantScope;
}

const activeJobTenantLabel = computed<string>(() => {
  if (!meta.value) {
    return '--';
  }
  const scope = resolveEffectiveJobTenant(meta.value);
  if (!meta.value.multiTenantEnabled) {
    return `${scope} (${$t('extJob.page.singleTenant')})`;
  }
  return scope === '0' ? `0 (${$t('extJob.page.platformScope')})` : scope;
});

const isEmbeddedMode = computed<boolean>(() => meta.value?.mode === 'embedded');

const modeBadgeText = computed<string>(() =>
  isEmbeddedMode.value
    ? $t('extJob.page.modeEmbedded')
    : $t('extJob.page.modeRemote'),
);

const workerStatusColor = computed<'default' | 'success' | 'warning'>(() => {
  if (!meta.value?.workerEnabled && !isEmbeddedMode.value) {
    return 'default';
  }
  return meta.value?.workerRunning ? 'success' : 'warning';
});

const workerStatusText = computed<string>(() => {
  if (!meta.value) {
    return $t('extJob.page.workerUnknown');
  }
  if (isEmbeddedMode.value) {
    return meta.value.workerRunning
      ? $t('extJob.page.engineRunning')
      : $t('extJob.page.engineStopped');
  }
  if (!meta.value.workerEnabled) {
    return $t('extJob.page.workerProxyOnly');
  }
  return meta.value.workerRunning
    ? $t('extJob.page.workerOnline')
    : $t('extJob.page.workerOffline');
});

function destroyBridge(): void {
  if (bridgeHandle) {
    bridgeHandle.destroy();
    bridgeHandle = null;
  }
  consoleReady.value = false;
  capabilities.value = null;
}

function resolveAccessToken(): null | string {
  const token = accessStore.accessToken?.trim() || '';
  return token.length > 0 ? token : null;
}

async function mountConsole(
  currentMeta: ExtJobMetaVO,
  seq: number,
): Promise<void> {
  destroyBridge();
  const container = consoleContainerRef.value;
  if (!container || !currentMeta.upstreamConfigured) {
    return;
  }

  try {
    const sdk = await loadJobEmbedSdk(currentMeta.consoleUrl);
    if (seq !== loadSeq || !consoleContainerRef.value) {
      return;
    }
    bridgeHandle = sdk.mount({
      authHeaderName: currentMeta.authHeaderName,
      authHeaderPrefix: currentMeta.authHeaderPrefix,
      authMode: 'token',
      consoleUrl: currentMeta.consoleUrl,
      container: consoleContainerRef.value,
      density: 'compact',
      getAccessToken: () => resolveAccessToken(),
      onAuthRefreshError: () => {
        errorMessage.value = $t('extJob.page.authRefreshError');
      },
      onCapabilities: (caps) => {
        capabilities.value = caps;
      },
      onReady: () => {
        consoleReady.value = true;
      },
      primaryColor: resolveHostPrimaryColor(),
      sidebar: 'collapsed',
      syncHostQuery: 'jobPath',
      tenantHeaderName: currentMeta.tenantHeaderName,
      tenantId: resolveEffectiveJobTenant(currentMeta),
      theme: isDark.value ? 'dark' : 'light',
    });
  } catch (error) {
    if (seq !== loadSeq) {
      return;
    }
    errorMessage.value =
      error instanceof Error && error.message.trim()
        ? error.message
        : $t('extJob.page.mountFailed');
  }
}

async function loadMetaAndMount(): Promise<void> {
  const seq = ++loadSeq;
  loading.value = true;
  errorMessage.value = '';
  destroyBridge();

  try {
    const result = await getExtJobMetaApi();
    if (seq !== loadSeq) {
      return;
    }
    meta.value = result;
    loading.value = false;
    if (result.upstreamConfigured) {
      await nextTick();
      if (seq === loadSeq) {
        await mountConsole(result, seq);
      }
    }
  } catch (error) {
    if (seq !== loadSeq) {
      return;
    }
    meta.value = null;
    loading.value = false;
    errorMessage.value =
      error instanceof Error && error.message.trim()
        ? error.message
        : $t('extJob.page.loadMetaFailed');
  }
}

watch(
  [isDark, () => preferences.theme.colorPrimary],
  ([darkNow, primaryColor]) => {
    if (!bridgeHandle) {
      return;
    }
    bridgeHandle.setTheme({
      primaryColor: primaryColor?.trim() || undefined,
      theme: darkNow ? 'dark' : 'light',
    });
  },
);

watch(
  () => tenantStore.activeTenantId,
  (nextTenantId) => {
    if (
      !bridgeHandle ||
      !meta.value?.multiTenantEnabled ||
      !meta.value.canSwitchTenant
    ) {
      return;
    }
    const normalized = nextTenantId?.trim();
    if (normalized) {
      bridgeHandle.setTenant(normalized);
    }
  },
);

watch(
  () => accessStore.accessToken,
  (nextToken) => {
    const token = nextToken?.trim() || '';
    if (!bridgeHandle || !token) {
      return;
    }
    const tenantScope = meta.value
      ? resolveEffectiveJobTenant(meta.value)
      : undefined;
    bridgeHandle.setToken(token, undefined, tenantScope);
  },
);

onMounted(() => {
  void loadMetaAndMount();
});

onBeforeUnmount(() => {
  loadSeq += 1;
  destroyBridge();
});
</script>

<template>
  <div
    class="flex h-full min-h-[640px] flex-col gap-3 p-4"
    data-testid="ext-job-page"
  >
    <div
      class="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5"
      data-testid="ext-job-toolbar"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-sm font-semibold">
          {{ $t('extJob.page.title') }}
        </span>
        <Tag
          v-if="meta"
          :color="isEmbeddedMode ? 'blue' : 'default'"
          data-testid="ext-job-mode-badge"
        >
          {{ modeBadgeText }}
        </Tag>
        <Tag
          v-if="meta"
          color="processing"
          data-testid="ext-job-worker-group-badge"
        >
          {{ $t('extJob.page.workerGroupLabel') }}: {{ meta.workerGroup }}
        </Tag>
        <Tag
          v-if="meta"
          :color="workerStatusColor"
          data-testid="ext-job-worker-status-badge"
        >
          {{ workerStatusText }}
        </Tag>
        <Tag v-if="meta" data-testid="ext-job-tenant-scope-badge">
          {{ $t('extJob.page.tenantScopeLabel') }}: {{ activeJobTenantLabel }}
        </Tag>
        <Tag
          v-if="meta?.upstreamConfigured"
          :color="consoleReady ? 'success' : 'processing'"
          data-testid="ext-job-console-status-badge"
        >
          {{
            consoleReady
              ? $t('extJob.page.consoleReady')
              : $t('extJob.page.consoleConnecting')
          }}
        </Tag>
        <Tag
          v-if="capabilities?.logSearch"
          color="success"
          data-testid="ext-job-cap-log-search"
        >
          {{ $t('extJob.page.logSearchEnabled') }}
        </Tag>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          data-testid="ext-job-reload-btn"
          :loading="loading"
          size="small"
          @click="loadMetaAndMount"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:refresh" />
          </template>
          {{ $t('extJob.page.reload') }}
        </Button>
      </div>
    </div>

    <Alert
      v-if="errorMessage"
      data-testid="ext-job-error"
      :message="errorMessage"
      show-icon
      type="error"
    />

    <Alert
      v-else-if="!loading && meta && !meta.upstreamConfigured"
      data-testid="ext-job-unconfigured"
      :description="$t('extJob.page.unconfiguredDescription')"
      :message="$t('extJob.page.unconfiguredTitle')"
      show-icon
      type="warning"
    />

    <div
      v-if="loading"
      class="bg-card border-border flex flex-1 items-center justify-center rounded-lg border"
      data-testid="ext-job-loading"
    >
      <Spin :description="$t('extJob.page.loadingMeta')" />
    </div>

    <div
      v-show="!loading && !errorMessage && Boolean(meta?.upstreamConfigured)"
      ref="consoleContainerRef"
      class="border-border bg-card relative min-h-[540px] flex-1 overflow-hidden rounded-lg border"
      data-testid="ext-job-console-container"
    ></div>
  </div>
</template>
