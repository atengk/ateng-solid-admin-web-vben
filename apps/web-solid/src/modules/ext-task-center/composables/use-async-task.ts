import type { Ref } from 'vue';

import { onScopeDispose, readonly, ref } from 'vue';

/**
 * 异步任务阶梯退避轮询状态机（零外部底座依赖，1:1 对称 `[U31]` `useAsyncTask` 契约）：
 * - 支持自定义阶梯退避间隔（默认 `[1000, 2000, 5000]`）；
 * - 支持 `visibilitychange` 页面隐藏自动暂停轮询，切回可见立即校准一次；
 * - 命中 `stopWhen` 终态条件或连续失败达 `maxConsecutiveErrors` 上限时自动停止；
 * - 作用域销毁时自动清理定时器、监听器与在途 `AbortController`。
 *
 * @author Ateng
 * @since 2026-12-15
 */

export const DEFAULT_POLL_BACKOFF_MS = [1000, 2000, 5000] as const;
const DEFAULT_MAX_CONSECUTIVE_ERRORS = 3;

export interface UseAsyncTaskOptions<T> {
  /** 轮询退避毫秒序列，到达末尾后持续沿用最终间隔 */
  backoff?: readonly number[];
  /** 拉取异步任务最新快照的请求函数（接收取消信号） */
  fetcher: (signal: AbortSignal) => Promise<T>;
  /** 启动时是否立即发首轮请求，默认 false（仅调度首段退避计时器） */
  immediatePoll?: boolean;
  /** 连续非中止异常触发自动停表的次数上限，默认 3 */
  maxConsecutiveErrors?: number;
  /** 单次拉取成功回调 */
  onData?: (data: T) => void;
  /** 单次拉取异常回调 */
  onError?: (error: unknown, consecutiveErrors: number) => void;
  /** 标签页隐藏时是否暂停轮询，恢复可见时立即校准一次，默认 true */
  pauseWhenHidden?: boolean;
  /** 判定是否到达终态并立即停止后续轮询的条件回调 */
  stopWhen?: (data: T) => boolean;
}

export interface UseAsyncTaskReturn<T> {
  active: Readonly<Ref<boolean>>;
  consecutiveErrors: Readonly<Ref<number>>;
  data: Readonly<Ref<null | T>>;
  error: Readonly<Ref<unknown>>;
  loading: Readonly<Ref<boolean>>;
  refresh: () => Promise<null | T>;
  start: () => void;
  stop: () => void;
}

function isAbortLikeError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) {
    return true;
  }
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.name === 'CanceledError')
  );
}

function isDocumentHidden(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return document.hidden || document.visibilityState === 'hidden';
}

/**
 * 构建自洽的异步任务退避轮询状态机实例。
 *
 * @param options 轮询配置参数
 * @returns 响应式状态只读视图与启动/停止/手动校准控制句柄
 */
export function useAsyncTask<T>(
  options: UseAsyncTaskOptions<T>,
): UseAsyncTaskReturn<T> {
  const backoffList =
    options.backoff && options.backoff.length > 0
      ? [...options.backoff]
      : [...DEFAULT_POLL_BACKOFF_MS];
  const pauseWhenHidden = options.pauseWhenHidden ?? true;
  const maxConsecutiveErrors = Math.max(
    1,
    options.maxConsecutiveErrors ?? DEFAULT_MAX_CONSECUTIVE_ERRORS,
  );

  const active = ref(false);
  const loading = ref(false);
  const consecutiveErrors = ref(0);
  const data = ref<null | T>(null) as Ref<null | T>;
  const error = ref<unknown>(null);

  let runId = 0;
  let pollAttempt = 0;
  let timerId: null | ReturnType<typeof setTimeout> = null;
  let activeController: AbortController | null = null;
  let visibilityBound = false;

  function clearTimer(): void {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function abortInFlight(): void {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  }

  function unbindVisibilityListener(): void {
    if (visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = false;
    }
  }

  function nextBackoffDelay(): number {
    const idx = Math.min(pollAttempt, backoffList.length - 1);
    const delay = backoffList[idx] ?? 1000;
    pollAttempt += 1;
    return Math.max(50, delay);
  }

  function scheduleNextPoll(targetRunId: number): void {
    clearTimer();
    if (!active.value || targetRunId !== runId) {
      return;
    }
    if (pauseWhenHidden && isDocumentHidden()) {
      return;
    }
    const delay = nextBackoffDelay();
    timerId = setTimeout(() => {
      timerId = null;
      if (!active.value || targetRunId !== runId) {
        return;
      }
      if (pauseWhenHidden && isDocumentHidden()) {
        return;
      }
      void executePoll(targetRunId, true);
    }, delay);
  }

  async function executePoll(
    targetRunId: number,
    rescheduleOnContinue: boolean,
  ): Promise<null | T> {
    if (targetRunId !== runId) {
      return null;
    }
    abortInFlight();
    const controller = new AbortController();
    activeController = controller;
    loading.value = true;

    try {
      const result = await options.fetcher(controller.signal);
      if (controller.signal.aborted || targetRunId !== runId) {
        return null;
      }
      consecutiveErrors.value = 0;
      error.value = null;
      data.value = result;
      options.onData?.(result);

      if (options.stopWhen?.(result)) {
        stop();
        return result;
      }
      if (rescheduleOnContinue && active.value && targetRunId === runId) {
        scheduleNextPoll(targetRunId);
      }
      return result;
    } catch (caughtError) {
      if (
        isAbortLikeError(caughtError, controller.signal) ||
        targetRunId !== runId
      ) {
        return null;
      }
      consecutiveErrors.value += 1;
      error.value = caughtError;
      options.onError?.(caughtError, consecutiveErrors.value);

      if (consecutiveErrors.value >= maxConsecutiveErrors) {
        stop();
        return null;
      }
      if (rescheduleOnContinue && active.value && targetRunId === runId) {
        scheduleNextPoll(targetRunId);
      }
      return null;
    } finally {
      if (activeController === controller) {
        activeController = null;
      }
      if (targetRunId === runId) {
        loading.value = false;
      }
    }
  }

  function handleVisibilityChange(): void {
    if (!active.value || !pauseWhenHidden) {
      return;
    }
    if (isDocumentHidden()) {
      clearTimer();
      return;
    }
    // 切回前台时立即补查一次最新状态并维持轮询节拍
    const currentRunId = runId;
    clearTimer();
    void executePoll(currentRunId, true);
  }

  function start(): void {
    if (active.value) {
      return;
    }
    runId += 1;
    const currentRunId = runId;
    active.value = true;
    consecutiveErrors.value = 0;
    pollAttempt = 0;
    error.value = null;

    if (
      pauseWhenHidden &&
      !visibilityBound &&
      typeof document !== 'undefined'
    ) {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      visibilityBound = true;
    }

    if (options.immediatePoll) {
      void executePoll(currentRunId, true);
    } else {
      scheduleNextPoll(currentRunId);
    }
  }

  function stop(): void {
    runId += 1;
    active.value = false;
    loading.value = false;
    pollAttempt = 0;
    clearTimer();
    abortInFlight();
    unbindVisibilityListener();
  }

  async function refresh(): Promise<null | T> {
    const currentRunId = runId;
    return await executePoll(currentRunId, active.value);
  }

  onScopeDispose(() => {
    stop();
  });

  return {
    active: readonly(active),
    consecutiveErrors: readonly(consecutiveErrors),
    data: readonly(data) as Readonly<Ref<null | T>>,
    error: readonly(error),
    loading: readonly(loading),
    refresh,
    start,
    stop,
  };
}
