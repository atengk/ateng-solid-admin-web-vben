<script lang="ts" setup>
import type {
  AiKbPageItemVO,
  AiKbRetrievalMode,
  AiKbSplitterType,
  AiModelOptionVO,
} from '../api/types';

import { reactive, ref, watch } from 'vue';

import {
  Alert,
  InputNumber,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Select,
  SelectOption,
} from 'antdv-next';

import { AI_KB_SPLITTER_OPTIONS, resolveAiErrorMessage } from '../ai-helper';
import { getAiModelOptionsApi, rebuildAiKbApi } from '../api/ai';

/**
 * 知识库更换嵌入模型与异步重建索引确认弹窗：
 * 后台按新 `index_version` 原子重切片与重算向量，期间旧版本检索无断档。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiKbRebuildModal' });

const props = defineProps<{
  kb: AiKbPageItemVO | null;
  open: boolean;
}>();

const emit = defineEmits<{
  rebuilding: [];
  'update:open': [value: boolean];
}>();

const submitting = ref(false);
const embeddingModels = ref<AiModelOptionVO[]>([]);

const form = reactive<{
  chunkOverlap: number;
  chunkSize: number;
  splitterType: AiKbSplitterType;
  targetEmbeddingModelId?: string;
  targetRetrievalMode: AiKbRetrievalMode;
}>({
  chunkOverlap: 100,
  chunkSize: 600,
  splitterType: 'RECURSIVE',
  targetEmbeddingModelId: undefined,
  targetRetrievalMode: 'HYBRID',
});

async function loadOptions(): Promise<void> {
  try {
    embeddingModels.value = await getAiModelOptionsApi('EMBEDDING');
  } catch {
    embeddingModels.value = [];
  }
}

async function handleConfirm(): Promise<void> {
  if (!props.kb) {
    return;
  }
  if (form.targetRetrievalMode === 'HYBRID' && !form.targetEmbeddingModelId) {
    message.warning('混合检索重建必须指定目标嵌入模型');
    return;
  }
  submitting.value = true;
  try {
    await rebuildAiKbApi(props.kb.id, {
      chunkOverlap: form.chunkOverlap,
      chunkSize: form.chunkSize,
      splitterType: form.splitterType,
      targetEmbeddingModelId:
        form.targetRetrievalMode === 'HYBRID'
          ? (form.targetEmbeddingModelId ?? null)
          : null,
      targetRetrievalMode: form.targetRetrievalMode,
    });
    message.success('已发起异步重建任务，旧版本检索保持在线');
    emit('update:open', false);
    emit('rebuilding');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '发起异步重建失败'));
  } finally {
    submitting.value = false;
  }
}

watch(
  () => props.open,
  (opened) => {
    if (opened && props.kb) {
      form.targetRetrievalMode = props.kb.retrievalMode;
      form.targetEmbeddingModelId = props.kb.embeddingModelId ?? undefined;
      form.splitterType = props.kb.splitterType;
      form.chunkSize = props.kb.chunkSize;
      form.chunkOverlap = props.kb.chunkOverlap;
      void loadOptions();
    }
  },
);
</script>

<template>
  <Modal
    :confirm-loading="submitting"
    ok-text="确认异步重建"
    :open="open"
    :title="kb ? `更换模型并重建索引：${kb.kbName}` : '更换模型并重建索引'"
    :width="500"
    @cancel="emit('update:open', false)"
    @ok="handleConfirm"
  >
    <div class="flex flex-col gap-3 py-2">
      <Alert
        message="重建期间将写入新索引版本，完成后原子切换；在此期间旧版本仍可正常检索，但并发删改文档与切片会被互斥拦截。"
        show-icon
        type="info"
      />
      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">目标检索模式</span>
        <RadioGroup v-model:value="form.targetRetrievalMode">
          <RadioButton value="HYBRID">混合检索</RadioButton>
          <RadioButton value="BM25_ONLY">纯 BM25</RadioButton>
        </RadioGroup>
      </div>
      <div
        v-if="form.targetRetrievalMode === 'HYBRID'"
        class="flex flex-col gap-1"
      >
        <label
          class="text-foreground text-xs font-medium"
          for="ai-kb-rebuild-model"
        >
          目标嵌入模型
        </label>
        <Select
          id="ai-kb-rebuild-model"
          v-model:value="form.targetEmbeddingModelId"
          placeholder="选择目标嵌入模型"
        >
          <SelectOption v-for="m in embeddingModels" :key="m.id" :value="m.id">
            {{ m.modelName }} ({{ m.embeddingDimension || '-' }} 维)
          </SelectOption>
        </Select>
      </div>
      <div class="grid grid-cols-3 gap-3">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-kb-rebuild-splitter"
          >
            分块策略
          </label>
          <Select id="ai-kb-rebuild-splitter" v-model:value="form.splitterType">
            <SelectOption
              v-for="opt in AI_KB_SPLITTER_OPTIONS"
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
            for="ai-kb-rebuild-size"
          >
            切片大小
          </label>
          <InputNumber
            id="ai-kb-rebuild-size"
            v-model:value="form.chunkSize"
            class="w-full"
            :max="4000"
            :min="100"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-kb-rebuild-overlap"
          >
            重叠字符
          </label>
          <InputNumber
            id="ai-kb-rebuild-overlap"
            v-model:value="form.chunkOverlap"
            class="w-full"
            :max="1000"
            :min="0"
          />
        </div>
      </div>
    </div>
  </Modal>
</template>
