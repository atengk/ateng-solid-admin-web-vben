<script lang="ts" setup>
import type {
  AiModelCreateRequest,
  AiModelType,
  AiModelUpdateRequest,
  AiProviderCode,
  AiRerankProtocol,
} from '../api/types';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Drawer,
  Input,
  InputNumber,
  InputPassword,
  message,
  Select,
  SelectOption,
  Spin,
  Switch,
  TextArea,
} from 'antdv-next';

import { useAuthStore, useTenantStore } from '#/store';

import {
  AI_MODEL_TYPE_OPTIONS,
  AI_PROVIDER_CODE_OPTIONS,
  AI_RERANK_PROTOCOL_OPTIONS,
  isMaskedApiKeySentinel,
  isPlatformNonObserving,
  resolveAiErrorMessage,
} from '../ai-helper';
import {
  createAiModelApi,
  getAiModelDetailApi,
  updateAiModelApi,
} from '../api/ai';

/**
 * AI 模型新建与编辑抽屉：
 * 严格遵循只写不回显掩码安全契约（编辑态 `apiKey` 留空或与掩码哨兵一致时不回传，保留服务端密文）；
 * 依据模型类型动态显隐维度（`EMBEDDING`）与重排协议（`RERANK`）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiModelFormDrawer' });

const props = defineProps<{
  mode: 'create' | 'edit';
  modelId?: string;
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const authStore = useAuthStore();
const tenantStore = useTenantStore();
const loading = ref(false);
const saving = ref(false);
const existingApiKeyMasked = ref('');

const canShare = computed(() =>
  isPlatformNonObserving(
    authStore.profile?.tenantId ?? '',
    tenantStore.activeTenantId,
  ),
);

const form = reactive<{
  apiKey: string;
  baseUrl: string;
  embeddingDimension: number | undefined;
  inputPricePerMillion: number;
  maxContextTokens: number;
  modelCode: string;
  modelIdentifier: string;
  modelName: string;
  modelType: AiModelType;
  outputPricePerMillion: number;
  platformShared: boolean;
  providerCode: AiProviderCode;
  remark: string;
  rerankProtocol: AiRerankProtocol;
  supportsReasoning: boolean;
  timeoutSeconds: number;
}>({
  apiKey: '',
  baseUrl: '',
  embeddingDimension: 1536,
  inputPricePerMillion: 0,
  maxContextTokens: 8192,
  modelCode: '',
  modelIdentifier: '',
  modelName: '',
  modelType: 'CHAT',
  outputPricePerMillion: 0,
  platformShared: false,
  providerCode: 'OPENAI_COMPATIBLE',
  remark: '',
  rerankProtocol: 'AUTO',
  supportsReasoning: false,
  timeoutSeconds: 60,
});

function resetForm(): void {
  existingApiKeyMasked.value = '';
  form.modelCode = '';
  form.modelName = '';
  form.modelType = 'CHAT';
  form.providerCode = 'OPENAI_COMPATIBLE';
  form.baseUrl = '';
  form.modelIdentifier = '';
  form.apiKey = '';
  form.embeddingDimension = 1536;
  form.rerankProtocol = 'AUTO';
  form.maxContextTokens = 8192;
  form.supportsReasoning = false;
  form.inputPricePerMillion = 0;
  form.outputPricePerMillion = 0;
  form.timeoutSeconds = 60;
  form.platformShared = false;
  form.remark = '';
}

async function hydrate(): Promise<void> {
  resetForm();
  if (props.mode !== 'edit' || !props.modelId) {
    return;
  }
  loading.value = true;
  try {
    const detail = await getAiModelDetailApi(props.modelId);
    existingApiKeyMasked.value = detail.apiKeyMasked ?? '';
    form.modelCode = detail.modelCode;
    form.modelName = detail.modelName;
    form.modelType = detail.modelType;
    form.providerCode = detail.providerCode;
    form.baseUrl = detail.baseUrl;
    form.modelIdentifier = detail.modelIdentifier;
    form.apiKey = '';
    form.embeddingDimension = detail.embeddingDimension ?? undefined;
    form.rerankProtocol = detail.rerankProtocol ?? 'AUTO';
    form.maxContextTokens = detail.maxContextTokens;
    form.supportsReasoning = detail.supportsReasoning;
    form.inputPricePerMillion = Number(detail.inputPricePerMillion ?? 0);
    form.outputPricePerMillion = Number(detail.outputPricePerMillion ?? 0);
    form.timeoutSeconds = detail.timeoutSeconds;
    form.platformShared = detail.platformShared;
    form.remark = detail.remark ?? '';
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载模型详情失败'));
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (
    !form.modelName.trim() ||
    !form.baseUrl.trim() ||
    !form.modelIdentifier.trim()
  ) {
    message.warning('请完整填写模型名称、服务地址与上游标识');
    return;
  }
  if (props.mode === 'create') {
    if (!form.modelCode.trim()) {
      message.warning('请填写模型编码');
      return;
    }
    if (!form.apiKey.trim()) {
      message.warning('新建模型必须填写 API Key 凭据');
      return;
    }
  }

  saving.value = true;
  try {
    if (props.mode === 'create') {
      const payload: AiModelCreateRequest = {
        apiKey: form.apiKey.trim(),
        baseUrl: form.baseUrl.trim(),
        embeddingDimension:
          form.modelType === 'EMBEDDING'
            ? (form.embeddingDimension ?? null)
            : null,
        inputPricePerMillion: form.inputPricePerMillion,
        maxContextTokens: form.maxContextTokens,
        modelCode: form.modelCode.trim(),
        modelIdentifier: form.modelIdentifier.trim(),
        modelName: form.modelName.trim(),
        modelType: form.modelType,
        outputPricePerMillion: form.outputPricePerMillion,
        platformShared: canShare.value ? form.platformShared : false,
        providerCode: form.providerCode,
        remark: form.remark.trim() || undefined,
        rerankProtocol:
          form.modelType === 'RERANK' ? form.rerankProtocol : null,
        supportsReasoning:
          form.modelType === 'CHAT' ? form.supportsReasoning : false,
        timeoutSeconds: form.timeoutSeconds,
      };
      await createAiModelApi(payload);
      message.success('模型已加密保存');
    } else if (props.modelId) {
      const payload: AiModelUpdateRequest = {
        baseUrl: form.baseUrl.trim(),
        embeddingDimension:
          form.modelType === 'EMBEDDING'
            ? (form.embeddingDimension ?? null)
            : null,
        inputPricePerMillion: form.inputPricePerMillion,
        maxContextTokens: form.maxContextTokens,
        modelIdentifier: form.modelIdentifier.trim(),
        modelName: form.modelName.trim(),
        outputPricePerMillion: form.outputPricePerMillion,
        platformShared: canShare.value ? form.platformShared : undefined,
        providerCode: form.providerCode,
        remark: form.remark.trim() || undefined,
        rerankProtocol:
          form.modelType === 'RERANK' ? form.rerankProtocol : null,
        supportsReasoning:
          form.modelType === 'CHAT' ? form.supportsReasoning : false,
        timeoutSeconds: form.timeoutSeconds,
      };
      // 只写掩码安全守卫：留空或未修改掩码哨兵时严禁回传 apiKey
      if (!isMaskedApiKeySentinel(form.apiKey, existingApiKeyMasked.value)) {
        payload.apiKey = form.apiKey.trim();
      }
      await updateAiModelApi(props.modelId, payload);
      message.success('模型配置已更新');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存模型配置失败'));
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
    :title="mode === 'create' ? '新建 AI 模型' : '编辑 AI 模型'"
    :width="560"
    @close="emit('update:open', false)"
  >
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3" data-testid="ai-model-drawer">
        <Alert
          v-if="mode === 'edit'"
          :message="`当前已存凭据掩码：${existingApiKeyMasked || '已加密存储'}。留空将保留原密文不变，输入新值才会覆盖。`"
          show-icon
          type="info"
        />

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-code">
              模型编码
            </label>
            <Input
              id="ai-model-code"
              v-model:value="form.modelCode"
              :disabled="mode === 'edit'"
              placeholder="如 gpt_4o_mini"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-name">
              模型名称
            </label>
            <Input
              id="ai-model-name"
              v-model:value="form.modelName"
              placeholder="如 通用对话模型"
            />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-type">
              模型类型
            </label>
            <Select
              id="ai-model-type"
              v-model:value="form.modelType"
              :disabled="mode === 'edit'"
            >
              <SelectOption
                v-for="opt in AI_MODEL_TYPE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectOption>
            </Select>
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-provider">
              厂商协议
            </label>
            <Select id="ai-model-provider" v-model:value="form.providerCode">
              <SelectOption
                v-for="opt in AI_PROVIDER_CODE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectOption>
            </Select>
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-url">
            服务地址 (Base URL)
          </label>
          <Input
            id="ai-model-url"
            v-model:value="form.baseUrl"
            placeholder="https://api.openai.com/v1"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-ident">
            上游模型标识
          </label>
          <Input
            id="ai-model-ident"
            v-model:value="form.modelIdentifier"
            placeholder="如 gpt-4o-mini / text-embedding-v3"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-api-key">
            API Key（只写加密存储，绝不明文回显）
          </label>
          <InputPassword
            id="ai-model-api-key"
            v-model:value="form.apiKey"
            autocomplete="new-password"
            data-testid="ai-model-api-key-input"
            :placeholder="
              mode === 'edit'
                ? '留空保留原密文；填写新密钥将覆盖'
                : '请输入上游 API Key'
            "
          />
        </div>

        <div v-if="form.modelType === 'EMBEDDING'" class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-dim">向量维度</label>
          <InputNumber
            id="ai-model-dim"
            v-model:value="form.embeddingDimension"
            class="w-full"
            :max="8192"
            :min="1"
          />
        </div>

        <div v-if="form.modelType === 'RERANK'" class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-rerank">
            重排协议
          </label>
          <Select id="ai-model-rerank" v-model:value="form.rerankProtocol">
            <SelectOption
              v-for="opt in AI_RERANK_PROTOCOL_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </SelectOption>
          </Select>
        </div>

        <div
          v-if="form.modelType === 'CHAT'"
          class="flex items-center gap-2 text-xs"
        >
          <Switch v-model:checked="form.supportsReasoning" size="small" />
          <span>支持思考链输出（`delta.reasoning_content`）</span>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-in-price">
              输入单价/百万
            </label>
            <InputNumber
              id="ai-model-in-price"
              v-model:value="form.inputPricePerMillion"
              class="w-full"
              :min="0"
              :step="0.1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-out-price">
              输出单价/百万
            </label>
            <InputNumber
              id="ai-model-out-price"
              v-model:value="form.outputPricePerMillion"
              class="w-full"
              :min="0"
              :step="0.1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-model-timeout">
              超时(秒)
            </label>
            <InputNumber
              id="ai-model-timeout"
              v-model:value="form.timeoutSeconds"
              class="w-full"
              :max="300"
              :min="5"
            />
          </div>
        </div>

        <div v-if="canShare" class="flex items-center gap-2 text-xs">
          <Switch v-model:checked="form.platformShared" size="small" />
          <span>设为平台只读共享模型（对全部租户开放调用）</span>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-model-remark">备注</label>
          <TextArea
            id="ai-model-remark"
            v-model:value="form.remark"
            :rows="2"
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
            {{ saving ? '保存中...' : '保存模型' }}
          </button>
        </div>
      </div>
    </Spin>
  </Drawer>
</template>
