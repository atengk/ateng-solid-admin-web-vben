<script lang="ts" setup>
import type { WorkflowPresetVO } from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import {
  Alert,
  Button,
  Input,
  message,
  Select,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  listWorkflowPresetsApi,
  saveDefinitionDraftApi,
} from '../api/workflow';
import {
  extractFormFieldSummaries,
  resolveCategoryLabel,
  WORKFLOW_CATEGORY_OPTIONS,
} from '../workflow-helper';
import WorkflowSvgViewer from './workflow-svg-viewer.vue';

/**
 * 从后端只读示范预设创建流程草稿弹窗（`760px`）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'WorkflowPresetModal' });

const emit = defineEmits<{
  saved: [];
}>();

const loading = ref(false);
const saving = ref(false);
const errorText = ref('');
const presets = ref<WorkflowPresetVO[]>([]);
const selectedPresetKey = ref('');

const formState = reactive({
  category: 'GENERAL',
  name: '',
  processKey: '',
});

const activePreset = computed(
  () =>
    presets.value.find((item) => item.presetKey === selectedPresetKey.value) ??
    null,
);
const fieldCount = computed(
  () => extractFormFieldSummaries(activePreset.value?.formSchema).length,
);

function selectPreset(preset: WorkflowPresetVO): void {
  selectedPresetKey.value = preset.presetKey;
  formState.processKey = preset.suggestedKey;
  formState.name = preset.name;
  formState.category = preset.category || 'GENERAL';
}

async function loadPresets(): Promise<void> {
  loading.value = true;
  errorText.value = '';
  try {
    const list = await listWorkflowPresetsApi();
    presets.value = list;
    if (list[0]) {
      selectPreset(list[0]);
    }
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '加载示范流程预设失败',
    );
  } finally {
    loading.value = false;
  }
}

async function handleSaveDraft(): Promise<void> {
  if (!activePreset.value || saving.value) return;
  const processKey = formState.processKey.trim();
  const name = formState.name.trim();
  if (!processKey || !name) {
    errorText.value = '请填写流程编码与流程名称';
    return;
  }
  saving.value = true;
  errorText.value = '';
  try {
    await saveDefinitionDraftApi({
      category: formState.category,
      fieldPermissions: activePreset.value.fieldPermissions,
      formSchema: activePreset.value.formSchema,
      graph: activePreset.value.graph,
      name,
      policy: activePreset.value.policy,
      processKey,
    });
    message.success(`已从预设创建流程草稿【${name}】`);
    emit('saved');
    await modalApi.close();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '保存预设草稿失败，请确认流程编码未重复',
    );
  } finally {
    saving.value = false;
  }
}

const [Modal, modalApi] = useVbenModal({
  class: 'w-[760px]',
  destroyOnClose: true,
  onClosed: () => {
    presets.value = [];
    selectedPresetKey.value = '';
    errorText.value = '';
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void loadPresets();
    }
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '导入示范流程预设',
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3" data-testid="wf-preset-modal">
      <Alert
        v-if="errorText"
        role="alert"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 5 }" />

      <template v-else-if="presets.length > 0">
        <div class="grid grid-cols-1 gap-2 md:grid-cols-3">
          <button
            v-for="preset in presets"
            :key="preset.presetKey"
            class="border-border hover:border-primary rounded-md border p-3 text-left transition-colors"
            :class="
              selectedPresetKey === preset.presetKey
                ? 'border-primary bg-primary/5'
                : 'bg-card'
            "
            type="button"
            @click="selectPreset(preset)"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="text-foreground text-xs font-semibold">
                {{ preset.name }}
              </span>
              <Tag>
                {{
                  preset.categoryLabel || resolveCategoryLabel(preset.category)
                }}
              </Tag>
            </div>
            <div class="text-muted-foreground mt-1 line-clamp-2 text-[11px]">
              {{ preset.description || preset.suggestedKey }}
            </div>
          </button>
        </div>

        <template v-if="activePreset">
          <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                流程编码 <span class="text-red-500">*</span>
              </label>
              <Input
                v-model:value="formState.processKey"
                class="font-mono"
                :maxlength="64"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                流程名称 <span class="text-red-500">*</span>
              </label>
              <Input v-model:value="formState.name" :maxlength="100" />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                业务分类
              </label>
              <Select
                v-model:value="formState.category"
                class="w-full"
                :options="
                  WORKFLOW_CATEGORY_OPTIONS.map((item) => ({ ...item }))
                "
              />
            </div>
          </div>

          <div class="text-muted-foreground text-xs">
            包含 {{ activePreset.graph.nodes.length }} 个节点、{{
              activePreset.graph.edges.length
            }}
            条连线、{{ fieldCount }} 个表单字段
          </div>

          <WorkflowSvgViewer :graph="activePreset.graph" height="240px" />
        </template>
      </template>

      <div v-else class="text-muted-foreground py-8 text-center text-xs">
        暂无可用的示范预设模板
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button @click="modalApi.close()">取消</Button>
        <Button
          :disabled="!activePreset"
          :loading="saving"
          type="primary"
          @click="handleSaveDraft"
        >
          保存为草稿
        </Button>
      </div>
    </template>
  </Modal>
</template>
