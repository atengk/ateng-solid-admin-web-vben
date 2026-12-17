<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocOperationResultVO,
  DocRecordPageItemVO,
} from '../api/document';

import { computed, onMounted, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, TabPane, Tabs, Tag } from 'antdv-next';

import { useAuthStore } from '#/store';

import { DOC_PERMS, getDocCapabilitiesApi } from '../api/document';
import DocGovernWorkbenchTab from '../components/doc-govern-workbench-tab.vue';
import DocRecordPreviewModal from '../components/doc-record-preview-modal.vue';
import DocRecordTab from '../components/doc-record-tab.vue';
import DocSealTab from '../components/doc-seal-tab.vue';
import DocTemplateTab from '../components/doc-template-tab.vue';
import { DEFAULT_DOC_CAPABILITIES } from '../document-helper';

/**
 * VBen 文档中心单页四 Tab 控制台（ext/document/index · 菜单 63000）：
 * 统一承载文档模板管理、视觉印章库、PDF 治理工作台与生成/治理只读台账，
 * 启动时探测 Gotenberg 与异步批量能力，支持跨 Tab 二次治理联动与原生 Blob iframe 预览打印。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtDocument' });

type DocumentTabKey = 'govern' | 'records' | 'seals' | 'templates';

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const canQueryTemplate = computed(() =>
  hasAccessByCodes([DOC_PERMS.TEMPLATE_QUERY]),
);
const canQuerySeal = computed(() => hasAccessByCodes([DOC_PERMS.SEAL_QUERY]));
const canAccessGovern = computed(
  () =>
    hasAccessByCodes([DOC_PERMS.GOVERN_EXECUTE]) ||
    hasAccessByCodes([DOC_PERMS.GOVERN_DECRYPT]),
);
const canQueryRecord = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_QUERY]),
);
const canProbeCapabilities = computed(
  () => canQueryTemplate.value || hasAccessByCodes([DOC_PERMS.GOVERN_EXECUTE]),
);

const availableTabs = computed<DocumentTabKey[]>(() => {
  const keys: DocumentTabKey[] = [];
  if (canQueryTemplate.value) {
    keys.push('templates');
  }
  if (canQuerySeal.value) {
    keys.push('seals');
  }
  if (canAccessGovern.value) {
    keys.push('govern');
  }
  if (canQueryRecord.value) {
    keys.push('records');
  }
  return keys;
});

const activeTab = ref<DocumentTabKey>('templates');
const mountedTabs = ref<Record<DocumentTabKey, boolean>>({
  govern: false,
  records: false,
  seals: false,
  templates: false,
});

const capabilities = ref<DocCapabilitiesVO>({ ...DEFAULT_DOC_CAPABILITIES });
const capabilitiesLoaded = ref(false);
const recordTabRef = ref<InstanceType<typeof DocRecordTab> | null>(null);
const pendingRegovernRecord = ref<DocRecordPageItemVO | null>(null);

const previewOpen = ref(false);
const previewRecord = ref<DocRecordPageItemVO | null>(null);

async function loadCapabilities(): Promise<void> {
  if (!canProbeCapabilities.value) {
    capabilitiesLoaded.value = true;
    return;
  }
  try {
    const data = await getDocCapabilitiesApi();
    if (data) {
      capabilities.value = { ...DEFAULT_DOC_CAPABILITIES, ...data };
    }
  } catch {
    capabilities.value = { ...DEFAULT_DOC_CAPABILITIES };
  } finally {
    capabilitiesLoaded.value = true;
  }
}

function buildPreviewRecordFromResult(
  result: DocOperationResultVO,
): DocRecordPageItemVO {
  return {
    artifactCleaned: false,
    artifactContentType: result.contentType,
    artifactExpireTime: result.artifactExpireTime ?? null,
    artifactFilename: result.filename,
    artifactFileSize: result.fileSize,
    artifactSha256: result.sha256,
    canDownload: true,
    canPreview: true,
    canRegovern: result.contentType.toLowerCase().includes('pdf'),
    createTime: '',
    durationMs: 0,
    id: result.recordId,
    operationType: result.operationType,
    operatorUserId: authStore.profile?.userId ?? '0',
    operatorUsername: authStore.profile?.username ?? '',
    pageCount: result.pageCount,
    recordNo: result.recordNo,
    retentionPolicy: result.retentionPolicy,
    status: 'SUCCESS',
  };
}

function openPreviewForRecord(record: DocRecordPageItemVO): void {
  previewRecord.value = record;
  previewOpen.value = true;
}

function openPreviewForResult(result: DocOperationResultVO): void {
  openPreviewForRecord(buildPreviewRecordFromResult(result));
}

async function handleRecordCreated(): Promise<void> {
  if (mountedTabs.value.records && recordTabRef.value) {
    await recordTabRef.value.refresh();
  }
}

function handleRegovernFromRecord(record: DocRecordPageItemVO): void {
  if (!canAccessGovern.value) {
    return;
  }
  pendingRegovernRecord.value = record;
  activeTab.value = 'govern';
  mountedTabs.value.govern = true;
}

function handleRegovernConsumed(): void {
  pendingRegovernRecord.value = null;
}

watch(
  availableTabs,
  (tabs) => {
    const first = tabs[0];
    if (!first) {
      return;
    }
    if (!tabs.includes(activeTab.value)) {
      activeTab.value = first;
    }
  },
  { immediate: true },
);

watch(
  activeTab,
  (tab) => {
    if (!availableTabs.value.includes(tab)) {
      return;
    }
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);

onMounted(() => {
  void loadCapabilities();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="ext-document-page"
    >
      <header
        class="bg-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3"
      >
        <div class="flex flex-col gap-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-foreground m-0 text-base font-semibold">
              文档中心
            </h1>
            <Tag
              :color="capabilities.pdfConvertAvailable ? 'success' : 'warning'"
              data-testid="ext-document-gotenberg-badge"
            >
              <span class="inline-flex items-center gap-1">
                <IconifyIcon
                  class="size-3.5"
                  :icon="
                    capabilities.pdfConvertAvailable
                      ? 'ep:circle-check'
                      : 'ep:warning'
                  "
                />
                {{
                  capabilities.pdfConvertAvailable
                    ? '转 PDF 服务已就绪'
                    : '未连接 Gotenberg'
                }}
              </span>
            </Tag>
          </div>
          <p class="text-muted-foreground m-0 text-xs">
            <template
              v-if="capabilitiesLoaded && !capabilities.pdfConvertAvailable"
            >
              当前未连接外置文档转换器，Word 套打仅输出 .docx，纯 PDF
              治理不受影响。
            </template>
            <template v-else>
              安全禁用表达式套打、双域视觉印章、固定六步 PDF
              保护治理与三档正交归档台账。
            </template>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Tag>
            {{
              capabilities.asyncBatchAvailable
                ? `异步批量上限 ${capabilities.asyncBatchMaxCount} 份`
                : `同步批量上限 ${capabilities.syncBatchMaxCount} 份`
            }}
          </Tag>
          <Button
            v-if="canProbeCapabilities"
            html-type="button"
            size="small"
            @click="loadCapabilities"
          >
            刷新能力状态
          </Button>
        </div>
      </header>

      <template v-if="availableTabs.length > 0">
        <div class="bg-card shrink-0 rounded-md px-4 pt-1">
          <Tabs
            v-model:active-key="activeTab"
            class="ext-document-tabs"
            data-testid="ext-document-tabs"
          >
            <TabPane v-if="canQueryTemplate" key="templates">
              <template #tab>
                <div data-testid="ext-document-tab-templates">文档模板管理</div>
              </template>
            </TabPane>

            <TabPane v-if="canQuerySeal" key="seals">
              <template #tab>
                <span data-testid="ext-document-tab-seals">视觉印章库</span>
              </template>
            </TabPane>

            <TabPane v-if="canAccessGovern" key="govern">
              <template #tab>
                <div data-testid="ext-document-tab-govern">PDF 治理工作台</div>
              </template>
            </TabPane>

            <TabPane v-if="canQueryRecord" key="records">
              <template #tab>
                <div data-testid="ext-document-tab-records">生成与治理台账</div>
              </template>
            </TabPane>
          </Tabs>
        </div>

        <div class="min-h-0 flex-1 overflow-hidden">
          <div
            v-if="canQueryTemplate && mountedTabs.templates"
            v-show="activeTab === 'templates'"
            class="h-full"
          >
            <DocTemplateTab
              :capabilities="capabilities"
              @preview-result="openPreviewForResult"
              @record-created="handleRecordCreated"
            />
          </div>

          <div
            v-if="canQuerySeal && mountedTabs.seals"
            v-show="activeTab === 'seals'"
            class="h-full"
          >
            <DocSealTab :capabilities="capabilities" />
          </div>

          <div
            v-if="canAccessGovern && mountedTabs.govern"
            v-show="activeTab === 'govern'"
            class="h-full"
          >
            <DocGovernWorkbenchTab
              :capabilities="capabilities"
              :initial-source-record="pendingRegovernRecord"
              @initial-source-consumed="handleRegovernConsumed"
              @preview-result="openPreviewForResult"
              @record-created="handleRecordCreated"
            />
          </div>

          <div
            v-if="canQueryRecord && mountedTabs.records"
            v-show="activeTab === 'records'"
            class="h-full"
          >
            <DocRecordTab
              ref="recordTabRef"
              @preview="openPreviewForRecord"
              @regovern="handleRegovernFromRecord"
            />
          </div>
        </div>
      </template>

      <div
        v-else
        class="bg-card text-muted-foreground flex flex-1 items-center justify-center rounded-md p-8 text-sm"
      >
        当前账号暂无文档中心访问权限。
      </div>

      <DocRecordPreviewModal
        v-model:open="previewOpen"
        :record="previewRecord"
      />
    </div>
  </Page>
</template>

<style scoped>
.ext-document-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-document-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-document-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
