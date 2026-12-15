import type {
  TaskCreateRequest,
  TaskCreateVO,
  TaskUploadInitRequest,
  TaskUploadInitVO,
  TaskUploadPartVO,
} from '../api/task';

import type {
  AsyncTaskUploadProgress,
  AsyncTaskUploadSubmitOptions,
} from '#/extensions/async-task-bridge';

import { onBeforeUnmount, readonly, ref, watch } from 'vue';

import { isCancel } from '@vben/request';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  abortTaskUploadApi,
  createMyTaskApi,
  initTaskUploadApi,
  putTaskPresignedObjectApi,
  uploadTaskProxyPartApi,
} from '../api/task';
import { TASK_PART_CONCURRENCY } from '../task-center-helper';

/**
 * 异步任务源文件三模自适应上传与一步提交协调器：
 * 适配 `PRESIGNED_SINGLE`、`PRESIGNED_MULTIPART`（S3 无凭证 `fetch(credentials: 'omit')` 直传）
 * 与 `SERVER_PROXY` 流式分片代理（并发上限 3），完成后调用 `POST /my/tasks` 一步消费 `uploadToken`；
 * 任一步失败或用户/切租户中止均幂等通知 `/my/upload/abort` 清理对象存储。
 *
 * @author Ateng
 * @since 2026-12-15
 */

export interface TaskUploadDependencies {
  abortUpload?: (uploadToken: string) => Promise<void>;
  createTask?: (
    request: TaskCreateRequest,
    signal?: AbortSignal,
  ) => Promise<TaskCreateVO>;
  initUpload?: (
    request: TaskUploadInitRequest,
    signal?: AbortSignal,
  ) => Promise<TaskUploadInitVO>;
  putPresigned?: (
    uploadUrl: string,
    payload: Blob,
    headers?: Readonly<Record<string, string>>,
    signal?: AbortSignal,
  ) => Promise<void>;
  uploadProxyPart?: (
    uploadToken: string,
    partNumber: number,
    chunk: Blob,
    options?: {
      onUploadProgress?: (loaded: number, total: number) => void;
      signal?: AbortSignal;
    },
  ) => Promise<TaskUploadPartVO>;
}

function isAbortLikeError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted || isCancel(error)) {
    return true;
  }
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || error.name === 'CanceledError')
  );
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  signal: AbortSignal | undefined,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  const concurrency = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;

  async function nextWorker(): Promise<void> {
    while (cursor < items.length) {
      if (signal?.aborted) {
        return;
      }
      const currentIdx = cursor;
      cursor += 1;
      const item = items[currentIdx];
      if (item === undefined) {
        return;
      }
      await worker(item);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => nextWorker()));
}

/**
 * 执行“三模初始化 -> 分片/直传传输 -> POST /my/tasks 一步原子消费提交”全流程。
 */
export async function uploadAndCreateAsyncTask(
  options: AsyncTaskUploadSubmitOptions,
  deps: TaskUploadDependencies = {},
): Promise<TaskCreateVO> {
  const { file, onProgress, params, signal, taskCode, taskName } = options;
  if (!file || file.size <= 0) {
    throw new Error('待导入源文件为空，请重新选择有效文件');
  }

  const initUploadFn = deps.initUpload ?? initTaskUploadApi;
  const putPresignedFn = deps.putPresigned ?? putTaskPresignedObjectApi;
  const uploadProxyPartFn = deps.uploadProxyPart ?? uploadTaskProxyPartApi;
  const createTaskFn = deps.createTask ?? createMyTaskApi;
  const abortUploadFn = deps.abortUpload ?? abortTaskUploadApi;

  let uploadToken = '';
  let taskCreated = false;

  const emitProgress = (
    phase: AsyncTaskUploadProgress['phase'],
    loadedBytes: number,
  ): void => {
    const clamped = Math.max(0, Math.min(file.size, loadedBytes));
    const ratio = file.size > 0 ? clamped / file.size : 0;
    let percent = Math.min(98, Math.round(ratio * 98));
    if (phase === 'init') {
      percent = 0;
    } else if (phase === 'submitting') {
      percent = 99;
    }
    onProgress?.({
      loaded: clamped,
      percent,
      phase,
      total: file.size,
    });
  };

  try {
    emitProgress('init', 0);
    const initResult = await initUploadFn(
      {
        contentType: file.type || undefined,
        fileSize: file.size,
        originalName: file.name,
        taskCode,
      },
      signal,
    );
    uploadToken = initResult.uploadToken;
    if (signal?.aborted) {
      throw new DOMException('已取消上传', 'AbortError');
    }

    const partLoadedMap = new Map<number, number>();
    let rawPartSize = 1;
    if (initResult.partSize > 0) {
      rawPartSize = initResult.partSize;
    } else if (file.size > 0) {
      rawPartSize = file.size;
    }
    const partSize = Math.max(1, rawPartSize);
    const refreshLoaded = (): void => {
      let sum = 0;
      for (const val of partLoadedMap.values()) {
        sum += val;
      }
      emitProgress('uploading', sum);
    };

    emitProgress('uploading', 0);

    switch (initResult.uploadMode) {
      case 'PRESIGNED_MULTIPART': {
        const sortedParts = [...(initResult.partUrls ?? [])].toSorted(
          (a, b) => a.partNumber - b.partNumber,
        );
        if (sortedParts.length === 0) {
          throw new Error('上传初始化未返回分片预签名地址列表');
        }
        await runWithConcurrency(
          sortedParts,
          TASK_PART_CONCURRENCY,
          signal,
          async (part) => {
            const start = (part.partNumber - 1) * partSize;
            const end = Math.min(file.size, start + partSize);
            const chunk = file.slice(start, end);
            await putPresignedFn(part.uploadUrl, chunk, part.headers, signal);
            partLoadedMap.set(part.partNumber, chunk.size);
            refreshLoaded();
          },
        );
        break;
      }
      case 'PRESIGNED_SINGLE': {
        const uploadUrl = initResult.uploadUrl?.trim();
        if (!uploadUrl) {
          throw new Error('上传初始化未返回预签名直传地址');
        }
        await putPresignedFn(uploadUrl, file, initResult.uploadHeaders, signal);
        emitProgress('uploading', file.size);
        break;
      }
      case 'SERVER_PROXY': {
        const totalParts = Math.max(
          1,
          initResult.totalParts > 0 ? initResult.totalParts : 1,
        );
        const partNumbers = Array.from(
          { length: totalParts },
          (_, idx) => idx + 1,
        );
        await runWithConcurrency(
          partNumbers,
          TASK_PART_CONCURRENCY,
          signal,
          async (partNumber) => {
            const start = (partNumber - 1) * partSize;
            const end = Math.min(file.size, start + partSize);
            const chunk = file.slice(start, end);
            await uploadProxyPartFn(initResult.uploadToken, partNumber, chunk, {
              onUploadProgress: (loaded) => {
                partLoadedMap.set(partNumber, Math.min(chunk.size, loaded));
                refreshLoaded();
              },
              signal,
            });
            partLoadedMap.set(partNumber, chunk.size);
            refreshLoaded();
          },
        );
        break;
      }
      default: {
        throw new Error('不支持的上传传输模式');
      }
    }

    if (signal?.aborted) {
      throw new DOMException('已取消上传', 'AbortError');
    }

    emitProgress('submitting', file.size);
    const created = await createTaskFn(
      {
        params,
        taskCode,
        taskName,
        uploadToken,
      },
      signal,
    );
    taskCreated = true;
    onProgress?.({
      loaded: file.size,
      percent: 100,
      phase: 'submitting',
      total: file.size,
    });
    return created;
  } catch (error) {
    if (!taskCreated && uploadToken) {
      void abortUploadFn(uploadToken).catch(() => {
        // 忽略清理异常，避免覆盖真实错误或中止语义
      });
    }
    throw error;
  }
}

/**
 * 为组件提供带上传状态、错误归因与生命周期中止清理的上传组合句柄。
 */
export function useTaskUpload(deps: TaskUploadDependencies = {}) {
  const tenantStore = useTenantStore();
  const uploading = ref(false);
  const progress = ref<AsyncTaskUploadProgress>({
    loaded: 0,
    percent: 0,
    phase: 'init',
    total: 0,
  });
  const errorMessage = ref('');
  let activeController: AbortController | null = null;

  function abortCurrentUpload(): void {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    uploading.value = false;
  }

  async function submitFileTask(
    options: Omit<AsyncTaskUploadSubmitOptions, 'onProgress' | 'signal'>,
  ): Promise<TaskCreateVO> {
    abortCurrentUpload();
    const controller = new AbortController();
    activeController = controller;
    uploading.value = true;
    errorMessage.value = '';
    progress.value = {
      loaded: 0,
      percent: 0,
      phase: 'init',
      total: options.file.size,
    };

    try {
      return await uploadAndCreateAsyncTask(
        {
          ...options,
          onProgress: (nextProgress) => {
            if (activeController === controller) {
              progress.value = nextProgress;
            }
          },
          signal: controller.signal,
        },
        deps,
      );
    } catch (error) {
      errorMessage.value = isAbortLikeError(error, controller.signal)
        ? '已取消文件上传'
        : resolveContextualErrorMessage(
            error,
            '源文件上传或提交异步任务失败，请检查文件后重试',
          );
      throw error;
    } finally {
      if (activeController === controller) {
        activeController = null;
        uploading.value = false;
      }
    }
  }

  watch(
    () => tenantStore.activeTenantId,
    (nextTenant, prevTenant) => {
      if (
        prevTenant !== undefined &&
        nextTenant !== prevTenant &&
        uploading.value
      ) {
        abortCurrentUpload();
      }
    },
  );

  onBeforeUnmount(() => {
    abortCurrentUpload();
  });

  return {
    abortCurrentUpload,
    errorMessage: readonly(errorMessage),
    progress: readonly(progress),
    submitFileTask,
    uploading: readonly(uploading),
  };
}
