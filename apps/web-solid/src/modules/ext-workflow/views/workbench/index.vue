<script lang="ts" setup>
import type {
  WorkflowCcPageQuery,
  WorkflowCcRecordVO,
  WorkflowInstancePageQuery,
  WorkflowInstanceVO,
  WorkflowTaskPageQuery,
  WorkflowTaskVO,
  WorkflowWorkbenchCountsVO,
} from '../../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { Alert, Badge, Button, message, TabPane, Tabs, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  getCcPageApi,
  getDoneTaskPageApi,
  getMyStartedInstancePageApi,
  getTodoTaskPageApi,
  getWorkbenchCountsApi,
  markCcReadApi,
  markCcReadBatchApi,
} from '../../api/workflow';
import WorkflowInstanceDrawer from '../../components/workflow-instance-drawer.vue';
import {
  createCcColumns,
  createCcSearchSchema,
  createDoneColumns,
  createMyStartedColumns,
  createMyStartedSearchSchema,
  createTodoColumns,
  createTodoSearchSchema,
} from '../../workflow-config';
import {
  resolveInstanceStatusMeta,
  resolveSignTypeLabel,
  resolveTaskStatusMeta,
  WORKFLOW_OBSERVATION_BLOCKED_TIP,
} from '../../workflow-helper';

/**
 * 我的审批工作台（`ext/workflow/workbench/index` · 菜单 `59200`）：
 * 承载待办、已办、我发起的与抄送给我四页签及徽标计数，支持路由 query 深链直开抽屉。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtWorkflowWorkbench' });

type WorkbenchTabKey = 'cc' | 'done' | 'my-started' | 'todo';

const route = useRoute();
const tenantStore = useTenantStore();

const activeTab = ref<WorkbenchTabKey>('todo');
const mountedTabs = ref<Record<WorkbenchTabKey, boolean>>({
  cc: false,
  done: false,
  'my-started': false,
  todo: true,
});
const counts = ref<WorkflowWorkbenchCountsVO>({
  returnedCount: 0,
  todoCount: 0,
  unreadCcCount: 0,
});
const selectedCcIds = ref<string[]>([]);

const [InstanceDrawer, instanceDrawerApi] = useVbenDrawer({
  connectedComponent: WorkflowInstanceDrawer,
});

const [TodoGrid, todoGridApi] = useVbenVxeGrid<
  WorkflowTaskVO,
  WorkflowTaskPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createTodoSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createTodoColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getTodoTaskPageApi(query as WorkflowTaskPageQuery),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { refresh: true },
  },
});

const [DoneGrid, doneGridApi] = useVbenVxeGrid<
  WorkflowTaskVO,
  WorkflowTaskPageQuery
>({
  gridOptions: {
    columns: createDoneColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getDoneTaskPageApi(query as WorkflowTaskPageQuery),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { refresh: true },
  },
});

const [MyStartedGrid, myStartedGridApi] = useVbenVxeGrid<
  WorkflowInstanceVO,
  WorkflowInstancePageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createMyStartedSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMyStartedColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getMyStartedInstancePageApi(
              query as WorkflowInstancePageQuery,
            ),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { refresh: true },
  },
});

const [CcGrid, ccGridApi] = useVbenVxeGrid<
  WorkflowCcRecordVO,
  WorkflowCcPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createCcSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridEvents: {
    checkboxAll: ({ records }: { records?: WorkflowCcRecordVO[] }) => {
      selectedCcIds.value = (records ?? [])
        .filter((item) => item.readStatus === 'UNREAD')
        .map((item) => item.id);
    },
    checkboxChange: ({ records }: { records?: WorkflowCcRecordVO[] }) => {
      selectedCcIds.value = (records ?? [])
        .filter((item) => item.readStatus === 'UNREAD')
        .map((item) => item.id);
    },
  },
  gridOptions: {
    checkboxConfig: {
      checkMethod: ({ row }: { row: WorkflowCcRecordVO }) =>
        row.readStatus === 'UNREAD',
    },
    columns: createCcColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          selectedCcIds.value = [];
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getCcPageApi(query as WorkflowCcPageQuery),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { refresh: true },
  },
});

async function refreshCounts(): Promise<void> {
  try {
    counts.value = await getWorkbenchCountsApi();
  } catch {
    // 计数接口失败不阻断表格浏览
  }
}

function refreshCurrentTab(): void {
  void refreshCounts();
  if (activeTab.value === 'todo') {
    void todoGridApi.query();
  } else if (activeTab.value === 'done') {
    void doneGridApi.query();
  } else if (activeTab.value === 'my-started') {
    void myStartedGridApi.query();
  } else {
    void ccGridApi.query();
  }
}

function openTask(taskId: string): void {
  instanceDrawerApi.setData({ mode: 'task', taskId }).open();
}

function openInstance(instanceId: string): void {
  instanceDrawerApi.setData({ instanceId, mode: 'personal' }).open();
}

async function handleMarkRead(row: WorkflowCcRecordVO): Promise<void> {
  if (tenantStore.isObservingTenant) {
    message.warning(WORKFLOW_OBSERVATION_BLOCKED_TIP);
    return;
  }
  try {
    await markCcReadApi(row.id);
    message.success('已标为已读');
    refreshCurrentTab();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '标记已读失败'));
  }
}

async function handleBatchRead(): Promise<void> {
  if (tenantStore.isObservingTenant) {
    message.warning(WORKFLOW_OBSERVATION_BLOCKED_TIP);
    return;
  }
  if (selectedCcIds.value.length === 0) {
    return;
  }
  try {
    const updated = await markCcReadBatchApi(selectedCcIds.value);
    message.success(`已将 ${updated} 条抄送标记为已读`);
    selectedCcIds.value = [];
    refreshCurrentTab();
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '批量标为已读失败'));
  }
}

watch(
  activeTab,
  (tab) => {
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);

onMounted(() => {
  const queryTab = String(route.query.tab ?? '');
  if (
    queryTab === 'todo' ||
    queryTab === 'done' ||
    queryTab === 'my-started' ||
    queryTab === 'cc'
  ) {
    activeTab.value = queryTab;
    mountedTabs.value[queryTab] = true;
  }
  void refreshCounts();

  const deepTaskId =
    typeof route.query.taskId === 'string' ? route.query.taskId.trim() : '';
  const deepInstanceId =
    typeof route.query.instanceId === 'string'
      ? route.query.instanceId.trim()
      : '';
  if (deepTaskId) {
    openTask(deepTaskId);
  } else if (deepInstanceId) {
    openInstance(deepInstanceId);
  }
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="wf-workbench-page"
    >
      <Alert
        v-if="tenantStore.isObservingTenant"
        show-icon
        :title="WORKFLOW_OBSERVATION_BLOCKED_TIP"
        type="warning"
        variant="outlined"
      />

      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs v-model:active-key="activeTab" class="wf-workbench-tabs">
          <TabPane key="todo">
            <template #tab>
              <span class="inline-flex items-center gap-1.5">
                我的待办
                <Badge
                  v-if="counts.todoCount > 0"
                  :count="counts.todoCount"
                  size="small"
                />
              </span>
            </template>
          </TabPane>
          <TabPane key="done" tab="我的已办" />
          <TabPane key="my-started">
            <template #tab>
              <span class="inline-flex items-center gap-1.5">
                我发起的
                <Badge
                  v-if="counts.returnedCount > 0"
                  color="orange"
                  :count="counts.returnedCount"
                  size="small"
                />
              </span>
            </template>
          </TabPane>
          <TabPane key="cc">
            <template #tab>
              <span class="inline-flex items-center gap-1.5">
                抄送给我
                <Badge
                  v-if="counts.unreadCcCount > 0"
                  color="blue"
                  :count="counts.unreadCcCount"
                  size="small"
                />
              </span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="mountedTabs.todo"
          v-show="activeTab === 'todo'"
          class="h-full"
        >
          <TodoGrid>
            <template #title="{ row }">
              <span class="text-foreground font-medium">{{
                row.title || '--'
              }}</span>
            </template>
            <template #processKey="{ row }">
              <code class="text-muted-foreground font-mono text-xs">
                {{ row.processKey || '--' }}
              </code>
            </template>
            <template #nodeName="{ row }">
              <span>{{ row.nodeName || row.nodeId }}</span>
            </template>
            <template #starterName="{ row }">
              <span>{{ row.starterName || '--' }}</span>
            </template>
            <template #signType="{ row }">
              <Tag>{{ resolveSignTypeLabel(row.signType) }}</Tag>
            </template>
            <template #createTime="{ row }">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ row.createTime || '--' }}
              </span>
            </template>
            <template #actions="{ row }">
              <Button size="small" type="link" @click="openTask(row.id)">
                办理
              </Button>
            </template>
          </TodoGrid>
        </div>

        <div
          v-if="mountedTabs.done"
          v-show="activeTab === 'done'"
          class="h-full"
        >
          <DoneGrid>
            <template #title="{ row }">
              <span class="text-foreground font-medium">{{
                row.title || '--'
              }}</span>
            </template>
            <template #nodeName="{ row }">
              <span>{{ row.nodeName || row.nodeId }}</span>
            </template>
            <template #starterName="{ row }">
              <span>{{ row.starterName || '--' }}</span>
            </template>
            <template #status="{ row }">
              <Tag :color="resolveTaskStatusMeta(row.status).color">
                {{ row.statusLabel || resolveTaskStatusMeta(row.status).label }}
              </Tag>
            </template>
            <template #comment="{ row }">
              <span class="text-muted-foreground text-xs">{{
                row.comment || '--'
              }}</span>
            </template>
            <template #finishTime="{ row }">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ row.finishTime || '--' }}
              </span>
            </template>
            <template #actions="{ row }">
              <Button
                size="small"
                type="link"
                @click="openInstance(row.instanceId)"
              >
                查看
              </Button>
            </template>
          </DoneGrid>
        </div>

        <div
          v-if="mountedTabs['my-started']"
          v-show="activeTab === 'my-started'"
          class="h-full"
        >
          <MyStartedGrid>
            <template #title="{ row }">
              <span class="text-foreground font-medium">{{ row.title }}</span>
            </template>
            <template #processName="{ row }">
              <span class="text-xs">
                {{ row.processName || row.processKey }}
                <span class="text-muted-foreground ml-1 font-mono">
                  v{{ row.versionNo }}
                </span>
              </span>
            </template>
            <template #businessKey="{ row }">
              <code class="text-muted-foreground font-mono text-xs">
                {{ row.businessKey || '--' }}
              </code>
            </template>
            <template #status="{ row }">
              <Tag :color="resolveInstanceStatusMeta(row.status).color">
                {{
                  row.statusLabel || resolveInstanceStatusMeta(row.status).label
                }}
              </Tag>
            </template>
            <template #startTime="{ row }">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ row.startTime || '--' }}
              </span>
            </template>
            <template #endTime="{ row }">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ row.endTime || '--' }}
              </span>
            </template>
            <template #actions="{ row }">
              <Button size="small" type="link" @click="openInstance(row.id)">
                {{ row.status === 'RETURNED' ? '重提/查看' : '查看' }}
              </Button>
            </template>
          </MyStartedGrid>
        </div>

        <div v-if="mountedTabs.cc" v-show="activeTab === 'cc'" class="h-full">
          <CcGrid>
            <template #toolbar-actions>
              <Button
                :disabled="
                  tenantStore.isObservingTenant || selectedCcIds.length === 0
                "
                size="small"
                type="primary"
                @click="handleBatchRead"
              >
                批量标为已读 ({{ selectedCcIds.length }})
              </Button>
            </template>
            <template #title="{ row }">
              <span class="text-foreground font-medium">{{
                row.title || '--'
              }}</span>
            </template>
            <template #nodeName="{ row }">{{ row.nodeName || '--' }}</template>
            <template #senderName="{ row }">
              <span>{{ row.senderName || '--' }}</span>
            </template>
            <template #comment="{ row }">
              <span class="text-muted-foreground text-xs">{{
                row.comment || '--'
              }}</span>
            </template>
            <template #readStatus="{ row }">
              <Tag
                :color="row.readStatus === 'UNREAD' ? 'processing' : 'default'"
              >
                {{ row.readStatus === 'UNREAD' ? '未读' : '已读' }}
              </Tag>
            </template>
            <template #createTime="{ row }">
              <span class="text-muted-foreground text-xs tabular-nums">
                {{ row.createTime || '--' }}
              </span>
            </template>
            <template #actions="{ row }">
              <div class="inline-flex items-center gap-1 whitespace-nowrap">
                <Button
                  size="small"
                  type="link"
                  @click="openInstance(row.instanceId)"
                >
                  查看
                </Button>
                <Button
                  v-if="row.readStatus === 'UNREAD'"
                  :disabled="tenantStore.isObservingTenant"
                  size="small"
                  type="link"
                  @click="handleMarkRead(row)"
                >
                  已读
                </Button>
              </div>
            </template>
          </CcGrid>
        </div>
      </div>
    </div>

    <InstanceDrawer @updated="refreshCurrentTab" />
  </Page>
</template>

<style scoped>
.wf-workbench-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.wf-workbench-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.wf-workbench-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
