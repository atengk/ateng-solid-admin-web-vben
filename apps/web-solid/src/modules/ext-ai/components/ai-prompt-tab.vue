<script lang="ts" setup>
import type {
  AiPromptPageItemVO,
  AiPromptPageQuery,
  AiPromptVersionVO,
} from '../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import {
  createAiPromptColumns,
  createAiPromptSearchSchema,
} from '../ai-config';
import {
  AI_PERMS,
  resolveAiErrorMessage,
  resolvePromptLabelMeta,
} from '../ai-helper';
import {
  cloneAiPromptApi,
  getAiPromptPageApi,
  promoteAiPromptApi,
} from '../api/ai';
import AiPromptFormDrawer from './ai-prompt-form-drawer.vue';
import AiPromptVersionsDrawer from './ai-prompt-versions-drawer.vue';

/**
 * 版本化提示词库页签（Tab B）：
 * 承载聚合列表、历史版本切流/回滚与平台共享模板一键克隆。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiPromptTab' });

const { hasAccessByCodes } = useAccess();
const canManage = computed(() => hasAccessByCodes([AI_PERMS.PROMPT_MANAGE]));

const formOpen = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const activeVersion = ref<AiPromptVersionVO | null>(null);
const presetCode = ref('');
const presetName = ref('');

const versionsOpen = ref(false);
const activePrompt = ref<AiPromptPageItemVO | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<AiPromptPageItemVO, AiPromptPageQuery>({
  formOptions: {
    schema: createAiPromptSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createAiPromptColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getAiPromptPageApi(query as AiPromptPageQuery);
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
  activeVersion.value = null;
  presetCode.value = '';
  presetName.value = '';
  formOpen.value = true;
}

function openAppendVersion(row: AiPromptPageItemVO): void {
  formMode.value = 'create';
  activeVersion.value = null;
  presetCode.value = row.promptCode;
  presetName.value = row.promptName;
  formOpen.value = true;
}

function openVersions(row: AiPromptPageItemVO): void {
  activePrompt.value = row;
  versionsOpen.value = true;
}

function handleEditVersion(version: AiPromptVersionVO): void {
  versionsOpen.value = false;
  formMode.value = 'edit';
  activeVersion.value = version;
  presetCode.value = version.promptCode;
  presetName.value = version.promptName;
  formOpen.value = true;
}

async function handleQuickPromote(row: AiPromptPageItemVO): Promise<void> {
  try {
    await promoteAiPromptApi(row.id, { targetLabel: 'PROD' });
    message.success(`已将「${row.promptName}」发布为 PROD`);
    await gridApi.query();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '发布提示词失败'));
  }
}

async function handleQuickClone(row: AiPromptPageItemVO): Promise<void> {
  try {
    await cloneAiPromptApi(row.id);
    message.success('已克隆平台提示词至本租户');
    await gridApi.query();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '克隆提示词失败'));
  }
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="ai-prompt-table">
        <template #toolbar-actions>
          <Button
            v-if="canManage"
            data-testid="ai-prompt-add-btn"
            type="primary"
            @click="openCreate"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新建提示词
          </Button>
        </template>

        <template #promptName="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="truncate">{{ row.promptName }}</span>
            <Tag v-if="row.shared" color="default">平台只读</Tag>
          </div>
        </template>

        <template #activeVersion="{ row }">
          <div class="inline-flex items-center justify-center gap-1">
            <span class="tabular-nums text-xs">v{{ row.activeVersionNo }}</span>
            <Tag :color="resolvePromptLabelMeta(row.activeLabel).color">
              {{ resolvePromptLabelMeta(row.activeLabel).label }}
            </Tag>
          </div>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button size="small" type="link" @click="openVersions(row)">
              版本历史
            </Button>
            <Button
              v-if="canManage && row.canManage"
              size="small"
              type="link"
              @click="openAppendVersion(row)"
            >
              追加版本
            </Button>
            <Button
              v-if="canManage && row.canManage && row.activeLabel !== 'PROD'"
              :data-testid="`ai-prompt-promote-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleQuickPromote(row)"
            >
              发布
            </Button>
            <Button
              v-if="canManage && row.shared"
              :data-testid="`ai-prompt-clone-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleQuickClone(row)"
            >
              克隆
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <AiPromptFormDrawer
      v-model:open="formOpen"
      :mode="formMode"
      :preset-code="presetCode"
      :preset-name="presetName"
      :version="activeVersion"
      @saved="gridApi.query()"
    />

    <AiPromptVersionsDrawer
      v-model:open="versionsOpen"
      :prompt="activePrompt"
      @changed="gridApi.query()"
      @edit-version="handleEditVersion"
    />
  </div>
</template>
