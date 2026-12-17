<script lang="ts" setup>
import type {
  AiKbCreateRequest,
  AiKbRetrievalMode,
  AiKbSplitterType,
  AiKbUpdateRequest,
  AiModelOptionVO,
  AiVisibilityScope,
} from '../api/types';

import type { DeptTreeVO, RoleOptionVO } from '#/api';

import { reactive, ref, watch } from 'vue';

import {
  Input,
  InputNumber,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Select,
  SelectOption,
  Spin,
  TextArea,
} from 'antdv-next';

import { getDeptOptionsApi, getRoleOptionsApi } from '#/api';

import {
  AI_KB_SPLITTER_OPTIONS,
  AI_VISIBILITY_SCOPE_OPTIONS,
  resolveAiErrorMessage,
} from '../ai-helper';
import {
  createAiKbApi,
  getAiKbDetailApi,
  getAiModelOptionsApi,
  updateAiKbApi,
} from '../api/ai';

/**
 * 知识库新建与常规属性编辑弹窗：
 * 编辑态不直改嵌入模型或检索模式（需经独立异步重建弹窗完成原子换模）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiKbFormModal' });

const props = defineProps<{
  kbId?: string;
  mode: 'create' | 'edit';
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const saving = ref(false);
const embeddingModels = ref<AiModelOptionVO[]>([]);
const deptOptions = ref<Array<{ id: string; label: string }>>([]);
const roleOptions = ref<RoleOptionVO[]>([]);

const form = reactive<{
  chunkOverlap: number;
  chunkSize: number;
  description: string;
  embeddingModelId?: string;
  kbCode: string;
  kbName: string;
  retrievalMode: AiKbRetrievalMode;
  splitterType: AiKbSplitterType;
  visibilityDeptIds: string[];
  visibilityRoleIds: string[];
  visibilityScope: AiVisibilityScope;
}>({
  chunkOverlap: 100,
  chunkSize: 600,
  description: '',
  embeddingModelId: undefined,
  kbCode: '',
  kbName: '',
  retrievalMode: 'HYBRID',
  splitterType: 'RECURSIVE',
  visibilityDeptIds: [],
  visibilityRoleIds: [],
  visibilityScope: 'ALL_TENANT',
});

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
  form.kbCode = '';
  form.kbName = '';
  form.description = '';
  form.retrievalMode = 'HYBRID';
  form.embeddingModelId = undefined;
  form.splitterType = 'RECURSIVE';
  form.chunkSize = 600;
  form.chunkOverlap = 100;
  form.visibilityScope = 'ALL_TENANT';
  form.visibilityDeptIds = [];
  form.visibilityRoleIds = [];
}

async function hydrate(): Promise<void> {
  resetForm();
  loading.value = true;
  try {
    const [models, depts, roles] = await Promise.all([
      getAiModelOptionsApi('EMBEDDING').catch(() => [] as AiModelOptionVO[]),
      getDeptOptionsApi().catch(() => [] as DeptTreeVO[]),
      getRoleOptionsApi().catch(() => [] as RoleOptionVO[]),
    ]);
    embeddingModels.value = models;
    deptOptions.value = flattenDepts(depts);
    roleOptions.value = roles;

    if (props.mode === 'edit' && props.kbId) {
      const detail = await getAiKbDetailApi(props.kbId);
      form.kbCode = detail.kbCode;
      form.kbName = detail.kbName;
      form.description = detail.description ?? '';
      form.retrievalMode = detail.retrievalMode;
      form.embeddingModelId = detail.embeddingModelId ?? undefined;
      form.splitterType = detail.splitterType;
      form.chunkSize = detail.chunkSize;
      form.chunkOverlap = detail.chunkOverlap;
      form.visibilityScope = detail.visibilityScope;
      form.visibilityDeptIds = [...(detail.visibilityDeptIds ?? [])];
      form.visibilityRoleIds = [...(detail.visibilityRoleIds ?? [])];
    } else if (models[0]) {
      form.embeddingModelId = models[0].id;
    }
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载知识库表单数据失败'));
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (!form.kbName.trim()) {
    message.warning('请输入知识库名称');
    return;
  }
  if (props.mode === 'create') {
    if (!form.kbCode.trim()) {
      message.warning('请输入租户内唯一知识库编码');
      return;
    }
    if (form.retrievalMode === 'HYBRID' && !form.embeddingModelId) {
      message.warning('混合检索模式必须绑定一个启用中的嵌入模型');
      return;
    }
  }
  saving.value = true;
  try {
    if (props.mode === 'create') {
      const payload: AiKbCreateRequest = {
        chunkOverlap: form.chunkOverlap,
        chunkSize: form.chunkSize,
        description: form.description.trim() || undefined,
        embeddingModelId:
          form.retrievalMode === 'HYBRID'
            ? (form.embeddingModelId ?? null)
            : null,
        kbCode: form.kbCode.trim(),
        kbName: form.kbName.trim(),
        retrievalMode: form.retrievalMode,
        splitterType: form.splitterType,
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
      await createAiKbApi(payload);
      message.success('知识库创建成功');
    } else if (props.kbId) {
      const payload: AiKbUpdateRequest = {
        chunkOverlap: form.chunkOverlap,
        chunkSize: form.chunkSize,
        description: form.description.trim() || undefined,
        kbName: form.kbName.trim(),
        splitterType: form.splitterType,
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
      await updateAiKbApi(props.kbId, payload);
      message.success('知识库已更新');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存知识库失败'));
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
  <Modal
    :confirm-loading="saving"
    :open="open"
    :title="mode === 'create' ? '新建知识库' : '编辑知识库'"
    :width="560"
    @cancel="emit('update:open', false)"
    @ok="handleSubmit"
  >
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3 py-2">
        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium" for="ai-kb-code">
              知识库编码
            </label>
            <Input
              id="ai-kb-code"
              v-model:value="form.kbCode"
              :disabled="mode === 'edit'"
              placeholder="如 hr_policy"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium" for="ai-kb-name">
              知识库名称
            </label>
            <Input
              id="ai-kb-name"
              v-model:value="form.kbName"
              placeholder="如 人力资源制度库"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">检索模式</span>
          <RadioGroup
            v-model:value="form.retrievalMode"
            :disabled="mode === 'edit'"
          >
            <RadioButton value="HYBRID">混合检索 (向量 + BM25)</RadioButton>
            <RadioButton value="BM25_ONLY">纯关键词 (BM25)</RadioButton>
          </RadioGroup>
        </div>

        <div v-if="form.retrievalMode === 'HYBRID'" class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-kb-embedding"
          >
            嵌入模型
          </label>
          <Select
            id="ai-kb-embedding"
            v-model:value="form.embeddingModelId"
            :disabled="mode === 'edit'"
            placeholder="请选择嵌入模型"
          >
            <SelectOption
              v-for="m in embeddingModels"
              :key="m.id"
              :value="m.id"
            >
              {{ m.modelName }} ({{ m.embeddingDimension || '-' }} 维)
            </SelectOption>
          </Select>
        </div>

        <div class="grid grid-cols-3 gap-3">
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-kb-splitter"
            >
              分块策略
            </label>
            <Select id="ai-kb-splitter" v-model:value="form.splitterType">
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
              for="ai-kb-chunk-size"
            >
              切片大小
            </label>
            <InputNumber
              id="ai-kb-chunk-size"
              v-model:value="form.chunkSize"
              class="w-full"
              :max="4000"
              :min="100"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-kb-chunk-overlap"
            >
              重叠字符
            </label>
            <InputNumber
              id="ai-kb-chunk-overlap"
              v-model:value="form.chunkOverlap"
              class="w-full"
              :max="1000"
              :min="0"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="ai-kb-visibility"
          >
            可见范围
          </label>
          <Select id="ai-kb-visibility" v-model:value="form.visibilityScope">
            <SelectOption
              v-for="opt in AI_VISIBILITY_SCOPE_OPTIONS"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </SelectOption>
          </Select>
        </div>

        <div
          v-if="form.visibilityScope === 'SPECIFIED_DEPT_ROLE'"
          class="grid grid-cols-2 gap-3"
        >
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-kb-depts"
            >
              可见部门
            </label>
            <Select
              id="ai-kb-depts"
              v-model:value="form.visibilityDeptIds"
              mode="multiple"
              placeholder="选择授权部门"
            >
              <SelectOption v-for="d in deptOptions" :key="d.id" :value="d.id">
                {{ d.label }}
              </SelectOption>
            </Select>
          </div>
          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="ai-kb-roles"
            >
              可见角色
            </label>
            <Select
              id="ai-kb-roles"
              v-model:value="form.visibilityRoleIds"
              mode="multiple"
              placeholder="选择授权角色"
            >
              <SelectOption v-for="r in roleOptions" :key="r.id" :value="r.id">
                {{ r.roleName }}
              </SelectOption>
            </Select>
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium" for="ai-kb-desc">
            描述备注
          </label>
          <TextArea
            id="ai-kb-desc"
            v-model:value="form.description"
            placeholder="说明知识库适用范围与内容维护规则"
            :rows="2"
          />
        </div>
      </div>
    </Spin>
  </Modal>
</template>
