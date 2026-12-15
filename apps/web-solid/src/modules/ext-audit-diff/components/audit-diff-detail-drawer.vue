<script lang="ts" setup>
import type { AuditDiffDetailVO } from '../api/audit-diff';
import type { FieldDiffItem } from '../audit-diff-helper';

import { computed, inject, ref } from 'vue';
import { routerKey } from 'vue-router';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Skeleton,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { DictTag } from '#/components';
import { preloadDicts } from '#/utils';
import { copyAuditText } from '#/views/system/log/log-helper';

import { getAuditDiffDetailApi } from '../api/audit-diff';
import {
  AUDIT_DIFF_PERMS,
  formatAuditDiffChangedCount,
  formatAuditDiffOperatorLabel,
  formatAuditDiffRunAsLabel,
  mapAuditDiffItemsToFieldDiff,
} from '../audit-diff-helper';
import FieldDiffTable from './field-diff-table.vue';

/**
 * 数据变更审计完整只读详情抽屉（`880px`）：
 * 展示业务对象元数据、代理操作人快照与 `TraceId` 双向跳转操作日志入口，
 * 下方使用自建 `<FieldDiffTable>` 默认分列四栏对照与弹窗全文对比。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'AuditDiffDetailDrawer' });

/** 数据变更审计详情抽屉入参 */
export interface AuditDiffDetailDrawerData {
  /** 审计记录雪花主键 ID */
  diffId: string;
}

const router = inject(routerKey, null);
const { hasAccessByCodes } = useAccess();

const detail = ref<AuditDiffDetailVO | null>(null);
const loading = ref(false);
const loadError = ref('');
let openSeq = 0;

const diffItems = computed<FieldDiffItem[]>(() =>
  mapAuditDiffItemsToFieldDiff(detail.value?.items),
);

const canJumpOperLog = computed<boolean>(() => {
  const cleanTrace = detail.value?.traceId?.trim();
  return Boolean(
    cleanTrace && hasAccessByCodes([AUDIT_DIFF_PERMS.OPER_LOG_LIST]),
  );
});

function clearDetailState(): void {
  detail.value = null;
  loading.value = false;
  loadError.value = '';
}

const [Drawer, drawerApi] = useVbenDrawer<AuditDiffDetailDrawerData>({
  cancelText: '关闭',
  class: 'w-[880px]',
  destroyOnClose: true,
  onClosed: () => {
    clearDetailState();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void loadDetail();
    }
  },
  showConfirmButton: false,
  title: '数据变更审计详情',
});

async function loadDetail(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = drawerApi.getData();

  clearDetailState();
  const targetId = data?.diffId?.trim();
  if (!targetId) {
    loadError.value = '缺少变更审计标识，无法加载详情';
    return;
  }

  loading.value = true;
  try {
    const [, loaded] = await Promise.all([
      preloadDicts(['operateType']),
      getAuditDiffDetailApi(targetId),
    ]);
    if (currentSeq !== openSeq) {
      return;
    }
    detail.value = loaded;
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载数据变更审计详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}

async function handleJumpOperLog(): Promise<void> {
  const cleanTrace = detail.value?.traceId?.trim();
  if (!cleanTrace || !canJumpOperLog.value || !router) {
    return;
  }
  await drawerApi.close();
  await router.push({
    path: '/system/oper-log',
    query: { traceId: cleanTrace },
  });
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="audit-diff-detail-drawer">
      <Alert
        v-if="loadError"
        data-testid="audit-diff-detail-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="detail">
        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="业务类型">
            <div class="flex flex-wrap items-center gap-1.5">
              <Tag class="m-0" color="processing">
                {{ detail.bizName || detail.bizType }}
              </Tag>
              <span class="font-mono text-xs text-muted-foreground">
                {{ detail.bizType }}
              </span>
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="业务主键">
            <span class="font-mono">{{ detail.bizId || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="业务对象">
            {{ detail.bizLabel || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="操作类型">
            <DictTag code="operateType" :value="detail.operateType" />
          </DescriptionsItem>
          <DescriptionsItem label="操作人员">
            <div class="flex flex-wrap items-center gap-1.5">
              <span>
                {{
                  formatAuditDiffOperatorLabel(
                    detail.operatorUserName,
                    detail.operatorUserId,
                  )
                }}
              </span>
              <Tag v-if="detail.runAs" class="m-0" color="warning">
                {{ formatAuditDiffRunAsLabel(detail.originalUserId) }}
              </Tag>
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="发生时间">
            <span class="tabular-nums">{{ detail.occurredAt || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="变更摘要" :span="2">
            {{ detail.changeSummary || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="TraceId" :span="2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono break-all text-foreground">
                {{ detail.traceId || '--' }}
              </span>
              <Button
                v-if="detail.traceId?.trim()"
                data-testid="audit-diff-copy-trace"
                size="small"
                type="link"
                @click="copyAuditText(detail.traceId, 'TraceId')"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制
              </Button>
              <Button
                v-if="canJumpOperLog"
                data-testid="audit-diff-jump-oper-log"
                size="small"
                type="link"
                @click="handleJumpOperLog"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:link" />
                </template>
                查看关联操作日志
              </Button>
            </div>
          </DescriptionsItem>
        </Descriptions>

        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-medium text-foreground">
              字段级变更对比明细
            </span>
            <div class="flex items-center gap-2">
              <Tag v-if="detail.truncated" class="m-0" color="warning">
                服务端已按上限截断
              </Tag>
              <span class="text-xs text-muted-foreground tabular-nums">
                {{
                  formatAuditDiffChangedCount(
                    detail.changedCount,
                    detail.totalChangedCount,
                    detail.truncated,
                  )
                }}
                项变更
              </span>
            </div>
          </div>

          <FieldDiffTable
            expand-mode="dialog"
            :items="diffItems"
            layout="split"
            show-layout-toggle
            size="small"
          />
        </div>
      </template>
    </div>
  </Drawer>
</template>
