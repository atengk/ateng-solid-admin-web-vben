<script lang="ts" setup>
import type { AiAssistantPageItemVO, AiAssistantPageQuery } from '../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import {
  createAiAssistantColumns,
  createAiAssistantSearchSchema,
} from '../ai-config';
import {
  AI_PERMS,
  resolveAiErrorMessage,
  resolveVisibilityMeta,
} from '../ai-helper';
import {
  deleteAiAssistantsApi,
  getAiAssistantPageApi,
  updateAiAssistantStatusApi,
} from '../api/ai';
import AiAssistantFormDrawer from './ai-assistant-form-drawer.vue';

/**
 * 企业助手管理页签（Tab A）：
 * 承载助手检索、启停切换、`default` 内置保护与跨维度多库绑定。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiAssistantTab' });

const { hasAccessByCodes } = useAccess();
const canManage = computed(() => hasAccessByCodes([AI_PERMS.ASSISTANT_MANAGE]));

const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeAssistantId = ref<string | undefined>(undefined);

const [Grid, gridApi] = useVbenVxeGrid<
  AiAssistantPageItemVO,
  AiAssistantPageQuery
>({
  formOptions: {
    schema: createAiAssistantSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAiAssistantColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getAiAssistantPageApi(
            query as AiAssistantPageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

function openCreate(): void {
  drawerMode.value = 'create';
  activeAssistantId.value = undefined;
  drawerOpen.value = true;
}

function openEdit(row: AiAssistantPageItemVO): void {
  drawerMode.value = 'edit';
  activeAssistantId.value = row.id;
  drawerOpen.value = true;
}

async function handleToggleStatus(
  row: AiAssistantPageItemVO,
  enabled: boolean,
): Promise<void> {
  try {
    await updateAiAssistantStatusApi(row.id, {
      enabled,
      status: enabled ? 0 : 1,
    });
    row.status = enabled ? 0 : 1;
    message.success(enabled ? '已启用助手' : '已停用助手');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '切换助手状态失败'));
  }
}

function handleDelete(row: AiAssistantPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除企业助手「${row.assistantName}」吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiAssistantsApi(row.id);
        message.success('已删除企业助手');
        await gridApi.query();
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除助手失败'));
      }
    },
    title: '删除企业助手',
  });
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="ai-assistant-table">
        <template #toolbar-actions>
          <Button
            v-if="canManage"
            data-testid="ai-assistant-add-btn"
            type="primary"
            @click="openCreate"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新建助手
          </Button>
        </template>

        <template #assistantName="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="truncate">{{ row.assistantName }}</span>
            <Tag v-if="row.builtIn" color="blue">内置</Tag>
          </div>
        </template>

        <template #kbCount="{ row }">
          <span class="tabular-nums">{{ row.kbIds?.length ?? 0 }}</span>
        </template>

        <template #visibilityScope="{ row }">
          <Tag :color="resolveVisibilityMeta(row.visibilityScope).color">
            {{ resolveVisibilityMeta(row.visibilityScope).label }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Switch
            :checked="row.status === 0"
            :disabled="!canManage"
            size="small"
            @change="(val) => handleToggleStatus(row, Boolean(val))"
          />
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canManage"
              size="small"
              type="link"
              @click="openEdit(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canManage && !row.builtIn"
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

    <AiAssistantFormDrawer
      v-model:open="drawerOpen"
      :assistant-id="activeAssistantId"
      :mode="drawerMode"
      @saved="gridApi.query()"
    />
  </div>
</template>
