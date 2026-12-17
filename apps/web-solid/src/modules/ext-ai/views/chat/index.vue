<script lang="ts" setup>
import type {
  AiAssistantAvailableVO,
  AiCitationVO,
  AiLocalChatMessage,
  AiModelOptionVO,
  AiQuotaMySummaryVO,
  AiSessionVO,
} from '../../api/types';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Empty,
  Input,
  message,
  Modal,
  Select,
  SelectOption,
  Spin,
  Tag,
} from 'antdv-next';

import { useAuthStore, useTenantStore } from '#/store';

import {
  AI_PERMS,
  formatQuotaLimit,
  mapBackendMessageToLocal,
  resolveAiErrorMessage,
} from '../../ai-helper';
import {
  createAiSessionApi,
  deleteAiSessionApi,
  getAiAvailableAssistantsApi,
  getAiModelOptionsApi,
  getAiMyQuotaSummaryApi,
  getAiSessionMessagesApi,
  getAiSessionPageApi,
  updateAiSessionApi,
} from '../../api/ai';
import AiCitationDrawer from '../../components/ai-citation-drawer.vue';
import AiSafeMarkdown from '../../components/ai-safe-markdown.vue';
import { useAiChatStream } from '../../composables/use-ai-stream';

/**
 * VBen 智能对话工作台（ext/ai/chat/index · 菜单 62100）：
 * 严守零 `@atengk/*` 红线，基于原生 `fetch + ReadableStream` 命名 SSE 驱动流式输出，
 * 采用 `markdown-it + dompurify` 懒加载安全渲染（零 `v-html` / `innerHTML`），
 * 会话历史唯一以服务端 REST 为真源；首期对话输入区不开放本地临时文件上传。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtAiChat' });

const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();
const stream = useAiChatStream();

const extensionReady = computed(
  () => authStore.hasExtension('ai') && hasAccessByCodes([AI_PERMS.CHAT_USE]),
);
const isObserving = computed(() => tenantStore.isObservingTenant);
const canChat = computed(() => extensionReady.value && !isObserving.value);

const assistants = ref<AiAssistantAvailableVO[]>([]);
const chatModels = ref<AiModelOptionVO[]>([]);
const sessions = ref<AiSessionVO[]>([]);
const messages = ref<AiLocalChatMessage[]>([]);
const quotaSummary = ref<AiQuotaMySummaryVO | null>(null);

const selectedAssistantId = ref('');
const selectedOverrideModelId = ref<string | undefined>(undefined);
const activeSessionId = ref('');
const sessionsLoading = ref(false);
const messagesLoading = ref(false);
const inputDraft = ref('');
const isComposing = ref(false);
const scrollContainerRef = ref<HTMLElement | null>(null);

const renamingSessionId = ref('');
const renameDraft = ref('');
const citationDrawerOpen = ref(false);
const activeCitation = ref<AiCitationVO | null>(null);
const copiedMessageId = ref('');
let copyResetTimer: null | ReturnType<typeof setTimeout> = null;
let reasoningStartMs = 0;

const activeAssistant = computed<AiAssistantAvailableVO | null>(
  () =>
    assistants.value.find((item) => item.id === selectedAssistantId.value) ??
    assistants.value[0] ??
    null,
);

const lastAssistantMessage = computed<AiLocalChatMessage | null>(() => {
  for (let i = messages.value.length - 1; i >= 0; i -= 1) {
    const item = messages.value[i];
    if (item && item.role === 'assistant') {
      return item;
    }
  }
  return null;
});

const quotaBadgeText = computed(() => {
  const summary = quotaSummary.value;
  if (!summary) {
    return '今日配额加载中';
  }
  const used = Number(summary.userDailyRequestsUsed ?? 0);
  const limitText = formatQuotaLimit(summary.userDailyRequestsLimit);
  if (
    summary.userDailyRequestsLimit === null ||
    summary.userDailyRequestsLimit === undefined
  ) {
    return `今日已用 ${used} 次 · 不限`;
  }
  const remaining = Math.max(0, Number(summary.userDailyRequestsLimit) - used);
  return `今日剩余 ${remaining} / ${limitText} 次`;
});

function scrollToBottom(): void {
  void nextTick(() => {
    const el = scrollContainerRef.value;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  });
}

function toggleReasoning(msg: AiLocalChatMessage): void {
  msg.reasoningCollapsed = !msg.reasoningCollapsed;
}

function formatReasoningTitle(msg: AiLocalChatMessage): string {
  const seconds = (msg.reasoningElapsedMs / 1000).toFixed(1);
  if (msg.reasoningStreaming) {
    return msg.reasoningElapsedMs > 0
      ? `正在思考中 (${seconds}s)`
      : '正在思考中...';
  }
  return msg.reasoningElapsedMs > 0 ? `已深度思考 ${seconds} 秒` : '思考过程';
}

function openCitationDrawer(citation: AiCitationVO): void {
  activeCitation.value = citation;
  citationDrawerOpen.value = true;
}

function handleCitationIndexClick(
  msg: AiLocalChatMessage,
  citationIndex: number,
): void {
  const found = msg.citations.find((item) => item.index === citationIndex);
  if (found) {
    openCitationDrawer(found);
  }
}

async function copyMessageContent(msg: AiLocalChatMessage): Promise<void> {
  if (!msg.content) {
    return;
  }
  try {
    await navigator.clipboard?.writeText(msg.content);
    copiedMessageId.value = msg.id;
    if (copyResetTimer) {
      clearTimeout(copyResetTimer);
    }
    copyResetTimer = setTimeout(() => {
      copiedMessageId.value = '';
      copyResetTimer = null;
    }, 1800);
  } catch {
    message.warning('当前环境不支持自动复制，请手动选择文本复制');
  }
}

async function refreshQuotaSummary(): Promise<void> {
  if (!canChat.value) {
    quotaSummary.value = null;
    return;
  }
  try {
    quotaSummary.value = await getAiMyQuotaSummaryApi(
      selectedOverrideModelId.value,
    );
  } catch {
    quotaSummary.value = null;
  }
}

async function refreshSessions(): Promise<void> {
  if (!canChat.value) {
    sessions.value = [];
    return;
  }
  sessionsLoading.value = true;
  try {
    const page = await getAiSessionPageApi({ current: 1, size: 50 });
    sessions.value = page.records;
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载个人会话列表失败'));
  } finally {
    sessionsLoading.value = false;
  }
}

async function loadMetadata(): Promise<void> {
  if (!canChat.value) {
    assistants.value = [];
    chatModels.value = [];
    return;
  }
  try {
    const [assistantList, modelList] = await Promise.all([
      getAiAvailableAssistantsApi(),
      getAiModelOptionsApi('CHAT').catch(() => [] as AiModelOptionVO[]),
    ]);
    assistants.value = assistantList;
    chatModels.value = modelList;
    if (!selectedAssistantId.value && assistantList[0]) {
      selectedAssistantId.value = assistantList[0].id;
    }
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载助手与模型列表失败'));
  }
}

async function selectSession(session: AiSessionVO): Promise<void> {
  if (!canChat.value || stream.isStreaming.value) {
    return;
  }
  activeSessionId.value = session.id;
  selectedAssistantId.value = session.assistantId;
  selectedOverrideModelId.value = session.overrideModelId || undefined;
  messagesLoading.value = true;
  try {
    const list = await getAiSessionMessagesApi(session.id);
    messages.value = list.map((item) => mapBackendMessageToLocal(item));
    scrollToBottom();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载会话历史失败'));
  } finally {
    messagesLoading.value = false;
  }
}

async function handleNewSession(): Promise<void> {
  if (!canChat.value) {
    return;
  }
  await stream.stop(true);
  try {
    const created = await createAiSessionApi({
      assistantId: activeAssistant.value?.id,
      overrideModelId: selectedOverrideModelId.value || null,
    });
    activeSessionId.value = created.id;
    messages.value = [];
    await refreshSessions();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '新建会话失败'));
  }
}

function startRenameSession(session: AiSessionVO): void {
  renamingSessionId.value = session.id;
  renameDraft.value = session.title;
}

async function commitRenameSession(session: AiSessionVO): Promise<void> {
  const title = renameDraft.value.trim();
  renamingSessionId.value = '';
  if (!title || title === session.title) {
    return;
  }
  try {
    await updateAiSessionApi(session.id, { title });
    await refreshSessions();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '重命名会话失败'));
  }
}

async function togglePinSession(session: AiSessionVO): Promise<void> {
  try {
    await updateAiSessionApi(session.id, { pinned: !session.pinned });
    await refreshSessions();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '更新置顶状态失败'));
  }
}

function handleDeleteSession(session: AiSessionVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除会话「${session.title || '新对话'}」吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiSessionApi(session.id);
        if (activeSessionId.value === session.id) {
          activeSessionId.value = '';
          messages.value = [];
        }
        message.success('已删除会话');
        await refreshSessions();
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除会话失败'));
      }
    },
    title: '删除个人会话',
  });
}

async function runStreamTurn(params: {
  assistantMsg: AiLocalChatMessage;
  messageText?: string;
  regenerateMessageId?: string;
}): Promise<void> {
  const target = params.assistantMsg;
  reasoningStartMs = 0;

  try {
    await stream.start(
      {
        assistantId: activeAssistant.value?.id ?? null,
        message: params.messageText,
        overrideModelId: selectedOverrideModelId.value ?? null,
        regenerateMessageId: params.regenerateMessageId ?? null,
        sessionId: activeSessionId.value || null,
      },
      {
        onCitation: (citations) => {
          target.citations = citations;
        },
        onDone: () => {
          target.reasoningStreaming = false;
          if (reasoningStartMs > 0) {
            target.reasoningElapsedMs = Date.now() - reasoningStartMs;
            target.reasoningCollapsed = true;
          }
          if (target.status === 'streaming') {
            target.status = 'completed';
          }
          void refreshSessions();
          void refreshQuotaSummary();
        },
        onError: (err) => {
          target.reasoningStreaming = false;
          target.status = 'error';
          target.error = resolveAiErrorMessage(err, '对话生成失败，请稍后重试');
          message.error(target.error);
          void refreshQuotaSummary();
        },
        onGuardrailReplaced: (safeText) => {
          target.content = safeText;
          target.reasoningStreaming = false;
          scrollToBottom();
        },
        onMeta: (meta) => {
          if (meta.sessionId) {
            activeSessionId.value = meta.sessionId;
          }
          if (meta.assistantMessageId) {
            target.id = meta.assistantMessageId;
          }
        },
        onRagRetrieved: (docs) => {
          target.retrievedCount = docs.length;
        },
        onReasoning: (delta) => {
          if (!reasoningStartMs) {
            reasoningStartMs = Date.now();
          }
          target.reasoningStreaming = true;
          target.reasoningCollapsed = false;
          target.reasoningText += delta;
          target.reasoningElapsedMs = Date.now() - reasoningStartMs;
          scrollToBottom();
        },
        onResponseHeaders: (hdrs) => {
          if (hdrs.sessionId && !activeSessionId.value) {
            activeSessionId.value = hdrs.sessionId;
          }
        },
        onText: (delta) => {
          if (target.reasoningStreaming) {
            target.reasoningStreaming = false;
            if (reasoningStartMs > 0) {
              target.reasoningElapsedMs = Date.now() - reasoningStartMs;
              target.reasoningCollapsed = true;
            }
          }
          target.content += delta;
          scrollToBottom();
        },
      },
    );
  } catch (error) {
    target.reasoningStreaming = false;
    target.status = 'error';
    target.error = resolveAiErrorMessage(error, '对话请求发送失败');
    message.error(target.error);
    void refreshQuotaSummary();
  }
}

async function handleSendPrompt(rawText?: string): Promise<void> {
  const text = (rawText ?? inputDraft.value).trim();
  if (!text || !canChat.value || stream.isStreaming.value) {
    return;
  }
  inputDraft.value = '';
  const now = Date.now();
  const userMsg: AiLocalChatMessage = {
    citations: [],
    content: text,
    createdAt: now,
    id: `user-${now}`,
    reasoningCollapsed: true,
    reasoningElapsedMs: 0,
    reasoningStreaming: false,
    reasoningText: '',
    retrievedCount: 0,
    role: 'user',
    status: 'completed',
  };
  const assistantMsg: AiLocalChatMessage = {
    citations: [],
    content: '',
    createdAt: now + 1,
    id: `assistant-${now + 1}`,
    reasoningCollapsed: false,
    reasoningElapsedMs: 0,
    reasoningStreaming: false,
    reasoningText: '',
    retrievedCount: 0,
    role: 'assistant',
    status: 'streaming',
  };
  messages.value.push(userMsg, assistantMsg);
  scrollToBottom();
  await runStreamTurn({ assistantMsg, messageText: text });
}

async function handleStopStream(): Promise<void> {
  const last = lastAssistantMessage.value;
  await stream.stop(true);
  if (last && last.status === 'streaming') {
    last.status = 'cancelled';
    last.reasoningStreaming = false;
  }
  void refreshQuotaSummary();
}

async function handleRegenerateLast(): Promise<void> {
  const last = lastAssistantMessage.value;
  if (!last || !activeSessionId.value || stream.isStreaming.value) {
    return;
  }
  const targetMessageId = last.id;
  last.content = '';
  last.citations = [];
  last.reasoningText = '';
  last.reasoningElapsedMs = 0;
  last.reasoningCollapsed = false;
  last.error = undefined;
  last.status = 'streaming';
  await runStreamTurn({
    assistantMsg: last,
    regenerateMessageId: targetMessageId,
  });
}

function handleInputKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !isComposing.value) {
    event.preventDefault();
    void handleSendPrompt();
  }
}

watch(selectedOverrideModelId, () => {
  void refreshQuotaSummary();
});

watch(
  () => [canChat.value, tenantStore.activeTenantId] as const,
  ([ready]) => {
    void stream.stop(true);
    activeSessionId.value = '';
    messages.value = [];
    if (ready) {
      void loadMetadata();
      void refreshSessions();
      void refreshQuotaSummary();
    } else {
      assistants.value = [];
      chatModels.value = [];
      sessions.value = [];
      quotaSummary.value = null;
    }
  },
);

onMounted(() => {
  if (canChat.value) {
    void loadMetadata();
    void refreshSessions();
    void refreshQuotaSummary();
  }
});

onBeforeUnmount(() => {
  if (copyResetTimer) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
});
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="ext-ai-chat-page"
    >
      <Alert
        v-if="isObserving"
        description="为防止混淆个人会话历史与租户配额归属，观察视角下仅开放只读查看，请切回本租户后发起对话。"
        message="当前处于跨租户观察态，已禁用发起 AI 对话"
        show-icon
        type="warning"
      />

      <div class="flex min-h-0 flex-1 gap-3 overflow-hidden">
        <!-- 左侧个人会话栏 -->
        <aside
          class="border-border bg-card flex w-64 shrink-0 flex-col rounded-md border"
        >
          <div
            class="border-border flex items-center justify-between border-b px-3 py-2.5"
          >
            <span class="text-foreground text-sm font-medium">我的会话</span>
            <Button
              data-testid="ai-chat-new-session-btn"
              :disabled="!canChat"
              size="small"
              type="primary"
              @click="handleNewSession"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:plus" />
              </template>
              新对话
            </Button>
          </div>

          <div
            class="flex-1 overflow-y-auto p-2"
            data-testid="ai-chat-session-list"
          >
            <div v-if="sessionsLoading" class="flex justify-center py-8">
              <Spin size="small" />
            </div>
            <Empty
              v-else-if="sessions.length === 0"
              description="暂无历史会话"
            />
            <ul v-else class="m-0 flex list-none flex-col gap-1 p-0">
              <li
                v-for="item in sessions"
                :key="item.id"
                class="group flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-2 text-xs transition-colors"
                :class="[
                  activeSessionId === item.id
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground hover:bg-muted',
                ]"
                @click="selectSession(item)"
              >
                <IconifyIcon
                  class="size-3.5 shrink-0 opacity-75"
                  :icon="item.pinned ? 'ep:top' : 'ep:chat-dot-round'"
                />
                <div class="min-w-0 flex-1">
                  <Input
                    v-if="renamingSessionId === item.id"
                    v-model:value="renameDraft"
                    size="small"
                    @blur="commitRenameSession(item)"
                    @click.stop
                    @keydown.enter="commitRenameSession(item)"
                  />
                  <div v-else class="truncate">
                    {{ item.title || '新对话' }}
                  </div>
                </div>
                <div
                  v-if="renamingSessionId !== item.id"
                  class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                  @click.stop
                >
                  <button
                    aria-label="置顶或取消置顶会话"
                    class="text-muted-foreground hover:text-foreground cursor-pointer border-0 bg-transparent p-1"
                    type="button"
                    @click="togglePinSession(item)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:top" />
                  </button>
                  <button
                    aria-label="重命名会话"
                    class="text-muted-foreground hover:text-foreground cursor-pointer border-0 bg-transparent p-1"
                    type="button"
                    @click="startRenameSession(item)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:edit" />
                  </button>
                  <button
                    aria-label="删除会话"
                    class="text-muted-foreground hover:text-destructive cursor-pointer border-0 bg-transparent p-1"
                    type="button"
                    @click="handleDeleteSession(item)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:delete" />
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </aside>

        <!-- 右侧主对话区 -->
        <main
          class="border-border bg-card flex min-w-0 flex-1 flex-col overflow-hidden rounded-md border"
        >
          <header
            class="border-border flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
          >
            <div class="flex flex-wrap items-center gap-2">
              <label
                class="text-muted-foreground text-xs"
                for="ai-chat-assistant-select"
              >
                企业助手
              </label>
              <Select
                id="ai-chat-assistant-select"
                v-model:value="selectedAssistantId"
                class="w-48"
                data-testid="ai-chat-assistant-select"
                :disabled="!canChat || stream.isStreaming.value"
                placeholder="选择企业助手"
                size="small"
              >
                <SelectOption
                  v-for="item in assistants"
                  :key="item.id"
                  :value="item.id"
                >
                  {{ item.assistantName }}
                </SelectOption>
              </Select>

              <label
                class="text-muted-foreground text-xs"
                for="ai-chat-model-override"
              >
                临时模型
              </label>
              <Select
                id="ai-chat-model-override"
                v-model:value="selectedOverrideModelId"
                allow-clear
                class="w-48"
                :disabled="!canChat || stream.isStreaming.value"
                placeholder="跟随助手默认"
                size="small"
              >
                <SelectOption
                  v-for="model in chatModels"
                  :key="model.id"
                  :value="model.id"
                >
                  {{ model.modelName }}
                </SelectOption>
              </Select>
            </div>

            <Tag color="blue" data-testid="ai-chat-quota-badge">
              {{ quotaBadgeText }}
            </Tag>
          </header>

          <!-- 消息流区域 -->
          <div
            ref="scrollContainerRef"
            class="min-h-0 flex-1 overflow-y-auto px-5 py-4"
            data-testid="ai-chat-messages"
          >
            <div v-if="messagesLoading" class="flex justify-center py-12">
              <Spin tip="正在加载会话历史..." />
            </div>

            <div
              v-else-if="messages.length === 0"
              class="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-4 text-center"
            >
              <div class="text-foreground text-base font-medium">
                {{
                  activeAssistant?.openingMessage ||
                  '你好，我是企业 AI 智能助手，请问有什么可以帮您？'
                }}
              </div>
              <div
                v-if="activeAssistant?.suggestedQuestions?.length"
                class="flex flex-wrap justify-center gap-2"
              >
                <button
                  v-for="q in activeAssistant.suggestedQuestions"
                  :key="q"
                  class="border-border bg-muted/40 text-foreground hover:border-primary hover:text-primary cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-colors"
                  type="button"
                  @click="handleSendPrompt(q)"
                >
                  {{ q }}
                </button>
              </div>
            </div>

            <div v-else class="mx-auto flex max-w-4xl flex-col gap-4">
              <article
                v-for="msg in messages"
                :key="msg.id"
                class="flex flex-col gap-2"
                :class="[msg.role === 'user' ? 'items-end' : 'items-start']"
              >
                <div
                  v-if="msg.role === 'user'"
                  class="bg-primary text-primary-foreground max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
                >
                  {{ msg.content }}
                </div>

                <div
                  v-else
                  class="border-border bg-muted/20 flex w-full max-w-[92%] flex-col gap-2 rounded-xl border px-4 py-3"
                >
                  <!-- 思考链折叠区 -->
                  <div
                    v-if="msg.reasoningText"
                    class="border-border bg-card rounded-md border px-3 py-2"
                  >
                    <button
                      class="text-muted-foreground hover:text-foreground flex w-full cursor-pointer items-center justify-between border-0 bg-transparent p-0 text-xs font-medium"
                      :data-testid="`ai-chat-reasoning-toggle-${msg.id}`"
                      type="button"
                      @click="toggleReasoning(msg)"
                    >
                      <span>{{ formatReasoningTitle(msg) }}</span>
                      <span>{{
                        msg.reasoningCollapsed ? '展开' : '收起'
                      }}</span>
                    </button>
                    <div
                      v-show="!msg.reasoningCollapsed"
                      class="text-muted-foreground mt-2 text-xs leading-relaxed whitespace-pre-wrap"
                    >
                      {{ msg.reasoningText }}
                    </div>
                  </div>

                  <!-- 正文安全 Markdown 渲染 -->
                  <AiSafeMarkdown
                    :content="msg.content"
                    @citation-click="
                      (idx) => handleCitationIndexClick(msg, idx)
                    "
                  />

                  <div
                    v-if="msg.status === 'streaming' && !msg.content"
                    class="text-muted-foreground flex items-center gap-2 text-xs"
                  >
                    <Spin size="small" />
                    <span>正在生成回复...</span>
                  </div>

                  <Alert
                    v-if="msg.status === 'error' && msg.error"
                    :message="msg.error"
                    show-icon
                    type="error"
                  />

                  <!-- 引用来源面板 -->
                  <div
                    v-if="msg.citations.length > 0"
                    class="flex flex-wrap gap-1.5 pt-1"
                    :data-testid="`ai-chat-citations-panel-${msg.id}`"
                  >
                    <button
                      v-for="cite in msg.citations"
                      :key="`${msg.id}-${cite.index}-${cite.chunkId}`"
                      class="border-border bg-card text-muted-foreground hover:border-primary hover:text-primary cursor-pointer rounded border px-2 py-0.5 text-xs transition-colors"
                      type="button"
                      @click="openCitationDrawer(cite)"
                    >
                      [{{ cite.index }}] {{ cite.docName || cite.docId }}
                    </button>
                  </div>

                  <!-- 助手消息工具栏 -->
                  <div
                    v-if="msg.status !== 'streaming'"
                    class="flex items-center gap-2 pt-1"
                  >
                    <Button
                      size="small"
                      type="text"
                      @click="copyMessageContent(msg)"
                    >
                      <template #icon>
                        <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                      </template>
                      {{ copiedMessageId === msg.id ? '已复制' : '复制' }}
                    </Button>
                    <Button
                      v-if="
                        lastAssistantMessage?.id === msg.id &&
                        !stream.isStreaming.value &&
                        activeSessionId
                      "
                      data-testid="ai-chat-regenerate-btn"
                      size="small"
                      type="text"
                      @click="handleRegenerateLast"
                    >
                      <template #icon>
                        <IconifyIcon class="size-3.5" icon="ep:refresh-right" />
                      </template>
                      重新生成
                    </Button>
                    <Tag v-if="msg.status === 'cancelled'" color="warning">
                      已中止
                    </Tag>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <!-- 底部纯文本输入区（首期不开放任何本地文件附件上传） -->
          <footer class="border-border shrink-0 border-t px-4 py-3">
            <div class="mx-auto flex max-w-4xl items-end gap-2">
              <textarea
                v-model="inputDraft"
                aria-label="对话消息输入框"
                class="border-border bg-background text-foreground placeholder:text-muted-foreground focus:border-primary max-h-36 min-h-16 flex-1 resize-y rounded-md border px-3 py-2 text-sm leading-relaxed outline-none"
                data-testid="ai-chat-input"
                :disabled="!canChat"
                placeholder="输入问题，Enter 发送 / Shift+Enter 换行（首期不支持上传临时附件）"
                rows="2"
                @compositionend="isComposing = false"
                @compositionstart="isComposing = true"
                @keydown="handleInputKeydown"
              ></textarea>
              <Button
                v-if="stream.isStreaming.value"
                danger
                data-testid="ai-chat-stop-btn"
                @click="handleStopStream"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:video-pause" />
                </template>
                停止生成
              </Button>
              <Button
                v-else
                data-testid="ai-chat-send-btn"
                :disabled="!canChat || !inputDraft.trim()"
                type="primary"
                @click="handleSendPrompt()"
              >
                发送
              </Button>
            </div>
          </footer>
        </main>
      </div>

      <AiCitationDrawer
        v-model:open="citationDrawerOpen"
        :citation="activeCitation"
      />
    </section>
  </Page>
</template>
