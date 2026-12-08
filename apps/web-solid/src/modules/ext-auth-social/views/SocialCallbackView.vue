<script lang="ts" setup>
import type { SocialCallbackVO, SocialPreviewVO } from '../api';

import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { IconifyIcon, LoaderCircle } from '@vben/icons';
import { preferences } from '@vben/preferences';
import { useAccessStore } from '@vben/stores';

import { Alert, Avatar, Button, Card } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import {
  resolveSafePostLoginPath,
  sanitizeRedirectTarget,
} from '#/router/redirect';
import { useAuthStore } from '#/store';

import {
  resolveSocialProviderLabel,
  sanitizeExternalAvatarUrl,
  submitSocialCallbackApi,
} from '../api';
import { clearPendingSocialBind, savePendingSocialBind } from '../storage';

/**
 * VBen 第三方社交授权统一公开回调页（`/auth/social/callback`）：
 * 免认证放行（兼容携带过期残余本地令牌），完成 `CANCELLED`、`BOUND`、`BIND_REQUIRED` 与
 * `LOGIN_READY`（衔接 VBen `authStore.login` 用户水合与全局动态路由守卫导航）四态分流。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'ExtAuthSocialCallbackView' });

type CallbackPhase = 'bound' | 'cancelled' | 'error' | 'loading';

const DEFAULT_BIND_EXPIRE_SECONDS = 600;

const route = useRoute();
const router = useRouter();
const accessStore = useAccessStore();
const authStore = useAuthStore();

const phase = ref<CallbackPhase>('loading');
const statusMessage = ref<string>('正在完成社交账号验证...');
const errorMessage = ref<string>('');
const backTarget = ref<string>(LOGIN_PATH);
const backButtonText = ref<string>('返回登录页');
const preview = ref<null | SocialPreviewVO>(null);

const safeAvatarUrl = computed<string | undefined>(() =>
  sanitizeExternalAvatarUrl(preview.value?.avatar),
);

const previewTitle = computed<string>(() => {
  if (!preview.value) {
    return '';
  }
  const channel = resolveSocialProviderLabel(
    preview.value.providerType,
    preview.value.providerKey,
  );
  const name = preview.value.nickname?.trim() || preview.value.username?.trim();
  return name ? `${channel} · ${name}` : channel;
});

function resolveSingleQueryString(rawValue: unknown): string | undefined {
  const candidate = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (typeof candidate !== 'string') {
    return undefined;
  }
  const trimmed = candidate.trim();
  return trimmed || undefined;
}

async function handleLoginReadyFlow(result: SocialCallbackVO): Promise<void> {
  const loginTicket = result.loginTicket?.trim();
  if (!loginTicket) {
    throw new Error('服务端未返回有效的社交直登凭证，请重新授权');
  }

  preview.value = result.socialPreview ?? null;
  statusMessage.value = '验证通过，正在加载工作台与权限路由...';

  await authStore.login({
    extras: {
      ticket: loginTicket,
    },
    grantType: 'social',
    tenantCode: result.tenantCode?.trim() || undefined,
  });

  clearPendingSocialBind();
  // 重置路由水合标记，交由 VBen 全局路由守卫触发 generateAccess 完整构建动态菜单与权限路由
  accessStore.setIsAccessChecked(false);

  const targetPath = resolveSafePostLoginPath(
    result.postLoginRedirect,
    preferences.app.defaultHomePath,
  );
  await router.replace(targetPath);
}

async function handleBindRequiredFlow(
  result: SocialCallbackVO,
  fallbackProviderKey?: string,
): Promise<void> {
  const bindTicket = result.bindTicket?.trim();
  if (!bindTicket) {
    throw new Error('服务端未返回有效的待绑定凭证，请重新授权');
  }

  // 若本地残留旧令牌，回到登录页前先彻底清会话，避免登录页跳转与守卫冲突
  if (authStore.isAuthenticated) {
    authStore.clearLocalSession();
  }

  const safePostLogin = sanitizeRedirectTarget(result.postLoginRedirect);
  const expireSeconds =
    typeof result.expireSeconds === 'number' &&
    Number.isFinite(result.expireSeconds) &&
    result.expireSeconds > 0
      ? Math.trunc(result.expireSeconds)
      : DEFAULT_BIND_EXPIRE_SECONDS;
  const resolvedProviderKey =
    result.socialPreview?.providerKey?.trim() ||
    fallbackProviderKey ||
    'social';
  const resolvedProviderType =
    result.socialPreview?.providerType?.trim() || 'OIDC';

  savePendingSocialBind({
    bindTicket,
    expiresAt: Date.now() + expireSeconds * 1000,
    postLoginRedirect: safePostLogin,
    providerKey: resolvedProviderKey,
    providerType: resolvedProviderType,
    socialPreview: result.socialPreview ?? undefined,
    tenantCode: result.tenantCode?.trim() || undefined,
  });

  await router.replace({
    path: LOGIN_PATH,
    query: safePostLogin ? { redirect: safePostLogin } : undefined,
  });
}

async function runCallbackFlow(): Promise<void> {
  const state = resolveSingleQueryString(route.query?.state);
  const code = resolveSingleQueryString(route.query?.code);
  const authCode = resolveSingleQueryString(route.query?.authCode);
  const errorParam = resolveSingleQueryString(route.query?.error);
  const errorDescription =
    resolveSingleQueryString(route.query?.error_description) ??
    resolveSingleQueryString(route.query?.errorDescription);
  const providerKey = resolveSingleQueryString(route.query?.providerKey);

  if (!state) {
    phase.value = 'error';
    statusMessage.value = '授权验证失败';
    errorMessage.value = '回调地址缺少必需的授权状态参数，请返回重新发起登录';
    return;
  }

  try {
    const result = await submitSocialCallbackApi({
      authCode,
      code,
      error: errorParam,
      errorDescription,
      providerKey,
      state,
    });

    const isBindMode = result.mode === 'bind';
    backTarget.value = isBindMode ? '/profile?tab=social' : LOGIN_PATH;
    backButtonText.value = isBindMode ? '返回个人中心' : '返回登录页';
    preview.value = result.socialPreview ?? null;

    if (result.status === 'CANCELLED') {
      phase.value = 'cancelled';
      statusMessage.value =
        result.message?.trim() ||
        (isBindMode
          ? '您已取消本次社交账号绑定授权'
          : '您已取消本次社交账号登录授权');
      return;
    }

    if (result.status === 'BOUND') {
      phase.value = 'bound';
      statusMessage.value = '社交账号绑定成功，正在返回个人中心...';
      await router.replace('/profile?tab=social');
      return;
    }

    if (result.status === 'BIND_REQUIRED') {
      statusMessage.value = '首次使用该社交账号登录，正在前往账号绑定验证...';
      await handleBindRequiredFlow(result, providerKey);
      return;
    }

    if (result.status === 'LOGIN_READY') {
      await handleLoginReadyFlow(result);
      return;
    }

    throw new Error(result.message?.trim() || '未识别的社交授权回调状态');
  } catch (error) {
    phase.value = 'error';
    statusMessage.value = '社交账号认证未完成';
    errorMessage.value = resolveContextualErrorMessage(
      error,
      '社交账号授权校验失败，请返回后重新尝试',
    );
  }
}

function handleBack(): void {
  void router.replace(backTarget.value);
}

onMounted(() => {
  void runCallbackFlow();
});
</script>

<template>
  <main
    class="box-border flex min-h-screen flex-col items-center justify-center bg-background-deep px-4 py-8"
  >
    <Card class="w-full max-w-[440px] text-center" variant="outlined">
      <div class="mb-4 flex justify-center">
        <span
          v-if="phase === 'loading'"
          class="inline-flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"
        >
          <LoaderCircle class="size-6 animate-spin" />
        </span>
        <span
          v-else-if="phase === 'bound'"
          class="inline-flex size-12 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600"
        >
          <IconifyIcon class="size-6" icon="ep:circle-check" />
        </span>
        <span
          v-else-if="phase === 'cancelled'"
          class="inline-flex size-12 items-center justify-center rounded-full bg-amber-500/12 text-amber-600"
        >
          <IconifyIcon class="size-6" icon="ep:warning" />
        </span>
        <span
          v-else
          class="inline-flex size-12 items-center justify-center rounded-full bg-destructive/12 text-destructive"
        >
          <IconifyIcon class="size-6" icon="ep:warning-filled" />
        </span>
      </div>

      <h1
        class="m-0 text-base font-semibold text-foreground"
        data-testid="social-callback-status"
      >
        {{ statusMessage }}
      </h1>

      <div
        v-if="previewTitle"
        class="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground"
      >
        <Avatar
          v-if="safeAvatarUrl"
          :alt="previewTitle"
          :size="18"
          :src="safeAvatarUrl"
        />
        <span>{{ previewTitle }}</span>
      </div>

      <Alert
        v-if="phase === 'error' && errorMessage"
        class="mt-4 text-left"
        data-testid="social-callback-error"
        show-icon
        :title="errorMessage"
        type="error"
        variant="outlined"
      />

      <div
        v-if="phase === 'cancelled' || phase === 'error'"
        class="mt-5 flex justify-center"
      >
        <Button
          data-testid="social-callback-back-btn"
          type="primary"
          @click="handleBack"
        >
          {{ backButtonText }}
        </Button>
      </div>
    </Card>
  </main>
</template>
