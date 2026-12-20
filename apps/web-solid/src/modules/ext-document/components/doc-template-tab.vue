<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocOperationResultVO,
  DocTemplatePageItemVO,
  DocTemplatePageQuery,
} from '../api/document';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Input, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import {
  cloneDocTemplateApi,
  deleteDocTemplatesApi,
  DOC_PERMS,
  getDocTemplatePageApi,
  overwriteDocTemplateFileApi,
  updateDocTemplateStatusApi,
} from '../api/document';
import {
  createDocTemplateColumns,
  createDocTemplateSearchSchema,
} from '../document-config';
import {
  normalizeTemplateSearchQuery,
  resolveDocErrorMessage,
  resolveRetentionLabel,
  validateTemplateUploadFile,
} from '../document-helper';
import DocTemplateBatchModal from './doc-template-batch-modal.vue';
import DocTemplateFormDrawer from './doc-template-form-drawer.vue';
import DocTemplateRenderModal from './doc-template-render-modal.vue';

/**
 * VBen 文档模板管理页签（Tab 1）：
 * 承载本租户与平台共享只读模板查询、≤ 5MB 上传新建、Schema 元数据配置、
 * 覆写文件、克隆、单次套打与批量打包 ZIP 闭环。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocTemplateTab' });

const props = defineProps<{
  /** 文档中心能力快照。 */
  capabilities: DocCapabilitiesVO;
}>();

const emit = defineEmits<{
  previewResult: [result: DocOperationResultVO];
  recordCreated: [];
}>();

const { hasAccessByCodes } = useAccess();
const canManageTemplate = computed(() =>
  hasAccessByCodes([DOC_PERMS.TEMPLATE_MANAGE]),
);
const canRenderTemplate = computed(() =>
  hasAccessByCodes([DOC_PERMS.TEMPLATE_RENDER]),
);

const statusUpdatingId = ref('');
const overwritingId = ref('');
const overwriteInputRef = ref<HTMLInputElement | null>(null);
const overwriteTarget = ref<DocTemplatePageItemVO | null>(null);

const cloneModalOpen = ref(false);
const cloneSubmitting = ref(false);
const cloneTarget = ref<DocTemplatePageItemVO | null>(null);
const cloneForm = reactive({
  templateCode: '',
  templateName: '',
});

const renderModalOpen = ref(false);
const batchModalOpen = ref(false);
const activeTemplate = ref<DocTemplatePageItemVO | null>(null);

const [TemplateDrawer, templateDrawerApi] = useVbenDrawer({
  connectedComponent: DocTemplateFormDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  DocTemplatePageItemVO,
  DocTemplatePageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createDocTemplateSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createDocTemplateColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeTemplateSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getDocTemplatePageApi(
            query as DocTemplatePageQuery,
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

function openCreateDrawer(): void {
  templateDrawerApi
    .setData({ capabilities: props.capabilities, mode: 'create' })
    .open();
}

function openEditDrawer(row: DocTemplatePageItemVO): void {
  templateDrawerApi
    .setData({
      capabilities: props.capabilities,
      mode: 'edit',
      templateId: row.id,
    })
    .open();
}

function triggerOverwrite(row: DocTemplatePageItemVO): void {
  overwriteTarget.value = row;
  overwriteInputRef.value?.click();
}

async function handleOverwriteFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  const target = overwriteTarget.value;
  overwriteTarget.value = null;
  if (!file || !target) {
    return;
  }
  const msg = validateTemplateUploadFile(
    file,
    props.capabilities.maxTemplateBytes,
  );
  if (msg) {
    message.warning(msg);
    return;
  }
  overwritingId.value = target.id;
  try {
    const updated = await overwriteDocTemplateFileApi(target.id, file);
    message.success(
      `已覆写模板【${updated.templateName}】至修订号 v${updated.templateRevision}`,
    );
    await gridApi.query();
  } catch (error) {
    message.error(resolveDocErrorMessage(error, '覆写模板文件失败'));
  } finally {
    overwritingId.value = '';
  }
}

function openCloneModal(row: DocTemplatePageItemVO): void {
  cloneTarget.value = row;
  cloneForm.templateCode = `${row.templateCode}_copy`;
  cloneForm.templateName = `${row.templateName}（副本）`;
  cloneModalOpen.value = true;
}

async function handleConfirmClone(): Promise<void> {
  if (!cloneTarget.value || cloneSubmitting.value) {
    return;
  }
  if (!cloneForm.templateCode.trim() || !cloneForm.templateName.trim()) {
    message.warning('请填写新模板编码与名称');
    return;
  }
  cloneSubmitting.value = true;
  try {
    await cloneDocTemplateApi(cloneTarget.value.id, {
      templateCode: cloneForm.templateCode.trim(),
      templateName: cloneForm.templateName.trim(),
    });
    message.success('已克隆模板至本租户');
    cloneModalOpen.value = false;
    await gridApi.query();
  } catch (error) {
    message.error(resolveDocErrorMessage(error, '克隆模板失败'));
  } finally {
    cloneSubmitting.value = false;
  }
}

async function handleToggleStatus(
  row: DocTemplatePageItemVO,
  nextEnabled: boolean,
): Promise<void> {
  if (!row.canManage || statusUpdatingId.value === row.id) {
    return;
  }
  const prev = row.enabled;
  if (prev === nextEnabled) {
    return;
  }
  row.enabled = nextEnabled;
  statusUpdatingId.value = row.id;
  try {
    await updateDocTemplateStatusApi(row.id, nextEnabled);
    message.success(
      nextEnabled
        ? `已启用模板【${row.templateName}】`
        : `已停用模板【${row.templateName}】`,
    );
    await gridApi.query();
  } catch (error) {
    row.enabled = prev;
    message.error(
      resolveDocErrorMessage(error, '切换模板状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleDeleteTemplate(row: DocTemplatePageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除文档模板【${row.templateName}】（${row.templateCode}）吗？历史生成台账不受影响。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDocTemplatesApi(row.id);
        message.success(`已删除模板【${row.templateName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(resolveDocErrorMessage(error, '删除文档模板失败'));
      }
    },
    title: '删除文档模板确认',
  });
}

function openRenderModal(row: DocTemplatePageItemVO): void {
  activeTemplate.value = row;
  renderModalOpen.value = true;
}

function openBatchModal(row: DocTemplatePageItemVO): void {
  activeTemplate.value = row;
  batchModalOpen.value = true;
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <input
      ref="overwriteInputRef"
      accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      class="sr-only"
      type="file"
      @change="handleOverwriteFileChange"
    />

    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="doc-tpl-table">
        <template #toolbar-actions>
          <Button
            v-if="canManageTemplate"
            data-testid="doc-tpl-add-btn"
            html-type="button"
            type="primary"
            @click="openCreateDrawer"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新建模板
          </Button>
        </template>

        <template #templateCode="{ row }">
          <span class="text-foreground font-mono text-xs">{{
            row.templateCode
          }}</span>
        </template>

        <template #templateName="{ row }">
          <span class="font-medium">{{ row.templateName }}</span>
        </template>

        <template #templateType="{ row }">
          <Tag
            :color="row.templateType === 'PDF_FORM' ? 'warning' : 'processing'"
          >
            {{ row.templateType === 'PDF_FORM' ? 'PDF 表单' : 'Word' }}
          </Tag>
        </template>

        <template #templateRevision="{ row }">
          <span class="font-mono text-xs tabular-nums">
            v{{ row.templateRevision }}
          </span>
        </template>

        <template #isShared="{ row }">
          <Tag :color="row.isShared ? 'warning' : 'default'">
            {{ row.isShared ? '平台共享' : '本租户' }}
          </Tag>
        </template>

        <template #defaultRetentionPolicy="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ resolveRetentionLabel(row.defaultRetentionPolicy) }}
          </span>
        </template>

        <template #enabled="{ row }">
          <Switch
            :checked="row.enabled"
            checked-children="启"
            :disabled="!row.canManage || statusUpdatingId === row.id"
            :loading="statusUpdatingId === row.id"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canRenderTemplate"
              class="px-1"
              :data-testid="`doc-tpl-render-btn-${row.id}`"
              :disabled="!row.enabled"
              html-type="button"
              size="small"
              type="link"
              @click="openRenderModal(row)"
            >
              套打
            </Button>
            <Button
              v-if="canRenderTemplate"
              class="px-1"
              :data-testid="`doc-tpl-batch-btn-${row.id}`"
              :disabled="!row.enabled"
              html-type="button"
              size="small"
              type="link"
              @click="openBatchModal(row)"
            >
              批量
            </Button>
            <Button
              v-if="canManageTemplate"
              class="px-1"
              :data-testid="`doc-tpl-clone-btn-${row.id}`"
              :disabled="!row.enabled"
              html-type="button"
              size="small"
              type="link"
              @click="openCloneModal(row)"
            >
              克隆
            </Button>
            <Button
              v-if="row.canManage"
              class="px-1"
              :data-testid="`doc-tpl-overwrite-btn-${row.id}`"
              html-type="button"
              :loading="overwritingId === row.id"
              size="small"
              type="link"
              @click="triggerOverwrite(row)"
            >
              覆写
            </Button>
            <Button
              v-if="row.canManage"
              class="px-1"
              html-type="button"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-if="row.canManage"
              class="px-1"
              danger
              html-type="button"
              size="small"
              type="link"
              @click="handleDeleteTemplate(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <TemplateDrawer @saved="() => gridApi.query()" />

    <DocTemplateRenderModal
      v-model:open="renderModalOpen"
      :capabilities="capabilities"
      :template-item="activeTemplate"
      @completed="() => emit('recordCreated')"
      @preview="(result) => emit('previewResult', result)"
    />

    <DocTemplateBatchModal
      v-model:open="batchModalOpen"
      :capabilities="capabilities"
      :template-item="activeTemplate"
      @completed="() => emit('recordCreated')"
      @preview="(result) => emit('previewResult', result)"
    />

    <Modal
      v-model:open="cloneModalOpen"
      :confirm-loading="cloneSubmitting"
      title="克隆文档模板至本租户"
      @ok="handleConfirmClone"
    >
      <div class="flex flex-col gap-3 py-2">
        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">新模板编码 *</span>
          <Input
            v-model:value="cloneForm.templateCode"
            class="font-mono"
            placeholder="请输入租户内唯一编码"
          />
        </div>
        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">新模板名称 *</span>
          <Input
            v-model:value="cloneForm.templateName"
            placeholder="请输入新模板名称"
          />
        </div>
      </div>
    </Modal>
  </div>
</template>
