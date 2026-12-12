<script lang="ts" setup>
import type { PublicScreenMetaVO, PublicScreenUnlockVO } from '../api/types';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import { Alert, Button, InputPassword, Result, Skeleton } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getPublicScreenMetaApi,
  getPublicScreenSnapshotApi,
  issuePublicScreenWsTicketApi,
  unlockPublicScreenApi,
} from '../api/screen-public';
import ScreenRuntimeStage from '../components/screen-runtime-stage.vue';
import { useScreenLiveStream } from '../composables/use-screen-live-stream';
import {
  computeScreenPollIntervalMs,
  extractErrorCode,
  extractLockoutSeconds,
  isScreenUnavailableCode,
  normalizeScreenSchema,
  resolveScreenUnavailableMessage,
  SCREEN_ERROR_CODES,
} from '../screen-helper';

/**
 * VBen 公开免登录受控大屏投屏页（`/screen/share/:shareToken`，`ignoreAccess: true`）：
 * 两步解锁（`meta -> unlock`），`shareAccessToken` 严格仅存组件易失性内存；
 * 解锁后首帧快照秒开并复用 `@vueuse/core` WS 推流与可见性控制轮询；
 * 收到 `4002` 踢断、下线或撤销状态码立即清空凭证并展示停播态。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ExtScreenPublicShare' });

const route = useRoute();
const liveStream = useScreenLiveStream();

const loadingMeta = ref<boolean>(true);
const unlocking = ref<boolean>(false);
const meta = ref<null | PublicScreenMetaVO>(null);
const unlockedData = ref<null | PublicScreenUnlockVO>(null);
const shareAccessToken = ref<string>('');
const passcodeInput = ref<string>('');
const unlockErrorMessage = ref<string>('');
const fatalUnavailableMessage = ref<string>('');
const lockoutRemainingSeconds = ref<number>(0);

let lockoutTimer: null | ReturnType<typeof setInterval> = null;

const shareToken = computed<string>(() =>
  String(route.params.shareToken ?? '').trim(),
);

const normalizedSchema = computed(() =>
  normalizeScreenSchema(unlockedData.value?.schema),
);

const isUnavailable = computed<boolean>(
  () =>
    Boolean(fatalUnavailableMessage.value) ||
    liveStream.connectionState.value === 'unavailable',
);

const unavailableDescription = computed<string>(
  () =>
    liveStream.unavailableMessage.value ||
    fatalUnavailableMessage.value ||
    '该投屏分享已被管理员撤销、已过期或大屏已下线',
);

watch(
  () => liveStream.connectionState.value,
  (state) => {
    if (state === 'unavailable' && shareAccessToken.value) {
      shareAccessToken.value = '';
    }
  },
);

const lockoutBannerText = computed<string>(() => {
  const sec = lockoutRemainingSeconds.value;
  if (sec <= 0) {
    return '';
  }
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const formatted =
    mins > 0 ? `${mins} 分 ${String(rem).padStart(2, '0')} 秒` : `${rem} 秒`;
  return `查看口令连续输错次数过多，已触发安全锁定，请于 ${formatted} 后重试`;
});

function clearLockoutTimer(): void {
  if (lockoutTimer !== null) {
    clearInterval(lockoutTimer);
    lockoutTimer = null;
  }
}

function startLockoutCountdown(seconds: number): void {
  clearLockoutTimer();
  lockoutRemainingSeconds.value = Math.max(1, Math.trunc(seconds));
  lockoutTimer = setInterval(() => {
    if (lockoutRemainingSeconds.value <= 1) {
      lockoutRemainingSeconds.value = 0;
      clearLockoutTimer();
      return;
    }
    lockoutRemainingSeconds.value -= 1;
  }, 1000);
}

async function performUnlock(passcode?: string): Promise<void> {
  if (
    !shareToken.value ||
    unlocking.value ||
    lockoutRemainingSeconds.value > 0
  ) {
    return;
  }
  unlocking.value = true;
  unlockErrorMessage.value = '';
  try {
    const unlocked = await unlockPublicScreenApi(
      shareToken.value,
      passcode ? { passcode } : {},
    );
    shareAccessToken.value = unlocked.shareAccessToken;
    unlockedData.value = unlocked;
    clearLockoutTimer();
    lockoutRemainingSeconds.value = 0;

    const cleanSchema = normalizeScreenSchema(unlocked.schema);
    await liveStream.start({
      fetchSnapshot: () =>
        getPublicScreenSnapshotApi(shareToken.value, shareAccessToken.value),
      groupId: unlocked.groupId,
      initialWsTicket: unlocked.wsTicket,
      issueWsTicket: () =>
        issuePublicScreenWsTicketApi(shareToken.value, shareAccessToken.value),
      onPublished: async () => {
        const refreshed = await unlockPublicScreenApi(
          shareToken.value,
          passcodeInput.value.trim()
            ? { passcode: passcodeInput.value.trim() }
            : {},
        );
        shareAccessToken.value = refreshed.shareAccessToken;
        unlockedData.value = refreshed;
        await liveStream.refreshSnapshot();
      },
      pollIntervalMs: computeScreenPollIntervalMs(cleanSchema),
      realtimeEnabled: unlocked.realtimeEnabled,
      wsPath: unlocked.wsPath || '/public/ext/screen/ws',
    });
  } catch (error) {
    const code = extractErrorCode(error);
    if (code === SCREEN_ERROR_CODES.PASSCODE_LOCKED || code === 429) {
      startLockoutCountdown(extractLockoutSeconds(error));
      unlockErrorMessage.value = '连续输错口令触发保护锁定';
      return;
    }
    if (code === SCREEN_ERROR_CODES.PASSCODE_INVALID) {
      unlockErrorMessage.value = '查看口令不正确，请核对后重试';
      return;
    }
    if (isScreenUnavailableCode(code)) {
      shareAccessToken.value = '';
      unlockedData.value = null;
      fatalUnavailableMessage.value = resolveScreenUnavailableMessage(code);
      return;
    }
    unlockErrorMessage.value = resolveContextualErrorMessage(
      error,
      '解锁投屏失败，请稍后重试',
    );
  } finally {
    unlocking.value = false;
  }
}

async function initSharePage(): Promise<void> {
  if (!shareToken.value) {
    fatalUnavailableMessage.value = '投屏链接参数无效';
    loadingMeta.value = false;
    return;
  }
  loadingMeta.value = true;
  fatalUnavailableMessage.value = '';
  try {
    const loadedMeta = await getPublicScreenMetaApi(shareToken.value);
    meta.value = loadedMeta;
    if (!loadedMeta.passcodeRequired) {
      await performUnlock();
    }
  } catch (error) {
    const code = extractErrorCode(error);
    fatalUnavailableMessage.value = resolveScreenUnavailableMessage(
      code,
      resolveContextualErrorMessage(error, '加载投屏分享信息失败'),
    );
  } finally {
    loadingMeta.value = false;
  }
}

function handlePasscodeSubmit(): void {
  const trimmed = passcodeInput.value.trim();
  if (!trimmed) {
    unlockErrorMessage.value = '请输入投屏查看口令';
    return;
  }
  void performUnlock(trimmed);
}

onMounted(() => {
  void initSharePage();
});

onBeforeUnmount(() => {
  clearLockoutTimer();
  shareAccessToken.value = '';
  liveStream.stop();
});
</script>

<template>
  <div
    v-if="loadingMeta"
    class="flex h-screen w-screen items-center justify-center bg-[#070b14] p-8"
  >
    <div class="w-full max-w-md">
      <Skeleton active :paragraph="{ rows: 5 }" />
    </div>
  </div>

  <div
    v-else-if="isUnavailable"
    class="share-dark-backdrop flex h-screen w-screen items-center justify-center p-6"
    data-testid="screen-share-unavailable-state"
  >
    <div
      class="share-glass-card w-full max-w-md rounded-xl border p-6 text-center"
    >
      <Result
        status="warning"
        :sub-title="unavailableDescription"
        title="投屏已停播或链接已失效"
      />
    </div>
  </div>

  <ScreenRuntimeStage
    v-else-if="unlockedData && shareAccessToken"
    :connection-state="liveStream.connectionState.value"
    :last-updated-at="liveStream.lastUpdatedAt.value"
    :metrics-map="liveStream.metricsByWidgetKey.value"
    mode-badge="公开投屏"
    :schema="normalizedSchema"
    :screen-name="unlockedData.screenName"
    :snapshot-loading="!liveStream.snapshotLoaded.value"
    @refresh="liveStream.refreshSnapshot"
  />

  <div
    v-else
    class="share-dark-backdrop flex h-screen w-screen items-center justify-center p-6"
  >
    <div
      class="share-glass-card w-full max-w-md rounded-xl border p-7"
      data-testid="screen-share-passcode-form"
    >
      <div class="mb-5 flex flex-col items-center text-center">
        <div
          class="mb-3 flex size-12 items-center justify-center rounded-full border border-sky-400/35 bg-sky-400/15 text-sky-400"
        >
          <IconifyIcon class="size-5" icon="ep:lock" />
        </div>
        <h1 class="m-0 text-lg font-semibold text-white">
          {{ meta?.screenName || '受控实时大屏' }}
        </h1>
        <p class="mt-1 mb-0 text-xs text-slate-300">
          {{
            meta?.shareName
              ? `分享入口：${meta.shareName} · 请输入查看口令解锁`
              : '请输入查看口令解锁投屏视图'
          }}
        </p>
      </div>

      <Alert
        v-if="lockoutRemainingSeconds > 0"
        class="mb-4"
        data-testid="screen-share-lockout-alert"
        show-icon
        :title="lockoutBannerText"
        type="error"
        variant="outlined"
      />

      <Alert
        v-else-if="unlockErrorMessage"
        class="mb-4"
        data-testid="screen-share-passcode-error"
        show-icon
        :title="unlockErrorMessage"
        type="warning"
        variant="outlined"
      />

      <form class="flex flex-col gap-4" @submit.prevent="handlePasscodeSubmit">
        <InputPassword
          v-model:value="passcodeInput"
          data-testid="screen-share-passcode-input"
          :disabled="unlocking || lockoutRemainingSeconds > 0"
          :maxlength="64"
          placeholder="请输入投屏查看口令"
          size="large"
          @press-enter="handlePasscodeSubmit"
        />

        <Button
          block
          data-testid="screen-share-unlock-btn"
          :disabled="lockoutRemainingSeconds > 0"
          :loading="unlocking"
          size="large"
          type="primary"
          @click="handlePasscodeSubmit"
        >
          {{
            lockoutRemainingSeconds > 0
              ? `已锁定 (${lockoutRemainingSeconds}s)`
              : '解锁进入大屏'
          }}
        </Button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.share-dark-backdrop {
  color: #f8fafc;
  color-scheme: dark;
  background: radial-gradient(circle at 50% 25%, #0f172a 0%, #070b14 75%);
}

.share-glass-card {
  background-color: rgb(15 23 42 / 84%);
  border-color: rgb(148 163 184 / 24%);
  box-shadow: 0 24px 48px rgb(0 0 0 / 45%);
  backdrop-filter: blur(14px);
}
</style>
