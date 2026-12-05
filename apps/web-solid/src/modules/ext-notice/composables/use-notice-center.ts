import type { EffectScope } from 'vue';

import type { NoticeInboxVO, NoticeSseEnvelopeVO } from '../api/notice';

import { effectScope, readonly, ref, watch } from 'vue';

import { useAppConfig } from '@vben/hooks';
import { useAccessStore } from '@vben/stores';

import { notification } from 'antdv-next';

import {
  AUTH_TOKEN_HEADER,
  BIZ_TENANT_UNAVAILABLE,
  HTTP_STATUS_UNAUTHORIZED,
  TENANT_ID_HEADER,
} from '#/api';
import { useAuthStore, useTenantStore } from '#/store';

import {
  getNoticeUnreadCountApi,
  getRecentNoticeInboxApi,
  hideInboxNoticeApi,
  markAllNoticesReadApi,
  markNoticeReadApi,
} from '../api/notice';
import {
  createSseFrameParser,
  NOTICE_POLL_INTERVAL_MS,
  NOTICE_REALTIME_FORBIDDEN_CODE,
  NOTICE_SSE_STREAM_PATH,
  parseNoticeSseEnvelope,
  RECENT_INBOX_LIMIT,
  resolveNoticeTypeMeta,
} from '../notice-helper';

/**
 * VBen 通知中心模块级会话作用域 SSE 单例与未读状态协调器：
 * - 通过 `fetch + ReadableStream` 发起流式连接，认证令牌与锁定 `ownerTenantId` 仅通过请求头传递（严禁 Query 传参）；
 * - 忽略 `tenantStore.switching` 瞬态抖动，确保超管切入观察租户期间流不断连；
 * - 仅在登出、`401`/`101005` 或稳定态下移除 `notice` / 零菜单时断开；
 * - 未启用实时（`111009`）或断线降级时，静默切换为窗口聚焦与 `60s` 周期校准未读数。
 *
 * @author Ateng
 * @since 2026-12-05
 */

export type NoticeRealtimeStatus =
  | 'connected'
  | 'connecting'
  | 'degraded'
  | 'disabled'
  | 'idle';

const RECONNECT_BACKOFF_MS = [3000, 6000, 15_000, 30_000, 60_000] as const;

const unreadCount = ref<number>(0);
const recentItems = ref<NoticeInboxVO[]>([]);
const recentLoading = ref<boolean>(false);
const connectionStatus = ref<NoticeRealtimeStatus>('idle');
const lastIncomingEnvelope = ref<NoticeSseEnvelopeVO | null>(null);

let watcherScope: EffectScope | null = null;
let activeSessionKey: null | string = null;
let abortController: AbortController | null = null;
let reconnectTimer: null | ReturnType<typeof setTimeout> = null;
let pollTimer: null | ReturnType<typeof setInterval> = null;
let focusListenersBound = false;
let realtimeForbiddenByServer = false;
let terminalAuthStopped = false;
let reconnectAttempt = 0;
let unreadSyncInFlight: null | Promise<number> = null;

function isFetchAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function buildSseStreamUrl(): string {
  const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);
  const baseUrl = (apiURL || '').trim().replace(/\/+$/, '');
  return `${baseUrl}${NOTICE_SSE_STREAM_PATH}`;
}

function clearReconnectTimer(): void {
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function stopFallbackPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (
    focusListenersBound &&
    typeof window !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    window.removeEventListener('focus', handleFocusOrVisibleSync);
    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChangeSync,
    );
    focusListenersBound = false;
  }
}

function abortActiveStream(): void {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
}

function stopStreamAndTimers(): void {
  clearReconnectTimer();
  stopFallbackPolling();
  abortActiveStream();
}

function teardownSessionState(): void {
  stopStreamAndTimers();
  activeSessionKey = null;
  realtimeForbiddenByServer = false;
  terminalAuthStopped = false;
  reconnectAttempt = 0;
  unreadCount.value = 0;
  recentItems.value = [];
  recentLoading.value = false;
  lastIncomingEnvelope.value = null;
  connectionStatus.value = 'idle';
}

function handleFocusOrVisibleSync(): void {
  if (!activeSessionKey || terminalAuthStopped) {
    return;
  }
  if (
    connectionStatus.value === 'degraded' ||
    connectionStatus.value === 'disabled'
  ) {
    void refreshUnreadCount();
  }
}

function handleVisibilityChangeSync(): void {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible'
  ) {
    handleFocusOrVisibleSync();
  }
}

function ensureFallbackPolling(mode: 'degraded' | 'disabled'): void {
  connectionStatus.value = mode;
  if (
    !focusListenersBound &&
    typeof window !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    window.addEventListener('focus', handleFocusOrVisibleSync);
    document.addEventListener('visibilitychange', handleVisibilityChangeSync);
    focusListenersBound = true;
  }
  if (pollTimer === null) {
    pollTimer = setInterval(() => {
      void refreshUnreadCount();
    }, NOTICE_POLL_INTERVAL_MS);
  }
}

function scheduleReconnect(
  token: string,
  ownerTenantId: string,
  sessionKey: string,
): void {
  if (
    reconnectTimer !== null ||
    terminalAuthStopped ||
    realtimeForbiddenByServer ||
    activeSessionKey !== sessionKey
  ) {
    return;
  }
  const delay =
    RECONNECT_BACKOFF_MS[
      Math.min(reconnectAttempt, RECONNECT_BACKOFF_MS.length - 1)
    ] ?? 60_000;
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (
      activeSessionKey === sessionKey &&
      !terminalAuthStopped &&
      !realtimeForbiddenByServer
    ) {
      void connectSseStream(token, ownerTenantId, sessionKey);
    }
  }, delay);
}

function emitIncomingNoticeToast(envelope: NoticeSseEnvelopeVO): void {
  const typeLabel = resolveNoticeTypeMeta(envelope.noticeType).label;
  notification.open({
    description: envelope.title,
    duration: 4.5,
    title: `新${typeLabel}`,
    type: envelope.level === 'URGENT' ? 'warning' : 'info',
  });
}

function handleIncomingEnvelope(envelope: NoticeSseEnvelopeVO): void {
  lastIncomingEnvelope.value = envelope;
  unreadCount.value += 1;
  emitIncomingNoticeToast(envelope);
  void refreshUnreadCount();
  if (recentItems.value.length > 0) {
    void refreshRecentNotices();
  }
}

async function resolveErrorPayloadCode(
  response: Response,
): Promise<null | number> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (
    !contentType.includes('application/json') &&
    !contentType.includes('text/plain')
  ) {
    return null;
  }
  try {
    const text = await response.text();
    if (!text.trim()) {
      return null;
    }
    const parsed = JSON.parse(text) as null | { code?: unknown };
    return parsed && typeof parsed.code === 'number' ? parsed.code : null;
  } catch {
    return null;
  }
}

async function connectSseStream(
  token: string,
  ownerTenantId: string,
  sessionKey: string,
): Promise<void> {
  if (
    !token ||
    terminalAuthStopped ||
    realtimeForbiddenByServer ||
    activeSessionKey !== sessionKey ||
    typeof fetch !== 'function'
  ) {
    return;
  }

  clearReconnectTimer();
  abortActiveStream();

  const controller = new AbortController();
  abortController = controller;
  connectionStatus.value = 'connecting';

  try {
    const response = await fetch(buildSseStreamUrl(), {
      headers: {
        [AUTH_TOKEN_HEADER]: token,
        [TENANT_ID_HEADER]: ownerTenantId,
        Accept: 'text/event-stream',
        'Cache-Control': 'no-cache',
      },
      method: 'GET',
      signal: controller.signal,
    });

    if (controller.signal.aborted || activeSessionKey !== sessionKey) {
      return;
    }

    if (response.status === HTTP_STATUS_UNAUTHORIZED) {
      terminalAuthStopped = true;
      stopStreamAndTimers();
      connectionStatus.value = 'idle';
      return;
    }

    const contentType =
      response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!response.ok || !contentType.includes('text/event-stream')) {
      const bizCode = await resolveErrorPayloadCode(response);
      if (controller.signal.aborted || activeSessionKey !== sessionKey) {
        return;
      }
      if (
        bizCode === HTTP_STATUS_UNAUTHORIZED ||
        bizCode === BIZ_TENANT_UNAVAILABLE
      ) {
        terminalAuthStopped = true;
        stopStreamAndTimers();
        connectionStatus.value = 'idle';
        return;
      }
      if (
        bizCode === NOTICE_REALTIME_FORBIDDEN_CODE ||
        response.status === 403
      ) {
        realtimeForbiddenByServer = true;
        ensureFallbackPolling('disabled');
        return;
      }
      ensureFallbackPolling('degraded');
      scheduleReconnect(token, ownerTenantId, sessionKey);
      return;
    }

    connectionStatus.value = 'connected';
    reconnectAttempt = 0;
    stopFallbackPolling();

    const reader = response.body?.getReader();
    if (!reader) {
      ensureFallbackPolling('degraded');
      scheduleReconnect(token, ownerTenantId, sessionKey);
      return;
    }

    const decoder = new TextDecoder('utf-8');
    const parser = createSseFrameParser((frame) => {
      if (frame.event !== 'notice') {
        return;
      }
      const envelope = parseNoticeSseEnvelope(frame.data);
      if (envelope) {
        handleIncomingEnvelope(envelope);
      }
    });

    while (true) {
      const { done, value } = await reader.read();
      if (controller.signal.aborted || activeSessionKey !== sessionKey) {
        break;
      }
      if (done) {
        parser.flush();
        break;
      }
      if (value) {
        parser.feed(decoder.decode(value, { stream: true }));
      }
    }

    if (
      !controller.signal.aborted &&
      activeSessionKey === sessionKey &&
      !terminalAuthStopped
    ) {
      ensureFallbackPolling('degraded');
      scheduleReconnect(token, ownerTenantId, sessionKey);
    }
  } catch (error) {
    if (
      isFetchAbortError(error) ||
      controller.signal.aborted ||
      activeSessionKey !== sessionKey
    ) {
      return;
    }
    ensureFallbackPolling('degraded');
    scheduleReconnect(token, ownerTenantId, sessionKey);
  } finally {
    if (abortController === controller) {
      abortController = null;
    }
  }
}

/**
 * 主动校准登录人归属租户下的未读通知总数。
 */
export async function refreshUnreadCount(): Promise<number> {
  if (!activeSessionKey || terminalAuthStopped) {
    return unreadCount.value;
  }
  if (unreadSyncInFlight) {
    return unreadSyncInFlight;
  }
  const task = getNoticeUnreadCountApi()
    .then((count) => {
      if (activeSessionKey && !terminalAuthStopped) {
        unreadCount.value = count;
      }
      return count;
    })
    .catch(() => unreadCount.value)
    .finally(() => {
      if (unreadSyncInFlight === task) {
        unreadSyncInFlight = null;
      }
    });
  unreadSyncInFlight = task;
  return task;
}

/**
 * 拉取最近 8 条通知列表供顶栏铃铛抽屉展示。
 */
export async function refreshRecentNotices(
  limit = RECENT_INBOX_LIMIT,
): Promise<NoticeInboxVO[]> {
  if (!activeSessionKey || terminalAuthStopped) {
    return [];
  }
  recentLoading.value = true;
  try {
    const items = await getRecentNoticeInboxApi(limit);
    if (activeSessionKey && !terminalAuthStopped) {
      recentItems.value = items;
    }
    return items;
  } catch {
    return recentItems.value;
  } finally {
    recentLoading.value = false;
  }
}

/**
 * 在详情自动已读或单条标为已读后，同步刷新内存最近列表与角标计数。
 */
export function applyLocalNoticeRead(id: string): void {
  const target = recentItems.value.find((item) => item.id === id);
  if (target && target.isRead === 0) {
    unreadCount.value = Math.max(0, unreadCount.value - 1);
  }
  recentItems.value = recentItems.value.map((item) =>
    item.id === id ? { ...item, isRead: 1 } : item,
  );
}

/**
 * 将单条通知标记为已读并刷新角标。
 */
export async function markOneNoticeRead(id: string): Promise<void> {
  await markNoticeReadApi(id);
  applyLocalNoticeRead(id);
  await refreshUnreadCount();
}

/**
 * 一键全部已读并收敛角标与最近列表状态。
 */
export async function markAllInboxNoticesRead(): Promise<void> {
  await markAllNoticesReadApi();
  unreadCount.value = 0;
  recentItems.value = recentItems.value.map((item) => ({ ...item, isRead: 1 }));
}

/**
 * 从个人收件箱隐藏移除指定通知（不伪造已读，并校准未读计数）。
 */
export async function hideOneInboxNotice(id: string): Promise<void> {
  const target = recentItems.value.find((item) => item.id === id);
  await hideInboxNoticeApi(id);
  if (target && target.isRead === 0) {
    unreadCount.value = Math.max(0, unreadCount.value - 1);
  }
  recentItems.value = recentItems.value.filter((item) => item.id !== id);
  await refreshUnreadCount();
}

function ensureSessionWatcher(): void {
  if (watcherScope) {
    return;
  }
  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const tenantStore = useTenantStore();

  watcherScope = effectScope(true);
  watcherScope.run(() => {
    watch(
      () => ({
        accessChecked: accessStore.isAccessChecked,
        authenticated: authStore.isAuthenticated,
        hasMenus: authStore.hasAccessibleMenus,
        hasNotice: authStore.hasExtension('notice'),
        initialized: authStore.isInitialized,
        ownerTenantId: tenantStore.ownerTenantId,
        switching: tenantStore.switching,
        token: accessStore.accessToken,
      }),
      (state) => {
        if (!state.authenticated || !state.token) {
          teardownSessionState();
          return;
        }
        // 超管切换工作租户期间的瞬态 switching=true 严禁打断 SSE 或清空个人未读状态
        if (state.switching) {
          return;
        }
        if (!state.initialized || !state.accessChecked) {
          return;
        }
        if (!state.hasMenus || !state.hasNotice) {
          teardownSessionState();
          return;
        }

        const nextKey = `${state.token}::${state.ownerTenantId}`;
        if (activeSessionKey !== nextKey) {
          stopStreamAndTimers();
          activeSessionKey = nextKey;
          realtimeForbiddenByServer = false;
          terminalAuthStopped = false;
          reconnectAttempt = 0;
          unreadCount.value = 0;
          recentItems.value = [];
          void refreshUnreadCount();
          void connectSseStream(state.token, state.ownerTenantId, nextKey);
          return;
        }

        if (
          connectionStatus.value === 'idle' &&
          !terminalAuthStopped &&
          !realtimeForbiddenByServer
        ) {
          void connectSseStream(state.token, state.ownerTenantId, nextKey);
        }
      },
      { immediate: true },
    );
  });
}

/**
 * 订阅 VBen 通知中心模块级单例状态与操作句柄。
 */
export function useNoticeCenter() {
  ensureSessionWatcher();
  return {
    applyLocalNoticeRead,
    connectionStatus: readonly(connectionStatus),
    hideOneInboxNotice,
    lastIncomingEnvelope: readonly(lastIncomingEnvelope),
    markAllInboxNoticesRead,
    markOneNoticeRead,
    recentItems: readonly(recentItems),
    recentLoading: readonly(recentLoading),
    refreshRecentNotices,
    refreshUnreadCount,
    unreadCount: readonly(unreadCount),
  };
}

/**
 * 专供 Vitest 单元测试隔离清理全局观察器、流与定时器。
 */
export function resetNoticeCenterForTest(): void {
  if (watcherScope) {
    watcherScope.stop();
    watcherScope = null;
  }
  unreadSyncInFlight = null;
  teardownSessionState();
}
