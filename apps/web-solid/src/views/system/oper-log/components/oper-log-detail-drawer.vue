<script lang="ts" setup>
import type { OperLogDetailVO } from '#/api';
import type { SolidOperLogDetailSlotProps } from '#/extensions';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Skeleton,
} from 'antdv-next';

import { getOperLogDetailApi, resolveContextualErrorMessage } from '#/api';
import { DictTag } from '#/components';
import { SolidSlotOutlet } from '#/extensions';
import { preloadDicts } from '#/utils';

import {
  copyAuditText,
  formatAuditClientEnv,
  formatAuditOperator,
  formatAuditPayload,
} from '../../log/log-helper';

/**
 * 操作审计日志只读详情抽屉（`720px`）：
 * 展示操作摘要信息、2 空格美化并限高滚动脱敏 JSON 载荷，支持一键复制追踪流水号与失败异常摘要展示。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'OperLogDetailDrawer' });

/** 操作日志详情抽屉打开入参 */
export interface OperLogDetailDrawerData {
  /** 操作日志雪花主键 */
  logId: string;
}

const detail = ref<null | OperLogDetailVO>(null);
const loading = ref(false);
const loadError = ref('');
const expandedPanels = reactive<
  Record<'extraJson' | 'requestParams' | 'responseResult', boolean>
>({
  extraJson: false,
  requestParams: false,
  responseResult: false,
});
let openSeq = 0;

interface PayloadPanelConfig {
  formatted: string;
  key: 'extraJson' | 'requestParams' | 'responseResult';
  raw: null | string | undefined;
  testId: string;
  title: string;
}

const operLogSlotProps = computed<Record<string, unknown>>(() => {
  const payload: SolidOperLogDetailSlotProps = {
    module: detail.value?.module ?? null,
    operLogId: detail.value?.id,
    traceId: detail.value?.traceId ?? null,
  };
  return { ...payload };
});

const payloadPanels = computed<PayloadPanelConfig[]>(() => {
  const current = detail.value;
  if (!current) {
    return [];
  }
  const req = formatAuditPayload(current.requestParams);
  const res = formatAuditPayload(current.responseResult);
  const panels: PayloadPanelConfig[] = [
    {
      formatted: req.formatted,
      key: 'requestParams',
      raw: current.requestParams,
      testId: 'oper-log-req-params',
      title: '请求参数（已脱敏）',
    },
    {
      formatted: res.formatted,
      key: 'responseResult',
      raw: current.responseResult,
      testId: 'oper-log-res-result',
      title: '响应结果',
    },
  ];
  if (current.extraJson?.trim()) {
    const extra = formatAuditPayload(current.extraJson);
    panels.push({
      formatted: extra.formatted,
      key: 'extraJson',
      raw: current.extraJson,
      testId: 'oper-log-extra-json',
      title: '扩展信息',
    });
  }
  return panels;
});

function clearDetailState(): void {
  detail.value = null;
  loading.value = false;
  loadError.value = '';
  expandedPanels.requestParams = false;
  expandedPanels.responseResult = false;
  expandedPanels.extraJson = false;
}

const [Drawer, drawerApi] = useVbenDrawer<OperLogDetailDrawerData>({
  cancelText: '关闭',
  class: 'w-[720px]',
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
  title: '操作审计日志详情',
});

async function loadDetail(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = drawerApi.getData();

  clearDetailState();
  const targetId = data?.logId?.trim();
  if (!targetId) {
    loadError.value = '缺少操作日志标识，无法加载详情';
    return;
  }

  loading.value = true;
  try {
    const [, loaded] = await Promise.all([
      preloadDicts(['operateType', 'logStatus']),
      getOperLogDetailApi(targetId),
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
      '加载操作日志详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="oper-log-detail-body">
      <Alert
        v-if="loadError"
        data-testid="oper-log-detail-error"
        show-icon
        :title="loadError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="detail">
        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="日志 ID">
            <span class="font-mono">{{ detail.id }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="TraceId">
            <span class="inline-flex items-center gap-1.5">
              <span class="font-mono">{{ detail.traceId || '--' }}</span>
              <Button
                v-if="detail.traceId"
                data-testid="oper-log-copy-trace"
                size="small"
                type="link"
                @click="copyAuditText(detail.traceId, 'TraceId')"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制
              </Button>
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="操作模块">
            {{ detail.module || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="操作类型">
            <DictTag code="operateType" :value="detail.operateType" />
          </DescriptionsItem>
          <DescriptionsItem label="请求方式">
            <span class="font-mono">{{ detail.requestMethod || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="请求路径">
            <span class="font-mono break-all">
              {{ detail.requestUrl || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="操作人员">
            {{ formatAuditOperator(detail.userName, detail.userId) }}
          </DescriptionsItem>
          <DescriptionsItem label="客户端 IP">
            <span class="font-mono tabular-nums">
              {{ detail.clientIp || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="操作地点">
            {{ detail.operateLocation || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="浏览器 / 系统">
            {{ formatAuditClientEnv(detail.browser, detail.os) }}
          </DescriptionsItem>
          <DescriptionsItem label="执行耗时">
            <span class="tabular-nums">
              {{
                typeof detail.costTime === 'number'
                  ? `${detail.costTime} ms`
                  : '--'
              }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="执行状态">
            <DictTag code="logStatus" :value="detail.status" />
          </DescriptionsItem>
          <DescriptionsItem label="操作时间" :span="2">
            <span class="tabular-nums">{{ detail.operateTime || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="操作描述" :span="2">
            {{ detail.description || '--' }}
          </DescriptionsItem>
        </Descriptions>

        <SolidSlotOutlet
          :slot-props="operLogSlotProps"
          target="oper-log-detail"
        />

        <div
          v-for="panel in payloadPanels"
          :key="panel.key"
          class="flex flex-col gap-2 rounded-md border border-border bg-muted/20 p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-foreground">
              {{ panel.title }}
            </span>
            <div v-if="panel.raw?.trim()" class="flex items-center gap-1">
              <Button
                :data-testid="`${panel.testId}-copy`"
                size="small"
                type="link"
                @click="copyAuditText(panel.formatted, panel.title)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制
              </Button>
              <Button
                :data-testid="`${panel.testId}-toggle`"
                size="small"
                type="link"
                @click="expandedPanels[panel.key] = !expandedPanels[panel.key]"
              >
                {{ expandedPanels[panel.key] ? '收起' : '展开完整' }}
              </Button>
            </div>
          </div>
          <pre
            :class="expandedPanels[panel.key] ? 'max-h-none' : 'max-h-[240px]'"
            :data-testid="panel.testId"
            class="m-0 overflow-auto rounded bg-card p-2.5 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground"
            >{{ panel.formatted }}</pre>
        </div>

        <Alert
          v-if="detail.status === 1 && detail.errorMsg"
          data-testid="oper-log-error-msg"
          show-icon
          title="失败异常摘要"
          type="error"
          variant="outlined"
        >
          <template #description>
            <p
              class="m-0 max-h-[160px] overflow-auto leading-relaxed break-all whitespace-pre-wrap"
            >
              {{ detail.errorMsg }}
            </p>
          </template>
        </Alert>
      </template>
    </div>
  </Drawer>
</template>
