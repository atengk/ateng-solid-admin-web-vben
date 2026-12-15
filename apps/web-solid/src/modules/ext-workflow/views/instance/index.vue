<script lang="ts" setup>
import type {
  WorkflowInstancePageQuery,
  WorkflowInstanceVO,
} from '../../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { Button, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import { getManageInstancePageApi } from '../../api/workflow';
import WorkflowInstanceDrawer from '../../components/workflow-instance-drawer.vue';
import {
  createManageInstanceColumns,
  createManageInstanceSearchSchema,
} from '../../workflow-config';
import { resolveInstanceStatusMeta } from '../../workflow-helper';

/**
 * 流程实例监控与特权干预页面（`ext/workflow/instance/index` · 菜单 `59400`）：
 * 支持跨人员检索全租户实例，进入抽屉执行在途离职/停用待办人高亮、强制改派与强制终止。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtWorkflowInstance' });

const [InstanceDrawer, instanceDrawerApi] = useVbenDrawer({
  connectedComponent: WorkflowInstanceDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  WorkflowInstanceVO,
  WorkflowInstancePageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createManageInstanceSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createManageInstanceColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getManageInstancePageApi(query as WorkflowInstancePageQuery),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

function openMonitor(row: WorkflowInstanceVO): void {
  instanceDrawerApi.setData({ instanceId: row.id, mode: 'monitor' }).open();
}

function refreshGrid(): void {
  void gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="wf-instance-page">
      <Grid>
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
        <template #starterName="{ row }">
          {{ row.starterName || `#${row.starterId}` }}
        </template>
        <template #businessKey="{ row }">
          <code class="text-muted-foreground font-mono text-xs">
            {{ row.businessKey || '--' }}
          </code>
        </template>
        <template #status="{ row }">
          <Tag :color="resolveInstanceStatusMeta(row.status).color">
            {{ row.statusLabel || resolveInstanceStatusMeta(row.status).label }}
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
          <Button
            :data-testid="`wf-instance-monitor-${row.id}`"
            size="small"
            type="link"
            @click="openMonitor(row)"
          >
            监控详情
          </Button>
        </template>
      </Grid>
    </div>

    <InstanceDrawer @updated="refreshGrid" />
  </Page>
</template>
