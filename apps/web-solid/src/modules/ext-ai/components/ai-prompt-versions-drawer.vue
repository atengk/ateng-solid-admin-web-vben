<script lang="ts" setup>
import type { AiPromptPageItemVO, AiPromptVersionVO } from '../api/types';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import { Button, Drawer, message, Modal, Table, Tag } from 'antdv-next';

import {
  AI_PERMS,
  resolveAiErrorMessage,
  resolvePromptLabelMeta,
} from '../ai-helper';
import {
  cloneAiPromptApi,
  deleteAiPromptApi,
  getAiPromptVersionsApi,
  promoteAiPromptApi,
} from '../api/ai';

/**
 * 提示词多行历史版本抽屉：
 * 支持任意版本一键发布/回滚为 `PROD`/`CANARY`、删除与平台模板克隆。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiPromptVersionsDrawer' });

const props = defineProps<{
  open: boolean;
  prompt: AiPromptPageItemVO | null;
}>();

const emit = defineEmits<{
  changed: [];
  editVersion: [version: AiPromptVersionVO];
  'update:open': [value: boolean];
}>();

const { hasAccessByCodes } = useAccess();
const canManage = computed(() => hasAccessByCodes([AI_PERMS.PROMPT_MANAGE]));

const loading = ref(false);
const versions = ref<AiPromptVersionVO[]>([]);

const columns = [
  { dataIndex: 'versionNo', key: 'versionNo', title: '版本', width: 72 },
  { dataIndex: 'label', key: 'label', title: '通道标签', width: 108 },
  { dataIndex: 'content', ellipsis: true, key: 'content', title: '模板正文' },
  { dataIndex: 'updateTime', key: 'updateTime', title: '更新时间', width: 158 },
  { key: 'action', title: '操作', width: 236 },
];

function asVersionRow(record: unknown): AiPromptVersionVO {
  return record as AiPromptVersionVO;
}

async function loadVersions(): Promise<void> {
  if (!props.prompt) {
    versions.value = [];
    return;
  }
  loading.value = true;
  try {
    versions.value = await getAiPromptVersionsApi(
      props.prompt.promptCode,
      props.prompt.platformShared,
    );
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载提示词历史版本失败'));
  } finally {
    loading.value = false;
  }
}

async function handlePromote(
  ver: AiPromptVersionVO,
  targetLabel: 'CANARY' | 'PROD',
): Promise<void> {
  try {
    await promoteAiPromptApi(ver.id, { targetLabel });
    message.success(`已将 v${ver.versionNo} 切换为 ${targetLabel}`);
    await loadVersions();
    emit('changed');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '切流提示词版本失败'));
  }
}

async function handleClone(ver: AiPromptVersionVO): Promise<void> {
  try {
    await cloneAiPromptApi(ver.id);
    message.success('已克隆至本租户');
    emit('changed');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '克隆平台提示词失败'));
  }
}

function handleDelete(ver: AiPromptVersionVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除「${ver.promptCode}」v${ver.versionNo} 吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiPromptApi(ver.id);
        message.success('已删除提示词版本');
        await loadVersions();
        emit('changed');
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除提示词版本失败'));
      }
    },
    title: '删除提示词版本',
  });
}

watch(
  () => [props.open, props.prompt?.promptCode] as const,
  ([opened]) => {
    if (opened && props.prompt) {
      void loadVersions();
    }
  },
);
</script>

<template>
  <Drawer
    :open="open"
    :title="prompt ? `提示词历史版本：${prompt.promptName}` : '提示词历史版本'"
    :width="820"
    @close="emit('update:open', false)"
  >
    <div data-testid="ai-prompt-versions-drawer">
      <Table
        bordered
        :columns="columns"
        :data-source="versions"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'versionNo'">
            <span class="tabular-nums">
              v{{ asVersionRow(record).versionNo }}
            </span>
          </template>
          <template v-else-if="column.key === 'label'">
            <Tag
              :color="resolvePromptLabelMeta(asVersionRow(record).label).color"
            >
              {{ resolvePromptLabelMeta(asVersionRow(record).label).label }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <div class="flex flex-wrap items-center gap-1">
              <Button
                v-if="canManage && asVersionRow(record).canManage"
                size="small"
                type="link"
                @click="emit('editVersion', asVersionRow(record))"
              >
                编辑
              </Button>
              <Button
                v-if="
                  canManage &&
                  asVersionRow(record).canManage &&
                  asVersionRow(record).label !== 'PROD'
                "
                :data-testid="`ai-prompt-promote-btn-${asVersionRow(record).id}`"
                size="small"
                type="link"
                @click="handlePromote(asVersionRow(record), 'PROD')"
              >
                设为生产
              </Button>
              <Button
                v-if="canManage && asVersionRow(record).shared"
                :data-testid="`ai-prompt-clone-btn-${asVersionRow(record).id}`"
                size="small"
                type="link"
                @click="handleClone(asVersionRow(record))"
              >
                克隆
              </Button>
              <Button
                v-if="canManage && asVersionRow(record).canManage"
                danger
                size="small"
                type="link"
                @click="handleDelete(asVersionRow(record))"
              >
                删除
              </Button>
            </div>
          </template>
        </template>
      </Table>
    </div>
  </Drawer>
</template>
