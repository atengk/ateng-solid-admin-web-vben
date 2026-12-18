import type { AiChatMetaPayload, AiCitationVO } from '../api/types';

import type { AdminProfileVO } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult, requestClient } from '#/api';
import { setupI18n } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import {
  AI_PERMS,
  AI_RESULT_CODE_MESSAGES,
  createAiSseFrameParser,
  isMaskedApiKeySentinel,
  parseOptionalQuotaInput,
  renderSafeMarkdownFragment,
  renderSafeMarkdownHtml,
  sanitizeAiHtml,
  validateAiKbUploadFile,
} from '../ai-helper';
import {
  buildAiStreamAuthHeaders,
  streamAiChat,
} from '../composables/use-ai-stream';
import extAiDescriptor from '../index';
import ExtAiAssistantView from '../views/assistant/index.vue';
import ExtAiChatView from '../views/chat/index.vue';
import ExtAiKbView from '../views/kb/index.vue';
import ExtAiModelView from '../views/model/index.vue';
import ExtAiQuotaView from '../views/quota/index.vue';

/**
 * VBen 端 `ext-ai` 62000 AI 中心单测：
 * 覆盖模块描述符、DOMPurify + MarkdownIt XSS 清洗与 `[N]` 引用按钮、原生 `fetch` 命名 SSE 8 事件分流、
 * 只写掩码哨兵、配额三态解析、停用态零渲染零请求、无附件上传与静态架构围栏守卫（#315）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

const ALL_AI_PERMS = Object.values(AI_PERMS);

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['ai'],
    nickname: '测试管理员',
    passwordNeedsChange: false,
    permissions: ALL_AI_PERMS,
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function collectFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === '__tests__' || entry === 'dist') {
        continue;
      }
      result.push(...collectFiles(full));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(full);
    }
  }
  return result;
}

describe('vben ext-ai 62000 AI center, safe markdown, native SSE & architecture guards (#315)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const repoRoot = resolve(moduleRoot, '../../../../..');

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    registerSolidIcons();
    const pinia = createPinia();
    setActivePinia(pinia);
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('registers ai descriptor, 26 error messages, file whitelist, masked key sentinel & tri-state quota parser', () => {
    expect(extAiDescriptor).toEqual({ id: 'ai', name: 'AI 中心' });
    expect(Object.keys(AI_RESULT_CODE_MESSAGES)).toHaveLength(26);
    expect(AI_RESULT_CODE_MESSAGES[123_001]).toBeTruthy();
    expect(AI_RESULT_CODE_MESSAGES[123_026]).toBeTruthy();

    expect(validateAiKbUploadFile({ name: '手册.pdf', size: 1024 })).toBe('');
    expect(validateAiKbUploadFile({ name: '说明.md', size: 100 })).toBe('');
    expect(validateAiKbUploadFile({ name: '病毒.exe', size: 100 })).not.toBe(
      '',
    );
    expect(
      validateAiKbUploadFile({ name: '超大.pdf', size: 25 * 1024 * 1024 }),
    ).not.toBe('');

    expect(isMaskedApiKeySentinel('', 'sk-****1234')).toBe(true);
    expect(isMaskedApiKeySentinel('sk-****1234', 'sk-****1234')).toBe(true);
    expect(isMaskedApiKeySentinel('****', 'sk-****1234')).toBe(true);
    expect(isMaskedApiKeySentinel('sk-new-secret-value', 'sk-****1234')).toBe(
      false,
    );

    expect(parseOptionalQuotaInput('')).toBeNull();
    expect(parseOptionalQuotaInput(null)).toBeNull();
    expect(parseOptionalQuotaInput('0')).toBe(0);
    expect(parseOptionalQuotaInput('100')).toBe(100);
    expect(Number.isNaN(parseOptionalQuotaInput('-1'))).toBe(true);
    expect(Number.isNaN(parseOptionalQuotaInput('1.5'))).toBe(true);
  });

  it('sanitizes XSS payloads via DOMPurify and renders clickable citation chips without v-html', async () => {
    const raw =
      '回答内容 [1] <script>alert(1)</script><img src=x onerror="alert(2)">[链接](javascript:alert(3))[外链](https://example.com)';
    const html = await renderSafeMarkdownHtml(raw);
    expect(html).not.toMatch(/<(?:script|img)\b/i);
    expect(html).not.toMatch(/href\s*=\s*['"]?javascript:/i);
    expect(html).toContain('回答内容');
    expect(html).toContain('<a href="https://example.com">外链</a>');

    const sanitizedScript = await sanitizeAiHtml('<script>alert(1)</script>');
    expect(sanitizedScript).not.toContain('<script');
    const sanitizedImg = await sanitizeAiHtml(
      '<img src="x" onerror="alert(2)">',
    );
    expect(sanitizedImg).not.toContain('onerror');
    const sanitizedLink = await sanitizeAiHtml(
      '<a href="javascript:alert(3)">坏链</a><a href="https://example.com">外链</a>',
    );
    expect(sanitizedLink).not.toContain('javascript:');
    expect(sanitizedLink).toContain('外链');

    const fragment = await renderSafeMarkdownFragment(
      '根据制度 [1] 与 [2]，请参考 [文档](https://example.com)。',
      true,
    );
    const host = document.createElement('div');
    host.append(fragment);
    const chips = [
      ...host.querySelectorAll<HTMLButtonElement>(
        'button[data-citation-index]',
      ),
    ];
    expect(chips.map((btn) => btn.dataset.citationIndex)).toEqual(['1', '2']);
    const link = host.querySelector('a');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('target')).toBe('_blank');
  });

  it('parses all 8 named SSE events, injects latest auth headers and translates HTTP 200 JSON errors', async () => {
    const events: Array<{ data: string; event: string }> = [];
    const parser = createAiSseFrameParser((ev) => events.push(ev));
    parser.feed(':keepalive\r\nevent: meta\r\n');
    parser.feed(
      'data: {"streamId":"s-1","sessionId":"100","assistantMessageId":"200"}\r\n\r\n',
    );
    parser.feed('event: text\ndata: 你好\n\n');
    parser.flush();
    expect(events).toHaveLength(2);
    expect(events[0]?.event).toBe('meta');
    expect(events[1]).toEqual({ data: '你好', event: 'text' });

    const accessStore = useAccessStore();
    const tenantStore = useTenantStore();
    accessStore.setAccessToken('tok-sse-1');
    tenantStore.activeTenantId = '42';
    const headers = buildAiStreamAuthHeaders();
    expect(headers['satoken-admin']).toBe('tok-sse-1');
    expect(headers['X-Tenant-Id']).toBe('42');

    // 前置 JSON 错码信封（HTTP 200）
    await expect(
      streamAiChat(
        { message: 'hi' },
        {},
        {
          fetchImpl: async () =>
            Response.json(
              {
                code: 123_023,
                msg: '个人配额已满',
                traceId: 'tr-1',
              },
              { status: 200 },
            ),
          headers,
        },
      ),
    ).rejects.toMatchObject({ code: 123_023, msg: '个人配额已满' });

    // 8 类命名事件全链路分流
    const metaHits: AiChatMetaPayload[] = [];
    const citationHits: AiCitationVO[][] = [];
    let ragCount = 0;
    let reasoningText = '';
    let contentText = '';
    let replacedText = '';
    let doneCount = 0;

    const encoder = new TextEncoder();
    const payload = [
      'event: meta',
      'data: {"streamId":"s-9","sessionId":"11","assistantId":"1","userMessageId":"2","assistantMessageId":"3","modelId":"4","modelCode":"m","modelName":"M","regenerated":false}',
      '',
      'event: rag_retrieved',
      'data: [{"docName":"制度.pdf"}]',
      '',
      'event: reasoning',
      'data: 先思考',
      '',
      'event: text',
      'data: 再作答',
      '',
      'event: citation',
      'data: [{"index":1,"kbId":"1","docId":"2","docName":"制度.pdf","chunkId":"3","snippet":"摘录"}]',
      '',
      'event: guardrail_replaced',
      'data: 合规替换回复',
      '',
      'event: done',
      'data: [DONE]',
      '',
    ].join('\n');

    const streamResponse = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(payload));
          controller.close();
        },
      }),
      {
        headers: {
          'Content-Type': 'text/event-stream',
          'X-Ai-Session-Id': '11',
          'X-Ai-Stream-Id': 's-9',
        },
        status: 200,
      },
    );

    await streamAiChat(
      { message: '制度是什么' },
      {
        onCitation: (c) => citationHits.push(c),
        onDone: () => {
          doneCount += 1;
        },
        onGuardrailReplaced: (txt) => {
          replacedText = txt;
        },
        onMeta: (m) => metaHits.push(m),
        onRagRetrieved: (docs) => {
          ragCount = docs.length;
        },
        onReasoning: (d) => {
          reasoningText += d;
        },
        onText: (d) => {
          contentText += d;
        },
      },
      {
        fetchImpl: async () => streamResponse,
        headers,
      },
    );

    expect(metaHits[0]?.streamId).toBe('s-9');
    expect(ragCount).toBe(1);
    expect(reasoningText).toBe('先思考');
    expect(contentText).toBe('再作答');
    expect(citationHits[0]?.[0]?.docName).toBe('制度.pdf');
    expect(replacedText).toBe('合规替换回复');
    expect(doneCount).toBe(1);
  });

  it('renders zero content and fires zero HTTP requests across all 5 views when ai extension is disabled', async () => {
    const getSpy = vi
      .spyOn(requestClient, 'get')
      .mockResolvedValue(createPageResult([], 0));

    for (const [comp, testId] of [
      [ExtAiChatView, 'ext-ai-chat-page'],
      [ExtAiKbView, 'ext-ai-kb-page'],
      [ExtAiAssistantView, 'ext-ai-assistant-page'],
      [ExtAiModelView, 'ext-ai-model-page'],
      [ExtAiQuotaView, 'ext-ai-quota-page'],
    ] as const) {
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ component: { render: () => h('div') }, path: '/' }],
      });
      await router.push('/');
      await router.isReady();
      const app = createApp(comp);
      await initStores(app, {
        namespace: `ext-ai-off-${testId}-${Date.now()}`,
      });
      await setupI18n(app);
      app.use(router);
      const authStore = useAuthStore();
      authStore.profile = createProfile({ enabledExtensions: [] });

      const container = document.createElement('div');
      document.body.append(container);
      app.mount(container);
      await nextTick();

      expect(container.querySelector(`[data-testid="${testId}"]`)).toBeNull();
      app.unmount();
      container.remove();
    }

    expect(getSpy).not.toHaveBeenCalled();
  });

  it('enforces zero @atengk/*, zero v-html/innerHTML, zero file upload in chat, and EXT:AI_PROXY fences', () => {
    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThan(15);

    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const codeWithoutBlockComments = content.replaceAll(
        /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g,
        '',
      );
      expect(codeWithoutBlockComments).not.toMatch(
        /@atengk\/|['"]ant-design-vue['"]|['"](?:katex|mermaid|prismjs)['"]/,
      );
      expect(codeWithoutBlockComments).not.toMatch(
        /\bv-html\b|innerHTML|!important/,
      );
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }

    const chatView = readFileSync(
      resolve(moduleRoot, 'views/chat/index.vue'),
      'utf8',
    );
    expect(chatView).not.toMatch(/type=['"]file['"]/);

    const viteCfg = readFileSync(
      resolve(repoRoot, 'apps/web-solid/vite.config.ts'),
      'utf8',
    );
    expect(viteCfg).toContain('EXT:AI_PROXY:START');
    expect(viteCfg).toContain("'/admin/ext/ai/chat/stream'");
    expect(viteCfg).toContain('300_000');

    const nginxCfg = readFileSync(
      resolve(repoRoot, 'deploy/docker/default.conf.template'),
      'utf8',
    );
    expect(nginxCfg).toContain('EXT:AI_PROXY:START');
    expect(nginxCfg).toContain('location = /admin/ext/ai/chat/stream');
    expect(nginxCfg).toContain('proxy_buffering off;');
    expect(nginxCfg).toContain('gzip off;');
    expect(nginxCfg).toContain('proxy_read_timeout 300s;');
  });
});
