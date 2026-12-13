<script lang="ts" setup>
import type {
  OpenAppVO,
  OpenCallLogPageQuery,
  OpenCallLogVO,
} from '../api/open-platform';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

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

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  getOpenCallLogDetailApi,
  getOpenCallLogPageApi,
} from '../api/open-platform';
import {
  createOpenCallLogColumns,
  createOpenCallLogSearchSchema,
} from '../open-platform-config';
import {
  formatDurationMs,
  normalizeCallLogSearchQuery,
  resolveBizCodeTagColor,
  resolveHttpStatusTagColor,
} from '../open-platform-helper';

/**
 * VBen 入站开放 API 调用审计日志只读页签（Tab 3）：
 * 仅展示调用元数据、状态码与耗时摘要，严禁展示请求正文明文或 HMAC 签名串。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'OpenCallLogTab' });

const props = defineProps<{
  /** 开放应用筛选项列表 */
  appOptions: readonly OpenAppVO[];
}>();

const detail = ref<null | OpenCallLogVO>(null);
const detailLoading = ref(false);
const detailError = ref('');
let openSeq = 0;

function clearDetailState(): void {
  openSeq += 1;
  detail.value = null;
  detailLoading.value = false;
  detailError.value = '';
}

const [DetailDrawer, detailDrawerApi] = useVbenDrawer<{ logId: string }>({
  cancelText: '关闭',
  class: 'w-[620px]',
  destroyOnClose: true,
  onClosed: () => {
    clearDetailState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = detailDrawerApi.getData();
    const targetId = data?.logId?.trim();
    clearDetailState();
    if (!targetId) {
      detailError.value = '缺少调用日志主键，无法加载详情';
      return;
    }
    const currentSeq = openSeq;
    detailLoading.value = true;
    void getOpenCallLogDetailApi(targetId)
      .then((loaded) => {
        if (currentSeq !== openSeq) {
          return;
        }
        detail.value = loaded;
      })
      .catch((error) => {
        if (currentSeq !== openSeq) {
          return;
        }
        detailError.value = resolveContextualErrorMessage(
          error,
          '加载开放 API 调用日志详情失败，请稍后重试',
        );
      })
      .finally(() => {
        if (currentSeq === openSeq) {
          detailLoading.value = false;
        }
      });
  },
  showConfirmButton: false,
  title: '入站 API 调用审计详情',
});

const [Grid, gridApi] = useVbenVxeGrid<OpenCallLogVO, OpenCallLogPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createOpenCallLogSearchSchema(props.appOptions),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOpenCallLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeCallLogSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getOpenCallLogPageApi(
            query as OpenCallLogPageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

function openDetailDrawer(row: OpenCallLogVO): void {
  detailDrawerApi.setData({ logId: row.id }).open();
}

watch(
  () => props.appOptions,
  (apps) => {
    void gridApi.formApi?.updateSchema?.([
      {
        componentProps: {
          options: apps.map((item) => ({
            label: item.appName,
            value: item.id,
          })),
        },
        fieldName: 'appId',
      },
    ]);
  },
  { deep: true },
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="open-call-log-table">
        <template #createTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.createTime || '--' }}
          </span>
        </template>

        <template #appKey="{ row }">
          <span class="text-foreground font-mono text-xs">{{
            row.appKey
          }}</span>
        </template>

        <template #requestPath="{ row }">
          <div class="flex items-center gap-1.5">
            <Tag class="shrink-0 font-mono" color="default">
              {{ row.httpMethod }}
            </Tag>
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.requestPath"
            >
              {{ row.requestPath }}
            </span>
          </div>
        </template>

        <template #clientIp="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.clientIp || '--' }}
          </span>
        </template>

        <template #httpStatus="{ row }">
          <Tag
            class="tabular-nums"
            :color="resolveHttpStatusTagColor(row.httpStatus)"
          >
            {{ row.httpStatus }}
          </Tag>
        </template>

        <template #bizCode="{ row }">
          <Tag
            class="tabular-nums"
            :color="resolveBizCodeTagColor(row.bizCode)"
          >
            {{ row.bizCode }}
          </Tag>
        </template>

        <template #durationMs="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ formatDurationMs(row.durationMs) }}
          </span>
        </template>

        <template #actions="{ row }">
          <Button
            class="px-1.5 whitespace-nowrap"
            :data-testid="`open-call-log-detail-btn-${row.id}`"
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
    </div>

    <DetailDrawer>
      <div
        class="flex flex-col gap-3"
        data-testid="open-call-log-detail-drawer"
      >
        <Alert
          v-if="detailError"
          data-testid="open-call-log-detail-error"
          show-icon
          :title="detailError"
          type="error"
          variant="outlined"
        />

        <Skeleton v-if="detailLoading" active :paragraph="{ rows: 6 }" />

        <Descriptions v-else-if="detail" bordered :column="2" size="small">
          <DescriptionsItem label="日志 ID">
            <span class="font-mono text-xs">{{ detail.id }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="应用 ID">
            <span class="font-mono text-xs">{{ detail.appId }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="AppKey">
            <span class="text-foreground font-mono text-xs">{{
              detail.appKey
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="客户端 IP">
            <span class="font-mono text-xs">{{ detail.clientIp || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="请求方法与路径" :span="2">
            <span class="text-foreground font-mono text-xs">
              {{ detail.httpMethod }} {{ detail.requestPath }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="HTTP 状态码">
            <Tag
              class="tabular-nums"
              :color="resolveHttpStatusTagColor(detail.httpStatus)"
            >
              {{ detail.httpStatus }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="业务结果码">
            <Tag
              class="tabular-nums"
              :color="resolveBizCodeTagColor(detail.bizCode)"
            >
              {{ detail.bizCode }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="服务端耗时">
            <span class="tabular-nums">{{
              formatDurationMs(detail.durationMs)
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="调用时间">
            <span class="tabular-nums">{{ detail.createTime || '--' }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="TraceId" :span="2">
            <span class="text-muted-foreground font-mono text-xs">{{
              detail.traceId || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="失败原因摘要" :span="2">
            <span
              :class="
                detail.errorMsg ? 'text-destructive' : 'text-muted-foreground'
              "
            >
              {{ detail.errorMsg || '无异常' }}
            </span>
          </DescriptionsItem>
        </Descriptions>
      </div>
    </DetailDrawer>
  </div>
</template>
