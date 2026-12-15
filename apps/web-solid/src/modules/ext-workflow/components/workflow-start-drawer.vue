<script lang="ts" setup>
import type {
  StarterSelectableNodeVO,
  WorkflowAvailableDefinitionVO,
  WorkflowInstanceVO,
} from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Collapse,
  CollapsePanel,
  Input,
  message,
  Select,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import { startWorkflowInstanceApi } from '../api/workflow';
import {
  filterSelectableUsers,
  formatWorkflowUserLabel,
  useWorkflowRecipients,
} from '../composables/use-workflow-recipients';
import {
  resolveCategoryLabel,
  WORKFLOW_OBSERVATION_BLOCKED_TIP,
} from '../workflow-helper';
import WorkflowSchemaForm from './workflow-schema-form.vue';
import WorkflowSvgViewer from './workflow-svg-viewer.vue';

/**
 * 发起审批申请抽屉（`900px`）：
 * 承载规范表单录入、发起人自选审批人、抄送人设置与只读 SVG 流程图预览。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface WorkflowStartDrawerData {
  definition: WorkflowAvailableDefinitionVO;
}

defineOptions({ name: 'WorkflowStartDrawer' });

const emit = defineEmits<{
  started: [instance: WorkflowInstanceVO];
}>();

const tenantStore = useTenantStore();
const { loadRecipients, recipients } = useWorkflowRecipients();

const definition = ref<null | WorkflowAvailableDefinitionVO>(null);
const schemaFormRef = ref<InstanceType<typeof WorkflowSchemaForm> | null>(null);
const submitting = ref(false);
const errorText = ref('');
const selectedAssignees = ref<Record<string, string | string[]>>({});
const formHeader = reactive({
  businessKey: '',
  ccUserIds: [] as string[],
  comment: '',
  title: '',
});

const allUserOptions = computed(() =>
  recipients.value.users.map((user) => ({
    label: formatWorkflowUserLabel(user),
    value: user.userId,
  })),
);

function getCandidateOptions(node: StarterSelectableNodeVO) {
  return filterSelectableUsers(node, recipients.value.users).map((user) => ({
    label: formatWorkflowUserLabel(user),
    value: user.userId,
  }));
}

function toAssigneeList(raw: string | string[] | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw.filter(Boolean);
  }
  return raw ? [raw] : [];
}

function resetState(def?: WorkflowAvailableDefinitionVO): void {
  definition.value = def ?? null;
  errorText.value = '';
  submitting.value = false;
  formHeader.title = def ? `${def.name}申请` : '';
  formHeader.businessKey = '';
  formHeader.comment = '';
  formHeader.ccUserIds = [];
  const nextSelected: Record<string, string | string[]> = {};
  if (def?.starterSelectableNodes) {
    for (const node of def.starterSelectableNodes) {
      nextSelected[node.nodeId] = node.multiple ? [] : '';
    }
  }
  selectedAssignees.value = nextSelected;
}

async function handleSubmit(): Promise<void> {
  if (!definition.value || submitting.value) {
    return;
  }
  if (tenantStore.isObservingTenant) {
    errorText.value = WORKFLOW_OBSERVATION_BLOCKED_TIP;
    return;
  }
  errorText.value = '';
  const title = formHeader.title.trim();
  if (!title) {
    errorText.value = '请填写申请标题';
    return;
  }

  // 校验发起人自选节点
  const starterSelectedAssignees: Record<string, string[]> = {};
  for (const node of definition.value.starterSelectableNodes ?? []) {
    const list = toAssigneeList(selectedAssignees.value[node.nodeId]);
    if (list.length === 0) {
      errorText.value = `请为自选审批节点【${node.nodeName}】选择审批人`;
      return;
    }
    starterSelectedAssignees[node.nodeId] = list;
  }

  const formCheck = schemaFormRef.value
    ? await schemaFormRef.value.validate()
    : { submittableValues: {}, valid: true, values: {} };
  if (!formCheck.valid) {
    errorText.value = '请完善申请表单中的必填项后重试';
    return;
  }

  submitting.value = true;
  drawerApi.setState({ confirmLoading: true, submitting: true });
  try {
    const instance = await startWorkflowInstanceApi({
      businessKey: formHeader.businessKey.trim() || undefined,
      ccUserIds:
        formHeader.ccUserIds.length > 0 ? formHeader.ccUserIds : undefined,
      comment: formHeader.comment.trim() || undefined,
      formData: formCheck.submittableValues,
      processKey: definition.value.processKey,
      starterSelectedAssignees:
        Object.keys(starterSelectedAssignees).length > 0
          ? starterSelectedAssignees
          : undefined,
      title,
      versionNo: definition.value.versionNo,
    });
    message.success(`已发起申请【${instance.title}】`);
    emit('started', instance);
    await drawerApi.close();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '发起审批失败，请检查表单内容及审批人配置',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ confirmLoading: false, submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<WorkflowStartDrawerData>({
  class: 'w-[900px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const payload = drawerApi.getData();
    resetState(payload?.definition);
    void loadRecipients();
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '发起审批申请',
});
</script>

<template>
  <Drawer>
    <div
      v-if="definition"
      class="flex flex-col gap-4"
      data-testid="wf-start-drawer"
    >
      <div
        class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-foreground text-sm font-semibold">
            {{ definition.name }}
          </span>
          <span class="text-muted-foreground font-mono">
            {{ definition.processKey }} · v{{ definition.versionNo }}
          </span>
        </div>
        <span class="text-muted-foreground">
          分类：{{
            definition.categoryLabel ||
            resolveCategoryLabel(definition.category)
          }}
        </span>
      </div>

      <Alert
        v-if="tenantStore.isObservingTenant"
        show-icon
        :title="WORKFLOW_OBSERVATION_BLOCKED_TIP"
        type="warning"
        variant="outlined"
      />

      <Alert
        v-if="errorText"
        aria-live="polite"
        role="alert"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            申请标题 <span class="text-red-500">*</span>
          </label>
          <Input
            v-model:value="formHeader.title"
            data-testid="wf-start-title-input"
            :maxlength="120"
            placeholder="请输入清晰易辨识的申请标题"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            业务键（可选）
          </label>
          <Input
            v-model:value="formHeader.businessKey"
            class="font-mono"
            :maxlength="100"
            placeholder="例如：ORD-20261215-001"
          />
        </div>
      </div>

      <div class="border-border rounded-md border p-4">
        <div class="text-foreground mb-3 text-xs font-semibold">申请表单</div>
        <WorkflowSchemaForm
          ref="schemaFormRef"
          :field-permissions="definition.startFieldPermissions"
          :readonly="tenantStore.isObservingTenant"
          :recipients="recipients"
          :schema="definition.formSchema"
        />
      </div>

      <div
        v-if="definition.starterSelectableNodes.length > 0"
        class="border-border flex flex-col gap-3 rounded-md border p-4"
      >
        <div class="text-foreground text-xs font-semibold">
          自选审批人 <span class="text-red-500">*</span>
        </div>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div
            v-for="node in definition.starterSelectableNodes"
            :key="node.nodeId"
            class="flex flex-col gap-1"
          >
            <label class="text-foreground text-xs">
              {{ node.nodeName }}
              <span class="text-muted-foreground ml-1">
                ({{ node.multiple ? '可多选' : '单选' }})
              </span>
            </label>
            <Select
              v-model:value="selectedAssignees[node.nodeId]"
              allow-clear
              class="w-full"
              :mode="node.multiple ? 'multiple' : undefined"
              option-filter-prop="label"
              :options="getCandidateOptions(node)"
              placeholder="请选择审批人"
              show-search
            />
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            抄送人（可选）
          </label>
          <Select
            v-model:value="formHeader.ccUserIds"
            allow-clear
            class="w-full"
            mode="multiple"
            option-filter-prop="label"
            :options="allUserOptions"
            placeholder="选择需知会的人员"
            show-search
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            发起说明（可选）
          </label>
          <TextArea
            v-model:value="formHeader.comment"
            :maxlength="300"
            placeholder="补充背景说明或紧急程度"
            :rows="2"
          />
        </div>
      </div>

      <Collapse :default-active-key="[]" ghost>
        <CollapsePanel key="graph" header="查看审批流程图预览">
          <WorkflowSvgViewer :graph="definition.graph" height="280px" />
        </CollapsePanel>
      </Collapse>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button @click="drawerApi.close()">取消</Button>
        <Button
          data-testid="wf-start-submit-btn"
          :disabled="tenantStore.isObservingTenant"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          提交申请
        </Button>
      </div>
    </template>
  </Drawer>
</template>
