import type { PageQuery } from '#/api';

/**
 * VBen AI 知识库与企业助手（`ext-ai`）强类型接口契约定义。
 * 严格对齐后端 `/admin/ext/ai/**` 9 个控制器 Request/VO/Enum，全部雪花主外键 ID 与 `tenantId` 均为 `string`。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** AI 模型类型。 */
export type AiModelType = 'CHAT' | 'EMBEDDING' | 'RERANK';

/** AI 模型厂商协议编码。 */
export type AiProviderCode =
  | 'DASHSCOPE'
  | 'DEEPSEEK'
  | 'MOCK'
  | 'OLLAMA'
  | 'OPENAI_COMPATIBLE'
  | 'VLLM';

/** 重排模型协议。 */
export type AiRerankProtocol = 'AUTO' | 'DASHSCOPE' | 'OPENAI_COMPATIBLE';

/** 提示词版本标签。 */
export type AiPromptLabel = 'CANARY' | 'DRAFT' | 'PROD';

/** 知识库检索模式。 */
export type AiKbRetrievalMode = 'BM25_ONLY' | 'HYBRID';

/** 知识库文档分块策略。 */
export type AiKbSplitterType = 'MARKDOWN_HEADER' | 'RECURSIVE';

/** 知识库索引重建状态。 */
export type AiKbRebuildStatus = 'FAILED' | 'IDLE' | 'REBUILDING';

/** 知识库与企业助手可见性范围。 */
export type AiVisibilityScope =
  | 'ALL_TENANT'
  | 'PRIVATE'
  | 'SPECIFIED_DEPT_ROLE';

/** 知识库文档来源类型。 */
export type AiKbDocSourceType = 'FILE' | 'MANUAL_TEXT';

/** 知识库文档格式白名单。 */
export type AiKbFileFormat = 'DOCX' | 'MD' | 'PDF' | 'TXT' | 'XLSX';

/** 知识库文档摄取状态。 */
export type AiKbDocParseStatus = 'FAILED' | 'INDEXING' | 'PENDING' | 'READY';

/** 知识库文档三模上传模式。 */
export type AiKbUploadMode =
  | 'PRESIGNED_MULTIPART'
  | 'PRESIGNED_SINGLE'
  | 'SERVER_PROXY';

/** 配额策略作用域。 */
export type AiQuotaScopeType = 'TENANT_DEFAULT' | 'USER_OVERRIDE';

/** AI 审计调用来源。 */
export type AiAuditInvokeSource =
  | 'CHAT_STREAM'
  | 'KB_INGEST'
  | 'MODEL_TEST'
  | 'SPI_CHAT'
  | 'SPI_SEARCH';

/** AI 审计执行状态。 */
export type AiAuditStatus =
  | 'CANCELLED'
  | 'CLIENT_ABORTED'
  | 'ERROR'
  | 'SUCCESS';

/** 通用启停状态更新请求（0 启用，1 停用）。 */
export interface AiStatusUpdateRequest {
  enabled?: boolean;
  status?: number;
}

/* ==================== 模型管理 ==================== */

export interface AiModelPageQuery extends PageQuery {
  modelCode?: string;
  modelName?: string;
  modelType?: AiModelType;
  providerCode?: AiProviderCode;
  sourceScope?: string;
  status?: number;
}

export interface AiModelPageItemVO {
  apiKeyMasked?: null | string;
  baseUrl: string;
  canManage: boolean;
  createTime?: string;
  customHeaderKeys: string[];
  embeddingDimension?: null | number;
  enabled: boolean;
  hasApiKey: boolean;
  id: string;
  inputPricePerMillion: number | string;
  maxContextTokens: number;
  modelCode: string;
  modelIdentifier: string;
  modelName: string;
  modelType: AiModelType;
  outputPricePerMillion: number | string;
  platformShared: boolean;
  providerCode: AiProviderCode;
  remark?: null | string;
  rerankProtocol?: AiRerankProtocol | null;
  shared: boolean;
  status: number;
  supportsReasoning: boolean;
  tenantId: string;
  timeoutSeconds: number;
  updateTime?: string;
}

export interface AiModelDetailVO extends AiModelPageItemVO {
  createBy?: string;
  version: number;
}

export interface AiModelOptionVO {
  embeddingDimension?: null | number;
  id: string;
  inputPricePerMillion: number | string;
  modelCode: string;
  modelName: string;
  modelType: AiModelType;
  outputPricePerMillion: number | string;
  platformShared: boolean;
  providerCode: AiProviderCode;
  shared: boolean;
  supportsReasoning: boolean;
}

export interface AiModelCreateRequest {
  apiKey: string;
  baseUrl: string;
  customHeaders?: Record<string, string>;
  embeddingDimension?: null | number;
  enabled?: boolean;
  inputPricePerMillion?: number;
  maxContextTokens?: number;
  modelCode: string;
  modelIdentifier: string;
  modelName: string;
  modelType: AiModelType;
  outputPricePerMillion?: number;
  platformShared?: boolean;
  providerCode: AiProviderCode;
  remark?: string;
  rerankProtocol?: AiRerankProtocol | null;
  status?: number;
  supportsReasoning?: boolean;
  timeoutSeconds?: number;
}

export interface AiModelUpdateRequest {
  apiKey?: string;
  baseUrl?: string;
  clearCustomHeaders?: boolean;
  customHeaders?: Record<string, string>;
  embeddingDimension?: null | number;
  enabled?: boolean;
  inputPricePerMillion?: number;
  maxContextTokens?: number;
  modelIdentifier?: string;
  modelName?: string;
  outputPricePerMillion?: number;
  platformShared?: boolean;
  providerCode?: AiProviderCode;
  remark?: string;
  removeHeaderKeys?: string[];
  rerankProtocol?: AiRerankProtocol | null;
  status?: number;
  supportsReasoning?: boolean;
  timeoutSeconds?: number;
}

export interface AiModelTestResultVO {
  detectedDimension?: null | number;
  latencyMs: number;
  message: string;
  modelCode: string;
  modelId: string;
  modelType: AiModelType;
  reachable: boolean;
}

/* ==================== 版本化提示词 ==================== */

export interface AiPromptVariableSchema {
  defaultValue?: string;
  description?: string;
  label?: string;
  name: string;
  required?: boolean;
}

export interface AiPromptPageQuery extends PageQuery {
  category?: string;
  promptCode?: string;
  promptName?: string;
  sourceScope?: string;
  status?: number;
}

export interface AiPromptPageItemVO {
  activeLabel: AiPromptLabel;
  activeVersionNo: number;
  canManage: boolean;
  category?: null | string;
  contentPreview: string;
  enabled: boolean;
  id: string;
  platformShared: boolean;
  promptCode: string;
  promptName: string;
  shared: boolean;
  status: number;
  tenantId: string;
  totalVersions: number;
  updateTime?: string;
  variablesSchema: AiPromptVariableSchema[];
}

export interface AiPromptVersionVO {
  canManage: boolean;
  category?: null | string;
  content: string;
  createBy?: string;
  createTime?: string;
  enabled: boolean;
  id: string;
  label: AiPromptLabel;
  platformShared: boolean;
  promptCode: string;
  promptName: string;
  remark?: null | string;
  shared: boolean;
  status: number;
  tenantId: string;
  updateTime?: string;
  variablesSchema: AiPromptVariableSchema[];
  version: number;
  versionNo: number;
}

export interface AiPromptOptionVO {
  activeLabel: AiPromptLabel;
  activeVersionNo: number;
  category?: null | string;
  platformShared: boolean;
  promptCode: string;
  promptName: string;
  shared: boolean;
}

export interface AiPromptCreateRequest {
  category?: string;
  content: string;
  enabled?: boolean;
  label?: AiPromptLabel;
  platformShared?: boolean;
  promptCode: string;
  promptName: string;
  remark?: string;
  status?: number;
  variablesSchema?: AiPromptVariableSchema[];
}

export interface AiPromptUpdateRequest {
  category?: string;
  content?: string;
  enabled?: boolean;
  promptName?: string;
  remark?: string;
  status?: number;
  variablesSchema?: AiPromptVariableSchema[];
}

export interface AiPromptPromoteRequest {
  remark?: string;
  targetLabel?: AiPromptLabel;
}

export interface AiPromptCloneRequest {
  targetLabel?: AiPromptLabel;
  targetPromptCode?: string;
  targetPromptName?: string;
}

/* ==================== 知识库、文档与切片 ==================== */

export interface AiKbPageQuery extends PageQuery {
  kbCode?: string;
  kbName?: string;
  rebuildStatus?: AiKbRebuildStatus;
  retrievalMode?: AiKbRetrievalMode;
  status?: number;
  visibilityScope?: AiVisibilityScope;
}

export interface AiKbPageItemVO {
  activeIndexVersion: number;
  chunkCount: number;
  chunkOverlap: number;
  chunkSize: number;
  createTime?: string;
  description?: null | string;
  docCount: number;
  embeddingDimension: number;
  embeddingModelId?: null | string;
  embeddingModelName?: null | string;
  enabled: boolean;
  id: string;
  kbCode: string;
  kbName: string;
  ownerUserId: string;
  rebuildingIndexVersion?: null | number;
  rebuildStatus: AiKbRebuildStatus;
  retrievalMode: AiKbRetrievalMode;
  splitterType: AiKbSplitterType;
  status: number;
  tenantId: string;
  updateTime?: string;
  visibilityScope: AiVisibilityScope;
}

export interface AiKbDetailVO extends AiKbPageItemVO {
  cachedChunkCount: number;
  createBy?: string;
  dbMaxChunksPerKb: number;
  globalCachedChunkCount: number;
  vectorStoreMode: string;
  version: number;
  visibilityDeptIds: string[];
  visibilityRoleIds: string[];
}

export interface AiKbOptionVO {
  chunkCount: number;
  docCount: number;
  embeddingDimension: number;
  embeddingModelId?: null | string;
  id: string;
  kbCode: string;
  kbName: string;
  retrievalMode: AiKbRetrievalMode;
  visibilityScope: AiVisibilityScope;
}

export interface AiKbCreateRequest {
  chunkOverlap?: number;
  chunkSize?: number;
  description?: string;
  embeddingModelId?: null | string;
  enabled?: boolean;
  kbCode: string;
  kbName: string;
  retrievalMode: AiKbRetrievalMode;
  splitterType?: AiKbSplitterType;
  status?: number;
  visibilityDeptIds?: string[];
  visibilityRoleIds?: string[];
  visibilityScope: AiVisibilityScope;
}

export interface AiKbUpdateRequest {
  chunkOverlap?: number;
  chunkSize?: number;
  description?: string;
  enabled?: boolean;
  kbName?: string;
  splitterType?: AiKbSplitterType;
  status?: number;
  visibilityDeptIds?: string[];
  visibilityRoleIds?: string[];
  visibilityScope?: AiVisibilityScope;
}

export interface AiKbRebuildRequest {
  chunkOverlap?: number;
  chunkSize?: number;
  splitterType?: AiKbSplitterType;
  targetEmbeddingModelId?: null | string;
  targetRetrievalMode?: AiKbRetrievalMode;
}

export interface AiKbSearchTestRequest {
  minScore?: number;
  query: string;
  rerankModelId?: null | string;
  rerankTopN?: number;
  topK?: number;
}

export interface AiKbSearchHitVO {
  bm25Score?: null | number;
  chunkId: string;
  chunkNo: number;
  content: string;
  docId: string;
  docName: string;
  indexVersion: number;
  kbId: string;
  kbName: string;
  metadata: Record<string, unknown>;
  rerankScore?: null | number;
  rrfScore?: null | number;
  score?: null | number;
  vectorScore?: null | number;
}

export interface AiKbSearchTestVO {
  activeIndexVersion: number;
  elapsedMs: number;
  hits: AiKbSearchHitVO[];
  kbId: string;
  kbName: string;
  reranked: boolean;
  rerankModelId?: null | string;
  retrievalMode: AiKbRetrievalMode;
}

export interface AiKbDocPageQuery extends PageQuery {
  docName?: string;
  parseStatus?: AiKbDocParseStatus;
  sourceType?: AiKbDocSourceType;
}

export interface AiKbDocVO {
  chunkCount: number;
  createBy?: string;
  createTime?: string;
  docHash: string;
  docName: string;
  errorMessage?: null | string;
  fileFormat: AiKbFileFormat;
  fileSize: number;
  id: string;
  indexVersion: number;
  kbId: string;
  leaseExpireAt?: null | string;
  objectKey?: null | string;
  parseStatus: AiKbDocParseStatus;
  sourceType: AiKbDocSourceType;
  tenantId: string;
  updateTime?: string;
}

export interface AiKbDocUploadInitRequest {
  filename: string;
  fileSize: number;
}

export interface AiKbUploadPartUrlVO {
  partNumber: number;
  uploadUrl: string;
}

export interface AiKbUploadInitVO {
  expireAt?: string;
  formatCode: string;
  partSize: number;
  partUrls: AiKbUploadPartUrlVO[];
  totalParts: number;
  uploadHeaders?: Record<string, string>;
  uploadMode: AiKbUploadMode;
  uploadToken: string;
  uploadUrl?: null | string;
}

export interface AiKbUploadPartVO {
  partNumber: number;
  partSize: number;
  uploadToken: string;
}

export interface AiKbDocUploadCommitRequest {
  docName?: string;
  uploadToken: string;
}

export interface AiKbManualDocCreateRequest {
  content: string;
  docName: string;
  fileFormat?: 'MD' | 'TXT';
}

export interface AiKbChunkPageQuery extends PageQuery {
  enabled?: number;
  keyword?: string;
}

export interface AiKbChunkVO {
  chunkNo: number;
  content: string;
  createTime?: string;
  docId: string;
  embeddingDimension: number;
  enabled: boolean;
  hasVector: boolean;
  id: string;
  indexVersion: number;
  kbId: string;
  metadataJson?: null | string;
  tokenCount: number;
  updateTime?: string;
}

export interface AiKbChunkUpdateRequest {
  content?: string;
  enabled?: boolean;
}

/* ==================== 企业助手、个人会话与对话 ==================== */

export interface AiAssistantPageQuery extends PageQuery {
  assistantCode?: string;
  assistantName?: string;
  status?: number;
}

export interface AiAssistantPageItemVO {
  assistantCode: string;
  assistantName: string;
  builtIn: boolean;
  chatModelId?: null | string;
  chatModelName?: null | string;
  description?: null | string;
  historyTurns: number;
  icon?: null | string;
  id: string;
  kbIds: string[];
  maxOutputTokens?: null | number;
  minScore: number | string;
  ownerUserId: string;
  promptCode?: null | string;
  promptVersionLabel: AiPromptLabel;
  rerankModelId?: null | string;
  rerankTopN: number;
  sort: number;
  status: number;
  temperature: number | string;
  tenantId: string;
  topK: number;
  updateTime?: string;
  visibilityScope: AiVisibilityScope;
}

export interface AiAssistantDetailVO extends AiAssistantPageItemVO {
  createTime?: string;
  openingMessage?: null | string;
  suggestedQuestions: string[];
  systemPromptOverride?: null | string;
  visibilityDeptIds: string[];
  visibilityRoleIds: string[];
}

export interface AiAssistantAvailableVO {
  assistantCode: string;
  assistantName: string;
  builtIn: boolean;
  chatModelId?: null | string;
  chatModelName?: null | string;
  description?: null | string;
  historyTurns: number;
  icon?: null | string;
  id: string;
  openingMessage?: null | string;
  suggestedQuestions: string[];
}

export interface AiAssistantCreateRequest {
  assistantCode: string;
  assistantName: string;
  chatModelId?: null | string;
  description?: string;
  historyTurns?: number;
  icon?: string;
  kbIds?: string[];
  maxOutputTokens?: null | number;
  minScore?: number;
  openingMessage?: string;
  promptCode?: null | string;
  promptVersionLabel?: AiPromptLabel;
  rerankModelId?: null | string;
  rerankTopN?: number;
  sort?: number;
  status?: number;
  suggestedQuestions?: string[];
  systemPromptOverride?: string;
  temperature?: number;
  topK?: number;
  visibilityDeptIds?: string[];
  visibilityRoleIds?: string[];
  visibilityScope: AiVisibilityScope;
}

export interface AiAssistantUpdateRequest {
  assistantCode?: string;
  assistantName?: string;
  chatModelId?: null | string;
  clearChatModel?: boolean;
  clearMaxOutputTokens?: boolean;
  clearPromptCode?: boolean;
  clearRerankModel?: boolean;
  description?: string;
  historyTurns?: number;
  icon?: string;
  kbIds?: string[];
  maxOutputTokens?: null | number;
  minScore?: number;
  openingMessage?: string;
  promptCode?: null | string;
  promptVersionLabel?: AiPromptLabel;
  rerankModelId?: null | string;
  rerankTopN?: number;
  sort?: number;
  status?: number;
  suggestedQuestions?: string[];
  systemPromptOverride?: string;
  temperature?: number;
  topK?: number;
  visibilityDeptIds?: string[];
  visibilityRoleIds?: string[];
  visibilityScope?: AiVisibilityScope;
}

export interface AiSessionPageQuery extends PageQuery {
  assistantId?: string;
  title?: string;
}

export interface AiSessionVO {
  assistantId: string;
  assistantName?: null | string;
  createTime?: string;
  id: string;
  lastMessageTime: string;
  messageCount: number;
  overrideModelId?: null | string;
  pinned: boolean;
  tenantId: string;
  title: string;
  userId: string;
}

export interface AiSessionCreateRequest {
  assistantId?: string;
  overrideModelId?: null | string;
  title?: string;
}

export interface AiSessionUpdateRequest {
  clearOverrideModel?: boolean;
  overrideModelId?: null | string;
  pinned?: boolean;
  title?: string;
}

export interface AiCitationVO {
  chunkId: string;
  docId: string;
  docName?: null | string;
  index: number;
  kbId: string;
  kbName?: null | string;
  score?: null | number;
  snippet: string;
}

export interface AiMessageVO {
  citations?: AiCitationVO[] | null;
  completionTokens: number;
  content: string;
  createTime?: string;
  durationMs: number;
  errorMessage?: null | string;
  id: string;
  modelId?: null | string;
  modelNameSnapshot?: null | string;
  promptTokens: number;
  reasoningContent?: null | string;
  role: 'ASSISTANT' | 'USER';
  sessionId: string;
  status: 'CANCELLED' | 'COMPLETED' | 'FAILED' | 'STREAMING';
  totalTokens: number;
  traceId?: null | string;
}

export interface AiChatStreamRequest {
  assistantId?: null | string;
  message?: string;
  overrideModelId?: null | string;
  regenerateMessageId?: null | string;
  sessionId?: null | string;
}

export interface AiChatMetaPayload {
  assistantId: string;
  assistantMessageId: string;
  modelCode: string;
  modelId: string;
  modelName: string;
  regenerated: boolean;
  sessionId: string;
  streamId: string;
  traceId?: string;
  userMessageId: string;
}

export interface AiRetrievedDocPayload {
  chunkId?: string;
  docId?: string;
  docName?: string;
  kbId?: string;
  kbName?: string;
  score?: number;
  snippet?: string;
}

/** VBen 对话工作台本地受控消息视图模型（零 `@atengk/*` 类型耦合）。 */
export interface AiLocalChatMessage {
  citations: AiCitationVO[];
  content: string;
  createdAt: number;
  error?: string;
  id: string;
  reasoningCollapsed: boolean;
  reasoningElapsedMs: number;
  reasoningStreaming: boolean;
  reasoningText: string;
  retrievedCount: number;
  role: 'assistant' | 'user';
  status: 'cancelled' | 'completed' | 'error' | 'streaming';
}

/* ==================== 双层硬配额与只读审计 ==================== */

export interface AiQuotaPolicyVO {
  dailyRequestLimit?: null | number | string;
  dailyTokenLimit?: null | number | string;
  id: string;
  modelId: string;
  modelName?: null | string;
  monthlyRequestLimit?: null | number | string;
  monthlyTokenLimit?: null | number | string;
  remark?: null | string;
  scopeType: AiQuotaScopeType;
  status: number;
  targetUserId: string;
  tenantId: string;
  updateTime?: string;
  userDefaultDailyRequestLimit?: null | number | string;
  userDefaultDailyTokenLimit?: null | number | string;
  userDefaultMonthlyRequestLimit?: null | number | string;
  userDefaultMonthlyTokenLimit?: null | number | string;
}

export interface AiQuotaMySummaryVO {
  modelId?: null | string;
  tenantDailyRequestsLimit?: null | number | string;
  tenantDailyRequestsUsed: number | string;
  tenantDailyTokensLimit?: null | number | string;
  tenantDailyTokensUsed: number | string;
  tenantId: string;
  tenantMonthlyRequestsLimit?: null | number | string;
  tenantMonthlyRequestsUsed: number | string;
  tenantMonthlyTokensLimit?: null | number | string;
  tenantMonthlyTokensUsed: number | string;
  userDailyRequestsLimit?: null | number | string;
  userDailyRequestsUsed: number | string;
  userDailyTokensLimit?: null | number | string;
  userDailyTokensUsed: number | string;
  userId: string;
  userMonthlyRequestsLimit?: null | number | string;
  userMonthlyRequestsUsed: number | string;
  userMonthlyTokensLimit?: null | number | string;
  userMonthlyTokensUsed: number | string;
}

export interface AiQuotaPolicyUpsertRequest {
  dailyRequestLimit: null | number;
  dailyTokenLimit: null | number;
  modelId?: string;
  monthlyRequestLimit: null | number;
  monthlyTokenLimit: null | number;
  remark?: string;
  scopeType: AiQuotaScopeType;
  status?: number;
  targetUserId?: string;
  userDefaultDailyRequestLimit?: null | number;
  userDefaultDailyTokenLimit?: null | number;
  userDefaultMonthlyRequestLimit?: null | number;
  userDefaultMonthlyTokenLimit?: null | number;
}

export interface AiAuditLogPageQuery extends PageQuery {
  endTime?: string;
  invokeSource?: AiAuditInvokeSource;
  modelCode?: string;
  modelId?: string;
  startTime?: string;
  status?: AiAuditStatus;
  userId?: string;
  username?: string;
}

export interface AiAuditSummaryQuery {
  endTime?: string;
  invokeSource?: AiAuditInvokeSource;
  modelId?: string;
  startTime?: string;
  userId?: string;
}

export interface AiAuditLogVO {
  assistantId?: null | string;
  completionTokens: number;
  createTime?: string;
  durationMs: number;
  errorCode?: null | string;
  errorMessage?: null | string;
  estimated: boolean;
  estimatedCost: number | string;
  firstTokenMs?: null | number;
  id: string;
  invokeSource: AiAuditInvokeSource;
  modelCode?: null | string;
  modelId?: null | string;
  modelType?: AiModelType | null;
  promptSummary?: null | string;
  promptTokens: number;
  responseSummary?: null | string;
  sessionId?: null | string;
  status: AiAuditStatus;
  tenantId: string;
  totalTokens: number;
  traceId?: null | string;
  userId: string;
  username: string;
}

export interface AiAuditSummaryVO {
  cancelledRequests: number | string;
  errorRequests: number | string;
  successRequests: number | string;
  tenantId: string;
  totalCompletionTokens: number | string;
  totalEstimatedCost: number | string;
  totalPromptTokens: number | string;
  totalRequests: number | string;
  totalTokens: number | string;
}
