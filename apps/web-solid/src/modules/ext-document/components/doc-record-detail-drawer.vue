<script lang="ts" setup>
import type { DocRecordDetailVO, DocRecordPageItemVO } from '../api/document';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Skeleton,
  Tag,
} from 'antdv-next';

import {
  downloadDocRecordArtifactApi,
  getDocRecordDetailApi,
} from '../api/document';
import {
  formatDocFileSize,
  resolveDocErrorMessage,
  resolveOperationTypeMeta,
  resolveRetentionLabel,
} from '../document-helper';

/**
 * VBen 文档处理与治理只读台账详情抽屉（640px）：
 * 展示源与产物 SHA-256、剥离口令后的参数摘要快照（纯文本 <pre> 安全渲染）与链路追踪号。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface DocRecordDetailDrawerData {
  recordId: string;
}

defineOptions({ name: 'DocRecordDetailDrawer' });

const emit = defineEmits<{
  preview: [record: DocRecordPageItemVO];
}>();

const loading = ref(false);
const downloading = ref(false);
const errorMessage = ref('');
const detail = ref<DocRecordDetailVO | null>(null);
let loadSeq = 0;

const formattedSnapshot = computed(() => {
  const raw = detail.value?.paramsSnapshotJson?.trim();
  if (!raw) {
    return '无参数快照记录';
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
});

const [Drawer, drawerApi] = useVbenDrawer<DocRecordDetailDrawerData>({
  class: 'w-[640px]',
  destroyOnClose: true,
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      loadSeq += 1;
      detail.value = null;
      errorMessage.value = '';
      loading.value = false;
      return;
    }
    const data = drawerApi.getData() as DocRecordDetailDrawerData | undefined;
    if (!data?.recordId) {
      return;
    }
    await loadDetail(data.recordId);
  },
  showCancelButton: true,
  showConfirmButton: false,
  title: '文档处理与治理台账详情',
});

async function loadDetail(recordId: string): Promise<void> {
  const currentSeq = ++loadSeq;
  loading.value = true;
  errorMessage.value = '';
  try {
    const loaded = await getDocRecordDetailApi(recordId);
    if (currentSeq !== loadSeq) {
      return;
    }
    detail.value = loaded;
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    errorMessage.value = resolveDocErrorMessage(error, '加载归档台账详情失败');
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleDownload(): Promise<void> {
  if (!detail.value?.canDownload || downloading.value) {
    return;
  }
  downloading.value = true;
  try {
    await downloadDocRecordArtifactApi(
      detail.value.id,
      detail.value.artifactFilename,
    );
    message.success(
      `已触发下载：${detail.value.artifactFilename || detail.value.recordNo}`,
    );
  } catch (error) {
    message.error(resolveDocErrorMessage(error, '下载产物失败，请稍后重试'));
  } finally {
    downloading.value = false;
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="doc-record-detail-drawer">
      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
      <Alert
        v-else-if="errorMessage"
        :closable="false"
        show-icon
        :title="errorMessage"
        type="error"
      />
      <template v-else-if="detail">
        <div class="flex flex-wrap items-center justify-end gap-2">
          <Button
            v-if="detail.canPreview && !detail.artifactCleaned"
            html-type="button"
            size="small"
            @click="emit('preview', detail)"
          >
            在线预览
          </Button>
          <Button
            v-if="detail.canDownload && !detail.artifactCleaned"
            html-type="button"
            :loading="downloading"
            size="small"
            type="primary"
            @click="handleDownload"
          >
            下载产物
          </Button>
        </div>

        <Descriptions bordered :column="1" size="small">
          <DescriptionsItem label="记录编号">
            <span class="font-mono text-xs">{{ detail.recordNo }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="操作类型">
            <Tag :color="resolveOperationTypeMeta(detail.operationType).color">
              {{ resolveOperationTypeMeta(detail.operationType).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="操作人">
            {{ detail.operatorUsername || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="源文件名">
            {{ detail.sourceFilename || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="源 SHA-256">
            <span class="break-all font-mono text-xs">{{
              detail.sourceSha256 || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="产物文件名">
            {{ detail.artifactFilename || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="产物大小 / 页数">
            <span class="tabular-nums">
              {{ formatDocFileSize(detail.artifactFileSize) }} /
              {{ detail.pageCount }} 页
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="产物 SHA-256">
            <span class="break-all font-mono text-xs">{{
              detail.artifactSha256 || '--'
            }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="保留策略">
            {{ resolveRetentionLabel(detail.retentionPolicy) }}
            <span
              v-if="detail.artifactExpireTime"
              class="text-muted-foreground ml-1 text-xs"
            >
              （到期：{{ detail.artifactExpireTime }}）
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="打印次数">
            <span
              class="tabular-nums"
              data-testid="doc-record-detail-print-count"
            >
              {{ detail.printCount ?? 0 }} 次
              <template v-if="detail.printPreset?.maxPrintCount">
                / 上限 {{ detail.printPreset.maxPrintCount }} 次
              </template>
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="末次打印时间">
            <span
              class="tabular-nums"
              data-testid="doc-record-detail-last-printed-at"
            >
              {{
                detail.lastPrintedAt
                  ? detail.lastPrintedBy
                    ? `${detail.lastPrintedAt}（${detail.lastPrintedBy}）`
                    : detail.lastPrintedAt
                  : '--'
              }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="追踪号 traceId">
            <span class="break-all font-mono text-xs">{{
              detail.traceId || '--'
            }}</span>
          </DescriptionsItem>
        </Descriptions>

        <div class="flex flex-col gap-1.5">
          <h3 class="text-foreground m-0 text-xs font-semibold">
            脱敏参数快照（已物理剥离全部 PDF 口令）
          </h3>
          <pre
            class="border-border bg-muted/30 text-foreground m-0 max-h-[260px] overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 font-mono text-xs"
            >{{ formattedSnapshot }}</pre>
        </div>
      </template>
    </div>
  </Drawer>
</template>
