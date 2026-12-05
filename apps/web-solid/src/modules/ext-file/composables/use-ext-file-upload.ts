import type {
  ExtFileUploadMode,
  ExtFileVO,
  FileAccessLevel,
  FileUploadInitRequest,
  FileUploadInitVO,
  FileUploadPartVO,
} from '../api/file';

import { computed, onBeforeUnmount, reactive, watch } from 'vue';

import { isCancel } from '@vben/request';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  abortExtFileUploadApi,
  confirmExtFileUploadApi,
  initExtFileUploadApi,
  putPresignedObjectApi,
  uploadExtFileProxyPartApi,
} from '../api/file';

/**
 * VBen 生态端三态自适应上传并发调度器：
 * 严格约束 2 文件 / 3 分片并发上限，支持取消联动后端 abort、失败重试及工作租户切换自动中止。
 *
 * @author Ateng
 * @since 2026-12-04
 */

export const MAX_FILE_CONCURRENCY = 2;
export const MAX_PART_CONCURRENCY = 3;

export type UploadTaskStatus =
  | 'canceled'
  | 'confirming'
  | 'error'
  | 'initializing'
  | 'queued'
  | 'success'
  | 'uploading';

export interface ExtFileUploadTask {
  accessLevel: FileAccessLevel;
  bizType: string;
  completedParts: number;
  errorMessage: string;
  file: File;
  fileName: string;
  fileSize: number;
  id: string;
  progress: number;
  remark: string;
  result?: ExtFileVO;
  status: UploadTaskStatus;
  totalParts: number;
  uploadedBytes: number;
  uploadMode?: ExtFileUploadMode;
  uploadToken?: string;
}

export interface EnqueueUploadOptions {
  accessLevel?: FileAccessLevel;
  bizType?: string;
  remark?: string;
}

export interface ExtFileUploadDependencies {
  abortUpload?: (uploadToken: string) => Promise<void>;
  confirmUpload?: (
    uploadToken: string,
    signal?: AbortSignal,
  ) => Promise<ExtFileVO>;
  getActiveTenantId?: () => string;
  initUpload?: (
    request: FileUploadInitRequest,
    signal?: AbortSignal,
  ) => Promise<FileUploadInitVO>;
  onFileSuccess?: (
    file: ExtFileVO,
    task: ExtFileUploadTask,
  ) => Promise<void> | void;
  onTenantChangedAbort?: () => void;
  putPresigned?: (
    uploadUrl: string,
    payload: Blob,
    headers?: Record<string, string>,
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
  ) => Promise<FileUploadPartVO>;
}

const ACTIVE_STATUS_SET = new Set<UploadTaskStatus>([
  'confirming',
  'initializing',
  'queued',
  'uploading',
]);

let taskSequence = 0;

function isTaskActive(status: UploadTaskStatus): boolean {
  return ACTIVE_STATUS_SET.has(status);
}

function isAbortSignalError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted || isCancel(error)) {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  signal: AbortSignal,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }
  const concurrency = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;

  async function nextLoop(): Promise<void> {
    while (!signal.aborted) {
      const currentIdx = cursor;
      cursor += 1;
      if (currentIdx >= items.length) {
        return;
      }
      const item = items[currentIdx];
      if (item === undefined) {
        return;
      }
      await worker(item, currentIdx);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => nextLoop()));
}

/**
 * 构建自洽的三态上传并发调度组合式状态。
 */
export function useExtFileUpload(deps: ExtFileUploadDependencies = {}) {
  const initUploadFn = deps.initUpload ?? initExtFileUploadApi;
  const putPresignedFn = deps.putPresigned ?? putPresignedObjectApi;
  const uploadProxyPartFn = deps.uploadProxyPart ?? uploadExtFileProxyPartApi;
  const confirmUploadFn = deps.confirmUpload ?? confirmExtFileUploadApi;
  const abortUploadFn = deps.abortUpload ?? abortExtFileUploadApi;

  const resolveTenantId = (): string => {
    if (deps.getActiveTenantId) {
      return deps.getActiveTenantId();
    }
    return useTenantStore().activeTenantId;
  };

  const tasks = reactive<ExtFileUploadTask[]>([]);
  const controllers = new Map<string, AbortController>();
  const abortedTokens = new Set<string>();
  let runningCount = 0;

  const hasActiveTasks = computed<boolean>(() =>
    tasks.some((task) => isTaskActive(task.status)),
  );
  const successCount = computed<number>(
    () => tasks.filter((task) => task.status === 'success').length,
  );
  const overallProgress = computed<number>(() => {
    if (tasks.length === 0) {
      return 0;
    }
    const sum = tasks.reduce((acc, task) => acc + task.progress, 0);
    return Math.round(sum / tasks.length);
  });

  function sendAbortSafely(token?: string): void {
    const cleanToken = token?.trim();
    if (!cleanToken || abortedTokens.has(cleanToken)) {
      return;
    }
    abortedTokens.add(cleanToken);
    void abortUploadFn(cleanToken).catch(() => {
      // 忽略清理期间后端已过期或已完成的幂等错误
    });
  }

  function updateByteProgress(
    task: ExtFileUploadTask,
    partLoadedMap: Map<number, number>,
  ): void {
    let loaded = 0;
    for (const partBytes of partLoadedMap.values()) {
      loaded += partBytes;
    }
    const clamped = Math.min(task.fileSize, Math.max(0, loaded));
    task.uploadedBytes = clamped;
    if (task.fileSize > 0) {
      task.progress = Math.min(99, Math.round((clamped / task.fileSize) * 100));
    }
  }

  async function uploadPartsForTask(
    task: ExtFileUploadTask,
    initResult: FileUploadInitVO,
    signal: AbortSignal,
  ): Promise<void> {
    const partLoadedMap = new Map<number, number>();
    const partSize = Math.max(
      1,
      Number(initResult.partSize) || task.fileSize || 1,
    );

    if (initResult.uploadMode === 'PRESIGNED_SINGLE') {
      const uploadUrl = initResult.uploadUrl?.trim();
      if (!uploadUrl) {
        throw new Error('初始化接口未返回预签名直传地址');
      }
      await putPresignedFn(
        uploadUrl,
        task.file,
        initResult.uploadHeaders,
        signal,
      );
      task.completedParts = 1;
      task.uploadedBytes = task.fileSize;
      task.progress = 99;
      return;
    }

    if (initResult.uploadMode === 'PRESIGNED_MULTIPART') {
      const sortedParts = [...(initResult.partUrls ?? [])].toSorted(
        (a, b) => a.partNumber - b.partNumber,
      );
      if (sortedParts.length === 0) {
        throw new Error('初始化接口未返回分片预签名列表');
      }
      await runWithConcurrency(
        sortedParts,
        MAX_PART_CONCURRENCY,
        signal,
        async (part) => {
          const start = (part.partNumber - 1) * partSize;
          const end = Math.min(task.fileSize, start + partSize);
          const chunk = task.file.slice(start, end);
          await putPresignedFn(part.uploadUrl, chunk, part.headers, signal);
          partLoadedMap.set(part.partNumber, chunk.size);
          task.completedParts += 1;
          updateByteProgress(task, partLoadedMap);
        },
      );
      return;
    }

    // SERVER_PROXY：逐片切分并通过受控 requestClient 发送二进制流
    const totalParts = Math.max(1, Number(initResult.totalParts) || 1);
    const partNumbers = Array.from({ length: totalParts }, (_, idx) => idx + 1);
    await runWithConcurrency(
      partNumbers,
      MAX_PART_CONCURRENCY,
      signal,
      async (partNumber) => {
        const start = (partNumber - 1) * partSize;
        const end = Math.min(task.fileSize, start + partSize);
        const chunk = task.file.slice(start, end);
        await uploadProxyPartFn(initResult.uploadToken, partNumber, chunk, {
          onUploadProgress: (loaded) => {
            partLoadedMap.set(partNumber, Math.min(chunk.size, loaded));
            updateByteProgress(task, partLoadedMap);
          },
          signal,
        });
        partLoadedMap.set(partNumber, chunk.size);
        task.completedParts += 1;
        updateByteProgress(task, partLoadedMap);
      },
    );
  }

  async function executeTask(task: ExtFileUploadTask): Promise<void> {
    if (task.status === 'canceled') {
      return;
    }
    if (task.fileSize <= 0) {
      task.status = 'error';
      task.errorMessage = '不支持上传空文件（0 字节）';
      return;
    }

    const controller = new AbortController();
    controllers.set(task.id, controller);
    const startedTenantId = resolveTenantId();
    let sessionToken = '';

    try {
      task.status = 'initializing';
      task.errorMessage = '';
      const initResult = await initUploadFn(
        {
          accessLevel: task.accessLevel,
          bizType: task.bizType || undefined,
          contentType: task.file.type || undefined,
          fileSize: task.fileSize,
          originalName: task.fileName,
          remark: task.remark || undefined,
        },
        controller.signal,
      );
      sessionToken = initResult.uploadToken;

      if (
        controllers.get(task.id) !== controller ||
        controller.signal.aborted ||
        task.status !== 'initializing'
      ) {
        sendAbortSafely(sessionToken);
        return;
      }

      task.uploadToken = initResult.uploadToken;
      task.uploadMode = initResult.uploadMode;
      task.totalParts = Math.max(1, Number(initResult.totalParts) || 1);

      if (resolveTenantId() !== startedTenantId) {
        task.status = 'canceled';
        task.errorMessage = '工作租户已切换，任务已自动中止';
        sendAbortSafely(sessionToken);
        return;
      }

      task.status = 'uploading';
      await uploadPartsForTask(task, initResult, controller.signal);

      if (
        controllers.get(task.id) !== controller ||
        controller.signal.aborted ||
        task.status !== 'uploading'
      ) {
        sendAbortSafely(sessionToken);
        return;
      }

      task.status = 'confirming';
      const archived = await confirmUploadFn(
        initResult.uploadToken,
        controller.signal,
      );
      if (controllers.get(task.id) !== controller) {
        return;
      }
      task.result = archived;
      task.status = 'success';
      task.progress = 100;
      task.uploadedBytes = task.fileSize;
      await deps.onFileSuccess?.(archived, task);
    } catch (error) {
      if (controllers.get(task.id) !== controller) {
        sendAbortSafely(sessionToken);
        return;
      }
      if (
        task.status === 'canceled' ||
        isAbortSignalError(error, controller.signal)
      ) {
        task.status = 'canceled';
        sendAbortSafely(sessionToken || task.uploadToken);
        return;
      }
      task.status = 'error';
      task.errorMessage = resolveContextualErrorMessage(
        error,
        '文件上传失败，请检查文件格式与网络状态',
      );
      sendAbortSafely(sessionToken || task.uploadToken);
    } finally {
      if (controllers.get(task.id) === controller) {
        controllers.delete(task.id);
      }
    }
  }

  function pumpQueue(): void {
    while (runningCount < MAX_FILE_CONCURRENCY) {
      const nextTask = tasks.find((item) => item.status === 'queued');
      if (!nextTask) {
        break;
      }
      runningCount += 1;
      void executeTask(nextTask).finally(() => {
        runningCount = Math.max(0, runningCount - 1);
        pumpQueue();
      });
    }
  }

  function enqueueFiles(
    files: File[],
    options: EnqueueUploadOptions = {},
  ): ExtFileUploadTask[] {
    const added: ExtFileUploadTask[] = [];
    for (const file of files) {
      taskSequence += 1;
      const task: ExtFileUploadTask = reactive({
        accessLevel: options.accessLevel ?? 'PRIVATE',
        bizType: options.bizType?.trim() ?? '',
        completedParts: 0,
        errorMessage: file.size <= 0 ? '不支持上传空文件（0 字节）' : '',
        file,
        fileName: file.name,
        fileSize: file.size,
        id: `ext-file-vben-task-${taskSequence}`,
        progress: 0,
        remark: options.remark?.trim() ?? '',
        status: file.size <= 0 ? 'error' : 'queued',
        totalParts: 1,
        uploadedBytes: 0,
      });
      tasks.push(task);
      added.push(task);
    }
    pumpQueue();
    return added;
  }

  function cancelTask(taskId: string): void {
    const target = tasks.find((item) => item.id === taskId);
    if (!target || !isTaskActive(target.status)) {
      return;
    }
    target.status = 'canceled';
    target.errorMessage = '已手动取消';
    controllers.get(taskId)?.abort();
    controllers.delete(taskId);
    sendAbortSafely(target.uploadToken);
  }

  function retryTask(taskId: string): void {
    const target = tasks.find((item) => item.id === taskId);
    if (
      !target ||
      (target.status !== 'error' && target.status !== 'canceled')
    ) {
      return;
    }
    if (target.fileSize <= 0) {
      target.status = 'error';
      target.errorMessage = '不支持上传空文件（0 字节）';
      return;
    }
    target.uploadToken = undefined;
    target.uploadMode = undefined;
    target.progress = 0;
    target.uploadedBytes = 0;
    target.completedParts = 0;
    target.errorMessage = '';
    target.status = 'queued';
    pumpQueue();
  }

  function removeTask(taskId: string): void {
    const idx = tasks.findIndex((item) => item.id === taskId);
    if (idx === -1) {
      return;
    }
    const target = tasks[idx];
    if (target && isTaskActive(target.status)) {
      cancelTask(target.id);
    }
    tasks.splice(idx, 1);
  }

  function clearFinishedTasks(): void {
    for (let idx = tasks.length - 1; idx >= 0; idx -= 1) {
      const task = tasks[idx];
      if (task && !isTaskActive(task.status)) {
        tasks.splice(idx, 1);
      }
    }
  }

  function abortAllActiveTasks(reason = 'ABORTED'): void {
    const reasonText =
      reason === 'TENANT_CHANGED'
        ? '工作租户已切换，任务已自动中止'
        : '上传已中止';
    for (const task of tasks) {
      if (!isTaskActive(task.status)) {
        continue;
      }
      task.status = 'canceled';
      task.errorMessage = reasonText;
      controllers.get(task.id)?.abort();
      controllers.delete(task.id);
      sendAbortSafely(task.uploadToken);
    }
  }

  watch(resolveTenantId, (nextTenant, prevTenant) => {
    if (
      prevTenant !== undefined &&
      nextTenant !== prevTenant &&
      hasActiveTasks.value
    ) {
      abortAllActiveTasks('TENANT_CHANGED');
      deps.onTenantChangedAbort?.();
    }
  });

  onBeforeUnmount(() => {
    abortAllActiveTasks('UNMOUNTED');
  });

  return {
    abortAllActiveTasks,
    cancelTask,
    clearFinishedTasks,
    enqueueFiles,
    hasActiveTasks,
    overallProgress,
    removeTask,
    retryTask,
    successCount,
    tasks,
  };
}
