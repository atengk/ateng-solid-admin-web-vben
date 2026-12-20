<script lang="ts" setup>
import type {
  AiKbChunkVO,
  AiKbDocVO,
  AiKbPageItemVO,
  AiKbSearchTestVO,
  AiModelOptionVO,
} from '../api/types';

import { computed, reactive, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  message,
  Modal,
  Progress,
  RadioButton,
  RadioGroup,
  Select,
  Switch,
  Table,
  TabPane,
  Tabs,
  Tag,
  TextArea,
  Tooltip,
} from 'antdv-next';

import {
  AI_KB_DOC_STATUS_META,
  AI_PERMS,
  formatAiFileSize,
  resolveAiErrorMessage,
} from '../ai-helper';
import {
  createAiKbDocManualApi,
  deleteAiKbDocApi,
  getAiKbChunkPageApi,
  getAiKbDocPageApi,
  getAiModelOptionsApi,
  retryAiKbDocApi,
  searchTestAiKbApi,
  updateAiKbChunkApi,
} from '../api/ai';
import { useAiKbUpload } from '../composables/use-ai-kb-upload';

/**
 * 知识库详情三页签抽屉（文档管理三模上传 + 手工 FAQ / 切片检视与重算 / 召回命中对比测试）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiKbDetailDrawer' });

const props = defineProps<{
  kb: AiKbPageItemVO | null;
  open: boolean;
}>();

const emit = defineEmits<{
  changed: [];
  'update:open': [value: boolean];
}>();

const { hasAccessByCodes } = useAccess();
const kbUpload = useAiKbUpload();

const canManageKb = computed(() => hasAccessByCodes([AI_PERMS.KB_MANAGE]));
const isRebuilding = computed(() => props.kb?.rebuildStatus === 'REBUILDING');

const activeTab = ref('docs');
const docs = ref<AiKbDocVO[]>([]);
const docsLoading = ref(false);
const fileInputRef = ref<HTMLInputElement | null>(null);

const manualModalOpen = ref(false);
const manualSaving = ref(false);
const manualForm = reactive<{
  content: string;
  docName: string;
  fileFormat: 'MD' | 'TXT';
}>({
  content: '',
  docName: '',
  fileFormat: 'MD',
});

const selectedDocId = ref<string | undefined>(undefined);
const chunks = ref<AiKbChunkVO[]>([]);
const chunksLoading = ref(false);
const editingChunk = ref<AiKbChunkVO | null>(null);
const chunkModalOpen = ref(false);
const chunkDraft = ref('');
const chunkSaving = ref(false);

const rerankModels = ref<AiModelOptionVO[]>([]);
const searchQuery = ref('');
const searchTopK = ref(5);
const searchRerankModelId = ref<string | undefined>(undefined);
const searchLoading = ref(false);
const searchResult = ref<AiKbSearchTestVO | null>(null);

const docSelectOptions = computed(() =>
  docs.value.map((doc) => ({
    label: `${doc.docName} (${doc.chunkCount})`,
    value: doc.id,
  })),
);
const rerankModelSelectOptions = computed(() =>
  rerankModels.value.map((m) => ({
    label: m.modelName,
    value: m.id,
  })),
);

const docColumns = [
  { dataIndex: 'docName', ellipsis: true, key: 'docName', title: '文档名称' },
  { dataIndex: 'fileFormat', key: 'fileFormat', title: '格式', width: 72 },
  { dataIndex: 'fileSize', key: 'fileSize', title: '体积', width: 88 },
  {
    dataIndex: 'parseStatus',
    key: 'parseStatus',
    title: '解析状态',
    width: 108,
  },
  {
    align: 'right' as const,
    dataIndex: 'chunkCount',
    key: 'chunkCount',
    title: '切片',
    width: 68,
  },
  { key: 'action', title: '操作', width: 170 },
];

const chunkColumns = [
  { dataIndex: 'chunkNo', key: 'chunkNo', title: '#', width: 56 },
  { dataIndex: 'content', ellipsis: true, key: 'content', title: '切片正文' },
  {
    align: 'right' as const,
    dataIndex: 'tokenCount',
    key: 'tokenCount',
    title: 'Tokens',
    width: 76,
  },
  { dataIndex: 'enabled', key: 'enabled', title: '启用', width: 76 },
  { key: 'action', title: '操作', width: 76 },
];

function asDocRow(record: unknown): AiKbDocVO {
  return record as AiKbDocVO;
}

function asChunkRow(record: unknown): AiKbChunkVO {
  return record as AiKbChunkVO;
}

async function loadDocs(): Promise<void> {
  if (!props.kb) {
    docs.value = [];
    return;
  }
  docsLoading.value = true;
  try {
    const page = await getAiKbDocPageApi(props.kb.id, {
      current: 1,
      size: 50,
    });
    docs.value = page.records;
    if (!selectedDocId.value && page.records[0]) {
      selectedDocId.value = page.records[0].id;
    }
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载文档列表失败'));
  } finally {
    docsLoading.value = false;
  }
}

async function loadChunks(): Promise<void> {
  if (!selectedDocId.value) {
    chunks.value = [];
    return;
  }
  chunksLoading.value = true;
  try {
    const page = await getAiKbChunkPageApi(selectedDocId.value, {
      current: 1,
      size: 50,
    });
    chunks.value = page.records;
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载切片列表失败'));
  } finally {
    chunksLoading.value = false;
  }
}

async function loadRerankOptions(): Promise<void> {
  try {
    rerankModels.value = await getAiModelOptionsApi('RERANK');
  } catch {
    rerankModels.value = [];
  }
}

function triggerFilePicker(): void {
  if (!canManageKb.value || isRebuilding.value || kbUpload.uploading.value) {
    return;
  }
  fileInputRef.value?.click();
}

async function handleFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !props.kb) {
    return;
  }
  const doc = await kbUpload.uploadDocument(props.kb.id, file);
  if (doc) {
    message.success(`文档「${doc.docName}」已提交解析切片`);
    await loadDocs();
    emit('changed');
  } else if (kbUpload.errorMessage.value) {
    message.error(kbUpload.errorMessage.value);
  }
}

async function handleSubmitManualDoc(): Promise<void> {
  if (!props.kb || !manualForm.docName.trim() || !manualForm.content.trim()) {
    message.warning('请填写文档标题与正文内容');
    return;
  }
  manualSaving.value = true;
  try {
    await createAiKbDocManualApi(props.kb.id, {
      content: manualForm.content,
      docName: manualForm.docName.trim(),
      fileFormat: manualForm.fileFormat,
    });
    message.success('手工 FAQ 文档已入库');
    manualModalOpen.value = false;
    await loadDocs();
    emit('changed');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '录入 FAQ 文档失败'));
  } finally {
    manualSaving.value = false;
  }
}

async function handleRetryDoc(doc: AiKbDocVO): Promise<void> {
  try {
    await retryAiKbDocApi(doc.id);
    message.success('已重新提交解析任务');
    await loadDocs();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '重试解析失败'));
  }
}

function handleDeleteDoc(doc: AiKbDocVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除文档「${doc.docName}」及其全部切片向量吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiKbDocApi(doc.id);
        if (selectedDocId.value === doc.id) {
          selectedDocId.value = undefined;
          chunks.value = [];
        }
        message.success('已删除文档');
        await loadDocs();
        emit('changed');
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除文档失败'));
      }
    },
    title: '删除文档确认',
  });
}

function viewDocChunks(doc: AiKbDocVO): void {
  selectedDocId.value = doc.id;
  activeTab.value = 'chunks';
  void loadChunks();
}

async function handleToggleChunkEnabled(
  chunk: AiKbChunkVO,
  enabled: boolean,
): Promise<void> {
  try {
    await updateAiKbChunkApi(chunk.id, { enabled });
    chunk.enabled = enabled;
    message.success(enabled ? '已启用切片' : '已停用切片');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '切换切片状态失败'));
  }
}

function openChunkEdit(chunk: AiKbChunkVO): void {
  editingChunk.value = chunk;
  chunkDraft.value = chunk.content;
  chunkModalOpen.value = true;
}

async function handleSaveChunkContent(): Promise<void> {
  if (!editingChunk.value || !chunkDraft.value.trim()) {
    message.warning('切片正文不能为空');
    return;
  }
  chunkSaving.value = true;
  try {
    const updated = await updateAiKbChunkApi(editingChunk.value.id, {
      content: chunkDraft.value,
    });
    editingChunk.value.content = updated.content;
    editingChunk.value.tokenCount = updated.tokenCount;
    chunkModalOpen.value = false;
    message.success('切片正文已保存并重算向量');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存切片失败'));
  } finally {
    chunkSaving.value = false;
  }
}

async function runSearchTest(): Promise<void> {
  if (!props.kb || !searchQuery.value.trim()) {
    message.warning('请输入召回测试问题');
    return;
  }
  searchLoading.value = true;
  try {
    searchResult.value = await searchTestAiKbApi(props.kb.id, {
      query: searchQuery.value.trim(),
      rerankModelId: searchRerankModelId.value ?? null,
      topK: searchTopK.value,
    });
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '召回命中测试失败'));
  } finally {
    searchLoading.value = false;
  }
}

watch(
  () => [props.open, props.kb?.id] as const,
  ([opened]) => {
    if (opened && props.kb) {
      activeTab.value = 'docs';
      selectedDocId.value = undefined;
      chunks.value = [];
      searchResult.value = null;
      void loadDocs();
      void loadRerankOptions();
    }
  },
);
</script>

<template>
  <Drawer
    :open="open"
    :title="
      kb ? `知识库详情：${kb.kbName} (v${kb.activeIndexVersion})` : '知识库详情'
    "
    :size="820"
    @close="emit('update:open', false)"
  >
    <div
      v-if="kb"
      class="flex flex-col gap-3"
      data-testid="ai-kb-detail-drawer"
    >
      <Alert
        v-if="isRebuilding"
        message="当前知识库正在后台异步重建新版本索引，重建完成前暂禁删改文档与切片。"
        show-icon
        type="warning"
      />

      <Tabs v-model:active-key="activeTab">
        <TabPane key="docs" tab="文档管理">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <input
                ref="fileInputRef"
                accept=".pdf,.docx,.xlsx,.txt,.md"
                aria-label="选择知识库上传文档"
                class="sr-only"
                data-testid="ai-kb-doc-upload"
                type="file"
                @change="handleFileSelected"
              />
              <Button
                v-if="canManageKb"
                :disabled="isRebuilding"
                :loading="kbUpload.uploading.value"
                type="primary"
                @click="triggerFilePicker"
              >
                上传文档（&lt;= 20MB）
              </Button>
              <Button
                v-if="canManageKb"
                data-testid="ai-kb-doc-manual-btn"
                :disabled="isRebuilding"
                @click="
                  manualForm.docName = '';
                  manualForm.content = '';
                  manualForm.fileFormat = 'MD';
                  manualModalOpen = true;
                "
              >
                录入手工 FAQ
              </Button>
            </div>
            <Button size="small" @click="loadDocs">刷新列表</Button>
          </div>

          <Progress
            v-if="kbUpload.uploading.value"
            class="mb-3"
            :percent="kbUpload.progress.value"
          />

          <Table
            bordered
            :columns="docColumns"
            data-testid="ai-kb-doc-table"
            :data-source="docs"
            :loading="docsLoading"
            :pagination="false"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'fileSize'">
                <span class="tabular-nums">{{
                  formatAiFileSize(asDocRow(record).fileSize)
                }}</span>
              </template>
              <template v-else-if="column.key === 'parseStatus'">
                <Tooltip
                  v-if="
                    asDocRow(record).parseStatus === 'FAILED' &&
                    asDocRow(record).errorMessage
                  "
                  placement="top"
                  :title="asDocRow(record).errorMessage ?? undefined"
                >
                  <Tag class="cursor-help" color="error">
                    {{ AI_KB_DOC_STATUS_META.FAILED?.label ?? '解析失败' }} ?
                  </Tag>
                </Tooltip>
                <Tag
                  v-else
                  :color="
                    AI_KB_DOC_STATUS_META[asDocRow(record).parseStatus]
                      ?.color ?? 'default'
                  "
                >
                  {{
                    AI_KB_DOC_STATUS_META[asDocRow(record).parseStatus]
                      ?.label ?? asDocRow(record).parseStatus
                  }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <div class="flex items-center gap-1">
                  <Button
                    size="small"
                    type="link"
                    @click="viewDocChunks(asDocRow(record))"
                  >
                    切片
                  </Button>
                  <Button
                    v-if="
                      canManageKb && asDocRow(record).parseStatus === 'FAILED'
                    "
                    :disabled="isRebuilding"
                    size="small"
                    type="link"
                    @click="handleRetryDoc(asDocRow(record))"
                  >
                    重试
                  </Button>
                  <Button
                    v-if="canManageKb"
                    danger
                    :disabled="isRebuilding"
                    size="small"
                    type="link"
                    @click="handleDeleteDoc(asDocRow(record))"
                  >
                    删除
                  </Button>
                </div>
              </template>
            </template>
          </Table>
        </TabPane>

        <TabPane key="chunks" tab="切片检视">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <label
              class="text-muted-foreground text-xs"
              for="ai-kb-chunk-doc-select"
            >
              文档
            </label>
            <Select
              id="ai-kb-chunk-doc-select"
              v-model:value="selectedDocId"
              class="w-72"
              :options="docSelectOptions"
              placeholder="选择文档检视切片"
              @change="loadChunks"
            />
            <Button size="small" @click="loadChunks">刷新切片</Button>
          </div>

          <Table
            bordered
            :columns="chunkColumns"
            data-testid="ai-kb-chunk-table"
            :data-source="chunks"
            :loading="chunksLoading"
            :pagination="false"
            row-key="id"
            size="small"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'enabled'">
                <Switch
                  :checked="asChunkRow(record).enabled"
                  :disabled="!canManageKb || isRebuilding"
                  size="small"
                  @change="
                    (val) =>
                      handleToggleChunkEnabled(asChunkRow(record), Boolean(val))
                  "
                />
              </template>
              <template v-else-if="column.key === 'action'">
                <Button
                  v-if="canManageKb"
                  :disabled="isRebuilding"
                  size="small"
                  type="link"
                  @click="openChunkEdit(asChunkRow(record))"
                >
                  编辑
                </Button>
              </template>
            </template>
          </Table>
        </TabPane>

        <TabPane key="search" tab="召回命中测试">
          <div class="mb-3 flex flex-wrap items-center gap-2">
            <Input
              v-model:value="searchQuery"
              aria-label="召回测试问题"
              class="min-w-60 flex-1"
              data-testid="ai-kb-search-test-input"
              placeholder="输入测试问题验证混合召回与重排效果"
              @keydown.enter="runSearchTest"
            />
            <InputNumber v-model:value="searchTopK" :max="20" :min="1" />
            <Select
              v-model:value="searchRerankModelId"
              allow-clear
              class="w-44"
              :options="rerankModelSelectOptions"
              placeholder="可选重排模型"
            />
            <Button
              data-testid="ai-kb-search-test-btn"
              :loading="searchLoading"
              type="primary"
              @click="runSearchTest"
            >
              检索测试
            </Button>
          </div>

          <div v-if="searchResult" class="flex flex-col gap-2">
            <div class="text-muted-foreground text-xs">
              版本 v{{ searchResult.activeIndexVersion }} · 模式
              {{ searchResult.retrievalMode }} · 耗时
              {{ searchResult.elapsedMs }}ms · 命中
              {{ searchResult.hits.length }} 条
              {{ searchResult.reranked ? '（已重排）' : '' }}
            </div>
            <div
              v-for="hit in searchResult.hits"
              :key="hit.chunkId"
              class="border-border bg-muted/20 flex flex-col gap-1.5 rounded-md border p-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-foreground text-xs font-medium">
                  {{ hit.docName }} · 切片 #{{ hit.chunkNo }}
                </span>
                <div class="flex gap-1">
                  <Tag v-if="hit.vectorScore != null" color="processing">
                    向量 {{ Number(hit.vectorScore).toFixed(3) }}
                  </Tag>
                  <Tag v-if="hit.bm25Score != null" color="default">
                    BM25 {{ Number(hit.bm25Score).toFixed(3) }}
                  </Tag>
                  <Tag v-if="hit.rerankScore != null" color="success">
                    重排 {{ Number(hit.rerankScore).toFixed(3) }}
                  </Tag>
                </div>
              </div>
              <div
                class="text-foreground text-xs leading-relaxed whitespace-pre-wrap"
              >
                {{ hit.content }}
              </div>
            </div>
          </div>
        </TabPane>
      </Tabs>

      <!-- 手工 FAQ 弹窗 -->
      <Modal
        :confirm-loading="manualSaving"
        :open="manualModalOpen"
        title="录入手工纯文本 FAQ"
        :width="520"
        @cancel="manualModalOpen = false"
        @ok="handleSubmitManualDoc"
      >
        <div class="flex flex-col gap-3 py-2">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-kb-manual-name">
              文档标题
            </label>
            <Input
              id="ai-kb-manual-name"
              v-model:value="manualForm.docName"
              placeholder="如 报销制度常见问题"
            />
          </div>
          <RadioGroup v-model:value="manualForm.fileFormat">
            <RadioButton value="MD">Markdown</RadioButton>
            <RadioButton value="TXT">纯文本</RadioButton>
          </RadioGroup>
          <TextArea
            v-model:value="manualForm.content"
            aria-label="手工 FAQ 正文"
            placeholder="输入正文内容，提交后自动分块并向量化"
            :rows="6"
          />
        </div>
      </Modal>

      <!-- 切片在线编辑弹窗 -->
      <Modal
        :confirm-loading="chunkSaving"
        :open="chunkModalOpen"
        title="编辑切片正文并重算向量"
        :width="520"
        @cancel="chunkModalOpen = false"
        @ok="handleSaveChunkContent"
      >
        <TextArea
          v-model:value="chunkDraft"
          aria-label="切片正文编辑"
          :rows="8"
        />
      </Modal>
    </div>
  </Drawer>
</template>
