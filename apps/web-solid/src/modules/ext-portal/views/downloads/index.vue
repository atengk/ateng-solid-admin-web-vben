<script lang="ts" setup>
import type { PortalCategoryVO, PortalDownloadAdminVO } from '../../api/portal';

import { computed, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Image,
  Input,
  message,
  Modal,
  Select,
  Switch,
  Table,
  Tag,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  deletePortalDownloadsApi,
  getPortalDownloadPageApi,
  getPortalSiteApi,
  listPortalCategoriesApi,
  updatePortalDownloadStatusApi,
} from '../../api/portal';
import PortalCategoryManageDrawer from '../../components/portal-category-manage-drawer.vue';
import PortalDownloadFormModal from '../../components/portal-download-form-modal.vue';
import {
  flattenPortalCategoryOptions,
  formatPortalFileSize,
  PORTAL_PERMS,
  resolveLocalizedText,
  resolvePortalErrorMessage,
} from '../../portal-helper';

/**
 * VBen 门户公开资料下载台账视图（菜单 `70500`，`ext/portal/downloads/index`）：
 * 管理企业白皮书、产品手册与安装包等公开资料，支持 50MB 原始二进制流直传、
 * 资料分类维护、上下线开关与批量删除。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalDownloads' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canList = computed(() => hasAccessByCodes([PORTAL_PERMS.downloadList]));
const canAdd = computed(() => hasAccessByCodes([PORTAL_PERMS.downloadCreate]));
const canEdit = computed(() => hasAccessByCodes([PORTAL_PERMS.downloadUpdate]));
const canRemove = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.downloadDelete]),
);
const canManageCategories = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.categoryManage]),
);

const loading = ref(false);
const records = ref<PortalDownloadAdminVO[]>([]);
const total = ref(0);
const selectedRowKeys = ref<string[]>([]);
const categories = ref<PortalCategoryVO[]>([]);
const defaultLocale = ref('zh-CN');
const enabledLocales = ref<string[]>(['zh-CN', 'en-US']);

const query = reactive<{
  categoryId?: string;
  current: number;
  keyword: string;
  size: number;
  status?: 0 | 1;
}>({
  categoryId: undefined,
  current: 1,
  keyword: '',
  size: 15,
  status: undefined,
});

const modalOpen = ref(false);
const modalMode = ref<'create' | 'edit'>('create');
const activeItem = ref<null | PortalDownloadAdminVO>(null);
const categoryDrawerOpen = ref(false);

const categoryOptions = computed(() =>
  flattenPortalCategoryOptions(categories.value, defaultLocale.value).map(
    (item) => ({
      label: item.label,
      value: item.id,
    }),
  ),
);

const statusOptions = [
  { label: '已上线', value: 1 },
  { label: '已下线', value: 0 },
];

const columns = [
  { key: 'title', title: '资料名称 / 版本' },
  { key: 'category', title: '分类', width: 130 },
  { key: 'file', title: '文件规格' },
  { key: 'downloadCount', title: '下载次数', width: 90 },
  { key: 'status', title: '公开状态', width: 90 },
  { key: 'actions', title: '操作', width: 140 },
];

async function fetchSiteLocales(): Promise<void> {
  if (
    !extensionEnabled.value ||
    !canList.value ||
    !hasAccessByCodes([PORTAL_PERMS.siteView])
  ) {
    return;
  }
  try {
    const site = await getPortalSiteApi();
    defaultLocale.value = site.defaultLocale || 'zh-CN';
    enabledLocales.value =
      site.enabledLocales.length > 0 ? site.enabledLocales : ['zh-CN'];
  } catch {
    // 降级默认语种
  }
}

async function fetchCategories(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    categories.value = [];
    return;
  }
  try {
    categories.value = await listPortalCategoriesApi('DOWNLOAD', true);
  } catch {
    categories.value = [];
  }
}

async function fetchDownloads(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    return;
  }
  loading.value = true;
  try {
    const page = await getPortalDownloadPageApi({
      categoryId: query.categoryId || undefined,
      current: query.current,
      keyword: query.keyword.trim() || undefined,
      size: query.size,
      status: query.status,
    });
    records.value = page.records;
    total.value = page.total;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载公开资料列表失败'));
  } finally {
    loading.value = false;
  }
}

function handleSearch(): void {
  query.current = 1;
  void fetchDownloads();
}

function handleReset(): void {
  query.categoryId = undefined;
  query.status = undefined;
  query.keyword = '';
  query.current = 1;
  void fetchDownloads();
}

function handlePageChange(page: number, pageSize: number): void {
  query.current = page;
  query.size = pageSize;
  void fetchDownloads();
}

function openCreate(): void {
  modalMode.value = 'create';
  activeItem.value = null;
  modalOpen.value = true;
}

function openEdit(row: PortalDownloadAdminVO): void {
  modalMode.value = 'edit';
  activeItem.value = row;
  modalOpen.value = true;
}

async function handleToggleStatus(
  row: PortalDownloadAdminVO,
  checked: boolean,
): Promise<void> {
  try {
    await updatePortalDownloadStatusApi(row.id, checked ? 1 : 0);
    message.success(checked ? '资料已上线' : '资料已下线');
    await fetchDownloads();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '更新资料状态失败'));
  }
}

function handleDeleteIds(ids: string[], label: string): void {
  if (ids.length === 0) {
    return;
  }
  Modal.confirm({
    content: `确认删除${label}？`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除公开资料确认',
    async onOk() {
      try {
        await deletePortalDownloadsApi(ids);
        message.success('公开资料已删除');
        selectedRowKeys.value = [];
        await fetchDownloads();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除公开资料失败'));
      }
    },
  });
}

onMounted(() => {
  void fetchSiteLocales();
  void fetchCategories();
  void fetchDownloads();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-3 overflow-y-auto rounded-lg border p-4"
      data-testid="ext-portal-downloads-page"
    >
      <Alert
        v-if="!extensionEnabled"
        show-icon
        title="当前租户尚未启用「门户管理 (portal)」扩展能力。"
        type="warning"
        variant="outlined"
      />
      <Alert
        v-else-if="!canList"
        show-icon
        title="您当前缺少资料下载管理查看权限（ext:portal:download:list）。"
        type="warning"
        variant="outlined"
      />

      <template v-else>
        <!-- 顶部筛选与操作 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Select
              v-model:value="query.categoryId"
              allow-clear
              class="w-44"
              :options="categoryOptions"
              placeholder="全部资料分类"
              @change="handleSearch"
            />
            <Select
              v-model:value="query.status"
              allow-clear
              class="w-32"
              :options="statusOptions"
              placeholder="公开状态"
              @change="handleSearch"
            />
            <Input
              v-model:value="query.keyword"
              allow-clear
              class="w-56"
              placeholder="搜索资料名称或文件名"
              @press-enter="handleSearch"
            />
            <Button html-type="button" type="primary" @click="handleSearch">
              查询
            </Button>
            <Button html-type="button" @click="handleReset">重置</Button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canManageCategories"
              data-testid="portal-downloads-category-btn"
              html-type="button"
              size="small"
              @click="categoryDrawerOpen = true"
            >
              管理分类
            </Button>
            <Button
              v-if="canRemove && selectedRowKeys.length > 0"
              danger
              html-type="button"
              size="small"
              @click="
                handleDeleteIds(
                  selectedRowKeys,
                  `选中的 ${selectedRowKeys.length} 份公开资料`,
                )
              "
            >
              批量删除 ({{ selectedRowKeys.length }})
            </Button>
            <Button
              v-if="canAdd"
              data-testid="portal-downloads-add-btn"
              html-type="button"
              size="small"
              type="primary"
              @click="openCreate"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:upload" />
              </template>
              上传公开资料
            </Button>
          </div>
        </div>

        <Table
          bordered
          :columns="columns"
          :data-source="records"
          :loading="loading"
          :locale="{ emptyText: '暂无公开资料记录' }"
          :pagination="{
            current: query.current,
            onChange: handlePageChange,
            pageSize: query.size,
            showSizeChanger: true,
            total,
          }"
          row-key="id"
          :row-selection="
            canRemove
              ? {
                  onChange: (keys) => (selectedRowKeys = keys.map(String)),
                  selectedRowKeys,
                }
              : undefined
          "
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'title'">
              <div class="flex items-center gap-2">
                <Image
                  v-if="(record as PortalDownloadAdminVO).coverUrl"
                  :height="36"
                  preview
                  :src="(record as PortalDownloadAdminVO).coverUrl ?? ''"
                  :width="36"
                />
                <div class="flex flex-col">
                  <div class="flex items-center gap-1.5">
                    <span class="text-foreground text-xs font-medium">
                      {{
                        resolveLocalizedText(
                          (record as PortalDownloadAdminVO).titleI18n,
                          defaultLocale,
                        ) ||
                        (record as PortalDownloadAdminVO).defaultTitle ||
                        (record as PortalDownloadAdminVO).fileName
                      }}
                    </span>
                    <Tag
                      v-if="(record as PortalDownloadAdminVO).versionLabel"
                      color="blue"
                    >
                      {{ (record as PortalDownloadAdminVO).versionLabel }}
                    </Tag>
                  </div>
                </div>
              </div>
            </template>

            <template v-else-if="column.key === 'category'">
              <span class="text-xs">
                {{ (record as PortalDownloadAdminVO).categoryName || '--' }}
              </span>
            </template>

            <template v-else-if="column.key === 'file'">
              <div class="flex items-center gap-2 text-xs">
                <Tag color="geekblue">
                  {{
                    (
                      (record as PortalDownloadAdminVO).fileExt || 'FILE'
                    ).toUpperCase()
                  }}
                </Tag>
                <span class="truncate">
                  {{ (record as PortalDownloadAdminVO).fileName }}
                </span>
                <span class="text-muted-foreground shrink-0 tabular-nums">
                  ({{
                    formatPortalFileSize(
                      (record as PortalDownloadAdminVO).fileSize,
                    )
                  }})
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'downloadCount'">
              <span class="font-mono text-xs tabular-nums">
                {{ (record as PortalDownloadAdminVO).downloadCount }}
              </span>
            </template>

            <template v-else-if="column.key === 'status'">
              <Switch
                :checked="(record as PortalDownloadAdminVO).status === 1"
                :disabled="!canEdit"
                size="small"
                @change="
                  (checked) =>
                    handleToggleStatus(
                      record as PortalDownloadAdminVO,
                      Boolean(checked),
                    )
                "
              />
            </template>

            <template v-else-if="column.key === 'actions'">
              <div class="flex items-center gap-1">
                <Button
                  v-if="canEdit"
                  :data-testid="`portal-download-edit-${(record as PortalDownloadAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="openEdit(record as PortalDownloadAdminVO)"
                >
                  编辑
                </Button>
                <Button
                  v-if="canRemove"
                  danger
                  html-type="button"
                  size="small"
                  type="link"
                  @click="
                    handleDeleteIds(
                      [(record as PortalDownloadAdminVO).id],
                      `资料「${(record as PortalDownloadAdminVO).fileName}」`,
                    )
                  "
                >
                  删除
                </Button>
              </div>
            </template>
          </template>
        </Table>
      </template>
    </div>

    <PortalDownloadFormModal
      v-model:open="modalOpen"
      :categories="categories"
      :default-locale="defaultLocale"
      :download-item="activeItem"
      :enabled-locales="enabledLocales"
      :mode="modalMode"
      @saved="fetchDownloads"
    />

    <PortalCategoryManageDrawer
      v-model:open="categoryDrawerOpen"
      :can-manage="canManageCategories"
      :default-locale="defaultLocale"
      :enabled-locales="enabledLocales"
      entry-type="DOWNLOAD"
      @changed="fetchCategories"
    />
  </Page>
</template>
