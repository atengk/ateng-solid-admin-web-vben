<script lang="ts" setup>
import type { TaskHandlerMetaVO } from '../api/task';

import { computed, onMounted, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { TabPane, Tabs } from 'antdv-next';

import { getMyTaskHandlersApi } from '../api/task';
import ManageTaskTab from '../components/manage-task-tab.vue';
import MyTaskTab from '../components/my-task-tab.vue';
import { TASK_CENTER_PERMS } from '../task-center-helper';

/**
 * VBen 异步任务中心双视角控制台主视图（`/ext/task-center`）：
 * Tab 1 面向登录人提供个人异步任务自服务；Tab 2 受 `ext:task-center:manage` 门控提供全租户任务只读监管与强制取消。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtTaskCenter' });

type TaskCenterTabKey = 'manage' | 'my';

const { hasAccessByCodes } = useAccess();

const canViewMy = computed(() => hasAccessByCodes([TASK_CENTER_PERMS.LIST]));
const canManageTenant = computed(() =>
  hasAccessByCodes([TASK_CENTER_PERMS.MANAGE]),
);

const availableTabs = computed<TaskCenterTabKey[]>(() => {
  const tabs: TaskCenterTabKey[] = [];
  if (canViewMy.value) {
    tabs.push('my');
  }
  if (canManageTenant.value) {
    tabs.push('manage');
  }
  return tabs;
});

const activeTab = ref<TaskCenterTabKey>('my');
const mountedTabs = ref<Record<TaskCenterTabKey, boolean>>({
  manage: false,
  my: false,
});
const handlers = ref<TaskHandlerMetaVO[]>([]);

async function loadHandlers(): Promise<void> {
  try {
    handlers.value = await getMyTaskHandlersApi();
  } catch {
    handlers.value = [];
  }
}

watch(
  availableTabs,
  (tabs) => {
    const firstTab = tabs[0];
    if (!firstTab) {
      return;
    }
    if (!tabs.includes(activeTab.value)) {
      activeTab.value = firstTab;
    }
  },
  { immediate: true },
);

watch(
  activeTab,
  (tab) => {
    if (!availableTabs.value.includes(tab)) {
      return;
    }
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);

onMounted(() => {
  void loadHandlers();
});
</script>

<template>
  <Page auto-content-height>
    <div
      v-if="availableTabs.length > 0"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="task-center-page"
    >
      <div class="bg-card shrink-0 rounded-md px-4 pt-1">
        <Tabs
          v-model:active-key="activeTab"
          class="ext-task-center-tabs"
          data-testid="task-center-tabs"
        >
          <TabPane v-if="canViewMy" key="my">
            <template #tab>
              <span data-testid="task-center-tab-my">我的任务</span>
            </template>
          </TabPane>

          <TabPane v-if="canManageTenant" key="manage">
            <template #tab>
              <span data-testid="task-center-tab-manage">全租户任务</span>
            </template>
          </TabPane>
        </Tabs>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <div
          v-if="canViewMy && mountedTabs.my"
          v-show="activeTab === 'my'"
          class="h-full"
        >
          <MyTaskTab :handlers="handlers" />
        </div>

        <div
          v-if="canManageTenant && mountedTabs.manage"
          v-show="activeTab === 'manage'"
          class="h-full"
        >
          <ManageTaskTab :handlers="handlers" />
        </div>
      </div>
    </div>

    <div
      v-else
      class="bg-card text-muted-foreground flex h-full items-center justify-center rounded-md p-8 text-sm"
      data-testid="task-center-no-access"
    >
      当前账号暂无异步任务中心访问权限（需配置列表或治理权限）。
    </div>
  </Page>
</template>

<style scoped>
.ext-task-center-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-task-center-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-task-center-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
