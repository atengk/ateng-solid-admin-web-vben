<script lang="ts" setup>
import type { SsoPersonalGrantVO } from '../api/sso-server';

import type { PersonalProfileVO } from '#/api';
import type { SolidSlotContext } from '#/extensions';

import { computed, onMounted, ref } from 'vue';

import { RotateCw } from '@vben/icons';

import {
  Alert,
  Button,
  Empty,
  message,
  Modal,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore, useTenantStore } from '#/store';

import {
  getPersonalSsoGrantsApi,
  revokePersonalSsoGrantApi,
} from '../api/sso-server';
import { resolveScopeMeta, validateLogoUrl } from '../sso-server-helper';

/**
 * VBen 个人中心 `profile-tab`「已授权应用」页签：
 * 面向含零菜单员工在内的全员开放，强绑定本人归属租户（附带超管观察态提示），
 * 展示本人已授权外部 OIDC 应用清单并支持自助撤销授权（级联吊销活跃令牌家族）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ProfileSsoGrantsTab' });

const props = defineProps<{
  /** 登录后扩展只读能力上下文 */
  context?: SolidSlotContext;
  /** 个人中心完整档案数据 */
  profile?: null | PersonalProfileVO;
}>();

const authStore = useAuthStore();
const tenantStore = useTenantStore();

const loading = ref<boolean>(false);
const loadError = ref<string>('');
const grants = ref<SsoPersonalGrantVO[]>([]);

const isCrossTenantObserving = computed<boolean>(() => {
  if (tenantStore.isObservingTenant) {
    return true;
  }
  const ownerTenantId = props.profile?.tenantId?.trim();
  if (authStore.tenantEnabled && ownerTenantId) {
    return tenantStore.activeTenantId !== ownerTenantId;
  }
  return false;
});

function hasValidLogo(url?: null | string): boolean {
  const trimmed = url?.trim();
  return Boolean(trimmed) && validateLogoUrl(trimmed) === undefined;
}

function getAppMonogram(item: SsoPersonalGrantVO): string {
  const name = item.clientName?.trim() || item.clientId;
  return name.slice(0, 1).toUpperCase();
}

async function loadMyGrants(): Promise<void> {
  if (loading.value) {
    return;
  }
  loading.value = true;
  loadError.value = '';
  try {
    grants.value = await getPersonalSsoGrantsApi();
  } catch (error) {
    loadError.value = resolveContextualErrorMessage(
      error,
      '获取已授权应用列表失败，请稍后重试',
    );
  } finally {
    loading.value = false;
  }
}

function handleRevokeMine(item: SsoPersonalGrantVO): void {
  const appTitle = item.clientName?.trim() || item.clientId;
  Modal.confirm({
    cancelText: '取消',
    content: `确认撤销对应用【${appTitle}】的登录授权吗？撤销后该应用的活跃会话与刷新令牌将立即失效，下次登录需重新确认授权。`,
    okButtonProps: { danger: true },
    okText: '确认撤销授权',
    onOk: async () => {
      try {
        await revokePersonalSsoGrantApi(item.id);
        message.success(`已撤销对【${appTitle}】的授权`);
        await loadMyGrants();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '撤销应用授权失败，请稍后重试'),
        );
      }
    },
    title: '撤销应用授权确认',
  });
}

onMounted(() => {
  void loadMyGrants();
});
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="profile-sso-grants-tab">
    <Alert
      v-if="isCrossTenantObserving"
      data-testid="profile-sso-grants-observation-hint"
      show-icon
      title="已授权应用记录始终强绑定至当前账号真实归属租户，不受工作租户观察态切换影响"
      type="warning"
      variant="outlined"
    />

    <Alert
      v-if="loadError"
      data-testid="profile-sso-grants-error"
      show-icon
      :title="loadError"
      type="error"
      variant="outlined"
    >
      <template #action>
        <Button
          data-testid="profile-sso-grants-retry-btn"
          :loading="loading"
          size="small"
          variant="outlined"
          @click="loadMyGrants"
        >
          <template #icon>
            <RotateCw class="size-3.5" />
          </template>
          重新加载
        </Button>
      </template>
    </Alert>

    <div
      v-if="loading && grants.length === 0"
      class="border-border bg-card rounded-md border p-4"
    >
      <Skeleton active :paragraph="{ rows: 4 }" />
    </div>

    <div
      v-else-if="grants.length === 0"
      class="border-border bg-card rounded-md border p-6"
      data-testid="profile-sso-grants-empty"
    >
      <Empty description="暂未授权任何外部应用使用当前账号单点登录" />
    </div>

    <div v-else class="flex flex-col gap-3">
      <article
        v-for="item in grants"
        :key="item.id"
        class="border-border bg-card flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-start sm:justify-between"
        :data-testid="`profile-sso-grant-card-${item.id}`"
      >
        <div class="flex min-w-0 flex-1 items-start gap-3">
          <img
            v-if="hasValidLogo(item.logoUrl)"
            :alt="`${item.clientName || item.clientId} 应用图标`"
            class="border-border size-10 shrink-0 rounded-md border object-contain p-1"
            :src="item.logoUrl || ''"
          />
          <div
            v-else
            aria-hidden="true"
            class="border-primary/30 bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-md border text-sm font-bold"
          >
            {{ getAppMonogram(item) }}
          </div>

          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-foreground text-sm font-semibold">
                {{ item.clientName || item.clientId }}
              </span>
              <code class="text-muted-foreground font-mono text-xs">{{
                item.clientId
              }}</code>
            </div>

            <p
              v-if="item.description"
              class="text-muted-foreground m-0 text-xs leading-relaxed"
            >
              {{ item.description }}
            </p>

            <div class="flex flex-wrap items-center gap-1.5">
              <Tag
                v-for="scope in item.grantedScopes"
                :key="scope"
                color="default"
              >
                {{ resolveScopeMeta(scope).label }}
              </Tag>
            </div>

            <div class="text-muted-foreground text-xs tabular-nums">
              授权时间：{{ item.grantedTime || '--' }}
            </div>
          </div>
        </div>

        <div class="flex shrink-0 items-center justify-end">
          <Button
            danger
            :data-testid="`profile-sso-grant-revoke-btn-${item.id}`"
            size="small"
            variant="outlined"
            @click="handleRevokeMine(item)"
          >
            撤销授权
          </Button>
        </div>
      </article>
    </div>
  </div>
</template>
