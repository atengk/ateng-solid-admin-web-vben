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
 * 严守 VBen 生态纯正依赖红线，基于原生 `fetch + ReadableStream` 命名 SSE 驱动流式输出，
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

interface FocusableInputInstance {
  focus?: () => void;
  select?: () => void;
}

const renamingSessionId = ref('');
const renameDraft = ref('');
const isCommittingRename = ref(false);
const renameInputRef = ref<
  FocusableInputInstance | FocusableInputInstance[] | null
>(null);
const citationDrawerOpen = ref(false);
const activeCitation = ref<AiCitationVO | null>(null);
const copiedMessageId = ref('');
let copyResetTimer: null | ReturnType<typeof setTimeout> = null;
let reasoningStartMs = 0;

const TYPEWRITER_INTERVAL_MS = 20;
const TYPEWRITER_CATCHUP_THRESHOLD = 160;
const isTypewriterActive = ref(false);
let typewriterTimer: null | ReturnType<typeof setInterval> = null;
let reasoningQueue = '';
let textQueue = '';
let streamDonePending = false;
let activeStreamTarget: AiLocalChatMessage | null = null;

const isGenerating = computed(
  () => stream.isStreaming.value || isTypewriterActive.value,
);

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

const assistantSelectOptions = computed(() =>
  assistants.value.map((item) => ({
    label: item.assistantName,
    value: item.id,
  })),
);
const chatModelSelectOptions = computed(() =>
  chatModels.value.map((model) => ({
    label: model.modelName,
    value: model.id,
  })),
);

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

function scrollToBottom(force = false): void {
  void nextTick(() => {
    const el = scrollContainerRef.value;
    if (!el) {
      return;
    }
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (force || distanceToBottom <= 140) {
      el.scrollTop = el.scrollHeight;
    }
  });
}

function calcTypewriterStep(queueLen: number, draining: boolean): number {
  if (draining) {
    return Math.max(4, Math.ceil(queueLen / 8));
  }
  if (queueLen > TYPEWRITER_CATCHUP_THRESHOLD) {
    return Math.max(3, Math.ceil(queueLen / 20));
  }
  return queueLen > 40 ? 2 : 1;
}

function clearTypewriter(flushRemaining = false): void {
  if (typewriterTimer) {
    clearInterval(typewriterTimer);
    typewriterTimer = null;
  }
  const target = activeStreamTarget;
  if (flushRemaining && target) {
    if (reasoningQueue) {
      target.reasoningText += reasoningQueue;
      reasoningQueue = '';
    }
    if (textQueue) {
      target.content += textQueue;
      textQueue = '';
    }
  } else {
    reasoningQueue = '';
    textQueue = '';
  }
  streamDonePending = false;
  activeStreamTarget = null;
  isTypewriterActive.value = false;
}

function finalizeStreamTarget(target: AiLocalChatMessage): void {
  target.reasoningStreaming = false;
  if (reasoningStartMs > 0) {
    target.reasoningElapsedMs = Date.now() - reasoningStartMs;
    if (target.content) {
      target.reasoningCollapsed = true;
    }
  }
  if (target.status === 'streaming') {
    target.status = 'completed';
  }
  clearTypewriter(false);
  void refreshSessions();
  void refreshQuotaSummary();
}

function tickTypewriter(): void {
  const target = activeStreamTarget;
  if (!target) {
    clearTypewriter(false);
    return;
  }
  let updated = false;
  if (reasoningQueue.length > 0) {
    const step = calcTypewriterStep(reasoningQueue.length, streamDonePending);
    const chunk = reasoningQueue.slice(0, step);
    reasoningQueue = reasoningQueue.slice(step);
    if (!reasoningStartMs) {
      reasoningStartMs = Date.now();
    }
    target.reasoningStreaming = true;
    target.reasoningCollapsed = false;
    target.reasoningText += chunk;
    target.reasoningElapsedMs = Date.now() - reasoningStartMs;
    updated = true;
  } else if (textQueue.length > 0) {
    if (target.reasoningStreaming) {
      target.reasoningStreaming = false;
      if (reasoningStartMs > 0) {
        target.reasoningElapsedMs = Date.now() - reasoningStartMs;
        target.reasoningCollapsed = true;
      }
    }
    const step = calcTypewriterStep(textQueue.length, streamDonePending);
    const chunk = textQueue.slice(0, step);
    textQueue = textQueue.slice(step);
    target.content += chunk;
    updated = true;
  }
  if (updated) {
    scrollToBottom();
  }
  if (!reasoningQueue && !textQueue && streamDonePending) {
    finalizeStreamTarget(target);
  }
}

function ensureTypewriterRunning(): void {
  isTypewriterActive.value = true;
  if (typewriterTimer) {
    return;
  }
  typewriterTimer = setInterval(tickTypewriter, TYPEWRITER_INTERVAL_MS);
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
  renamingSessionId.value = '';
  if (!canChat.value || isGenerating.value) {
    return;
  }
  activeSessionId.value = session.id;
  selectedAssistantId.value = session.assistantId;
  selectedOverrideModelId.value = session.overrideModelId || undefined;
  messagesLoading.value = true;
  try {
    const list = await getAiSessionMessagesApi(session.id);
    messages.value = list.map((item) => mapBackendMessageToLocal(item));
    scrollToBottom(true);
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载会话历史失败'));
  } finally {
    messagesLoading.value = false;
  }
}

async function handleNewSession(): Promise<void> {
  renamingSessionId.value = '';
  if (!canChat.value) {
    return;
  }
  clearTypewriter(false);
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

function focusRenameInput(): void {
  void nextTick(() => {
    const raw = renameInputRef.value;
    const instance = Array.isArray(raw) ? raw[0] : raw;
    instance?.focus?.();
    instance?.select?.();
  });
}

function startRenameSession(session: AiSessionVO): void {
  renamingSessionId.value = session.id;
  renameDraft.value = session.title;
  focusRenameInput();
}

function cancelRenameSession(): void {
  renamingSessionId.value = '';
  renameDraft.value = '';
}

async function commitRenameSession(session: AiSessionVO): Promise<void> {
  if (isCommittingRename.value || renamingSessionId.value !== session.id) {
    return;
  }
  const title = renameDraft.value.trim();
  renamingSessionId.value = '';
  if (!title || title === session.title) {
    return;
  }
  isCommittingRename.value = true;
  try {
    await updateAiSessionApi(session.id, { title });
    session.title = title;
    await refreshSessions();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '重命名会话失败'));
  } finally {
    isCommittingRename.value = false;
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
  clearTypewriter(false);
  const target = params.assistantMsg;
  activeStreamTarget = target;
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
          if (reasoningQueue || textQueue) {
            streamDonePending = true;
            ensureTypewriterRunning();
            return;
          }
          finalizeStreamTarget(target);
        },
        onError: (err) => {
          clearTypewriter(false);
          target.reasoningStreaming = false;
          target.status = 'error';
          target.error = resolveAiErrorMessage(err, '对话生成失败，请稍后重试');
          message.error(target.error);
          void refreshQuotaSummary();
        },
        onGuardrailReplaced: (safeText) => {
          clearTypewriter(false);
          target.content = safeText;
          target.reasoningStreaming = false;
          scrollToBottom(true);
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
          if (!delta) {
            return;
          }
          if (!reasoningStartMs) {
            reasoningStartMs = Date.now();
          }
          target.reasoningStreaming = true;
          target.reasoningCollapsed = false;
          reasoningQueue += delta;
          ensureTypewriterRunning();
        },
        onResponseHeaders: (hdrs) => {
          if (hdrs.sessionId && !activeSessionId.value) {
            activeSessionId.value = hdrs.sessionId;
          }
        },
        onText: (delta) => {
          if (!delta) {
            return;
          }
          textQueue += delta;
          ensureTypewriterRunning();
        },
      },
    );
  } catch (error) {
    clearTypewriter(false);
    target.reasoningStreaming = false;
    target.status = 'error';
    target.error = resolveAiErrorMessage(error, '对话请求发送失败');
    message.error(target.error);
    void refreshQuotaSummary();
  }
}

async function handleSendPrompt(rawText?: string): Promise<void> {
  const text = (rawText ?? inputDraft.value).trim();
  if (!text || !canChat.value || isGenerating.value) {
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
  // Vue 3 push 后必须取回数组内 reactive Proxy，避免流式回调写入 raw 对象失去响应性
  messages.value.push(userMsg, assistantMsg);
  const reactiveAssistant =
    messages.value[messages.value.length - 1] ?? assistantMsg;
  scrollToBottom(true);
  await runStreamTurn({ assistantMsg: reactiveAssistant, messageText: text });
}

async function handleStopStream(): Promise<void> {
  const last = lastAssistantMessage.value;
  clearTypewriter(true);
  await stream.stop(true);
  if (last && last.status === 'streaming') {
    last.status = 'cancelled';
    last.reasoningStreaming = false;
  }
  void refreshQuotaSummary();
}

async function handleRegenerateLast(): Promise<void> {
  const last = lastAssistantMessage.value;
  if (!last || !activeSessionId.value || isGenerating.value) {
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
    clearTypewriter(false);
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
  clearTypewriter(false);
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

      <div
        class="border-border bg-card flex min-h-0 flex-1 overflow-hidden rounded-xl border shadow-sm"
      >
        <!-- 左侧个人会话栏 -->
        <aside
          aria-label="个人对话会话"
          class="border-border bg-muted/20 flex w-64 shrink-0 flex-col border-r"
        >
          <div class="flex flex-col gap-2.5 p-3">
            <div class="flex items-center justify-between px-1">
              <span class="text-foreground text-xs font-semibold tracking-wide">
                个人会话
              </span>
              <span
                v-if="sessions.length > 0"
                class="text-muted-foreground text-[11px] tabular-nums"
              >
                {{ sessions.length }} 条
              </span>
            </div>
            <Button
              block
              data-testid="ai-chat-new-session-btn"
              :disabled="!canChat"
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
            class="flex-1 overflow-y-auto px-2 pb-3"
            data-testid="ai-chat-session-list"
          >
            <div v-if="sessionsLoading" class="flex justify-center py-8">
              <Spin size="small" />
            </div>
            <Empty
              v-else-if="sessions.length === 0"
              description="暂无历史会话"
            />
            <ul v-else class="m-0 flex list-none flex-col gap-0.5 p-0">
              <li
                v-for="item in sessions"
                :key="item.id"
                class="group relative flex h-9 cursor-pointer items-center gap-1.5 overflow-hidden rounded-lg px-2.5 text-[13px] transition-colors"
                :class="[
                  activeSessionId === item.id
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground hover:bg-muted',
                ]"
                @click="selectSession(item)"
              >
                <span
                  v-if="activeSessionId === item.id"
                  aria-hidden="true"
                  class="bg-primary absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-r"
                ></span>
                <IconifyIcon
                  class="size-3.5 shrink-0"
                  :class="
                    item.pinned ? 'text-primary' : 'text-muted-foreground'
                  "
                  :icon="item.pinned ? 'ep:top' : 'ep:chat-dot-round'"
                />
                <div class="min-w-0 flex-1">
                  <Input
                    v-if="renamingSessionId === item.id"
                    ref="renameInputRef"
                    v-model:value="renameDraft"
                    size="small"
                    @blur="commitRenameSession(item)"
                    @click.stop
                    @keydown.enter="commitRenameSession(item)"
                    @keydown.esc="cancelRenameSession"
                  />
                  <div v-else class="truncate pr-1">
                    {{ item.title || '新对话' }}
                  </div>
                </div>
                <div
                  v-if="renamingSessionId !== item.id"
                  class="pointer-events-none absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-0.5 rounded-md pl-4 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100"
                  :class="
                    activeSessionId === item.id
                      ? 'bg-gradient-to-l from-[hsl(var(--primary)/0.1)] via-[hsl(var(--primary)/0.1)] to-transparent'
                      : 'bg-gradient-to-l from-[hsl(var(--muted))] via-[hsl(var(--muted))] to-transparent'
                  "
                  @click.stop
                >
                  <button
                    aria-label="置顶或取消置顶会话"
                    class="text-muted-foreground hover:bg-background hover:text-primary flex size-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 transition-colors"
                    type="button"
                    @click="togglePinSession(item)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:top" />
                  </button>
                  <button
                    aria-label="重命名会话"
                    class="text-muted-foreground hover:bg-background hover:text-primary flex size-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 transition-colors"
                    type="button"
                    @click="startRenameSession(item)"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:edit" />
                  </button>
                  <button
                    aria-label="删除会话"
                    class="text-muted-foreground hover:bg-background hover:text-destructive flex size-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent p-0 transition-colors"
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
        <main class="bg-card flex min-w-0 flex-1 flex-col overflow-hidden">
          <header
            class="border-border/80 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5"
          >
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-1.5">
                <label
                  class="text-muted-foreground text-xs"
                  for="ai-chat-assistant-select"
                >
                  助手
                </label>
                <Select
                  id="ai-chat-assistant-select"
                  v-model:value="selectedAssistantId"
                  class="w-44"
                  data-testid="ai-chat-assistant-select"
                  :disabled="!canChat || isGenerating"
                  :options="assistantSelectOptions"
                  placeholder="选择企业助手"
                  size="small"
                />
              </div>

              <span aria-hidden="true" class="bg-border h-4 w-px"></span>

              <div class="flex items-center gap-1.5">
                <label
                  class="text-muted-foreground text-xs"
                  for="ai-chat-model-override"
                >
                  模型
                </label>
                <Select
                  id="ai-chat-model-override"
                  v-model:value="selectedOverrideModelId"
                  allow-clear
                  class="w-44"
                  :disabled="!canChat || isGenerating"
                  :options="chatModelSelectOptions"
                  placeholder="跟随助手默认"
                  size="small"
                />
              </div>
            </div>

            <Tag
              class="rounded-full px-2.5 tabular-nums"
              color="blue"
              data-testid="ai-chat-quota-badge"
            >
              {{ quotaBadgeText }}
            </Tag>
          </header>

          <!-- 消息流区域 -->
          <div
            ref="scrollContainerRef"
            aria-live="polite"
            class="min-h-0 flex-1 overflow-y-auto px-6 py-6"
            data-testid="ai-chat-messages"
            role="log"
          >
            <div v-if="messagesLoading" class="flex justify-center py-12">
              <Spin description="正在加载会话历史..." />
            </div>

            <!-- 空态欢迎页 -->
            <div
              v-else-if="messages.length === 0"
              class="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 px-4 text-center"
            >
              <div
                aria-hidden="true"
                class="bg-primary/10 border-primary/20 text-primary flex size-12 items-center justify-center rounded-2xl border"
              >
                <IconifyIcon class="size-6" icon="ep:magic-stick" />
              </div>
              <div class="flex flex-col gap-1.5">
                <h1 class="text-foreground m-0 text-xl font-semibold">
                  {{ activeAssistant?.assistantName || '企业智能助手' }}
                </h1>
                <p class="text-muted-foreground m-0 max-w-lg text-sm leading-6">
                  {{
                    activeAssistant?.openingMessage ||
                    '请输入您的问题，支持检索当前租户可见知识库并给出引用溯源。'
                  }}
                </p>
              </div>
              <div
                v-if="activeAssistant?.suggestedQuestions?.length"
                class="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                <button
                  v-for="q in activeAssistant.suggestedQuestions"
                  :key="q"
                  class="border-border bg-muted/30 text-foreground hover:border-primary/50 hover:bg-primary/5 hover:text-primary flex cursor-pointer flex-col items-start rounded-xl border px-3.5 py-3 text-left text-[13px] leading-5 transition-all"
                  :disabled="!canChat || isGenerating"
                  type="button"
                  @click="handleSendPrompt(q)"
                >
                  <span>{{ q }}</span>
                </button>
              </div>
            </div>

            <!-- 消息列表 -->
            <div v-else class="mx-auto flex max-w-4xl flex-col gap-6">
              <article
                v-for="msg in messages"
                :key="msg.id"
                class="group/msg flex items-start gap-3"
                :class="[msg.role === 'user' ? 'flex-row-reverse' : 'flex-row']"
              >
                <!-- 头像 -->
                <div
                  aria-hidden="true"
                  class="flex size-[30px] shrink-0 items-center justify-center rounded-full"
                  :class="
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground text-xs font-medium'
                      : 'bg-primary/10 text-primary'
                  "
                >
                  <span v-if="msg.role === 'user'">我</span>
                  <IconifyIcon v-else class="size-4" icon="ep:magic-stick" />
                </div>

                <!-- 用户消息体 -->
                <div
                  v-if="msg.role === 'user'"
                  class="flex max-w-[78%] flex-col items-end gap-1"
                >
                  <div
                    class="bg-primary text-primary-foreground min-w-[48px] rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap"
                  >
                    {{ msg.content }}
                  </div>
                  <button
                    class="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 py-0.5 text-xs opacity-0 transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100"
                    type="button"
                    @click="copyMessageContent(msg)"
                  >
                    <IconifyIcon
                      class="size-3.5"
                      :icon="
                        copiedMessageId === msg.id
                          ? 'ep:check'
                          : 'ep:copy-document'
                      "
                    />
                    <span>{{
                      copiedMessageId === msg.id ? '已复制' : '复制'
                    }}</span>
                  </button>
                </div>

                <!-- 助手消息体（无厚重边框，通透排版） -->
                <div v-else class="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
                  <!-- 思考链折叠区 -->
                  <div
                    v-if="msg.reasoningText || msg.reasoningStreaming"
                    class="border-border/80 bg-muted/30 overflow-hidden rounded-xl border"
                  >
                    <button
                      :aria-expanded="!msg.reasoningCollapsed"
                      class="text-muted-foreground hover:bg-muted/60 hover:text-foreground flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-3.5 py-2 text-left text-xs font-medium transition-colors"
                      :data-testid="`ai-chat-reasoning-toggle-${msg.id}`"
                      type="button"
                      @click="toggleReasoning(msg)"
                    >
                      <span class="flex items-center gap-2">
                        <span
                          v-if="msg.reasoningStreaming"
                          aria-hidden="true"
                          class="bg-primary inline-block size-2 animate-pulse rounded-full"
                        ></span>
                        <IconifyIcon
                          v-else
                          class="text-muted-foreground size-3.5"
                          icon="ep:magic-stick"
                        />
                        <span>{{ formatReasoningTitle(msg) }}</span>
                      </span>
                      <span class="text-muted-foreground text-[11px]">
                        {{ msg.reasoningCollapsed ? '展开' : '收起' }}
                      </span>
                    </button>
                    <div
                      v-show="!msg.reasoningCollapsed"
                      class="border-border/70 text-muted-foreground border-t px-3.5 py-2.5 text-xs leading-6 break-words whitespace-pre-wrap"
                    >
                      <span>{{ msg.reasoningText || '正在推理中...' }}</span>
                      <span
                        v-if="msg.reasoningStreaming"
                        aria-hidden="true"
                        class="ai-chat-cursor"
                      ></span>
                    </div>
                  </div>

                  <!-- 等待首字时的柔和三点呼吸动效 -->
                  <div
                    v-if="
                      msg.status === 'streaming' &&
                      !msg.content &&
                      !msg.reasoningStreaming
                    "
                    class="text-muted-foreground flex items-center gap-2 py-1 text-xs"
                  >
                    <span aria-hidden="true" class="ai-chat-thinking-dots">
                      <span></span><span></span><span></span>
                    </span>
                    <span>正在思考并生成回复...</span>
                  </div>

                  <!-- 正文安全 Markdown 渲染（含尾部流式光标） -->
                  <AiSafeMarkdown
                    v-else-if="msg.content"
                    :content="msg.content"
                    :is-streaming="msg.status === 'streaming'"
                    @citation-click="
                      (idx) => handleCitationIndexClick(msg, idx)
                    "
                  />

                  <Alert
                    v-if="msg.status === 'error' && msg.error"
                    :message="msg.error"
                    show-icon
                    type="error"
                  />

                  <!-- 引用来源胶囊面板 -->
                  <div
                    v-if="msg.citations.length > 0"
                    class="flex flex-wrap items-center gap-1.5 pt-1"
                    :data-testid="`ai-chat-citations-panel-${msg.id}`"
                  >
                    <span class="text-muted-foreground text-[11px] font-medium">
                      参考来源
                    </span>
                    <button
                      v-for="cite in msg.citations"
                      :key="`${msg.id}-${cite.index}-${cite.chunkId}`"
                      class="border-border bg-muted/40 text-primary hover:border-primary/60 hover:bg-primary/10 inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors"
                      type="button"
                      @click="openCitationDrawer(cite)"
                    >
                      <span class="font-medium tabular-nums">
                        [{{ cite.index }}]
                      </span>
                      <span class="max-w-44 truncate">
                        {{ cite.docName || cite.docId }}
                      </span>
                    </button>
                  </div>

                  <!-- 助手消息工具栏（末条常显，历史 hover 显现） -->
                  <div
                    v-if="msg.status !== 'streaming' && msg.content"
                    class="flex items-center gap-1 pt-0.5 transition-opacity"
                    :class="
                      lastAssistantMessage?.id === msg.id
                        ? 'opacity-100'
                        : 'opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100'
                    "
                  >
                    <button
                      class="text-muted-foreground hover:bg-muted hover:text-foreground inline-flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 py-1 text-xs transition-colors"
                      type="button"
                      @click="copyMessageContent(msg)"
                    >
                      <IconifyIcon
                        class="size-3.5"
                        :icon="
                          copiedMessageId === msg.id
                            ? 'ep:check'
                            : 'ep:copy-document'
                        "
                      />
                      <span>{{
                        copiedMessageId === msg.id ? '已复制' : '复制'
                      }}</span>
                    </button>
                    <button
                      v-if="
                        lastAssistantMessage?.id === msg.id &&
                        !isGenerating &&
                        activeSessionId
                      "
                      class="text-muted-foreground hover:bg-muted hover:text-primary inline-flex cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-2 py-1 text-xs transition-colors"
                      data-testid="ai-chat-regenerate-btn"
                      type="button"
                      @click="handleRegenerateLast"
                    >
                      <IconifyIcon class="size-3.5" icon="ep:refresh-right" />
                      <span>重新生成</span>
                    </button>
                    <Tag v-if="msg.status === 'cancelled'" color="warning">
                      已中止
                    </Tag>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <!-- 底部一体式悬浮圆角输入卡片（首期不开放任何本地文件附件上传） -->
          <footer
            class="border-border/60 bg-card shrink-0 border-t px-6 pt-3 pb-4"
          >
            <div class="mx-auto flex w-full max-w-4xl flex-col gap-1.5">
              <div
                class="ai-chat-composer border-border bg-muted/25 flex flex-col rounded-2xl border px-4 pt-3 pb-2.5 transition-all"
              >
                <textarea
                  id="ai-chat-input"
                  v-model="inputDraft"
                  aria-label="对话消息输入框"
                  class="text-foreground placeholder:text-muted-foreground max-h-40 min-h-[44px] w-full resize-none border-0 bg-transparent p-0 text-sm leading-6"
                  data-testid="ai-chat-input"
                  :disabled="!canChat"
                  placeholder="请输入您的问题..."
                  rows="2"
                  @compositionend="isComposing = false"
                  @compositionstart="isComposing = true"
                  @keydown="handleInputKeydown"
                ></textarea>
                <div class="mt-2 flex items-center justify-between gap-2">
                  <span class="text-muted-foreground text-[11px]">
                    Enter 发送 · Shift + Enter 换行
                  </span>
                  <button
                    v-if="isGenerating"
                    class="bg-destructive text-destructive-foreground inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-0 px-3.5 text-xs font-medium transition-opacity hover:opacity-90"
                    data-testid="ai-chat-stop-btn"
                    type="button"
                    @click="handleStopStream"
                  >
                    <IconifyIcon class="size-3.5" icon="ep:video-pause" />
                    <span>停止生成</span>
                  </button>
                  <button
                    v-else
                    aria-label="发送消息"
                    class="bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground inline-flex size-8 cursor-pointer items-center justify-center rounded-full border-0 transition-all disabled:cursor-not-allowed"
                    data-testid="ai-chat-send-btn"
                    :disabled="!canChat || !inputDraft.trim()"
                    title="发送消息 (Enter)"
                    type="button"
                    @click="handleSendPrompt()"
                  >
                    <IconifyIcon class="size-4" icon="ep:top" />
                  </button>
                </div>
              </div>
              <p class="text-muted-foreground m-0 text-center text-[11px]">
                内容由 AI 模型生成，仅供参考，重要业务结论请结合原文引用核实。
              </p>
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

<style scoped>
.ai-chat-composer:focus-within {
  background-color: hsl(var(--card));
  border-color: hsl(var(--primary));
  box-shadow: 0 0 0 3px hsl(var(--primary) / 15%);
}

.ai-chat-composer textarea,
.ai-chat-composer textarea:focus,
.ai-chat-composer textarea:focus-visible {
  outline: none;
  border: none;
  box-shadow: none;
}

.ai-chat-cursor {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 2px;
  vertical-align: -0.15em;
  background-color: hsl(var(--primary));
  border-radius: 1px;
  animation: ai-chat-cursor-blink 0.9s steps(2, start) infinite;
}

@keyframes ai-chat-cursor-blink {
  to {
    opacity: 0;
  }
}

.ai-chat-thinking-dots {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}

.ai-chat-thinking-dots span {
  display: inline-block;
  width: 6px;
  height: 6px;
  background-color: hsl(var(--primary));
  border-radius: 50%;
  opacity: 0.4;
  animation: ai-chat-dot-pulse 1.2s ease-in-out infinite;
}

.ai-chat-thinking-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.ai-chat-thinking-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes ai-chat-dot-pulse {
  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: scale(0.85);
  }

  40% {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
