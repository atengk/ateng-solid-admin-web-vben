<script lang="ts" setup>
import type { WorkflowAvailableDefinitionVO } from '../../api/types';

import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, Input, message, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import { listAvailableDefinitionsApi } from '../../api/workflow';
import WorkflowStartDrawer from '../../components/workflow-start-drawer.vue';
import {
  extractFormFieldSummaries,
  resolveCategoryLabel,
  WORKFLOW_CATEGORY_OPTIONS,
  WORKFLOW_OBSERVATION_BLOCKED_TIP,
  WORKFLOW_PERMS,
} from '../../workflow-helper';

/**
 * 发起审批申请页面（`ext/workflow/start/index` · 菜单 `59100`）：
 * 展示当前租户所有已发布可用流程，支持分类筛选与打开抽屉发起审批。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtWorkflowStart' });

const router = useRouter();
const tenantStore = useTenantStore();

const loading = ref(false);
const errorText = ref('');
const keyword = ref('');
const activeCategory = ref('ALL');
const definitions = ref<WorkflowAvailableDefinitionVO[]>([]);

const [StartDrawer, startDrawerApi] = useVbenDrawer({
  connectedComponent: WorkflowStartDrawer,
});

const categoryChips = computed(() => [
  { label: '全部分类', value: 'ALL' },
  ...WORKFLOW_CATEGORY_OPTIONS,
]);

const filteredDefinitions = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return definitions.value.filter((item) => {
    const matchCat =
      activeCategory.value === 'ALL' ||
      (item.category || '').toUpperCase() === activeCategory.value;
    const matchKw =
      !kw ||
      item.name.toLowerCase().includes(kw) ||
      item.processKey.toLowerCase().includes(kw);
    return matchCat && matchKw;
  });
});

async function loadList(): Promise<void> {
  loading.value = true;
  errorText.value = '';
  try {
    definitions.value = await listAvailableDefinitionsApi();
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '加载可发起流程列表失败',
    );
    definitions.value = [];
  } finally {
    loading.value = false;
  }
}

function openStart(def: WorkflowAvailableDefinitionVO): void {
  startDrawerApi.setData({ definition: def }).open();
}

function handleStarted(): void {
  message.info('可在“我的审批 - 我发起的”中实时追踪进度');
  void router.push({
    path: '/ext/workflow/workbench',
    query: { tab: 'my-started' },
  });
}

onMounted(() => {
  void loadList();
});
</script>

<template>
  <Page auto-content-height>
    <div class="flex h-full flex-col gap-3" data-testid="wf-start-page">
      <Alert
        v-if="tenantStore.isObservingTenant"
        show-icon
        :title="WORKFLOW_OBSERVATION_BLOCKED_TIP"
        type="warning"
        variant="outlined"
      />

      <Alert
        v-if="errorText"
        role="alert"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <div
        class="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <Button
            v-for="chip in categoryChips"
            :key="chip.value"
            size="small"
            :type="activeCategory === chip.value ? 'primary' : 'default'"
            @click="activeCategory = chip.value"
          >
            {{ chip.label }}
          </Button>
        </div>

        <div class="flex items-center gap-2">
          <Input
            v-model:value="keyword"
            allow-clear
            class="w-56"
            placeholder="搜索流程名称或编码"
          />
          <Button @click="loadList">
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:refresh" />
            </template>
            刷新
          </Button>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto">
        <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

        <div
          v-else-if="filteredDefinitions.length === 0"
          class="bg-card border-border text-muted-foreground flex h-56 flex-col items-center justify-center gap-2 rounded-md border text-xs"
        >
          <span>当前筛选条件下暂无已发布的可用流程</span>
          <span class="text-[11px]">
            请联系管理员在“流程定义”中导入示范预设或 JSON 并发布版本。
          </span>
        </div>

        <div
          v-else
          class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          <div
            v-for="item in filteredDefinitions"
            :key="item.processKey"
            class="bg-card border-border hover:border-primary/60 flex flex-col justify-between gap-3 rounded-md border p-4 transition-colors"
            :data-testid="`wf-start-card-${item.processKey}`"
          >
            <div class="flex flex-col gap-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-foreground truncate text-sm font-semibold">
                    {{ item.name }}
                  </div>
                  <div
                    class="text-muted-foreground mt-0.5 font-mono text-[11px]"
                  >
                    {{ item.processKey }}
                  </div>
                </div>
                <Tag color="blue">
                  {{
                    item.categoryLabel || resolveCategoryLabel(item.category)
                  }}
                </Tag>
              </div>

              <div class="text-muted-foreground flex flex-wrap gap-3 text-xs">
                <span>版本 v{{ item.versionNo }}</span>
                <span>{{ item.graph.nodes.length }} 节点</span>
                <span>
                  {{ extractFormFieldSummaries(item.formSchema).length }} 字段
                </span>
                <span v-if="item.starterSelectableNodes.length > 0">
                  含自选审批人
                </span>
              </div>
            </div>

            <div class="flex justify-end">
              <Button
                v-access:code="[WORKFLOW_PERMS.START]"
                :data-testid="`wf-start-open-${item.processKey}`"
                :disabled="tenantStore.isObservingTenant"
                size="small"
                type="primary"
                @click="openStart(item)"
              >
                发起申请
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <StartDrawer @started="handleStarted" />
  </Page>
</template>
