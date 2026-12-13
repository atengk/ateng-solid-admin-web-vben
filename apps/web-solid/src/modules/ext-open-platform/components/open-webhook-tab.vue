<script lang="ts" setup>
import type {
  GracePeriodHours,
  OpenAppVO,
  OpenWebhookEventDefinition,
  OpenWebhookPageQuery,
  OpenWebhookSecretCreatedVO,
  OpenWebhookToggleStatus,
  OpenWebhookVO,
} from '../api/open-platform';
import type { OneTimeSecretPayload } from './open-secret-once-modal.vue';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { ref, watch } from 'vue';

import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deleteOpenWebhookApi,
  getOpenWebhookPageApi,
  resetOpenWebhookCircuitApi,
  revokeOpenWebhookSecondarySecretApi,
  rotateOpenWebhookSecretApi,
  updateOpenWebhookStatusApi,
} from '../api/open-platform';
import {
  createOpenWebhookColumns,
  createOpenWebhookSearchSchema,
} from '../open-platform-config';
import {
  formatSecondaryGraceRemaining,
  OPEN_PLATFORM_PERMS,
  resolveWebhookStatusMeta,
} from '../open-platform-helper';
import OpenSecretOnceModal from './open-secret-once-modal.vue';
import OpenWebhookFormDrawer from './open-webhook-form-drawer.vue';
import OpenWebhookTestDrawer from './open-webhook-test-drawer.vue';
import SecretRotateModal from './secret-rotate-modal.vue';

/**
 * VBen 出站 Webhook 订阅治理页签（Tab 2）：
 * 支持按名称/关联应用/状态检索、弱关联应用（留空独立订阅）、测试推送即时诊断回执、
 * 双密钥轮换与副密钥吊销、熔断跳过计数红标展示及仅熔断态重置熔断。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'OpenWebhookTab' });

const props = defineProps<{
  /** 本租户可选开放应用清单 */
  appOptions: readonly OpenAppVO[];
  /** 服务端注册的可订阅事件目录 */
  eventTypes: readonly OpenWebhookEventDefinition[];
  /** 事件目录加载状态 */
  eventTypesLoading?: boolean;
}>();

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: OpenWebhookFormDrawer,
});

const [TestDrawer, testDrawerApi] = useVbenDrawer({
  connectedComponent: OpenWebhookTestDrawer,
});

const rotateSubmitting = ref(false);

const [RotateModal, rotateModalApi] = useVbenModal({
  connectedComponent: SecretRotateModal,
});

const [SecretOnceModal, secretOnceModalApi] = useVbenModal({
  connectedComponent: OpenSecretOnceModal,
});

const [Grid, gridApi] = useVbenVxeGrid<OpenWebhookVO, OpenWebhookPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createOpenWebhookSearchSchema(props.appOptions),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOpenWebhookColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getOpenWebhookPageApi(
            query as OpenWebhookPageQuery,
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
  formDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: OpenWebhookVO): void {
  formDrawerApi.setData({ mode: 'edit', webhookId: row.id }).open();
}

function openRotateModal(row: OpenWebhookVO): void {
  rotateModalApi
    .setData({
      id: row.id,
      targetLabel: 'Webhook 订阅',
      targetName: row.webhookName,
    })
    .open();
}

function openTestDrawer(row: OpenWebhookVO): void {
  testDrawerApi
    .setData({ webhookId: row.id, webhookName: row.webhookName })
    .open();
}

function showOneTimeSecret(
  action: 'create' | 'rotate',
  created: OpenWebhookSecretCreatedVO,
): void {
  const payload: OneTimeSecretPayload = {
    action,
    kind: 'webhook',
    secondarySecretExpireTime: created.secondarySecretExpireTime,
    secret: created.webhookSecret,
    targetName: created.webhookName,
  };
  secretOnceModalApi.setData(payload).open();
}

function handleWebhookCreated(created: OpenWebhookSecretCreatedVO): void {
  showOneTimeSecret('create', created);
  void gridApi.query();
}

function handleWebhookSaved(): void {
  void gridApi.query();
}

async function handleConfirmRotate(payload: {
  gracePeriodHours: GracePeriodHours;
  id: string;
}): Promise<void> {
  if (rotateSubmitting.value) {
    return;
  }
  rotateSubmitting.value = true;
  rotateModalApi.setState({ confirmLoading: true, submitting: true });
  try {
    const rotated = await rotateOpenWebhookSecretApi(payload.id, {
      gracePeriodHours: payload.gracePeriodHours,
    });
    await rotateModalApi.close();
    showOneTimeSecret('rotate', rotated);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '轮换 Webhook 密钥失败，请稍后重试'),
    );
  } finally {
    rotateSubmitting.value = false;
    rotateModalApi.setState({ confirmLoading: false, submitting: false });
  }
}

function handleRevokeSecondary(row: OpenWebhookVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认立即吊销订阅【${row.webhookName}】宽限期内的副密钥吗？吊销后出站请求将仅携带主密钥签名。`,
    okButtonProps: { danger: true },
    okText: '确认立即吊销',
    onOk: async () => {
      try {
        await revokeOpenWebhookSecondarySecretApi(row.id);
        message.success(`已吊销订阅【${row.webhookName}】的副密钥`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '吊销 Webhook 副密钥失败，请稍后重试',
          ),
        );
      }
    },
    title: '吊销 Webhook 副密钥确认',
  });
}

function handleResetCircuit(row: OpenWebhookVO): void {
  if (row.status !== 'CIRCUIT_OPEN') {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认手动复位订阅【${row.webhookName}】的熔断状态吗？复位后状态将恢复为正常启用并清零连续失败与跳过计数（${row.skippedCount} 次）。建议先使用“测试”确认对端已恢复接收。`,
    okText: '确认重置熔断',
    onOk: async () => {
      try {
        await resetOpenWebhookCircuitApi(row.id);
        message.success(`已复位订阅【${row.webhookName}】的熔断状态`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '重置 Webhook 熔断失败，请稍后重试',
          ),
        );
      }
    },
    title: '重置 Webhook 熔断确认',
  });
}

function handleToggleStatus(row: OpenWebhookVO): void {
  const nextStatus: OpenWebhookToggleStatus =
    row.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
  const actionLabel = nextStatus === 'ACTIVE' ? '启用' : '停用';
  Modal.confirm({
    cancelText: '取消',
    content: `确认将订阅【${row.webhookName}】状态切换为「${actionLabel}」吗？`,
    okText: `确认${actionLabel}`,
    onOk: async () => {
      try {
        await updateOpenWebhookStatusApi(row.id, nextStatus);
        message.success(`已${actionLabel}订阅【${row.webhookName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            `${actionLabel} Webhook 订阅失败，请稍后重试`,
          ),
        );
      }
    },
    title: `${actionLabel} Webhook 订阅确认`,
  });
}

function handleDeleteWebhook(row: OpenWebhookVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除出站 Webhook 订阅【${row.webhookName}】吗？删除后将不再向该地址投递任何事件通知。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteOpenWebhookApi(row.id);
        message.success(`已删除订阅【${row.webhookName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '删除 Webhook 订阅失败，请稍后重试',
          ),
        );
      }
    },
    title: '删除 Webhook 订阅确认',
  });
}

watch(
  () => props.appOptions,
  (apps) => {
    void gridApi.formApi?.updateSchema?.([
      {
        componentProps: {
          options: apps.map((item) => ({
            label: item.appName,
            value: item.id,
          })),
        },
        fieldName: 'appId',
      },
    ]);
  },
  { deep: true },
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="open-webhook-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              data-testid="open-webhook-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新建订阅
            </Button>
          </div>
        </template>

        <template #webhookName="{ row }">
          <span class="text-foreground font-medium">{{ row.webhookName }}</span>
        </template>

        <template #appName="{ row }">
          <span v-if="row.appName" class="text-foreground text-xs">
            {{ row.appName }}
          </span>
          <Tag v-else color="default">独立订阅</Tag>
        </template>

        <template #targetUrlMasked="{ row }">
          <span
            class="text-muted-foreground block truncate font-mono text-xs"
            :title="row.targetUrlMasked || row.targetUrl"
          >
            {{ row.targetUrlMasked || row.targetUrl }}
          </span>
        </template>

        <template #subscribedEvents="{ row }">
          <Tooltip
            v-if="row.subscribedEvents.length > 0"
            :title="row.subscribedEvents.join('、')"
          >
            <div class="inline-flex max-w-full items-center gap-1">
              <Tag class="!me-0 min-w-0 truncate font-mono" color="processing">
                {{ row.subscribedEvents[0] }}
              </Tag>
              <Tag
                v-if="row.subscribedEvents.length > 1"
                class="!me-0 shrink-0 tabular-nums"
              >
                +{{ row.subscribedEvents.length - 1 }}
              </Tag>
            </div>
          </Tooltip>
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>

        <template #status="{ row }">
          <Tag
            class="tabular-nums"
            :color="
              resolveWebhookStatusMeta(row.status, row.skippedCount).color
            "
            :data-testid="`open-webhook-status-tag-${row.id}`"
          >
            {{ resolveWebhookStatusMeta(row.status, row.skippedCount).label }}
          </Tag>
        </template>

        <template #hasSecondarySecret="{ row }">
          <div
            v-if="row.hasSecondarySecret"
            class="inline-flex max-w-full items-center gap-1"
          >
            <Tooltip
              :title="
                row.secondarySecretExpireTime
                  ? `截止时间：${row.secondarySecretExpireTime}`
                  : '副密钥宽限有效中'
              "
            >
              <Tag class="!me-0 min-w-0 truncate tabular-nums" color="warning">
                {{
                  formatSecondaryGraceRemaining(row.secondarySecretExpireTime)
                }}
              </Tag>
            </Tooltip>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.ROTATE_SECRET]"
              class="shrink-0 px-0"
              danger
              :data-testid="`open-webhook-revoke-secondary-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleRevokeSecondary(row)"
            >
              吊销
            </Button>
          </div>
          <span v-else class="text-muted-foreground text-xs">无</span>
        </template>

        <template #lastDeliveryTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.lastDeliveryTime || '暂无投递' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1"
            :class="
              row.status === 'CIRCUIT_OPEN'
                ? 'flex-wrap gap-y-0.5'
                : 'whitespace-nowrap'
            "
          >
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              class="px-1"
              :data-testid="`open-webhook-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              class="px-1"
              :data-testid="`open-webhook-test-btn-${row.id}`"
              size="small"
              type="link"
              @click="openTestDrawer(row)"
            >
              测试
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.ROTATE_SECRET]"
              class="px-1"
              :data-testid="`open-webhook-rotate-btn-${row.id}`"
              size="small"
              type="link"
              @click="openRotateModal(row)"
            >
              轮换
            </Button>
            <Button
              v-if="row.status === 'CIRCUIT_OPEN'"
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              class="px-1"
              :data-testid="`open-webhook-reset-circuit-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleResetCircuit(row)"
            >
              重置熔断
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              class="px-1"
              :data-testid="`open-webhook-toggle-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleToggleStatus(row)"
            >
              {{ row.status === 'DISABLED' ? '启用' : '停用' }}
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.WEBHOOK]"
              class="px-1"
              danger
              :data-testid="`open-webhook-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleDeleteWebhook(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <FormDrawer
      :app-options="props.appOptions"
      :event-types="props.eventTypes"
      :event-types-loading="props.eventTypesLoading"
      @created="handleWebhookCreated"
      @saved="handleWebhookSaved"
    />

    <TestDrawer />
    <RotateModal :loading="rotateSubmitting" @confirm="handleConfirmRotate" />
    <SecretOnceModal />
  </div>
</template>
