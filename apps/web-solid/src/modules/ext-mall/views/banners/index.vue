<script lang="ts" setup>
import type {
  MallBannerPageQuery,
  MallBannerVO,
  MallBinaryStatus,
} from '../../api/mall';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Image, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  deleteMallBannerApi,
  getMallBannerPageApi,
  updateMallBannerStatusApi,
} from '../../api/mall';
import MallBannerFormDrawer from '../../components/mall-banner-form-drawer.vue';
import {
  createMallBannerColumns,
  createMallBannerSearchSchema,
} from '../../mall-config';
import {
  MALL_PERMS,
  normalizeMallBannerSearchQuery,
  resolveBannerLinkMeta,
} from '../../mall-helper';

/**
 * VBen 后台首页轮播配置页（ext/mall/banners/index · 菜单 67100）：
 * 仅允许上传 banner 公开素材并通过站内白名单选择器绑定商品或分类。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'ExtMallBanners' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('mall') &&
    hasAccessByCodes([MALL_PERMS.BANNER_LIST]),
);
const canCreate = computed(() => hasAccessByCodes([MALL_PERMS.BANNER_CREATE]));
const canUpdate = computed(() => hasAccessByCodes([MALL_PERMS.BANNER_UPDATE]));
const canDelete = computed(() => hasAccessByCodes([MALL_PERMS.BANNER_DELETE]));

const statusUpdatingId = ref('');
const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeBanner = ref<MallBannerVO | null>(null);

const [Grid, gridApi] = useVbenVxeGrid<MallBannerVO, MallBannerPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createMallBannerSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMallBannerColumns(),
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
          const filters = normalizeMallBannerSearchQuery(formValues);
          const query = buildPageQuery(params, filters);
          const page = await getMallBannerPageApi(query as MallBannerPageQuery);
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
  activeBanner.value = null;
  drawerOpen.value = true;
}

function openEditDrawer(row: MallBannerVO): void {
  drawerMode.value = 'edit';
  activeBanner.value = row;
  drawerOpen.value = true;
}

async function handleToggleStatus(
  row: MallBannerVO,
  nextEnabled: boolean,
): Promise<void> {
  if (!canUpdate.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: MallBinaryStatus = nextEnabled ? 0 : 1;
  if (row.status === nextStatus) {
    return;
  }
  statusUpdatingId.value = row.id;
  try {
    await updateMallBannerStatusApi(row.id, nextStatus);
    row.status = nextStatus;
    message.success(
      nextStatus === 0
        ? `已启用轮播【${row.title}】`
        : `已停用轮播【${row.title}】`,
    );
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '切换轮播状态失败，请稍后重试'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleDelete(row: MallBannerVO): void {
  if (!canDelete.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除轮播配置【${row.title}】吗？删除后首页将不再展示该轮播图。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMallBannerApi(row.id);
        message.success(`已删除轮播【${row.title}】`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '删除轮播配置失败，请稍后重试'),
        );
      }
    },
    title: '删除轮播确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-mall-banners-page"
    >
      <Grid data-testid="mall-banners-table">
        <template #toolbar-actions>
          <Button
            v-if="canCreate"
            data-testid="mall-banner-add-btn"
            html-type="button"
            type="primary"
            @click="openCreateDrawer"
          >
            <template #icon>
              <IconifyIcon class="size-4" icon="ep:plus" />
            </template>
            新增轮播
          </Button>
        </template>

        <template #imageUrl="{ row }">
          <Image
            v-if="row.imageUrl"
            :alt="row.title"
            :height="40"
            preview
            :src="row.imageUrl"
            :width="72"
          />
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>

        <template #title="{ row }">
          <span class="text-foreground font-medium">{{ row.title }}</span>
        </template>

        <template #linkType="{ row }">
          <Tag :color="resolveBannerLinkMeta(row.linkType).color">
            {{ resolveBannerLinkMeta(row.linkType).label }}
          </Tag>
        </template>

        <template #linkTarget="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.linkTarget || '--' }}
          </span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换轮播 ${row.title} 状态`"
            :checked="row.status === 0"
            checked-children="启用"
            :data-testid="`mall-banner-status-switch-${row.id}`"
            :disabled="!canUpdate || statusUpdatingId === row.id"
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
              v-if="canUpdate"
              :data-testid="`mall-banner-edit-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-if="canDelete"
              danger
              :data-testid="`mall-banner-delete-btn-${row.id}`"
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

      <MallBannerFormDrawer
        v-model:open="drawerOpen"
        :banner="activeBanner"
        :mode="drawerMode"
        @saved="gridApi.query()"
      />
    </section>
  </Page>
</template>
