<script lang="ts" setup>
import type { AuditDiffPageQuery, AuditDiffSummaryVO } from '../api/audit-diff';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { inject, onMounted, onUnmounted, watch } from 'vue';
import { routeLocationKey } from 'vue-router';

import { Page, useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { preloadDicts } from '#/utils';
import { extractRouteTraceId } from '#/views/system/log/log-helper';

import {
  getAuditDiffBizTypesApi,
  getAuditDiffPageApi,
} from '../api/audit-diff';
import {
  createAuditDiffColumns,
  createAuditDiffSearchSchema,
} from '../audit-diff-config';
import {
  formatAuditDiffChangedCount,
  formatAuditDiffRunAsLabel,
  normalizeAuditDiffSearchQuery,
} from '../audit-diff-helper';
import AuditDiffDetailDrawer from '../components/audit-diff-detail-drawer.vue';

/**
 * 字段级数据变更审计严格只读视图（`ext/audit-diff/index` · 菜单 `60000`）：
 * 支持按业务类型、关键字、业务主键、操作类型、TraceId、操作人与时间区间检索，
 * 自动消费并响应 `?traceId=` 查询参数联动，开启 880px 结构化字段 Diff 对照详情抽屉（无任何写操作入口）。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtAuditDiff' });

const route = inject(routeLocationKey, null);
let pendingInitialTraceId = extractRouteTraceId(route?.query?.traceId);
let bizTypeController: AbortController | null = null;

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: AuditDiffDetailDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<AuditDiffSummaryVO, AuditDiffPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createAuditDiffSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAuditDiffColumns(),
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
          const filters = normalizeAuditDiffSearchQuery(effectiveFormValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getAuditDiffPageApi(query as AuditDiffPageQuery),
            preloadDicts(['operateType']),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

function openDetailDrawer(row: AuditDiffSummaryVO): void {
  detailDrawerApi.setData({ diffId: row.id }).open();
}

async function loadBizTypeOptions(): Promise<void> {
  bizTypeController?.abort();
  const controller = new AbortController();
  bizTypeController = controller;
  try {
    const bizTypes = await getAuditDiffBizTypesApi(controller.signal);
    const firstField = createAuditDiffSearchSchema(bizTypes)[0];
    if (firstField) {
      gridApi.formApi?.updateSchema?.([firstField]);
    }
  } catch {
    // 业务类型列表加载失败时静默回退为空下拉，不阻塞审计主列表
  } finally {
    if (bizTypeController === controller) {
      bizTypeController = null;
    }
  }
}

onMounted(() => {
  const initialTraceId = extractRouteTraceId(route?.query?.traceId);
  if (initialTraceId) {
    void gridApi.formApi?.setFieldValue?.('traceId', initialTraceId, false);
  }
  void loadBizTypeOptions();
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

onUnmounted(() => {
  bizTypeController?.abort();
  bizTypeController = null;
});
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="ext-audit-diff-page">
      <Grid data-testid="audit-diff-table">
        <template #id="{ row }">
          <span class="font-mono text-muted-foreground">{{ row.id }}</span>
        </template>

        <template #bizId="{ row }">
          <span class="font-mono text-muted-foreground">
            {{ row.bizId || '--' }}
          </span>
        </template>

        <template #bizName="{ row }">
          <Tag class="m-0" color="processing">
            {{ row.bizName || row.bizType }}
          </Tag>
        </template>

        <template #bizLabel="{ row }">
          <span
            class="block truncate font-medium text-foreground"
            :title="row.bizLabel || row.bizId || undefined"
          >
            {{ row.bizLabel || row.bizId || '--' }}
          </span>
        </template>

        <template #changeSummary="{ row }">
          <div class="flex min-w-0 items-center gap-1.5">
            <Tooltip :title="row.changeSummary || undefined">
              <span class="min-w-0 flex-1 truncate text-foreground">
                {{ row.changeSummary || '--' }}
              </span>
            </Tooltip>
            <Tag v-if="row.truncated" class="m-0 shrink-0" color="warning">
              已截断
            </Tag>
          </div>
        </template>

        <template #changedCount="{ row }">
          <span class="font-mono text-muted-foreground tabular-nums">
            {{
              formatAuditDiffChangedCount(
                row.changedCount,
                row.totalChangedCount,
                row.truncated,
              )
            }}
          </span>
        </template>

        <template #operatorUserName="{ row }">
          <div class="flex min-w-0 items-center gap-1.5">
            <span
              class="min-w-0 truncate"
              :title="row.operatorUserName || undefined"
            >
              {{ row.operatorUserName || '--' }}
            </span>
            <Tag v-if="row.runAs" class="m-0 shrink-0" color="warning">
              {{ formatAuditDiffRunAsLabel(row.originalUserId) }}
            </Tag>
          </div>
        </template>

        <template #occurredAt="{ row }">
          <span class="tabular-nums">{{ row.occurredAt || '--' }}</span>
        </template>

        <template #actions="{ row }">
          <Button
            :data-testid="`audit-diff-detail-btn-${row.id}`"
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
