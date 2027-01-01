<script lang="ts" setup>
import type {
  PortalBlockAdminVO,
  PortalBlockI18nVO,
  PortalBlockSaveRequest,
  PortalBlockType,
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
  createPortalBlockApi,
  getPortalEntryPageApi,
  updatePortalBlockApi,
} from '../api/portal';
import {
  PORTAL_BLOCK_TYPE_LIST,
  resolvePortalBlockTypeMeta,
  resolvePortalErrorMessage,
  validatePortalBlockPayload,
} from '../portal-helper';
import PortalMediaUploader from './portal-media-uploader.vue';

/**
 * VBen 门户 10 类受控首页结构化区块新增/编辑抽屉：
 * 严禁自由 HTML/CSS 注入，1:1 对齐后端 `PortalBlockSchemaValidator` 强类型契约：
 * - 跨语种 `config`：`hero`/`cta_banner` 承载 `backgroundImageKey`、三类橱窗承载 `mode`/`limit`/`itemIds`、`stats`/`features` 承载 `columns`；
 * - 单语种 `content`：全部 CTA 统一 `{ label, href }`（空可选 CTA 提交前自动剔除）、列表型区块强类型数组与预览图回显隔离持久化。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalBlockFormDrawer' });

const props = withDefaults(
  defineProps<{
    block?: null | PortalBlockAdminVO;
    defaultLocale?: string;
    enabledLocales?: string[];
    mode: 'create' | 'edit';
    open: boolean;
  }>(),
  {
    block: null,
    defaultLocale: 'zh-CN',
    enabledLocales: () => ['zh-CN', 'en-US'],
  },
);

const emit = defineEmits<{
  saved: [block: PortalBlockAdminVO];
  'update:open': [value: boolean];
}>();

interface CtaDraft {
  href: string;
  label: string;
}

interface StatItemDraft {
  description: string;
  label: string;
  suffix: string;
  value: string;
}

interface FeatureItemDraft {
  description: string;
  href: string;
  icon: string;
  title: string;
}

interface LogoItemDraft {
  logoKey: string;
  logoPreviewUrl: string;
  name: string;
  url: string;
}

interface TestimonialItemDraft {
  author: string;
  company: string;
  quote: string;
  role: string;
}

interface FaqItemDraft {
  answer: string;
  question: string;
}

interface LocaleBlockDraft {
  badge: string;
  description: string;
  faqItems: FaqItemDraft[];
  featureItems: FeatureItemDraft[];
  localeCode: string;
  logoItems: LogoItemDraft[];
  moreCta: CtaDraft;
  primaryCta: CtaDraft;
  secondaryCta: CtaDraft;
  statsItems: StatItemDraft[];
  subtitle: string;
  testimonialItems: TestimonialItemDraft[];
  title: string;
}

const BLOCK_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,63}$/;

const isEditMode = computed(() => props.mode === 'edit');
const drawerTitle = computed(() =>
  isEditMode.value ? '编辑首页结构化区块' : '新增首页结构化区块',
);

const saving = ref(false);
const submitError = ref('');
const activeLocale = ref('zh-CN');
const entryLoading = ref(false);
const entryOptions = ref<Array<{ label: string; value: string }>>([]);

const form = reactive<{
  backgroundImageKey: string;
  backgroundImageUrl: string;
  blockCode: string;
  blockType: PortalBlockType;
  columns: number;
  enabled: boolean;
  pageKey: string;
  showcaseItemIds: string[];
  showcaseLimit: number;
  showcaseMode: 'AUTO' | 'MANUAL';
  sort: number;
}>({
  backgroundImageKey: '',
  backgroundImageUrl: '',
  blockCode: '',
  blockType: 'hero',
  columns: 3,
  enabled: true,
  pageKey: 'HOME',
  showcaseItemIds: [],
  showcaseLimit: 6,
  showcaseMode: 'AUTO',
  sort: 10,
});

const localeDrafts = ref<LocaleBlockDraft[]>([]);

const locales = computed(() => {
  const list =
    props.enabledLocales && props.enabledLocales.length > 0
      ? props.enabledLocales
      : ['zh-CN'];
  return list.includes(props.defaultLocale)
    ? list
    : [props.defaultLocale, ...list];
});

const currentBlockMeta = computed(() =>
  resolvePortalBlockTypeMeta(form.blockType),
);

const isShowcaseType = computed(
  () =>
    form.blockType === 'products_showcase' ||
    form.blockType === 'cases_showcase' ||
    form.blockType === 'news_showcase',
);

const isListBlockType = computed(
  () =>
    form.blockType === 'stats' ||
    form.blockType === 'features' ||
    form.blockType === 'logo_wall' ||
    form.blockType === 'testimonials' ||
    form.blockType === 'faq',
);

const activeDraft = computed<LocaleBlockDraft | undefined>(() =>
  localeDrafts.value.find((item) => item.localeCode === activeLocale.value),
);

const blockTypeSelectOptions = PORTAL_BLOCK_TYPE_LIST.map((item) => ({
  label: item.label,
  value: item.type,
}));

const showcaseModeOptions = [
  { label: '自动拉取精选/最新 (AUTO)', value: 'AUTO' },
  { label: '手动精选条目 (MANUAL)', value: 'MANUAL' },
];

const currentListLength = computed(() => {
  const draft = activeDraft.value;
  if (!draft) {
    return 0;
  }
  switch (form.blockType) {
    case 'faq': {
      return draft.faqItems.length;
    }
    case 'features': {
      return draft.featureItems.length;
    }
    case 'logo_wall': {
      return draft.logoItems.length;
    }
    case 'stats': {
      return draft.statsItems.length;
    }
    case 'testimonials': {
      return draft.testimonialItems.length;
    }
    default: {
      return 0;
    }
  }
});

/* ==================== 1. 草稿构造与详情回显 ==================== */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseCta(raw: unknown): CtaDraft {
  const rec = asRecord(raw);
  return {
    href: String(rec.href ?? ''),
    label: String(rec.label ?? ''),
  };
}

function createEmptyLocaleDraft(localeCode: string): LocaleBlockDraft {
  return {
    badge: '',
    description: '',
    faqItems: [{ answer: '', question: '' }],
    featureItems: [{ description: '', href: '', icon: '', title: '' }],
    localeCode,
    logoItems: [{ logoKey: '', logoPreviewUrl: '', name: '', url: '' }],
    moreCta: { href: '', label: '' },
    primaryCta: { href: '', label: '' },
    secondaryCta: { href: '', label: '' },
    statsItems: [{ description: '', label: '', suffix: '', value: '' }],
    subtitle: '',
    testimonialItems: [{ author: '', company: '', quote: '', role: '' }],
    title: '',
  };
}

function applyTranslationToDraft(
  localeCode: string,
  tr?: PortalBlockI18nVO,
): LocaleBlockDraft {
  const draft = createEmptyLocaleDraft(localeCode);
  if (!tr) {
    return draft;
  }
  draft.title = tr.title ?? '';
  draft.subtitle = tr.subtitle ?? '';
  const content = asRecord(tr.content);
  draft.badge = String(content.badge ?? '');
  draft.description = String(content.description ?? '');
  draft.primaryCta = parseCta(content.primaryCta);
  draft.secondaryCta = parseCta(content.secondaryCta);
  draft.moreCta = parseCta(content.moreCta);

  const rawItems = Array.isArray(content.items) ? content.items : [];
  if (rawItems.length > 0) {
    switch (form.blockType) {
      case 'faq': {
        draft.faqItems = rawItems.map((item) => {
          const rec = asRecord(item);
          return {
            answer: String(rec.answer ?? ''),
            question: String(rec.question ?? ''),
          };
        });
        break;
      }
      case 'features': {
        draft.featureItems = rawItems.map((item) => {
          const rec = asRecord(item);
          return {
            description: String(rec.description ?? ''),
            href: String(rec.href ?? ''),
            icon: String(rec.icon ?? ''),
            title: String(rec.title ?? ''),
          };
        });
        break;
      }
      case 'logo_wall': {
        draft.logoItems = rawItems.map((item) => {
          const rec = asRecord(item);
          return {
            logoKey: String(rec.logoKey ?? ''),
            logoPreviewUrl: String(rec.logoUrl ?? ''),
            name: String(rec.name ?? ''),
            url: String(rec.url ?? ''),
          };
        });
        break;
      }
      case 'stats': {
        draft.statsItems = rawItems.map((item) => {
          const rec = asRecord(item);
          return {
            description: String(rec.description ?? ''),
            label: String(rec.label ?? ''),
            suffix: String(rec.suffix ?? ''),
            value: String(rec.value ?? ''),
          };
        });
        break;
      }
      case 'testimonials': {
        draft.testimonialItems = rawItems.map((item) => {
          const rec = asRecord(item);
          return {
            author: String(rec.author ?? ''),
            company: String(rec.company ?? ''),
            quote: String(rec.quote ?? ''),
            role: String(rec.role ?? ''),
          };
        });
        break;
      }
      default: {
        break;
      }
    }
  }
  return draft;
}

function addBlockArrayItem(): void {
  const draft = activeDraft.value;
  if (!draft) {
    return;
  }
  const maxItems = currentBlockMeta.value.maxItems;
  if (maxItems && currentListLength.value >= maxItems) {
    message.warning(`该区块最多允许配置 ${maxItems} 项`);
    return;
  }
  switch (form.blockType) {
    case 'faq': {
      draft.faqItems.push({ answer: '', question: '' });
      break;
    }
    case 'features': {
      draft.featureItems.push({
        description: '',
        href: '',
        icon: '',
        title: '',
      });
      break;
    }
    case 'logo_wall': {
      draft.logoItems.push({
        logoKey: '',
        logoPreviewUrl: '',
        name: '',
        url: '',
      });
      break;
    }
    case 'stats': {
      draft.statsItems.push({
        description: '',
        label: '',
        suffix: '',
        value: '',
      });
      break;
    }
    case 'testimonials': {
      draft.testimonialItems.push({
        author: '',
        company: '',
        quote: '',
        role: '',
      });
      break;
    }
    default: {
      break;
    }
  }
}

function removeBlockArrayItem(index: number): void {
  const draft = activeDraft.value;
  if (!draft) {
    return;
  }
  switch (form.blockType) {
    case 'faq': {
      draft.faqItems.splice(index, 1);
      break;
    }
    case 'features': {
      draft.featureItems.splice(index, 1);
      break;
    }
    case 'logo_wall': {
      draft.logoItems.splice(index, 1);
      break;
    }
    case 'stats': {
      draft.statsItems.splice(index, 1);
      break;
    }
    case 'testimonials': {
      draft.testimonialItems.splice(index, 1);
      break;
    }
    default: {
      break;
    }
  }
}

function resolveShowcaseEntryType(blockType: PortalBlockType): string {
  if (blockType === 'products_showcase') {
    return 'PRODUCT';
  }
  if (blockType === 'cases_showcase') {
    return 'CASE';
  }
  return 'NEWS';
}

async function loadShowcaseEntries(): Promise<void> {
  if (!isShowcaseType.value) {
    entryOptions.value = [];
    return;
  }
  const entryType = resolveShowcaseEntryType(form.blockType);
  entryLoading.value = true;
  try {
    const page = await getPortalEntryPageApi({
      current: 1,
      entryType,
      size: 50,
      status: 'PUBLISHED',
    });
    entryOptions.value = page.records.map((item) => ({
      label: item.defaultTitle
        ? `${item.defaultTitle} (${item.slug})`
        : item.slug,
      value: item.id,
    }));
  } catch {
    entryOptions.value = [];
  } finally {
    entryLoading.value = false;
  }
}

function handleBlockTypeChange(nextType: unknown): void {
  if (typeof nextType !== 'string') {
    return;
  }
  form.blockType = nextType as PortalBlockType;
  form.backgroundImageKey = '';
  form.backgroundImageUrl = '';
  form.showcaseMode = 'AUTO';
  form.showcaseLimit = 6;
  form.showcaseItemIds = [];
  form.columns = 3;
  localeDrafts.value = locales.value.map((locale) => {
    const prev = localeDrafts.value.find((item) => item.localeCode === locale);
    const next = createEmptyLocaleDraft(locale);
    next.title = prev?.title ?? '';
    next.subtitle = prev?.subtitle ?? '';
    return next;
  });
  void loadShowcaseEntries();
}

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.blockType = 'hero';
  form.blockCode = '';
  form.pageKey = 'HOME';
  form.sort = 10;
  form.enabled = true;
  form.backgroundImageKey = '';
  form.backgroundImageUrl = '';
  form.showcaseMode = 'AUTO';
  form.showcaseLimit = 6;
  form.showcaseItemIds = [];
  form.columns = 3;
  localeDrafts.value = locales.value.map((locale) =>
    createEmptyLocaleDraft(locale),
  );
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
  entryOptions.value = [];
}

function applyBlock(block: PortalBlockAdminVO): void {
  form.blockType = (block.blockType as PortalBlockType) || 'hero';
  form.blockCode = block.blockCode || '';
  form.pageKey = block.pageKey || 'HOME';
  form.sort = Number(block.sort ?? 10);
  form.enabled = block.enabled === 1;

  const cfg = asRecord(block.config);
  form.backgroundImageKey = String(cfg.backgroundImageKey ?? '');
  form.backgroundImageUrl = String(cfg.backgroundImageUrl ?? '');
  form.showcaseMode =
    String(cfg.mode ?? 'AUTO').toUpperCase() === 'MANUAL' ? 'MANUAL' : 'AUTO';
  form.showcaseLimit = Number(cfg.limit ?? 6) || 6;
  form.showcaseItemIds = Array.isArray(cfg.itemIds)
    ? cfg.itemIds.map(String)
    : [];
  form.columns = Number(cfg.columns ?? 3) || 3;

  const mapByLocale = new Map<string, PortalBlockI18nVO>();
  for (const tr of block.translations) {
    mapByLocale.set(tr.localeCode, tr);
  }
  const mergedLocales = [...new Set([...locales.value, ...mapByLocale.keys()])];
  localeDrafts.value = mergedLocales.map((locale) =>
    applyTranslationToDraft(locale, mapByLocale.get(locale)),
  );
  activeLocale.value = props.defaultLocale || mergedLocales[0] || 'zh-CN';
  if (isShowcaseType.value) {
    void loadShowcaseEntries();
  }
}

/* ==================== 2. 载荷装配与提交 ==================== */

function buildConfigPayload(): Record<string, unknown> {
  const cfg: Record<string, unknown> = {};
  if (form.blockType === 'hero' || form.blockType === 'cta_banner') {
    if (form.backgroundImageKey.trim()) {
      cfg.backgroundImageKey = form.backgroundImageKey.trim();
    }
  } else if (isShowcaseType.value) {
    cfg.mode = form.showcaseMode;
    cfg.limit = form.showcaseLimit;
    if (form.showcaseMode === 'MANUAL') {
      cfg.itemIds = [...form.showcaseItemIds];
    }
  } else if (form.blockType === 'features' || form.blockType === 'stats') {
    cfg.columns = form.columns;
  }
  return cfg;
}

function buildCtaOrUndefined(
  cta: CtaDraft,
): undefined | { href: string; label: string } {
  const label = cta.label.trim();
  const href = cta.href.trim();
  if (!label && !href) {
    return undefined;
  }
  return { href, label };
}

function buildTranslationsPayload(): PortalBlockI18nVO[] {
  const result: PortalBlockI18nVO[] = [];
  for (const draft of localeDrafts.value) {
    const isDefault = draft.localeCode === props.defaultLocale;
    const content: Record<string, unknown> = {};

    if (form.blockType === 'hero' || form.blockType === 'cta_banner') {
      if (form.blockType === 'hero' && draft.badge.trim()) {
        content.badge = draft.badge.trim();
      }
      if (draft.description.trim()) {
        content.description = draft.description.trim();
      }
      const primary = buildCtaOrUndefined(draft.primaryCta);
      const secondary = buildCtaOrUndefined(draft.secondaryCta);
      if (primary) {
        content.primaryCta = primary;
      }
      if (secondary) {
        content.secondaryCta = secondary;
      }
    } else if (isShowcaseType.value) {
      const more = buildCtaOrUndefined(draft.moreCta);
      if (more) {
        content.moreCta = more;
      }
    } else if (form.blockType === 'stats') {
      const items = draft.statsItems
        .filter(
          (item) =>
            item.label.trim() ||
            item.value.trim() ||
            item.suffix.trim() ||
            item.description.trim(),
        )
        .map((item) => ({
          ...(item.description.trim()
            ? { description: item.description.trim() }
            : {}),
          label: item.label.trim(),
          ...(item.suffix.trim() ? { suffix: item.suffix.trim() } : {}),
          value: item.value.trim(),
        }));
      if (items.length > 0 || isDefault) {
        content.items = items;
      }
    } else if (form.blockType === 'features') {
      const items = draft.featureItems
        .filter(
          (item) =>
            item.title.trim() ||
            item.description.trim() ||
            item.icon.trim() ||
            item.href.trim(),
        )
        .map((item) => ({
          ...(item.description.trim()
            ? { description: item.description.trim() }
            : {}),
          ...(item.href.trim() ? { href: item.href.trim() } : {}),
          ...(item.icon.trim() ? { icon: item.icon.trim() } : {}),
          title: item.title.trim(),
        }));
      if (items.length > 0 || isDefault) {
        content.items = items;
      }
    } else if (form.blockType === 'logo_wall') {
      const items = draft.logoItems
        .filter(
          (item) => item.name.trim() || item.logoKey.trim() || item.url.trim(),
        )
        .map((item) => ({
          ...(item.logoKey.trim() ? { logoKey: item.logoKey.trim() } : {}),
          name: item.name.trim(),
          ...(item.url.trim() ? { url: item.url.trim() } : {}),
        }));
      if (items.length > 0 || isDefault) {
        content.items = items;
      }
    } else if (form.blockType === 'testimonials') {
      const items = draft.testimonialItems
        .filter(
          (item) =>
            item.quote.trim() ||
            item.author.trim() ||
            item.role.trim() ||
            item.company.trim(),
        )
        .map((item) => ({
          author: item.author.trim(),
          ...(item.company.trim() ? { company: item.company.trim() } : {}),
          quote: item.quote.trim(),
          ...(item.role.trim() ? { role: item.role.trim() } : {}),
        }));
      if (items.length > 0 || isDefault) {
        content.items = items;
      }
    } else if (form.blockType === 'faq') {
      const items = draft.faqItems
        .filter((item) => item.question.trim() || item.answer.trim())
        .map((item) => ({
          answer: item.answer.trim(),
          question: item.question.trim(),
        }));
      if (items.length > 0 || isDefault) {
        content.items = items;
      }
    }

    const hasAnyLocaleContent = Boolean(
      draft.title.trim() ||
      draft.subtitle.trim() ||
      Object.keys(content).length > 0,
    );
    if (!isDefault && !hasAnyLocaleContent) {
      continue;
    }

    result.push({
      content,
      localeCode: draft.localeCode,
      subtitle: draft.subtitle.trim() || null,
      title: draft.title.trim() || null,
    });
  }
  return result;
}

async function handleSubmit(): Promise<void> {
  if (saving.value) {
    return;
  }
  submitError.value = '';
  const blockCode = form.blockCode.trim();
  if (!blockCode) {
    submitError.value = '请输入区块编码（如 home-hero-main）';
    return;
  }
  if (!BLOCK_CODE_PATTERN.test(blockCode)) {
    submitError.value =
      '区块编码仅支持小写字母、数字、下划线或连字符（2~64 位）';
    return;
  }

  const config = buildConfigPayload();
  const translations = buildTranslationsPayload();
  const schemaErr = validatePortalBlockPayload(
    form.blockType,
    config,
    translations,
  );
  if (schemaErr) {
    submitError.value = schemaErr;
    return;
  }

  const payload: PortalBlockSaveRequest = {
    blockCode,
    blockType: form.blockType,
    config,
    enabled: form.enabled ? 1 : 0,
    pageKey: form.pageKey || 'HOME',
    sort: form.sort,
    translations,
  };

  saving.value = true;
  try {
    const saved =
      isEditMode.value && props.block
        ? await updatePortalBlockApi(props.block.id, payload)
        : await createPortalBlockApi(payload);
    message.success(
      isEditMode.value ? '已更新首页区块配置' : '已新增首页区块草稿',
    );
    emit('update:open', false);
    emit('saved', saved);
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(
      error,
      '保存首页区块失败，请检查配置项',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  emit('update:open', false);
}

watch(
  () => [props.open, props.mode, props.block?.id] as const,
  ([opened]) => {
    if (!opened) {
      return;
    }
    resetForm();
    if (isEditMode.value && props.block) {
      applyBlock(props.block);
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer
    :open="props.open"
    :size="760"
    :title="drawerTitle"
    @close="handleClose"
  >
    <div class="flex flex-col gap-4" data-testid="portal-block-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="portal-block-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <!-- 基础属性 -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="portal-block-type"
          >
            受控区块类型
          </label>
          <Select
            id="portal-block-type"
            data-testid="portal-block-type-select"
            :disabled="isEditMode"
            :options="blockTypeSelectOptions"
            :value="form.blockType"
            @change="handleBlockTypeChange"
          />
          <span class="text-muted-foreground text-xs">
            {{ currentBlockMeta.description }}
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="portal-block-code"
          >
            区块唯一编码
          </label>
          <Input
            id="portal-block-code"
            v-model:value="form.blockCode"
            allow-clear
            data-testid="portal-block-code-input"
            :maxlength="64"
            placeholder="例如：home-hero-main"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="portal-block-sort"
          >
            展示排序号（升序）
          </label>
          <InputNumber
            id="portal-block-sort"
            v-model:value="form.sort"
            class="w-full"
            :max="9999"
            :min="0"
          />
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">启用状态</span>
          <div class="flex h-8 items-center">
            <Switch
              v-model:checked="form.enabled"
              checked-children="启用"
              un-checked-children="停用"
            />
          </div>
        </div>
      </div>

      <!-- hero / cta_banner 跨语种背景主图（config.backgroundImageKey） -->
      <div
        v-if="form.blockType === 'hero' || form.blockType === 'cta_banner'"
        class="border-border bg-muted/25 flex flex-col gap-2 rounded-md border p-3"
      >
        <span class="text-foreground text-xs font-semibold">
          背景主图（跨语种共享，持久化 objectKey）
        </span>
        <PortalMediaUploader
          v-model="form.backgroundImageKey"
          v-model:preview-url="form.backgroundImageUrl"
          alt="区块背景图"
          folder="block"
          test-id="portal-block-bg-uploader"
        />
      </div>

      <!-- Showcase 跨语种选品配置（config.mode / config.limit / config.itemIds） -->
      <div
        v-if="isShowcaseType"
        class="border-border bg-muted/25 flex flex-col gap-3 rounded-md border p-3"
      >
        <div class="text-foreground text-xs font-semibold">
          数据来源与展示条数配置（跨语种共享）
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              内容拉取模式
            </span>
            <Select
              v-model:value="form.showcaseMode"
              data-testid="portal-block-showcase-mode"
              :options="showcaseModeOptions"
            />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              最多展示条数（1 ~ {{ currentBlockMeta.maxItems || 24 }}）
            </span>
            <InputNumber
              v-model:value="form.showcaseLimit"
              class="w-full"
              data-testid="portal-block-showcase-limit"
              :max="currentBlockMeta.maxItems || 24"
              :min="1"
            />
          </div>
        </div>
        <div v-if="form.showcaseMode === 'MANUAL'" class="flex flex-col gap-1">
          <span class="text-foreground text-xs font-medium">
            手选已发布条目（多选）
          </span>
          <Select
            v-model:value="form.showcaseItemIds"
            allow-clear
            data-testid="portal-block-showcase-items"
            :loading="entryLoading"
            mode="multiple"
            :options="entryOptions"
            placeholder="选择要置入首页橱窗的已发布条目"
          />
        </div>
      </div>

      <!-- features / stats 桌面网格列数（config.columns） -->
      <div
        v-if="form.blockType === 'features' || form.blockType === 'stats'"
        class="border-border bg-muted/25 flex items-center justify-between gap-3 rounded-md border p-3"
      >
        <span class="text-foreground text-xs font-semibold">
          桌面网格列数（跨语种共享，2 ~ 6 列）
        </span>
        <InputNumber
          v-model:value="form.columns"
          class="w-28"
          data-testid="portal-block-columns"
          :max="6"
          :min="2"
        />
      </div>

      <!-- 多语种受控内容表单 -->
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
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                区块主标题
              </label>
              <Input
                v-model:value="activeDraft.title"
                allow-clear
                data-testid="portal-block-title-input"
                placeholder="例如：面向企业的下一代云原生平台"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                区块副标题
              </label>
              <Input
                v-model:value="activeDraft.subtitle"
                allow-clear
                placeholder="例如：安全可控、多租户隔离、开箱即用"
              />
            </div>
          </div>

          <!-- hero / cta_banner 结构化字段 -->
          <template
            v-if="form.blockType === 'hero' || form.blockType === 'cta_banner'"
          >
            <div v-if="form.blockType === 'hero'" class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                顶部徽标文案（选填）
              </label>
              <Input
                v-model:value="activeDraft.badge"
                placeholder="例如：全新 2.0 架构发布"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                描述文案（选填）
              </label>
              <TextArea
                v-model:value="activeDraft.description"
                :rows="2"
                placeholder="补充展示在标题下方的引导文案"
              />
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  主行动按钮文案
                  <span
                    v-if="form.blockType === 'cta_banner'"
                    class="text-destructive"
                  >
                    *
                  </span>
                </label>
                <Input
                  v-model:value="activeDraft.primaryCta.label"
                  data-testid="portal-block-primary-cta-label"
                  placeholder="例如：立即预约演示"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  主行动按钮链接 (href)
                  <span
                    v-if="form.blockType === 'cta_banner'"
                    class="text-destructive"
                  >
                    *
                  </span>
                </label>
                <Input
                  v-model:value="activeDraft.primaryCta.href"
                  data-testid="portal-block-primary-cta-href"
                  placeholder="/contact 或 https://..."
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  次行动按钮文案（选填）
                </label>
                <Input
                  v-model:value="activeDraft.secondaryCta.label"
                  data-testid="portal-block-secondary-cta-label"
                  placeholder="例如：查看技术文档"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  次行动按钮链接 (href，选填)
                </label>
                <Input
                  v-model:value="activeDraft.secondaryCta.href"
                  data-testid="portal-block-secondary-cta-href"
                  placeholder="/docs"
                />
              </div>
            </div>
          </template>

          <!-- showcase 区块更多链接（content.moreCta: { label, href }） -->
          <template v-else-if="isShowcaseType">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  查看更多按钮文案（选填）
                </label>
                <Input
                  v-model:value="activeDraft.moreCta.label"
                  data-testid="portal-block-more-cta-label"
                  placeholder="例如：查看全部方案"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  查看更多链接 (href，选填)
                </label>
                <Input
                  v-model:value="activeDraft.moreCta.href"
                  data-testid="portal-block-more-cta-href"
                  placeholder="例如：/products"
                />
              </div>
            </div>
          </template>

          <!-- 列表型区块：stats / features / logo_wall / testimonials / faq -->
          <template v-else-if="isListBlockType">
            <div class="flex items-center justify-between">
              <span class="text-foreground text-xs font-medium">
                结构化条目列表（当前 {{ currentListLength }} / 上限
                {{ currentBlockMeta.maxItems || 12 }}）
              </span>
              <Button
                data-testid="portal-block-add-item-btn"
                html-type="button"
                size="small"
                @click="addBlockArrayItem"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="lucide:plus" />
                </template>
                新增一条
              </Button>
            </div>

            <!-- stats 指标卡 -->
            <div v-if="form.blockType === 'stats'" class="flex flex-col gap-2">
              <div
                v-for="(item, idx) in activeDraft.statsItems"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    指标 #{{ idx + 1 }}
                  </span>
                  <Button
                    danger
                    html-type="button"
                    size="small"
                    type="link"
                    @click="removeBlockArrayItem(idx)"
                  >
                    删除
                  </Button>
                </div>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input v-model:value="item.label" placeholder="指标名称*" />
                  <Input
                    v-model:value="item.value"
                    placeholder="核心数值*（如 99.99）"
                  />
                  <Input
                    v-model:value="item.suffix"
                    placeholder="后缀（如 % / +）"
                  />
                </div>
                <Input
                  v-model:value="item.description"
                  placeholder="补充说明（选填）"
                />
              </div>
            </div>

            <!-- features 特性卡 -->
            <div
              v-else-if="form.blockType === 'features'"
              class="flex flex-col gap-2"
            >
              <div
                v-for="(item, idx) in activeDraft.featureItems"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    特性 #{{ idx + 1 }}
                  </span>
                  <Button
                    danger
                    html-type="button"
                    size="small"
                    type="link"
                    @click="removeBlockArrayItem(idx)"
                  >
                    删除
                  </Button>
                </div>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input v-model:value="item.title" placeholder="特性标题*" />
                  <Input
                    v-model:value="item.icon"
                    placeholder="图标标识（如 lucide:shield）"
                  />
                  <Input
                    v-model:value="item.href"
                    placeholder="跳转链接 href（选填）"
                  />
                </div>
                <TextArea
                  v-model:value="item.description"
                  :rows="2"
                  placeholder="特性详细说明"
                />
              </div>
            </div>

            <!-- logo_wall 客户 Logo 墙 -->
            <div
              v-else-if="form.blockType === 'logo_wall'"
              class="flex flex-col gap-2"
            >
              <div
                v-for="(item, idx) in activeDraft.logoItems"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    合作客户 #{{ idx + 1 }}
                  </span>
                  <Button
                    danger
                    html-type="button"
                    size="small"
                    type="link"
                    @click="removeBlockArrayItem(idx)"
                  >
                    删除
                  </Button>
                </div>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input
                    v-model:value="item.name"
                    placeholder="客户 / 伙伴名称"
                  />
                  <Input
                    v-model:value="item.url"
                    placeholder="官网链接（选填）"
                  />
                </div>
                <PortalMediaUploader
                  v-model="item.logoKey"
                  v-model:preview-url="item.logoPreviewUrl"
                  alt="客户 Logo"
                  compact
                  folder="block"
                  :test-id="`portal-block-logo-${idx}`"
                />
              </div>
            </div>

            <!-- testimonials 客户证言 -->
            <div
              v-else-if="form.blockType === 'testimonials'"
              class="flex flex-col gap-2"
            >
              <div
                v-for="(item, idx) in activeDraft.testimonialItems"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    客户证言 #{{ idx + 1 }}
                  </span>
                  <Button
                    danger
                    html-type="button"
                    size="small"
                    type="link"
                    @click="removeBlockArrayItem(idx)"
                  >
                    删除
                  </Button>
                </div>
                <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Input v-model:value="item.author" placeholder="评价人*" />
                  <Input v-model:value="item.role" placeholder="职位" />
                  <Input v-model:value="item.company" placeholder="所属企业" />
                </div>
                <TextArea
                  v-model:value="item.quote"
                  :rows="2"
                  placeholder="客户评价正文*"
                />
              </div>
            </div>

            <!-- faq 常见问题 -->
            <div
              v-else-if="form.blockType === 'faq'"
              class="flex flex-col gap-2"
            >
              <div
                v-for="(item, idx) in activeDraft.faqItems"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    问答 #{{ idx + 1 }}
                  </span>
                  <Button
                    danger
                    html-type="button"
                    size="small"
                    type="link"
                    @click="removeBlockArrayItem(idx)"
                  >
                    删除
                  </Button>
                </div>
                <Input v-model:value="item.question" placeholder="常见问题*" />
                <TextArea
                  v-model:value="item.answer"
                  :rows="2"
                  placeholder="标准解答*"
                />
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="portal-block-submit-btn"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存区块修改' : '保存区块草稿' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
