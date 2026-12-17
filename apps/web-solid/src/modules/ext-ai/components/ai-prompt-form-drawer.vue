<script lang="ts" setup>
import type { AiPromptLabel, AiPromptVersionVO } from '../api/types';

import { computed, reactive, ref, watch } from 'vue';

import {
  Drawer,
  Input,
  message,
  Select,
  SelectOption,
  Switch,
  TextArea,
} from 'antdv-next';

import { useAuthStore, useTenantStore } from '#/store';

import {
  AI_PROMPT_LABEL_OPTIONS,
  isPlatformNonObserving,
  resolveAiErrorMessage,
} from '../ai-helper';
import { createAiPromptApi, updateAiPromptApi } from '../api/ai';

/**
 * 版本化提示词新建版本与编辑抽屉：
 * 平台共享模板仅平台租户 `0`（非观察态）可勾选发布。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiPromptFormDrawer' });

const props = defineProps<{
  mode: 'create' | 'edit';
  open: boolean;
  version?: AiPromptVersionVO | null;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const authStore = useAuthStore();
const tenantStore = useTenantStore();
const saving = ref(false);

const canShare = computed(() =>
  isPlatformNonObserving(
    authStore.profile?.tenantId ?? '',
    tenantStore.activeTenantId,
  ),
);

const form = reactive<{
  category: string;
  content: string;
  label: AiPromptLabel;
  platformShared: boolean;
  promptCode: string;
  promptName: string;
  remark: string;
}>({
  category: '',
  content: '',
  label: 'DRAFT',
  platformShared: false,
  promptCode: '',
  promptName: '',
  remark: '',
});

async function handleSubmit(): Promise<void> {
  if (!form.promptName.trim() || !form.content.trim()) {
    message.warning('请填写提示词名称与模板正文');
    return;
  }
  if (props.mode === 'create' && !form.promptCode.trim()) {
    message.warning('请填写提示词编码');
    return;
  }
  saving.value = true;
  try {
    if (props.mode === 'create') {
      await createAiPromptApi({
        category: form.category.trim() || undefined,
        content: form.content,
        label: form.label,
        platformShared: canShare.value ? form.platformShared : false,
        promptCode: form.promptCode.trim(),
        promptName: form.promptName.trim(),
        remark: form.remark.trim() || undefined,
      });
      message.success('已创建提示词版本');
    } else if (props.version) {
      await updateAiPromptApi(props.version.id, {
        category: form.category.trim() || undefined,
        content: form.content,
        promptName: form.promptName.trim(),
        remark: form.remark.trim() || undefined,
      });
      message.success('已更新提示词版本');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存提示词失败'));
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.open,
  (opened) => {
    if (!opened) {
      return;
    }
    if (props.mode === 'edit' && props.version) {
      form.promptCode = props.version.promptCode;
      form.promptName = props.version.promptName;
      form.category = props.version.category ?? '';
      form.label = props.version.label;
      form.content = props.version.content;
      form.platformShared = props.version.platformShared;
      form.remark = props.version.remark ?? '';
    } else {
      form.promptCode = '';
      form.promptName = '';
      form.category = '';
      form.label = 'DRAFT';
      form.content = '';
      form.platformShared = false;
      form.remark = '';
    }
  },
);
</script>

<template>
  <Drawer
    :open="open"
    :title="mode === 'create' ? '新建 / 追加提示词版本' : '编辑提示词版本'"
    :width="580"
    @close="emit('update:open', false)"
  >
    <div class="flex flex-col gap-3">
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-prompt-code">
            提示词编码
          </label>
          <Input
            id="ai-prompt-code"
            v-model:value="form.promptCode"
            :disabled="mode === 'edit'"
            placeholder="如 rag_answer_tpl"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-prompt-name">
            提示词名称
          </label>
          <Input
            id="ai-prompt-name"
            v-model:value="form.promptName"
            placeholder="如 知识问答标准模板"
          />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-prompt-cat">分类</label>
          <Input
            id="ai-prompt-cat"
            v-model:value="form.category"
            placeholder="如 客服 / 知识库"
          />
        </div>
        <div v-if="mode === 'create'" class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-prompt-label">
            初始标签
          </label>
          <Select id="ai-prompt-label" v-model:value="form.label">
            <SelectOption
              v-for="opt in AI_PROMPT_LABEL_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </SelectOption>
          </Select>
        </div>
      </div>

      <div
        v-if="mode === 'create' && canShare"
        class="flex items-center gap-2 text-xs"
      >
        <Switch v-model:checked="form.platformShared" size="small" />
        <span>设为平台只读共享模板（对所有租户可见）</span>
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium" for="ai-prompt-content">
          模板正文
        </label>
        <TextArea
          id="ai-prompt-content"
          v-model:value="form.content"
          placeholder="支持 {{variable}} 占位符"
          :rows="10"
        />
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium" for="ai-prompt-remark">
          变更备注
        </label>
        <Input
          id="ai-prompt-remark"
          v-model:value="form.remark"
          placeholder="记录本版本调整意图"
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
          {{ saving ? '保存中...' : '保存版本' }}
        </button>
      </div>
    </div>
  </Drawer>
</template>
