<script lang="ts" setup>
import type { ScreenPageItemVO, ScreenPageQuery } from '../api/types';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Dropdown, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deleteScreenApi,
  discardScreenDraftApi,
  exportScreenApi,
  getScreenPageApi,
  offlineScreenApi,
  publishScreenApi,
} from '../api/screen-admin';
import ScreenFormModal from '../components/screen-form-modal.vue';
import ScreenImportModal from '../components/screen-import-modal.vue';
import ScreenShareDrawer from '../components/screen-share-drawer.vue';
import {
  createScreenColumns,
  createScreenSearchSchema,
} from '../screen-config';
import {
  downloadJsonFile,
  resolveScreenStatusMeta,
  SCREEN_PERMS,
} from '../screen-helper';

/**
 * VBen 实时数据大屏管理列表视图（`ext/screen/index` · 菜单 `56000`）：
 * 承载检索、新建（含一键套用开箱示例模板）、JSON 导入导出、进入只读运行态（含草稿预览）、
 * 发布/下线/放弃草稿与投屏分享治理（严守 ADR 边界，不暴露拖拽设计器入口）。
 *
 * @author Ateng
 * @since 2026-12-12
 */
defineOptions({ name: 'ExtScreen' });

const router = useRouter();
const { hasAccessByCodes } = useAccess();

const latestRows = ref<ScreenPageItemVO[]>([]);

const canCreate = computed(() => hasAccessByCodes([SCREEN_PERMS.CREATE]));
const canUpdate = computed(() => hasAccessByCodes([SCREEN_PERMS.UPDATE]));
const canDesign = computed(() => hasAccessByCodes([SCREEN_PERMS.DESIGN]));
const canDelete = computed(() => hasAccessByCodes([SCREEN_PERMS.DELETE]));
const canList = computed(() => hasAccessByCodes([SCREEN_PERMS.LIST]));
const canImport = computed(() => canCreate.value || canDesign.value);

const [FormModal, formModalApi] = useVbenModal({
  connectedComponent: ScreenFormModal,
});

const [ImportModal, importModalApi] = useVbenModal({
  connectedComponent: ScreenImportModal,
});

const [ShareDrawer, shareDrawerApi] = useVbenDrawer({
  connectedComponent: ScreenShareDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<ScreenPageItemVO, ScreenPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createScreenSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createScreenColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getScreenPageApi(query as ScreenPageQuery);
          latestRows.value = page.records;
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

function refreshGrid(): void {
  void gridApi.query();
}

function openCreateModal(): void {
  formModalApi.setData({ mode: 'create' }).open();
}

function openEditModal(row: ScreenPageItemVO): void {
  formModalApi.setData({ mode: 'edit', screenId: row.id }).open();
}

function openImportModal(): void {
  importModalApi
    .setData({
      canCreate: canCreate.value,
      canDesign: canDesign.value,
      screenOptions: latestRows.value,
    })
    .open();
}

function openShareDrawer(row: ScreenPageItemVO): void {
  shareDrawerApi.setData({ screen: row }).open();
}

function enterViewer(
  row: ScreenPageItemVO,
  mode: 'draft' | 'published' = 'published',
): void {
  void router.push({
    path: `/ext/screen/view/${row.id}`,
    query: mode === 'draft' ? { mode: 'draft' } : undefined,
  });
}

function handlePublish(row: ScreenPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认发布大屏【${row.screenName}】当前草稿（v${row.draftVersion}）吗？发布后运行态及已启用分享将切换为最新快照。`,
    okText: '确认发布',
    onOk: async () => {
      try {
        await publishScreenApi(row.id, { version: row.version });
        message.success(`已发布大屏【${row.screenName}】`);
        refreshGrid();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '发布大屏失败，请稍后重试'),
        );
      }
    },
    title: '发布大屏确认',
  });
}

function handleOffline(row: ScreenPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认下线大屏【${row.screenName}】吗？所有关联的公开投屏在线连接将被即时踢断。`,
    okButtonProps: { danger: true },
    okText: '确认下线',
    onOk: async () => {
      try {
        await offlineScreenApi(row.id, { version: row.version });
        message.success(`已下线大屏【${row.screenName}】`);
        refreshGrid();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '下线大屏失败，请稍后重试'),
        );
      }
    },
    title: '下线大屏确认',
  });
}

function handleDiscardDraft(row: ScreenPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认放弃大屏【${row.screenName}】未发布的草稿改动并还原为已发布快照（v${row.publishedVersion}）吗？`,
    okButtonProps: { danger: true },
    okText: '确认还原',
    onOk: async () => {
      try {
        await discardScreenDraftApi(row.id, { version: row.version });
        message.success(`已还原大屏【${row.screenName}】草稿`);
        refreshGrid();
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '放弃草稿失败'));
      }
    },
    title: '放弃草稿修改确认',
  });
}

async function handleExport(row: ScreenPageItemVO): Promise<void> {
  try {
    const exported = await exportScreenApi(row.id);
    downloadJsonFile(`${row.screenCode || 'screen'}.screen.json`, exported);
    message.success(`已导出大屏【${row.screenName}】配置 JSON`);
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '导出大屏失败'));
  }
}

function handleDelete(row: ScreenPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除大屏【${row.screenName}】吗？关联的投屏分享将同步级联删除并即时踢断全部在线观众。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteScreenApi(row.id);
        message.success(`已删除大屏【${row.screenName}】`);
        refreshGrid();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除大屏失败，请稍后重试'),
        );
      }
    },
    title: '删除大屏确认',
  });
}

function buildMoreMenuItems(row: ScreenPageItemVO) {
  const items: Array<{ danger?: boolean; key: string; label: string }> = [];
  if (canDesign.value) {
    items.push({ key: 'preview-draft', label: '草稿预览' });
  }
  if (canUpdate.value) {
    items.push({ key: 'edit', label: '编辑元信息' });
  }
  if (
    canDesign.value &&
    row.publishedVersion > 0 &&
    row.hasUnpublishedChanges
  ) {
    items.push({ key: 'discard', label: '放弃未发布草稿' });
  }
  if (canList.value) {
    items.push({ key: 'export', label: '导出 JSON' });
  }
  if (canDelete.value) {
    items.push({ danger: true, key: 'delete', label: '删除大屏' });
  }
  return items;
}

function handleMoreCommand(row: ScreenPageItemVO, key: string): void {
  if (key === 'preview-draft') {
    enterViewer(row, 'draft');
    return;
  }
  if (key === 'edit') {
    openEditModal(row);
    return;
  }
  if (key === 'discard') {
    handleDiscardDraft(row);
    return;
  }
  if (key === 'export') {
    void handleExport(row);
    return;
  }
  if (key === 'delete') {
    handleDelete(row);
  }
}
</script>

<template>
  <Page auto-content-height data-testid="ext-screen-page">
    <div
      class="border-border bg-card flex h-full min-h-0 flex-col rounded-lg border px-4 pt-3"
    >
      <div class="min-h-0 flex-1 overflow-hidden">
        <Grid data-testid="screen-table">
          <template #toolbar-actions>
            <div class="flex flex-wrap items-center gap-2">
              <Button
                v-access:code="[SCREEN_PERMS.CREATE]"
                data-testid="screen-create-btn"
                type="primary"
                @click="openCreateModal"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:plus" />
                </template>
                新建大屏
              </Button>
              <Button
                v-if="canImport"
                data-testid="screen-import-btn"
                @click="openImportModal"
              >
                <template #icon>
                  <IconifyIcon class="size-4" icon="ep:upload" />
                </template>
                导入 JSON
              </Button>
            </div>
          </template>

          <template #screenName="{ row }">
            <div class="flex items-center gap-1.5">
              <span class="text-foreground truncate font-medium">{{
                row.screenName
              }}</span>
              <Tag v-if="row.hasUnpublishedChanges" color="warning">
                未发布改动
              </Tag>
            </div>
          </template>

          <template #screenCode="{ row }">
            <code class="text-muted-foreground font-mono text-xs">
              {{ row.screenCode }}
            </code>
          </template>

          <template #status="{ row }">
            <Tag :color="resolveScreenStatusMeta(row.status).color">
              {{ resolveScreenStatusMeta(row.status).label }}
            </Tag>
          </template>

          <template #themeCode="{ row }">
            <span class="text-muted-foreground font-mono text-xs tabular-nums">
              {{ row.canvasWidth }}×{{ row.canvasHeight }} · v{{
                row.publishedVersion
              }}/{{ row.draftVersion }}
            </span>
          </template>

          <template #activeShareCount="{ row }">
            <span class="tabular-nums">{{ row.activeShareCount }}</span>
          </template>

          <template #onlineViewerCount="{ row }">
            <span class="font-medium tabular-nums">{{
              row.onlineViewerCount
            }}</span>
          </template>

          <template #publishedTime="{ row }">
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ row.publishedTime || '--' }}
            </span>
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
                v-access:code="[SCREEN_PERMS.LIST]"
                class="px-1"
                :data-testid="`screen-view-btn-${row.id}`"
                :disabled="row.status === 'DRAFT' && row.publishedVersion <= 0"
                size="small"
                type="link"
                @click="enterViewer(row, 'published')"
              >
                运行
              </Button>

              <Button
                v-if="row.status !== 'PUBLISHED' || row.hasUnpublishedChanges"
                v-access:code="[SCREEN_PERMS.PUBLISH]"
                class="px-1"
                :data-testid="`screen-publish-btn-${row.id}`"
                size="small"
                type="link"
                @click="handlePublish(row)"
              >
                发布
              </Button>

              <Button
                v-if="row.status === 'PUBLISHED'"
                v-access:code="[SCREEN_PERMS.PUBLISH]"
                class="px-1"
                danger
                :data-testid="`screen-offline-btn-${row.id}`"
                size="small"
                type="link"
                @click="handleOffline(row)"
              >
                下线
              </Button>

              <Button
                v-access:code="[SCREEN_PERMS.SHARE]"
                class="px-1"
                :data-testid="`screen-share-btn-${row.id}`"
                size="small"
                type="link"
                @click="openShareDrawer(row)"
              >
                分享
              </Button>

              <Dropdown
                v-if="buildMoreMenuItems(row).length > 0"
                :menu="{
                  items: buildMoreMenuItems(row),
                  onClick: (info) =>
                    handleMoreCommand(row, String(info.key ?? '')),
                }"
              >
                <Button
                  class="px-1"
                  :data-testid="`screen-more-btn-${row.id}`"
                  size="small"
                  type="link"
                >
                  更多
                  <IconifyIcon class="ml-0.5 size-3" icon="ep:arrow-down" />
                </Button>
              </Dropdown>
            </div>
          </template>
        </Grid>
      </div>
    </div>

    <FormModal @saved="refreshGrid" />
    <ImportModal @imported="refreshGrid" />
    <ShareDrawer @changed="refreshGrid" />
  </Page>
</template>
