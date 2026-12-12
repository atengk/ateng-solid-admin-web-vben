import type {
  ScreenMetricsFramePayload,
  ScreenOfflineFramePayload,
  ScreenPublishedFramePayload,
  ScreenSnapshotVO,
  ScreenWidgetMetricResultVO,
  ScreenWsTicketVO,
} from '../api/types';

import { onScopeDispose, readonly, ref } from 'vue';

import { useEventListener, useIntervalFn, useWebSocket } from '@vueuse/core';

import {
  extractErrorCode,
  isScreenUnavailableCode,
  resolveScreenUnavailableMessage,
  resolveWebSocketUrl,
  SCREEN_ERROR_CODES,
  WS_CLOSE_KICKED_OUT,
} from '../screen-helper';

/**
 * VBen 实时大屏运行态与公开投屏传输协调状态机（复用 `@vueuse/core` `useWebSocket`）：
 * - 首帧批量快照秒开；
 * - 按 `realtimeEnabled` 自动协商 WS（`ping`/`pong` 心跳、`$subscribe` 重连复订、`rAF` 批刷与抖动退避）或 `visibilitychange` 轮询；
 * - 断线重连期自动切入受 `document.visibilitychange` 控制的降级轮询；
 * - 收到 `4002` 踢断或 `screen:offline` / 不可用业务码立即停重连并切入停播态。
 *
 * @author Ateng
 * @since 2026-12-12
 */

export type ScreenLiveConnectionState =
  | 'connecting'
  | 'idle'
  | 'live'
  | 'polling'
  | 'reconnecting'
  | 'stopped'
  | 'unavailable';

export interface ScreenLiveStreamStartConfig {
  fetchSnapshot: () => Promise<ScreenSnapshotVO>;
  groupId: string;
  initialWsTicket?: null | string;
  issueWsTicket: () => Promise<ScreenWsTicketVO>;
  onPublished?: (payload: ScreenPublishedFramePayload) => Promise<void> | void;
  pollIntervalMs: number;
  realtimeEnabled: boolean;
  wsPath: string;
}

interface RealtimeEnvelope<T = unknown> {
  data?: T;
  event?: string;
  id?: string;
  type?: string;
}

const RECONNECT_BASE_DELAY_MS = 1500;
const RECONNECT_MAX_DELAY_MS = 15_000;
const RECONNECT_JITTER_RATIO = 0.3;

function isPageVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState !== 'hidden';
}

function computeBackoffDelayMs(attempt: number): number {
  const exp = Math.min(
    RECONNECT_MAX_DELAY_MS,
    RECONNECT_BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1),
  );
  const jitter = (Math.random() * 2 - 1) * RECONNECT_JITTER_RATIO * exp;
  return Math.max(500, Math.round(exp + jitter));
}

function parseEnvelope(raw: unknown): null | RealtimeEnvelope {
  if (typeof raw !== 'string') {
    if (raw && typeof raw === 'object') {
      return raw;
    }
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'pong') {
    return null;
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 创建大屏运行态与公开投屏共用的 WS + 可见性降级轮询协调器。
 */
export function useScreenLiveStream() {
  const connectionState = ref<ScreenLiveConnectionState>('idle');
  const unavailableCode = ref<null | number>(null);
  const unavailableMessage = ref<string>('');
  const metricsByWidgetKey = ref<Record<string, ScreenWidgetMetricResultVO>>(
    {},
  );
  const snapshotLoaded = ref<boolean>(false);
  const lastUpdatedAt = ref<string>('');
  const wsUrlRef = ref<string | undefined>(undefined);

  let activeConfig: null | ScreenLiveStreamStartConfig = null;
  let pendingInitialTicket: null | string = null;
  let pollTimer: null | ReturnType<typeof setInterval> = null;
  let reconnectTimer: null | ReturnType<typeof setTimeout> = null;
  let rafFlushId: null | number = null;
  let rafFallbackTimer: null | ReturnType<typeof setTimeout> = null;
  let reconnectAttempt = 0;
  let sessionGeneration = 0;
  let manualClosing = false;
  const queuedMetrics = new Map<string, ScreenWidgetMetricResultVO>();

  function isUnavailableState(): boolean {
    return connectionState.value === 'unavailable';
  }

  function isTerminatedState(): boolean {
    return (
      connectionState.value === 'unavailable' ||
      connectionState.value === 'stopped'
    );
  }

  function clearPollTimer(): void {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function clearReconnectTimer(): void {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function clearRafFlush(): void {
    if (rafFlushId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafFlushId);
    }
    rafFlushId = null;
    if (rafFallbackTimer !== null) {
      clearTimeout(rafFallbackTimer);
      rafFallbackTimer = null;
    }
    queuedMetrics.clear();
  }

  function applyMetricItems(
    items: readonly ScreenWidgetMetricResultVO[],
    sampledAt?: string,
  ): void {
    if (!Array.isArray(items) || items.length === 0) {
      return;
    }
    const nextMap: Record<string, ScreenWidgetMetricResultVO> = {
      ...metricsByWidgetKey.value,
    };
    let latestTime = sampledAt || lastUpdatedAt.value;
    for (const item of items) {
      if (item?.widgetKey) {
        nextMap[item.widgetKey] = item;
        if (item.sampledAt) {
          latestTime = item.sampledAt;
        }
      }
    }
    metricsByWidgetKey.value = nextMap;
    if (latestTime) {
      lastUpdatedAt.value = latestTime;
    }
  }

  function flushQueuedMetrics(): void {
    rafFlushId = null;
    if (rafFallbackTimer !== null) {
      clearTimeout(rafFallbackTimer);
      rafFallbackTimer = null;
    }
    if (queuedMetrics.size === 0) {
      return;
    }
    const batch = [...queuedMetrics.values()];
    queuedMetrics.clear();
    applyMetricItems(batch);
  }

  function enqueueMetricBatch(
    items: readonly ScreenWidgetMetricResultVO[],
  ): void {
    if (!Array.isArray(items) || items.length === 0) {
      return;
    }
    for (const item of items) {
      if (item?.widgetKey) {
        queuedMetrics.set(item.widgetKey, item);
      }
    }
    if (rafFlushId !== null || rafFallbackTimer !== null) {
      return;
    }
    if (typeof requestAnimationFrame === 'function') {
      rafFlushId = requestAnimationFrame(() => {
        flushQueuedMetrics();
      });
      return;
    }
    rafFallbackTimer = setTimeout(() => {
      flushQueuedMetrics();
    }, 16);
  }

  function closeSocketSafely(code = 1000, reason = 'client_stop'): void {
    manualClosing = true;
    try {
      ws.close(code, reason);
    } catch {
      // 忽略连接尚未就绪时的关闭异常
    }
  }

  function markUnavailable(code?: number, reason?: string): void {
    clearPollTimer();
    clearReconnectTimer();
    clearRafFlush();
    activeConfig = null;
    pendingInitialTicket = null;
    unavailableCode.value = code ?? null;
    unavailableMessage.value = resolveScreenUnavailableMessage(code, reason);
    connectionState.value = 'unavailable';
    closeSocketSafely(1000, 'screen_unavailable');
  }

  function handleTransportError(error: unknown): boolean {
    const code = extractErrorCode(error);
    if (isScreenUnavailableCode(code)) {
      markUnavailable(code);
      return true;
    }
    return false;
  }

  function syncPollingSchedule(): void {
    clearPollTimer();
    if (!activeConfig) {
      return;
    }
    if (
      connectionState.value !== 'polling' &&
      connectionState.value !== 'reconnecting'
    ) {
      return;
    }
    if (!isPageVisible()) {
      return;
    }
    pollTimer = setInterval(
      () => {
        if (isPageVisible()) {
          void refreshSnapshot();
        }
      },
      Math.max(1000, activeConfig.pollIntervalMs),
    );
  }

  async function refreshSnapshot(): Promise<boolean> {
    if (!activeConfig || isTerminatedState()) {
      return false;
    }
    const expectedGen = sessionGeneration;
    try {
      const snapshot = await activeConfig.fetchSnapshot();
      if (expectedGen !== sessionGeneration) {
        return false;
      }
      applyMetricItems(snapshot.items, snapshot.sampledAt);
      snapshotLoaded.value = true;
      return true;
    } catch (error) {
      if (expectedGen === sessionGeneration) {
        handleTransportError(error);
      }
      return false;
    }
  }

  function sendSubscribeFrame(): void {
    if (!activeConfig) {
      return;
    }
    const frame = JSON.stringify({
      data: { groupId: activeConfig.groupId },
      event: '$subscribe',
      id: `sub-${Date.now().toString(36)}`,
    });
    ws.send(frame);
  }

  async function connectWithFreshTicket(expectedGen: number): Promise<void> {
    if (
      !activeConfig ||
      expectedGen !== sessionGeneration ||
      isTerminatedState()
    ) {
      return;
    }
    let ticketUrl: string;
    if (pendingInitialTicket) {
      const ticket = pendingInitialTicket;
      pendingInitialTicket = null;
      ticketUrl = resolveWebSocketUrl(activeConfig.wsPath, ticket);
    } else {
      try {
        const issued = await activeConfig.issueWsTicket();
        if (
          expectedGen !== sessionGeneration ||
          !activeConfig ||
          isTerminatedState()
        ) {
          return;
        }
        ticketUrl = resolveWebSocketUrl(
          issued.wsPath || activeConfig.wsPath,
          issued.ticket,
        );
      } catch (error) {
        if (expectedGen !== sessionGeneration) {
          return;
        }
        const code = extractErrorCode(error);
        if (code === SCREEN_ERROR_CODES.REALTIME_DISABLED) {
          connectionState.value = 'polling';
          syncPollingSchedule();
          return;
        }
        if (isScreenUnavailableCode(code)) {
          handleTransportError(error);
          return;
        }
        scheduleReconnect(expectedGen);
        return;
      }
    }

    if (
      expectedGen !== sessionGeneration ||
      !activeConfig ||
      isTerminatedState()
    ) {
      return;
    }
    manualClosing = false;
    wsUrlRef.value = ticketUrl;
    ws.open();
  }

  function scheduleReconnect(expectedGen: number): void {
    clearReconnectTimer();
    if (
      !activeConfig ||
      expectedGen !== sessionGeneration ||
      isTerminatedState()
    ) {
      return;
    }
    reconnectAttempt += 1;
    const delayMs = computeBackoffDelayMs(reconnectAttempt);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connectWithFreshTicket(expectedGen);
    }, delayMs);
  }

  const ws = useWebSocket<string>(wsUrlRef, {
    autoClose: true,
    autoConnect: false,
    autoReconnect: false,
    heartbeat: {
      message: 'ping',
      pongTimeout: 8000,
      responseMessage: 'pong',
      scheduler: (cb) => useIntervalFn(cb, 25_000, { immediate: false }),
    },
    immediate: false,
    onConnected: () => {
      if (!activeConfig || isTerminatedState()) {
        return;
      }
      reconnectAttempt = 0;
      clearReconnectTimer();
      clearPollTimer();
      connectionState.value = 'live';
      sendSubscribeFrame();
    },
    onDisconnected: (_socket, event) => {
      if (manualClosing || !activeConfig || isTerminatedState()) {
        return;
      }
      if (event.code === WS_CLOSE_KICKED_OUT) {
        markUnavailable(
          SCREEN_ERROR_CODES.SHARE_REVOKED,
          event.reason || '连接已被管理员强退或大屏已下线',
        );
        return;
      }
      connectionState.value = 'reconnecting';
      syncPollingSchedule();
      scheduleReconnect(sessionGeneration);
    },
    onMessage: (_socket, event) => {
      if (!activeConfig || isTerminatedState()) {
        return;
      }
      const envelope = parseEnvelope(event.data);
      if (!envelope) {
        return;
      }
      const eventName = envelope.event ?? envelope.type;
      if (!eventName || eventName === 'pong') {
        return;
      }
      if (eventName === 'screen:metrics') {
        const payload = envelope.data as null | ScreenMetricsFramePayload;
        if (payload && Array.isArray(payload.items)) {
          enqueueMetricBatch(payload.items);
        }
        return;
      }
      if (eventName === 'screen:published') {
        const payload = envelope.data as null | ScreenPublishedFramePayload;
        if (payload && activeConfig.onPublished) {
          void activeConfig.onPublished(payload);
        }
        return;
      }
      if (eventName === 'screen:offline') {
        const payload = envelope.data as null | ScreenOfflineFramePayload;
        markUnavailable(
          SCREEN_ERROR_CODES.OFFLINE,
          payload?.status === 'OFFLINE'
            ? '大屏已下线，实时播控已停止'
            : undefined,
        );
      }
    },
  });

  if (typeof document !== 'undefined') {
    useEventListener(document, 'visibilitychange', () => {
      if (!activeConfig || isTerminatedState()) {
        return;
      }
      if (!isPageVisible()) {
        clearPollTimer();
        return;
      }
      if (
        connectionState.value === 'polling' ||
        connectionState.value === 'reconnecting'
      ) {
        void refreshSnapshot();
        syncPollingSchedule();
      }
    });
  }

  /**
   * 启动大屏数据流（先出首帧快照，再按 `realtimeEnabled` 协商 WS 或可见性降级轮询）。
   */
  async function start(config: ScreenLiveStreamStartConfig): Promise<void> {
    stop();
    sessionGeneration += 1;
    const expectedGen = sessionGeneration;

    activeConfig = config;
    pendingInitialTicket = config.initialWsTicket?.trim() || null;
    reconnectAttempt = 0;
    unavailableCode.value = null;
    unavailableMessage.value = '';
    snapshotLoaded.value = false;
    connectionState.value = config.realtimeEnabled ? 'connecting' : 'polling';

    const ok = await refreshSnapshot();
    if (expectedGen !== sessionGeneration || !activeConfig) {
      return;
    }
    if (!ok && isUnavailableState()) {
      return;
    }

    if (!config.realtimeEnabled) {
      connectionState.value = 'polling';
      syncPollingSchedule();
      return;
    }

    await connectWithFreshTicket(expectedGen);
  }

  /**
   * 主动停止全部 WS 连接、重连调度、帧缓冲与轮询定时器。
   */
  function stop(): void {
    sessionGeneration += 1;
    clearPollTimer();
    clearReconnectTimer();
    clearRafFlush();
    pendingInitialTicket = null;
    activeConfig = null;
    wsUrlRef.value = undefined;
    closeSocketSafely(1000, 'client_stop');
    connectionState.value = 'stopped';
  }

  onScopeDispose(() => {
    stop();
  });

  return {
    connectionState: readonly(connectionState),
    lastUpdatedAt: readonly(lastUpdatedAt),
    markUnavailable,
    metricsByWidgetKey: readonly(metricsByWidgetKey),
    refreshSnapshot,
    snapshotLoaded: readonly(snapshotLoaded),
    start,
    stop,
    unavailableCode: readonly(unavailableCode),
    unavailableMessage: readonly(unavailableMessage),
    wsStatus: ws.status,
  };
}
