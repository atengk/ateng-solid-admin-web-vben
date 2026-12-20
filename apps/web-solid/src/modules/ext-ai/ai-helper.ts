import type { Config as DomPurifyConfig } from 'dompurify';

import type {
  AiAuditInvokeSource,
  AiAuditStatus,
  AiKbDocParseStatus,
  AiKbRebuildStatus,
  AiKbRetrievalMode,
  AiKbSplitterType,
  AiLocalChatMessage,
  AiMessageVO,
  AiModelType,
  AiPromptLabel,
  AiProviderCode,
  AiQuotaScopeType,
  AiRerankProtocol,
  AiVisibilityScope,
} from './api/types';

import { DEFAULT_TENANT_ID, isAdminApiError } from '#/api';

/**
 * VBen AI 中心共享常量、错误码映射、表单选项、增量命名 SSE 帧解析器
 * 与懒加载安全 Markdown + DOMPurify 清洗引擎（零 `v-html`、零 `innerHTML`、零外部私有组件库依赖）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** Ant Design Tag 语义色。 */
export type AiBadgeColor =
  | 'blue'
  | 'default'
  | 'error'
  | 'geekblue'
  | 'orange'
  | 'processing'
  | 'success'
  | 'warning';

/** 增量命名 SSE 事件帧。 */
export interface ParsedAiSseEvent {
  data: string;
  event: string;
}

/** `ext-ai` 细粒度权限编码（对齐 V1.0.0 菜单种子 `62101 ~ 62503`）。 */
export const AI_PERMS = {
  ASSISTANT_LIST: 'ext:ai:assistant:list',
  ASSISTANT_MANAGE: 'ext:ai:assistant:manage',
  AUDIT_LIST: 'ext:ai:audit:list',
  CHAT_USE: 'ext:ai:chat:use',
  KB_LIST: 'ext:ai:kb:list',
  KB_MANAGE: 'ext:ai:kb:manage',
  MODEL_LIST: 'ext:ai:model:list',
  MODEL_MANAGE: 'ext:ai:model:manage',
  PROMPT_LIST: 'ext:ai:prompt:list',
  PROMPT_MANAGE: 'ext:ai:prompt:manage',
  QUOTA_LIST: 'ext:ai:quota:list',
  QUOTA_MANAGE: 'ext:ai:quota:manage',
} as const;

/** 知识库文档单文件大小上限（20MB）。 */
export const AI_KB_MAX_FILE_BYTES = 20 * 1024 * 1024;

/** 知识库允许上传的 5 类文档扩展名白名单。 */
export const AI_KB_ALLOWED_EXTENSIONS = [
  'pdf',
  'docx',
  'xlsx',
  'txt',
  'md',
] as const;

/** `123001 ~ 123026` 全部 26 项业务错误码友好中文映射。 */
export const AI_RESULT_CODE_MESSAGES: Record<number, string> = {
  123_001: 'AI 模型不存在或无权访问',
  123_002: '当前未配置可用对话模型或模型已停用',
  123_003: '模型编码在当前租户下已存在',
  123_004: '模型服务地址不合法或未通过内网安全白名单校验',
  123_005: '平台共享模型仅平台管理员可编辑或删除',
  123_006: '该模型已被知识库、助手或配额规则引用，请先解绑后再删除',
  123_007: '模型连通性探测失败，请检查密钥、地址或模型标识',
  123_008: '提示词版本不存在或无权访问',
  123_009: '平台共享提示词仅平台管理员可修改，请先克隆至本租户',
  123_010: '该提示词已被启用助手引用，禁止删空全部版本',
  123_011: '知识库不存在或正在重建索引中，请稍后再试',
  123_012: '知识库切片数超出当前轻量存储模式上限，请精简文档或启用 Milvus',
  123_013: '当前知识库已存在相同内容的文档，请勿重复上传',
  123_014: '文档格式不受支持、魔数校验失败或超出 20MB 限制',
  123_015: '文档上传会话不存在、已过期或归属无效',
  123_016: '文档正在解析切片中，请勿并发删除或重复提交',
  123_017: '非私有可见的助手严禁绑定个人私有知识库',
  123_018: '系统内置通用助手不可删除或修改编码',
  123_019: '无权访问他人个人对话会话或禁止跨租户观察态发起对话',
  123_020: '流式会话不存在或无权中止该生成任务',
  123_021: '当前租户 AI 调用次数已达上限，请明日再试或联系管理员调整',
  123_022: '当前租户 AI Token 配额已耗尽，请明日再试或联系管理员调整',
  123_023: '您的个人 AI 调用次数已达今日或本月上限',
  123_024: '您的个人 AI Token 配额已达上限',
  123_025: 'AI 请求过于频繁，请稍后重试',
  123_026: '请求内容触发安全合规护栏拦截，已中止本次请求',
};

/** 解析 AI 域业务异常为友好中文提示。 */
export function resolveAiErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (isAdminApiError(error)) {
    const mapped = AI_RESULT_CODE_MESSAGES[error.code];
    return error.msg || mapped || fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

export const AI_ENABLED_STATUS_OPTIONS = [
  { label: '启用', value: 0 },
  { label: '停用', value: 1 },
] as const;

export const AI_SOURCE_SCOPE_OPTIONS = [
  { label: '全部可见', value: 'ALL' },
  { label: '本租户自建', value: 'TENANT' },
  { label: '平台只读共享', value: 'PLATFORM_SHARED' },
] as const;

export const AI_MODEL_TYPE_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiModelType;
}> = [
  { color: 'processing', label: '对话模型 (CHAT)', value: 'CHAT' },
  { color: 'success', label: '嵌入模型 (EMBEDDING)', value: 'EMBEDDING' },
  { color: 'warning', label: '精排模型 (RERANK)', value: 'RERANK' },
];

export const AI_PROVIDER_CODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: AiProviderCode;
}> = [
  { label: 'OpenAI 兼容', value: 'OPENAI_COMPATIBLE' },
  { label: 'DeepSeek', value: 'DEEPSEEK' },
  { label: '阿里百炼 (DashScope)', value: 'DASHSCOPE' },
  { label: 'Ollama 本地', value: 'OLLAMA' },
  { label: 'vLLM 私有网关', value: 'VLLM' },
  { label: '离线 Mock 服务', value: 'MOCK' },
];

export const AI_RERANK_PROTOCOL_OPTIONS: ReadonlyArray<{
  label: string;
  value: AiRerankProtocol;
}> = [
  { label: '自动探测 (AUTO)', value: 'AUTO' },
  { label: 'OpenAI 兼容', value: 'OPENAI_COMPATIBLE' },
  { label: '阿里百炼原生 (DASHSCOPE)', value: 'DASHSCOPE' },
];

export const AI_PROMPT_LABEL_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiPromptLabel;
}> = [
  { color: 'default', label: '草稿 (DRAFT)', value: 'DRAFT' },
  { color: 'warning', label: '灰度 (CANARY)', value: 'CANARY' },
  { color: 'success', label: '生产 (PROD)', value: 'PROD' },
];

export const AI_KB_RETRIEVAL_MODE_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiKbRetrievalMode;
}> = [
  { color: 'processing', label: '混合检索 (向量 + BM25)', value: 'HYBRID' },
  { color: 'default', label: '纯关键词 (BM25)', value: 'BM25_ONLY' },
];

export const AI_KB_SPLITTER_OPTIONS: ReadonlyArray<{
  label: string;
  value: AiKbSplitterType;
}> = [
  { label: '递归字符分块 (RECURSIVE)', value: 'RECURSIVE' },
  { label: 'Markdown 标题分块', value: 'MARKDOWN_HEADER' },
];

export const AI_KB_REBUILD_STATUS_META: Record<
  AiKbRebuildStatus,
  { color: AiBadgeColor; label: string }
> = {
  FAILED: { color: 'error', label: '重建失败' },
  IDLE: { color: 'success', label: '就绪' },
  REBUILDING: { color: 'warning', label: '重建中' },
};

export const AI_KB_DOC_STATUS_META: Record<
  AiKbDocParseStatus,
  { color: AiBadgeColor; label: string }
> = {
  FAILED: { color: 'error', label: '解析失败' },
  INDEXING: { color: 'warning', label: '解析切片中' },
  PENDING: { color: 'default', label: '待解析' },
  READY: { color: 'success', label: '已就绪' },
};

export const AI_VISIBILITY_SCOPE_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiVisibilityScope;
}> = [
  { color: 'success', label: '全租户可见', value: 'ALL_TENANT' },
  { color: 'warning', label: '指定部门/角色', value: 'SPECIFIED_DEPT_ROLE' },
  { color: 'default', label: '仅本人私有', value: 'PRIVATE' },
];

export const AI_QUOTA_SCOPE_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiQuotaScopeType;
}> = [
  { color: 'blue', label: '租户默认策略', value: 'TENANT_DEFAULT' },
  { color: 'warning', label: '指定用户覆写', value: 'USER_OVERRIDE' },
];

export const AI_AUDIT_SOURCE_OPTIONS: ReadonlyArray<{
  label: string;
  value: AiAuditInvokeSource;
}> = [
  { label: '工作台流式对话', value: 'CHAT_STREAM' },
  { label: 'SPI 同步对话', value: 'SPI_CHAT' },
  { label: 'SPI 知识检索', value: 'SPI_SEARCH' },
  { label: '模型连通性探活', value: 'MODEL_TEST' },
  { label: '知识库文档摄取', value: 'KB_INGEST' },
];

export const AI_AUDIT_STATUS_OPTIONS: ReadonlyArray<{
  color: AiBadgeColor;
  label: string;
  value: AiAuditStatus;
}> = [
  { color: 'success', label: '成功', value: 'SUCCESS' },
  { color: 'warning', label: '已中止', value: 'CANCELLED' },
  { color: 'warning', label: '连接断开', value: 'CLIENT_ABORTED' },
  { color: 'error', label: '异常', value: 'ERROR' },
];

export const AI_AUDIT_STATUS_META: Record<
  AiAuditStatus,
  { color: AiBadgeColor; label: string }
> = {
  CANCELLED: { color: 'warning', label: '已中止' },
  CLIENT_ABORTED: { color: 'warning', label: '连接断开' },
  ERROR: { color: 'error', label: '异常' },
  SUCCESS: { color: 'success', label: '成功' },
};

export function resolveVisibilityMeta(scope: AiVisibilityScope): {
  color: AiBadgeColor;
  label: string;
} {
  return (
    AI_VISIBILITY_SCOPE_OPTIONS.find((item) => item.value === scope) ?? {
      color: 'default',
      label: scope,
    }
  );
}

export function resolveModelTypeMeta(type: AiModelType): {
  color: AiBadgeColor;
  label: string;
} {
  return (
    AI_MODEL_TYPE_OPTIONS.find((item) => item.value === type) ?? {
      color: 'default',
      label: type,
    }
  );
}

export function resolvePromptLabelMeta(label: AiPromptLabel): {
  color: AiBadgeColor;
  label: string;
} {
  return (
    AI_PROMPT_LABEL_OPTIONS.find((item) => item.value === label) ?? {
      color: 'default',
      label,
    }
  );
}

export function resolveAuditSourceLabel(source: string): string {
  return (
    AI_AUDIT_SOURCE_OPTIONS.find((item) => item.value === source)?.label ??
    source
  );
}

export function formatAiFileSize(bytes: null | number | string = 0): string {
  if (bytes === null || bytes === undefined || bytes === '') {
    return '0 B';
  }
  const numeric = typeof bytes === 'number' ? bytes : Number(bytes.trim());
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return '0 B';
  }
  if (numeric < 1024) {
    return `${numeric} B`;
  }
  if (numeric < 1024 * 1024) {
    return `${(numeric / 1024).toFixed(1)} KB`;
  }
  return `${(numeric / (1024 * 1024)).toFixed(2)} MB`;
}

/** 校验知识库待上传文件（白名单扩展名 + <= 20MB）。返回空串表示通过。 */
export function validateAiKbUploadFile(
  file: { name: string; size: number },
  maxBytes = AI_KB_MAX_FILE_BYTES,
): string {
  const name = file.name.trim();
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx === -1 ? '' : name.slice(dotIdx + 1).toLowerCase();
  if (
    !AI_KB_ALLOWED_EXTENSIONS.includes(
      ext as (typeof AI_KB_ALLOWED_EXTENSIONS)[number],
    )
  ) {
    return '仅支持上传 .pdf、.docx、.xlsx、.txt 或 .md 格式的知识库文档';
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return '文档内容为空，无法上传';
  }
  if (file.size > maxBytes) {
    return `文档体积超出 ${formatAiFileSize(maxBytes)} 上限`;
  }
  return '';
}

/** 剥离对象存储预签名直传禁止携带的宿主/认证请求头。 */
export function sanitizeAiDirectUploadHeaders(
  rawHeaders?: Record<string, string>,
): Record<string, string> {
  if (!rawHeaders) {
    return {};
  }
  const blocked = new Set([
    'authorization',
    'content-length',
    'cookie',
    'host',
    'satoken-admin',
    'x-tenant-id',
  ]);
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (
      !blocked.has(key.toLowerCase()) &&
      value !== undefined &&
      value !== ''
    ) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/** 判断编辑态输入的 apiKey 是否为空白或未改动的掩码哨兵（避免回传误清空原密文）。 */
export function isMaskedApiKeySentinel(
  input?: null | string,
  masked?: null | string,
): boolean {
  const trimmed = input?.trim() ?? '';
  if (!trimmed) {
    return true;
  }
  const safeMasked = masked?.trim() ?? '';
  if (safeMasked && trimmed === safeMasked) {
    return true;
  }
  return /^[*•·]+$/.test(trimmed);
}

/**
 * 解析可空配额输入框值：
 * - 空串 / null / undefined ➔ `null`（不限）
 * - '0' / 0 ➔ `0`（显式禁止）
 * - 正整数 ➔ 对应整数
 * - 非法值（负数/小数/非数字）➔ `NaN`（交由表单拦截）
 */
export function parseOptionalQuotaInput(
  raw: null | number | string | undefined,
): null | number {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || !Number.isInteger(raw)) {
      return Number.NaN;
    }
    return raw;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return Number.NaN;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : Number.NaN;
}

export function formatQuotaInputValue(value?: null | number | string): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  return String(value);
}

export function formatQuotaLimit(limit?: null | number | string): string {
  if (limit === null || limit === undefined || limit === '') {
    return '不限';
  }
  const num = Number(limit);
  if (Number.isFinite(num) && num === 0) {
    return '已禁止 (0)';
  }
  return Number.isFinite(num) ? num.toLocaleString('zh-CN') : String(limit);
}

export function formatTokenCount(count?: null | number | string): string {
  const num = Number(count ?? 0);
  if (!Number.isFinite(num)) {
    return '0';
  }
  return Math.trunc(num).toLocaleString('zh-CN');
}

export function formatEstimatedCost(cost?: null | number | string): string {
  const num = Number(cost ?? 0);
  if (!Number.isFinite(num) || num === 0) {
    return '¥0.0000';
  }
  return num < 0.01 ? `¥${num.toFixed(6)}` : `¥${num.toFixed(4)}`;
}

/** 判断当前是否为平台租户 `0` 且非跨租户观察态（仅该态允许管理平台共享资产）。 */
export function isPlatformNonObserving(
  ownerTenantId: string,
  activeTenantId: string,
): boolean {
  return (
    ownerTenantId === DEFAULT_TENANT_ID && activeTenantId === DEFAULT_TENANT_ID
  );
}

/** 将后端历史消息映射为本地受控对话消息模型。 */
export function mapBackendMessageToLocal(vo: AiMessageVO): AiLocalChatMessage {
  const statusMap: Record<AiMessageVO['status'], AiLocalChatMessage['status']> =
    {
      CANCELLED: 'cancelled',
      COMPLETED: 'completed',
      FAILED: 'error',
      STREAMING: 'streaming',
    };
  const createdAt = vo.createTime
    ? Date.parse(vo.createTime.replace(' ', 'T'))
    : Date.now();
  return {
    citations: Array.isArray(vo.citations) ? vo.citations : [],
    content: vo.content ?? '',
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    error:
      vo.status === 'FAILED' ? vo.errorMessage || '对话生成失败' : undefined,
    id: vo.id,
    reasoningCollapsed: true,
    reasoningElapsedMs: 0,
    reasoningStreaming: false,
    reasoningText: vo.reasoningContent ?? '',
    retrievedCount: Array.isArray(vo.citations) ? vo.citations.length : 0,
    role: vo.role === 'USER' ? 'user' : 'assistant',
    status: statusMap[vo.status] ?? 'completed',
  };
}

/**
 * 增量命名 SSE 文本帧解析器（复用 `ext-notice` 已验证分帧算法）：
 * 自动忽略 `:keepalive` 注释行，兼容 `\r\n`/`\n` 分隔符与多行 `data:` 拼接。
 */
export function createAiSseFrameParser(
  onEvent: (event: ParsedAiSseEvent) => void,
) {
  let buffer = '';
  let currentEvent = 'message';
  let dataLines: string[] = [];

  function dispatchPending(): void {
    if (dataLines.length === 0) {
      currentEvent = 'message';
      return;
    }
    onEvent({
      data: dataLines.join('\n'),
      event: currentEvent,
    });
    currentEvent = 'message';
    dataLines = [];
  }

  function processLine(rawLine: string): void {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      dispatchPending();
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    const colonIndex = line.indexOf(':');
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    const rawValue = colonIndex === -1 ? '' : line.slice(colonIndex + 1);
    const value = rawValue.startsWith(' ') ? rawValue.slice(1) : rawValue;

    if (field === 'event') {
      currentEvent = value.trim() || 'message';
    } else if (field === 'data') {
      dataLines.push(value);
    }
  }

  return {
    feed(chunk: string): void {
      buffer += chunk;
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        processLine(line);
        newlineIndex = buffer.indexOf('\n');
      }
    },
    flush(): void {
      if (buffer.length > 0) {
        processLine(buffer);
        buffer = '';
      }
      dispatchPending();
    },
  };
}

/* ==================== 异步懒加载安全 Markdown + DOMPurify ==================== */

/** DOMPurify 严格安全清洗配置（彻底阻断脚本、内联事件、SVG/Math 载荷与危险 URI）。 */
export const AI_DOMPURIFY_CONFIG: DomPurifyConfig = {
  ALLOW_UNKNOWN_PROTOCOLS: false,
  ALLOWED_URI_REGEXP: /^(?:https?|mailto|tel):/i,
  FORBID_ATTR: ['style'],
  FORBID_TAGS: [
    'embed',
    'form',
    'iframe',
    'input',
    'math',
    'object',
    'script',
    'style',
    'svg',
    'textarea',
  ],
};

interface SafeMarkdownEngine {
  md: {
    render: (src: string) => string;
  };
  purify: {
    sanitize: ((
      source: Node | string,
      config: DomPurifyConfig & { RETURN_DOM_FRAGMENT: true },
    ) => DocumentFragment) &
      ((source: Node | string, config?: DomPurifyConfig) => string);
  };
}

let markdownEnginePromise: null | Promise<SafeMarkdownEngine> = null;

/** 按需异步动态加载 `markdown-it` 与 `dompurify`（单例缓存，不侵入首屏包）。 */
export async function loadSafeMarkdownEngine(): Promise<SafeMarkdownEngine> {
  if (!markdownEnginePromise) {
    markdownEnginePromise = Promise.all([
      import('markdown-it'),
      import('dompurify'),
    ]).then(([mdMod, purifyMod]) => {
      const MarkdownItCtor = mdMod.default;
      const purify = purifyMod.default;
      return {
        md: new MarkdownItCtor({
          breaks: true,
          html: false,
          linkify: true,
        }),
        purify: purify as unknown as SafeMarkdownEngine['purify'],
      };
    });
  }
  return markdownEnginePromise;
}

/** 对任意原始 HTML 字符串执行 DOMPurify 严格清洗。 */
export async function sanitizeAiHtml(rawHtml: string): Promise<string> {
  const { purify } = await loadSafeMarkdownEngine();
  return purify.sanitize(rawHtml, AI_DOMPURIFY_CONFIG);
}

/** 将 Markdown 文本渲染并清洗为安全 HTML 字符串（供安全核验与单测使用）。 */
export async function renderSafeMarkdownHtml(
  markdown: string,
): Promise<string> {
  if (!markdown) {
    return '';
  }
  const { md, purify } = await loadSafeMarkdownEngine();
  return purify.sanitize(md.render(markdown), AI_DOMPURIFY_CONFIG);
}

const CITATION_SKIP_TAGS = new Set(['A', 'BUTTON', 'CODE', 'PRE']);
const CITATION_MARKER_PATTERN = /\[(\d{1,2})\]/g;

function isInsideSkippedElement(node: Node): boolean {
  let cursor: Node | null = node.parentNode;
  while (cursor) {
    if (
      cursor.nodeType === 1 &&
      CITATION_SKIP_TAGS.has((cursor as Element).tagName)
    ) {
      return true;
    }
    cursor = cursor.parentNode;
  }
  return false;
}

function decorateLinks(fragment: DocumentFragment): void {
  for (const anchor of fragment.querySelectorAll('a')) {
    anchor.setAttribute('target', '_blank');
    anchor.setAttribute('rel', 'noopener noreferrer');
  }
}

function decorateCitationButtons(fragment: DocumentFragment): void {
  if (typeof document === 'undefined') {
    return;
  }
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (
      current.nodeType === 3 &&
      !isInsideSkippedElement(current) &&
      current.textContent &&
      /\[\d{1,2}\]/.test(current.textContent)
    ) {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const raw = textNode.textContent ?? '';
    CITATION_MARKER_PATTERN.lastIndex = 0;
    let lastIndex = 0;
    let match = CITATION_MARKER_PATTERN.exec(raw);
    if (!match) {
      continue;
    }
    const replacement = document.createDocumentFragment();
    while (match) {
      if (match.index > lastIndex) {
        replacement.append(
          document.createTextNode(raw.slice(lastIndex, match.index)),
        );
      }
      const citationIdx = match[1] ?? '';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.citationIndex = citationIdx;
      btn.className = 'ai-citation-chip';
      btn.textContent = `[${citationIdx}]`;
      btn.setAttribute('aria-label', `查看引用来源 ${citationIdx}`);
      replacement.append(btn);
      lastIndex = match.index + match[0].length;
      match = CITATION_MARKER_PATTERN.exec(raw);
    }
    if (lastIndex < raw.length) {
      replacement.append(document.createTextNode(raw.slice(lastIndex)));
    }
    textNode.parentNode?.replaceChild(replacement, textNode);
  }
}

/**
 * 将 Markdown 文本渲染为经 DOMPurify 清洗后的安全 `DocumentFragment`，
 * 自动为外链补充 `rel="noopener noreferrer"` 并将 `[N]` 引用角标转换为原生可点击按钮（零 `v-html` / `innerHTML`）。
 */
export async function renderSafeMarkdownFragment(
  markdown: string,
  enableCitationButtons = true,
): Promise<DocumentFragment> {
  const { md, purify } = await loadSafeMarkdownEngine();
  if (!markdown) {
    return document.createDocumentFragment();
  }
  const fragment = purify.sanitize(md.render(markdown), {
    ...AI_DOMPURIFY_CONFIG,
    RETURN_DOM_FRAGMENT: true,
  });
  decorateLinks(fragment);
  if (enableCitationButtons) {
    decorateCitationButtons(fragment);
  }
  return fragment;
}
