<script lang="ts" setup>
import type {
  PortalBlockAdminVO,
  PortalPreviewTokenVO,
} from '../../api/portal';

import { computed, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  message,
  Modal,
  Select,
  Switch,
  Table,
  Tag,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  createPortalPreviewTokenApi,
  deletePortalBlockApi,
  getPortalBlockDetailApi,
  getPortalSiteApi,
  listPortalBlocksApi,
  publishPortalBlockApi,
  reorderPortalBlocksApi,
  updatePortalBlockEnabledApi,
} from '../../api/portal';
import PortalBlockFormDrawer from '../../components/portal-block-form-drawer.vue';
import PortalPreviewResultModal from '../../components/portal-preview-result-modal.vue';
import {
  PORTAL_BLOCK_STATUS_META,
  PORTAL_BLOCK_TYPE_LIST,
  PORTAL_PERMS,
  resolvePortalBlockTypeMeta,
  resolvePortalErrorMessage,
} from '../../portal-helper';

/**
 * VBen 门户首页区块编排视图（菜单 `70200`，`ext/portal/blocks/index`）：
 * 10 类受控结构化区块的一维顺序编排工作台，支持上下移动原子重排、显隐切换、
 * 草稿/发布状态流转、右侧强类型结构化抽屉编辑与顶部一键签发首页 `ptk_` 10 分钟草稿预览令牌。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalBlocks' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canList = computed(() => hasAccessByCodes([PORTAL_PERMS.blockList]));
const canAdd = computed(() => hasAccessByCodes([PORTAL_PERMS.blockCreate]));
const canEdit = computed(() => hasAccessByCodes([PORTAL_PERMS.blockUpdate]));
const canPublish = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.blockPublish]),
);
const canReorder = computed(() => hasAccessByCodes([PORTAL_PERMS.blockUpdate]));
const canRemove = computed(() => hasAccessByCodes([PORTAL_PERMS.blockDelete]));
const canPreview = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.previewCreate, PORTAL_PERMS.blockUpdate]),
);

const loading = ref(false);
const previewing = ref(false);
const blocks = ref<PortalBlockAdminVO[]>([]);
const defaultLocale = ref('zh-CN');
const enabledLocales = ref<string[]>(['zh-CN', 'en-US']);

const filter = reactive<{
  blockType?: string;
  status?: string;
}>({
  blockType: undefined,
  status: undefined,
});

const drawerOpen = ref(false);
const drawerMode = ref<'create' | 'edit'>('create');
const activeBlock = ref<null | PortalBlockAdminVO>(null);

const previewModalOpen = ref(false);
const previewResult = ref<null | PortalPreviewTokenVO>(null);

const blockTypeOptions = PORTAL_BLOCK_TYPE_LIST.map((item) => ({
  label: item.label,
  value: item.type,
}));

const statusOptions = [
  { label: '草稿', value: 'DRAFT' },
  { label: '已发布', value: 'PUBLISHED' },
];

const columns = [
  { key: 'order', title: '顺序', width: 90 },
  { key: 'blockType', title: '区块类型', width: 190 },
  { key: 'blockCode', title: '区块编码 / 主标题' },
  { key: 'status', title: '发布状态', width: 100 },
  { key: 'enabled', title: '显隐', width: 90 },
  { key: 'actions', title: '操作', width: 250 },
];

function resolveBlockTitle(row: PortalBlockAdminVO): string {
  const matched =
    row.translations.find((tr) => tr.localeCode === defaultLocale.value) ??
    row.translations[0];
  return matched?.title?.trim() || '--';
}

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
    // 无站点配置查看权限时平滑降级为默认中英双语
  }
}

async function fetchBlocks(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    return;
  }
  loading.value = true;
  try {
    blocks.value = await listPortalBlocksApi({
      blockType: filter.blockType || undefined,
      pageKey: 'HOME',
      status: filter.status || undefined,
    });
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载首页区块失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  drawerMode.value = 'create';
  activeBlock.value = null;
  drawerOpen.value = true;
}

async function openEdit(row: PortalBlockAdminVO): Promise<void> {
  try {
    const detail = await getPortalBlockDetailApi(row.id);
    drawerMode.value = 'edit';
    activeBlock.value = detail;
    drawerOpen.value = true;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '读取区块详情失败'));
  }
}

async function handleToggleEnabled(
  row: PortalBlockAdminVO,
  checked: boolean,
): Promise<void> {
  try {
    await updatePortalBlockEnabledApi(row.id, checked ? 1 : 0);
    message.success(checked ? '区块已启用' : '区块已隐藏');
    await fetchBlocks();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '切换显隐失败'));
  }
}

async function handleTogglePublish(row: PortalBlockAdminVO): Promise<void> {
  const nextStatus = row.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
  try {
    await publishPortalBlockApi(row.id, nextStatus);
    message.success(
      nextStatus === 'PUBLISHED' ? '区块已发布上线' : '已撤回为草稿',
    );
    await fetchBlocks();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '更新区块发布状态失败'));
  }
}

async function handleMoveBlock(index: number, delta: -1 | 1): Promise<void> {
  const targetIdx = index + delta;
  if (targetIdx < 0 || targetIdx >= blocks.value.length) {
    return;
  }
  const reordered = [...blocks.value];
  const [moved] = reordered.splice(index, 1);
  if (!moved) {
    return;
  }
  reordered.splice(targetIdx, 0, moved);
  try {
    await reorderPortalBlocksApi(
      reordered.map((item, idx) => ({ id: item.id, sort: (idx + 1) * 10 })),
    );
    blocks.value = reordered;
    message.success('区块顺序已更新');
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '更新区块排序失败'));
  }
}

function handleDelete(row: PortalBlockAdminVO): void {
  Modal.confirm({
    content: `确认删除首页区块「${row.blockCode}」？删除后无法恢复。`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除首页区块确认',
    async onOk() {
      try {
        await deletePortalBlockApi(row.id);
        message.success('区块已删除');
        await fetchBlocks();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除区块失败'));
      }
    },
  });
}

async function handleHomeDraftPreview(): Promise<void> {
  if (!canPreview.value || previewing.value) {
    return;
  }
  previewing.value = true;
  try {
    previewResult.value = await createPortalPreviewTokenApi({
      locale: defaultLocale.value,
      targetType: 'HOME',
    });
    previewModalOpen.value = true;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '生成首页草稿预览令牌失败'));
  } finally {
    previewing.value = false;
  }
}

onMounted(() => {
  void fetchSiteLocales();
  void fetchBlocks();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-3 overflow-y-auto rounded-lg border p-4"
      data-testid="ext-portal-blocks-page"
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
        title="您当前缺少首页区块查看权限（ext:portal:block:list）。"
        type="warning"
        variant="outlined"
      />

      <template v-else>
        <!-- 顶部筛选与工具栏 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <Select
              v-model:value="filter.blockType"
              allow-clear
              class="w-52"
              :options="blockTypeOptions"
              placeholder="按 10 类受控区块筛选"
              @change="fetchBlocks"
            />
            <Select
              v-model:value="filter.status"
              allow-clear
              class="w-32"
              :options="statusOptions"
              placeholder="发布状态"
              @change="fetchBlocks"
            />
            <Button html-type="button" @click="fetchBlocks">
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:refresh-cw" />
              </template>
              刷新
            </Button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canPreview"
              data-testid="portal-blocks-preview-btn"
              html-type="button"
              :loading="previewing"
              @click="handleHomeDraftPreview"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:eye" />
              </template>
              一键预览首页草稿
            </Button>
            <Button
              v-if="canAdd"
              data-testid="portal-blocks-add-btn"
              html-type="button"
              type="primary"
              @click="openCreate"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:plus" />
              </template>
              新增受控区块
            </Button>
          </div>
        </div>

        <!-- 一维顺序区块表 -->
        <Table
          bordered
          :columns="columns"
          :data-source="blocks"
          :loading="loading"
          :locale="{ emptyText: '暂无首页区块，请点击右上角新增' }"
          :pagination="false"
          row-key="id"
          size="small"
        >
          <template #bodyCell="{ column, index, record }">
            <template v-if="column.key === 'order'">
              <div class="flex items-center gap-1">
                <span class="text-muted-foreground w-5 font-mono text-xs">
                  #{{ index + 1 }}
                </span>
                <template v-if="canReorder">
                  <Button
                    :aria-label="`上移区块 ${(record as PortalBlockAdminVO).blockCode}`"
                    :data-testid="`portal-block-up-${(record as PortalBlockAdminVO).id}`"
                    :disabled="index === 0"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="handleMoveBlock(index, -1)"
                  >
                    <IconifyIcon class="size-3.5" icon="lucide:arrow-up" />
                  </Button>
                  <Button
                    :aria-label="`下移区块 ${(record as PortalBlockAdminVO).blockCode}`"
                    :data-testid="`portal-block-down-${(record as PortalBlockAdminVO).id}`"
                    :disabled="index >= blocks.length - 1"
                    html-type="button"
                    size="small"
                    type="text"
                    @click="handleMoveBlock(index, 1)"
                  >
                    <IconifyIcon class="size-3.5" icon="lucide:arrow-down" />
                  </Button>
                </template>
              </div>
            </template>

            <template v-else-if="column.key === 'blockType'">
              <Tag color="geekblue">
                {{
                  resolvePortalBlockTypeMeta(
                    (record as PortalBlockAdminVO).blockType,
                  ).label
                }}
              </Tag>
            </template>

            <template v-else-if="column.key === 'blockCode'">
              <div class="flex flex-col">
                <span class="text-foreground text-xs font-medium">
                  {{ resolveBlockTitle(record as PortalBlockAdminVO) }}
                </span>
                <span class="text-muted-foreground font-mono text-[11px]">
                  {{ (record as PortalBlockAdminVO).blockCode }}
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'status'">
              <Tag
                :color="
                  PORTAL_BLOCK_STATUS_META[
                    (record as PortalBlockAdminVO).status
                  ]?.color ?? 'default'
                "
              >
                {{
                  PORTAL_BLOCK_STATUS_META[
                    (record as PortalBlockAdminVO).status
                  ]?.label ?? (record as PortalBlockAdminVO).status
                }}
              </Tag>
            </template>

            <template v-else-if="column.key === 'enabled'">
              <Switch
                :checked="(record as PortalBlockAdminVO).enabled === 1"
                :disabled="!canEdit"
                size="small"
                @change="
                  (checked) =>
                    handleToggleEnabled(
                      record as PortalBlockAdminVO,
                      Boolean(checked),
                    )
                "
              />
            </template>

            <template v-else-if="column.key === 'actions'">
              <div class="flex flex-wrap items-center gap-1">
                <Button
                  v-if="canEdit"
                  :data-testid="`portal-block-edit-${(record as PortalBlockAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="openEdit(record as PortalBlockAdminVO)"
                >
                  编辑
                </Button>
                <Button
                  v-if="canPublish"
                  :data-testid="`portal-block-publish-${(record as PortalBlockAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handleTogglePublish(record as PortalBlockAdminVO)"
                >
                  {{
                    (record as PortalBlockAdminVO).status === 'PUBLISHED'
                      ? '撤回草稿'
                      : '立即发布'
                  }}
                </Button>
                <Button
                  v-if="canRemove"
                  danger
                  :data-testid="`portal-block-delete-${(record as PortalBlockAdminVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="handleDelete(record as PortalBlockAdminVO)"
                >
                  删除
                </Button>
              </div>
            </template>
          </template>
        </Table>
      </template>
    </div>

    <PortalBlockFormDrawer
      v-model:open="drawerOpen"
      :block="activeBlock"
      :default-locale="defaultLocale"
      :enabled-locales="enabledLocales"
      :mode="drawerMode"
      @saved="fetchBlocks"
    />

    <PortalPreviewResultModal
      v-model:open="previewModalOpen"
      :result="previewResult"
    />
  </Page>
</template>
