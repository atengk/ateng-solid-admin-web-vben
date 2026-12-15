<script lang="ts" setup>
import type {
  WorkflowDefinitionVersionVO,
  WorkflowDefinitionVO,
} from '../api/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { Alert, Button, Select, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getDefinitionDetailApi,
  listDefinitionVersionsApi,
} from '../api/workflow';
import {
  extractFormFieldSummaries,
  resolveDefinitionStatusMeta,
} from '../workflow-helper';
import WorkflowSvgViewer from './workflow-svg-viewer.vue';

/**
 * 流程定义版本快照与纯 SVG 拓扑预览抽屉（`960px`）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface WorkflowVersionDrawerData {
  processKey: string;
}

defineOptions({ name: 'WorkflowVersionDrawer' });

const loading = ref(false);
const errorText = ref('');
const definition = ref<null | WorkflowDefinitionVO>(null);
const versions = ref<WorkflowDefinitionVersionVO[]>([]);
const selectedKey = ref('draft');

const versionOptions = computed(() => {
  const options: Array<{ label: string; value: string }> = [
    { label: '当前草稿', value: 'draft' },
  ];
  for (const item of versions.value) {
    options.push({
      label: `已发布 v${item.versionNo}（${item.createTime || '快照'}）`,
      value: String(item.versionNo),
    });
  }
  return options;
});

const activeVersion = computed<null | WorkflowDefinitionVersionVO>(() => {
  if (selectedKey.value === 'draft') {
    return null;
  }
  const num = Number(selectedKey.value);
  return versions.value.find((item) => item.versionNo === num) ?? null;
});

const activeGraph = computed(
  () => activeVersion.value?.graph ?? definition.value?.draftGraph ?? null,
);
const activeFormSchema = computed(
  () =>
    activeVersion.value?.formSchema ??
    definition.value?.draftFormSchema ??
    null,
);
const fieldSummaries = computed(() =>
  extractFormFieldSummaries(activeFormSchema.value),
);

async function loadData(processKey: string): Promise<void> {
  loading.value = true;
  errorText.value = '';
  try {
    const [detail, list] = await Promise.all([
      getDefinitionDetailApi(processKey),
      listDefinitionVersionsApi(processKey),
    ]);
    definition.value = detail;
    versions.value = list;
    selectedKey.value =
      list.length > 0 ? String(list[0]?.versionNo ?? 'draft') : 'draft';
  } catch (error) {
    errorText.value = resolveContextualErrorMessage(
      error,
      '加载流程版本快照失败',
    );
  } finally {
    loading.value = false;
  }
}

const [Drawer, drawerApi] = useVbenDrawer<WorkflowVersionDrawerData>({
  class: 'w-[960px]',
  destroyOnClose: true,
  onClosed: () => {
    definition.value = null;
    versions.value = [];
    errorText.value = '';
    selectedKey.value = 'draft';
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) return;
    const data = drawerApi.getData();
    if (data?.processKey) {
      void loadData(data.processKey);
    }
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '流程版本与 SVG 拓扑预览',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="wf-version-drawer">
      <Alert
        v-if="errorText"
        show-icon
        :title="errorText"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

      <template v-else-if="definition">
        <div
          class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2"
        >
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-foreground text-sm font-semibold">
              {{ definition.name }}
            </span>
            <span class="text-muted-foreground font-mono">
              {{ definition.processKey }}
            </span>
            <Tag :color="resolveDefinitionStatusMeta(definition.status).color">
              {{ resolveDefinitionStatusMeta(definition.status).label }}
            </Tag>
          </div>
          <Select
            v-model:value="selectedKey"
            class="w-64"
            :options="versionOptions"
          />
        </div>

        <WorkflowSvgViewer :graph="activeGraph" height="360px" />

        <div class="border-border overflow-hidden rounded-md border">
          <div
            class="bg-muted/40 border-border text-foreground border-b px-3 py-2 text-xs font-semibold"
          >
            表单字段摘要（共 {{ fieldSummaries.length }} 项）
          </div>
          <div
            v-if="fieldSummaries.length === 0"
            class="text-muted-foreground px-3 py-6 text-center text-xs"
          >
            当前版本未配置表单字段
          </div>
          <table v-else class="w-full border-collapse text-xs">
            <thead class="bg-muted/20 text-muted-foreground">
              <tr>
                <th
                  class="border-border border-b px-3 py-2 text-left font-medium"
                >
                  字段名称
                </th>
                <th
                  class="border-border border-b px-3 py-2 text-left font-medium"
                >
                  modelKey
                </th>
                <th
                  class="border-border border-b px-3 py-2 text-left font-medium"
                >
                  控件类型
                </th>
                <th
                  class="border-border border-b px-3 py-2 text-center font-medium"
                >
                  默认必填
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in fieldSummaries"
                :key="item.key"
                class="hover:bg-muted/20"
              >
                <td class="border-border border-b px-3 py-2">
                  {{ item.label }}
                </td>
                <td class="border-border border-b px-3 py-2 font-mono">
                  {{ item.key }}
                </td>
                <td class="border-border border-b px-3 py-2">
                  <Tag>{{ item.type }}</Tag>
                </td>
                <td class="border-border border-b px-3 py-2 text-center">
                  <Tag :color="item.required ? 'error' : 'default'">
                    {{ item.required ? '是' : '否' }}
                  </Tag>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <Button @click="drawerApi.close()">关闭</Button>
      </div>
    </template>
  </Drawer>
</template>
