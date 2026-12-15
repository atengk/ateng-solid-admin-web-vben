<script lang="ts" setup>
import type { SsoAuthorizeInspectVO } from '../api/sso-server';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { IconifyIcon, LockKeyhole, RotateCw } from '@vben/icons';
import { preferences } from '@vben/preferences';

import {
  Alert,
  Button,
  Checkbox,
  CheckboxGroup,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  confirmSsoAuthorizeApi,
  inspectSsoAuthorizeApi,
} from '../api/sso-server';
import {
  browserNavigation,
  resolveSafeExternalRedirectUrl,
  resolveScopeMeta,
  validateLogoUrl,
} from '../sso-server-helper';

/**
 * VBen 企业统一身份源（OAuth 2.0 / OIDC）全屏独立授权确认页（`/sso/consent`）：
 * 承载 `auth_req_id` 两阶段授权桥接（`req1 -> req2` `router.replace` 刷新幂等、`REAUTH_REQUIRED` 无痕重登、
 * `REDIRECT` 安全外跳以及最小权限 Scope 勾选同意/拒绝回跳），面向零菜单员工完整放行。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtSsoServerConsent' });

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const loading = ref<boolean>(true);
const confirming = ref<boolean>(false);
const errorMessage = ref<string>('');
const inspectData = ref<null | SsoAuthorizeInspectVO>(null);
const currentAuthReqId = ref<string>('');
const selectedScopes = ref<string[]>([]);
const logoLoadFailed = ref<boolean>(false);

const routeAuthReqId = computed<string>(() => {
  const raw = route.query.auth_req_id;
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  return typeof candidate === 'string' ? candidate.trim() : '';
});

const safeLogoUrl = computed<string | undefined>(() => {
  if (logoLoadFailed.value) {
    return undefined;
  }
  const raw = inspectData.value?.logoUrl?.trim();
  if (!raw || validateLogoUrl(raw) !== undefined) {
    return undefined;
  }
  return raw;
});

const clientMonogram = computed<string>(() => {
  const name =
    inspectData.value?.clientName?.trim() ||
    inspectData.value?.clientId?.trim() ||
    '应用';
  return name.slice(0, 1).toUpperCase();
});

const scopeItems = computed(() =>
  (inspectData.value?.requestedScopes ?? []).map((scope) =>
    resolveScopeMeta(scope),
  ),
);

const canApprove = computed<boolean>(() => {
  if (!inspectData.value || confirming.value || loading.value) {
    return false;
  }
  const requested = inspectData.value.requestedScopes;
  if (requested.length === 0) {
    return true;
  }
  if (
    requested.includes('openid') &&
    !selectedScopes.value.includes('openid')
  ) {
    return false;
  }
  return selectedScopes.value.length > 0;
});

function buildConsentReturnPath(authReqId: string): string {
  const trimmed = authReqId.trim();
  return trimmed
    ? `/sso/consent?auth_req_id=${encodeURIComponent(trimmed)}`
    : '/sso/consent';
}

async function redirectToLoginForReauth(
  targetAuthReqId: string,
): Promise<void> {
  // 重登挑战严禁消费 req1 或调用远程登出，仅清理本地 SPA 会话并保留 auth_req_id 回跳
  await authStore.logout({
    redirect: buildConsentReturnPath(targetAuthReqId),
    remote: false,
    router,
  });
}

function redirectToClientCallback(rawRedirectTo?: null | string): void {
  const safeUrl = resolveSafeExternalRedirectUrl(rawRedirectTo);
  if (!safeUrl) {
    errorMessage.value = '服务端返回的授权回调地址格式非法，已中止跳转';
    return;
  }
  browserNavigation.assign(safeUrl);
}

async function loadAuthorizationRequest(): Promise<void> {
  const reqId = routeAuthReqId.value;
  errorMessage.value = '';
  logoLoadFailed.value = false;

  if (!reqId) {
    loading.value = false;
    inspectData.value = null;
    errorMessage.value =
      '缺少授权请求标识（auth_req_id），请从接入应用重新发起单点登录。';
    return;
  }

  loading.value = true;
  try {
    const result = await inspectSsoAuthorizeApi({ authReqId: reqId });
    if (result.status === 'REDIRECT') {
      redirectToClientCallback(result.redirectTo);
      return;
    }
    if (result.status === 'REAUTH_REQUIRED') {
      await redirectToLoginForReauth(result.authReqId?.trim() || reqId);
      return;
    }

    const nextReqId = result.authReqId?.trim() || reqId;
    currentAuthReqId.value = nextReqId;
    inspectData.value = result;
    selectedScopes.value = [...result.requestedScopes];

    // 将 req1 替换为已绑定登录主体的 req2，保证刷新页面幂等恢复当前确认界面
    if (nextReqId !== reqId) {
      await router.replace({
        path: route.path,
        query: { ...route.query, auth_req_id: nextReqId },
      });
    }
  } catch (error) {
    inspectData.value = null;
    errorMessage.value = resolveContextualErrorMessage(
      error,
      '授权请求校验失败或已过期，请返回接入应用重新发起登录',
    );
  } finally {
    loading.value = false;
  }
}

async function handleDecision(approved: boolean): Promise<void> {
  if (confirming.value || !inspectData.value) {
    return;
  }
  const activeReqId = currentAuthReqId.value || routeAuthReqId.value;
  if (!activeReqId) {
    errorMessage.value = '授权请求标识失效，请重新发起授权流程';
    return;
  }

  confirming.value = true;
  errorMessage.value = '';
  try {
    const requested = inspectData.value.requestedScopes;
    const effectiveApprovedScopes = approved
      ? [
          ...new Set([
            ...(requested.includes('openid') ? ['openid'] : []),
            ...selectedScopes.value.filter((scope) =>
              requested.includes(scope),
            ),
          ]),
        ]
      : undefined;

    const confirmed = await confirmSsoAuthorizeApi({
      approved,
      ...(effectiveApprovedScopes
        ? { approvedScopes: effectiveApprovedScopes }
        : {}),
      authReqId: activeReqId,
    });
    redirectToClientCallback(confirmed.redirectTo);
  } catch (error) {
    errorMessage.value = resolveContextualErrorMessage(
      error,
      approved
        ? '提交授权确认失败，请稍后重试'
        : '提交拒绝决策失败，请稍后重试',
    );
  } finally {
    confirming.value = false;
  }
}

async function handleSwitchAccount(): Promise<void> {
  const targetReqId = currentAuthReqId.value || routeAuthReqId.value;
  await redirectToLoginForReauth(targetReqId);
}

async function handleGoProfile(): Promise<void> {
  await router.replace('/profile');
}

async function handleGoHome(): Promise<void> {
  await router.replace(preferences.app.defaultHomePath);
}

watch(
  () => routeAuthReqId.value,
  (nextId, prevId) => {
    if (nextId && nextId !== prevId && nextId !== currentAuthReqId.value) {
      void loadAuthorizationRequest();
    }
  },
);

onMounted(() => {
  void loadAuthorizationRequest();
});
</script>

<template>
  <main
    class="bg-background text-foreground flex min-h-screen flex-col items-center justify-center px-4 py-8"
    data-testid="sso-consent-page"
  >
    <div
      class="border-border bg-card w-full max-w-[460px] rounded-xl border p-6 shadow-lg"
    >
      <!-- 顶部品牌与身份源标识 -->
      <header
        class="border-border mb-5 flex items-center justify-between border-b pb-4"
      >
        <div class="flex items-center gap-2">
          <img
            v-if="preferences.logo.source"
            alt="Ateng Solid"
            class="size-6 object-contain"
            :src="preferences.logo.source"
          />
          <span class="text-foreground text-base font-semibold tracking-tight">
            Ateng Solid
          </span>
        </div>
        <span
          class="border-primary/30 bg-primary/10 text-primary inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium"
        >
          <LockKeyhole class="size-3" />
          <span>企业统一身份源</span>
        </span>
      </header>

      <!-- 加载态骨架 -->
      <div v-if="loading" class="py-4" data-testid="sso-consent-loading">
        <Skeleton active :paragraph="{ rows: 6 }" />
      </div>

      <!-- 错误提示态 -->
      <div
        v-else-if="errorMessage && !inspectData"
        class="flex flex-col gap-4"
        data-testid="sso-consent-error"
      >
        <Alert
          show-icon
          :title="errorMessage"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-wrap items-center justify-end gap-2">
          <Button
            v-if="routeAuthReqId"
            data-testid="sso-consent-retry-btn"
            variant="outlined"
            @click="loadAuthorizationRequest"
          >
            <template #icon>
              <RotateCw class="size-3.5" />
            </template>
            重新检测
          </Button>
          <Button
            v-if="authStore.hasAccessibleMenus"
            data-testid="sso-consent-home-btn"
            @click="handleGoHome"
          >
            返回工作台
          </Button>
          <Button
            data-testid="sso-consent-profile-btn"
            @click="handleGoProfile"
          >
            个人中心
          </Button>
          <Button
            data-testid="sso-consent-switch-account-btn"
            type="primary"
            variant="outlined"
            @click="handleSwitchAccount"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:switch-button" />
            </template>
            切换账号
          </Button>
        </div>
      </div>

      <!-- 授权确认卡片主内容 -->
      <div v-else-if="inspectData" class="flex flex-col gap-4">
        <div class="flex items-start gap-3">
          <img
            v-if="safeLogoUrl"
            :alt="`${inspectData.clientName || inspectData.clientId} 应用图标`"
            class="border-border size-11 shrink-0 rounded-lg border object-contain p-1"
            :src="safeLogoUrl"
            @error="logoLoadFailed = true"
          />
          <div
            v-else
            aria-hidden="true"
            class="border-primary/30 bg-primary/10 text-primary flex size-11 shrink-0 items-center justify-center rounded-lg border text-base font-bold"
          >
            {{ clientMonogram }}
          </div>

          <div class="min-w-0 flex-1">
            <h1
              class="text-foreground m-0 text-base font-semibold leading-snug"
            >
              授权「{{
                inspectData.clientName || inspectData.clientId
              }}」登录您的账号
            </h1>
            <div class="text-muted-foreground mt-1 font-mono text-xs">
              {{ inspectData.clientId }}
            </div>
            <p
              v-if="inspectData.description"
              class="text-muted-foreground mt-1.5 mb-0 text-xs leading-relaxed"
            >
              {{ inspectData.description }}
            </p>
          </div>
        </div>

        <!-- 当前登录主体摘要 -->
        <div
          class="border-border bg-muted/40 flex items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-xs"
          data-testid="sso-consent-account-box"
        >
          <div class="min-w-0 flex-1">
            <div class="text-muted-foreground">当前已登录身份</div>
            <div
              class="text-foreground mt-0.5 flex flex-wrap items-center gap-1.5 font-medium"
            >
              <span class="font-mono">
                {{
                  inspectData.username || authStore.profile?.username || '--'
                }}
              </span>
              <Tag
                v-if="inspectData.tenantCode"
                class="font-mono"
                color="default"
              >
                租户 {{ inspectData.tenantCode }}
              </Tag>
            </div>
          </div>
          <Button
            data-testid="sso-consent-switch-account-btn"
            size="small"
            type="link"
            @click="handleSwitchAccount"
          >
            切换账号
          </Button>
        </div>

        <!-- 权限勾选清单 -->
        <section
          aria-labelledby="consent-scopes-heading"
          class="flex flex-col gap-2"
        >
          <div class="flex items-center justify-between">
            <h2
              id="consent-scopes-heading"
              class="text-foreground m-0 text-[13px] font-medium"
            >
              该应用申请访问以下账号信息
            </h2>
            <span class="text-muted-foreground text-xs">请确认授权范围</span>
          </div>

          <CheckboxGroup
            v-model:value="selectedScopes"
            class="flex flex-col gap-2"
            data-testid="sso-consent-scope-group"
          >
            <div
              v-for="item in scopeItems"
              :key="item.scope"
              class="border-border bg-card flex items-start gap-2 rounded-md border px-3 py-2.5"
            >
              <Checkbox
                :data-testid="`sso-consent-scope-${item.scope}`"
                :disabled="item.scope === 'openid' || confirming"
                :value="item.scope"
              >
                <div class="flex flex-col gap-0.5 whitespace-normal">
                  <div
                    class="text-foreground flex items-center gap-1.5 text-[13px] font-medium"
                  >
                    <span>{{ item.label }}</span>
                    <Tag v-if="item.scope === 'openid'" color="processing">
                      必选
                    </Tag>
                  </div>
                  <span class="text-muted-foreground text-xs leading-normal">
                    {{ item.description }}
                  </span>
                </div>
              </Checkbox>
            </div>
          </CheckboxGroup>

          <p
            v-if="inspectData.rememberableScopes.length > 0"
            class="text-muted-foreground m-0 text-xs leading-relaxed"
          >
            批准后将为您记住本次授权范围，后续登录免重复确认；您可随时在个人中心撤销授权。
          </p>
        </section>

        <Alert
          v-if="errorMessage"
          data-testid="sso-consent-submit-error"
          show-icon
          :title="errorMessage"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button
            data-testid="sso-consent-deny-btn"
            :disabled="confirming"
            html-type="button"
            @click="handleDecision(false)"
          >
            拒绝授权
          </Button>
          <Button
            data-testid="sso-consent-approve-btn"
            :disabled="!canApprove"
            html-type="button"
            :loading="confirming"
            type="primary"
            @click="handleDecision(true)"
          >
            同意并授权登录
          </Button>
        </div>
      </div>
    </div>
  </main>
</template>
