<script lang="ts" setup>
import type {
  PortalCategoryType,
  PortalCategoryVO,
  PortalEntryAdminVO,
  PortalGeneralEntryType,
  PortalPreviewTokenVO,
} from '../../api/portal';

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
  Table,
  TabPane,
  Tabs,
  Tag,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  createPortalPreviewTokenApi,
  deletePortalEntriesApi,
  getPortalEntryDetailApi,
  getPortalEntryPageApi,
  getPortalSiteApi,
  listPortalCategoriesApi,
  offlinePortalEntryApi,
  publishPortalEntryApi,
} from '../../api/portal';
import PortalCategoryManageDrawer from '../../components/portal-category-manage-drawer.vue';
import PortalEntryFormDrawer from '../../components/portal-entry-form-drawer.vue';
import PortalPreviewResultModal from '../../components/portal-preview-result-modal.vue';
import {
  flattenPortalCategoryOptions,
  PORTAL_ENTRY_STATUS_META,
  PORTAL_GENERAL_ENTRY_TYPES,
  PORTAL_PERMS,
  resolvePortalErrorMessage,
} from '../../portal-helper';

/**
 * VBen 门户统一内容管理视图（菜单 `70300`，`ext/portal/entries/index`）：
 * 覆盖产品/案例/新闻/公告/单页 5 类常规内容，支持分类抽屉维护、双栏 Markdown 编辑器、
 * 立即发布 / 定时发布 / 下线、单篇草稿预览令牌签发与批量删除。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalEntries' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canList = computed(() => hasAccessByCodes([PORTAL_PERMS.entryList]));
const canAdd = computed(() => hasAccessByCodes([PORTAL_PERMS.entryCreate]));
const canEdit = computed(() => hasAccessByCodes([PORTAL_PERMS.entryUpdate]));
const canPublish = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.entryPublish]),
);
const canRemove = computed(() => hasAccessByCodes([PORTAL_PERMS.entryDelete]));
const canManageCategories = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.categoryManage]),
);
const canPreview = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.previewCreate, PORTAL_PERMS.entryUpdate]),
);

const activeType = ref<PortalGeneralEntryType>('PRODUCT');
const loading = ref(false);
const records = ref<PortalEntryAdminVO[]>([]);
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
  status?: string;
}>({
  categoryId: undefined,
  current: 1,
  keyword: '',
  size: 15,
  status: undefined,
});

const entryDrawerOpen = ref(false);
const entryDrawerMode = ref<'create' | 'edit'>('create');
const activeEntry = ref<null | PortalEntryAdminVO>(null);

const categoryDrawerOpen = ref(false);
const previewModalOpen = ref(false);
const previewResult = ref<null | PortalPreviewTokenVO>(null);

const scheduleModalOpen = ref(false);
const scheduleTarget = ref<null | PortalEntryAdminVO>(null);
const scheduleTime = ref('');
const scheduling = ref(false);

const currentTypeMeta = computed(
  () =>
    PORTAL_GENERAL_ENTRY_TYPES.find(
      (item) => item.value === activeType.value,
    ) ?? {
      label: '产品中心',
      supportsCategory: true,
      value: 'PRODUCT' as const,
    },
);

const categorySelectOptions = computed(() =>
  flattenPortalCategoryOptions(categories.value, defaultLocale.value).map(
    (item) => ({
      label: item.label,
      value: item.id,
    }),
  ),
);

const statusOptions = [
  { label: '草稿', value: 'DRAFT' },
  { label: '定时发布', value: 'SCHEDULED' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '已下线', value: 'OFFLINE' },
];

const columns = [
  { key: 'title', title: '标题 / Slug' },
  { key: 'category', title: '分类', width: 130 },
  { key: 'locales', title: '已建语种', width: 130 },
  { key: 'status', title: '状态 / 发布时间', width: 170 },
  { key: 'viewCount', title: '浏览', width: 70 },
  { key: 'actions', title: '操作', width: 290 },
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
  if (
    !extensionEnabled.value ||
    !canList.value ||
    !currentTypeMeta.value.supportsCategory
  ) {
    categories.value = [];
    return;
  }
  try {
    categories.value = await listPortalCategoriesApi(
      activeType.value as PortalCategoryType,
      true,
    );
  } catch {
    categories.value = [];
  }
}

async function fetchEntries(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    return;
  }
  loading.value = true;
  try {
    const page = await getPortalEntryPageApi({
      categoryId: query.categoryId || undefined,
      current: query.current,
      entryType: activeType.value,
      keyword: query.keyword.trim() || undefined,
      size: query.size,
      status: query.status || undefined,
    });
    records.value = page.records;
    total.value = page.total;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载内容列表失败'));
  } finally {
    loading.value = false;
  }
}

function handleTabChange(): void {
  query.current = 1;
  query.categoryId = undefined;
  selectedRowKeys.value = [];
  void fetchCategories();
  void fetchEntries();
}

function handleSearch(): void {
  query.current = 1;
  void fetchEntries();
}

function handleReset(): void {
  query.categoryId = undefined;
  query.status = undefined;
  query.keyword = '';
  query.current = 1;
  void fetchEntries();
}

function handlePageChange(page: number, pageSize: number): void {
  query.current = page;
  query.size = pageSize;
  void fetchEntries();
}

function openCreate(): void {
  entryDrawerMode.value = 'create';
  activeEntry.value = null;
  entryDrawerOpen.value = true;
}

async function openEdit(row: PortalEntryAdminVO): Promise<void> {
  try {
    activeEntry.value = await getPortalEntryDetailApi(row.id);
    entryDrawerMode.value = 'edit';
    entryDrawerOpen.value = true;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '读取内容详情失败'));
  }
}

async function handlePublishNow(row: PortalEntryAdminVO): Promise<void> {
  try {
    await publishPortalEntryApi(row.id);
    message.success('内容已立即发布上线');
    await fetchEntries();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '发布内容失败'));
  }
}

function openScheduleModal(row: PortalEntryAdminVO): void {
  scheduleTarget.value = row;
  scheduleTime.value = row.publishTime || '';
  scheduleModalOpen.value = true;
}

async function handleConfirmSchedule(): Promise<void> {
  if (!scheduleTarget.value || scheduling.value) {
    return;
  }
  const timeVal = scheduleTime.value.trim();
  if (!timeVal) {
    message.warning('请输入定时发布时间（格式：YYYY-MM-DD HH:mm:ss）');
    return;
  }
  scheduling.value = true;
  try {
    await publishPortalEntryApi(scheduleTarget.value.id, timeVal);
    message.success('已设置定时发布任务');
    scheduleModalOpen.value = false;
    await fetchEntries();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '设置定时发布失败'));
  } finally {
    scheduling.value = false;
  }
}

async function handleOffline(row: PortalEntryAdminVO): Promise<void> {
  try {
    await offlinePortalEntryApi(row.id);
    message.success('内容已下线');
    await fetchEntries();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '下线内容失败'));
  }
}

async function handlePreviewEntry(row: PortalEntryAdminVO): Promise<void> {
  try {
    previewResult.value = await createPortalPreviewTokenApi({
      locale: defaultLocale.value,
      targetId: row.id,
      targetType: 'ENTRY',
    });
    previewModalOpen.value = true;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '签发单篇草稿预览令牌失败'));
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
    title: '删除内容确认',
    async onOk() {
      try {
        await deletePortalEntriesApi(ids);
        message.success('已删除所选内容');
        selectedRowKeys.value = [];
        await fetchEntries();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除内容失败'));
      }
    },
  });
}

function handleEntryPreviewEvent(token: PortalPreviewTokenVO): void {
  previewResult.value = token;
  previewModalOpen.value = true;
}

onMounted(() => {
  void fetchSiteLocales();
  void fetchCategories();
  void fetchEntries();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-3 overflow-y-auto rounded-lg border p-4"
      data-testid="ext-portal-entries-page"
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
        title="您当前缺少内容管理查看权限（ext:portal:entry:list）。"
        type="warning"
        variant="outlined"
      />

      <template v-else>
        <!-- 5 类内容类型选项卡 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            v-model:active-key="activeType"
            class="mb-0"
            @change="handleTabChange"
          >
            <TabPane
              v-for="item in PORTAL_GENERAL_ENTRY_TYPES"
              :key="item.value"
              :tab="item.label"
            />
          </Tabs>

          <div class="flex items-center gap-2">
            <Button
              v-if="currentTypeMeta.supportsCategory && canManageCategories"
              data-testid="portal-entries-category-btn"
              html-type="button"
              size="small"
              @click="categoryDrawerOpen = true"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:folder-tree" />
              </template>
              管理{{ currentTypeMeta.label }}分类
            </Button>
            <Button
              v-if="canRemove && selectedRowKeys.length > 0"
              danger
              html-type="button"
              size="small"
              @click="
                handleDeleteIds(
                  selectedRowKeys,
                  `选中的 ${selectedRowKeys.length} 条内容`,
                )
              "
            >
              批量删除 ({{ selectedRowKeys.length }})
            </Button>
            <Button
              v-if="canAdd"
              data-testid="portal-entries-add-btn"
              html-type="button"
              size="small"
              type="primary"
              @click="openCreate"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:plus" />
              </template>
              新增{{ currentTypeMeta.label }}
            </Button>
          </div>
        </div>

        <!-- 筛选条 -->
        <div class="flex flex-wrap items-center gap-2">
          <Select
            v-if="currentTypeMeta.supportsCategory"
            v-model:value="query.categoryId"
            allow-clear
            class="w-44"
            :options="categorySelectOptions"
            placeholder="全部分类"
            @change="handleSearch"
          />
          <Select
            v-model:value="query.status"
            allow-clear
            class="w-32"
            :options="statusOptions"
            placeholder="发布状态"
            @change="handleSearch"
          />
          <Input
            v-model:value="query.keyword"
            allow-clear
            class="w-56"
            placeholder="搜索标题或 Slug"
            @press-enter="handleSearch"
          />
          <Button html-type="button" type="primary" @click="handleSearch">
            查询
          </Button>
          <Button html-type="button" @click="handleReset">重置</Button>
        </div>

        <!-- 数据表 -->
        <Table
          bordered
          :columns="columns"
          :data-source="records"
          :loading="loading"
          :locale="{ emptyText: '当前栏目暂无内容' }"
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
                  v-if="(record as PortalEntryAdminVO).coverUrl"
                  :height="36"
                  preview
                  :src="(record as PortalEntryAdminVO).coverUrl ?? ''"
                  :width="52"
                />
                <div class="flex min-w-0 flex-col">
                  <div class="flex items-center gap-1">
                    <span class="text-foreground truncate text-xs font-medium">
                      {{
                        (record as PortalEntryAdminVO).defaultTitle ||
                        (record as PortalEntryAdminVO).slug
                      }}
                    </span>
                    <Tag
                      v-if="(record as PortalEntryAdminVO).isPinned === 1"
                      color="orange"
                    >
                      顶
                    </Tag>
                    <Tag
                      v-if="(record as PortalEntryAdminVO).isFeatured === 1"
                      color="blue"
                    >
                      精
                    </Tag>
                  </div>
                  <span class="text-muted-foreground font-mono text-[11px]">
                    /{{ (record as PortalEntryAdminVO).slug }}
                  </span>
                </div>
              </div>
            </template>

            <template v-else-if="column.key === 'category'">
              <span class="text-xs">
                {{ (record as PortalEntryAdminVO).categoryName || '--' }}
              </span>
            </template>

            <template v-else-if="column.key === 'locales'">
              <div class="flex flex-wrap gap-1">
                <Tag
                  v-for="loc in (record as PortalEntryAdminVO).availableLocales"
                  :key="loc"
                  color="default"
                >
                  {{ loc }}
                </Tag>
              </div>
            </template>

            <template v-else-if="column.key === 'status'">
              <div class="flex flex-col gap-0.5">
                <Tag
                  :color="
                    PORTAL_ENTRY_STATUS_META[
                      (record as PortalEntryAdminVO).status
                    ]?.color ?? 'default'
                  "
                >
                  {{
                    PORTAL_ENTRY_STATUS_META[
                      (record as PortalEntryAdminVO).status
                    ]?.label ?? (record as PortalEntryAdminVO).status
                  }}
                </Tag>
                <span
                  v-if="(record as PortalEntryAdminVO).publishTime"
                  class="text-muted-foreground font-mono text-[11px]"
                >
                  {{ (record as PortalEntryAdminVO).publishTime }}
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'viewCount'">
              <span class="font-mono text-xs tabular-nums">
                {{ (record as PortalEntryAdminVO).viewCount }}
              </span>
            </template>

            <template v-else-if="column.key === 'actions'">
              <div class="flex flex-wrap items-center gap-1">
                <Button
                  v-if="canEdit"
                  :data-testid="`portal-entry-edit-${(record as PortalEntryAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="openEdit(record as PortalEntryAdminVO)"
                >
                  编辑
                </Button>
                <Button
                  v-if="
                    canPublish &&
                    (record as PortalEntryAdminVO).status !== 'PUBLISHED'
                  "
                  :data-testid="`portal-entry-publish-${(record as PortalEntryAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handlePublishNow(record as PortalEntryAdminVO)"
                >
                  发布
                </Button>
                <Button
                  v-if="canPublish"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="openScheduleModal(record as PortalEntryAdminVO)"
                >
                  定时
                </Button>
                <Button
                  v-if="
                    canPublish &&
                    (record as PortalEntryAdminVO).status === 'PUBLISHED'
                  "
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handleOffline(record as PortalEntryAdminVO)"
                >
                  下线
                </Button>
                <Button
                  v-if="canPreview"
                  :data-testid="`portal-entry-preview-${(record as PortalEntryAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handlePreviewEntry(record as PortalEntryAdminVO)"
                >
                  预览
                </Button>
                <Button
                  v-if="canRemove"
                  danger
                  html-type="button"
                  size="small"
                  type="link"
                  @click="
                    handleDeleteIds(
                      [(record as PortalEntryAdminVO).id],
                      `内容「${(record as PortalEntryAdminVO).defaultTitle || (record as PortalEntryAdminVO).slug}」`,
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

    <!-- 定时发布弹窗 -->
    <Modal
      :footer="null"
      :open="scheduleModalOpen"
      title="设置定时发布时间"
      :width="440"
      @cancel="scheduleModalOpen = false"
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            计划上线时间（YYYY-MM-DD HH:mm:ss）
          </label>
          <Input
            v-model:value="scheduleTime"
            placeholder="例如：2027-01-01 09:00:00"
          />
        </div>
        <div class="flex justify-end gap-2">
          <Button html-type="button" @click="scheduleModalOpen = false">
            取消
          </Button>
          <Button
            html-type="button"
            :loading="scheduling"
            type="primary"
            @click="handleConfirmSchedule"
          >
            确认定时发布
          </Button>
        </div>
      </div>
    </Modal>

    <PortalEntryFormDrawer
      v-model:open="entryDrawerOpen"
      :can-preview="canPreview"
      :categories="categories"
      :default-locale="defaultLocale"
      :enabled-locales="enabledLocales"
      :entry="activeEntry"
      :entry-type="activeType"
      :mode="entryDrawerMode"
      @preview="handleEntryPreviewEvent"
      @saved="fetchEntries"
    />

    <PortalCategoryManageDrawer
      v-if="currentTypeMeta.supportsCategory"
      v-model:open="categoryDrawerOpen"
      :can-manage="canManageCategories"
      :default-locale="defaultLocale"
      :enabled-locales="enabledLocales"
      :entry-type="activeType as PortalCategoryType"
      @changed="fetchCategories"
    />

    <PortalPreviewResultModal
      v-model:open="previewModalOpen"
      :result="previewResult"
    />
  </Page>
</template>
