<script lang="ts" setup>
import type {
  MessageBinaryFlag,
  MessageChannelPageQuery,
  MessageChannelVO,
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
  deleteMessageChannelApi,
  getMessageChannelPageApi,
  MESSAGE_PERMS,
  updateMessageChannelStatusApi,
} from '../api/message';
import {
  createMessageChannelColumns,
  createMessageChannelSearchSchema,
} from '../message-config';
import {
  buildChannelPublicConfigSummary,
  normalizeChannelSearchQuery,
  resolveChannelTypeMeta,
  resolveEnableStatusMeta,
  summarizeChannelSecretStatus,
} from '../message-helper';
import MessageChannelFormDrawer from './message-channel-form-drawer.vue';

/**
 * VBen 消息渠道管理页签（Tab 1）：
 * 基于 useVbenVxeGrid 实现分页筛选、脱敏摘要展示、乐观启停回滚、安全删除及渠道抽屉联动。
 *
 * @author Ateng
 * @since 2026-12-13
 */
defineOptions({ name: 'MessageChannelTab' });

const emit = defineEmits<{
  changed: [];
}>();

const { hasAccessByCodes } = useAccess();
const canManageChannel = computed(() =>
  hasAccessByCodes([MESSAGE_PERMS.CHANNEL]),
);
const statusUpdatingIds = reactive(new Set<string>());

const [ChannelDrawer, channelDrawerApi] = useVbenDrawer({
  connectedComponent: MessageChannelFormDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  MessageChannelVO,
  MessageChannelPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createMessageChannelSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMessageChannelColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeChannelSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getMessageChannelPageApi(
            query as MessageChannelPageQuery,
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
  channelDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: MessageChannelVO): void {
  channelDrawerApi.setData({ channelId: row.id, mode: 'edit' }).open();
}

function handleDrawerSaved(): void {
  emit('changed');
  void gridApi.query();
}

async function handleToggleStatus(
  row: MessageChannelVO,
  checked: boolean,
): Promise<void> {
  if (!canManageChannel.value || statusUpdatingIds.has(row.id)) {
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
    await updateMessageChannelStatusApi(row.id, nextStatus);
    message.success(
      nextStatus === 0
        ? `已启用消息渠道【${row.channelName}】`
        : `已停用消息渠道【${row.channelName}】`,
    );
    emit('changed');
    await gridApi.query();
  } catch (error) {
    row.status = previousStatus;
    message.error(
      resolveContextualErrorMessage(error, '切换渠道状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function handleDeleteChannel(row: MessageChannelVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除消息渠道【${row.channelName} (${row.channelCode})】吗？若该渠道仍被启用中的消息模板绑定，服务端将阻断删除以保护线上通知业务。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMessageChannelApi(row.id);
        message.success(`已删除消息渠道【${row.channelName}】`);
        emit('changed');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除消息渠道失败，请稍后重试'),
        );
      }
    },
    title: '删除消息渠道确认',
  });
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="message-channel-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[MESSAGE_PERMS.CHANNEL]"
              data-testid="message-channel-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新建渠道
            </Button>
          </div>
        </template>

        <template #channelName="{ row }">
          <div class="inline-flex max-w-full items-center gap-1.5">
            <span class="text-foreground truncate font-medium">
              {{ row.channelName }}
            </span>
            <Tag v-if="row.isDefault === 1" color="processing">默认</Tag>
          </div>
        </template>

        <template #channelCode="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.channelCode }}
          </span>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolveChannelTypeMeta(row.channelType).color">
            {{ resolveChannelTypeMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #publicConfig="{ row }">
          <span
            class="text-muted-foreground block truncate text-xs"
            :title="buildChannelPublicConfigSummary(row)"
          >
            {{ buildChannelPublicConfigSummary(row) }}
          </span>
        </template>

        <template #secretStatus="{ row }">
          <div class="flex flex-wrap items-center gap-1">
            <Tag
              v-for="label in summarizeChannelSecretStatus(
                row.channelType,
                row.secretStatus,
              )"
              :key="label"
              :color="label.includes('已配置') ? 'success' : 'default'"
            >
              {{ label }}
            </Tag>
          </div>
        </template>

        <template #platformShared="{ row }">
          <Tag :color="row.platformShared === 1 ? 'processing' : 'default'">
            {{ row.platformShared === 1 ? '共享' : '私有' }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换渠道 ${row.channelName} 状态（${resolveEnableStatusMeta(row.status).label}）`"
            :checked="row.status === 0"
            checked-children="启"
            :data-testid="`message-channel-status-switch-${row.id}`"
            :disabled="!canManageChannel || statusUpdatingIds.has(row.id)"
            :loading="statusUpdatingIds.has(row.id)"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-access:code="[MESSAGE_PERMS.CHANNEL]"
              class="px-1"
              :data-testid="`message-channel-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-access:code="[MESSAGE_PERMS.CHANNEL]"
              class="px-1"
              danger
              :data-testid="`message-channel-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleDeleteChannel(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <ChannelDrawer @saved="handleDrawerSaved" />
  </div>
</template>
