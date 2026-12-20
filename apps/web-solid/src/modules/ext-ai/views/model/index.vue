<script lang="ts" setup>
import type { AiModelPageItemVO, AiModelPageQuery } from '../../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { useAuthStore } from '#/store';

import {
  createAiModelColumns,
  createAiModelSearchSchema,
} from '../../ai-config';
import {
  AI_PERMS,
  resolveAiErrorMessage,
  resolveModelTypeMeta,
} from '../../ai-helper';
import {
  deleteAiModelsApi,
  getAiModelPageApi,
  testAiModelApi,
  updateAiModelStatusApi,
} from '../../api/ai';
import AiModelFormDrawer from '../../components/ai-model-form-drawer.vue';

/**
 * VBen 多模型加密托管管理页面（ext/ai/model/index · 菜单 62400）：
 * 仅对已保存模型开放受限探活，平台共享模型对普通租户只读禁改。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtAiModel' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () => authStore.hasExtension('ai') && hasAccessByCodes([AI_PERMS.MODEL_LIST]),
);
const canManage = computed(() => hasAccessByCodes([AI_PERMS.MODEL_MANAGE]));

const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeModelId = ref<string | undefined>(undefined);
const testingModelId = ref('');

const [Grid, gridApi] = useVbenVxeGrid<AiModelPageItemVO, AiModelPageQuery>({
  formOptions: {
    schema: createAiModelSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAiModelColumns(),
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
          const page = await getAiModelPageApi(query as AiModelPageQuery);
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
  activeModelId.value = undefined;
  drawerOpen.value = true;
}

function openEdit(row: AiModelPageItemVO): void {
  drawerMode.value = 'edit';
  activeModelId.value = row.id;
  drawerOpen.value = true;
}

async function handleToggleStatus(
  row: AiModelPageItemVO,
  enabled: boolean,
): Promise<void> {
  try {
    await updateAiModelStatusApi(row.id, { enabled });
    row.enabled = enabled;
    row.status = enabled ? 0 : 1;
    message.success(enabled ? '已启用模型' : '已停用模型');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '切换模型状态失败'));
  }
}

async function handleTestModel(row: AiModelPageItemVO): Promise<void> {
  testingModelId.value = row.id;
  try {
    const res = await testAiModelApi(row.id);
    if (res.reachable) {
      const dimText = res.detectedDimension
        ? `，维度 ${res.detectedDimension}`
        : '';
      message.success(
        `探活成功（${res.latencyMs}ms${dimText}）：${res.message}`,
      );
    } else {
      message.warning(`探活未通过：${res.message}`);
    }
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '模型连通性探活失败'));
  } finally {
    testingModelId.value = '';
  }
}

function handleDelete(row: AiModelPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除模型「${row.modelName}」吗？若仍被知识库、助手或配额引用将被拦截。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiModelsApi(row.id);
        message.success('已删除模型');
        await gridApi.query();
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除模型失败'));
      }
    },
    title: '删除 AI 模型',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-ai-model-page"
    >
      <Grid data-testid="ai-model-table">
        <template #toolbar-actions>
          <Button
            v-if="canManage"
            data-testid="ai-model-add-btn"
            type="primary"
            @click="openCreate"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新建模型
          </Button>
        </template>

        <template #modelName="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="truncate">{{ row.modelName }}</span>
            <Tag v-if="row.shared" color="default">平台只读</Tag>
          </div>
        </template>

        <template #modelType="{ row }">
          <Tag :color="resolveModelTypeMeta(row.modelType).color">
            {{ row.modelType }}
          </Tag>
        </template>

        <template #apiKeyMasked="{ row }">
          <span class="font-mono text-xs tabular-nums">
            {{ row.apiKeyMasked || (row.hasApiKey ? '已加密' : '-') }}
          </span>
        </template>

        <template #enabled="{ row }">
          <Switch
            :checked="row.enabled"
            :disabled="!canManage || !row.canManage"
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
              :data-testid="`ai-model-test-btn-${row.id}`"
              :loading="testingModelId === row.id"
              size="small"
              type="link"
              @click="handleTestModel(row)"
            >
              探活
            </Button>
            <Button
              v-if="canManage && row.canManage"
              size="small"
              type="link"
              @click="openEdit(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canManage && row.canManage"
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

      <AiModelFormDrawer
        v-model:open="drawerOpen"
        :mode="drawerMode"
        :model-id="activeModelId"
        @saved="gridApi.query()"
      />
    </section>
  </Page>
</template>
