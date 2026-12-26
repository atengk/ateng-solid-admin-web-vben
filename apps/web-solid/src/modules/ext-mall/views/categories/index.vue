<script lang="ts" setup>
import type { MallBinaryStatus, MallCategoryTreeVO } from '../../api/mall';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, nextTick, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Image, message, Modal, Switch, Tag } from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  deleteMallCategoryApi,
  getMallCategoryTreeApi,
  updateMallCategoryStatusApi,
} from '../../api/mall';
import MallCategoryFormDrawer from '../../components/mall-category-form-drawer.vue';
import {
  createMallCategoryColumns,
  createMallCategorySearchSchema,
} from '../../mall-config';
import {
  CATEGORY_DELETE_BLOCKED_ALERT,
  isCategoryDeleteBlockedError,
  MALL_PERMS,
  MALL_ROOT_CATEGORY_ID,
  normalizeMallCategorySearchQuery,
} from '../../mall-helper';

/**
 * VBen 后台两级商品分类树形管理页（ext/mall/categories/index · 菜单 67200）：
 * 仅一级分类行展示「新增下级」按钮；删除触发 128007 时弹出禁删引导并建议改用停用开关。
 *
 * @author Ateng
 * @since 2026-12-25
 */
defineOptions({ name: 'ExtMallCategories' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('mall') &&
    hasAccessByCodes([MALL_PERMS.CATEGORY_LIST]),
);
const canCreate = computed(() =>
  hasAccessByCodes([MALL_PERMS.CATEGORY_CREATE]),
);
const canUpdate = computed(() =>
  hasAccessByCodes([MALL_PERMS.CATEGORY_UPDATE]),
);
const canDelete = computed(() =>
  hasAccessByCodes([MALL_PERMS.CATEGORY_DELETE]),
);

const fullCategoryTree = ref<MallCategoryTreeVO[]>([]);
const isAllExpanded = ref(true);
const statusUpdatingId = ref('');
const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeCategory = ref<MallCategoryTreeVO | null>(null);
const initialParentId = ref(MALL_ROOT_CATEGORY_ID);

async function applyTreeExpansion(expanded: boolean): Promise<void> {
  await nextTick();
  await gridApi.grid?.setAllTreeExpand?.(expanded);
}

const [Grid, gridApi] = useVbenVxeGrid<MallCategoryTreeVO>({
  formOptions: {
    collapsed: false,
    schema: createMallCategorySearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMallCategoryColumns(),
    height: 'auto',
    pagerConfig: {
      enabled: false,
    },
    proxyConfig: {
      ajax: {
        query: async (
          _params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!extensionReady.value) {
            return [];
          }
          const status = normalizeMallCategorySearchQuery(formValues);
          const tree = await getMallCategoryTreeApi(status);
          if (status === undefined) {
            fullCategoryTree.value = tree;
          }
          return tree;
        },
        querySuccess: () => {
          void applyTreeExpansion(isAllExpanded.value);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
    treeConfig: {
      childrenField: 'children',
      expandAll: true,
      rowField: 'id',
      transform: false,
    },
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

async function handleToggleExpandAll(): Promise<void> {
  isAllExpanded.value = !isAllExpanded.value;
  await applyTreeExpansion(isAllExpanded.value);
}

function openCreateDrawer(parentId = MALL_ROOT_CATEGORY_ID): void {
  drawerMode.value = 'create';
  activeCategory.value = null;
  initialParentId.value = parentId;
  drawerOpen.value = true;
}

function openEditDrawer(row: MallCategoryTreeVO): void {
  drawerMode.value = 'edit';
  activeCategory.value = row;
  initialParentId.value = row.parentId || MALL_ROOT_CATEGORY_ID;
  drawerOpen.value = true;
}

async function handleToggleStatus(
  row: MallCategoryTreeVO,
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
    await updateMallCategoryStatusApi(row.id, nextStatus);
    row.status = nextStatus;
    message.success(
      nextStatus === 0
        ? `已启用分类【${row.categoryName}】`
        : `已停用分类【${row.categoryName}】`,
    );
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '切换分类状态失败，请稍后重试'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleDelete(row: MallCategoryTreeVO): void {
  if (!canDelete.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除商品分类【${row.categoryName}】吗？删除前须确保无子分类且未挂载商品。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteMallCategoryApi(row.id);
        message.success(`已删除分类【${row.categoryName}】`);
        fullCategoryTree.value = [];
        await gridApi.query();
      } catch (error) {
        if (isCategoryDeleteBlockedError(error)) {
          Modal.warning({
            content: CATEGORY_DELETE_BLOCKED_ALERT,
            okText: '我知道了',
            title: '禁止删除商品分类',
          });
          return;
        }
        message.error(
          resolveContextualErrorMessage(error, '删除商品分类失败，请稍后重试'),
        );
      }
    },
    title: '删除分类确认',
  });
}

async function handleDrawerSaved(): Promise<void> {
  fullCategoryTree.value = [];
  await gridApi.query();
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-mall-categories-page"
    >
      <Grid data-testid="mall-categories-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canCreate"
              data-testid="mall-category-add-btn"
              html-type="button"
              type="primary"
              @click="openCreateDrawer(MALL_ROOT_CATEGORY_ID)"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增一级分类
            </Button>

            <Button
              data-testid="mall-category-expand-toggle-btn"
              html-type="button"
              @click="handleToggleExpandAll"
            >
              <template #icon>
                <IconifyIcon
                  class="size-4"
                  :icon="isAllExpanded ? 'ep:fold' : 'ep:expand'"
                />
              </template>
              {{ isAllExpanded ? '折叠全部' : '展开全部' }}
            </Button>
          </div>
        </template>

        <template #categoryName="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span
              :class="{
                'text-foreground font-medium':
                  row.parentId === MALL_ROOT_CATEGORY_ID,
              }"
            >
              {{ row.categoryName }}
            </span>
            <Tag
              v-if="row.parentId === MALL_ROOT_CATEGORY_ID"
              color="processing"
            >
              一级
            </Tag>
          </span>
        </template>

        <template #iconUrl="{ row }">
          <Image
            v-if="row.iconUrl"
            :alt="row.categoryName"
            :height="32"
            preview
            :src="row.iconUrl"
            :width="32"
          />
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>

        <template #id="{ row }">
          <span class="text-muted-foreground font-mono text-xs">
            {{ row.id }}
          </span>
        </template>

        <template #sort="{ row }">
          <span class="tabular-nums">{{ row.sort }}</span>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换分类 ${row.categoryName} 状态`"
            :checked="row.status === 0"
            checked-children="启用"
            :data-testid="`mall-category-status-switch-${row.id}`"
            :disabled="!canUpdate || statusUpdatingId === row.id"
            :loading="statusUpdatingId === row.id"
            size="small"
            un-checked-children="停用"
            @change="(val) => handleToggleStatus(row, Boolean(val))"
          />
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canCreate && row.parentId === MALL_ROOT_CATEGORY_ID"
              :data-testid="`mall-category-add-child-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openCreateDrawer(row.id)"
            >
              新增下级
            </Button>
            <Button
              v-if="canUpdate"
              :data-testid="`mall-category-edit-btn-${row.id}`"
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
              :data-testid="`mall-category-delete-btn-${row.id}`"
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

      <MallCategoryFormDrawer
        v-model:open="drawerOpen"
        :category="activeCategory"
        :category-tree="fullCategoryTree"
        :initial-parent-id="initialParentId"
        :mode="drawerMode"
        @saved="handleDrawerSaved"
      />
    </section>
  </Page>
</template>
