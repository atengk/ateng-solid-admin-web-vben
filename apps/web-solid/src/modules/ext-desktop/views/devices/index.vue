<script lang="ts" setup>
import type {
  DesktopDevicePageQuery,
  DesktopDeviceVO,
} from '../../api/desktop';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, onUnmounted, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  getDesktopDevicePageApi,
  trustDesktopDeviceApi,
} from '../../api/desktop';
import DesktopDeviceActionModal from '../../components/desktop-device-action-modal.vue';
import DesktopDeviceDetailDrawer from '../../components/desktop-device-detail-drawer.vue';
import {
  createDesktopDeviceColumns,
  createDesktopDeviceSearchSchema,
} from '../../desktop-config';
import {
  canRevokeDeviceStatus,
  canTrustDeviceStatus,
  canWipeDeviceStatus,
  copyTextToClipboard,
  DESKTOP_DEVICE_TRUST_CONFIRM_TIP,
  DESKTOP_PERMS,
  formatDeviceOsSummary,
  normalizeDesktopDeviceSearchQuery,
  resolveDesktopChannelMeta,
  resolveDesktopTrustStatusMeta,
} from '../../desktop-helper';

/**
 * VBen 租户桌面终端信任治理页（ext/desktop/devices/index · 菜单 68200 · platform_only=0）：
 * 支持 4 态信任状态、操作系统与关键词筛选，展示截断可一键复制的设备指纹与心跳快照，
 * 并按终端实时状态与细粒度权限动态呈现详情、仅吊销、高危远程擦除与恢复信任操作。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'ExtDesktopDevices' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('desktop') &&
    hasAccessByCodes([DESKTOP_PERMS.DEVICE_LIST]),
);
const canListDevice = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.DEVICE_LIST]),
);
const canRevokeDevice = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.DEVICE_REVOKE]),
);
const canWipeDevice = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.DEVICE_WIPE]),
);
const canTrustDevice = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.DEVICE_TRUST]),
);

const trustingId = ref('');
const copiedRowId = ref('');
const copyLiveMessage = ref('');
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

const detailDrawerOpen = ref(false);
const activeDetailId = ref<string | undefined>(undefined);

const actionModalOpen = ref(false);
const actionModalMode = ref<'revoke' | 'wipe'>('revoke');
const activeActionDevice = ref<DesktopDeviceVO | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<DesktopDeviceVO, DesktopDevicePageQuery>(
  {
    formOptions: {
      collapsed: false,
      schema: createDesktopDeviceSearchSchema(),
      showCollapseButton: false,
      submitOnEnter: true,
    },
    gridOptions: {
      columns: createDesktopDeviceColumns(),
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
              normalizeDesktopDeviceSearchQuery(formValues);
            const query = buildPageQuery(params, normalizedFilters);
            const page = await getDesktopDevicePageApi(
              query as DesktopDevicePageQuery,
            );
            return normalizePageResponse(page);
          },
        },
      },
      rowConfig: { isHover: true, keyField: 'id' },
      toolbarConfig: { custom: true, refresh: true, zoom: true },
    },
  },
);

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

function clearCopyTimer(): void {
  if (copyResetTimer !== undefined) {
    clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
  }
}

onUnmounted(() => {
  clearCopyTimer();
});

function openDetailDrawer(row: DesktopDeviceVO): void {
  activeDetailId.value = row.id;
  detailDrawerOpen.value = true;
}

function openActionModal(mode: 'revoke' | 'wipe', row: DesktopDeviceVO): void {
  actionModalMode.value = mode;
  activeActionDevice.value = row;
  actionModalOpen.value = true;
}

async function handleCopyDeviceId(row: DesktopDeviceVO): Promise<void> {
  const fingerprint = row.deviceId?.trim();
  if (!fingerprint) {
    return;
  }
  const ok = await copyTextToClipboard(fingerprint);
  clearCopyTimer();
  if (ok) {
    copiedRowId.value = row.id;
    copyLiveMessage.value = `已复制设备指纹 ${fingerprint}`;
    message.success('已复制设备指纹');
    copyResetTimer = setTimeout(() => {
      copiedRowId.value = '';
      copyLiveMessage.value = '';
      copyResetTimer = undefined;
    }, 2000);
  } else {
    copiedRowId.value = '';
    copyLiveMessage.value = '复制设备指纹失败';
    message.warning('剪贴板不可用，请打开终端详情手动复制');
  }
}

function handleTrustRestore(row: DesktopDeviceVO): void {
  if (
    !canTrustDevice.value ||
    !canTrustDeviceStatus(row.trustStatus) ||
    trustingId.value === row.id
  ) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认恢复终端【${row.deviceName || row.deviceId}】（员工 ${row.username}）的信任状态吗？${DESKTOP_DEVICE_TRUST_CONFIRM_TIP}`,
    okText: '确认恢复信任',
    onOk: async () => {
      trustingId.value = row.id;
      try {
        await trustDesktopDeviceApi(row.id);
        message.success(
          `已恢复终端【${row.deviceName || row.deviceId}】信任，旧密钥已废止`,
        );
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '恢复终端信任失败，请稍后重试'),
        );
      } finally {
        trustingId.value = '';
      }
    },
    title: '恢复终端信任确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-desktop-devices-page"
    >
      <span aria-live="polite" class="sr-only" role="status">
        {{ copyLiveMessage }}
      </span>

      <Grid data-testid="desktop-devices-table">
        <template #username="{ row }">
          <span class="text-foreground font-mono text-xs font-medium">
            {{ row.username }}
          </span>
        </template>

        <template #deviceName="{ row }">
          <div class="flex min-w-0 flex-col">
            <span class="text-foreground truncate text-xs font-medium">
              {{ row.deviceName || '未命名桌面终端' }}
            </span>
            <span class="text-muted-foreground truncate text-xs">
              {{ formatDeviceOsSummary(row.osType, undefined, row.arch) }}
            </span>
          </div>
        </template>

        <template #deviceId="{ row }">
          <div class="flex min-w-0 items-center gap-1">
            <span
              class="text-muted-foreground min-w-0 flex-1 truncate font-mono text-xs"
              :data-testid="`desktop-device-fingerprint-${row.id}`"
            >
              {{ row.deviceId }}
            </span>
            <Button
              :aria-label="`复制设备指纹 ${row.deviceId}`"
              class="min-h-6 min-w-6 shrink-0"
              :data-testid="`desktop-device-copy-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="handleCopyDeviceId(row)"
            >
              <template #icon>
                <IconifyIcon
                  class="size-3.5"
                  :icon="
                    copiedRowId === row.id ? 'ep:check' : 'ep:copy-document'
                  "
                />
              </template>
            </Button>
          </div>
        </template>

        <template #appVersion="{ row }">
          <div class="flex items-center gap-1.5 whitespace-nowrap">
            <span class="text-foreground font-mono text-xs">
              {{ row.appVersion || '--' }}
            </span>
            <Tag :color="resolveDesktopChannelMeta(row.channel).color">
              {{ resolveDesktopChannelMeta(row.channel).label }}
            </Tag>
          </div>
        </template>

        <template #lastHeartbeatTime="{ row }">
          <div class="flex min-w-0 flex-col">
            <span class="text-foreground text-xs tabular-nums">
              {{ row.lastHeartbeatTime || '--' }}
            </span>
            <span
              class="text-muted-foreground truncate font-mono text-xs tabular-nums"
            >
              {{ row.lastIp || '--' }}
            </span>
          </div>
        </template>

        <template #trustStatus="{ row }">
          <Tag
            :color="resolveDesktopTrustStatusMeta(row.trustStatus).color"
            :data-testid="`desktop-device-status-tag-${row.id}`"
          >
            {{ resolveDesktopTrustStatusMeta(row.trustStatus).label }}
          </Tag>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canListDevice"
              :data-testid="`desktop-device-detail-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="canRevokeDevice && canRevokeDeviceStatus(row.trustStatus)"
              :data-testid="`desktop-device-revoke-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openActionModal('revoke', row)"
            >
              仅吊销
            </Button>
            <Button
              v-if="canWipeDevice && canWipeDeviceStatus(row.trustStatus)"
              danger
              :data-testid="`desktop-device-wipe-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openActionModal('wipe', row)"
            >
              远程擦除
            </Button>
            <Button
              v-if="canTrustDevice && canTrustDeviceStatus(row.trustStatus)"
              :data-testid="`desktop-device-trust-btn-${row.id}`"
              html-type="button"
              :loading="trustingId === row.id"
              size="small"
              type="link"
              @click="handleTrustRestore(row)"
            >
              恢复信任
            </Button>
          </div>
        </template>
      </Grid>

      <DesktopDeviceActionModal
        v-model:open="actionModalOpen"
        :device="activeActionDevice"
        :mode="actionModalMode"
        @completed="gridApi.query()"
      />

      <DesktopDeviceDetailDrawer
        v-model:open="detailDrawerOpen"
        :device-id="activeDetailId"
      />
    </section>
  </Page>
</template>
