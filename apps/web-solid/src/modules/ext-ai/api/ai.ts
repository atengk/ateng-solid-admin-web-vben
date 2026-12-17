import type {
  AiAssistantAvailableVO,
  AiAssistantCreateRequest,
  AiAssistantDetailVO,
  AiAssistantPageItemVO,
  AiAssistantPageQuery,
  AiAssistantUpdateRequest,
  AiAuditLogPageQuery,
  AiAuditLogVO,
  AiAuditSummaryQuery,
  AiAuditSummaryVO,
  AiKbChunkPageQuery,
  AiKbChunkUpdateRequest,
  AiKbChunkVO,
  AiKbCreateRequest,
  AiKbDetailVO,
  AiKbDocPageQuery,
  AiKbDocUploadCommitRequest,
  AiKbDocUploadInitRequest,
  AiKbDocVO,
  AiKbManualDocCreateRequest,
  AiKbOptionVO,
  AiKbPageItemVO,
  AiKbPageQuery,
  AiKbRebuildRequest,
  AiKbSearchTestRequest,
  AiKbSearchTestVO,
  AiKbUpdateRequest,
  AiKbUploadInitVO,
  AiKbUploadPartVO,
  AiMessageVO,
  AiModelCreateRequest,
  AiModelDetailVO,
  AiModelOptionVO,
  AiModelPageItemVO,
  AiModelPageQuery,
  AiModelTestResultVO,
  AiModelType,
  AiModelUpdateRequest,
  AiPromptCloneRequest,
  AiPromptCreateRequest,
  AiPromptOptionVO,
  AiPromptPageItemVO,
  AiPromptPageQuery,
  AiPromptPromoteRequest,
  AiPromptUpdateRequest,
  AiPromptVersionVO,
  AiQuotaMySummaryVO,
  AiQuotaPolicyUpsertRequest,
  AiQuotaPolicyVO,
  AiSessionCreateRequest,
  AiSessionPageQuery,
  AiSessionUpdateRequest,
  AiSessionVO,
  AiStatusUpdateRequest,
} from './types';

import type { AdminRequestConfig, PageResult } from '#/api';

import { createPageResult, formatBatchPathIds, requestClient } from '#/api';

import { sanitizeAiDirectUploadHeaders } from '../ai-helper';

export * from './types';

/**
 * VBen AI 知识库与企业助手后端 `/admin/ext/ai/**` 强类型 REST API 封装（零 `@atengk/*`）。
 * 所有集合与分页响应均保底空数组，重型操作（分片上传、探活、索引重建、召回测试）采用 60s 局部超时。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** 重型操作局部超时（毫秒），对齐网关 `60000ms` 契约。 */
export const AI_HEAVY_REQUEST_TIMEOUT_MS = 60_000;

/* ==================== 1. 模型管理 ==================== */

export async function getAiModelPageApi(
  params?: AiModelPageQuery,
): Promise<PageResult<AiModelPageItemVO>> {
  const page = await requestClient.get<PageResult<AiModelPageItemVO>>(
    '/admin/ext/ai/models/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiModelOptionsApi(
  modelType?: AiModelType,
): Promise<AiModelOptionVO[]> {
  const list = await requestClient.get<AiModelOptionVO[]>(
    '/admin/ext/ai/models/options',
    { params: modelType ? { modelType } : undefined },
  );
  return list ?? [];
}

export async function getAiModelDetailApi(
  id: string,
): Promise<AiModelDetailVO> {
  return requestClient.get<AiModelDetailVO>(
    `/admin/ext/ai/models/${encodeURIComponent(id.trim())}`,
  );
}

export async function createAiModelApi(
  payload: AiModelCreateRequest,
): Promise<AiModelDetailVO> {
  return requestClient.post<AiModelDetailVO>('/admin/ext/ai/models', payload);
}

export async function updateAiModelApi(
  id: string,
  payload: AiModelUpdateRequest,
): Promise<AiModelDetailVO> {
  return requestClient.put<AiModelDetailVO>(
    `/admin/ext/ai/models/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

export async function updateAiModelStatusApi(
  id: string,
  payload: AiStatusUpdateRequest,
): Promise<AiModelDetailVO> {
  return requestClient.put<AiModelDetailVO>(
    `/admin/ext/ai/models/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
}

export async function deleteAiModelsApi(ids: string | string[]): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/ext/ai/models/${pathIds}`);
}

export async function testAiModelApi(id: string): Promise<AiModelTestResultVO> {
  return requestClient.post<AiModelTestResultVO>(
    `/admin/ext/ai/models/${encodeURIComponent(id.trim())}/test`,
    undefined,
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/* ==================== 2. 版本化提示词 ==================== */

export async function getAiPromptPageApi(
  params?: AiPromptPageQuery,
): Promise<PageResult<AiPromptPageItemVO>> {
  const page = await requestClient.get<PageResult<AiPromptPageItemVO>>(
    '/admin/ext/ai/prompts/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiPromptVersionsApi(
  code: string,
  platformShared?: boolean,
): Promise<AiPromptVersionVO[]> {
  const list = await requestClient.get<AiPromptVersionVO[]>(
    `/admin/ext/ai/prompts/${encodeURIComponent(code.trim())}/versions`,
    {
      params: platformShared === undefined ? undefined : { platformShared },
    },
  );
  return list ?? [];
}

export async function getAiPromptOptionsApi(): Promise<AiPromptOptionVO[]> {
  const list = await requestClient.get<AiPromptOptionVO[]>(
    '/admin/ext/ai/prompts/options',
  );
  return list ?? [];
}

export async function createAiPromptApi(
  payload: AiPromptCreateRequest,
): Promise<AiPromptVersionVO> {
  return requestClient.post<AiPromptVersionVO>(
    '/admin/ext/ai/prompts',
    payload,
  );
}

export async function updateAiPromptApi(
  id: string,
  payload: AiPromptUpdateRequest,
): Promise<AiPromptVersionVO> {
  return requestClient.put<AiPromptVersionVO>(
    `/admin/ext/ai/prompts/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

export async function promoteAiPromptApi(
  id: string,
  payload?: AiPromptPromoteRequest,
): Promise<AiPromptVersionVO> {
  return requestClient.post<AiPromptVersionVO>(
    `/admin/ext/ai/prompts/${encodeURIComponent(id.trim())}/promote`,
    payload ?? { targetLabel: 'PROD' },
  );
}

export async function cloneAiPromptApi(
  id: string,
  payload?: AiPromptCloneRequest,
): Promise<AiPromptVersionVO> {
  return requestClient.post<AiPromptVersionVO>(
    `/admin/ext/ai/prompts/${encodeURIComponent(id.trim())}/clone`,
    payload ?? {},
  );
}

export async function deleteAiPromptApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/ext/ai/prompts/${encodeURIComponent(id.trim())}`,
  );
}

/* ==================== 3. 知识库与召回测试 ==================== */

export async function getAiKbPageApi(
  params?: AiKbPageQuery,
): Promise<PageResult<AiKbPageItemVO>> {
  const page = await requestClient.get<PageResult<AiKbPageItemVO>>(
    '/admin/ext/ai/kbs/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiKbOptionsApi(): Promise<AiKbOptionVO[]> {
  const list = await requestClient.get<AiKbOptionVO[]>(
    '/admin/ext/ai/kbs/options',
  );
  return list ?? [];
}

export async function getAiKbDetailApi(id: string): Promise<AiKbDetailVO> {
  return requestClient.get<AiKbDetailVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(id.trim())}`,
  );
}

export async function createAiKbApi(
  payload: AiKbCreateRequest,
): Promise<AiKbDetailVO> {
  return requestClient.post<AiKbDetailVO>('/admin/ext/ai/kbs', payload);
}

export async function updateAiKbApi(
  id: string,
  payload: AiKbUpdateRequest,
): Promise<AiKbDetailVO> {
  return requestClient.put<AiKbDetailVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

export async function rebuildAiKbApi(
  id: string,
  payload?: AiKbRebuildRequest,
): Promise<AiKbDetailVO> {
  return requestClient.post<AiKbDetailVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(id.trim())}/rebuild`,
    payload ?? {},
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

export async function deleteAiKbsApi(ids: string | string[]): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/ext/ai/kbs/${pathIds}`);
}

export async function searchTestAiKbApi(
  id: string,
  payload: AiKbSearchTestRequest,
): Promise<AiKbSearchTestVO> {
  return requestClient.post<AiKbSearchTestVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(id.trim())}/search-test`,
    payload,
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/* ==================== 4. 文档三模上传与切片微调 ==================== */

export async function initAiKbDocUploadApi(
  kbId: string,
  payload: AiKbDocUploadInitRequest,
  signal?: AbortSignal,
): Promise<AiKbUploadInitVO> {
  return requestClient.post<AiKbUploadInitVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(kbId.trim())}/docs/upload-init`,
    payload,
    { signal },
  );
}

/** 纯净直传二进制块至对象存储预签名 URL（严禁携带管理端鉴权头与 Cookie）。 */
export async function putAiKbPresignedChunkApi(
  uploadUrl: string,
  payload: Blob,
  rawHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<void> {
  const headers = sanitizeAiDirectUploadHeaders(rawHeaders);
  const response = await fetch(uploadUrl, {
    body: payload,
    credentials: 'omit',
    headers,
    method: 'PUT',
    signal,
  });
  if (!response.ok) {
    throw new Error(`对象存储直传失败（HTTP ${response.status}）`);
  }
}

export async function uploadAiKbProxyPartApi(
  uploadToken: string,
  partNumber: number,
  chunk: Blob,
  options?: {
    onUploadProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<AiKbUploadPartVO> {
  return requestClient.put<AiKbUploadPartVO>(
    `/admin/ext/ai/kbs/upload-parts/${encodeURIComponent(uploadToken.trim())}/${partNumber}`,
    chunk,
    {
      headers: { 'Content-Type': 'application/octet-stream' },
      onUploadProgress: options?.onUploadProgress
        ? (event) => {
            const total = event.total ?? chunk.size;
            options.onUploadProgress?.(event.loaded, total);
          }
        : undefined,
      signal: options?.signal,
      timeout: AI_HEAVY_REQUEST_TIMEOUT_MS,
    },
  );
}

export async function completeAiKbDocUploadApi(
  kbId: string,
  payload: AiKbDocUploadCommitRequest,
  signal?: AbortSignal,
): Promise<AiKbDocVO> {
  return requestClient.post<AiKbDocVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(kbId.trim())}/docs/upload-commit`,
    payload,
    { signal, timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

export async function createAiKbDocManualApi(
  kbId: string,
  payload: AiKbManualDocCreateRequest,
): Promise<AiKbDocVO> {
  return requestClient.post<AiKbDocVO>(
    `/admin/ext/ai/kbs/${encodeURIComponent(kbId.trim())}/docs/manual`,
    payload,
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

export async function getAiKbDocPageApi(
  kbId: string,
  params?: AiKbDocPageQuery,
): Promise<PageResult<AiKbDocVO>> {
  const page = await requestClient.get<PageResult<AiKbDocVO>>(
    `/admin/ext/ai/kbs/${encodeURIComponent(kbId.trim())}/docs/page`,
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function retryAiKbDocApi(docId: string): Promise<AiKbDocVO> {
  return requestClient.post<AiKbDocVO>(
    `/admin/ext/ai/kbs/docs/${encodeURIComponent(docId.trim())}/retry`,
    undefined,
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

export async function deleteAiKbDocApi(docId: string): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/ext/ai/kbs/docs/${encodeURIComponent(docId.trim())}`,
  );
}

export async function getAiKbChunkPageApi(
  docId: string,
  params?: AiKbChunkPageQuery,
): Promise<PageResult<AiKbChunkVO>> {
  const page = await requestClient.get<PageResult<AiKbChunkVO>>(
    `/admin/ext/ai/kbs/docs/${encodeURIComponent(docId.trim())}/chunks/page`,
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function updateAiKbChunkApi(
  chunkId: string,
  payload: AiKbChunkUpdateRequest,
): Promise<AiKbChunkVO> {
  return requestClient.put<AiKbChunkVO>(
    `/admin/ext/ai/kbs/chunks/${encodeURIComponent(chunkId.trim())}`,
    payload,
    { timeout: AI_HEAVY_REQUEST_TIMEOUT_MS },
  );
}

/* ==================== 5. 企业助手 ==================== */

export async function getAiAssistantPageApi(
  params?: AiAssistantPageQuery,
): Promise<PageResult<AiAssistantPageItemVO>> {
  const page = await requestClient.get<PageResult<AiAssistantPageItemVO>>(
    '/admin/ext/ai/assistants/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiAvailableAssistantsApi(): Promise<
  AiAssistantAvailableVO[]
> {
  const list = await requestClient.get<AiAssistantAvailableVO[]>(
    '/admin/ext/ai/assistants/available',
  );
  return list ?? [];
}

export async function getAiAssistantDetailApi(
  id: string,
): Promise<AiAssistantDetailVO> {
  return requestClient.get<AiAssistantDetailVO>(
    `/admin/ext/ai/assistants/${encodeURIComponent(id.trim())}`,
  );
}

export async function createAiAssistantApi(
  payload: AiAssistantCreateRequest,
): Promise<AiAssistantDetailVO> {
  return requestClient.post<AiAssistantDetailVO>(
    '/admin/ext/ai/assistants',
    payload,
  );
}

export async function updateAiAssistantApi(
  id: string,
  payload: AiAssistantUpdateRequest,
): Promise<AiAssistantDetailVO> {
  return requestClient.put<AiAssistantDetailVO>(
    `/admin/ext/ai/assistants/${encodeURIComponent(id.trim())}`,
    payload,
  );
}

export async function updateAiAssistantStatusApi(
  id: string,
  payload: AiStatusUpdateRequest,
): Promise<AiAssistantDetailVO> {
  return requestClient.put<AiAssistantDetailVO>(
    `/admin/ext/ai/assistants/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
}

export async function deleteAiAssistantsApi(
  ids: string | string[],
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(`/admin/ext/ai/assistants/${pathIds}`);
}

/* ==================== 6. 个人会话与流式取消 ==================== */

export async function getAiSessionPageApi(
  params?: AiSessionPageQuery,
): Promise<PageResult<AiSessionVO>> {
  const page = await requestClient.get<PageResult<AiSessionVO>>(
    '/admin/ext/ai/sessions/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiSessionMessagesApi(
  sessionId: string,
): Promise<AiMessageVO[]> {
  const list = await requestClient.get<AiMessageVO[]>(
    `/admin/ext/ai/sessions/${encodeURIComponent(sessionId.trim())}/messages`,
  );
  return list ?? [];
}

export async function createAiSessionApi(
  payload?: AiSessionCreateRequest,
): Promise<AiSessionVO> {
  return requestClient.post<AiSessionVO>(
    '/admin/ext/ai/sessions',
    payload ?? {},
  );
}

export async function updateAiSessionApi(
  sessionId: string,
  payload: AiSessionUpdateRequest,
): Promise<AiSessionVO> {
  return requestClient.put<AiSessionVO>(
    `/admin/ext/ai/sessions/${encodeURIComponent(sessionId.trim())}`,
    payload,
  );
}

export async function deleteAiSessionApi(sessionId: string): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/ext/ai/sessions/${encodeURIComponent(sessionId.trim())}`,
  );
}

/** 主动中止本人当前在途流式生成任务（跨节点 Pub/Sub 同步取消）。 */
export async function cancelAiChatStreamApi(streamId: string): Promise<void> {
  const safeId = streamId.trim();
  if (!safeId) {
    return;
  }
  await requestClient.post<unknown>(
    `/admin/ext/ai/chat/cancel/${encodeURIComponent(safeId)}`,
    undefined,
    { silentError: true } as AdminRequestConfig,
  );
}

/* ==================== 7. 双层硬配额与只读审计 ==================== */

export async function getAiQuotaPoliciesApi(): Promise<AiQuotaPolicyVO[]> {
  const list = await requestClient.get<AiQuotaPolicyVO[]>(
    '/admin/ext/ai/quotas/policies',
  );
  return list ?? [];
}

export async function getAiMyQuotaSummaryApi(
  modelId?: string,
): Promise<AiQuotaMySummaryVO> {
  return requestClient.get<AiQuotaMySummaryVO>(
    '/admin/ext/ai/quotas/my-summary',
    { params: modelId ? { modelId } : undefined },
  );
}

export async function upsertAiQuotaPolicyApi(
  payload: AiQuotaPolicyUpsertRequest,
): Promise<AiQuotaPolicyVO> {
  return requestClient.put<AiQuotaPolicyVO>(
    '/admin/ext/ai/quotas/policies',
    payload,
  );
}

export async function deleteAiQuotaPolicyApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `/admin/ext/ai/quotas/policies/${encodeURIComponent(id.trim())}`,
  );
}

export async function getAiAuditLogPageApi(
  params?: AiAuditLogPageQuery,
): Promise<PageResult<AiAuditLogVO>> {
  const page = await requestClient.get<PageResult<AiAuditLogVO>>(
    '/admin/ext/ai/audit/logs/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

export async function getAiAuditSummaryApi(
  params?: AiAuditSummaryQuery,
): Promise<AiAuditSummaryVO> {
  return requestClient.get<AiAuditSummaryVO>('/admin/ext/ai/audit/summary', {
    params,
  });
}
