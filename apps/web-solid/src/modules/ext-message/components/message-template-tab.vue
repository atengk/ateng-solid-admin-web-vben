<script lang="ts" setup>
import type {
  MessageBinaryFlag,
  MessageChannelOptionVO,
  MessageTemplatePageQuery,
  MessageTemplateVO,
} from '../api/message';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deleteMessageTemplateApi,
  getMessageTemplatePageApi,
  MESSAGE_PERMS,
  updateMessageTemplateStatusApi,
} from '../api/message';
import {
  createMessageTemplateColumns,
  createMessageTemplateSearchSchema,
} from '../message-config';
import {
  normalizeTemplateSearchQuery,
  resolveChannelTypeMeta,
  resolveContentTypeMeta,
  resolveEnableStatusMeta,
} from '../message-helper';
import MessageTemplateFormDrawer from './message-template-form-drawer.vue';

/**
 * VBen 消息模板管理页签（Tab 2）：
 * 基于 useVbenVxeGrid 实现模板检索、通道×体裁标签展示、乐观状态切换、模板编辑与行内快捷发信入口。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'MessageTemplateTab' });

const props = withDefaults(
  defineProps<{
    /** 当前租户启用态渠道下拉选项 */
    channelOptions?: readonly MessageChannelOptionVO[];
  }>(),
  {
    channelOptions: () => [],
  },
);

const emit = defineEmits<{
  changed: [];
  sendTemplate: [templateId: string];
}>();

const { hasAccessByCodes } = useAccess();
const canManageTemplate = computed(() =>
  hasAccessByCodes([MESSAGE_PERMS.TEMPLATE]),
);
const statusUpdatingIds = reactive(new Set<string>());

const [TemplateDrawer, templateDrawerApi] = useVbenDrawer({
  connectedComponent: MessageTemplateFormDrawer,
});

const channelNameMap = computed(() => {
  const map = new Map<string, string>();
  for (const ch of props.channelOptions) {
    map.set(ch.id, `${ch.channelName} (${ch.channelCode})`);
  }
  return map;
});

const [Grid, gridApi] = useVbenVxeGrid<
  MessageTemplateVO,
  MessageTemplatePageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createMessageTemplateSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMessageTemplateColumns(),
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
          const page = await getMessageTemplatePageApi(
            query as MessageTemplatePageQuery,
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

function resolveTemplateBindingSummary(row: MessageTemplateVO): string {
  if (row.channelType === 'SMS' && row.providerTemplateId) {
    return row.providerTemplateId;
  }
  if (row.channelId) {
    return channelNameMap.value.get(row.channelId) ?? `渠道 #${row.channelId}`;
  }
  return '默认路由';
}

function openCreateDrawer(): void {
  templateDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: MessageTemplateVO): void {
  templateDrawerApi.setData({ mode: 'edit', templateId: row.id }).open();
}

function handleSendTemplate(row: MessageTemplateVO): void {
  emit('sendTemplate', row.id);
}

function handleDrawerSaved(): void {
  emit('changed');
  void gridApi.query();
}

async function handleToggleStatus(
  row: MessageTemplateVO,
  checked: boolean,
): Promise<void> {
  if (!canManageTemplate.value || statusUpdatingIds.has(row.id)) {
    return;
  }
  const previousStatus: MessageBinaryFlag = row.status;
  const nextStatus: MessageBinaryFlag = checked ? 0 : 1;
  if (previousStatus === nextStatus) {
    return;
  }
  row.status = nextStatus;
  statusUpdatingIds.add(row.id);
  try {
    await updateMessageTemplateStatusApi(row.id, nextStatus);
    message.success(
      nextStatus === 0
        ? `已启用消息模板【${row.templateName}】`
        : `已停用消息模板【${row.templateName}】`,
    );
    emit('changed');
    await gridApi.query();
  } catch (error) {
    row.status = previousStatus;
    message.error(
      resolveContextualErrorMessage(error, '切换模板状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function handleDeleteTemplate(row: MessageTemplateVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除消息模板【${row.templateName} (${row.templateCode})】吗？删除为逻辑软删，不影响历史发送台账的审计追溯。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMessageTemplateApi(row.id);
        message.success(`已删除消息模板【${row.templateName}】`);
        emit('changed');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除消息模板失败，请稍后重试'),
        );
      }
    },
    title: '删除消息模板确认',
  });
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="message-template-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[MESSAGE_PERMS.TEMPLATE]"
              data-testid="message-template-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新建模板
            </Button>
          </div>
        </template>

        <template #templateName="{ row }">
          <span class="text-foreground font-medium">
            {{ row.templateName }}
          </span>
        </template>

        <template #templateCode="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.templateCode }}
          </span>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolveChannelTypeMeta(row.channelType).color">
            {{ resolveChannelTypeMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #contentType="{ row }">
          <Tag :color="resolveContentTypeMeta(row.contentType).color">
            {{ resolveContentTypeMeta(row.contentType).label }}
          </Tag>
        </template>

        <template #providerTemplateId="{ row }">
          <span
            class="text-muted-foreground block truncate text-xs"
            :title="resolveTemplateBindingSummary(row)"
          >
            {{ resolveTemplateBindingSummary(row) }}
          </span>
        </template>

        <template #platformShared="{ row }">
          <Tag :color="row.platformShared === 1 ? 'processing' : 'default'">
            {{ row.platformShared === 1 ? '共享' : '租户私有' }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换模板 ${row.templateName} 状态（${resolveEnableStatusMeta(row.status).label}）`"
            :checked="row.status === 0"
            checked-children="启"
            :data-testid="`message-template-status-switch-${row.id}`"
            :disabled="!canManageTemplate || statusUpdatingIds.has(row.id)"
            :loading="statusUpdatingIds.has(row.id)"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #updateTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.updateTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-access:code="[MESSAGE_PERMS.TEMPLATE]"
              class="px-1"
              :data-testid="`message-template-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-access:code="[MESSAGE_PERMS.SEND]"
              class="px-1"
              :data-testid="`message-template-send-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleSendTemplate(row)"
            >
              发信
            </Button>
            <Button
              v-access:code="[MESSAGE_PERMS.TEMPLATE]"
              class="px-1"
              danger
              :data-testid="`message-template-delete-btn-${row.id}`"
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

    <TemplateDrawer
      :channel-options="props.channelOptions"
      @saved="handleDrawerSaved"
    />
  </div>
</template>
