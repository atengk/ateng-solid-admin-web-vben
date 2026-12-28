<script lang="ts" setup>
import type {
  MemberClientPageQuery,
  MemberClientVO,
  MemberStatusValue,
} from '../../api/member';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  deleteMemberClientApi,
  getMemberClientPageApi,
  probeMemberClientApi,
  setDefaultMemberClientApi,
  updateMemberClientStatusApi,
} from '../../api/member';
import MemberClientFormDrawer from '../../components/member-client-form-drawer.vue';
import MemberClientQrcodeModal from '../../components/member-client-qrcode-modal.vue';
import {
  createMemberClientColumns,
  createMemberClientSearchSchema,
} from '../../member-config';
import {
  CLIENT_DELETE_BOUND_ALERT,
  isClientHasIdentitiesError,
  isWechatMpClientChannel,
  MEMBER_PERMS,
  normalizeMemberClientSearchQuery,
  resolveClientChannelMeta,
} from '../../member-helper';

/**
 * VBen 后台 C 端终端应用配置管理页（ext/member/clients/index · 菜单 66200）：
 * 托管微信小程序、微信 App、Sign in with Apple 与原生 App 逻辑外壳四渠道客户端配置
 * （仅展示不可逆掩码），提供只写掩码抽屉、互斥设默认、仅限微信小程序的探活反馈与
 * 实时 Blob 小程序码预览下载以及 127010 禁删引导停用。
 *
 * @author Ateng
 * @since 2026-12-24
 */
defineOptions({ name: 'ExtMemberClients' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('member') &&
    hasAccessByCodes([MEMBER_PERMS.CLIENT_LIST]),
);
const canCreateClient = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.CLIENT_CREATE]),
);
const canUpdateClient = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.CLIENT_UPDATE]),
);
const canDeleteClient = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.CLIENT_DELETE]),
);
const canProbeClient = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.CLIENT_PROBE]),
);
const canQrCodeClient = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.CLIENT_QRCODE]),
);

const statusUpdatingId = ref('');
const defaultUpdatingId = ref('');
const probingId = ref('');

const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeClientId = ref<string | undefined>(undefined);

const qrModalOpen = ref(false);
const activeQrClient = ref<MemberClientVO | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<MemberClientVO, MemberClientPageQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createMemberClientSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMemberClientColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!extensionReady.value) {
            return normalizePageResponse(createPageResult([], 0));
          }
          const normalizedFilters =
            normalizeMemberClientSearchQuery(formValues);
          const query = buildPageQuery(params, normalizedFilters);
          const page = await getMemberClientPageApi(
            query as MemberClientPageQuery,
          );
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

let shouldRefreshOnActivate = false;
onDeactivated(() => {
  shouldRefreshOnActivate = true;
});
onActivated(() => {
  if (!shouldRefreshOnActivate) {
    return;
  }
  shouldRefreshOnActivate = false;
  if (extensionReady.value) {
    void gridApi.query();
  }
});

function openCreateDrawer(): void {
  drawerMode.value = 'create';
  activeClientId.value = undefined;
  drawerOpen.value = true;
}

function openEditDrawer(row: MemberClientVO): void {
  drawerMode.value = 'edit';
  activeClientId.value = row.id;
  drawerOpen.value = true;
}

function openQrCodeModal(row: MemberClientVO): void {
  if (!isWechatMpClientChannel(row.channelType)) {
    return;
  }
  activeQrClient.value = row;
  qrModalOpen.value = true;
}

async function handleToggleStatus(
  row: MemberClientVO,
  nextEnabled: boolean,
): Promise<void> {
  if (!canUpdateClient.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: MemberStatusValue = nextEnabled ? 0 : 1;
  if (row.status === nextStatus) {
    return;
  }
  statusUpdatingId.value = row.id;
  try {
    await updateMemberClientStatusApi(row.id, nextStatus);
    row.status = nextStatus;
    message.success(
      nextStatus === 0
        ? `已启用终端应用【${row.clientName}】并广播热驱逐`
        : `已停用终端应用【${row.clientName}】并广播热驱逐`,
    );
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '切换终端应用状态失败，请稍后重试'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

async function handleSetDefault(row: MemberClientVO): Promise<void> {
  if (!canUpdateClient.value || defaultUpdatingId.value === row.id) {
    return;
  }
  defaultUpdatingId.value = row.id;
  try {
    await setDefaultMemberClientApi(row.id);
    message.success(`已将【${row.clientName}】设为同渠道默认应用`);
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '设置默认终端应用失败，请稍后重试'),
    );
  } finally {
    defaultUpdatingId.value = '';
  }
}

async function handleProbe(row: MemberClientVO): Promise<void> {
  if (
    !canProbeClient.value ||
    !isWechatMpClientChannel(row.channelType) ||
    probingId.value === row.id
  ) {
    return;
  }
  probingId.value = row.id;
  try {
    const res = await probeMemberClientApi(row.id);
    if (res.success) {
      message.success(`探活成功（${res.latencyMs}ms）：${res.message}`);
    } else {
      message.warning(`探活未通过（${res.latencyMs}ms）：${res.message}`);
    }
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '终端应用连通性探活失败'),
    );
  } finally {
    probingId.value = '';
  }
}

function handleDelete(row: MemberClientVO): void {
  if (!canDeleteClient.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除终端应用【${row.clientName}】（${row.appId}）吗？若该应用已绑定会员身份，系统将拒绝删除。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMemberClientApi(row.id);
        message.success(`已删除终端应用【${row.clientName}】`);
        await gridApi.query();
      } catch (error) {
        if (isClientHasIdentitiesError(error)) {
          Modal.warning({
            content: CLIENT_DELETE_BOUND_ALERT,
            okText: '我知道了',
            title: '禁止删除终端应用',
          });
          return;
        }
        message.error(
          resolveContextualErrorMessage(error, '删除终端应用失败，请稍后重试'),
        );
      }
    },
    title: '删除终端应用确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-member-clients-page"
    >
      <Grid data-testid="member-clients-table">
        <template #toolbar-actions>
          <Button
            v-if="canCreateClient"
            data-testid="member-client-add-btn"
            html-type="button"
            type="primary"
            @click="openCreateDrawer"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新增终端应用
          </Button>
        </template>

        <template #clientName="{ row }">
          <div class="flex items-center gap-1.5">
            <span class="text-foreground truncate font-medium">
              {{ row.clientName }}
            </span>
            <Tag v-if="row.isDefault === 1" class="shrink-0" color="processing">
              默认
            </Tag>
          </div>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolveClientChannelMeta(row.channelType).color">
            {{ resolveClientChannelMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #appId="{ row }">
          <span class="font-mono text-xs">{{ row.appId }}</span>
        </template>

        <template #secretMasked="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.secretMasked || '--' }}
          </span>
        </template>

        <template #platformShared="{ row }">
          <Tag :color="row.platformShared === 1 ? 'warning' : 'default'">
            {{ row.platformShared === 1 ? '平台共享' : '租户独立' }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换终端应用 ${row.clientName} 状态（${row.status === 0 ? '启用' : '停用'}）`"
            :checked="row.status === 0"
            checked-children="启用"
            :data-testid="`member-client-status-switch-${row.id}`"
            :disabled="!canUpdateClient || statusUpdatingId === row.id"
            :loading="statusUpdatingId === row.id"
            size="small"
            un-checked-children="停用"
            @change="(val) => handleToggleStatus(row, Boolean(val))"
          />
        </template>

        <template #updateTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.updateTime || '--' }}
          </span>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canUpdateClient"
              :data-testid="`member-client-edit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canUpdateClient && row.isDefault !== 1"
              :data-testid="`member-client-default-btn-${row.id}`"
              html-type="button"
              :loading="defaultUpdatingId === row.id"
              size="small"
              type="link"
              @click="handleSetDefault(row)"
            >
              设为默认
            </Button>
            <Button
              v-if="canProbeClient && isWechatMpClientChannel(row.channelType)"
              :data-testid="`member-client-probe-btn-${row.id}`"
              html-type="button"
              :loading="probingId === row.id"
              size="small"
              type="link"
              @click="handleProbe(row)"
            >
              探活
            </Button>
            <Button
              v-if="canQrCodeClient && isWechatMpClientChannel(row.channelType)"
              :data-testid="`member-client-qrcode-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openQrCodeModal(row)"
            >
              小程序码
            </Button>
            <Button
              v-if="canDeleteClient"
              danger
              :data-testid="`member-client-delete-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="handleDelete(row)"
            >
              删除
            </Button>
          </div>
        </template>
      </Grid>

      <MemberClientFormDrawer
        v-model:open="drawerOpen"
        :client-id="activeClientId"
        :mode="drawerMode"
        @saved="gridApi.query()"
      />

      <MemberClientQrcodeModal
        v-model:open="qrModalOpen"
        :client="activeQrClient"
      />
    </section>
  </Page>
</template>
