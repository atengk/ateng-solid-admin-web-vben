<script lang="ts" setup>
import type {
  AiAuditLogPageQuery,
  AiAuditLogVO,
  AiAuditSummaryVO,
} from '../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { onMounted, ref } from 'vue';

import { Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import { createAiAuditColumns, createAiAuditSearchSchema } from '../ai-config';
import {
  AI_AUDIT_STATUS_META,
  formatEstimatedCost,
  formatTokenCount,
  resolveAuditSourceLabel,
} from '../ai-helper';
import { getAiAuditLogPageApi, getAiAuditSummaryApi } from '../api/ai';

/**
 * 永久脱敏只读调用审计页签（Tab B）：
 * 顶部汇总调用次数、总 Token 与估算总费用，下方严格只读分页流水（严禁修改或删除）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiAuditLogTab' });

const summary = ref<AiAuditSummaryVO | null>(null);

async function loadSummary(
  params?: Partial<Pick<AiAuditLogPageQuery, 'invokeSource'>>,
): Promise<void> {
  try {
    summary.value = await getAiAuditSummaryApi({
      invokeSource: params?.invokeSource,
    });
  } catch {
    summary.value = null;
  }
}

const [Grid] = useVbenVxeGrid<AiAuditLogVO, AiAuditLogPageQuery>({
  formOptions: {
    schema: createAiAuditSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAiAuditColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(
            params,
            formValues,
          ) as AiAuditLogPageQuery;
          void loadSummary({ invokeSource: query.invokeSource });
          const page = await getAiAuditLogPageApi(query);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

onMounted(() => {
  void loadSummary();
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <div
      class="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3"
      data-testid="ai-audit-summary-cards"
    >
      <div class="border-border bg-card rounded-md border px-4 py-3">
        <div class="text-muted-foreground text-xs">累计调用次数</div>
        <div class="text-foreground mt-1 text-xl font-semibold tabular-nums">
          {{ formatTokenCount(summary?.totalRequests ?? 0) }}
        </div>
        <div class="text-muted-foreground mt-1 text-xs tabular-nums">
          成功 {{ formatTokenCount(summary?.successRequests ?? 0) }} · 中止
          {{ formatTokenCount(summary?.cancelledRequests ?? 0) }} · 异常
          {{ formatTokenCount(summary?.errorRequests ?? 0) }}
        </div>
      </div>

      <div class="border-border bg-card rounded-md border px-4 py-3">
        <div class="text-muted-foreground text-xs">累计消耗 Tokens</div>
        <div class="text-foreground mt-1 text-xl font-semibold tabular-nums">
          {{ formatTokenCount(summary?.totalTokens ?? 0) }}
        </div>
        <div class="text-muted-foreground mt-1 text-xs tabular-nums">
          输入 {{ formatTokenCount(summary?.totalPromptTokens ?? 0) }} · 输出
          {{ formatTokenCount(summary?.totalCompletionTokens ?? 0) }}
        </div>
      </div>

      <div class="border-border bg-card rounded-md border px-4 py-3">
        <div class="text-muted-foreground text-xs">累计估算费用</div>
        <div class="text-foreground mt-1 text-xl font-semibold tabular-nums">
          {{ formatEstimatedCost(summary?.totalEstimatedCost ?? 0) }}
        </div>
        <div class="text-muted-foreground mt-1 text-xs">
          基于各模型百万 Token 单价测算
        </div>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="ai-audit-table">
        <template #invokeSource="{ row }">
          {{ resolveAuditSourceLabel(row.invokeSource) }}
        </template>

        <template #status="{ row }">
          <Tag :color="AI_AUDIT_STATUS_META[row.status]?.color ?? 'default'">
            {{ AI_AUDIT_STATUS_META[row.status]?.label ?? row.status }}
          </Tag>
        </template>

        <template #totalTokens="{ row }">
          <span class="tabular-nums">{{
            formatTokenCount(row.totalTokens)
          }}</span>
        </template>

        <template #estimatedCost="{ row }">
          <span class="tabular-nums">{{
            formatEstimatedCost(row.estimatedCost)
          }}</span>
        </template>

        <template #firstTokenMs="{ row }">
          <span class="tabular-nums">
            {{ row.firstTokenMs == null ? '-' : `${row.firstTokenMs}ms` }}
          </span>
        </template>
      </Grid>
    </div>
  </div>
</template>
