<script lang="ts" setup>
import type {
  MemberAppVersionPageQuery,
  MemberAppVersionStatus,
  MemberAppVersionVO,
} from '../../api/member';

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
  deleteMemberAppVersionApi,
  getMemberAppVersionPageApi,
  updateMemberAppVersionStatusApi,
} from '../../api/member';
import MemberAppVersionFormModal from '../../components/member-app-version-form-modal.vue';
import {
  createMemberAppVersionColumns,
  createMemberAppVersionSearchSchema,
} from '../../member-config';
import {
  APP_VERSION_PUBLISHED_DELETE_TIP,
  isVersionPublishedDeleteError,
  MEMBER_PERMS,
  normalizeMemberAppVersionSearchQuery,
  resolveAppPlatformMeta,
  resolveAppVersionStatusMeta,
} from '../../member-helper';

/**
 * VBen 后台 C 端原生 App 版本发布管理页（ext/member/versions/index · 菜单 66300）：
 * 支持 ANDROID / IOS 平台筛选、状态筛选与关键字查询，提供新增/编辑弹窗、
 * 一键发布/下线状态切换及下线态安全删除（已发布版本禁用删除并附 Tooltip 提示）。
 *
 * @author Ateng
 * @since 2026-12-28
 */
defineOptions({ name: 'ExtMemberVersions' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('member') &&
    hasAccessByCodes([MEMBER_PERMS.VERSION_LIST]),
);
const canCreateVersion = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.VERSION_CREATE]),
);
const canUpdateVersion = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.VERSION_UPDATE]),
);
const canDeleteVersion = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.VERSION_DELETE]),
);
const canPublishVersion = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.VERSION_PUBLISH]),
);

const statusUpdatingId = ref('');

const modalOpen = ref(false);
const modalMode = ref<'create' | 'edit'>('create');
const activeVersionId = ref<string | undefined>(undefined);

const [Grid, gridApi] = useVbenVxeGrid<
  MemberAppVersionVO,
  MemberAppVersionPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createMemberAppVersionSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMemberAppVersionColumns(),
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
            normalizeMemberAppVersionSearchQuery(formValues);
          const query = buildPageQuery(params, normalizedFilters);
          const page = await getMemberAppVersionPageApi(
            query as MemberAppVersionPageQuery,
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
  activeVersionId.value = undefined;
  modalOpen.value = true;
}

function openEditModal(row: MemberAppVersionVO): void {
  modalMode.value = 'edit';
  activeVersionId.value = row.id;
  modalOpen.value = true;
}

function handleTogglePublishStatus(row: MemberAppVersionVO): void {
  if (!canPublishVersion.value || statusUpdatingId.value === row.id) {
    return;
  }
  const targetStatus: MemberAppVersionStatus = row.status === 0 ? 1 : 0;
  const actionLabel = targetStatus === 0 ? '发布' : '下线';
  Modal.confirm({
    cancelText: '取消',
    content:
      targetStatus === 0
        ? `确认发布 ${row.platform} 版本【${row.versionName}】（构建号 ${row.versionCode}）吗？发布后将立即参与客户端三态更新检测。`
        : `确认下线 ${row.platform} 版本【${row.versionName}】（构建号 ${row.versionCode}）吗？下线后不再向客户端推荐此版本。`,
    okButtonProps: targetStatus === 1 ? { danger: true } : undefined,
    okText: `确认${actionLabel}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateMemberAppVersionStatusApi(row.id, targetStatus);
        row.status = targetStatus;
        message.success(`已${actionLabel}版本【${row.versionName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            `${actionLabel}应用版本失败，请稍后重试`,
          ),
        );
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: `${actionLabel}版本确认`,
  });
}

function handleDelete(row: MemberAppVersionVO): void {
  if (!canDeleteVersion.value || row.status === 0) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除 ${row.platform} 版本【${row.versionName}】（构建号 ${row.versionCode}）吗？删除后将无法恢复。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMemberAppVersionApi(row.id);
        message.success(`已删除版本【${row.versionName}】`);
        await gridApi.query();
      } catch (error) {
        if (isVersionPublishedDeleteError(error)) {
          Modal.warning({
            content: APP_VERSION_PUBLISHED_DELETE_TIP,
            okText: '我知道了',
            title: '禁止删除已发布版本',
          });
          return;
        }
        message.error(
          resolveContextualErrorMessage(error, '删除应用版本失败，请稍后重试'),
        );
      }
    },
    title: '删除应用版本确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-member-versions-page"
    >
      <Grid data-testid="member-versions-table">
        <template #toolbar-actions>
          <Button
            v-if="canCreateVersion"
            data-testid="member-version-add-btn"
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

        <template #platform="{ row }">
          <Tag :color="resolveAppPlatformMeta(row.platform).color">
            {{ resolveAppPlatformMeta(row.platform).label }}
          </Tag>
        </template>

        <template #versionName="{ row }">
          <span class="text-foreground font-mono text-xs font-medium">
            {{ row.versionName }}
          </span>
        </template>

        <template #versionCode="{ row }">
          <span class="text-xs tabular-nums">{{ row.versionCode }}</span>
        </template>

        <template #minSupportedCode="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.minSupportedCode }}
          </span>
        </template>

        <template #downloadUrl="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.downloadUrl || '--' }}
          </span>
        </template>

        <template #status="{ row }">
          <Tag :color="resolveAppVersionStatusMeta(row.status).color">
            {{ resolveAppVersionStatusMeta(row.status).label }}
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
              v-if="canUpdateVersion"
              :data-testid="`member-version-edit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openEditModal(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canPublishVersion"
              :danger="row.status === 0"
              :data-testid="`member-version-publish-btn-${row.id}`"
              html-type="button"
              :loading="statusUpdatingId === row.id"
              size="small"
              type="link"
              @click="handleTogglePublishStatus(row)"
            >
              {{ row.status === 0 ? '下线' : '发布' }}
            </Button>
            <Tooltip
              v-if="canDeleteVersion && row.status === 0"
              :title="APP_VERSION_PUBLISHED_DELETE_TIP"
            >
              <span class="inline-flex">
                <Button
                  danger
                  :data-testid="`member-version-delete-btn-${row.id}`"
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
              v-else-if="canDeleteVersion"
              danger
              :data-testid="`member-version-delete-btn-${row.id}`"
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

      <MemberAppVersionFormModal
        v-model:open="modalOpen"
        :mode="modalMode"
        :version-id="activeVersionId"
        @saved="gridApi.query()"
      />
    </section>
  </Page>
</template>
