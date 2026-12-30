<script lang="ts" setup>
import type {
  DesktopReleasePageQuery,
  DesktopReleaseStatus,
  DesktopReleaseVO,
} from '../../api/desktop';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  deleteDesktopReleaseApi,
  getDesktopReleasePageApi,
  updateDesktopReleaseStatusApi,
} from '../../api/desktop';
import DesktopReleaseFormModal from '../../components/desktop-release-form-modal.vue';
import {
  createDesktopReleaseColumns,
  createDesktopReleaseSearchSchema,
} from '../../desktop-config';
import {
  DESKTOP_PERMS,
  DESKTOP_RELEASE_PUBLISHED_DELETE_TIP,
  formatReleasePlatformArch,
  isDesktopReleasePublishedDeleteError,
  normalizeDesktopReleaseSearchQuery,
  resolveDesktopChannelMeta,
  resolveDesktopReleaseStatusMeta,
} from '../../desktop-helper';

/**
 * VBen 平台桌面端版本发布管理页（ext/desktop/releases/index · 菜单 68100 · platform_only=1）：
 * 支持按通道、目标系统、目标架构、发布状态与关键词多条件检索，提供新增/编辑弹窗、
 * 一键发布/下线状态切换及草稿/下线态删除（已发布态禁用删除并附 Tooltip 提示）。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'ExtDesktopReleases' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('desktop') &&
    hasAccessByCodes([DESKTOP_PERMS.RELEASE_LIST]),
);
const canCreateRelease = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.RELEASE_CREATE]),
);
const canUpdateRelease = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.RELEASE_UPDATE]),
);
const canPublishRelease = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.RELEASE_PUBLISH]),
);
const canDeleteRelease = computed(() =>
  hasAccessByCodes([DESKTOP_PERMS.RELEASE_DELETE]),
);

const statusUpdatingId = ref('');

const modalOpen = ref(false);
const modalMode = ref<'create' | 'edit'>('create');
const activeReleaseId = ref<string | undefined>(undefined);

const [Grid, gridApi] = useVbenVxeGrid<
  DesktopReleaseVO,
  DesktopReleasePageQuery
>({
  formOptions: {
    collapsed: true,
    schema: createDesktopReleaseSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createDesktopReleaseColumns(),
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
            normalizeDesktopReleaseSearchQuery(formValues);
          const query = buildPageQuery(params, normalizedFilters);
          const page = await getDesktopReleasePageApi(
            query as DesktopReleasePageQuery,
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

function openCreateModal(): void {
  modalMode.value = 'create';
  activeReleaseId.value = undefined;
  modalOpen.value = true;
}

function openEditModal(row: DesktopReleaseVO): void {
  modalMode.value = 'edit';
  activeReleaseId.value = row.id;
  modalOpen.value = true;
}

function handleTogglePublishStatus(row: DesktopReleaseVO): void {
  if (!canPublishRelease.value || statusUpdatingId.value === row.id) {
    return;
  }
  const targetStatus: DesktopReleaseStatus = row.status === 0 ? 1 : 0;
  const actionLabel = targetStatus === 0 ? '发布' : '下线';
  const platformLabel = formatReleasePlatformArch(row.target, row.arch);
  Modal.confirm({
    cancelText: '取消',
    content:
      targetStatus === 0
        ? `确认发布 ${row.channel} 通道 ${platformLabel} 版本【${row.version}】吗？发布后将立即参与桌面端 Tauri 更新清单与三态更新策略。`
        : `确认下线 ${row.channel} 通道 ${platformLabel} 版本【${row.version}】吗？下线后不再向桌面端分发此版本。`,
    okButtonProps: targetStatus === 1 ? { danger: true } : undefined,
    okText: `确认${actionLabel}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateDesktopReleaseStatusApi(row.id, targetStatus);
        row.status = targetStatus;
        message.success(`已${actionLabel}桌面版本【${row.version}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            `${actionLabel}桌面版本失败，请稍后重试`,
          ),
        );
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: `${actionLabel}桌面版本确认`,
  });
}

function handleDelete(row: DesktopReleaseVO): void {
  if (!canDeleteRelease.value || row.status === 0) {
    return;
  }
  const platformLabel = formatReleasePlatformArch(row.target, row.arch);
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除 ${row.channel} 通道 ${platformLabel} 版本【${row.version}】吗？删除后将无法恢复。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDesktopReleaseApi(row.id);
        message.success(`已删除桌面版本【${row.version}】`);
        await gridApi.query();
      } catch (error) {
        if (isDesktopReleasePublishedDeleteError(error)) {
          Modal.warning({
            content: DESKTOP_RELEASE_PUBLISHED_DELETE_TIP,
            okText: '我知道了',
            title: '禁止删除已发布版本',
          });
          return;
        }
        message.error(
          resolveContextualErrorMessage(error, '删除桌面版本失败，请稍后重试'),
        );
      }
    },
    title: '删除桌面版本确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-desktop-releases-page"
    >
      <Grid data-testid="desktop-releases-table">
        <template #toolbar-actions>
          <Button
            v-if="canCreateRelease"
            data-testid="desktop-release-add-btn"
            html-type="button"
            type="primary"
            @click="openCreateModal"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新增版本
          </Button>
        </template>

        <template #version="{ row }">
          <span class="text-foreground font-mono text-xs font-semibold">
            {{ row.version }}
          </span>
        </template>

        <template #channel="{ row }">
          <Tag :color="resolveDesktopChannelMeta(row.channel).color">
            {{ resolveDesktopChannelMeta(row.channel).label }}
          </Tag>
        </template>

        <template #target="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ formatReleasePlatformArch(row.target, row.arch) }}
          </span>
        </template>

        <template #minSupportedVersion="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.minSupportedVersion || '--' }}
          </span>
        </template>

        <template #downloadUrl="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.downloadUrl || '--' }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveDesktopReleaseStatusMeta(row.status).color">
            {{ resolveDesktopReleaseStatusMeta(row.status).label }}
          </Tag>
        </template>

        <template #publishTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.publishTime || '--' }}
          </span>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canUpdateRelease"
              :data-testid="`desktop-release-edit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openEditModal(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canPublishRelease"
              :danger="row.status === 0"
              :data-testid="`desktop-release-publish-btn-${row.id}`"
              html-type="button"
              :loading="statusUpdatingId === row.id"
              size="small"
              type="link"
              @click="handleTogglePublishStatus(row)"
            >
              {{ row.status === 0 ? '下线' : '发布' }}
            </Button>
            <Tooltip
              v-if="canDeleteRelease && row.status === 0"
              :title="DESKTOP_RELEASE_PUBLISHED_DELETE_TIP"
            >
              <span class="inline-flex">
                <Button
                  danger
                  :data-testid="`desktop-release-delete-btn-${row.id}`"
                  disabled
                  html-type="button"
                  size="small"
                  type="link"
                >
                  删除
                </Button>
              </span>
            </Tooltip>
            <Button
              v-else-if="canDeleteRelease"
              danger
              :data-testid="`desktop-release-delete-btn-${row.id}`"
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

      <DesktopReleaseFormModal
        v-model:open="modalOpen"
        :mode="modalMode"
        :release-id="activeReleaseId"
        @saved="gridApi.query()"
      />
    </section>
  </Page>
</template>
