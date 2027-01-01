<script lang="ts" setup>
import type {
  PortalCategoryVO,
  PortalEntryAdminVO,
  PortalEntryI18nVO,
  PortalEntrySaveRequest,
  PortalGeneralEntryType,
  PortalPreviewTokenVO,
} from '../api/portal';

import { computed, reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  message,
  Select,
  Switch,
  TabPane,
  Tabs,
  TextArea,
} from 'antdv-next';

import {
  createPortalEntryApi,
  createPortalPreviewTokenApi,
  getPortalDownloadPageApi,
  getPortalEntryPageApi,
  updatePortalEntryApi,
} from '../api/portal';
import {
  flattenPortalCategoryOptions,
  PORTAL_GENERAL_ENTRY_TYPES,
  resolvePortalErrorMessage,
  validatePortalSlug,
} from '../portal-helper';
import PortalMarkdownEditor from './portal-markdown-editor.vue';
import PortalMediaUploader from './portal-media-uploader.vue';

/**
 * VBen 门户统一内容（产品/案例/新闻/公告/单页）多语种编辑抽屉：
 * 集成双栏安全 Markdown 编辑器、封面图 5MB 上传、分类型跨语种关联多选（`extra`）、
 * 本地化扩展结构（`extraI18n`）与单篇内容 `ptk_` 10 分钟只读草稿预览签发。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalEntryFormDrawer' });

const props = withDefaults(
  defineProps<{
    canPreview?: boolean;
    categories?: PortalCategoryVO[];
    defaultLocale?: string;
    enabledLocales?: string[];
    entry?: null | PortalEntryAdminVO;
    entryType: PortalGeneralEntryType;
    mode: 'create' | 'edit';
    open: boolean;
  }>(),
  {
    canPreview: false,
    categories: () => [],
    defaultLocale: 'zh-CN',
    enabledLocales: () => ['zh-CN', 'en-US'],
    entry: null,
  },
);

const emit = defineEmits<{
  preview: [token: PortalPreviewTokenVO];
  saved: [entry: PortalEntryAdminVO];
  'update:open': [value: boolean];
}>();

interface KeyValuePairDraft {
  label: string;
  value: string;
}

interface EditableEntryTranslation {
  author: string;
  clientName: string;
  contentMd: string;
  industry: string;
  localeCode: string;
  metrics: KeyValuePairDraft[];
  seoDescription: string;
  seoKeywords: string;
  seoTitle: string;
  source: string;
  specs: KeyValuePairDraft[];
  summary: string;
  tagsText: string;
  title: string;
}

const isEditMode = computed(() => props.mode === 'edit');
const saving = ref(false);
const previewing = ref(false);
const relationsLoading = ref(false);
const submitError = ref('');
const activeLocale = ref('zh-CN');

const relatedCaseOptions = ref<Array<{ label: string; value: string }>>([]);
const relatedDownloadOptions = ref<Array<{ label: string; value: string }>>([]);
const relatedProductOptions = ref<Array<{ label: string; value: string }>>([]);

const form = reactive<{
  categoryId: null | string;
  coverKey: string;
  coverUrl: string;
  isFeatured: boolean;
  isPinned: boolean;
  relatedCaseIds: string[];
  relatedDownloadIds: string[];
  relatedProductIds: string[];
  slug: string;
  sort: number;
}>({
  categoryId: null,
  coverKey: '',
  coverUrl: '',
  isFeatured: false,
  isPinned: false,
  relatedCaseIds: [],
  relatedDownloadIds: [],
  relatedProductIds: [],
  slug: '',
  sort: 10,
});

const localeDrafts = ref<EditableEntryTranslation[]>([]);

const locales = computed(() => {
  const list =
    props.enabledLocales.length > 0 ? props.enabledLocales : ['zh-CN'];
  return list.includes(props.defaultLocale)
    ? list
    : [props.defaultLocale, ...list];
});

const entryTypeMeta = computed(
  () =>
    PORTAL_GENERAL_ENTRY_TYPES.find(
      (item) => item.value === props.entryType,
    ) ?? {
      label: '产品中心',
      supportsCategory: true,
      value: 'PRODUCT' as const,
    },
);

const drawerTitle = computed(
  () => `${isEditMode.value ? '编辑' : '新增'}${entryTypeMeta.value.label}`,
);

const categoryOptions = computed(() =>
  flattenPortalCategoryOptions(props.categories, props.defaultLocale).map(
    (item) => ({
      label: item.label,
      value: item.id,
    }),
  ),
);

const activeDraft = computed<EditableEntryTranslation | undefined>(() =>
  localeDrafts.value.find((item) => item.localeCode === activeLocale.value),
);

/* ==================== 1. 草稿构造、关联拉取与详情回显 ==================== */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parsePairs(raw: unknown): KeyValuePairDraft[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => {
    const rec = asRecord(item);
    return {
      label: String(rec.label ?? rec.name ?? ''),
      value: String(rec.value ?? ''),
    };
  });
}

function createEmptyTranslation(localeCode: string): EditableEntryTranslation {
  return {
    author: '',
    clientName: '',
    contentMd: '',
    industry: '',
    localeCode,
    metrics: [],
    seoDescription: '',
    seoKeywords: '',
    seoTitle: '',
    source: '',
    specs: [],
    summary: '',
    tagsText: '',
    title: '',
  };
}

function applyTranslation(
  localeCode: string,
  tr?: PortalEntryI18nVO,
): EditableEntryTranslation {
  const draft = createEmptyTranslation(localeCode);
  if (!tr) {
    return draft;
  }
  draft.title = tr.title ?? '';
  draft.summary = tr.summary ?? '';
  draft.contentMd = tr.contentMd ?? '';
  draft.seoTitle = tr.seoTitle ?? '';
  draft.seoDescription = tr.seoDescription ?? '';
  draft.seoKeywords = tr.seoKeywords ?? '';

  const ext = asRecord(tr.extraI18n);
  draft.specs = parsePairs(ext.specs);
  draft.clientName = String(ext.clientName ?? ext.companyName ?? '');
  draft.industry = String(ext.industry ?? '');
  draft.metrics = parsePairs(ext.metrics);
  draft.source = String(ext.source ?? '');
  draft.author = String(ext.author ?? '');
  if (Array.isArray(ext.tags)) {
    draft.tagsText = ext.tags.map(String).join(', ');
  }
  return draft;
}

async function loadRelationOptions(): Promise<void> {
  if (props.entryType === 'PRODUCT') {
    relationsLoading.value = true;
    try {
      const [caseRes, downloadRes] = await Promise.allSettled([
        getPortalEntryPageApi({ current: 1, entryType: 'CASE', size: 50 }),
        getPortalDownloadPageApi({ current: 1, size: 50 }),
      ]);
      relatedCaseOptions.value =
        caseRes.status === 'fulfilled'
          ? caseRes.value.records.map((row) => ({
              label: row.defaultTitle || row.slug,
              value: row.id,
            }))
          : [];
      relatedDownloadOptions.value =
        downloadRes.status === 'fulfilled'
          ? downloadRes.value.records.map((row) => ({
              label: row.defaultTitle || row.fileName,
              value: row.id,
            }))
          : [];
    } finally {
      relationsLoading.value = false;
    }
    return;
  }

  if (props.entryType === 'CASE') {
    relationsLoading.value = true;
    try {
      const [prodRes] = await Promise.allSettled([
        getPortalEntryPageApi({ current: 1, entryType: 'PRODUCT', size: 50 }),
      ]);
      relatedProductOptions.value =
        prodRes.status === 'fulfilled'
          ? prodRes.value.records.map((row) => ({
              label: row.defaultTitle || row.slug,
              value: row.id,
            }))
          : [];
    } finally {
      relationsLoading.value = false;
    }
    return;
  }

  relatedCaseOptions.value = [];
  relatedDownloadOptions.value = [];
  relatedProductOptions.value = [];
}

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.categoryId = null;
  form.slug = '';
  form.coverKey = '';
  form.coverUrl = '';
  form.sort = 10;
  form.isFeatured = false;
  form.isPinned = false;
  form.relatedCaseIds = [];
  form.relatedDownloadIds = [];
  form.relatedProductIds = [];
  localeDrafts.value = locales.value.map((locale) =>
    createEmptyTranslation(locale),
  );
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
}

function applyEntry(entry: PortalEntryAdminVO): void {
  form.categoryId = entry.categoryId ?? null;
  form.slug = entry.slug ?? '';
  form.coverKey = entry.coverKey ?? '';
  form.coverUrl = entry.coverUrl ?? '';
  form.sort = Number(entry.sort ?? 10);
  form.isFeatured = entry.isFeatured === 1;
  form.isPinned = entry.isPinned === 1;

  const extra = asRecord(entry.extra);
  form.relatedCaseIds = Array.isArray(extra.relatedCaseIds)
    ? extra.relatedCaseIds.map(String)
    : [];
  form.relatedDownloadIds = Array.isArray(extra.relatedDownloadIds)
    ? extra.relatedDownloadIds.map(String)
    : [];
  form.relatedProductIds = Array.isArray(extra.relatedProductIds)
    ? extra.relatedProductIds.map(String)
    : [];

  const mapByLocale = new Map<string, PortalEntryI18nVO>();
  for (const tr of entry.translations) {
    mapByLocale.set(tr.localeCode, tr);
  }
  const mergedLocales = [...new Set([...locales.value, ...mapByLocale.keys()])];
  localeDrafts.value = mergedLocales.map((locale) =>
    applyTranslation(locale, mapByLocale.get(locale)),
  );
  activeLocale.value = props.defaultLocale || mergedLocales[0] || 'zh-CN';
}

/* ==================== 2. 载荷装配、提交与草稿预览 ==================== */

function buildExtraPayload(): null | Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  if (props.entryType === 'PRODUCT') {
    if (form.relatedCaseIds.length > 0) {
      extra.relatedCaseIds = [...form.relatedCaseIds];
    }
    if (form.relatedDownloadIds.length > 0) {
      extra.relatedDownloadIds = [...form.relatedDownloadIds];
    }
  } else if (props.entryType === 'CASE' && form.relatedProductIds.length > 0) {
    extra.relatedProductIds = [...form.relatedProductIds];
  }
  return Object.keys(extra).length > 0 ? extra : null;
}

function buildLocaleExtraI18n(
  draft: EditableEntryTranslation,
): null | Record<string, unknown> {
  const ext: Record<string, unknown> = {};
  if (props.entryType === 'PRODUCT') {
    const specs = draft.specs
      .filter((item) => item.label.trim() && item.value.trim())
      .map((item) => ({
        label: item.label.trim(),
        value: item.value.trim(),
      }));
    if (specs.length > 0) {
      ext.specs = specs;
    }
  } else if (props.entryType === 'CASE') {
    if (draft.clientName.trim()) {
      ext.clientName = draft.clientName.trim();
    }
    if (draft.industry.trim()) {
      ext.industry = draft.industry.trim();
    }
    const metrics = draft.metrics
      .filter((item) => item.label.trim() && item.value.trim())
      .map((item) => ({
        label: item.label.trim(),
        value: item.value.trim(),
      }));
    if (metrics.length > 0) {
      ext.metrics = metrics;
    }
  } else if (props.entryType === 'NEWS' || props.entryType === 'NOTICE') {
    if (draft.source.trim()) {
      ext.source = draft.source.trim();
    }
    if (draft.author.trim()) {
      ext.author = draft.author.trim();
    }
    const tags = draft.tagsText
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (tags.length > 0) {
      ext.tags = tags;
    }
  }
  return Object.keys(ext).length > 0 ? ext : null;
}

async function handleSubmit(): Promise<void> {
  if (saving.value) {
    return;
  }
  submitError.value = '';
  const slugErr = validatePortalSlug(form.slug);
  if (slugErr) {
    submitError.value = slugErr;
    return;
  }

  const translations: PortalEntryI18nVO[] = [];
  for (const draft of localeDrafts.value) {
    const title = draft.title.trim();
    const extraI18n = buildLocaleExtraI18n(draft);
    const hasAnyContent = Boolean(
      title || draft.summary.trim() || draft.contentMd.trim() || extraI18n,
    );
    if (!hasAnyContent) {
      continue;
    }
    if (!title) {
      submitError.value = `请补全 ${draft.localeCode} 语种的标题`;
      return;
    }
    translations.push({
      contentMd: draft.contentMd,
      extraI18n,
      localeCode: draft.localeCode,
      seoDescription: draft.seoDescription.trim() || null,
      seoKeywords: draft.seoKeywords.trim() || null,
      seoTitle: draft.seoTitle.trim() || null,
      summary: draft.summary.trim() || null,
      title,
    });
  }

  if (translations.length === 0) {
    submitError.value = `请填写默认语种（${props.defaultLocale}）标题`;
    return;
  }

  const payload: PortalEntrySaveRequest = {
    categoryId: entryTypeMeta.value.supportsCategory
      ? form.categoryId || null
      : null,
    coverKey: form.coverKey.trim() || null,
    entryType: props.entryType,
    extra: buildExtraPayload(),
    isFeatured: form.isFeatured ? 1 : 0,
    isPinned: form.isPinned ? 1 : 0,
    slug: form.slug.trim(),
    sort: form.sort,
    translations,
  };

  saving.value = true;
  try {
    const saved =
      isEditMode.value && props.entry
        ? await updatePortalEntryApi(props.entry.id, payload)
        : await createPortalEntryApi(payload);
    message.success(isEditMode.value ? '内容已更新' : '内容草稿已创建');
    emit('update:open', false);
    emit('saved', saved);
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '保存内容失败，请检查输入');
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

async function handlePreview(): Promise<void> {
  if (!props.entry?.id || previewing.value) {
    return;
  }
  previewing.value = true;
  try {
    const token = await createPortalPreviewTokenApi({
      locale: activeLocale.value,
      targetId: props.entry.id,
      targetType: 'ENTRY',
    });
    emit('preview', token);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '签发草稿预览令牌失败'));
  } finally {
    previewing.value = false;
  }
}

watch(
  () => [props.open, props.mode, props.entry?.id, props.entryType] as const,
  ([opened]) => {
    if (!opened) {
      return;
    }
    resetForm();
    if (isEditMode.value && props.entry) {
      applyEntry(props.entry);
    }
    void loadRelationOptions();
  },
  { immediate: true },
);
</script>

<template>
  <Drawer
    :open="props.open"
    :size="920"
    :title="drawerTitle"
    @close="emit('update:open', false)"
  >
    <div class="flex flex-col gap-4" data-testid="portal-entry-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="portal-entry-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <!-- 基础属性 -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="portal-entry-slug"
          >
            URL 标识 (Slug)
          </label>
          <Input
            id="portal-entry-slug"
            v-model:value="form.slug"
            allow-clear
            data-testid="portal-entry-slug-input"
            placeholder="例如：smart-erp-cloud"
          />
        </div>

        <div v-if="entryTypeMeta.supportsCategory" class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">所属分类</label>
          <Select
            v-model:value="form.categoryId"
            allow-clear
            :options="categoryOptions"
            placeholder="选择归属分类"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">排序号</label>
          <InputNumber
            v-model:value="form.sort"
            class="w-full"
            :max="9999"
            :min="0"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-6">
        <div class="flex items-center gap-2 text-xs">
          <span class="text-foreground font-medium">精选推荐</span>
          <Switch v-model:checked="form.isFeatured" size="small" />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <span class="text-foreground font-medium">列表置顶</span>
          <Switch v-model:checked="form.isPinned" size="small" />
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">封面图（选填）</span>
        <PortalMediaUploader
          v-model="form.coverKey"
          v-model:preview-url="form.coverUrl"
          folder="entry"
          test-id="portal-entry-cover-uploader"
        />
      </div>

      <!-- 跨语种关联推荐（PRODUCT / CASE 主表 extra） -->
      <div
        v-if="props.entryType === 'PRODUCT'"
        class="border-border bg-muted/20 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
      >
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            关联客户案例（跨语种共享）
          </label>
          <Select
            v-model:value="form.relatedCaseIds"
            allow-clear
            data-testid="portal-entry-related-cases"
            :loading="relationsLoading"
            mode="multiple"
            :options="relatedCaseOptions"
            placeholder="选择与该产品关联的标杆客户案例"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            关联公开资料（跨语种共享）
          </label>
          <Select
            v-model:value="form.relatedDownloadIds"
            allow-clear
            data-testid="portal-entry-related-downloads"
            :loading="relationsLoading"
            mode="multiple"
            :options="relatedDownloadOptions"
            placeholder="选择与该产品关联的公开资料下载"
          />
        </div>
      </div>

      <div
        v-else-if="props.entryType === 'CASE'"
        class="border-border bg-muted/20 flex flex-col gap-1 rounded-md border p-3"
      >
        <label class="text-foreground text-xs font-medium">
          关联产品方案（跨语种共享）
        </label>
        <Select
          v-model:value="form.relatedProductIds"
          allow-clear
          data-testid="portal-entry-related-products"
          :loading="relationsLoading"
          mode="multiple"
          :options="relatedProductOptions"
          placeholder="选择该案例采用的核心产品方案"
        />
      </div>

      <!-- 多语种正文、本地化扩展（extraI18n）与 SEO -->
      <div class="border-border rounded-md border p-3">
        <Tabs v-model:active-key="activeLocale" size="small">
          <TabPane
            v-for="draft in localeDrafts"
            :key="draft.localeCode"
            :tab="
              draft.localeCode === props.defaultLocale
                ? `${draft.localeCode} (默认)`
                : draft.localeCode
            "
          />
        </Tabs>

        <div v-if="activeDraft" class="mt-2 flex flex-col gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              内容标题（{{ activeDraft.localeCode }}）
            </label>
            <Input
              v-model:value="activeDraft.title"
              allow-clear
              data-testid="portal-entry-title-input"
              placeholder="输入面向访客展示的主标题"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">内容摘要</label>
            <TextArea
              v-model:value="activeDraft.summary"
              :rows="2"
              placeholder="用于在列表卡片与搜索结果展示的简短导语"
            />
          </div>

          <!-- PRODUCT 本地化规格参数表（extraI18n.specs） -->
          <div
            v-if="props.entryType === 'PRODUCT'"
            class="border-border bg-muted/15 flex flex-col gap-2 rounded-md border p-3"
          >
            <div class="flex items-center justify-between">
              <span class="text-foreground text-xs font-medium">
                产品规格参数表（{{ activeDraft.localeCode }}）
              </span>
              <Button
                data-testid="portal-entry-add-spec-btn"
                html-type="button"
                size="small"
                @click="activeDraft.specs.push({ label: '', value: '' })"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="lucide:plus" />
                </template>
                新增规格行
              </Button>
            </div>
            <div
              v-for="(row, idx) in activeDraft.specs"
              :key="idx"
              class="flex items-center gap-2"
            >
              <Input
                v-model:value="row.label"
                :data-testid="`portal-entry-spec-label-${idx}`"
                placeholder="参数项（如 部署方式）"
              />
              <Input
                v-model:value="row.value"
                :data-testid="`portal-entry-spec-value-${idx}`"
                placeholder="参数值（如 私有化/SaaS）"
              />
              <Button
                danger
                html-type="button"
                size="small"
                type="link"
                @click="activeDraft.specs.splice(idx, 1)"
              >
                删除
              </Button>
            </div>
          </div>

          <!-- CASE 本地化客户名、行业与量化成果指标（extraI18n.clientName / industry / metrics） -->
          <div
            v-else-if="props.entryType === 'CASE'"
            class="border-border bg-muted/15 flex flex-col gap-3 rounded-md border p-3"
          >
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  标杆客户名称（{{ activeDraft.localeCode }}）
                </label>
                <Input
                  v-model:value="activeDraft.clientName"
                  data-testid="portal-entry-client-name"
                  placeholder="例如：某头部制造集团"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  所属行业（{{ activeDraft.localeCode }}）
                </label>
                <Input
                  v-model:value="activeDraft.industry"
                  data-testid="portal-entry-industry"
                  placeholder="例如：先进制造 / 金融科技"
                />
              </div>
            </div>

            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between">
                <span class="text-foreground text-xs font-medium">
                  量化成果指标卡（{{ activeDraft.localeCode }}）
                </span>
                <Button
                  data-testid="portal-entry-add-metric-btn"
                  html-type="button"
                  size="small"
                  @click="activeDraft.metrics.push({ label: '', value: '' })"
                >
                  <template #icon>
                    <IconifyIcon class="size-3.5" icon="lucide:plus" />
                  </template>
                  新增指标卡
                </Button>
              </div>
              <div
                v-for="(row, idx) in activeDraft.metrics"
                :key="idx"
                class="flex items-center gap-2"
              >
                <Input
                  v-model:value="row.label"
                  :data-testid="`portal-entry-metric-label-${idx}`"
                  placeholder="指标名（如 交付提效）"
                />
                <Input
                  v-model:value="row.value"
                  :data-testid="`portal-entry-metric-value-${idx}`"
                  placeholder="指标值（如 +65%）"
                />
                <Button
                  danger
                  html-type="button"
                  size="small"
                  type="link"
                  @click="activeDraft.metrics.splice(idx, 1)"
                >
                  删除
                </Button>
              </div>
            </div>
          </div>

          <!-- NEWS / NOTICE 本地化来源、作者与标签（extraI18n.source / author / tags） -->
          <div
            v-else-if="
              props.entryType === 'NEWS' || props.entryType === 'NOTICE'
            "
            class="border-border bg-muted/15 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-3"
          >
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                文章来源
              </label>
              <Input
                v-model:value="activeDraft.source"
                data-testid="portal-entry-source"
                placeholder="例如：品牌中心"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">作者</label>
              <Input
                v-model:value="activeDraft.author"
                data-testid="portal-entry-author"
                placeholder="例如：技术委员会"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                标签（逗号分隔）
              </label>
              <Input
                v-model:value="activeDraft.tagsText"
                data-testid="portal-entry-tags"
                placeholder="例如：发版, 架构升级"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              Markdown 正文（双栏实时安全预览）
            </span>
            <PortalMarkdownEditor
              v-model="activeDraft.contentMd"
              folder="entry"
              :min-height="320"
              test-id="portal-entry-md-editor"
            />
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                SEO 标题
              </label>
              <Input
                v-model:value="activeDraft.seoTitle"
                placeholder="留空默认使用内容标题"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                SEO 关键词
              </label>
              <Input
                v-model:value="activeDraft.seoKeywords"
                placeholder="多个关键词用逗号分隔"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                SEO 描述
              </label>
              <Input
                v-model:value="activeDraft.seoDescription"
                placeholder="搜索引擎摘要描述"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-2">
        <div>
          <Button
            v-if="isEditMode && props.canPreview && props.entry?.id"
            data-testid="portal-entry-preview-btn"
            html-type="button"
            :loading="previewing"
            @click="handlePreview"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="lucide:eye" />
            </template>
            生成草稿预览令牌
          </Button>
        </div>
        <div class="flex items-center gap-2">
          <Button
            :disabled="saving"
            html-type="button"
            @click="emit('update:open', false)"
          >
            取消
          </Button>
          <Button
            data-testid="portal-entry-submit-btn"
            html-type="button"
            :loading="saving"
            type="primary"
            @click="handleSubmit"
          >
            {{ isEditMode ? '保存修改' : '创建草稿' }}
          </Button>
        </div>
      </div>
    </template>
  </Drawer>
</template>
