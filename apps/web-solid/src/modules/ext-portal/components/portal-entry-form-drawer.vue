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
 * 集成双栏安全 Markdown 编辑器、封面图 5MB 上传、分类型扩展字段
 * 与单篇内容 `ptk_` 10 分钟只读草稿预览签发。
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

interface EditableEntryTranslation {
  contentMd: string;
  extraI18n: Record<string, string>;
  localeCode: string;
  seoDescription: string;
  seoKeywords: string;
  seoTitle: string;
  summary: string;
  title: string;
}

const isEditMode = computed(() => props.mode === 'edit');
const saving = ref(false);
const previewing = ref(false);
const submitError = ref('');
const activeLocale = ref('zh-CN');

const form = reactive<{
  categoryId: null | string;
  coverKey: string;
  coverUrl: string;
  extra: Record<string, string>;
  isFeatured: boolean;
  isPinned: boolean;
  slug: string;
  sort: number;
  translations: Record<string, EditableEntryTranslation>;
}>({
  categoryId: null,
  coverKey: '',
  coverUrl: '',
  extra: {},
  isFeatured: false,
  isPinned: false,
  slug: '',
  sort: 10,
  translations: {},
});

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

const noticeLevelOptions = [
  { label: '常规通知 (INFO)', value: 'INFO' },
  { label: '重要提醒 (WARNING)', value: 'WARNING' },
  { label: '紧急公告 (URGENT)', value: 'URGENT' },
];

function ensureTranslation(localeCode: string): EditableEntryTranslation {
  if (!form.translations[localeCode]) {
    form.translations[localeCode] = {
      contentMd: '',
      extraI18n: {},
      localeCode,
      seoDescription: '',
      seoKeywords: '',
      seoTitle: '',
      summary: '',
      title: '',
    };
  }
  return form.translations[localeCode];
}

const currentTranslation = computed(() =>
  ensureTranslation(activeLocale.value),
);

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
  form.extra = props.entryType === 'NOTICE' ? { noticeLevel: 'INFO' } : {};
  form.translations = {};
  for (const locale of locales.value) {
    ensureTranslation(locale);
  }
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
  form.extra = {};
  if (entry.extra) {
    for (const [key, val] of Object.entries(entry.extra)) {
      form.extra[key] = Array.isArray(val) ? val.join(',') : String(val ?? '');
    }
  }
  form.translations = {};
  for (const locale of locales.value) {
    const matched = entry.translations.find(
      (item) => item.localeCode === locale,
    );
    const extraI18n: Record<string, string> = {};
    if (matched?.extraI18n) {
      for (const [key, val] of Object.entries(matched.extraI18n)) {
        extraI18n[key] = Array.isArray(val)
          ? val.join('\n')
          : String(val ?? '');
      }
    }
    form.translations[locale] = {
      contentMd: matched?.contentMd ?? '',
      extraI18n,
      localeCode: locale,
      seoDescription: matched?.seoDescription ?? '',
      seoKeywords: matched?.seoKeywords ?? '',
      seoTitle: matched?.seoTitle ?? '',
      summary: matched?.summary ?? '',
      title: matched?.title ?? '',
    };
  }
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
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
  const defaultTr = ensureTranslation(props.defaultLocale);
  if (!defaultTr.title.trim()) {
    submitError.value = `请填写默认语种（${props.defaultLocale}）标题`;
    return;
  }

  const extraPayload: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(form.extra)) {
    const trimmed = val?.trim();
    if (!trimmed) {
      continue;
    }
    extraPayload[key] =
      key === 'relatedDocIds' || key === 'relatedDownloadIds'
        ? trimmed
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
        : trimmed;
  }

  const translations: PortalEntryI18nVO[] = locales.value
    .map((locale) => {
      const tr = ensureTranslation(locale);
      const extraI18n: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(tr.extraI18n)) {
        const trimmed = val?.trim();
        if (!trimmed) {
          continue;
        }
        extraI18n[key] =
          key === 'highlights'
            ? trimmed
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean)
            : trimmed;
      }
      return {
        contentMd: tr.contentMd,
        extraI18n: Object.keys(extraI18n).length > 0 ? extraI18n : null,
        localeCode: locale,
        seoDescription: tr.seoDescription.trim() || null,
        seoKeywords: tr.seoKeywords.trim() || null,
        seoTitle: tr.seoTitle.trim() || null,
        summary: tr.summary.trim() || null,
        title: tr.title.trim(),
      };
    })
    .filter((item) => item.localeCode === props.defaultLocale || item.title);

  const payload: PortalEntrySaveRequest = {
    categoryId: entryTypeMeta.value.supportsCategory
      ? form.categoryId || null
      : null,
    coverKey: form.coverKey.trim() || null,
    entryType: props.entryType,
    extra: Object.keys(extraPayload).length > 0 ? extraPayload : null,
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

      <!-- 类型专属跨语种扩展属性 -->
      <div
        v-if="props.entryType === 'PRODUCT'"
        class="border-border bg-muted/20 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
      >
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            关联帮助文档 ID（逗号分隔）
          </label>
          <Input
            v-model:value="form.extra.relatedDocIds"
            placeholder="可选，如 7001,7002"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">
            关联资料下载 ID（逗号分隔）
          </label>
          <Input
            v-model:value="form.extra.relatedDownloadIds"
            placeholder="可选，如 8001,8002"
          />
        </div>
      </div>

      <div
        v-else-if="props.entryType === 'CASE'"
        class="border-border bg-muted/20 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2"
      >
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">客户名称</label>
          <Input
            v-model:value="form.extra.customerName"
            placeholder="例如：某大型制造集团"
          />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">所属行业</label>
          <Input
            v-model:value="form.extra.industry"
            placeholder="例如：智能制造 / 金融科技"
          />
        </div>
      </div>

      <div
        v-else-if="props.entryType === 'NOTICE'"
        class="border-border bg-muted/20 flex flex-col gap-1 rounded-md border p-3"
      >
        <label class="text-foreground text-xs font-medium">公告级别</label>
        <Select
          v-model:value="form.extra.noticeLevel"
          class="max-w-xs"
          :options="noticeLevelOptions"
        />
      </div>

      <!-- 多语种正文与 SEO -->
      <div class="border-border rounded-md border p-3">
        <Tabs v-model:active-key="activeLocale" size="small">
          <TabPane
            v-for="locale in locales"
            :key="locale"
            :tab="locale === props.defaultLocale ? `${locale} (默认)` : locale"
          />
        </Tabs>

        <div class="mt-2 flex flex-col gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              内容标题（{{ activeLocale }}）
            </label>
            <Input
              v-model:value="currentTranslation.title"
              allow-clear
              data-testid="portal-entry-title-input"
              placeholder="输入面向访客展示的主标题"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">内容摘要</label>
            <TextArea
              v-model:value="currentTranslation.summary"
              :rows="2"
              placeholder="用于在列表卡片与搜索结果展示的简短导语"
            />
          </div>

          <div
            v-if="props.entryType === 'PRODUCT'"
            class="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                核心卖点（每行一条）
              </label>
              <TextArea
                v-model:value="currentTranslation.extraI18n.highlights"
                :rows="3"
                placeholder="多租户数据隔离&#10;支持私有化部署"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                定价 / 交付说明
              </label>
              <TextArea
                v-model:value="currentTranslation.extraI18n.pricingHint"
                :rows="3"
                placeholder="按企业节点订阅，支持源码级买断"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              Markdown 正文（双栏实时安全预览）
            </span>
            <PortalMarkdownEditor
              v-model="currentTranslation.contentMd"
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
                v-model:value="currentTranslation.seoTitle"
                placeholder="留空默认使用内容标题"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                SEO 关键词
              </label>
              <Input
                v-model:value="currentTranslation.seoKeywords"
                placeholder="多个关键词用逗号分隔"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                SEO 描述
              </label>
              <Input
                v-model:value="currentTranslation.seoDescription"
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
