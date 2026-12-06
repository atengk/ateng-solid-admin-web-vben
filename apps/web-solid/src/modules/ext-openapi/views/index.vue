<script setup lang="ts">
import type { SameOriginFetchWindow } from '../iframe-auth-bridge';

import { computed, ref } from 'vue';

import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';
import { useAccessStore } from '@vben/stores';

import { Alert, Button, Switch, Tag } from 'antdv-next';

import { DEFAULT_TENANT_ID } from '#/api';
import { useTenantStore } from '#/store';

import { installSameOriginFetchInterceptor } from '../iframe-auth-bridge';

/**
 * 同源 Swagger UI 内嵌文档页签。
 *
 * @author Ateng
 * @since 2026-12-06
 */

defineOptions({
  name: 'ExtOpenApiDocs',
});

const SWAGGER_UI_PATH = '/swagger-ui/index.html';

const accessStore = useAccessStore();
const tenantStore = useTenantStore();

const iframeRef = ref<HTMLIFrameElement | null>(null);
const followSession = ref<boolean>(true);
const bridgeUnavailable = ref<boolean>(false);

const activeTenantLabel = computed(() => {
  const id = tenantStore.activeTenantId?.trim() || DEFAULT_TENANT_ID;
  const name = tenantStore.activeTenantName?.trim();
  return name ? `${id} (${name})` : id;
});

const hasAccessToken = computed(() => Boolean(accessStore.accessToken?.trim()));

function attachAuthBridge() {
  try {
    const contentWindow = iframeRef.value?.contentWindow as
      | null
      | SameOriginFetchWindow
      | undefined;
    const attached = installSameOriginFetchInterceptor(contentWindow, {
      followCurrentSession: () => followSession.value,
      getAccessToken: () => accessStore.accessToken,
      getActiveTenantId: () => tenantStore.activeTenantId,
    });
    bridgeUnavailable.value = !attached;
  } catch {
    bridgeUnavailable.value = true;
  }
}

function handleToggleFollowSession(checked: unknown) {
  followSession.value = Boolean(checked);
}

function handleReloadIframe() {
  bridgeUnavailable.value = false;
  const iframe = iframeRef.value;
  if (!iframe) {
    return;
  }
  try {
    iframe.contentWindow?.location.reload();
  } catch {
    iframe.src = SWAGGER_UI_PATH;
  }
}

function handleOpenNewTab() {
  window.open(SWAGGER_UI_PATH, '_blank', 'noopener,noreferrer');
}
</script>

<template>
  <div class="flex h-full min-h-[640px] flex-col gap-3 p-4">
    <div
      class="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5"
    >
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="text-sm font-semibold">
          {{ $t('extOpenapi.page.title') }}
        </span>
        <Tag color="processing" data-testid="openapi-tenant-badge">
          {{ $t('extOpenapi.page.tenantLabel') }}: {{ activeTenantLabel }}
        </Tag>
        <Tag
          :color="hasAccessToken ? 'success' : 'warning'"
          data-testid="openapi-auth-badge"
        >
          {{
            hasAccessToken
              ? $t('extOpenapi.page.tokenReady')
              : $t('extOpenapi.page.tokenMissing')
          }}
        </Tag>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <label class="flex items-center gap-2 text-xs">
          <span class="text-muted-foreground">
            {{ $t('extOpenapi.page.followSession') }}
          </span>
          <Switch
            :checked="followSession"
            data-testid="openapi-follow-session-switch"
            size="small"
            @update:checked="handleToggleFollowSession"
          />
        </label>

        <Button
          data-testid="openapi-refresh-btn"
          size="small"
          @click="handleReloadIframe"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:refresh" />
          </template>
          {{ $t('extOpenapi.page.refresh') }}
        </Button>

        <Button
          data-testid="openapi-new-tab-btn"
          size="small"
          type="link"
          @click="handleOpenNewTab"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="ep:top-right" />
          </template>
          {{ $t('extOpenapi.page.openNewTab') }}
        </Button>
      </div>
    </div>

    <Alert
      v-if="bridgeUnavailable"
      data-testid="openapi-bridge-warning"
      :message="$t('extOpenapi.page.iframeUnavailable')"
      show-icon
      type="warning"
    />

    <Alert
      v-else-if="!followSession"
      data-testid="openapi-manual-auth-hint"
      :message="$t('extOpenapi.page.followSessionOff')"
      show-icon
      type="info"
    />

    <iframe
      ref="iframeRef"
      class="border-border w-full flex-1 rounded-lg border bg-white"
      data-testid="openapi-swagger-iframe"
      :src="SWAGGER_UI_PATH"
      :title="$t('extOpenapi.page.title')"
      @load="attachAuthBridge"
    ></iframe>
  </div>
</template>
