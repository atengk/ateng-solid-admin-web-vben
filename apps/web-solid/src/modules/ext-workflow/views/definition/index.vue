<script lang="ts" setup>
import type {
  WorkflowDefinitionPageQuery,
  WorkflowDefinitionVO,
} from '../../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deleteDefinitionApi,
  getDefinitionDetailApi,
  getDefinitionPageApi,
  publishDefinitionApi,
  resumeDefinitionApi,
  suspendDefinitionApi,
} from '../../api/workflow';
import WorkflowJsonImportModal from '../../components/workflow-json-import-modal.vue';
import WorkflowPresetModal from '../../components/workflow-preset-modal.vue';
import WorkflowVersionDrawer from '../../components/workflow-version-drawer.vue';
import {
  createDefinitionColumns,
  createDefinitionSearchSchema,
} from '../../workflow-config';
import {
  downloadWorkflowDefinitionJson,
  resolveCategoryLabel,
  resolveDefinitionStatusMeta,
  WORKFLOW_PERMS,
} from '../../workflow-helper';

/**
 * 流程定义治理页面（`ext/workflow/definition/index` · 菜单 `59300`）：
 * 零可视化设计器依赖，聚焦示范预设导入、标准 JSON 干跑校验导入/导出、
 * SVG 版本快照预览、发布/挂起/恢复与草稿删除。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'ExtWorkflowDefinition' });

const [PresetModal, presetModalApi] = useVbenModal({
  connectedComponent: WorkflowPresetModal,
});
const [JsonImportModal, jsonImportModalApi] = useVbenModal({
  connectedComponent: WorkflowJsonImportModal,
});
const [VersionDrawer, versionDrawerApi] = useVbenDrawer({
  connectedComponent: WorkflowVersionDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  WorkflowDefinitionVO,
  WorkflowDefinitionPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createDefinitionSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createDefinitionColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          return normalizePageResponse(
            await getDefinitionPageApi(query as WorkflowDefinitionPageQuery),
          );
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

function refreshGrid(): void {
  void gridApi.query();
}

function handleOpenDesignNotice(row: WorkflowDefinitionVO): void {
  Modal.info({
    content: `流程【${row.name}】的可视化拖拽编排与表单设计器位于自研端 ateng-solid-admin-web。当前 VBen 生态端遵循纯 VBen 架构边界，可通过「导出 JSON」与「JSON 校验导入」无损互通标准定义资产。`,
    okText: '知道了',
    title: '编排设计器说明',
  });
}

function handleOpenVersions(row: WorkflowDefinitionVO): void {
  versionDrawerApi.setData({ processKey: row.processKey }).open();
}

function handlePublish(row: WorkflowDefinitionVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认发布流程【${row.name}】（${row.processKey}）当前草稿吗？发布后将固化生成新的不可变版本快照。`,
    okText: '确认发布',
    onOk: async () => {
      try {
        const version = await publishDefinitionApi(row.processKey);
        message.success(`已发布【${row.name}】v${version.versionNo}`);
        refreshGrid();
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '发布流程失败'));
      }
    },
    title: '发布流程确认',
  });
}

function handleToggleSuspend(row: WorkflowDefinitionVO): void {
  const isSuspended = row.status === 'SUSPENDED';
  Modal.confirm({
    cancelText: '取消',
    content: isSuspended
      ? `确认恢复流程【${row.name}】吗？恢复后员工可继续发起新申请。`
      : `确认挂起流程【${row.name}】吗？挂起后暂停发起新申请，在途实例不受影响。`,
    okText: isSuspended ? '确认恢复' : '确认挂起',
    onOk: async () => {
      try {
        if (isSuspended) {
          await resumeDefinitionApi(row.processKey);
          message.success(`已恢复【${row.name}】`);
        } else {
          await suspendDefinitionApi(row.processKey);
          message.success(`已挂起【${row.name}】`);
        }
        refreshGrid();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            isSuspended ? '恢复流程失败' : '挂起流程失败',
          ),
        );
      }
    },
    title: isSuspended ? '恢复流程确认' : '挂起流程确认',
  });
}

async function handleExport(row: WorkflowDefinitionVO): Promise<void> {
  try {
    const detail = await getDefinitionDetailApi(row.processKey);
    downloadWorkflowDefinitionJson({
      category: detail.category,
      fieldPermissions: detail.draftFieldPermissions ?? {},
      formSchema: detail.draftFormSchema ?? { version: '1.0', widgets: [] },
      graph: detail.draftGraph ?? { edges: [], nodes: [] },
      name: detail.name,
      policy: detail.draftPolicy ?? undefined,
      processKey: detail.processKey,
      schemaVersion: '1.0',
    });
    message.success(`已导出【${row.name}】标准定义 JSON`);
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '导出流程定义失败'));
  }
}

function handleDelete(row: WorkflowDefinitionVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除草稿流程【${row.name}】（${row.processKey}）吗？此操作不可恢复。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDefinitionApi(row.processKey);
        message.success(`已删除草稿【${row.name}】`);
        refreshGrid();
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '删除流程草稿失败'));
      }
    },
    title: '删除草稿确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="wf-definition-page">
      <Grid>
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[WORKFLOW_PERMS.DEFINITION]"
              data-testid="wf-def-preset-btn"
              type="primary"
              @click="presetModalApi.open()"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:document-add" />
              </template>
              导入示范预设
            </Button>
            <Button
              v-access:code="[WORKFLOW_PERMS.DEFINITION]"
              data-testid="wf-def-import-btn"
              @click="jsonImportModalApi.open()"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:upload" />
              </template>
              JSON 校验导入
            </Button>
          </div>
        </template>

        <template #name="{ row }">
          <span class="text-foreground font-medium">{{ row.name }}</span>
        </template>
        <template #processKey="{ row }">
          <code class="text-muted-foreground font-mono text-xs">{{
            row.processKey
          }}</code>
        </template>
        <template #category="{ row }">
          <Tag>
            {{ row.categoryLabel || resolveCategoryLabel(row.category) }}
          </Tag>
        </template>
        <template #status="{ row }">
          <Tag :color="resolveDefinitionStatusMeta(row.status).color">
            {{
              row.statusLabel || resolveDefinitionStatusMeta(row.status).label
            }}
          </Tag>
        </template>
        <template #publishedVersion="{ row }">
          <span class="font-mono text-xs tabular-nums">
            {{ row.publishedVersion ? `v${row.publishedVersion}` : '未发布' }}
          </span>
        </template>
        <template #updateTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.updateTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div class="inline-flex items-center gap-0.5 whitespace-nowrap">
            <Button
              class="px-1"
              size="small"
              type="link"
              @click="handleOpenVersions(row)"
            >
              预览
            </Button>
            <Button
              class="px-1"
              size="small"
              type="link"
              @click="handleOpenDesignNotice(row)"
            >
              编排
            </Button>
            <Button
              v-access:code="[WORKFLOW_PERMS.PUBLISH]"
              class="px-1"
              size="small"
              type="link"
              @click="handlePublish(row)"
            >
              发布
            </Button>
            <Button
              v-if="row.status === 'PUBLISHED' || row.status === 'SUSPENDED'"
              v-access:code="[WORKFLOW_PERMS.PUBLISH]"
              class="px-1"
              size="small"
              type="link"
              @click="handleToggleSuspend(row)"
            >
              {{ row.status === 'SUSPENDED' ? '恢复' : '挂起' }}
            </Button>
            <Button
              class="px-1"
              size="small"
              type="link"
              @click="handleExport(row)"
            >
              导出
            </Button>
            <Button
              v-if="row.status === 'DRAFT' && !row.publishedVersion"
              v-access:code="[WORKFLOW_PERMS.DEFINITION]"
              class="px-1"
              danger
              size="small"
              type="link"
              @click="handleDelete(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <PresetModal @saved="refreshGrid" />
    <JsonImportModal @saved="refreshGrid" />
    <VersionDrawer />
  </Page>
</template>
