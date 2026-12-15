<script lang="ts" setup>
import type { SsoClientVO, SsoJwkOverviewVO } from '../api/sso-server';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon, RotateCw } from '@vben/icons';

import { Alert, Button, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { getSsoJwkOverviewApi } from '../api/sso-server';
import {
  buildClientIntegrationSnippet,
  buildJwksDocument,
  copyPlainText,
  SSO_DISCOVERY_ENDPOINT_META,
} from '../sso-server-helper';

/**
 * 客户端 OIDC 接入摘要与只读 Discovery / JWKS 展示弹窗（720px）：
 * 展示标准端点、客户端接入参考配置 JSON 与公开 JWKS，严禁内嵌任何交互式 PKCE 调试器或私钥数据。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface SsoClientIntegrationModalData {
  client?: null | SsoClientVO;
}

defineOptions({ name: 'SsoClientIntegrationModal' });

const selectedClient = ref<null | SsoClientVO>(null);
const loading = ref<boolean>(false);
const errorMessage = ref<string>('');
const overview = ref<null | SsoJwkOverviewVO>(null);
let openSeq = 0;

const endpointItems = computed(() => {
  const endpoints = overview.value?.endpoints ?? {};
  return SSO_DISCOVERY_ENDPOINT_META.map((meta) => ({
    ...meta,
    url: endpoints[meta.key] || '',
  })).filter((item) => Boolean(item.url));
});

const clientSnippetJson = computed<string>(() => {
  if (!selectedClient.value) {
    return '';
  }
  return JSON.stringify(
    buildClientIntegrationSnippet(selectedClient.value, overview.value),
    null,
    2,
  );
});

const jwksDocumentJson = computed<string>(() =>
  JSON.stringify(buildJwksDocument(overview.value?.publicJwks ?? []), null, 2),
);

function resetState(): void {
  openSeq += 1;
  selectedClient.value = null;
  loading.value = false;
  errorMessage.value = '';
  overview.value = null;
}

async function loadOverview(): Promise<void> {
  const currentSeq = openSeq;
  loading.value = true;
  errorMessage.value = '';
  try {
    const res = await getSsoJwkOverviewApi();
    if (currentSeq === openSeq) {
      overview.value = res;
    }
  } catch (error) {
    if (currentSeq === openSeq) {
      errorMessage.value = resolveContextualErrorMessage(
        error,
        '获取 Discovery 与 JWKS 公钥摘要失败，请稍后重试',
      );
    }
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

const [Modal, modalApi] = useVbenModal<SsoClientIntegrationModalData>({
  cancelText: '关闭',
  class: 'w-[720px]',
  destroyOnClose: true,
  fullscreenButton: false,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = modalApi.getData();
    resetState();
    selectedClient.value = data?.client ?? null;
    modalApi.setState({
      title: selectedClient.value
        ? `OIDC 接入参数 · ${selectedClient.value.clientName}`
        : 'OIDC Discovery 与公开 JWKS',
    });
    void loadOverview();
  },
  showConfirmButton: false,
  title: 'OIDC Discovery 与公开 JWKS',
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-4" data-testid="sso-integration-dialog">
      <Alert
        v-if="errorMessage"
        show-icon
        :title="errorMessage"
        type="error"
        variant="outlined"
      >
        <template #action>
          <Button size="small" variant="outlined" @click="loadOverview">
            <template #icon>
              <RotateCw class="size-3.5" />
            </template>
            重试
          </Button>
        </template>
      </Alert>

      <Skeleton v-if="loading && !overview" active :paragraph="{ rows: 6 }" />

      <template v-else-if="overview">
        <Alert
          show-icon
          title="标准 OIDC 1.0 Core 接入说明：ID Token 固定采用 RS256 签名；请优先通过 Discovery 地址自动发现端点，并定期拉取 JWKS 缓存公钥验签。"
          type="info"
          variant="outlined"
        />

        <!-- 标准端点只读列表 -->
        <section class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-foreground text-[13px] font-medium">
              标准 OAuth 2.0 / OIDC 端点
            </span>
            <span
              v-if="overview.issuer"
              class="text-muted-foreground font-mono text-xs"
            >
              Issuer: {{ overview.issuer }}
            </span>
          </div>

          <div class="flex flex-col gap-1.5">
            <div
              v-for="item in endpointItems"
              :key="item.key"
              class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs"
            >
              <div class="flex min-w-0 flex-1 items-center gap-2">
                <Tag class="shrink-0 font-mono" color="default">
                  {{ item.method }}
                </Tag>
                <span class="text-foreground shrink-0 font-medium">{{
                  item.label
                }}</span>
                <code
                  class="text-muted-foreground min-w-0 flex-1 truncate font-mono"
                >
                  {{ item.url }}
                </code>
              </div>
              <Button
                :aria-label="`复制 ${item.label}`"
                size="small"
                type="link"
                @click="copyPlainText(item.url, `已复制 ${item.label}`)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制
              </Button>
            </div>
          </div>
        </section>

        <!-- 当前客户端接入配置 JSON 片段 -->
        <section
          v-if="clientSnippetJson"
          class="flex flex-col gap-2"
          data-testid="sso-integration-client-code"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-foreground text-[13px] font-medium">
              客户端接入参考配置（不含密钥明文）
            </span>
            <Button
              size="small"
              variant="outlined"
              @click="copyPlainText(clientSnippetJson, '已复制客户端接入配置')"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
              复制 JSON
            </Button>
          </div>
          <pre
            class="border-border bg-muted/40 text-foreground m-0 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs leading-relaxed"
            >{{ clientSnippetJson }}</pre>
        </section>

        <!-- 公开 JWKS JSON -->
        <section
          class="flex flex-col gap-2"
          data-testid="sso-integration-jwks-code"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-foreground text-[13px] font-medium">
              公开 JWKS 验签密钥集 (/.well-known/jwks.json)
            </span>
            <Button
              size="small"
              variant="outlined"
              @click="copyPlainText(jwksDocumentJson, '已复制公开 JWKS JSON')"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
              复制 JWKS
            </Button>
          </div>
          <pre
            class="border-border bg-muted/40 text-foreground m-0 max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs leading-relaxed"
            >{{ jwksDocumentJson }}</pre>
        </section>
      </template>
    </div>
  </Modal>
</template>
