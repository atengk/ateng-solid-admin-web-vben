import type {
  WorkflowAttachmentCompleteRequest,
  WorkflowAttachmentInitRequest,
  WorkflowAttachmentInitVO,
  WorkflowAttachmentVO,
} from '../api/types';

import { onBeforeUnmount, readonly, ref, watch } from 'vue';

import { isCancel } from '@vben/request';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  completeAttachmentUploadApi,
  initAttachmentUploadApi,
  putAttachmentPresignedObjectApi,
  uploadAttachmentProxyPartApi,
} from '../api/workflow';

/**
 * 审批附件三模自适应上传协调器（`PRESIGNED_SINGLE` / `PRESIGNED_MULTIPART` / `SERVER_PROXY`），
 * 直传模式强制无凭证纯净 `fetch`，并在组件卸载或跨租户切换时自动中止在途上传。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const UPLOAD_PART_CONCURRENCY = 3;

export interface WorkflowAttachmentUploadProgress {
  loaded: number;
  percent: number;
  phase: 'complete' | 'init' | 'uploading';
  total: number;
}

export interface WorkflowAttachmentUploadDeps {
  completeUpload?: (
    data: WorkflowAttachmentCompleteRequest,
    signal?: AbortSignal,
  ) => Promise<WorkflowAttachmentVO>;
  initUpload?: (
    data: WorkflowAttachmentInitRequest,
    signal?: AbortSignal,
  ) => Promise<WorkflowAttachmentInitVO>;
  putPresigned?: (
    uploadUrl: string,
    payload: Blob,
    rawHeaders?: Readonly<Record<string, string>>,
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
  ) => Promise<void>;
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

/** 执行“初始化 -> 三模传输 -> 完成确认”全流程，返回脱敏附件回执。 */
export async function uploadWorkflowAttachment(
  file: File,
  options: {
    onProgress?: (progress: WorkflowAttachmentUploadProgress) => void;
    signal?: AbortSignal;
  } = {},
  deps: WorkflowAttachmentUploadDeps = {},
): Promise<WorkflowAttachmentVO> {
  if (!file || file.size <= 0) {
    throw new Error('待上传审批附件为空，请重新选择有效文件');
  }

  const { onProgress, signal } = options;
  const initFn = deps.initUpload ?? initAttachmentUploadApi;
  const putFn = deps.putPresigned ?? putAttachmentPresignedObjectApi;
  const proxyPartFn = deps.uploadProxyPart ?? uploadAttachmentProxyPartApi;
  const completeFn = deps.completeUpload ?? completeAttachmentUploadApi;

  const emitProgress = (
    phase: WorkflowAttachmentUploadProgress['phase'],
    loadedBytes: number,
  ): void => {
    const clamped = Math.max(0, Math.min(file.size, loadedBytes));
    let percent = Math.min(96, Math.round((clamped / file.size) * 96));
    if (phase === 'init') {
      percent = 0;
    } else if (phase === 'complete') {
      percent = 98;
    }
    onProgress?.({
      loaded: clamped,
      percent,
      phase,
      total: file.size,
    });
  };

  // 1. 初始化上传会话并获取后端分配的传输模式
  emitProgress('init', 0);
  const initResult = await initFn(
    {
      contentType: file.type || 'application/octet-stream',
      fileName: file.name,
      fileSize: file.size,
    },
    signal,
  );
  if (signal?.aborted) {
    throw new DOMException('已取消上传', 'AbortError');
  }

  const partSize = Math.max(
    1,
    initResult.partSize > 0 ? initResult.partSize : file.size,
  );
  const partLoadedMap = new Map<number, number>();
  const refreshLoaded = (): void => {
    let sum = 0;
    for (const value of partLoadedMap.values()) {
      sum += value;
    }
    emitProgress('uploading', sum);
  };

  // 2. 按传输模式分流执行直传或分片代理上传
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
        UPLOAD_PART_CONCURRENCY,
        signal,
        async (part) => {
          const start = (part.partNumber - 1) * partSize;
          const end = Math.min(file.size, start + partSize);
          const chunk = file.slice(start, end);
          await putFn(part.uploadUrl, chunk, part.headers, signal);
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
      await putFn(uploadUrl, file, initResult.uploadHeaders, signal);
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
        UPLOAD_PART_CONCURRENCY,
        signal,
        async (partNumber) => {
          const start = (partNumber - 1) * partSize;
          const end = Math.min(file.size, start + partSize);
          const chunk = file.slice(start, end);
          await proxyPartFn(initResult.uploadToken, partNumber, chunk, {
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
      throw new Error('不支持的审批附件上传传输模式');
    }
  }

  if (signal?.aborted) {
    throw new DOMException('已取消上传', 'AbortError');
  }

  // 3. 确认合并并返回脱敏附件元信息
  emitProgress('complete', file.size);
  const completed = await completeFn(
    { uploadToken: initResult.uploadToken },
    signal,
  );
  onProgress?.({
    loaded: file.size,
    percent: 100,
    phase: 'complete',
    total: file.size,
  });
  return completed;
}

/** 为附件控件提供带进度、错误消息与自动中止清理的上传句柄。 */
export function useWorkflowAttachmentUpload(
  deps: WorkflowAttachmentUploadDeps = {},
) {
  const tenantStore = useTenantStore();
  const uploading = ref(false);
  const errorMessage = ref('');
  const progress = ref<WorkflowAttachmentUploadProgress>({
    loaded: 0,
    percent: 0,
    phase: 'init',
    total: 0,
  });
  let activeController: AbortController | null = null;

  function abortUpload(): void {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    uploading.value = false;
  }

  async function uploadFile(file: File): Promise<WorkflowAttachmentVO> {
    abortUpload();
    const controller = new AbortController();
    activeController = controller;
    uploading.value = true;
    errorMessage.value = '';
    progress.value = {
      loaded: 0,
      percent: 0,
      phase: 'init',
      total: file.size,
    };

    try {
      return await uploadWorkflowAttachment(
        file,
        {
          onProgress: (next) => {
            if (activeController === controller) {
              progress.value = next;
            }
          },
          signal: controller.signal,
        },
        deps,
      );
    } catch (error) {
      errorMessage.value = isAbortLikeError(error, controller.signal)
        ? '已取消附件上传'
        : resolveContextualErrorMessage(error, '审批附件上传失败，请稍后重试');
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
        abortUpload();
      }
    },
  );

  onBeforeUnmount(() => {
    abortUpload();
  });

  return {
    abortUpload,
    errorMessage: readonly(errorMessage),
    progress: readonly(progress),
    uploadFile,
    uploading: readonly(uploading),
  };
}
