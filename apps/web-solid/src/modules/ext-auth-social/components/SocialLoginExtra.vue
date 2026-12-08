<script lang="ts" setup>
import type { SocialPublicProviderVO } from '../api';

import type { SolidLoginOverlay, SolidSlotContext } from '#/extensions';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Button } from 'antdv-next';

import { sanitizeRedirectTarget } from '#/router/redirect';

import {
  buildSocialCallbackRedirectUri,
  parsePublicSocialProviders,
  requestSocialAuthorizeApi,
  resolveSocialProviderLabel,
  SOCIAL_OVERLAY_CLEAR_ERROR_CODES,
} from '../api';
import { redirectBrowserToAuthorizeUrl } from '../navigation';
import { clearPendingSocialBind, readPendingSocialBind } from '../storage';
import SocialProviderIcon from './SocialProviderIcon.vue';

/**
 * VBen 登录页 `login-extra` 扩展插槽组件：
 * 根据 `login-config` 下发的零密钥渠道列表渲染第三方社交登录入口，
 * 并在 `BIND_REQUIRED` 回流登录页后从受限 `sessionStorage` 自动激活宿主登录覆盖层。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'SocialLoginExtra' });

const props = defineProps<{
  clearError?: () => void;
  clearLoginOverlay?: () => void;
  configReady?: boolean;
  context?: SolidSlotContext;
  isIpLocked?: boolean;
  isLocked?: boolean;
  onTenantUnavailable?: () => void;
  reportError?: (error: unknown, fallbackMessage?: string) => void;
  setLoginOverlay?: (overlay: null | SolidLoginOverlay) => void;
  submitting?: boolean;
  tenantCode?: string;
  tenantEnabled?: boolean;
  validateTenantCode?: () => Promise<boolean>;
}>();

const route = useRoute();
const redirectingKey = ref<null | string>(null);

const providers = computed<SocialPublicProviderVO[]>(() =>
  parsePublicSocialProviders(
    props.context?.loginExtensionMetadata['auth-social'],
  ),
);

const buttonsDisabled = computed<boolean>(() =>
  Boolean(
    props.submitting ||
    props.configReady === false ||
    props.isLocked ||
    props.isIpLocked,
  ),
);

function restorePendingBindOverlay(): void {
  const pending = readPendingSocialBind();
  if (!pending || !props.setLoginOverlay) {
    return;
  }

  const matchedProvider = providers.value.find(
    (item) => item.providerKey === pending.providerKey,
  );
  const channelLabel =
    matchedProvider?.displayName ??
    resolveSocialProviderLabel(pending.providerType, pending.providerKey);
  const accountLabel =
    pending.socialPreview?.nickname?.trim() ||
    pending.socialPreview?.username?.trim() ||
    '';
  const title = accountLabel
    ? `绑定${channelLabel}账号：${accountLabel}`
    : `绑定${channelLabel}账号`;
  const description = pending.tenantCode
    ? `请使用租户 ${pending.tenantCode} 下的已启用后台账号登录以完成首次绑定`
    : '请使用已启用的后台账号登录以完成首次绑定';

  props.setLoginOverlay({
    clearOnErrorCodes: [...SOCIAL_OVERLAY_CLEAR_ERROR_CODES],
    description,
    extras: {
      socialBindTicket: pending.bindTicket,
    },
    lockedTenantCode: pending.tenantCode,
    onCancel: () => {
      clearPendingSocialBind();
    },
    onSuccess: () => {
      clearPendingSocialBind();
    },
    title,
  });
}

async function ensureTenantReady(): Promise<boolean> {
  if (!props.tenantEnabled) {
    return true;
  }
  if (props.validateTenantCode) {
    const valid = await props.validateTenantCode();
    if (!valid) {
      props.onTenantUnavailable?.();
    }
    return valid;
  }
  if (!(props.tenantCode ?? '').trim()) {
    props.onTenantUnavailable?.();
    return false;
  }
  return true;
}

async function handleSocialAuthorize(
  provider: SocialPublicProviderVO,
): Promise<void> {
  if (buttonsDisabled.value || redirectingKey.value !== null) {
    return;
  }

  props.clearError?.();
  const tenantReady = await ensureTenantReady();
  if (!tenantReady) {
    return;
  }

  redirectingKey.value = provider.providerKey;
  try {
    const result = await requestSocialAuthorizeApi({
      mode: 'login',
      postLoginRedirect: sanitizeRedirectTarget(route.query?.redirect),
      providerKey: provider.providerKey,
      redirectUri: buildSocialCallbackRedirectUri(),
      tenantCode: props.tenantEnabled
        ? (props.tenantCode ?? '').trim()
        : undefined,
    });
    redirectBrowserToAuthorizeUrl(result.authorizeUrl);
  } catch (error) {
    props.reportError?.(
      error,
      `发起${provider.displayName}登录授权失败，请稍后重试`,
    );
  } finally {
    redirectingKey.value = null;
  }
}

onMounted(() => {
  restorePendingBindOverlay();
});

onBeforeUnmount(() => {
  props.clearLoginOverlay?.();
});
</script>

<template>
  <div
    v-if="providers.length > 0"
    class="mt-2"
    data-testid="login-social-section"
  >
    <div class="mb-3 flex items-center gap-3 text-xs text-muted-foreground">
      <span aria-hidden="true" class="h-px flex-1 bg-border"></span>
      <span>其他登录方式</span>
      <span aria-hidden="true" class="h-px flex-1 bg-border"></span>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-2">
      <Button
        v-for="provider in providers"
        :key="provider.providerKey"
        :data-testid="`login-social-btn-${provider.providerKey}`"
        :disabled="
          buttonsDisabled ||
          (redirectingKey !== null && redirectingKey !== provider.providerKey)
        "
        :loading="redirectingKey === provider.providerKey"
        variant="outlined"
        @click="handleSocialAuthorize(provider)"
      >
        <span class="inline-flex items-center gap-1.5">
          <SocialProviderIcon
            :icon="provider.icon"
            :provider-type="provider.providerType"
          />
          <span>{{ provider.displayName }}</span>
        </span>
      </Button>
    </div>
  </div>
</template>
