<script lang="ts" setup>
import type {
  SsoClientPageQuery,
  SsoClientSecretOnceVO,
  SsoClientStatus,
  SsoClientVO,
  SsoSecretGraceHours,
} from '../api/sso-server';
import type { SsoOneTimeSecretPayload } from './sso-secret-once-modal.vue';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deleteSsoClientApi,
  getSsoClientPageApi,
  revokeSsoClientSecondarySecretApi,
  rotateSsoClientSecretApi,
  updateSsoClientStatusApi,
} from '../api/sso-server';
import {
  createSsoClientColumns,
  createSsoClientSearchSchema,
} from '../sso-server-config';
import {
  copyPlainText,
  formatGraceRemaining,
  hasActiveSecondarySecret,
  resolveClientStatusMeta,
  resolveClientTypeMeta,
  SSO_SERVER_PERMS,
} from '../sso-server-helper';
import SsoClientFormDrawer from './sso-client-form-drawer.vue';
import SsoClientIntegrationModal from './sso-client-integration-modal.vue';
import SsoSecretOnceModal from './sso-secret-once-modal.vue';
import SsoSecretRotateModal from './sso-secret-rotate-modal.vue';

/**
 * VBen 统一身份源 OIDC 客户端应用管理页签（Tab 1）：
 * 基于 useVbenVxeGrid 提供分页检索、clientId 一键复制、机密/公开端识别、
 * 副密钥宽限期及立即作废、双密钥轮换一次回显与只读接入参数弹窗。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'SsoClientTab' });

const { hasAccessByCodes } = useAccess();
const canUpdate = computed(() => hasAccessByCodes([SSO_SERVER_PERMS.UPDATE]));
const statusUpdatingIds = reactive(new Set<string>());
const rotateSubmitting = ref(false);

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: SsoClientFormDrawer,
});

const [RotateModal, rotateModalApi] = useVbenModal({
  connectedComponent: SsoSecretRotateModal,
});

const [SecretOnceModal, secretOnceModalApi] = useVbenModal({
  connectedComponent: SsoSecretOnceModal,
});

const [IntegrationModal, integrationModalApi] = useVbenModal({
  connectedComponent: SsoClientIntegrationModal,
});

const [Grid, gridApi] = useVbenVxeGrid<SsoClientVO, SsoClientPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createSsoClientSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createSsoClientColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getSsoClientPageApi(query as SsoClientPageQuery);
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

function openEditDrawer(row: SsoClientVO): void {
  formDrawerApi.setData({ clientRecordId: row.id, mode: 'edit' }).open();
}

function openRotateModal(row: SsoClientVO): void {
  if (row.clientType !== 'CONFIDENTIAL') {
    return;
  }
  rotateModalApi
    .setData({
      clientId: row.clientId,
      clientName: row.clientName,
      id: row.id,
    })
    .open();
}

function openIntegrationModal(client: null | SsoClientVO = null): void {
  integrationModalApi.setData({ client }).open();
}

function showOneTimeSecret(
  action: 'create' | 'rotate',
  res: SsoClientSecretOnceVO,
): void {
  if (!res.plainSecret) {
    message.success(
      action === 'create'
        ? `已创建公开客户端【${res.client.clientName}】`
        : '已更新客户端密钥',
    );
    return;
  }
  const payload: SsoOneTimeSecretPayload = {
    action,
    clientId: res.client.clientId,
    clientName: res.client.clientName,
    secondarySecretExpireTime: res.client.secondarySecretExpireTime,
    secret: res.plainSecret,
  };
  secretOnceModalApi.setData(payload).open();
}

function handleClientCreated(res: SsoClientSecretOnceVO): void {
  showOneTimeSecret('create', res);
  void gridApi.query();
}

function handleClientSaved(): void {
  void gridApi.query();
}

async function handleConfirmRotate(payload: {
  clientName: string;
  graceHours: SsoSecretGraceHours;
  id: string;
}): Promise<void> {
  if (rotateSubmitting.value) {
    return;
  }
  rotateSubmitting.value = true;
  rotateModalApi.setState({ confirmLoading: true, submitting: true });
  try {
    const rotated = await rotateSsoClientSecretApi(payload.id, {
      graceHours: payload.graceHours,
    });
    await rotateModalApi.close();
    showOneTimeSecret('rotate', rotated);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '轮换客户端密钥失败，请稍后重试'),
    );
  } finally {
    rotateSubmitting.value = false;
    rotateModalApi.setState({ confirmLoading: false, submitting: false });
  }
}

function handleRevokeSecondary(row: SsoClientVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认立即作废客户端【${row.clientName}】处于宽限期内的副密钥吗？作废后尚未切换新密钥的接入方请求将立即被拒绝。`,
    okButtonProps: { danger: true },
    okText: '确认立即作废',
    onOk: async () => {
      try {
        await revokeSsoClientSecondarySecretApi(row.id);
        message.success(`已作废客户端【${row.clientName}】的宽限副密钥`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '作废副密钥失败，请稍后重试'),
        );
      }
    },
    title: '作废宽限副密钥确认',
  });
}

async function handleToggleStatus(
  row: SsoClientVO,
  checked: boolean,
): Promise<void> {
  if (!canUpdate.value || statusUpdatingIds.has(row.id)) {
    return;
  }
  const previousStatus: SsoClientStatus = row.status;
  const nextStatus: SsoClientStatus = checked ? 0 : 1;
  if (previousStatus === nextStatus) {
    return;
  }
  row.status = nextStatus;
  statusUpdatingIds.add(row.id);
  try {
    await updateSsoClientStatusApi(row.id, nextStatus);
    message.success(
      nextStatus === 0
        ? `已启用客户端【${row.clientName}】`
        : `已停用客户端【${row.clientName}】并吊销活跃令牌`,
    );
    await gridApi.query();
  } catch (error) {
    row.status = previousStatus;
    message.error(
      resolveContextualErrorMessage(error, '切换客户端状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function handleDeleteClient(row: SsoClientVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除客户端应用【${row.clientName}】(${row.clientId}) 吗？删除后将立即吊销该客户端签发的全部活跃令牌及刷新令牌，接入系统将无法继续单点登录。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteSsoClientApi(row.id);
        message.success(`已删除客户端应用【${row.clientName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除客户端失败，请稍后重试'),
        );
      }
    },
    title: '删除客户端确认',
  });
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="sso-client-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[SSO_SERVER_PERMS.CREATE]"
              data-testid="sso-client-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新建客户端
            </Button>
            <Button
              data-testid="sso-client-discovery-btn"
              variant="outlined"
              @click="openIntegrationModal(null)"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:connection" />
              </template>
              Discovery 与 JWKS
            </Button>
          </div>
        </template>

        <template #clientName="{ row }">
          <div class="flex items-center gap-1.5">
            <span
              class="text-foreground truncate font-medium"
              :title="row.clientName"
            >
              {{ row.clientName }}
            </span>
            <Tag v-if="row.allowCrossTenant" color="warning">跨租户</Tag>
          </div>
        </template>

        <template #clientId="{ row }">
          <div class="inline-flex max-w-full items-center gap-1">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.clientId"
            >
              {{ row.clientId }}
            </span>
            <Button
              aria-label="复制 Client ID"
              class="shrink-0 px-1"
              size="small"
              type="link"
              @click="copyPlainText(row.clientId, '已复制 Client ID')"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
            </Button>
          </div>
        </template>

        <template #clientType="{ row }">
          <Tag :color="resolveClientTypeMeta(row.clientType).color">
            {{ resolveClientTypeMeta(row.clientType).label }}
          </Tag>
        </template>

        <template #authorizedGrantTypes="{ row }">
          <Tooltip
            :title="`Grant: ${row.authorizedGrantTypes.join('、')} | Scope: ${row.allowedScopes.join('、')}`"
          >
            <div class="inline-flex flex-wrap items-center gap-1">
              <Tag class="font-mono" color="default">
                {{ row.authorizedGrantTypes[0] || 'authorization_code' }}
              </Tag>
              <Tag
                v-if="row.authorizedGrantTypes.length > 1"
                class="tabular-nums"
              >
                +{{ row.authorizedGrantTypes.length - 1 }}
              </Tag>
            </div>
          </Tooltip>
        </template>

        <template #requirePkce="{ row }">
          <Tag :color="row.requirePkce ? 'success' : 'default'">
            {{ row.requirePkce ? 'S256' : '可选' }}
          </Tag>
        </template>

        <template #secondarySecretMask="{ row }">
          <div
            v-if="
              row.clientType === 'CONFIDENTIAL' && hasActiveSecondarySecret(row)
            "
            class="inline-flex max-w-full items-center gap-1"
          >
            <Tooltip
              :title="
                row.secondarySecretExpireTime
                  ? `截止：${row.secondarySecretExpireTime}`
                  : '副密钥宽限有效中'
              "
            >
              <Tag class="!me-0 min-w-0 truncate tabular-nums" color="warning">
                {{ formatGraceRemaining(row.secondarySecretExpireTime) }}
              </Tag>
            </Tooltip>
            <Button
              v-access:code="[SSO_SERVER_PERMS.ROTATE_SECRET]"
              class="shrink-0 px-0"
              danger
              :data-testid="`sso-client-revoke-secondary-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleRevokeSecondary(row)"
            >
              作废
            </Button>
          </div>
          <span
            v-else-if="row.clientType === 'CONFIDENTIAL'"
            class="text-muted-foreground text-xs"
          >
            无
          </span>
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换客户端 ${row.clientName} 状态（${resolveClientStatusMeta(row.status).label}）`"
            :checked="row.status === 0"
            checked-children="启"
            :data-testid="`sso-client-status-switch-${row.id}`"
            :disabled="!canUpdate || statusUpdatingIds.has(row.id)"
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
              v-access:code="[SSO_SERVER_PERMS.UPDATE]"
              class="px-1"
              :data-testid="`sso-client-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              class="px-1"
              :data-testid="`sso-client-integration-btn-${row.id}`"
              size="small"
              type="link"
              @click="openIntegrationModal(row)"
            >
              接入
            </Button>
            <Button
              v-if="row.clientType === 'CONFIDENTIAL'"
              v-access:code="[SSO_SERVER_PERMS.ROTATE_SECRET]"
              class="px-1"
              :data-testid="`sso-client-rotate-btn-${row.id}`"
              size="small"
              type="link"
              @click="openRotateModal(row)"
            >
              轮换
            </Button>
            <Button
              v-access:code="[SSO_SERVER_PERMS.DELETE]"
              class="px-1"
              danger
              :data-testid="`sso-client-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleDeleteClient(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <FormDrawer @created="handleClientCreated" @saved="handleClientSaved" />
    <RotateModal :loading="rotateSubmitting" @confirm="handleConfirmRotate" />
    <SecretOnceModal />
    <IntegrationModal />
  </div>
</template>
