<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { OperLogQuery, OperLogVO } from '#/api';

import { inject, onMounted, watch } from 'vue';
import { routeLocationKey } from 'vue-router';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { getOperLogPageApi } from '#/api';
import { preloadDicts } from '#/utils';

import {
  extractRouteTraceId,
  formatAuditClientEnv,
  normalizeOperLogSearchQuery,
} from '../log/log-helper';
import OperLogDetailDrawer from './components/oper-log-detail-drawer.vue';
import {
  createOperLogColumns,
  createOperLogSearchSchema,
} from './oper-log-config';

/**
 * 操作审计日志严格只读视图（`/system/oper-log`，`keepAlive: false`）：
 * 提供多条件折叠检索、TraceId 一键复制及 `720px` 只读详情抽屉（无任何增删改、清空或导出操作）。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysOperLog' });

const route = inject(routeLocationKey, null);
let pendingInitialTraceId = extractRouteTraceId(route?.query?.traceId);

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: OperLogDetailDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<OperLogVO, OperLogQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createOperLogSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOperLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const initialTraceId = pendingInitialTraceId;
          pendingInitialTraceId = undefined;
          const rawFormTrace =
            typeof formValues.traceId === 'string'
              ? formValues.traceId.trim()
              : '';
          const effectiveFormValues =
            initialTraceId && !rawFormTrace
              ? { ...formValues, traceId: initialTraceId }
              : formValues;
          const filters = normalizeOperLogSearchQuery(effectiveFormValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getOperLogPageApi(query as OperLogQuery),
            preloadDicts(['operateType', 'logStatus']),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

onMounted(() => {
  const initialTraceId = extractRouteTraceId(route?.query?.traceId);
  if (initialTraceId) {
    void gridApi.formApi?.setFieldValue?.('traceId', initialTraceId, false);
  }
});

watch(
  () => extractRouteTraceId(route?.query?.traceId),
  (nextTraceId, prevTraceId) => {
    if (nextTraceId === prevTraceId) {
      return;
    }
    pendingInitialTraceId = nextTraceId;
    void gridApi.formApi?.setFieldValue?.('traceId', nextTraceId, false);
    void gridApi.query?.();
  },
);

function formatRequestEndpoint(row: OperLogVO): string {
  const method = row.requestMethod?.trim() || '--';
  const url = row.requestUrl?.trim() || '';
  return url ? `${method} ${url}` : method;
}

function openDetailDrawer(row: OperLogVO): void {
  detailDrawerApi.setData({ logId: row.id }).open();
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-oper-log-page">
      <Grid>
        <template #id="{ row }">
          <span class="font-mono text-muted-foreground">{{ row.id }}</span>
        </template>

        <template #module="{ row }">
          <span class="block truncate" :title="row.module || undefined">
            {{ row.module || '--' }}
          </span>
        </template>

        <template #requestUrl="{ row }">
          <Tooltip :title="formatRequestEndpoint(row)">
            <span class="block truncate font-mono text-muted-foreground">
              {{ formatRequestEndpoint(row) }}
            </span>
          </Tooltip>
        </template>

        <template #userName="{ row }">
          <span class="block truncate" :title="row.userName || undefined">
            {{ row.userName || '--' }}
          </span>
        </template>

        <template #clientIp="{ row }">
          <span class="font-mono tabular-nums">
            {{ row.clientIp || '--' }}
          </span>
        </template>

        <template #browser="{ row }">
          <span
            class="block truncate"
            :title="formatAuditClientEnv(row.browser, row.os)"
          >
            {{ formatAuditClientEnv(row.browser, row.os) }}
          </span>
        </template>

        <template #costTime="{ row }">
          <span class="tabular-nums">
            {{ typeof row.costTime === 'number' ? `${row.costTime} ms` : '--' }}
          </span>
        </template>

        <template #operateTime="{ row }">
          <span class="tabular-nums">{{ row.operateTime || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <Button
            :data-testid="`oper-log-detail-btn-${row.id}`"
            size="small"
            type="link"
            @click="openDetailDrawer(row)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:view" />
            </template>
            详情
          </Button>
        </template>
      </Grid>

      <DetailDrawer />
    </div>
  </Page>
</template>
