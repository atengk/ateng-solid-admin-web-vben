<script lang="ts" setup>
import type { AiKbPageItemVO, AiKbPageQuery } from '../../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { useAuthStore } from '#/store';

import { createAiKbColumns, createAiKbSearchSchema } from '../../ai-config';
import {
  AI_KB_REBUILD_STATUS_META,
  AI_PERMS,
  resolveAiErrorMessage,
  resolveVisibilityMeta,
} from '../../ai-helper';
import { deleteAiKbsApi, getAiKbPageApi } from '../../api/ai';
import AiKbDetailDrawer from '../../components/ai-kb-detail-drawer.vue';
import AiKbFormModal from '../../components/ai-kb-form-modal.vue';
import AiKbRebuildModal from '../../components/ai-kb-rebuild-modal.vue';

/**
 * VBen 知识库管理页面（ext/ai/kb/index · 菜单 62200）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtAiKb' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () => authStore.hasExtension('ai') && hasAccessByCodes([AI_PERMS.KB_LIST]),
);
const canManageKb = computed(() => hasAccessByCodes([AI_PERMS.KB_MANAGE]));

const formOpen = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const activeKbId = ref<string | undefined>(undefined);

const detailOpen = ref(false);
const activeKb = ref<AiKbPageItemVO | null>(null);

const rebuildOpen = ref(false);
const rebuildTarget = ref<AiKbPageItemVO | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<AiKbPageItemVO, AiKbPageQuery>({
  formOptions: {
    schema: createAiKbSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAiKbColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!extensionReady.value) {
            return { items: [], total: 0 };
          }
          const query = buildPageQuery(params, formValues);
          const page = await getAiKbPageApi(query as AiKbPageQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

function openCreate(): void {
  formMode.value = 'create';
  activeKbId.value = undefined;
  formOpen.value = true;
}

function openEdit(row: AiKbPageItemVO): void {
  formMode.value = 'edit';
  activeKbId.value = row.id;
  formOpen.value = true;
}

function openDetail(row: AiKbPageItemVO): void {
  activeKb.value = row;
  detailOpen.value = true;
}

function openRebuild(row: AiKbPageItemVO): void {
  rebuildTarget.value = row;
  rebuildOpen.value = true;
}

function handleDelete(row: AiKbPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除知识库「${row.kbName}」及其全部文档切片与向量数据吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiKbsApi(row.id);
        message.success('已删除知识库');
        await gridApi.query();
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除知识库失败'));
      }
    },
    title: '删除知识库',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-ai-kb-page"
    >
      <Grid data-testid="ai-kb-table">
        <template #toolbar-actions>
          <Button
            v-if="canManageKb"
            data-testid="ai-kb-add-btn"
            type="primary"
            @click="openCreate"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新建知识库
          </Button>
        </template>

        <template #retrievalMode="{ row }">
          <Tag
            :color="row.retrievalMode === 'HYBRID' ? 'processing' : 'default'"
          >
            {{ row.retrievalMode === 'HYBRID' ? '混合' : 'BM25' }}
          </Tag>
        </template>

        <template #embeddingDimension="{ row }">
          <span class="tabular-nums">
            {{ row.embeddingDimension > 0 ? row.embeddingDimension : '-' }}
          </span>
        </template>

        <template #visibilityScope="{ row }">
          <Tag :color="resolveVisibilityMeta(row.visibilityScope).color">
            {{ resolveVisibilityMeta(row.visibilityScope).label }}
          </Tag>
        </template>

        <template #indexVersion="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <span class="tabular-nums text-xs">
              v{{ row.activeIndexVersion }}
            </span>
            <Tag :color="AI_KB_REBUILD_STATUS_META[row.rebuildStatus].color">
              {{ AI_KB_REBUILD_STATUS_META[row.rebuildStatus].label }}
            </Tag>
          </div>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button size="small" type="link" @click="openDetail(row)">
              详情
            </Button>
            <Button
              v-if="canManageKb"
              size="small"
              type="link"
              @click="openEdit(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canManageKb"
              :data-testid="`ai-kb-rebuild-btn-${row.id}`"
              :disabled="row.rebuildStatus === 'REBUILDING'"
              size="small"
              type="link"
              @click="openRebuild(row)"
            >
              换模重建
            </Button>
            <Button
              v-if="canManageKb"
              danger
              :disabled="row.rebuildStatus === 'REBUILDING'"
              size="small"
              type="link"
              @click="handleDelete(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <AiKbFormModal
        v-model:open="formOpen"
        :kb-id="activeKbId"
        :mode="formMode"
        @saved="gridApi.query()"
      />

      <AiKbRebuildModal
        v-model:open="rebuildOpen"
        :kb="rebuildTarget"
        @rebuilding="gridApi.query()"
      />

      <AiKbDetailDrawer
        v-model:open="detailOpen"
        :kb="activeKb"
        @changed="gridApi.query()"
      />
    </section>
  </Page>
</template>
