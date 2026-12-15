<script lang="ts" setup>
import type { SsoJwkKeyItemVO, SsoJwkOverviewVO } from '../api/sso-server';

import { computed, onMounted, ref } from 'vue';

import { IconifyIcon, RotateCw } from '@vben/icons';

import {
  Alert,
  Button,
  message,
  Modal,
  Skeleton,
  Table,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  expireSsoJwkKeyApi,
  getSsoJwkOverviewApi,
  rotateSsoJwkKeyApi,
} from '../api/sso-server';
import {
  buildJwksDocument,
  copyPlainText,
  resolveJwkStatusMeta,
  SSO_DISCOVERY_ENDPOINT_META,
  SSO_SERVER_PERMS,
} from '../sso-server-helper';

/**
 * VBen 平台托管 RSA-2048 签名密钥与 Discovery 端点总览页签（Tab 3）：
 * 仅对平台默认租户视角持有 `61007`（`ext:sso-server:rotate-key`）的管理员开放，
 * 支持主密钥轮换、宽限态旧密钥提前退役，以及展示只读 Discovery 与公开 JWKS JSON。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'SsoKeyTab' });

const loading = ref<boolean>(false);
const errorMessage = ref<string>('');
const overview = ref<null | SsoJwkOverviewVO>(null);

const endpointItems = computed(() => {
  const endpoints = overview.value?.endpoints ?? {};
  return SSO_DISCOVERY_ENDPOINT_META.map((meta) => ({
    ...meta,
    url: endpoints[meta.key] || '',
  })).filter((item) => Boolean(item.url));
});

const jwksDocumentJson = computed<string>(() =>
  JSON.stringify(buildJwksDocument(overview.value?.publicJwks ?? []), null, 2),
);

const keyColumns = [
  {
    dataIndex: 'kid',
    key: 'kid',
    title: '密钥指纹 (kid)',
  },
  {
    align: 'center' as const,
    dataIndex: 'alg',
    key: 'alg',
    title: '算法与位数',
    width: 144,
  },
  {
    align: 'center' as const,
    dataIndex: 'status',
    key: 'status',
    title: '状态',
    width: 168,
  },
  {
    align: 'center' as const,
    dataIndex: 'activatedTime',
    key: 'activatedTime',
    title: '激活时间',
    width: 168,
  },
  {
    align: 'center' as const,
    dataIndex: 'expireTime',
    key: 'expireTime',
    title: '宽限到期时间',
    width: 168,
  },
  {
    align: 'center' as const,
    fixed: 'right' as const,
    key: 'actions',
    title: '操作',
    width: 112,
  },
];

function asKeyRow(record: unknown): SsoJwkKeyItemVO {
  return record as SsoJwkKeyItemVO;
}

async function loadOverview(): Promise<void> {
  loading.value = true;
  errorMessage.value = '';
  try {
    overview.value = await getSsoJwkOverviewApi();
  } catch (error) {
    errorMessage.value = resolveContextualErrorMessage(
      error,
      '获取签名密钥与端点总览失败，请稍后重试',
    );
  } finally {
    loading.value = false;
  }
}

function handleRotateKey(): void {
  Modal.confirm({
    cancelText: '取消',
    content:
      '确认立即生成新的 RSA-2048 主签名密钥吗？当前主密钥将转入宽限验签态（RETIRED_VERIFY_ONLY），并立即广播集群刷新 JWKS 缓存。',
    okText: '确认轮换主密钥',
    onOk: async () => {
      try {
        await rotateSsoJwkKeyApi();
        message.success('已签发并激活新的 RSA-2048 主签名密钥');
        await loadOverview();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '轮换主签名密钥失败，请稍后重试',
          ),
        );
      }
    },
    title: '轮换 RSA 主签名密钥确认',
  });
}

function handleExpireKey(row: SsoJwkKeyItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认立即将宽限密钥 ${row.kid} 置为过期退役态吗？退役后该密钥公钥将立即从 /.well-known/jwks.json 移出，使用该旧密钥签发的 ID Token 将无法继续通过验签。`,
    okButtonProps: { danger: true },
    okText: '确认提前退役',
    onOk: async () => {
      try {
        await expireSsoJwkKeyApi(row.id);
        message.success(`已提前退役旧签名密钥 ${row.kid}`);
        await loadOverview();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '提前退役密钥失败，请稍后重试'),
        );
      }
    },
    title: '提前退役旧签名密钥确认',
  });
}

onMounted(() => {
  void loadOverview();
});
</script>

<template>
  <div
    class="flex h-full flex-col gap-3 overflow-auto pb-2"
    data-testid="sso-key-tab"
  >
    <!-- 顶部操作栏 -->
    <div
      class="border-border bg-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
    >
      <div class="flex flex-col gap-0.5">
        <span class="text-foreground text-sm font-semibold">
          平台托管 RSA-2048 签名密钥
        </span>
        <span class="text-muted-foreground text-xs">
          私钥仅在存储服务内部加密托管用于 RS256 签名，管理端与授权端仅读取公开
          JWKS 元数据
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-access:code="[SSO_SERVER_PERMS.ROTATE_KEY]"
          data-testid="sso-key-rotate-btn"
          :loading="loading"
          type="primary"
          @click="handleRotateKey"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:key" />
          </template>
          轮换签名密钥
        </Button>
        <Button
          data-testid="sso-key-refresh-btn"
          :loading="loading"
          variant="outlined"
          @click="loadOverview"
        >
          <template #icon>
            <RotateCw class="size-3.5" />
          </template>
          刷新
        </Button>
      </div>
    </div>

    <Alert
      v-if="errorMessage"
      data-testid="sso-key-load-error"
      show-icon
      :title="errorMessage"
      type="error"
      variant="outlined"
    >
      <template #action>
        <Button size="small" variant="outlined" @click="loadOverview">
          重试
        </Button>
      </template>
    </Alert>

    <div
      v-if="loading && !overview"
      class="border-border bg-card rounded-md border p-4"
    >
      <Skeleton active :paragraph="{ rows: 6 }" />
    </div>

    <template v-else-if="overview">
      <!-- 密钥生命周期表格 -->
      <div class="border-border bg-card rounded-md border p-4">
        <Table
          bordered
          :columns="keyColumns"
          data-testid="sso-key-table"
          :data-source="overview.keys"
          :pagination="false"
          row-key="id"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'kid'">
              <div class="flex items-center gap-1.5">
                <code class="text-foreground truncate font-mono text-xs">{{
                  asKeyRow(record).kid
                }}</code>
                <Button
                  aria-label="复制密钥 kid"
                  size="small"
                  type="link"
                  @click="copyPlainText(asKeyRow(record).kid, '已复制密钥 kid')"
                >
                  <template #icon>
                    <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                  </template>
                </Button>
              </div>
            </template>

            <template v-else-if="column.key === 'alg'">
              <span class="text-foreground font-mono text-xs">
                {{ asKeyRow(record).alg }} · {{ asKeyRow(record).keySize }} bit
              </span>
            </template>

            <template v-else-if="column.key === 'status'">
              <Tag :color="resolveJwkStatusMeta(asKeyRow(record).status).color">
                {{ resolveJwkStatusMeta(asKeyRow(record).status).label }}
              </Tag>
            </template>

            <template v-else-if="column.key === 'activatedTime'">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ asKeyRow(record).activatedTime || '--' }}
              </span>
            </template>

            <template v-else-if="column.key === 'expireTime'">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ asKeyRow(record).expireTime || '--' }}
              </span>
            </template>

            <template v-else-if="column.key === 'actions'">
              <Button
                v-if="asKeyRow(record).status === 'RETIRED_VERIFY_ONLY'"
                v-access:code="[SSO_SERVER_PERMS.ROTATE_KEY]"
                danger
                :data-testid="`sso-key-expire-btn-${asKeyRow(record).id}`"
                size="small"
                type="link"
                @click="handleExpireKey(asKeyRow(record))"
              >
                提前退役
              </Button>
              <span v-else class="text-muted-foreground text-xs">--</span>
            </template>
          </template>
        </Table>
      </div>

      <!-- Discovery 端点清单与公开 JWKS JSON -->
      <div class="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <section
          class="border-border bg-card flex flex-col gap-2.5 rounded-md border p-4"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-foreground m-0 text-sm font-semibold">
              OIDC Discovery 标准端点
            </h2>
            <code
              v-if="overview.issuer"
              class="text-muted-foreground font-mono text-xs"
            >
              {{ overview.issuer }}
            </code>
          </div>

          <Alert
            show-icon
            title="接入要点：推荐使用 Authorization Code + PKCE (S256)；RS256 验签；RP 单点登出需携带已验签 id_token_hint 调用 /oauth2/logout。"
            type="info"
            variant="outlined"
          />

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

        <section
          class="border-border bg-card flex flex-col gap-2 rounded-md border p-4"
          data-testid="sso-key-jwks-preview"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-foreground m-0 text-sm font-semibold">
              公开 JWKS 公钥集 (/.well-known/jwks.json)
            </h2>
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
            class="border-border bg-muted/40 text-foreground m-0 max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs leading-relaxed"
            >{{ jwksDocumentJson }}</pre>
        </section>
      </div>
    </template>
  </div>
</template>
