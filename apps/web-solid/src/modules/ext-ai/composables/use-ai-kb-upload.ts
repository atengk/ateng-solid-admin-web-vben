import type { AiKbDocVO, AiKbUploadInitVO, AiKbUploadMode } from '../api/types';

import { onBeforeUnmount, ref, watch } from 'vue';

import { isCancel } from '@vben/request';

import { useTenantStore } from '#/store';

import {
  AI_KB_MAX_FILE_BYTES,
  resolveAiErrorMessage,
  validateAiKbUploadFile,
} from '../ai-helper';
import {
  completeAiKbDocUploadApi,
  initAiKbDocUploadApi,
  putAiKbPresignedChunkApi,
  uploadAiKbProxyPartApi,
} from '../api/ai';

/**
 * 知识库文档（≤ 20MB，5 类白名单）三模自适应上传组合式状态
 * （`PRESIGNED_SINGLE` / `PRESIGNED_MULTIPART` / `SERVER_PROXY`）：
 * 切租户或组件卸载时确定性中止在途请求。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export function useAiKbUpload() {
  const tenantStore = useTenantStore();

  const uploading = ref(false);
  const progress = ref(0);
  const uploadMode = ref<AiKbUploadMode | undefined>(undefined);
  const errorMessage = ref('');

  let activeController: AbortController | null = null;

  function reset(): void {
    activeController?.abort();
    activeController = null;
    uploading.value = false;
    progress.value = 0;
    uploadMode.value = undefined;
    errorMessage.value = '';
  }

  function cancel(): void {
    if (!activeController) {
      return;
    }
    activeController.abort();
    activeController = null;
    uploading.value = false;
    errorMessage.value = '已取消上传';
  }

  function isAbortLikeError(error: unknown, signal?: AbortSignal): boolean {
    if (signal?.aborted || isCancel(error)) {
      return true;
    }
    return error instanceof Error && error.name === 'AbortError';
  }

  async function uploadParts(
    file: File,
    initResult: AiKbUploadInitVO,
    signal: AbortSignal,
  ): Promise<void> {
    const partSize =
      initResult.partSize > 0 ? initResult.partSize : Math.max(1, file.size);

    if (initResult.uploadMode === 'PRESIGNED_SINGLE') {
      const targetUrl = initResult.uploadUrl?.trim();
      if (!targetUrl) {
        throw new Error('初始化上传未返回有效预签名直传地址');
      }
      await putAiKbPresignedChunkApi(
        targetUrl,
        file,
        initResult.uploadHeaders,
        signal,
      );
      progress.value = 95;
      return;
    }

    if (initResult.uploadMode === 'PRESIGNED_MULTIPART') {
      const parts = [...(initResult.partUrls ?? [])].toSorted(
        (a, b) => a.partNumber - b.partNumber,
      );
      if (parts.length === 0) {
        throw new Error('初始化分片直传未返回分片地址清单');
      }
      let completed = 0;
      for (const part of parts) {
        if (signal.aborted) {
          throw new DOMException('Upload aborted', 'AbortError');
        }
        const start = (part.partNumber - 1) * partSize;
        const end = Math.min(file.size, start + partSize);
        const chunk = file.slice(start, end);
        await putAiKbPresignedChunkApi(
          part.uploadUrl,
          chunk,
          undefined,
          signal,
        );
        completed += 1;
        progress.value = Math.min(
          95,
          Math.round((completed / parts.length) * 95),
        );
      }
      return;
    }

    // SERVER_PROXY：原始二进制分片代理通道（单片 <= 4MB）
    const totalParts = initResult.totalParts > 0 ? initResult.totalParts : 1;
    let uploadedBytes = 0;
    for (let partNumber = 1; partNumber <= totalParts; partNumber += 1) {
      if (signal.aborted) {
        throw new DOMException('Upload aborted', 'AbortError');
      }
      const start = (partNumber - 1) * partSize;
      const end = Math.min(file.size, start + partSize);
      const chunk = file.slice(start, end);
      const partBase = uploadedBytes;
      await uploadAiKbProxyPartApi(initResult.uploadToken, partNumber, chunk, {
        onUploadProgress: (loaded) => {
          const totalLoaded = Math.min(file.size, partBase + loaded);
          progress.value = Math.min(
            95,
            Math.round((totalLoaded / Math.max(1, file.size)) * 95),
          );
        },
        signal,
      });
      uploadedBytes += chunk.size;
      progress.value = Math.min(
        95,
        Math.round((uploadedBytes / Math.max(1, file.size)) * 95),
      );
    }
  }

  /** 执行完整知识库文档上传（校验 -> 初始化 -> 分片/直传 -> 提交摄取）。 */
  async function uploadDocument(
    kbId: string,
    file: File,
    maxBytes = AI_KB_MAX_FILE_BYTES,
  ): Promise<AiKbDocVO | null> {
    const validationMsg = validateAiKbUploadFile(file, maxBytes);
    if (validationMsg) {
      errorMessage.value = validationMsg;
      return null;
    }

    reset();
    const controller = new AbortController();
    activeController = controller;
    uploading.value = true;

    try {
      const initResult = await initAiKbDocUploadApi(
        kbId,
        { filename: file.name, fileSize: file.size },
        controller.signal,
      );
      if (activeController !== controller || controller.signal.aborted) {
        return null;
      }
      uploadMode.value = initResult.uploadMode;
      await uploadParts(file, initResult, controller.signal);
      if (activeController !== controller || controller.signal.aborted) {
        return null;
      }
      const doc = await completeAiKbDocUploadApi(
        kbId,
        { docName: file.name, uploadToken: initResult.uploadToken },
        controller.signal,
      );
      progress.value = 100;
      return doc;
    } catch (error) {
      if (
        activeController !== controller ||
        isAbortLikeError(error, controller.signal)
      ) {
        return null;
      }
      errorMessage.value = resolveAiErrorMessage(
        error,
        '文档上传失败，请稍后重试',
      );
      return null;
    } finally {
      if (activeController === controller) {
        activeController = null;
        uploading.value = false;
      }
    }
  }

  watch(
    () => tenantStore.activeTenantId,
    () => {
      if (uploading.value) {
        cancel();
      }
    },
  );

  onBeforeUnmount(() => {
    activeController?.abort();
    activeController = null;
  });

  return {
    cancel,
    errorMessage,
    progress,
    reset,
    uploadDocument,
    uploading,
    uploadMode,
  };
}
