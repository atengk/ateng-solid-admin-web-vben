<script lang="ts" setup>
import type { ScreenRuntimeMode, ScreenRuntimeVO } from '../api/types';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { useEventListener } from '@vueuse/core';
import { Button, Result, Skeleton } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { ACTIVE_TENANT_STORAGE_KEY, useTenantStore } from '#/store';

import {
  getScreenRuntimeApi,
  getScreenSnapshotApi,
  issueAdminScreenWsTicketApi,
} from '../api/screen-admin';
import ScreenRuntimeStage from '../components/screen-runtime-stage.vue';
import { useScreenLiveStream } from '../composables/use-screen-live-stream';
import {
  computeScreenPollIntervalMs,
  extractErrorCode,
  normalizeScreenSchema,
  resolveScreenUnavailableMessage,
} from '../screen-helper';

/**
 * VBen 管理端大屏零 gridstack 全屏只读实时运行态视图（脱壳无布局路由 `/ext/screen/view/:id`）：
 * 支持 `published` 与 `?mode=draft` 预览视角，首帧批量快照秒开并自动协商 WS 或可见性降级轮询；
 * 超管切换工作租户时立即停止实时流并自动回跳管理列表。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ExtScreenViewer' });

const route = useRoute();
const router = useRouter();
const tenantStore = useTenantStore();
const liveStream = useScreenLiveStream();

const loading = ref<boolean>(true);
const runtimeInfo = ref<null | ScreenRuntimeVO>(null);
const fatalErrorMessage = ref<string>('');

const screenId = computed<string>(() => String(route.params.id ?? '').trim());
const runtimeMode = computed<ScreenRuntimeMode>(() =>
  route.query.mode === 'draft' ? 'draft' : 'published',
);

const normalizedSchema = computed(() =>
  normalizeScreenSchema(runtimeInfo.value?.schema),
);

const isUnavailable = computed(
  () =>
    Boolean(fatalErrorMessage.value) ||
    liveStream.connectionState.value === 'unavailable',
);

const unavailableDescription = computed(
  () =>
    liveStream.unavailableMessage.value ||
    fatalErrorMessage.value ||
    '当前大屏已下线或暂不可访问',
);

async function loadAndConnect(): Promise<void> {
  if (!screenId.value) {
    fatalErrorMessage.value = '缺少有效的大屏主键参数';
    loading.value = false;
    return;
  }
  loading.value = true;
  fatalErrorMessage.value = '';
  try {
    const info = await getScreenRuntimeApi(screenId.value, runtimeMode.value);
    runtimeInfo.value = info;
    const cleanSchema = normalizeScreenSchema(info.schema);
    await liveStream.start({
      fetchSnapshot: () =>
        getScreenSnapshotApi(screenId.value, runtimeMode.value),
      groupId: info.groupId,
      issueWsTicket: () =>
        issueAdminScreenWsTicketApi({
          mode: runtimeMode.value,
          screenId: screenId.value,
        }),
      onPublished: () => loadAndConnect(),
      pollIntervalMs: computeScreenPollIntervalMs(cleanSchema),
      realtimeEnabled: info.realtimeEnabled,
      wsPath: info.wsPath || '/admin/ext/screen/ws',
    });
  } catch (error) {
    const code = extractErrorCode(error);
    fatalErrorMessage.value = resolveScreenUnavailableMessage(
      code,
      resolveContextualErrorMessage(error, '加载大屏运行态失败'),
    );
  } finally {
    loading.value = false;
  }
}

watch(
  () => tenantStore.activeTenantId,
  (nextTenant, prevTenant) => {
    if (prevTenant && nextTenant !== prevTenant) {
      liveStream.stop();
      void router.replace('/ext/screen');
    }
  },
);

if (typeof window !== 'undefined') {
  useEventListener(window, 'storage', (event: Event) => {
    const storageEvent = event as StorageEvent;
    if (storageEvent.key !== ACTIVE_TENANT_STORAGE_KEY) {
      return;
    }
    const nextTenant = storageEvent.newValue?.trim() || '0';
    if (nextTenant !== tenantStore.activeTenantId) {
      tenantStore.activeTenantId = nextTenant;
    }
  });
}

onMounted(() => {
  void loadAndConnect();
});
</script>

<template>
  <div
    v-if="loading && !runtimeInfo"
    class="flex h-screen w-screen items-center justify-center bg-[#070b14] p-8"
  >
    <div class="w-full max-w-xl">
      <Skeleton active :paragraph="{ rows: 6 }" />
    </div>
  </div>

  <div
    v-else-if="isUnavailable"
    class="flex h-screen w-screen items-center justify-center bg-[#070b14] p-6 text-slate-100"
    data-testid="screen-share-unavailable-state"
  >
    <div
      class="w-full max-w-md rounded-xl border border-slate-700/60 bg-slate-900/90 p-6 text-center"
    >
      <Result
        status="warning"
        :sub-title="unavailableDescription"
        title="大屏运行态已停止"
      >
        <template #extra>
          <Button type="primary" @click="router.push('/ext/screen')">
            返回大屏管理
          </Button>
        </template>
      </Result>
    </div>
  </div>

  <ScreenRuntimeStage
    v-else-if="runtimeInfo"
    :connection-state="liveStream.connectionState.value"
    :last-updated-at="liveStream.lastUpdatedAt.value"
    :metrics-map="liveStream.metricsByWidgetKey.value"
    :mode-badge="runtimeMode === 'draft' ? '草稿实时预览' : '运行态'"
    :schema="normalizedSchema"
    :screen-name="runtimeInfo.screenName"
    :snapshot-loading="!liveStream.snapshotLoaded.value"
    @refresh="liveStream.refreshSnapshot"
  >
    <template #actions>
      <Button size="small" @click="router.push('/ext/screen')">
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:arrow-left" />
        </template>
        返回
      </Button>
    </template>
  </ScreenRuntimeStage>
</template>
