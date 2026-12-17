import type {
  AiChatMetaPayload,
  AiChatStreamRequest,
  AiCitationVO,
  AiRetrievedDocPayload,
} from '../api/types';

import { onBeforeUnmount, ref, watch } from 'vue';

import { useAppConfig } from '@vben/hooks';
import { preferences } from '@vben/preferences';
import { useAccessStore } from '@vben/stores';

import {
  AdminApiError,
  AUTH_TOKEN_HEADER,
  DEFAULT_TENANT_ID,
  TENANT_ID_HEADER,
} from '#/api';
import { useTenantStore } from '#/store';

import { createAiSseFrameParser } from '../ai-helper';
import { cancelAiChatStreamApi } from '../api/ai';

/**
 * VBen 原生 `fetch + ReadableStream + TextDecoder` 命名 SSE 流式对话组合式适配器（零 `@atengk/*`）。
 * 精确分流 8 类命名事件（`meta` / `rag_retrieved` / `reasoning` / `text` / `citation` /
 * `guardrail_replaced` / `done` / `error`），拦截 HTTP 200 JSON 错误信封并支持 `AbortController` 联调取消接口。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** AI 命名 SSE 流式对话端点相对路径。 */
export const AI_CHAT_STREAM_URL = '/admin/ext/ai/chat/stream';

/** 响应头捕获载荷。 */
export interface AiStreamResponseHeaders {
  sessionId?: string;
  streamId?: string;
}

/** 8 类命名 SSE 事件回调集合。 */
export interface AiSseStreamCallbacks {
  onCitation?: (citations: AiCitationVO[]) => void;
  onDone?: () => void;
  onError?: (error: AdminApiError | Error) => void;
  onGuardrailReplaced?: (content: string) => void;
  onMeta?: (meta: AiChatMetaPayload) => void;
  onRagRetrieved?: (docs: AiRetrievedDocPayload[]) => void;
  onReasoning?: (delta: string) => void;
  onResponseHeaders?: (headers: AiStreamResponseHeaders) => void;
  onText?: (delta: string) => void;
}

/** `streamAiChat` 底层可注入选项（便于离线 Vitest 单测）。 */
export interface StreamAiChatOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/** 动态构造最新管理端 SSE 请求头（裸 `satoken-admin` + `X-Tenant-Id` + `Accept-Language`）。 */
export function buildAiStreamAuthHeaders(): Record<string, string> {
  const accessStore = useAccessStore();
  const tenantStore = useTenantStore();
  const headers: Record<string, string> = {
    Accept: 'text/event-stream',
    'Accept-Language': preferences.app.locale || 'zh-CN',
    'Content-Type': 'application/json',
    [TENANT_ID_HEADER]: tenantStore.activeTenantId || DEFAULT_TENANT_ID,
  };
  const token = accessStore.accessToken?.trim();
  if (token) {
    headers[AUTH_TOKEN_HEADER] = token;
  }
  return headers;
}

function buildStreamEndpointUrl(baseUrl?: string): string {
  const rawBase =
    baseUrl ?? useAppConfig(import.meta.env, import.meta.env.PROD).apiURL ?? '';
  const normalizedBase = rawBase.trim().replace(/\/+$/, '');
  return `${normalizedBase}${AI_CHAT_STREAM_URL}`;
}

function safeParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function parseErrorPayload(rawData: string, status = 500): AdminApiError {
  const parsed = safeParseJson(rawData) as null | {
    code?: number;
    data?: unknown;
    message?: string;
    msg?: string;
    traceId?: string;
  };
  if (parsed && typeof parsed === 'object') {
    return new AdminApiError({
      code: typeof parsed.code === 'number' ? parsed.code : status,
      data: parsed.data,
      msg: parsed.msg || parsed.message || '对话生成失败',
      status,
      traceId: typeof parsed.traceId === 'string' ? parsed.traceId : undefined,
    });
  }
  return new AdminApiError({
    code: status,
    msg: rawData.trim() || '对话生成失败',
    status,
  });
}

function extractTextDelta(rawData: string): string {
  const trimmed = rawData.trim();
  if (!trimmed) {
    return rawData;
  }
  if (trimmed.startsWith('{')) {
    const parsed = safeParseJson(trimmed) as null | {
      content?: string;
      delta?: string;
      text?: string;
    };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.delta === 'string') {
        return parsed.delta;
      }
      if (typeof parsed.content === 'string') {
        return parsed.content;
      }
      if (typeof parsed.text === 'string') {
        return parsed.text;
      }
    }
  }
  return rawData;
}

/** 分流消费单个命名 SSE 事件帧。 */
export function dispatchAiSseEvent(
  eventName: string,
  rawData: string,
  callbacks: AiSseStreamCallbacks,
): 'done' | 'error' | 'handled' | 'ignored' {
  const normalizedEvent = eventName.trim().toLowerCase();
  if (normalizedEvent === 'meta') {
    const meta = safeParseJson(rawData) as AiChatMetaPayload | null;
    if (meta && meta.streamId) {
      callbacks.onMeta?.(meta);
    }
    return 'handled';
  }
  if (normalizedEvent === 'rag_retrieved') {
    const docs = safeParseJson(rawData);
    callbacks.onRagRetrieved?.(
      Array.isArray(docs) ? (docs as AiRetrievedDocPayload[]) : [],
    );
    return 'handled';
  }
  if (normalizedEvent === 'reasoning') {
    callbacks.onReasoning?.(extractTextDelta(rawData));
    return 'handled';
  }
  if (normalizedEvent === 'text' || normalizedEvent === 'message') {
    if (rawData.trim() === '[DONE]') {
      callbacks.onDone?.();
      return 'done';
    }
    callbacks.onText?.(extractTextDelta(rawData));
    return 'handled';
  }
  if (normalizedEvent === 'citation') {
    const list = safeParseJson(rawData);
    callbacks.onCitation?.(Array.isArray(list) ? (list as AiCitationVO[]) : []);
    return 'handled';
  }
  if (normalizedEvent === 'guardrail_replaced') {
    callbacks.onGuardrailReplaced?.(extractTextDelta(rawData));
    return 'handled';
  }
  if (normalizedEvent === 'done') {
    callbacks.onDone?.();
    return 'done';
  }
  if (normalizedEvent === 'error') {
    callbacks.onError?.(parseErrorPayload(rawData));
    return 'error';
  }
  return 'ignored';
}

/**
 * 发起一次原生 `fetch + ReadableStream + TextDecoder` 命名 SSE 流式对话请求。
 * 若前置鉴权/限流/配额校验返回 JSON 错误信封（含 HTTP 200），抛出语义化 {@link AdminApiError}。
 */
export async function streamAiChat(
  request: AiChatStreamRequest,
  callbacks: AiSseStreamCallbacks,
  options: StreamAiChatOptions = {},
): Promise<void> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const headers = options.headers ?? buildAiStreamAuthHeaders();
  const response = await fetchFn(buildStreamEndpointUrl(options.baseUrl), {
    body: JSON.stringify(request),
    headers,
    method: 'POST',
    signal: options.signal,
  });

  const streamIdHeader = response.headers.get('X-Ai-Stream-Id') ?? undefined;
  const sessionIdHeader = response.headers.get('X-Ai-Session-Id') ?? undefined;
  if (streamIdHeader || sessionIdHeader) {
    callbacks.onResponseHeaders?.({
      sessionId: sessionIdHeader,
      streamId: streamIdHeader,
    });
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!response.ok || contentType.includes('application/json')) {
    const rawBody = await response.text();
    throw parseErrorPayload(rawBody, response.status);
  }

  if (!response.body) {
    throw new AdminApiError({
      code: response.status || 500,
      msg: '服务端未返回有效流式响应体',
      status: response.status,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let terminalEmitted = false;

  const parser = createAiSseFrameParser((frame) => {
    if (terminalEmitted) {
      return;
    }
    const result = dispatchAiSseEvent(frame.event, frame.data, callbacks);
    if (result === 'done' || result === 'error') {
      terminalEmitted = true;
    }
  });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        parser.feed(decoder.decode(value, { stream: true }));
      }
      if (terminalEmitted) {
        break;
      }
    }
    parser.feed(decoder.decode());
    if (!terminalEmitted) {
      parser.flush();
    }
    if (!terminalEmitted) {
      callbacks.onDone?.();
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // 流已销毁时静默忽略
    }
  }
}

/**
 * 面向对话工作台的响应式 SSE 流控制器：
 * 管理在途 `AbortController` 与 `activeStreamId`，在停止、切租户或组件卸载时确定性中止流并联动后端取消接口。
 */
export function useAiChatStream() {
  const tenantStore = useTenantStore();
  const isStreaming = ref(false);
  const activeStreamId = ref('');
  let abortController: AbortController | null = null;

  async function stop(remoteCancel = true): Promise<void> {
    const streamId = activeStreamId.value;
    activeStreamId.value = '';
    if (abortController) {
      abortController.abort();
      abortController = null;
    }
    isStreaming.value = false;
    if (remoteCancel && streamId) {
      try {
        await cancelAiChatStreamApi(streamId);
      } catch {
        // 取消接口可能因流已自然完成返回 123020，静默忽略
      }
    }
  }

  async function start(
    request: AiChatStreamRequest,
    callbacks: AiSseStreamCallbacks,
    options: StreamAiChatOptions = {},
  ): Promise<void> {
    await stop(false);
    const controller = new AbortController();
    abortController = controller;
    isStreaming.value = true;
    activeStreamId.value = '';

    try {
      await streamAiChat(
        request,
        {
          ...callbacks,
          onDone: () => {
            if (abortController === controller) {
              activeStreamId.value = '';
              abortController = null;
              isStreaming.value = false;
            }
            callbacks.onDone?.();
          },
          onError: (err) => {
            if (abortController === controller) {
              activeStreamId.value = '';
              abortController = null;
              isStreaming.value = false;
            }
            callbacks.onError?.(err);
          },
          onMeta: (meta) => {
            if (meta.streamId) {
              activeStreamId.value = meta.streamId;
            }
            callbacks.onMeta?.(meta);
          },
          onResponseHeaders: (responseHeaders) => {
            if (responseHeaders.streamId) {
              activeStreamId.value = responseHeaders.streamId;
            }
            callbacks.onResponseHeaders?.(responseHeaders);
          },
        },
        {
          ...options,
          signal: controller.signal,
        },
      );
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      if (abortController === controller) {
        activeStreamId.value = '';
        abortController = null;
        isStreaming.value = false;
      }
      throw error;
    }
  }

  watch(
    () => tenantStore.activeTenantId,
    () => {
      if (isStreaming.value) {
        void stop(true);
      }
    },
  );

  onBeforeUnmount(() => {
    void stop(true);
  });

  return {
    activeStreamId,
    isStreaming,
    start,
    stop,
  };
}
