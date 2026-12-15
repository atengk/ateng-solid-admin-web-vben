import type {
  WorkflowAdminReassignRequest,
  WorkflowAdminTerminateRequest,
  WorkflowApproveTaskRequest,
  WorkflowAttachmentCompleteRequest,
  WorkflowAttachmentDownloadVO,
  WorkflowAttachmentInitRequest,
  WorkflowAttachmentInitVO,
  WorkflowAttachmentVO,
  WorkflowAvailableDefinitionVO,
  WorkflowCcPageQuery,
  WorkflowCcProcessRequest,
  WorkflowCcReadBatchRequest,
  WorkflowCcRecordVO,
  WorkflowDefinitionPageQuery,
  WorkflowDefinitionVersionVO,
  WorkflowDefinitionVO,
  WorkflowInstanceDetailVO,
  WorkflowInstancePageQuery,
  WorkflowInstanceResubmitRequest,
  WorkflowInstanceStartRequest,
  WorkflowInstanceVO,
  WorkflowInstanceWithdrawRequest,
  WorkflowPresetVO,
  WorkflowRecipientOptionsVO,
  WorkflowRejectTaskRequest,
  WorkflowReturnableNodeVO,
  WorkflowReturnTaskRequest,
  WorkflowSaveDraftRequest,
  WorkflowServiceHandlerVO,
  WorkflowTaskDetailVO,
  WorkflowTaskPageQuery,
  WorkflowTaskVO,
  WorkflowTransferTaskRequest,
  WorkflowValidateDefinitionRequest,
  WorkflowValidationVO,
  WorkflowWorkbenchCountsVO,
} from './types';

import type { PageResult } from '#/api';

import {
  AUTH_TOKEN_HEADER,
  createPageResult,
  requestClient,
  TENANT_ID_HEADER,
} from '#/api';

/**
 * 轻量审批工作流全量 REST HTTP API 封装（精确对齐后端 5 个控制器 40 个端点，零外部自研组件包依赖）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const WORKFLOW_BASE = '/admin/ext/workflow';

const DIRECT_FORBIDDEN_HEADER_NAMES = new Set([
  AUTH_TOKEN_HEADER.toLowerCase(),
  'authorization',
  'connection',
  'content-length',
  'host',
  TENANT_ID_HEADER.toLowerCase(),
]);

function normalizePage<T>(
  page: null | PageResult<T> | undefined,
): PageResult<T> {
  return createPageResult(
    Array.isArray(page?.records) ? page.records : [],
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

function encodeSegment(raw: string): string {
  return encodeURIComponent(raw.trim());
}

/**
 * 清洗对象存储预签名直传请求头，剥离认证头、租户头与浏览器禁止覆写头。
 */
export function sanitizeAttachmentDirectUploadHeaders(
  rawHeaders?: Readonly<Record<string, string>>,
): Record<string, string> {
  if (!rawHeaders) {
    return {};
  }
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    const cleanKey = key.trim();
    if (
      !cleanKey ||
      DIRECT_FORBIDDEN_HEADER_NAMES.has(cleanKey.toLowerCase())
    ) {
      continue;
    }
    if (typeof value === 'string' && value.length > 0) {
      sanitized[cleanKey] = value;
    }
  }
  return sanitized;
}

// ---------- 流程定义治理与通用选项（13 端点） ----------

export async function listServiceHandlersApi(): Promise<
  WorkflowServiceHandlerVO[]
> {
  const list = await requestClient.get<WorkflowServiceHandlerVO[]>(
    `${WORKFLOW_BASE}/service-handlers`,
  );
  return Array.isArray(list) ? list : [];
}

export async function listWorkflowPresetsApi(): Promise<WorkflowPresetVO[]> {
  const list = await requestClient.get<WorkflowPresetVO[]>(
    `${WORKFLOW_BASE}/definitions/presets`,
  );
  return Array.isArray(list) ? list : [];
}

export async function getDefinitionPageApi(
  params?: WorkflowDefinitionPageQuery,
): Promise<PageResult<WorkflowDefinitionVO>> {
  const page = await requestClient.get<PageResult<WorkflowDefinitionVO>>(
    `${WORKFLOW_BASE}/definitions/page`,
    { params },
  );
  return normalizePage(page);
}

export async function getDefinitionDetailApi(
  processKey: string,
): Promise<WorkflowDefinitionVO> {
  return await requestClient.get<WorkflowDefinitionVO>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}`,
  );
}

export async function listDefinitionVersionsApi(
  processKey: string,
): Promise<WorkflowDefinitionVersionVO[]> {
  const list = await requestClient.get<WorkflowDefinitionVersionVO[]>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}/versions`,
  );
  return Array.isArray(list) ? list : [];
}

export async function getDefinitionVersionDetailApi(
  processKey: string,
  versionNo: number,
): Promise<WorkflowDefinitionVersionVO> {
  return await requestClient.get<WorkflowDefinitionVersionVO>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}/versions/${versionNo}`,
  );
}

export async function validateDefinitionApi(
  data: WorkflowValidateDefinitionRequest,
): Promise<WorkflowValidationVO> {
  const result = await requestClient.post<WorkflowValidationVO>(
    `${WORKFLOW_BASE}/definitions/validate`,
    data,
  );
  return {
    issues: Array.isArray(result?.issues) ? result.issues : [],
    valid: result?.valid ?? false,
  };
}

export async function saveDefinitionDraftApi(
  data: WorkflowSaveDraftRequest,
): Promise<WorkflowDefinitionVO> {
  return await requestClient.post<WorkflowDefinitionVO>(
    `${WORKFLOW_BASE}/definitions/draft`,
    data,
  );
}

export async function publishDefinitionApi(
  processKey: string,
): Promise<WorkflowDefinitionVersionVO> {
  return await requestClient.post<WorkflowDefinitionVersionVO>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}/publish`,
  );
}

export async function suspendDefinitionApi(
  processKey: string,
): Promise<WorkflowDefinitionVO> {
  return await requestClient.put<WorkflowDefinitionVO>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}/suspend`,
  );
}

export async function resumeDefinitionApi(
  processKey: string,
): Promise<WorkflowDefinitionVO> {
  return await requestClient.put<WorkflowDefinitionVO>(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}/resume`,
  );
}

export async function deleteDefinitionApi(processKey: string): Promise<void> {
  await requestClient.delete(
    `${WORKFLOW_BASE}/definitions/${encodeSegment(processKey)}`,
  );
}

export async function getRecipientOptionsApi(params?: {
  keyword?: string;
  limit?: number;
}): Promise<WorkflowRecipientOptionsVO> {
  const res = await requestClient.get<WorkflowRecipientOptionsVO>(
    `${WORKFLOW_BASE}/recipients/options`,
    { params },
  );
  return {
    departments: Array.isArray(res?.departments) ? res.departments : [],
    roles: Array.isArray(res?.roles) ? res.roles : [],
    users: Array.isArray(res?.users) ? res.users : [],
  };
}

// ---------- 发起申请与个人视角实例（6 端点） ----------

export async function listAvailableDefinitionsApi(): Promise<
  WorkflowAvailableDefinitionVO[]
> {
  const list = await requestClient.get<WorkflowAvailableDefinitionVO[]>(
    `${WORKFLOW_BASE}/definitions/available`,
  );
  return Array.isArray(list) ? list : [];
}

export async function startWorkflowInstanceApi(
  data: WorkflowInstanceStartRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/instances/start`,
    data,
  );
}

export async function resubmitWorkflowInstanceApi(
  instanceId: string,
  data?: WorkflowInstanceResubmitRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/instances/${encodeSegment(instanceId)}/resubmit`,
    data ?? {},
  );
}

export async function withdrawWorkflowInstanceApi(
  instanceId: string,
  data?: WorkflowInstanceWithdrawRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/instances/${encodeSegment(instanceId)}/withdraw`,
    data ?? {},
  );
}

export async function getMyStartedInstancePageApi(
  params?: WorkflowInstancePageQuery,
): Promise<PageResult<WorkflowInstanceVO>> {
  const page = await requestClient.get<PageResult<WorkflowInstanceVO>>(
    `${WORKFLOW_BASE}/instances/my-started/page`,
    { params },
  );
  return normalizePage(page);
}

export async function getPersonalInstanceDetailApi(
  instanceId: string,
): Promise<WorkflowInstanceDetailVO> {
  return await requestClient.get<WorkflowInstanceDetailVO>(
    `${WORKFLOW_BASE}/instances/${encodeSegment(instanceId)}`,
  );
}

// ---------- 我的审批工作台（13 端点） ----------

export async function getTodoTaskPageApi(
  params?: WorkflowTaskPageQuery,
): Promise<PageResult<WorkflowTaskVO>> {
  const page = await requestClient.get<PageResult<WorkflowTaskVO>>(
    `${WORKFLOW_BASE}/tasks/todo/page`,
    { params },
  );
  return normalizePage(page);
}

export async function getDoneTaskPageApi(
  params?: WorkflowTaskPageQuery,
): Promise<PageResult<WorkflowTaskVO>> {
  const page = await requestClient.get<PageResult<WorkflowTaskVO>>(
    `${WORKFLOW_BASE}/tasks/done/page`,
    { params },
  );
  return normalizePage(page);
}

export async function getWorkbenchCountsApi(): Promise<WorkflowWorkbenchCountsVO> {
  const counts = await requestClient.get<WorkflowWorkbenchCountsVO>(
    `${WORKFLOW_BASE}/tasks/workbench-counts`,
  );
  return {
    returnedCount: counts?.returnedCount ?? 0,
    todoCount: counts?.todoCount ?? 0,
    unreadCcCount: counts?.unreadCcCount ?? 0,
  };
}

export async function getTaskDetailApi(
  taskId: string,
): Promise<WorkflowTaskDetailVO> {
  return await requestClient.get<WorkflowTaskDetailVO>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}`,
  );
}

export async function approveTaskApi(
  taskId: string,
  data?: WorkflowApproveTaskRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}/approve`,
    data ?? {},
  );
}

export async function rejectTaskApi(
  taskId: string,
  data?: WorkflowRejectTaskRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}/reject`,
    data ?? {},
  );
}

export async function getReturnableNodesApi(
  taskId: string,
): Promise<WorkflowReturnableNodeVO[]> {
  const list = await requestClient.get<WorkflowReturnableNodeVO[]>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}/returnable-nodes`,
  );
  return Array.isArray(list) ? list : [];
}

export async function returnTaskApi(
  taskId: string,
  data: WorkflowReturnTaskRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}/return`,
    data,
  );
}

export async function transferTaskApi(
  taskId: string,
  data: WorkflowTransferTaskRequest,
): Promise<WorkflowTaskVO> {
  return await requestClient.post<WorkflowTaskVO>(
    `${WORKFLOW_BASE}/tasks/${encodeSegment(taskId)}/transfer`,
    data,
  );
}

export async function ccWorkflowInstanceApi(
  instanceId: string,
  data: WorkflowCcProcessRequest,
): Promise<void> {
  await requestClient.post(
    `${WORKFLOW_BASE}/instances/${encodeSegment(instanceId)}/cc`,
    data,
  );
}

export async function getCcPageApi(
  params?: WorkflowCcPageQuery,
): Promise<PageResult<WorkflowCcRecordVO>> {
  const page = await requestClient.get<PageResult<WorkflowCcRecordVO>>(
    `${WORKFLOW_BASE}/cc/page`,
    { params },
  );
  return normalizePage(page);
}

export async function markCcReadApi(ccId: string): Promise<void> {
  await requestClient.put(`${WORKFLOW_BASE}/cc/${encodeSegment(ccId)}/read`);
}

export async function markCcReadBatchApi(ccIds: string[]): Promise<number> {
  const payload: WorkflowCcReadBatchRequest = { ccIds };
  const count = await requestClient.put<number>(
    `${WORKFLOW_BASE}/cc/read-batch`,
    payload,
  );
  return count ?? 0;
}

// ---------- 实例监控与特权干预（4 端点） ----------

export async function getManageInstancePageApi(
  params?: WorkflowInstancePageQuery,
): Promise<PageResult<WorkflowInstanceVO>> {
  const page = await requestClient.get<PageResult<WorkflowInstanceVO>>(
    `${WORKFLOW_BASE}/manage/instances/page`,
    { params },
  );
  return normalizePage(page);
}

export async function getManageInstanceDetailApi(
  instanceId: string,
): Promise<WorkflowInstanceDetailVO> {
  return await requestClient.get<WorkflowInstanceDetailVO>(
    `${WORKFLOW_BASE}/manage/instances/${encodeSegment(instanceId)}`,
  );
}

export async function reassignManageTaskApi(
  taskId: string,
  data: WorkflowAdminReassignRequest,
): Promise<WorkflowTaskVO> {
  return await requestClient.post<WorkflowTaskVO>(
    `${WORKFLOW_BASE}/manage/tasks/${encodeSegment(taskId)}/reassign`,
    data,
  );
}

export async function terminateManageInstanceApi(
  instanceId: string,
  data?: WorkflowAdminTerminateRequest,
): Promise<WorkflowInstanceVO> {
  return await requestClient.post<WorkflowInstanceVO>(
    `${WORKFLOW_BASE}/manage/instances/${encodeSegment(instanceId)}/terminate`,
    data ?? {},
  );
}

// ---------- 受控审批附件三模上传与现签下载（4 端点 + 纯净直传） ----------

export async function initAttachmentUploadApi(
  data: WorkflowAttachmentInitRequest,
  signal?: AbortSignal,
): Promise<WorkflowAttachmentInitVO> {
  const res = await requestClient.post<WorkflowAttachmentInitVO>(
    `${WORKFLOW_BASE}/attachments/upload-init`,
    data,
    { signal },
  );
  return {
    ...res,
    partUrls: Array.isArray(res?.partUrls) ? res.partUrls : [],
    uploadHeaders: res?.uploadHeaders ?? {},
  };
}

/**
 * 使用无凭证纯净 `fetch(..., { credentials: 'omit' })` 向对象存储预签名地址直传单文件或单个分片。
 */
export async function putAttachmentPresignedObjectApi(
  uploadUrl: string,
  payload: Blob,
  rawHeaders?: Readonly<Record<string, string>>,
  signal?: AbortSignal,
): Promise<void> {
  const headers = sanitizeAttachmentDirectUploadHeaders(rawHeaders);
  const response = await fetch(uploadUrl, {
    body: payload,
    credentials: 'omit',
    headers,
    method: 'PUT',
    signal,
  });
  if (!response.ok) {
    throw new Error(`附件对象存储预签名直传失败（HTTP ${response.status}）`);
  }
}

export async function uploadAttachmentProxyPartApi(
  uploadToken: string,
  partNumber: number,
  chunk: Blob,
  options?: {
    onUploadProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  await requestClient.put(
    `${WORKFLOW_BASE}/attachments/upload-parts/${encodeSegment(uploadToken)}/${partNumber}`,
    chunk,
    {
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      onUploadProgress: options?.onUploadProgress
        ? (event) => {
            const total = event.total ?? chunk.size;
            options.onUploadProgress?.(event.loaded, total);
          }
        : undefined,
      signal: options?.signal,
      timeout: 120_000,
    },
  );
}

export async function completeAttachmentUploadApi(
  data: WorkflowAttachmentCompleteRequest,
  signal?: AbortSignal,
): Promise<WorkflowAttachmentVO> {
  return await requestClient.post<WorkflowAttachmentVO>(
    `${WORKFLOW_BASE}/attachments/upload-complete`,
    data,
    { signal },
  );
}

export async function getAttachmentDownloadUrlApi(
  fileId: string,
): Promise<WorkflowAttachmentDownloadVO> {
  return await requestClient.get<WorkflowAttachmentDownloadVO>(
    `${WORKFLOW_BASE}/attachments/${encodeSegment(fileId)}/download-url`,
  );
}
