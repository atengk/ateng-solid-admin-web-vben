<script lang="ts" setup>
import type {
  WorkflowInstanceDetailVO,
  WorkflowReturnableNodeVO,
  WorkflowTaskDetailVO,
  WorkflowTaskVO,
} from '../api/types';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Modal,
  Select,
  Skeleton,
  TabPane,
  Tabs,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  approveTaskApi,
  ccWorkflowInstanceApi,
  getManageInstanceDetailApi,
  getPersonalInstanceDetailApi,
  getReturnableNodesApi,
  getTaskDetailApi,
  reassignManageTaskApi,
  rejectTaskApi,
  resubmitWorkflowInstanceApi,
  returnTaskApi,
  terminateManageInstanceApi,
  transferTaskApi,
  withdrawWorkflowInstanceApi,
} from '../api/workflow';
import {
  filterSelectableUsers,
  formatWorkflowUserLabel,
  useWorkflowRecipients,
} from '../composables/use-workflow-recipients';
import {
  resolveInstanceStatusMeta,
  resolveSignTypeLabel,
  resolveTaskStatusMeta,
  WORKFLOW_OBSERVATION_BLOCKED_TIP,
  WORKFLOW_PERMS,
} from '../workflow-helper';
import WorkflowHistoryTimeline from './workflow-history-timeline.vue';
import WorkflowSchemaForm from './workflow-schema-form.vue';
import WorkflowSvgViewer from './workflow-svg-viewer.vue';

/**
 * 流程实例与待办办理综合详情抽屉（`1120px`）：
 * 统一承载 `task`（待办办理）、`personal`（个人查看/重提/撤回）与 `monitor`（运维监控/强制改派与终止）三态视角。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface WorkflowInstanceDrawerData {
  instanceId?: string;
  mode: 'monitor' | 'personal' | 'task';
  taskId?: string;
}

defineOptions({ name: 'WorkflowInstanceDrawer' });

const emit = defineEmits<{
  updated: [];
}>();

const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();
const { loadRecipients, recipients } = useWorkflowRecipients();

const mode = ref<'monitor' | 'personal' | 'task'>('personal');
const targetTaskId = ref('');
const targetInstanceId = ref('');
const loading = ref(false);
const acting = ref(false);
const errorText = ref('');
const rightTab = ref<'graph' | 'histories' | 'pending'>('graph');
const comment = ref('');
const ccUserIds = ref<string[]>([]);
const selectedAssignees = ref<Record<string, string | string[]>>({});

const taskDetail = ref<null | WorkflowTaskDetailVO>(null);
const instanceDetail = ref<null | WorkflowInstanceDetailVO>(null);
const schemaFormRef = ref<InstanceType<typeof WorkflowSchemaForm> | null>(null);

// 子弹窗：退回、转办、抄送、强制改派、强制终止
const returnModalOpen = ref(false);
const returnableNodes = ref<WorkflowReturnableNodeVO[]>([]);
const returnTargetNodeId = ref('');
const transferModalOpen = ref(false);
const transferUserId = ref('');
const ccModalOpen = ref(false);
const ccReceiverIds = ref<string[]>([]);
const reassignModalOpen = ref(false);
const reassignTaskTarget = ref<null | WorkflowTaskVO>(null);
const reassignUserId = ref('');
const reassignReason = ref('');
const terminateModalOpen = ref(false);
const terminateReason = ref('');

let loadSeq = 0;

const activeInstance = computed(
  () => taskDetail.value?.instance ?? instanceDetail.value?.instance ?? null,
);
const activeGraph = computed(
  () => taskDetail.value?.graph ?? instanceDetail.value?.graph ?? null,
);
const activeFormSchema = computed(
  () =>
    taskDetail.value?.formSchema ?? instanceDetail.value?.formSchema ?? null,
);
const activeFieldPermissions = computed(() =>
  mode.value === 'task'
    ? (taskDetail.value?.fieldPermissions ?? {})
    : (instanceDetail.value?.effectiveFieldPermissions ?? {}),
);
const activeNodeStatusMap = computed(
  () =>
    taskDetail.value?.nodeStatusMap ??
    instanceDetail.value?.nodeStatusMap ??
    {},
);
const activeHistories = computed(
  () => taskDetail.value?.histories ?? instanceDetail.value?.histories ?? [],
);
const activePendingTasks = computed<WorkflowTaskVO[]>(() => {
  if (mode.value === 'task' && taskDetail.value?.task) {
    return taskDetail.value.task.status === 'PENDING'
      ? [taskDetail.value.task]
      : [];
  }
  return instanceDetail.value?.pendingTasks ?? [];
});

const canWritePersonal = computed(() => !tenantStore.isObservingTenant);
const isTaskActionable = computed(
  () =>
    mode.value === 'task' &&
    canWritePersonal.value &&
    taskDetail.value?.task.status === 'PENDING',
);
const canResubmit = computed(
  () =>
    mode.value === 'personal' &&
    canWritePersonal.value &&
    Boolean(instanceDetail.value?.canResubmit),
);
const canWithdraw = computed(
  () =>
    mode.value === 'personal' &&
    canWritePersonal.value &&
    Boolean(instanceDetail.value?.canWithdraw),
);
const canIntervene = computed(
  () =>
    mode.value === 'monitor' &&
    hasAccessByCodes([WORKFLOW_PERMS.INTERVENE]) &&
    Boolean(instanceDetail.value?.canIntervene),
);
const isFormReadonly = computed(() => {
  if (isTaskActionable.value) {
    return false;
  }
  return !canResubmit.value;
});

const statusMeta = computed(() =>
  resolveInstanceStatusMeta(activeInstance.value?.status),
);

const userOptions = computed(() =>
  recipients.value.users.map((user) => ({
    label: formatWorkflowUserLabel(user),
    value: user.userId,
  })),
);

const returnNodeOptions = computed(() =>
  returnableNodes.value.map((node) => ({
    label: `${node.nodeName} (${node.nodeId})`,
    value: node.nodeId,
  })),
);

function toAssigneeList(raw: string | string[] | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw.filter(Boolean);
  }
  return raw ? [raw] : [];
}

function resetState(): void {
  loadSeq += 1;
  taskDetail.value = null;
  instanceDetail.value = null;
  errorText.value = '';
  comment.value = '';
  ccUserIds.value = [];
  rightTab.value = 'graph';
  returnModalOpen.value = false;
  transferModalOpen.value = false;
  ccModalOpen.value = false;
  reassignModalOpen.value = false;
  terminateModalOpen.value = false;
  reassignTaskTarget.value = null;
  reassignUserId.value = '';
  reassignReason.value = '';
  terminateReason.value = '';
  selectedAssignees.value = {};
}

async function fetchDetail(): Promise<void> {
  loadSeq += 1;
  const currentSeq = loadSeq;
  loading.value = true;
  errorText.value = '';
  try {
    if (mode.value === 'task') {
      const res = await getTaskDetailApi(targetTaskId.value);
      if (currentSeq !== loadSeq) return;
      taskDetail.value = res;
      instanceDetail.value = null;
    } else if (mode.value === 'monitor') {
      const res = await getManageInstanceDetailApi(targetInstanceId.value);
      if (currentSeq !== loadSeq) return;
      instanceDetail.value = res;
      taskDetail.value = null;
    } else {
      const res = await getPersonalInstanceDetailApi(targetInstanceId.value);
      if (currentSeq !== loadSeq) return;
      instanceDetail.value = res;
      taskDetail.value = null;
      const nextSelected: Record<string, string | string[]> = {};
      for (const node of res.starterSelectableNodes ?? []) {
        nextSelected[node.nodeId] = node.multiple ? [] : '';
      }
      selectedAssignees.value = nextSelected;
    }
  } catch (error) {
    if (currentSeq !== loadSeq) return;
    errorText.value = resolveContextualErrorMessage(
      error,
      '加载流程详情失败，请确认当前租户视角及访问权限',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleApprove(): Promise<void> {
  if (!taskDetail.value || acting.value) return;
  acting.value = true;
  try {
    const check = schemaFormRef.value
      ? await schemaFormRef.value.validate()
      : { submittableValues: {}, valid: true, values: {} };
    if (!check.valid) {
      errorText.value = '请先补全当前节点可编辑必填字段';
      return;
    }
    await approveTaskApi(taskDetail.value.task.id, {
      ccUserIds: ccUserIds.value.length > 0 ? ccUserIds.value : undefined,
      comment: comment.value.trim() || undefined,
      formData:
        Object.keys(check.submittableValues).length > 0
          ? check.submittableValues
          : undefined,
    });
    message.success('已同意该审批任务');
    emit('updated');
    await drawerApi.close();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(error, '同意审批失败');
  } finally {
    acting.value = false;
  }
}

function handleReject(): void {
  const currentTaskId = taskDetail.value?.task.id;
  if (!currentTaskId) return;
  Modal.confirm({
    cancelText: '取消',
    content: '确认驳回并结束该流程实例吗？驳回后流程将进入终态。',
    okButtonProps: { danger: true },
    okText: '确认驳回',
    onOk: async () => {
      acting.value = true;
      try {
        await rejectTaskApi(currentTaskId, {
          ccUserIds: ccUserIds.value.length > 0 ? ccUserIds.value : undefined,
          comment: comment.value.trim() || undefined,
        });
        message.success('已驳回该审批任务');
        emit('updated');
        await drawerApi.close();
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '驳回审批失败'));
      } finally {
        acting.value = false;
      }
    },
    title: '驳回审批确认',
  });
}

async function openReturnModal(): Promise<void> {
  if (!taskDetail.value) return;
  try {
    returnableNodes.value = await getReturnableNodesApi(
      taskDetail.value.task.id,
    );
    if (returnableNodes.value.length === 0) {
      message.warning('当前任务暂无允许退回的前置节点');
      return;
    }
    returnTargetNodeId.value = returnableNodes.value[0]?.nodeId ?? '';
    returnModalOpen.value = true;
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '拉取可退回节点失败'));
  }
}

async function handleConfirmReturn(): Promise<void> {
  if (!taskDetail.value || !returnTargetNodeId.value) {
    message.warning('请选择退回目标节点');
    return;
  }
  acting.value = true;
  try {
    await returnTaskApi(taskDetail.value.task.id, {
      ccUserIds: ccUserIds.value.length > 0 ? ccUserIds.value : undefined,
      comment: comment.value.trim() || undefined,
      targetNodeId: returnTargetNodeId.value,
    });
    returnModalOpen.value = false;
    message.success('已退回至指定节点');
    emit('updated');
    await drawerApi.close();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '退回审批失败'));
  } finally {
    acting.value = false;
  }
}

async function handleConfirmTransfer(): Promise<void> {
  if (!taskDetail.value || !transferUserId.value) {
    message.warning('请选择转办接收人');
    return;
  }
  acting.value = true;
  try {
    await transferTaskApi(taskDetail.value.task.id, {
      ccUserIds: ccUserIds.value.length > 0 ? ccUserIds.value : undefined,
      comment: comment.value.trim() || undefined,
      targetUserId: transferUserId.value,
    });
    transferModalOpen.value = false;
    message.success('已完成任务转办');
    emit('updated');
    await drawerApi.close();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '转办任务失败'));
  } finally {
    acting.value = false;
  }
}

async function handleConfirmCc(): Promise<void> {
  const instId = activeInstance.value?.id;
  if (!instId || ccReceiverIds.value.length === 0) {
    message.warning('请选择至少一名抄送接收人');
    return;
  }
  acting.value = true;
  try {
    await ccWorkflowInstanceApi(instId, {
      comment: comment.value.trim() || undefined,
      receiverIds: ccReceiverIds.value,
      taskId: taskDetail.value?.task.id,
    });
    ccModalOpen.value = false;
    ccReceiverIds.value = [];
    message.success('已发送抄送通知');
    await fetchDetail();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '抄送失败'));
  } finally {
    acting.value = false;
  }
}

async function handleResubmit(): Promise<void> {
  if (!instanceDetail.value || acting.value) return;
  const check = schemaFormRef.value
    ? await schemaFormRef.value.validate()
    : { submittableValues: {}, valid: true, values: {} };
  if (!check.valid) {
    errorText.value = '请完善重提表单中的必填项';
    return;
  }
  const starterSelectedAssignees: Record<string, string[]> = {};
  for (const node of instanceDetail.value.starterSelectableNodes ?? []) {
    const list = toAssigneeList(selectedAssignees.value[node.nodeId]);
    if (list.length > 0) {
      starterSelectedAssignees[node.nodeId] = list;
    }
  }
  acting.value = true;
  try {
    await resubmitWorkflowInstanceApi(instanceDetail.value.instance.id, {
      comment: comment.value.trim() || undefined,
      formData: check.submittableValues,
      starterSelectedAssignees:
        Object.keys(starterSelectedAssignees).length > 0
          ? starterSelectedAssignees
          : undefined,
    });
    message.success('已重新提交申请');
    emit('updated');
    await drawerApi.close();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(error, '重新提交失败');
  } finally {
    acting.value = false;
  }
}

function handleWithdraw(): void {
  const currentInstanceId = instanceDetail.value?.instance.id;
  if (!currentInstanceId) return;
  Modal.confirm({
    cancelText: '取消',
    content: '确认撤回当前在途申请吗？撤回后待办任务将被取消。',
    okButtonProps: { danger: true },
    okText: '确认撤回',
    onOk: async () => {
      acting.value = true;
      try {
        await withdrawWorkflowInstanceApi(currentInstanceId, {
          comment: comment.value.trim() || undefined,
        });
        message.success('已撤回申请');
        emit('updated');
        await drawerApi.close();
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '撤回申请失败'));
      } finally {
        acting.value = false;
      }
    },
    title: '撤回申请确认',
  });
}

function openReassignModal(task: WorkflowTaskVO): void {
  reassignTaskTarget.value = task;
  reassignUserId.value = '';
  reassignReason.value = '';
  reassignModalOpen.value = true;
}

async function handleConfirmReassign(): Promise<void> {
  if (!reassignTaskTarget.value) return;
  if (!reassignUserId.value) {
    message.warning('请选择改派后的目标处理人');
    return;
  }
  const cleanReason = reassignReason.value.trim();
  if (!cleanReason) {
    message.warning('强制改派必须填写干预原因以供审计追溯');
    return;
  }
  acting.value = true;
  try {
    await reassignManageTaskApi(reassignTaskTarget.value.id, {
      reason: cleanReason,
      targetUserId: reassignUserId.value,
    });
    reassignModalOpen.value = false;
    message.success('已强制改派该待办任务');
    emit('updated');
    await fetchDetail();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '强制改派失败'));
  } finally {
    acting.value = false;
  }
}

function openTerminateModal(): void {
  terminateReason.value = '';
  terminateModalOpen.value = true;
}

async function handleConfirmTerminate(): Promise<void> {
  if (!instanceDetail.value) return;
  const cleanReason = terminateReason.value.trim();
  if (!cleanReason) {
    message.warning('强制终止必须填写干预原因以供审计追溯');
    return;
  }
  acting.value = true;
  try {
    await terminateManageInstanceApi(instanceDetail.value.instance.id, {
      reason: cleanReason,
    });
    terminateModalOpen.value = false;
    message.success('已强制终止该流程实例');
    emit('updated');
    await fetchDetail();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '强制终止失败'));
  } finally {
    acting.value = false;
  }
}

const [Drawer, drawerApi] = useVbenDrawer<WorkflowInstanceDrawerData>({
  class: 'w-[1120px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    resetState();
    const data = drawerApi.getData();
    mode.value = data?.mode ?? 'personal';
    targetTaskId.value = data?.taskId ?? '';
    targetInstanceId.value = data?.instanceId ?? '';
    rightTab.value = mode.value === 'monitor' ? 'pending' : 'graph';
    void loadRecipients();
    void fetchDetail();
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '流程实例详情',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="wf-instance-drawer">
      <Alert
        v-if="tenantStore.isObservingTenant && mode !== 'monitor'"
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

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="activeInstance">
        <Descriptions bordered :column="3" size="small">
          <DescriptionsItem label="申请标题" :span="2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-foreground font-semibold">
                {{ activeInstance.title }}
              </span>
              <Tag :color="statusMeta.color">{{ statusMeta.label }}</Tag>
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="流程版本">
            <span class="font-mono text-xs">
              {{ activeInstance.processName || activeInstance.processKey }} ·
              v{{ activeInstance.versionNo }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="发起人">
            {{ activeInstance.starterName || `#${activeInstance.starterId}` }}
          </DescriptionsItem>
          <DescriptionsItem label="业务键">
            <span class="font-mono text-xs">
              {{ activeInstance.businessKey || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="发起时间">
            <span class="text-xs tabular-nums">
              {{ activeInstance.startTime || '--' }}
            </span>
          </DescriptionsItem>
        </Descriptions>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div class="border-border rounded-md border p-4 lg:col-span-6">
            <div class="text-foreground mb-3 text-xs font-semibold">
              申请表单数据
            </div>
            <WorkflowSchemaForm
              ref="schemaFormRef"
              :field-permissions="activeFieldPermissions"
              :model-value="activeInstance.formData"
              :readonly="isFormReadonly"
              :recipients="recipients"
              :schema="activeFormSchema"
            />

            <div
              v-if="
                canResubmit &&
                (instanceDetail?.starterSelectableNodes?.length ?? 0) > 0
              "
              class="border-border mt-4 flex flex-col gap-2 border-t pt-3"
            >
              <div class="text-foreground text-xs font-semibold">
                重新确认自选审批人（可选调整）
              </div>
              <div
                v-for="node in instanceDetail?.starterSelectableNodes ?? []"
                :key="node.nodeId"
                class="flex flex-col gap-1"
              >
                <label class="text-xs">{{ node.nodeName }}</label>
                <Select
                  v-model:value="selectedAssignees[node.nodeId]"
                  allow-clear
                  class="w-full"
                  :mode="node.multiple ? 'multiple' : undefined"
                  option-filter-prop="label"
                  :options="
                    filterSelectableUsers(node, recipients.users).map((u) => ({
                      label: formatWorkflowUserLabel(u),
                      value: u.userId,
                    }))
                  "
                  placeholder="保留原设定或重新选择"
                  show-search
                />
              </div>
            </div>
          </div>

          <div class="border-border rounded-md border p-4 lg:col-span-6">
            <Tabs v-model:active-key="rightTab" size="small">
              <TabPane key="graph" tab="流程图">
                <WorkflowSvgViewer
                  :graph="activeGraph"
                  height="380px"
                  :histories="activeHistories"
                  :node-status-map="activeNodeStatusMap"
                  :pending-tasks="activePendingTasks"
                />
              </TabPane>
              <TabPane key="histories" tab="流转记录">
                <WorkflowHistoryTimeline :histories="activeHistories" />
              </TabPane>
              <TabPane
                v-if="mode === 'monitor'"
                key="pending"
                :tab="`在途待办 (${activePendingTasks.length})`"
              >
                <div
                  v-if="activePendingTasks.length === 0"
                  class="text-muted-foreground py-8 text-center text-xs"
                >
                  当前无在途待办任务
                </div>
                <div v-else class="flex flex-col gap-2">
                  <div
                    v-for="task in activePendingTasks"
                    :key="task.id"
                    class="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
                    :data-testid="`wf-monitor-pending-${task.id}`"
                  >
                    <div class="flex flex-col gap-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-foreground font-medium">
                          {{ task.nodeName || task.nodeId }}
                        </span>
                        <Tag :color="resolveTaskStatusMeta(task.status).color">
                          {{ resolveSignTypeLabel(task.signType) }}
                        </Tag>
                        <Tag v-if="task.assigneeInactive" color="error">
                          原审批人已停用/离职
                        </Tag>
                      </div>
                      <span class="text-muted-foreground">
                        当前处理人：{{
                          task.assigneeName || `#${task.assigneeId}`
                        }}
                        · 到达时间：{{ task.createTime || '--' }}
                      </span>
                    </div>

                    <Button
                      v-if="canIntervene && task.status === 'PENDING'"
                      :data-testid="`wf-monitor-reassign-${task.id}`"
                      size="small"
                      type="primary"
                      @click="openReassignModal(task)"
                    >
                      强制改派
                    </Button>
                  </div>
                </div>
              </TabPane>
            </Tabs>
          </div>
        </div>

        <div
          v-if="isTaskActionable || canResubmit || canWithdraw"
          class="border-border bg-muted/30 flex flex-col gap-3 rounded-md border p-3"
        >
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                审批/操作意见
              </label>
              <TextArea
                v-model:value="comment"
                :maxlength="300"
                placeholder="填写审批意见或说明（选填）"
                :rows="2"
              />
            </div>
            <div v-if="isTaskActionable" class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                附带抄送人（可选）
              </label>
              <Select
                v-model:value="ccUserIds"
                allow-clear
                class="w-full"
                mode="multiple"
                option-filter-prop="label"
                :options="userOptions"
                placeholder="同意/驳回/退回/转办时同步知会"
                show-search
              />
            </div>
          </div>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="canIntervene"
            danger
            data-testid="wf-monitor-terminate-btn"
            :loading="acting"
            @click="openTerminateModal"
          >
            强制终止实例
          </Button>
          <Button
            v-if="canWithdraw"
            danger
            :loading="acting"
            @click="handleWithdraw"
          >
            撤回申请
          </Button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <template v-if="isTaskActionable && taskDetail">
            <Button
              v-if="taskDetail.availableActions.cc"
              :loading="acting"
              @click="ccModalOpen = true"
            >
              抄送
            </Button>
            <Button
              v-if="taskDetail.availableActions.transfer"
              :loading="acting"
              @click="transferModalOpen = true"
            >
              转办
            </Button>
            <Button
              v-if="taskDetail.availableActions.returnTask"
              :loading="acting"
              @click="openReturnModal"
            >
              退回
            </Button>
            <Button
              v-if="taskDetail.availableActions.reject"
              danger
              :loading="acting"
              @click="handleReject"
            >
              驳回
            </Button>
            <Button
              v-if="taskDetail.availableActions.approve"
              data-testid="wf-task-approve-btn"
              :loading="acting"
              type="primary"
              @click="handleApprove"
            >
              同意
            </Button>
          </template>

          <Button
            v-if="canResubmit"
            :loading="acting"
            type="primary"
            @click="handleResubmit"
          >
            重新提交
          </Button>

          <Button @click="drawerApi.close()">关闭</Button>
        </div>
      </div>
    </template>
  </Drawer>

  <Modal
    v-model:open="returnModalOpen"
    :confirm-loading="acting"
    ok-text="确认退回"
    title="退回前置节点"
    @ok="handleConfirmReturn"
  >
    <div class="flex flex-col gap-2 py-2">
      <label class="text-xs font-medium">选择目标节点</label>
      <Select
        v-model:value="returnTargetNodeId"
        class="w-full"
        :options="returnNodeOptions"
        placeholder="请选择要退回的节点"
      />
    </div>
  </Modal>

  <Modal
    v-model:open="transferModalOpen"
    :confirm-loading="acting"
    ok-text="确认转办"
    title="转办待办任务"
    @ok="handleConfirmTransfer"
  >
    <div class="flex flex-col gap-2 py-2">
      <label class="text-xs font-medium">目标接收人</label>
      <Select
        v-model:value="transferUserId"
        class="w-full"
        option-filter-prop="label"
        :options="userOptions"
        placeholder="搜索并选择在职人员"
        show-search
      />
    </div>
  </Modal>

  <Modal
    v-model:open="ccModalOpen"
    :confirm-loading="acting"
    ok-text="确认抄送"
    title="人工抄送"
    @ok="handleConfirmCc"
  >
    <div class="flex flex-col gap-2 py-2">
      <label class="text-xs font-medium">抄送接收人</label>
      <Select
        v-model:value="ccReceiverIds"
        class="w-full"
        mode="multiple"
        option-filter-prop="label"
        :options="userOptions"
        placeholder="选择抄送接收人"
        show-search
      />
    </div>
  </Modal>

  <Modal
    v-model:open="reassignModalOpen"
    :confirm-loading="acting"
    ok-text="确认强制改派"
    title="管理员强制改派"
    @ok="handleConfirmReassign"
  >
    <div class="flex flex-col gap-3 py-2" data-testid="wf-reassign-modal">
      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium">
          改派目标人 <span class="text-red-500">*</span>
        </label>
        <Select
          v-model:value="reassignUserId"
          class="w-full"
          option-filter-prop="label"
          :options="userOptions"
          placeholder="选择新的在职审批人"
          show-search
        />
      </div>
      <div class="flex flex-col gap-1">
        <label class="text-xs font-medium">
          干预原因 <span class="text-red-500">*</span>
        </label>
        <TextArea
          v-model:value="reassignReason"
          data-testid="wf-reassign-reason"
          :maxlength="300"
          placeholder="例如：原审批人离职停用，转交部门代理人处理"
          :rows="3"
        />
      </div>
    </div>
  </Modal>

  <Modal
    v-model:open="terminateModalOpen"
    :confirm-loading="acting"
    :ok-button-props="{ danger: true }"
    ok-text="确认强制终止"
    title="管理员强制终止实例"
    @ok="handleConfirmTerminate"
  >
    <div class="flex flex-col gap-2 py-2" data-testid="wf-terminate-modal">
      <label class="text-xs font-medium">
        干预原因 <span class="text-red-500">*</span>
      </label>
      <TextArea
        v-model:value="terminateReason"
        data-testid="wf-terminate-reason"
        :maxlength="300"
        placeholder="请说明强制终止原因（将不可变写入审批审计流水）"
        :rows="3"
      />
    </div>
  </Modal>
</template>
