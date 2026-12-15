<script lang="ts" setup>
import type {
  AuditDiffDetailVO,
  AuditDiffTraceListVO,
} from '../api/audit-diff';

import type { SolidSlotContext } from '#/extensions';

import { computed, inject, onUnmounted, ref, watch } from 'vue';
import { routerKey } from 'vue-router';

import { IconifyIcon } from '@vben/icons';
import { isCancel } from '@vben/request';

import { Alert, Button, Skeleton, Tag } from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { getAuditDiffByTraceApi } from '../api/audit-diff';
import {
  AUDIT_DIFF_PERMS,
  formatAuditDiffChangedCount,
  mapAuditDiffItemsToFieldDiff,
} from '../audit-diff-helper';
import FieldDiffTable from './field-diff-table.vue';

/**
 * 第 6 核心壳位 `'oper-log-detail'` VBen 端内嵌面板：
 * 仅在扩展启用、持权且 `traceId` 非空时静默按需拉取变更明细并自动取消陈旧请求；
 * 首条默认展开、余项折叠，默认 `inline` 紧凑对照与 `onlyChanged` 过滤，超 20 条提供跳转入口。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'OperLogAuditDiffPanel' });

const props = defineProps<{
  context?: SolidSlotContext;
  module?: null | string;
  operLogId?: string;
  traceId?: null | string;
}>();

const MAX_TRACE_PREVIEW_LIMIT = 20;

const router = inject(routerKey, null);

const loading = ref(false);
const loadError = ref('');
const traceData = ref<AuditDiffTraceListVO | null>(null);
const expandedIds = ref<string[]>([]);

let activeController: AbortController | null = null;
let requestSeq = 0;

const isDualGateAllowed = computed<boolean>(
  () =>
    !props.context ||
    (props.context.hasExtension('audit-diff') &&
      props.context.hasPermission(AUDIT_DIFF_PERMS.LIST)),
);

const normalizedTraceId = computed<string>(() => props.traceId?.trim() ?? '');

const records = computed<AuditDiffDetailVO[]>(
  () => traceData.value?.records ?? [],
);

const hasMoreRecords = computed<boolean>(() => {
  const current = traceData.value;
  if (!current) {
    return false;
  }
  return Boolean(
    current.truncated || current.totalCount > current.records.length,
  );
});

function abortPendingRequest(): void {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
}

function resetState(): void {
  traceData.value = null;
  expandedIds.value = [];
  loadError.value = '';
  loading.value = false;
}

function isRecordExpanded(recordId: string): boolean {
  return expandedIds.value.includes(recordId);
}

function toggleRecord(recordId: string): void {
  expandedIds.value = isRecordExpanded(recordId)
    ? expandedIds.value.filter((id) => id !== recordId)
    : [...expandedIds.value, recordId];
}

async function fetchTraceDiffs(): Promise<void> {
  abortPendingRequest();
  const currentSeq = ++requestSeq;
  const traceId = normalizedTraceId.value;

  if (!isDualGateAllowed.value || !traceId) {
    resetState();
    return;
  }

  const controller = new AbortController();
  activeController = controller;
  loading.value = true;
  loadError.value = '';

  try {
    const result = await getAuditDiffByTraceApi(
      traceId,
      MAX_TRACE_PREVIEW_LIMIT,
      controller.signal,
    );
    if (currentSeq !== requestSeq) {
      return;
    }
    traceData.value = result;
    const firstId = result.records[0]?.id;
    expandedIds.value = firstId ? [firstId] : [];
  } catch (error) {
    if (
      isCancel(error) ||
      controller.signal.aborted ||
      currentSeq !== requestSeq
    ) {
      return;
    }
    traceData.value = null;
    expandedIds.value = [];
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载数据变更明细失败，请稍后重试',
    );
  } finally {
    if (currentSeq === requestSeq) {
      activeController = null;
      loading.value = false;
    }
  }
}

async function navigateToAuditDiff(): Promise<void> {
  const traceId = normalizedTraceId.value;
  if (!traceId || !router) {
    return;
  }
  await router.push({
    path: '/ext/audit-diff',
    query: { traceId },
  });
}

watch(
  [normalizedTraceId, isDualGateAllowed],
  () => {
    void fetchTraceDiffs();
  },
  { immediate: true },
);

onUnmounted(() => {
  requestSeq += 1;
  abortPendingRequest();
});
</script>

<template>
  <section
    v-if="isDualGateAllowed"
    aria-label="数据变更明细"
    class="flex flex-col gap-2.5 rounded-md border border-border bg-muted/20 p-3"
    data-testid="audit-diff-oper-log-panel"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="text-xs font-medium text-foreground">数据变更明细</span>
        <span
          v-if="!loading && records.length > 0"
          class="text-xs text-muted-foreground tabular-nums"
        >
          共 {{ traceData?.totalCount ?? records.length }} 条记录
        </span>
      </div>
      <Button
        v-if="hasMoreRecords"
        data-testid="audit-diff-oper-log-more-link"
        size="small"
        type="link"
        @click="navigateToAuditDiff"
      >
        前往数据变更审计查看全部（共
        {{ traceData?.totalCount ?? records.length }} 条）
      </Button>
    </div>

    <Skeleton v-if="loading" active :paragraph="{ rows: 3 }" />

    <Alert
      v-else-if="loadError"
      show-icon
      :title="loadError"
      type="error"
      variant="outlined"
    >
      <template #action>
        <Button size="small" type="link" @click="fetchTraceDiffs">重试</Button>
      </template>
    </Alert>

    <div
      v-else-if="records.length === 0"
      class="rounded bg-card px-3 py-2 text-xs text-muted-foreground"
      data-testid="audit-diff-oper-log-empty"
    >
      本次操作未产生受审计字段变更
    </div>

    <div v-else class="flex flex-col gap-2">
      <div
        v-for="(record, index) in records"
        :key="record.id"
        class="overflow-hidden rounded border border-border bg-card"
        :data-testid="`audit-diff-oper-log-item-${index}`"
      >
        <button
          :aria-expanded="isRecordExpanded(record.id)"
          class="hover:bg-muted/30 focus-visible:ring-primary/30 flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-card px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
          type="button"
          @click="toggleRecord(record.id)"
        >
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <IconifyIcon
              class="size-3.5 shrink-0 text-muted-foreground"
              :icon="
                isRecordExpanded(record.id) ? 'ep:arrow-down' : 'ep:arrow-right'
              "
            />
            <Tag class="m-0 shrink-0" color="processing">
              {{ record.bizName || record.bizType }}
            </Tag>
            <span class="shrink-0 text-xs font-medium text-foreground">
              {{ record.bizLabel || record.bizId || '--' }}
            </span>
            <span class="min-w-0 truncate text-xs text-muted-foreground">
              {{ record.changeSummary || '--' }}
            </span>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <Tag v-if="record.truncated" class="m-0" color="warning">
              已截断
            </Tag>
            <span class="text-xs text-muted-foreground tabular-nums">
              {{
                formatAuditDiffChangedCount(
                  record.changedCount,
                  record.totalChangedCount,
                  record.truncated,
                )
              }}
              项变更
            </span>
          </div>
        </button>

        <div
          v-if="isRecordExpanded(record.id)"
          class="border-t border-border p-2.5"
        >
          <FieldDiffTable
            expand-mode="dialog"
            :items="mapAuditDiffItemsToFieldDiff(record.items)"
            layout="inline"
            only-changed
            show-layout-toggle
            size="small"
          />
        </div>
      </div>
    </div>
  </section>
</template>
