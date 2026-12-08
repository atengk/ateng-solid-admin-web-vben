<script lang="ts" setup>
import type { SocialBindingVO, SocialPublicProviderVO } from '../api';

import type { PersonalProfileVO } from '#/api';
import type { SolidSlotContext } from '#/extensions';

import { computed, onMounted, ref } from 'vue';

import { IconifyIcon, RotateCw } from '@vben/icons';

import { Alert, Avatar, Button, message, Modal, Tag } from 'antdv-next';

import { getLoginConfigApi, resolveContextualErrorMessage } from '#/api';
import { useAuthStore, useTenantStore } from '#/store';

import {
  buildSocialCallbackRedirectUri,
  getSocialBindingsApi,
  parsePublicSocialProviders,
  requestSocialAuthorizeApi,
  resolveSocialProviderLabel,
  sanitizeExternalAvatarUrl,
  unbindSocialAccountApi,
} from '../api';
import { redirectBrowserToAuthorizeUrl } from '../navigation';
import SocialProviderIcon from './SocialProviderIcon.vue';

/**
 * VBen 个人中心 `profile-tab` 社交账号绑定页签组件：
 * 并发聚合本人归属租户绑定列表与登录前公开渠道清单，展示已启用渠道绑定状态、
 * 已停用历史渠道自解绑与超管跨租户观察态提醒。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'SocialProfileTab' });

const props = defineProps<{
  context?: SolidSlotContext;
  profile?: null | PersonalProfileVO;
}>();

interface ActiveSocialChannelRow {
  binding: null | SocialBindingVO;
  provider: SocialPublicProviderVO;
}

const authStore = useAuthStore();
const tenantStore = useTenantStore();

const loading = ref<boolean>(false);
const loadError = ref<string>('');
const configWarning = ref<string>('');
const actionError = ref<string>('');
const bindingKey = ref<null | string>(null);
const unbindingKey = ref<null | string>(null);
const bindings = ref<SocialBindingVO[]>([]);
const loadedMetadata = ref<null | Readonly<Record<string, unknown>>>(null);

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

const effectiveMetadata = computed<null | Readonly<Record<string, unknown>>>(
  () => {
    const fromStore = authStore.loginExtensions.find(
      (item) => item.id === 'auth-social',
    )?.metadata;
    return fromStore ?? loadedMetadata.value;
  },
);

const enabledProviders = computed<SocialPublicProviderVO[]>(() =>
  parsePublicSocialProviders(effectiveMetadata.value),
);

const bindingLookup = computed<Map<string, SocialBindingVO>>(() => {
  const map = new Map<string, SocialBindingVO>();
  for (const item of bindings.value) {
    const normalizedKey = item.providerKey.trim().toLowerCase();
    if (normalizedKey) {
      map.set(normalizedKey, item);
    }
  }
  return map;
});

const activeChannels = computed<ActiveSocialChannelRow[]>(() =>
  enabledProviders.value.map((provider) => ({
    binding: bindingLookup.value.get(provider.providerKey) ?? null,
    provider,
  })),
);

const disabledBindings = computed<SocialBindingVO[]>(() => {
  const enabledKeySet = new Set(
    enabledProviders.value.map((item) => item.providerKey),
  );
  return bindings.value.filter(
    (item) => !enabledKeySet.has(item.providerKey.trim().toLowerCase()),
  );
});

function formatBindingAccountSummary(binding: SocialBindingVO): string {
  const nickname = binding.externalNickname?.trim();
  const username = binding.externalUsername?.trim();
  if (nickname && username && nickname !== username) {
    return `${nickname} (${username})`;
  }
  return nickname || username || '已绑定外部账号';
}

async function loadSocialData(): Promise<void> {
  if (loading.value) {
    return;
  }
  loading.value = true;
  loadError.value = '';
  configWarning.value = '';
  actionError.value = '';

  try {
    const [bindingsResult, configResult] = await Promise.allSettled([
      getSocialBindingsApi(),
      authStore.loginConfig
        ? Promise.resolve(authStore.loginConfig)
        : getLoginConfigApi().then((cfg) => {
            authStore.setLoginConfig(cfg);
            return cfg;
          }),
    ]);

    if (bindingsResult.status === 'rejected') {
      throw bindingsResult.reason;
    }
    bindings.value = bindingsResult.value;

    if (configResult.status === 'fulfilled') {
      loadedMetadata.value =
        configResult.value.loginExtensions.find(
          (item) => item.id === 'auth-social',
        )?.metadata ?? null;
    } else {
      configWarning.value = '可用社交渠道清单拉取失败，当前仅展示已有绑定记录';
    }
  } catch (error) {
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载社交账号绑定信息失败，请稍后重试',
    );
  } finally {
    loading.value = false;
  }
}

async function handleBind(provider: SocialPublicProviderVO): Promise<void> {
  if (bindingKey.value !== null || unbindingKey.value !== null) {
    return;
  }
  actionError.value = '';
  bindingKey.value = provider.providerKey;
  try {
    const result = await requestSocialAuthorizeApi({
      mode: 'bind',
      postLoginRedirect: '/profile?tab=social',
      providerKey: provider.providerKey,
      redirectUri: buildSocialCallbackRedirectUri(),
    });
    redirectBrowserToAuthorizeUrl(result.authorizeUrl);
  } catch (error) {
    actionError.value = resolveContextualErrorMessage(
      error,
      `发起${provider.displayName}绑定授权失败，请稍后重试`,
    );
  } finally {
    bindingKey.value = null;
  }
}

function handleUnbind(providerKey: string, label: string): void {
  if (bindingKey.value !== null || unbindingKey.value !== null) {
    return;
  }
  actionError.value = '';

  Modal.confirm({
    cancelText: '取消',
    content: `解除绑定后将无法继续使用 ${label} 快捷登录当前管理后台账号，是否确认解除？`,
    okButtonProps: { danger: true },
    okText: '确认解绑',
    onOk: async () => {
      unbindingKey.value = providerKey;
      try {
        await unbindSocialAccountApi(providerKey);
        message.success(`已解除 ${label} 绑定`);
        await loadSocialData();
      } catch (error) {
        actionError.value = resolveContextualErrorMessage(
          error,
          `解除 ${label} 绑定失败，请稍后重试`,
        );
      } finally {
        unbindingKey.value = null;
      }
    },
    title: '确认解绑社交账号',
  });
}

onMounted(() => {
  void loadSocialData();
});
</script>

<template>
  <div class="flex flex-col gap-3">
    <Alert
      v-if="isCrossTenantObserving"
      data-testid="profile-social-observation-hint"
      show-icon
      title="社交账号绑定始终归属当前登录账号所属租户，不受工作租户切换影响"
      type="warning"
      variant="outlined"
    />

    <Alert
      v-if="loadError"
      data-testid="profile-social-load-error"
      show-icon
      :title="loadError"
      type="error"
      variant="outlined"
    >
      <template #action>
        <Button
          :loading="loading"
          size="small"
          variant="outlined"
          @click="loadSocialData"
        >
          <template #icon>
            <RotateCw class="size-3.5" />
          </template>
          重新加载
        </Button>
      </template>
    </Alert>

    <Alert
      v-if="actionError || configWarning"
      show-icon
      :title="actionError || configWarning"
      type="warning"
      variant="outlined"
    />

    <div class="flex flex-col gap-2.5" data-testid="profile-social-list">
      <div
        v-for="{ provider, binding } in activeChannels"
        :key="provider.providerKey"
        :data-testid="`profile-social-item-${provider.providerKey}`"
        class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3"
      >
        <div class="flex min-w-0 items-center gap-3">
          <div
            class="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-foreground"
          >
            <Avatar
              v-if="
                binding && sanitizeExternalAvatarUrl(binding.externalAvatar)
              "
              :alt="provider.displayName"
              :size="32"
              :src="sanitizeExternalAvatarUrl(binding.externalAvatar)"
            />
            <SocialProviderIcon
              v-else
              :icon="provider.icon"
              :provider-type="provider.providerType"
            />
          </div>

          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-sm font-medium text-foreground">
                {{ provider.displayName }}
              </span>
              <Tag :color="binding ? 'green' : 'default'">
                {{ binding ? '已绑定' : '未绑定' }}
              </Tag>
            </div>
            <div v-if="binding" class="mt-0.5 text-xs text-muted-foreground">
              <span>{{ formatBindingAccountSummary(binding) }}</span>
              <span v-if="binding.boundTime" class="ml-2 font-mono">
                绑定于 {{ binding.boundTime }}
              </span>
              <span v-if="binding.lastLoginTime" class="ml-2 font-mono">
                最近登录 {{ binding.lastLoginTime }}
              </span>
            </div>
            <div v-else class="mt-0.5 text-xs text-muted-foreground">
              绑定后可通过 {{ provider.displayName }} 快捷安全登录后台
            </div>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <Button
            v-if="!binding"
            :data-testid="`profile-social-bind-${provider.providerKey}`"
            :disabled="loading || bindingKey !== null || unbindingKey !== null"
            :loading="bindingKey === provider.providerKey"
            size="small"
            type="primary"
            variant="outlined"
            @click="handleBind(provider)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:link" />
            </template>
            去绑定
          </Button>
          <Button
            v-else
            danger
            :data-testid="`profile-social-unbind-${provider.providerKey}`"
            :disabled="loading || bindingKey !== null || unbindingKey !== null"
            :loading="unbindingKey === provider.providerKey"
            size="small"
            variant="outlined"
            @click="handleUnbind(provider.providerKey, provider.displayName)"
          >
            解绑
          </Button>
        </div>
      </div>

      <div v-if="disabledBindings.length > 0" class="mt-2 flex flex-col gap-2">
        <div class="text-xs font-medium text-muted-foreground">
          已停用历史绑定渠道
        </div>
        <div
          v-for="binding in disabledBindings"
          :key="`disabled-${binding.providerKey}`"
          :data-testid="`profile-social-item-${binding.providerKey}`"
          class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/50 px-4 py-3"
        >
          <div class="flex min-w-0 items-center gap-3">
            <div
              class="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground"
            >
              <Avatar
                v-if="sanitizeExternalAvatarUrl(binding.externalAvatar)"
                :alt="binding.providerKey"
                :size="32"
                :src="sanitizeExternalAvatarUrl(binding.externalAvatar)"
              />
              <SocialProviderIcon
                v-else
                :provider-type="binding.providerType"
              />
            </div>

            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-medium text-foreground">
                  {{
                    resolveSocialProviderLabel(
                      binding.providerType,
                      binding.providerKey,
                    )
                  }}
                </span>
                <span class="font-mono text-xs text-muted-foreground">
                  ({{ binding.providerKey }})
                </span>
                <Tag color="orange">渠道已停用 · 仅支持解绑</Tag>
              </div>
              <div class="mt-0.5 text-xs text-muted-foreground">
                <span>{{ formatBindingAccountSummary(binding) }}</span>
                <span v-if="binding.boundTime" class="ml-2 font-mono">
                  绑定于 {{ binding.boundTime }}
                </span>
              </div>
            </div>
          </div>

          <Button
            danger
            :data-testid="`profile-social-unbind-${binding.providerKey}`"
            :disabled="loading || bindingKey !== null || unbindingKey !== null"
            :loading="unbindingKey === binding.providerKey"
            size="small"
            variant="outlined"
            @click="
              handleUnbind(
                binding.providerKey,
                resolveSocialProviderLabel(
                  binding.providerType,
                  binding.providerKey,
                ),
              )
            "
          >
            解绑
          </Button>
        </div>
      </div>

      <div
        v-if="
          !loading &&
          !loadError &&
          activeChannels.length === 0 &&
          disabledBindings.length === 0
        "
        class="rounded-md border border-border bg-muted/40 px-4 py-6 text-center text-xs text-muted-foreground"
      >
        当前暂未配置可用的第三方社交登录渠道
      </div>
    </div>
  </div>
</template>
