<script lang="ts" setup>
import type {
  GracePeriodHours,
  OpenAppPageQuery,
  OpenAppSecretCreatedVO,
  OpenAppStatus,
  OpenAppVO,
  OpenPlatformScopeDefinition,
} from '../api/open-platform';
import type { OneTimeSecretPayload } from './open-secret-once-modal.vue';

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
  deleteOpenAppApi,
  getOpenAppPageApi,
  revokeOpenAppSecondarySecretApi,
  rotateOpenAppSecretApi,
  updateOpenAppStatusApi,
} from '../api/open-platform';
import {
  createOpenAppColumns,
  createOpenAppSearchSchema,
} from '../open-platform-config';
import {
  copyPlainText,
  DEFAULT_RATE_LIMIT_PER_MINUTE,
  formatSecondaryGraceRemaining,
  OPEN_PLATFORM_PERMS,
  resolveAppStatusMeta,
} from '../open-platform-helper';
import OpenAppFormDrawer from './open-app-form-drawer.vue';
import OpenSecretOnceModal from './open-secret-once-modal.vue';
import SecretRotateModal from './secret-rotate-modal.vue';

/**
 * VBen 开放平台入站应用管理页签（Tab 1）：
 * 基于 useVbenVxeGrid 实现分页检索、复制 AppKey、Scope 摘要、启停开关、
 * 双密钥平滑轮换、副密钥立即吊销及解绑提示删除。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'OpenAppTab' });

const props = defineProps<{
  /** 服务端注册的可用 Scope 目录 */
  scopes: readonly OpenPlatformScopeDefinition[];
  /** Scope 目录加载状态 */
  scopesLoading?: boolean;
}>();

const emit = defineEmits<{
  appsChanged: [];
}>();

const { hasAccessByCodes } = useAccess();
const canUpdate = computed(() =>
  hasAccessByCodes([OPEN_PLATFORM_PERMS.UPDATE]),
);
const statusUpdatingIds = reactive(new Set<string>());

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: OpenAppFormDrawer,
});

const rotateSubmitting = ref(false);

const [RotateModal, rotateModalApi] = useVbenModal({
  connectedComponent: SecretRotateModal,
});

const [SecretOnceModal, secretOnceModalApi] = useVbenModal({
  connectedComponent: OpenSecretOnceModal,
});

const [Grid, gridApi] = useVbenVxeGrid<OpenAppVO, OpenAppPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createOpenAppSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOpenAppColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getOpenAppPageApi(query as OpenAppPageQuery);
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

function openEditDrawer(row: OpenAppVO): void {
  formDrawerApi.setData({ appId: row.id, mode: 'edit' }).open();
}

function openRotateModal(row: OpenAppVO): void {
  rotateModalApi
    .setData({
      id: row.id,
      targetLabel: '开放应用',
      targetName: row.appName,
    })
    .open();
}

function showOneTimeSecret(
  action: 'create' | 'rotate',
  created: OpenAppSecretCreatedVO,
): void {
  const payload: OneTimeSecretPayload = {
    action,
    appKey: created.appKey,
    kind: 'app',
    secondarySecretExpireTime: created.secondarySecretExpireTime,
    secret: created.appSecret,
    targetName: created.appName,
  };
  secretOnceModalApi.setData(payload).open();
}

function handleAppCreated(created: OpenAppSecretCreatedVO): void {
  showOneTimeSecret('create', created);
  emit('appsChanged');
  void gridApi.query();
}

function handleAppSaved(): void {
  emit('appsChanged');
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
    const rotated = await rotateOpenAppSecretApi(payload.id, {
      gracePeriodHours: payload.gracePeriodHours,
    });
    await rotateModalApi.close();
    showOneTimeSecret('rotate', rotated);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '轮换开放应用密钥失败，请稍后重试'),
    );
  } finally {
    rotateSubmitting.value = false;
    rotateModalApi.setState({ confirmLoading: false, submitting: false });
  }
}

function handleRevokeSecondary(row: OpenAppVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认立即吊销开放应用【${row.appName}】当前宽限期内的副密钥吗？吊销后仍在使用旧密钥的客户端请求将立即被拒绝。`,
    okButtonProps: { danger: true },
    okText: '确认立即吊销',
    onOk: async () => {
      try {
        await revokeOpenAppSecondarySecretApi(row.id);
        message.success(`已吊销开放应用【${row.appName}】的副密钥`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '吊销副密钥失败，请稍后重试'),
        );
      }
    },
    title: '吊销宽限副密钥确认',
  });
}

async function handleToggleStatus(
  row: OpenAppVO,
  checked: boolean,
): Promise<void> {
  if (!canUpdate.value || statusUpdatingIds.has(row.id)) {
    return;
  }
  const previousStatus: OpenAppStatus = row.status;
  const nextStatus: OpenAppStatus = checked ? 0 : 1;
  if (previousStatus === nextStatus) {
    return;
  }
  row.status = nextStatus;
  statusUpdatingIds.add(row.id);
  try {
    await updateOpenAppStatusApi(row.id, nextStatus);
    message.success(
      nextStatus === 0
        ? `已启用开放应用【${row.appName}】`
        : `已停用开放应用【${row.appName}】`,
    );
    await gridApi.query();
  } catch (error) {
    row.status = previousStatus;
    message.error(
      resolveContextualErrorMessage(error, '切换应用状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function handleDeleteApp(row: OpenAppVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除开放应用【${row.appName}】吗？删除后该应用凭据立即失效；若有关联的出站 Webhook 订阅，系统将自动解除应用绑定（转为独立订阅）且不会中断回调投递。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteOpenAppApi(row.id);
        message.success(`已删除开放应用【${row.appName}】`);
        emit('appsChanged');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除开放应用失败，请稍后重试'),
        );
      }
    },
    title: '删除开放应用确认',
  });
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="open-app-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.CREATE]"
              data-testid="open-app-create-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新建应用
            </Button>
          </div>
        </template>

        <template #appName="{ row }">
          <span class="text-foreground font-medium">{{ row.appName }}</span>
        </template>

        <template #appKey="{ row }">
          <div class="inline-flex max-w-full items-center gap-1">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.appKey"
            >
              {{ row.appKey }}
            </span>
            <Button
              aria-label="复制 AppKey"
              class="shrink-0 px-1"
              size="small"
              type="link"
              @click="copyPlainText(row.appKey, '已复制 AppKey')"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
            </Button>
          </div>
        </template>

        <template #scopes="{ row }">
          <Tooltip v-if="row.scopes.length > 0" :title="row.scopes.join('、')">
            <div class="inline-flex items-center gap-1">
              <Tag class="font-mono" color="processing">
                {{ row.scopes[0] }}
              </Tag>
              <Tag v-if="row.scopes.length > 1" class="tabular-nums">
                +{{ row.scopes.length - 1 }}
              </Tag>
            </div>
          </Tooltip>
          <span v-else class="text-muted-foreground text-xs">未授权</span>
        </template>

        <template #rateLimitPerMinute="{ row }">
          <span class="text-foreground text-xs tabular-nums">
            {{
              row.rateLimitPerMinute != null
                ? `${row.rateLimitPerMinute} 次/分`
                : `默认 (${DEFAULT_RATE_LIMIT_PER_MINUTE})`
            }}
          </span>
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
              :data-testid="`open-app-revoke-secondary-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleRevokeSecondary(row)"
            >
              吊销
            </Button>
          </div>
          <span v-else class="text-muted-foreground text-xs">无</span>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换应用 ${row.appName} 状态（${resolveAppStatusMeta(row.status).label}）`"
            :checked="row.status === 0"
            checked-children="启"
            :data-testid="`open-app-status-switch-${row.id}`"
            :disabled="!canUpdate || statusUpdatingIds.has(row.id)"
            :loading="statusUpdatingIds.has(row.id)"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #lastCallTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.lastCallTime || '暂无调用' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.UPDATE]"
              class="px-1"
              :data-testid="`open-app-edit-btn-${row.id}`"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.ROTATE_SECRET]"
              class="px-1"
              :data-testid="`open-app-rotate-btn-${row.id}`"
              size="small"
              type="link"
              @click="openRotateModal(row)"
            >
              轮换
            </Button>
            <Button
              v-access:code="[OPEN_PLATFORM_PERMS.DELETE]"
              class="px-1"
              danger
              :data-testid="`open-app-delete-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleDeleteApp(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>
    </div>

    <FormDrawer
      :scopes="props.scopes"
      :scopes-loading="props.scopesLoading"
      @created="handleAppCreated"
      @saved="handleAppSaved"
    />

    <RotateModal :loading="rotateSubmitting" @confirm="handleConfirmRotate" />
    <SecretOnceModal />
  </div>
</template>
