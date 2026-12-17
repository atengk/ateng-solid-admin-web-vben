<script lang="ts" setup>
import type {
  AiAssistantCreateRequest,
  AiAssistantUpdateRequest,
  AiKbOptionVO,
  AiModelOptionVO,
  AiPromptLabel,
  AiPromptOptionVO,
  AiVisibilityScope,
} from '../api/types';

import type { DeptTreeVO, RoleOptionVO } from '#/api';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Drawer,
  Input,
  InputNumber,
  message,
  Select,
  SelectOption,
  Spin,
  TextArea,
} from 'antdv-next';

import { getDeptOptionsApi, getRoleOptionsApi } from '#/api';

import {
  AI_VISIBILITY_SCOPE_OPTIONS,
  resolveAiErrorMessage,
} from '../ai-helper';
import {
  createAiAssistantApi,
  getAiAssistantDetailApi,
  getAiKbOptionsApi,
  getAiModelOptionsApi,
  getAiPromptOptionsApi,
  updateAiAssistantApi,
} from '../api/ai';

/**
 * 企业助手新建与编辑抽屉：
 * 非 `PRIVATE` 可见范围禁用绑定私有知识库；`default` 内置助手不可修改编码；
 * 支持多库混绑（异构维度按模型分组召回）与 `historyTurns <= 20` 约束。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiAssistantFormDrawer' });

const props = defineProps<{
  assistantId?: string;
  mode: 'create' | 'edit';
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const saving = ref(false);
const isBuiltIn = ref(false);
const chatModels = ref<AiModelOptionVO[]>([]);
const rerankModels = ref<AiModelOptionVO[]>([]);
const prompts = ref<AiPromptOptionVO[]>([]);
const kbs = ref<AiKbOptionVO[]>([]);
const deptOptions = ref<Array<{ id: string; label: string }>>([]);
const roleOptions = ref<RoleOptionVO[]>([]);

const form = reactive<{
  assistantCode: string;
  assistantName: string;
  chatModelId?: string;
  description: string;
  historyTurns: number;
  kbIds: string[];
  minScore: number;
  openingMessage: string;
  promptCode?: string;
  promptVersionLabel: AiPromptLabel;
  rerankModelId?: string;
  rerankTopN: number;
  suggestedQuestionsText: string;
  systemPromptOverride: string;
  temperature: number;
  topK: number;
  visibilityDeptIds: string[];
  visibilityRoleIds: string[];
  visibilityScope: AiVisibilityScope;
}>({
  assistantCode: '',
  assistantName: '',
  chatModelId: undefined,
  description: '',
  historyTurns: 10,
  kbIds: [],
  minScore: 0.2,
  openingMessage: '',
  promptCode: undefined,
  promptVersionLabel: 'PROD',
  rerankModelId: undefined,
  rerankTopN: 5,
  suggestedQuestionsText: '',
  systemPromptOverride: '',
  temperature: 0.7,
  topK: 8,
  visibilityDeptIds: [],
  visibilityRoleIds: [],
  visibilityScope: 'ALL_TENANT',
});

const isNonPrivate = computed(() => form.visibilityScope !== 'PRIVATE');

function flattenDepts(
  nodes: DeptTreeVO[],
  prefix = '',
): Array<{ id: string; label: string }> {
  const result: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    const label = prefix ? `${prefix} / ${node.deptName}` : node.deptName;
    result.push({ id: String(node.id), label });
    if (Array.isArray(node.children) && node.children.length > 0) {
      result.push(...flattenDepts(node.children, label));
    }
  }
  return result;
}

function resetForm(): void {
  isBuiltIn.value = false;
  form.assistantCode = '';
  form.assistantName = '';
  form.description = '';
  form.chatModelId = undefined;
  form.promptCode = undefined;
  form.promptVersionLabel = 'PROD';
  form.systemPromptOverride = '';
  form.kbIds = [];
  form.rerankModelId = undefined;
  form.topK = 8;
  form.rerankTopN = 5;
  form.minScore = 0.2;
  form.temperature = 0.7;
  form.historyTurns = 10;
  form.openingMessage = '';
  form.suggestedQuestionsText = '';
  form.visibilityScope = 'ALL_TENANT';
  form.visibilityDeptIds = [];
  form.visibilityRoleIds = [];
}

async function hydrate(): Promise<void> {
  resetForm();
  loading.value = true;
  try {
    const [chats, reranks, promptList, kbList, depts, roles] =
      await Promise.all([
        getAiModelOptionsApi('CHAT').catch(() => [] as AiModelOptionVO[]),
        getAiModelOptionsApi('RERANK').catch(() => [] as AiModelOptionVO[]),
        getAiPromptOptionsApi().catch(() => [] as AiPromptOptionVO[]),
        getAiKbOptionsApi().catch(() => [] as AiKbOptionVO[]),
        getDeptOptionsApi().catch(() => [] as DeptTreeVO[]),
        getRoleOptionsApi().catch(() => [] as RoleOptionVO[]),
      ]);
    chatModels.value = chats;
    rerankModels.value = reranks;
    prompts.value = promptList;
    kbs.value = kbList;
    deptOptions.value = flattenDepts(depts);
    roleOptions.value = roles;

    if (props.mode === 'edit' && props.assistantId) {
      const detail = await getAiAssistantDetailApi(props.assistantId);
      isBuiltIn.value = detail.builtIn;
      form.assistantCode = detail.assistantCode;
      form.assistantName = detail.assistantName;
      form.description = detail.description ?? '';
      form.chatModelId = detail.chatModelId ?? undefined;
      form.promptCode = detail.promptCode ?? undefined;
      form.promptVersionLabel = detail.promptVersionLabel;
      form.systemPromptOverride = detail.systemPromptOverride ?? '';
      form.kbIds = [...(detail.kbIds ?? [])];
      form.rerankModelId = detail.rerankModelId ?? undefined;
      form.topK = detail.topK;
      form.rerankTopN = detail.rerankTopN;
      form.minScore = Number(detail.minScore ?? 0.2);
      form.temperature = Number(detail.temperature ?? 0.7);
      form.historyTurns = detail.historyTurns;
      form.openingMessage = detail.openingMessage ?? '';
      form.suggestedQuestionsText = (detail.suggestedQuestions ?? []).join(
        '\n',
      );
      form.visibilityScope = detail.visibilityScope;
      form.visibilityDeptIds = [...(detail.visibilityDeptIds ?? [])];
      form.visibilityRoleIds = [...(detail.visibilityRoleIds ?? [])];
    }
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载助手详情失败'));
  } finally {
    loading.value = false;
  }
}

watch(
  () => form.visibilityScope,
  (nextScope) => {
    if (nextScope !== 'PRIVATE') {
      const privateIds = new Set(
        kbs.value
          .filter((item) => item.visibilityScope === 'PRIVATE')
          .map((item) => item.id),
      );
      if (privateIds.size > 0) {
        form.kbIds = form.kbIds.filter((id) => !privateIds.has(id));
      }
    }
  },
);

async function handleSubmit(): Promise<void> {
  if (!form.assistantName.trim()) {
    message.warning('请输入助手名称');
    return;
  }
  if (props.mode === 'create' && !form.assistantCode.trim()) {
    message.warning('请输入租户内唯一助手编码');
    return;
  }
  if (isNonPrivate.value) {
    const hasPrivateKb = form.kbIds.some(
      (id) => kbs.value.find((k) => k.id === id)?.visibilityScope === 'PRIVATE',
    );
    if (hasPrivateKb) {
      message.warning('非私有可见的助手严禁绑定个人私有知识库');
      return;
    }
  }

  const suggestedQuestions = form.suggestedQuestionsText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  saving.value = true;
  try {
    if (props.mode === 'create') {
      const payload: AiAssistantCreateRequest = {
        assistantCode: form.assistantCode.trim(),
        assistantName: form.assistantName.trim(),
        chatModelId: form.chatModelId ?? null,
        description: form.description.trim() || undefined,
        historyTurns: form.historyTurns,
        kbIds: form.kbIds,
        minScore: form.minScore,
        openingMessage: form.openingMessage.trim() || undefined,
        promptCode: form.promptCode ?? null,
        promptVersionLabel: form.promptVersionLabel,
        rerankModelId: form.rerankModelId ?? null,
        rerankTopN: form.rerankTopN,
        suggestedQuestions,
        systemPromptOverride: form.systemPromptOverride || undefined,
        temperature: form.temperature,
        topK: form.topK,
        visibilityDeptIds:
          form.visibilityScope === 'SPECIFIED_DEPT_ROLE'
            ? form.visibilityDeptIds
            : [],
        visibilityRoleIds:
          form.visibilityScope === 'SPECIFIED_DEPT_ROLE'
            ? form.visibilityRoleIds
            : [],
        visibilityScope: form.visibilityScope,
      };
      await createAiAssistantApi(payload);
      message.success('已新建企业助手');
    } else if (props.assistantId) {
      const payload: AiAssistantUpdateRequest = {
        assistantCode: isBuiltIn.value ? undefined : form.assistantCode.trim(),
        assistantName: form.assistantName.trim(),
        chatModelId: form.chatModelId ?? null,
        clearChatModel: !form.chatModelId,
        clearPromptCode: !form.promptCode,
        clearRerankModel: !form.rerankModelId,
        description: form.description.trim() || undefined,
        historyTurns: form.historyTurns,
        kbIds: form.kbIds,
        minScore: form.minScore,
        openingMessage: form.openingMessage.trim() || undefined,
        promptCode: form.promptCode ?? null,
        promptVersionLabel: form.promptVersionLabel,
        rerankModelId: form.rerankModelId ?? null,
        rerankTopN: form.rerankTopN,
        suggestedQuestions,
        systemPromptOverride: form.systemPromptOverride,
        temperature: form.temperature,
        topK: form.topK,
        visibilityDeptIds:
          form.visibilityScope === 'SPECIFIED_DEPT_ROLE'
            ? form.visibilityDeptIds
            : [],
        visibilityRoleIds:
          form.visibilityScope === 'SPECIFIED_DEPT_ROLE'
            ? form.visibilityRoleIds
            : [],
        visibilityScope: form.visibilityScope,
      };
      await updateAiAssistantApi(props.assistantId, payload);
      message.success('已更新企业助手');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存企业助手失败'));
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.open,
  (opened) => {
    if (opened) {
      void hydrate();
    }
  },
);
</script>

<template>
  <Drawer
    :open="open"
    :title="mode === 'create' ? '新建企业助手' : '编辑企业助手'"
    :width="620"
    @close="emit('update:open', false)"
  >
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3" data-testid="ai-assistant-drawer">
        <Alert
          v-if="isBuiltIn"
          message="系统内置通用助手（default）不可删除或修改编码，可调整模型、提示词与检索策略。"
          show-icon
          type="info"
        />

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-code"
            >
              助手编码
            </label>
            <Input
              id="ai-assistant-code"
              v-model:value="form.assistantCode"
              :disabled="isBuiltIn || mode === 'edit'"
              placeholder="如 hr_helper"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-name"
            >
              助手名称
            </label>
            <Input
              id="ai-assistant-name"
              v-model:value="form.assistantName"
              placeholder="如 行政问答助手"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-visibility"
            >
              可见范围
            </label>
            <Select
              id="ai-assistant-visibility"
              v-model:value="form.visibilityScope"
            >
              <SelectOption
                v-for="opt in AI_VISIBILITY_SCOPE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectOption>
            </Select>
          </div>
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-model"
            >
              默认对话模型
            </label>
            <Select
              id="ai-assistant-model"
              v-model:value="form.chatModelId"
              allow-clear
              placeholder="跟随租户默认"
            >
              <SelectOption v-for="m in chatModels" :key="m.id" :value="m.id">
                {{ m.modelName }}
              </SelectOption>
            </Select>
          </div>
        </div>

        <div
          v-if="form.visibilityScope === 'SPECIFIED_DEPT_ROLE'"
          class="grid grid-cols-2 gap-3"
        >
          <Select
            v-model:value="form.visibilityDeptIds"
            aria-label="可见部门"
            mode="multiple"
            placeholder="选择可见部门"
          >
            <SelectOption v-for="d in deptOptions" :key="d.id" :value="d.id">
              {{ d.label }}
            </SelectOption>
          </Select>
          <Select
            v-model:value="form.visibilityRoleIds"
            aria-label="可见角色"
            mode="multiple"
            placeholder="选择可见角色"
          >
            <SelectOption v-for="r in roleOptions" :key="r.id" :value="r.id">
              {{ r.roleName }}
            </SelectOption>
          </Select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-prompt"
            >
              绑定提示词
            </label>
            <Select
              id="ai-assistant-prompt"
              v-model:value="form.promptCode"
              allow-clear
              placeholder="可选版本化提示词"
            >
              <SelectOption
                v-for="p in prompts"
                :key="p.promptCode"
                :value="p.promptCode"
              >
                {{ p.promptName }} ({{ p.promptCode }})
              </SelectOption>
            </Select>
          </div>
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-assistant-prompt-label"
            >
              提示词通道
            </label>
            <Select
              id="ai-assistant-prompt-label"
              v-model:value="form.promptVersionLabel"
            >
              <SelectOption value="PROD">生产 (PROD)</SelectOption>
              <SelectOption value="CANARY">灰度 (CANARY)</SelectOption>
            </Select>
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-assistant-kbs"
          >
            关联知识库（支持跨维度多库混绑）
          </label>
          <Select
            id="ai-assistant-kbs"
            v-model:value="form.kbIds"
            mode="multiple"
            placeholder="非私有助手将自动禁用私有知识库"
          >
            <SelectOption
              v-for="kb in kbs"
              :key="kb.id"
              :disabled="isNonPrivate && kb.visibilityScope === 'PRIVATE'"
              :value="kb.id"
            >
              {{ kb.kbName }}
              {{ kb.visibilityScope === 'PRIVATE' ? '（私有禁绑）' : '' }}
            </SelectOption>
          </Select>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-assistant-rerank"
          >
            重排模型
          </label>
          <Select
            id="ai-assistant-rerank"
            v-model:value="form.rerankModelId"
            allow-clear
            placeholder="可选 Rerank 精排模型"
          >
            <SelectOption v-for="m in rerankModels" :key="m.id" :value="m.id">
              {{ m.modelName }}
            </SelectOption>
          </Select>
        </div>

        <div class="grid grid-cols-4 gap-2">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-a-topk">topK</label>
            <InputNumber
              id="ai-a-topk"
              v-model:value="form.topK"
              class="w-full"
              :max="50"
              :min="1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-a-topn">
              rerankTopN
            </label>
            <InputNumber
              id="ai-a-topn"
              v-model:value="form.rerankTopN"
              class="w-full"
              :max="50"
              :min="1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-a-temp">温度</label>
            <InputNumber
              id="ai-a-temp"
              v-model:value="form.temperature"
              class="w-full"
              :max="2"
              :min="0"
              :step="0.1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-a-turns">历史轮数</label>
            <InputNumber
              id="ai-a-turns"
              v-model:value="form.historyTurns"
              class="w-full"
              :max="20"
              :min="0"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-a-opening">开场白</label>
          <Input
            id="ai-a-opening"
            v-model:value="form.openingMessage"
            placeholder="进入新会话时展示的欢迎语"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-a-suggest">
            推荐追问（每行一条）
          </label>
          <TextArea
            id="ai-a-suggest"
            v-model:value="form.suggestedQuestionsText"
            :rows="3"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-a-override">
            系统提示词覆写（可选）
          </label>
          <TextArea
            id="ai-a-override"
            v-model:value="form.systemPromptOverride"
            placeholder="留空则使用所绑定的版本化提示词"
            :rows="3"
          />
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button
            class="border-border bg-card text-foreground cursor-pointer rounded border px-4 py-1.5 text-sm"
            type="button"
            @click="emit('update:open', false)"
          >
            取消
          </button>
          <button
            class="bg-primary text-primary-foreground cursor-pointer rounded border-0 px-4 py-1.5 text-sm disabled:opacity-60"
            :disabled="saving"
            type="button"
            @click="handleSubmit"
          >
            {{ saving ? '保存中...' : '保存助手' }}
          </button>
        </div>
      </div>
    </Spin>
  </Drawer>
</template>
