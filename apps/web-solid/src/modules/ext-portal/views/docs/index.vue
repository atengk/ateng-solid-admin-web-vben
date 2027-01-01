<script lang="ts" setup>
import type {
  PortalDocTreeDocItem,
  PortalDocTreeNodeVO,
  PortalEntryAdminVO,
  PortalEntryI18nVO,
  PortalEntrySaveRequest,
  PortalPreviewTokenVO,
} from '../../api/portal';

import { computed, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Spin,
  TabPane,
  Tabs,
  Tag,
  TextArea,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  createPortalDocApi,
  createPortalPreviewTokenApi,
  deletePortalDocApi,
  getPortalDocDetailApi,
  getPortalDocTreeApi,
  getPortalSiteApi,
  offlinePortalDocApi,
  publishPortalDocApi,
  updatePortalDocApi,
} from '../../api/portal';
import PortalCategoryManageDrawer from '../../components/portal-category-manage-drawer.vue';
import PortalMarkdownEditor from '../../components/portal-markdown-editor.vue';
import PortalPreviewResultModal from '../../components/portal-preview-result-modal.vue';
import {
  PORTAL_ENTRY_STATUS_META,
  PORTAL_PERMS,
  resolvePortalErrorMessage,
  validatePortalSlug,
} from '../../portal-helper';

/**
 * VBen 门户帮助文档中心视图（菜单 `70400`，`ext/portal/docs/index`）：
 * 左侧多级文档目录树与各目录文档节点，右侧为全屏双栏安全 Markdown 编辑器，
 * 严格受 `ext:portal:doc:*` 独立权限族管控，与普通内容管理完全隔离。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalDocs' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canList = computed(() => hasAccessByCodes([PORTAL_PERMS.docList]));
const canAdd = computed(() => hasAccessByCodes([PORTAL_PERMS.docCreate]));
const canEdit = computed(() => hasAccessByCodes([PORTAL_PERMS.docUpdate]));
const canPublish = computed(() => hasAccessByCodes([PORTAL_PERMS.docPublish]));
const canRemove = computed(() => hasAccessByCodes([PORTAL_PERMS.docDelete]));
const canManageDirs = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.categoryManage]),
);
const canPreview = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.previewCreate, PORTAL_PERMS.docUpdate]),
);

interface FlatTreeSection {
  categoryId: string;
  depth: number;
  docs: PortalDocTreeDocItem[];
  name: string;
}

interface EditableDocTranslation {
  contentMd: string;
  localeCode: string;
  seoDescription: string;
  seoTitle: string;
  summary: string;
  title: string;
}

const treeLoading = ref(false);
const detailLoading = ref(false);
const saving = ref(false);
const docTree = ref<PortalDocTreeNodeVO[]>([]);
const defaultLocale = ref('zh-CN');
const enabledLocales = ref<string[]>(['zh-CN', 'en-US']);
const activeLocale = ref('zh-CN');

const editingDocId = ref<null | string>(null);
const activeDocMeta = ref<null | PortalEntryAdminVO>(null);
const editorVisible = ref(false);

const categoryDrawerOpen = ref(false);
const previewModalOpen = ref(false);
const previewResult = ref<null | PortalPreviewTokenVO>(null);

const docForm = reactive<{
  categoryId: null | string;
  slug: string;
  sort: number;
  translations: Record<string, EditableDocTranslation>;
}>({
  categoryId: null,
  slug: '',
  sort: 10,
  translations: {},
});

const flatSections = computed<FlatTreeSection[]>(() => {
  const result: FlatTreeSection[] = [];
  const walk = (nodes: PortalDocTreeNodeVO[], depth: number) => {
    for (const node of nodes) {
      result.push({
        categoryId: node.categoryId,
        depth,
        docs: node.docs || [],
        name: node.name || node.code,
      });
      if (node.children?.length) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(docTree.value, 0);
  return result;
});

const categoryOptions = computed(() =>
  flatSections.value
    .filter((item) => item.categoryId && item.categoryId !== '0')
    .map((item) => ({
      label: `${'─ '.repeat(item.depth)}${item.name}`,
      value: item.categoryId,
    })),
);

function ensureDocTranslation(localeCode: string): EditableDocTranslation {
  if (!docForm.translations[localeCode]) {
    docForm.translations[localeCode] = {
      contentMd: '',
      localeCode,
      seoDescription: '',
      seoTitle: '',
      summary: '',
      title: '',
    };
  }
  return docForm.translations[localeCode];
}

const currentTranslation = computed(() =>
  ensureDocTranslation(activeLocale.value),
);

const canSaveCurrent = computed(() =>
  editingDocId.value ? canEdit.value : canAdd.value,
);

function resetEditor(categoryId: null | string = null): void {
  editingDocId.value = null;
  activeDocMeta.value = null;
  docForm.categoryId = categoryId;
  docForm.slug = '';
  docForm.sort = 10;
  docForm.translations = {};
  for (const locale of enabledLocales.value) {
    ensureDocTranslation(locale);
  }
  activeLocale.value = defaultLocale.value;
  editorVisible.value = true;
}

function applyDocDetail(detail: PortalEntryAdminVO): void {
  editingDocId.value = detail.id;
  activeDocMeta.value = detail;
  docForm.categoryId = detail.categoryId ?? null;
  docForm.slug = detail.slug ?? '';
  docForm.sort = Number(detail.sort ?? 10);
  docForm.translations = {};
  for (const locale of enabledLocales.value) {
    const matched = detail.translations.find(
      (item) => item.localeCode === locale,
    );
    docForm.translations[locale] = {
      contentMd: matched?.contentMd ?? '',
      localeCode: locale,
      seoDescription: matched?.seoDescription ?? '',
      seoTitle: matched?.seoTitle ?? '',
      summary: matched?.summary ?? '',
      title: matched?.title ?? '',
    };
  }
  activeLocale.value = defaultLocale.value;
  editorVisible.value = true;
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
    // 降级默认语种
  }
}

async function fetchDocTree(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    return;
  }
  treeLoading.value = true;
  try {
    docTree.value = await getPortalDocTreeApi();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载帮助文档目录树失败'));
  } finally {
    treeLoading.value = false;
  }
}

async function selectDoc(docId: string): Promise<void> {
  detailLoading.value = true;
  try {
    const detail = await getPortalDocDetailApi(docId);
    applyDocDetail(detail);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载文档正文失败'));
  } finally {
    detailLoading.value = false;
  }
}

async function handleSaveDoc(): Promise<void> {
  if (!canSaveCurrent.value || saving.value) {
    return;
  }
  const slugErr = validatePortalSlug(docForm.slug);
  if (slugErr) {
    message.warning(slugErr);
    return;
  }
  const defaultTr = ensureDocTranslation(defaultLocale.value);
  if (!defaultTr.title.trim()) {
    message.warning(`请填写默认语种（${defaultLocale.value}）文档标题`);
    return;
  }

  const translations: PortalEntryI18nVO[] = enabledLocales.value
    .map((locale) => {
      const tr = ensureDocTranslation(locale);
      return {
        contentMd: tr.contentMd,
        localeCode: locale,
        seoDescription: tr.seoDescription.trim() || null,
        seoTitle: tr.seoTitle.trim() || null,
        summary: tr.summary.trim() || null,
        title: tr.title.trim(),
      };
    })
    .filter((item) => item.localeCode === defaultLocale.value || item.title);

  const payload: PortalEntrySaveRequest = {
    categoryId: docForm.categoryId || null,
    entryType: 'DOC',
    slug: docForm.slug.trim(),
    sort: docForm.sort,
    translations,
  };

  saving.value = true;
  try {
    const saved = editingDocId.value
      ? await updatePortalDocApi(editingDocId.value, payload)
      : await createPortalDocApi(payload);
    applyDocDetail(saved);
    message.success(editingDocId.value ? '帮助文档已保存' : '帮助文档已创建');
    await fetchDocTree();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '保存帮助文档失败'));
  } finally {
    saving.value = false;
  }
}

async function handlePublishDoc(): Promise<void> {
  if (!editingDocId.value || !canPublish.value) {
    return;
  }
  try {
    const updated = await publishPortalDocApi(editingDocId.value);
    applyDocDetail(updated);
    message.success('帮助文档已发布上线');
    await fetchDocTree();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '发布帮助文档失败'));
  }
}

async function handleOfflineDoc(): Promise<void> {
  if (!editingDocId.value || !canPublish.value) {
    return;
  }
  try {
    const updated = await offlinePortalDocApi(editingDocId.value);
    applyDocDetail(updated);
    message.success('帮助文档已下线');
    await fetchDocTree();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '下线帮助文档失败'));
  }
}

async function handlePreviewDoc(): Promise<void> {
  if (!editingDocId.value || !canPreview.value) {
    return;
  }
  try {
    previewResult.value = await createPortalPreviewTokenApi({
      locale: activeLocale.value,
      targetId: editingDocId.value,
      targetType: 'ENTRY',
    });
    previewModalOpen.value = true;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '生成文档预览令牌失败'));
  }
}

function handleDeleteDoc(): void {
  if (!editingDocId.value || !canRemove.value) {
    return;
  }
  const targetId = editingDocId.value;
  Modal.confirm({
    content: `确认删除当前帮助文档「${currentTranslation.value.title || docForm.slug}」？`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除帮助文档确认',
    async onOk() {
      try {
        await deletePortalDocApi(targetId);
        message.success('帮助文档已删除');
        editingDocId.value = null;
        activeDocMeta.value = null;
        editorVisible.value = false;
        await fetchDocTree();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除帮助文档失败'));
      }
    },
  });
}

onMounted(() => {
  void fetchSiteLocales();
  void fetchDocTree();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-3 overflow-hidden rounded-lg border p-4"
      data-testid="ext-portal-docs-page"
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
        title="您当前缺少帮助文档查看权限（ext:portal:doc:list）。"
        type="warning"
        variant="outlined"
      />

      <div v-else class="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        <!-- 左侧：多级文档目录树 -->
        <div
          class="border-border bg-muted/15 flex min-h-0 flex-col gap-2 rounded-md border p-3 lg:col-span-4 xl:col-span-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-1">
            <span class="text-foreground text-xs font-semibold">
              帮助文档目录树
            </span>
            <div class="flex items-center gap-1">
              <Button
                v-if="canManageDirs"
                data-testid="portal-docs-manage-dirs-btn"
                html-type="button"
                size="small"
                @click="categoryDrawerOpen = true"
              >
                目录
              </Button>
              <Button
                v-if="canAdd"
                data-testid="portal-docs-create-btn"
                html-type="button"
                size="small"
                type="primary"
                @click="resetEditor(null)"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="lucide:file-plus" />
                </template>
                新建
              </Button>
            </div>
          </div>

          <Spin :spinning="treeLoading" class="min-h-0 flex-1 overflow-y-auto">
            <Empty
              v-if="flatSections.length === 0"
              description="暂无文档目录，请先维护目录或新建文档"
            />
            <div v-else class="flex flex-col gap-2">
              <div
                v-for="section in flatSections"
                :key="section.categoryId || section.name"
                class="flex flex-col gap-1"
                :style="{ paddingLeft: `${section.depth * 12}px` }"
              >
                <div
                  class="text-muted-foreground flex items-center justify-between text-xs font-semibold"
                >
                  <span class="flex items-center gap-1 truncate">
                    <IconifyIcon
                      class="size-3.5 shrink-0"
                      icon="lucide:folder"
                    />
                    {{ section.name }}
                  </span>
                  <Button
                    v-if="
                      canAdd && section.categoryId && section.categoryId !== '0'
                    "
                    html-type="button"
                    size="small"
                    type="link"
                    @click="resetEditor(section.categoryId)"
                  >
                    + 文档
                  </Button>
                </div>

                <div class="flex flex-col gap-1 pl-3">
                  <button
                    v-for="doc in section.docs"
                    :key="doc.id"
                    class="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors"
                    :class="
                      editingDocId === doc.id
                        ? 'bg-primary/15 text-primary font-medium'
                        : 'hover:bg-muted text-foreground'
                    "
                    :data-testid="`portal-doc-item-${doc.id}`"
                    type="button"
                    @click="selectDoc(doc.id)"
                  >
                    <span class="truncate">{{ doc.title || doc.slug }}</span>
                    <Tag
                      :color="
                        PORTAL_ENTRY_STATUS_META[doc.status]?.color ?? 'default'
                      "
                    >
                      {{
                        PORTAL_ENTRY_STATUS_META[doc.status]?.label ??
                        doc.status
                      }}
                    </Tag>
                  </button>
                </div>
              </div>
            </div>
          </Spin>
        </div>

        <!-- 右侧：双栏安全 Markdown 编辑工作区 -->
        <div
          class="border-border flex min-h-0 flex-col gap-3 overflow-y-auto rounded-md border p-4 lg:col-span-8 xl:col-span-9"
        >
          <Empty
            v-if="!editorVisible"
            class="my-auto"
            description="请从左侧目录树选择一篇文档，或点击「新建」撰写新文档"
          />

          <Spin v-else :spinning="detailLoading">
            <div
              class="flex flex-col gap-3"
              data-testid="portal-doc-editor-pane"
            >
              <!-- 操作栏 -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="text-foreground text-sm font-semibold">
                    {{ editingDocId ? '编辑帮助文档' : '新建帮助文档' }}
                  </span>
                  <Tag
                    v-if="activeDocMeta"
                    :color="
                      PORTAL_ENTRY_STATUS_META[activeDocMeta.status]?.color ??
                      'default'
                    "
                  >
                    {{
                      PORTAL_ENTRY_STATUS_META[activeDocMeta.status]?.label ??
                      activeDocMeta.status
                    }}
                  </Tag>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    v-if="editingDocId && canPreview"
                    data-testid="portal-doc-preview-btn"
                    html-type="button"
                    size="small"
                    @click="handlePreviewDoc"
                  >
                    草稿预览
                  </Button>
                  <Button
                    v-if="
                      editingDocId &&
                      canPublish &&
                      activeDocMeta?.status !== 'PUBLISHED'
                    "
                    data-testid="portal-doc-publish-btn"
                    html-type="button"
                    size="small"
                    @click="handlePublishDoc"
                  >
                    发布上线
                  </Button>
                  <Button
                    v-if="
                      editingDocId &&
                      canPublish &&
                      activeDocMeta?.status === 'PUBLISHED'
                    "
                    html-type="button"
                    size="small"
                    @click="handleOfflineDoc"
                  >
                    下线
                  </Button>
                  <Button
                    v-if="editingDocId && canRemove"
                    danger
                    html-type="button"
                    size="small"
                    @click="handleDeleteDoc"
                  >
                    删除
                  </Button>
                  <Button
                    v-if="canSaveCurrent"
                    data-testid="portal-doc-save-btn"
                    html-type="button"
                    :loading="saving"
                    size="small"
                    type="primary"
                    @click="handleSaveDoc"
                  >
                    保存文档
                  </Button>
                </div>
              </div>

              <!-- 元数据行 -->
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div class="flex flex-col gap-1">
                  <label class="text-foreground text-xs font-medium">
                    所属文档目录
                  </label>
                  <Select
                    v-model:value="docForm.categoryId"
                    allow-clear
                    :disabled="!canSaveCurrent"
                    :options="categoryOptions"
                    placeholder="选择归属目录"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-foreground text-xs font-medium">
                    文档 Slug
                  </label>
                  <Input
                    v-model:value="docForm.slug"
                    data-testid="portal-doc-slug-input"
                    :disabled="!canSaveCurrent"
                    placeholder="例如：quick-start"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-foreground text-xs font-medium">
                    同级排序号
                  </label>
                  <InputNumber
                    v-model:value="docForm.sort"
                    class="w-full"
                    :disabled="!canSaveCurrent"
                    :max="9999"
                    :min="0"
                  />
                </div>
              </div>

              <!-- 多语种切换与双栏编辑器 -->
              <Tabs v-model:active-key="activeLocale" size="small">
                <TabPane
                  v-for="locale in enabledLocales"
                  :key="locale"
                  :tab="locale === defaultLocale ? `${locale} (默认)` : locale"
                />
              </Tabs>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div class="flex flex-col gap-1">
                  <label class="text-foreground text-xs font-medium">
                    文档标题（{{ activeLocale }}）
                  </label>
                  <Input
                    v-model:value="currentTranslation.title"
                    data-testid="portal-doc-title-input"
                    :disabled="!canSaveCurrent"
                    placeholder="例如：5 分钟快速接入指南"
                  />
                </div>
                <div class="flex flex-col gap-1">
                  <label class="text-foreground text-xs font-medium">
                    SEO 标题（选填）
                  </label>
                  <Input
                    v-model:value="currentTranslation.seoTitle"
                    :disabled="!canSaveCurrent"
                  />
                </div>
              </div>

              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  文档摘要
                </label>
                <TextArea
                  v-model:value="currentTranslation.summary"
                  :disabled="!canSaveCurrent"
                  :rows="2"
                />
              </div>

              <PortalMarkdownEditor
                v-model="currentTranslation.contentMd"
                :disabled="!canSaveCurrent"
                folder="doc"
                :min-height="380"
                test-id="portal-doc-md-editor"
              />
            </div>
          </Spin>
        </div>
      </div>
    </div>

    <PortalCategoryManageDrawer
      v-model:open="categoryDrawerOpen"
      :can-manage="canManageDirs"
      :default-locale="defaultLocale"
      :enabled-locales="enabledLocales"
      entry-type="DOC"
      @changed="fetchDocTree"
    />

    <PortalPreviewResultModal
      v-model:open="previewModalOpen"
      :result="previewResult"
    />
  </Page>
</template>
