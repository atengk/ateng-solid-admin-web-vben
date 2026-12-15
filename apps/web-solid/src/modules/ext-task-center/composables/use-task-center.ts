import type { EffectScope } from 'vue';

import type { TaskItemVO, TaskRecentOverviewVO } from '../api/task';
import type { UseAsyncTaskReturn } from './use-async-task';

import type {
  AsyncTaskAttachOptions,
  AsyncTaskReceipt,
  AsyncTaskSubmitPayload,
} from '#/extensions/async-task-bridge';

import { computed, effectScope, readonly, ref, watch } from 'vue';

import { useAccessStore } from '@vben/stores';

import { message } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { registerAsyncTaskBridge } from '#/extensions/async-task-bridge';
import { useAuthStore, useTenantStore } from '#/store';

import {
  cancelMyTaskApi,
  createMyTaskApi,
  getMyRecentTasksApi,
} from '../api/task';
import {
  downloadTaskArtifactSafely,
  isTaskActiveStatus,
  TASK_POLL_BACKOFF_MS,
  TASK_RECENT_LIMIT,
} from '../task-center-helper';
import { useAsyncTask } from './use-async-task';
import { uploadAndCreateAsyncTask } from './use-task-upload';

/**
 * VBen 异步任务中心模块级会话作用域状态仓库与退避轮询协调器：
 * - 以 `effectScope(true)` 独立管理全局状态与轮询器，不受顶栏插槽重挂影响；
 * - 监听 `tenantStore.activeTenantId` 与 `tenantStore.switching`：
 *   一旦切换工作租户或退出登录，立即停止旧轮询并清空旧租户列表与角标，绝不串染租户数据；
 * - 轮询由纯 Vue 3 自研 `useAsyncTask` 驱动（`1s -> 2s -> 5s` 退避、标签页失焦暂停、全终态自停）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const runningCount = ref<number>(0);
const recentItems = ref<TaskItemVO[]>([]);
const recentLoading = ref<boolean>(false);
const drawerOpen = ref<boolean>(false);

let watcherScope: EffectScope | null = null;
let poller: null | UseAsyncTaskReturn<TaskRecentOverviewVO> = null;
let activeSessionKey: null | string = null;
let refreshInFlight: null | Promise<null | TaskRecentOverviewVO> = null;
let sessionEpoch = 0;

function hasPendingWork(overview: TaskRecentOverviewVO): boolean {
  return (
    overview.runningCount > 0 ||
    overview.items.some((item) => isTaskActiveStatus(item.status))
  );
}

function applyRecentOverview(overview: TaskRecentOverviewVO): void {
  runningCount.value = overview.runningCount;
  recentItems.value = overview.items;

  if (hasPendingWork(overview)) {
    poller?.start();
  } else {
    poller?.stop();
  }
}

function resetQueueState(): void {
  sessionEpoch += 1;
  poller?.stop();
  activeSessionKey = null;
  refreshInFlight = null;
  runningCount.value = 0;
  recentItems.value = [];
  recentLoading.value = false;
}

function teardownSessionState(): void {
  resetQueueState();
  drawerOpen.value = false;
}

function ensurePoller(scope: EffectScope): void {
  if (poller) {
    return;
  }
  scope.run(() => {
    poller = useAsyncTask<TaskRecentOverviewVO>({
      backoff: TASK_POLL_BACKOFF_MS,
      fetcher: async (signal) =>
        await getMyRecentTasksApi(TASK_RECENT_LIMIT, signal),
      immediatePoll: false,
      maxConsecutiveErrors: 3,
      onData: (overview) => {
        if (!activeSessionKey) {
          return;
        }
        runningCount.value = overview.runningCount;
        recentItems.value = overview.items;
      },
      pauseWhenHidden: true,
      stopWhen: (overview) => !hasPendingWork(overview),
    });
  });
}

function ensureSessionWatcher(): void {
  if (watcherScope) {
    return;
  }
  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const tenantStore = useTenantStore();

  watcherScope = effectScope(true);
  ensurePoller(watcherScope);

  watcherScope.run(() => {
    watch(
      () => ({
        activeTenantId: tenantStore.activeTenantId,
        authenticated: authStore.isAuthenticated,
        hasMenus: authStore.hasAccessibleMenus,
        hasTaskCenter: authStore.hasExtension('task-center'),
        initialized: authStore.isInitialized,
        switching: tenantStore.switching,
        token: accessStore.accessToken,
      }),
      (state) => {
        if (!state.authenticated || !state.token) {
          teardownSessionState();
          return;
        }

        // 切换租户瞬间立即清空当前队列与角标并停止旧租户轮询，禁止展示旧租户残留任务
        if (state.switching) {
          teardownSessionState();
          return;
        }

        if (!state.initialized) {
          return;
        }

        if (!state.hasMenus || !state.hasTaskCenter) {
          teardownSessionState();
          return;
        }

        const nextKey = `${state.token}::${state.activeTenantId}`;
        if (activeSessionKey !== nextKey) {
          teardownSessionState();
          activeSessionKey = nextKey;
          void refreshRecentTasks();
        }
      },
      { immediate: true },
    );
  });
}

/**
 * 主动拉取当前工作租户下个人近期异步任务概览并按需唤醒/停止退避轮询。
 */
export async function refreshRecentTasks(): Promise<null | TaskRecentOverviewVO> {
  if (!activeSessionKey) {
    return null;
  }
  if (refreshInFlight) {
    return await refreshInFlight;
  }

  const requestKey = activeSessionKey;
  const requestEpoch = sessionEpoch;
  recentLoading.value = true;

  const task = getMyRecentTasksApi(TASK_RECENT_LIMIT)
    .then((overview) => {
      if (requestEpoch === sessionEpoch && activeSessionKey === requestKey) {
        applyRecentOverview(overview);
        return overview;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      if (refreshInFlight === task) {
        refreshInFlight = null;
      }
      if (requestEpoch === sessionEpoch) {
        recentLoading.value = false;
      }
    });

  refreshInFlight = task;
  return await task;
}

/**
 * 在提交或重跑异步任务后通知顶栏任务中心附着跟踪并刷新列表与角标。
 */
export async function attachTaskToCenter(
  _taskId: string,
  options?: AsyncTaskAttachOptions,
): Promise<void> {
  ensureSessionWatcher();
  if (options?.openDrawer) {
    drawerOpen.value = true;
  }
  const overview = await refreshRecentTasks();
  if (!overview && activeSessionKey) {
    poller?.start();
  }
}

/**
 * 取消个人名下未决任务并刷新任务中心列表与角标。
 */
export async function cancelTaskFromCenter(taskId: string): Promise<void> {
  await cancelMyTaskApi(taskId);
  message.success('已发起取消请求');
  await refreshRecentTasks();
}

/**
 * 经安全直链下载个人任务产物。
 */
export async function downloadTaskFromCenter(taskId: string): Promise<void> {
  try {
    await downloadTaskArtifactSafely(taskId);
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '产物文件已过期或暂无权下载'),
    );
  }
}

function setDrawerOpen(open: boolean): void {
  drawerOpen.value = open;
}

/**
 * 向扩展无关运行时桥接注册 `task-center` 实现（在模块加载期执行）。
 */
export function registerExtTaskCenterBridge(): () => void {
  return registerAsyncTaskBridge({
    attachTask: attachTaskToCenter,
    submitTask: async (
      payload: AsyncTaskSubmitPayload,
      signal?: AbortSignal,
    ): Promise<AsyncTaskReceipt> => {
      return await createMyTaskApi(payload, signal);
    },
    uploadAndSubmitTask: async (options): Promise<AsyncTaskReceipt> => {
      return await uploadAndCreateAsyncTask(options);
    },
  });
}

/**
 * 订阅 VBen 异步任务中心模块级单例状态与交互句柄。
 */
export function useTaskCenter() {
  ensureSessionWatcher();
  const hasActiveTasks = computed<boolean>(
    () =>
      runningCount.value > 0 ||
      recentItems.value.some((item) => isTaskActiveStatus(item.status)),
  );

  return {
    attachTask: attachTaskToCenter,
    cancelTask: cancelTaskFromCenter,
    downloadTask: downloadTaskFromCenter,
    drawerOpen,
    hasActiveTasks,
    pollingActive: computed<boolean>(() => Boolean(poller?.active.value)),
    recentItems: readonly(recentItems),
    recentLoading: readonly(recentLoading),
    refreshRecentTasks,
    runningCount: readonly(runningCount),
    setDrawerOpen,
  };
}

/**
 * 仅用于 Vitest 单元测试隔离：释放观察器、停止轮询并清空任务队列与抽屉态。
 */
export function resetTaskCenterForTest(): void {
  teardownSessionState();
  poller?.stop();
  poller = null;
  if (watcherScope) {
    watcherScope.stop();
    watcherScope = null;
  }
}
