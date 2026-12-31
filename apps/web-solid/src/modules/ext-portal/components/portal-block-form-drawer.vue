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
  createDefaultPortalBlockConfig,
  createDefaultPortalBlockContent,
  PORTAL_BLOCK_TYPE_LIST,
  resolvePortalBlockTypeMeta,
  resolvePortalErrorMessage,
  validatePortalBlockContent,
} from '../portal-helper';
import PortalMediaUploader from './portal-media-uploader.vue';

/**
 * VBen 门户 10 类受控首页结构化区块新增/编辑抽屉：
 * 严禁自由 HTML/CSS 注入，按区块类型渲染强类型结构化字段与多语种译文，
 * 并在提交前严格校验白名单条目上限与 `cta_banner.primaryCta` 必填约束。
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

interface EditableBlockTranslation {
  content: Record<string, unknown>;
  localeCode: string;
  subtitle: string;
  title: string;
}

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
  blockCode: string;
  blockType: PortalBlockType;
  config: Record<string, unknown>;
  enabled: boolean;
  pageKey: string;
  sort: number;
  translations: Record<string, EditableBlockTranslation>;
}>({
  blockCode: '',
  blockType: 'hero',
  config: {},
  enabled: true,
  pageKey: 'HOME',
  sort: 10,
  translations: {},
});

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

const blockTypeSelectOptions = PORTAL_BLOCK_TYPE_LIST.map((item) => ({
  label: item.label,
  value: item.type,
}));

const sourceModeOptions = [
  { label: '自动推荐（精选优先）', value: 'AUTO_FEATURED' },
  { label: '手动指定条目', value: 'MANUAL' },
];

function ensureTranslation(localeCode: string): EditableBlockTranslation {
  if (!form.translations[localeCode]) {
    form.translations[localeCode] = {
      content: createDefaultPortalBlockContent(form.blockType),
      localeCode,
      subtitle: '',
      title: '',
    };
  }
  return form.translations[localeCode];
}

const currentTranslation = computed(() =>
  ensureTranslation(activeLocale.value),
);

function getArrayItems(
  content: Record<string, unknown>,
): Array<Record<string, string>> {
  if (!Array.isArray(content.items)) {
    content.items = [];
  }
  return content.items as Array<Record<string, string>>;
}

function getCtaObject(
  content: Record<string, unknown>,
  key: 'primaryCta' | 'secondaryCta',
): { label: string; url: string } {
  const existing = content[key];
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
    content[key] = { label: '', url: '' };
  }
  return content[key] as { label: string; url: string };
}

function addBlockArrayItem(): void {
  const items = getArrayItems(currentTranslation.value.content);
  const maxItems = currentBlockMeta.value.maxItems;
  if (maxItems && items.length >= maxItems) {
    message.warning(`该区块最多允许配置 ${maxItems} 项`);
    return;
  }
  switch (form.blockType) {
    case 'faq': {
      items.push({ answer: '', question: '' });
      break;
    }
    case 'features': {
      items.push({ description: '', icon: 'lucide:sparkles', title: '' });
      break;
    }
    case 'logo_wall': {
      items.push({ logoKey: '', name: '', url: '' });
      break;
    }
    case 'stats': {
      items.push({ label: '', suffix: '', value: '' });
      break;
    }
    case 'testimonials': {
      items.push({ author: '', company: '', quote: '', role: '' });
      break;
    }
    default: {
      break;
    }
  }
}

function removeBlockArrayItem(index: number): void {
  const items = getArrayItems(currentTranslation.value.content);
  items.splice(index, 1);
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
    return;
  }
  const entryType = resolveShowcaseEntryType(form.blockType);
  entryLoading.value = true;
  try {
    const page = await getPortalEntryPageApi({
      current: 1,
      entryType,
      size: 50,
    });
    entryOptions.value = page.records.map((item) => ({
      label: `${item.defaultTitle || item.slug} (${item.slug})`,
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
  form.config = createDefaultPortalBlockConfig(form.blockType);
  for (const locale of locales.value) {
    const prev = form.translations[locale];
    form.translations[locale] = {
      content: createDefaultPortalBlockContent(form.blockType),
      localeCode: locale,
      subtitle: prev?.subtitle ?? '',
      title: prev?.title ?? '',
    };
  }
  if (isShowcaseType.value) {
    void loadShowcaseEntries();
  }
}

function resetForm(): void {
  saving.value = false;
  submitError.value = '';
  form.blockType = 'hero';
  form.blockCode = '';
  form.pageKey = 'HOME';
  form.sort = 10;
  form.enabled = true;
  form.config = createDefaultPortalBlockConfig('hero');
  form.translations = {};
  for (const locale of locales.value) {
    form.translations[locale] = {
      content: createDefaultPortalBlockContent('hero'),
      localeCode: locale,
      subtitle: '',
      title: '',
    };
  }
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
}

function applyBlock(block: PortalBlockAdminVO): void {
  form.blockType = (block.blockType as PortalBlockType) || 'hero';
  form.blockCode = block.blockCode || '';
  form.pageKey = block.pageKey || 'HOME';
  form.sort = Number(block.sort ?? 10);
  form.enabled = block.enabled === 1;
  form.config = {
    ...createDefaultPortalBlockConfig(form.blockType),
    ...block.config,
  };
  form.translations = {};
  for (const locale of locales.value) {
    const matched = block.translations.find(
      (item) => item.localeCode === locale,
    );
    form.translations[locale] = {
      content: {
        ...createDefaultPortalBlockContent(form.blockType),
        ...matched?.content,
      },
      localeCode: locale,
      subtitle: matched?.subtitle ?? '',
      title: matched?.title ?? '',
    };
  }
  activeLocale.value = props.defaultLocale || locales.value[0] || 'zh-CN';
  if (isShowcaseType.value) {
    void loadShowcaseEntries();
  }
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

  const defaultTr = ensureTranslation(props.defaultLocale);
  const schemaErr = validatePortalBlockContent(
    form.blockType,
    defaultTr.content,
    form.config,
  );
  if (schemaErr) {
    submitError.value = schemaErr;
    return;
  }

  const translations: PortalBlockI18nVO[] = locales.value.map((locale) => {
    const tr = ensureTranslation(locale);
    return {
      content: tr.content,
      localeCode: locale,
      subtitle: tr.subtitle.trim() || null,
      title: tr.title.trim() || null,
    };
  });

  const payload: PortalBlockSaveRequest = {
    blockCode,
    blockType: form.blockType,
    config: form.config,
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

      <!-- Showcase 跨语种选品配置 -->
      <div
        v-if="isShowcaseType"
        class="border-border bg-muted/25 flex flex-col gap-3 rounded-md border p-3"
      >
        <div class="text-foreground text-xs font-semibold">
          数据来源与展示条数配置（跨语种共享）
        </div>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">取数策略</span>
            <Select
              :options="sourceModeOptions"
              :value="String(form.config.sourceMode || 'AUTO_FEATURED')"
              @change="(val) => (form.config.sourceMode = String(val))"
            />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">
              最多展示条数（1 ~ {{ currentBlockMeta.maxItems || 24 }}）
            </span>
            <InputNumber
              class="w-full"
              :max="currentBlockMeta.maxItems || 24"
              :min="1"
              :value="Number(form.config.limit ?? 6)"
              @change="(val) => (form.config.limit = Number(val ?? 6))"
            />
          </div>
        </div>
        <div
          v-if="form.config.sourceMode === 'MANUAL'"
          class="flex flex-col gap-1"
        >
          <span class="text-foreground text-xs font-medium">
            手动精选条目（多选）
          </span>
          <Select
            :loading="entryLoading"
            mode="multiple"
            :options="entryOptions"
            placeholder="选择要固定展示的内容条目"
            :value="
              Array.isArray(form.config.selectedEntryIds)
                ? (form.config.selectedEntryIds as string[])
                : []
            "
            @change="
              (vals) =>
                (form.config.selectedEntryIds = Array.isArray(vals)
                  ? vals.map(String)
                  : [])
            "
          />
        </div>
      </div>

      <!-- 多语种受控内容表单 -->
      <div class="border-border rounded-md border p-3">
        <Tabs v-model:active-key="activeLocale" size="small">
          <TabPane
            v-for="locale in locales"
            :key="locale"
            :tab="locale === props.defaultLocale ? `${locale} (默认)` : locale"
          />
        </Tabs>

        <div class="mt-2 flex flex-col gap-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                区块主标题
              </label>
              <Input
                v-model:value="currentTranslation.title"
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
                v-model:value="currentTranslation.subtitle"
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
                顶部徽标文案
              </label>
              <Input
                :value="String(currentTranslation.content.badge ?? '')"
                placeholder="例如：全新 2.0 架构发布"
                @update:value="(v) => (currentTranslation.content.badge = v)"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                描述文案
              </label>
              <TextArea
                :rows="2"
                :value="String(currentTranslation.content.description ?? '')"
                placeholder="补充展示在标题下方的引导文案"
                @update:value="
                  (v) => (currentTranslation.content.description = v)
                "
              />
            </div>

            <div v-if="form.blockType === 'hero'" class="flex flex-col gap-1">
              <span class="text-foreground text-xs font-medium">
                首屏配图 / 背景图
              </span>
              <PortalMediaUploader
                folder="block"
                :model-value="
                  String(currentTranslation.content.backgroundImageKey ?? '')
                "
                test-id="portal-block-hero-bg"
                @update:model-value="
                  (v) => (currentTranslation.content.backgroundImageKey = v)
                "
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
                  data-testid="portal-block-primary-cta-label"
                  :value="
                    getCtaObject(currentTranslation.content, 'primaryCta').label
                  "
                  placeholder="例如：立即预约演示"
                  @update:value="
                    (v) =>
                      (getCtaObject(
                        currentTranslation.content,
                        'primaryCta',
                      ).label = v)
                  "
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  主行动按钮链接
                  <span
                    v-if="form.blockType === 'cta_banner'"
                    class="text-destructive"
                  >
                    *
                  </span>
                </label>
                <Input
                  data-testid="portal-block-primary-cta-url"
                  :value="
                    getCtaObject(currentTranslation.content, 'primaryCta').url
                  "
                  placeholder="/contact 或 https://..."
                  @update:value="
                    (v) =>
                      (getCtaObject(
                        currentTranslation.content,
                        'primaryCta',
                      ).url = v)
                  "
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  次行动按钮文案（选填）
                </label>
                <Input
                  :value="
                    getCtaObject(currentTranslation.content, 'secondaryCta')
                      .label
                  "
                  placeholder="例如：查看技术文档"
                  @update:value="
                    (v) =>
                      (getCtaObject(
                        currentTranslation.content,
                        'secondaryCta',
                      ).label = v)
                  "
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  次行动按钮链接（选填）
                </label>
                <Input
                  :value="
                    getCtaObject(currentTranslation.content, 'secondaryCta').url
                  "
                  placeholder="/docs"
                  @update:value="
                    (v) =>
                      (getCtaObject(
                        currentTranslation.content,
                        'secondaryCta',
                      ).url = v)
                  "
                />
              </div>
            </div>
          </template>

          <!-- showcase 区块更多链接 -->
          <template v-else-if="isShowcaseType">
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  “更多”入口文案
                </label>
                <Input
                  :value="String(currentTranslation.content.ctaLabel ?? '')"
                  placeholder="查看全部"
                  @update:value="
                    (v) => (currentTranslation.content.ctaLabel = v)
                  "
                />
              </div>
              <div class="flex flex-col gap-1">
                <label class="text-foreground text-xs font-medium">
                  “更多”跳转路径
                </label>
                <Input
                  :value="String(currentTranslation.content.ctaUrl ?? '')"
                  placeholder="/products"
                  @update:value="(v) => (currentTranslation.content.ctaUrl = v)"
                />
              </div>
            </div>
          </template>

          <!-- 列表型区块：stats / features / logo_wall / testimonials / faq -->
          <template v-else>
            <div class="flex items-center justify-between">
              <span class="text-foreground text-xs font-medium">
                结构化条目列表（当前
                {{ getArrayItems(currentTranslation.content).length }} / 上限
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

            <div class="flex flex-col gap-2">
              <div
                v-for="(item, idx) in getArrayItems(currentTranslation.content)"
                :key="idx"
                class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-2.5"
              >
                <div class="flex items-center justify-between text-xs">
                  <span class="text-muted-foreground font-medium">
                    条目 #{{ idx + 1 }}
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

                <div
                  v-if="form.blockType === 'stats'"
                  class="grid grid-cols-3 gap-2"
                >
                  <Input
                    v-model:value="item.value"
                    placeholder="数值（如 99.99）"
                  />
                  <Input
                    v-model:value="item.suffix"
                    placeholder="后缀（如 % / +）"
                  />
                  <Input v-model:value="item.label" placeholder="指标名称" />
                </div>

                <div
                  v-else-if="form.blockType === 'features'"
                  class="flex flex-col gap-2"
                >
                  <div class="grid grid-cols-2 gap-2">
                    <Input v-model:value="item.title" placeholder="特性标题" />
                    <Input
                      v-model:value="item.icon"
                      placeholder="图标标识（如 lucide:shield）"
                    />
                  </div>
                  <TextArea
                    v-model:value="item.description"
                    :rows="2"
                    placeholder="特性详细说明"
                  />
                </div>

                <div
                  v-else-if="form.blockType === 'logo_wall'"
                  class="flex flex-col gap-2"
                >
                  <div class="grid grid-cols-2 gap-2">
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
                    compact
                    folder="block"
                    :test-id="`portal-block-logo-${idx}`"
                  />
                </div>

                <div
                  v-else-if="form.blockType === 'testimonials'"
                  class="flex flex-col gap-2"
                >
                  <div class="grid grid-cols-3 gap-2">
                    <Input v-model:value="item.author" placeholder="评价人" />
                    <Input v-model:value="item.role" placeholder="职位" />
                    <Input
                      v-model:value="item.company"
                      placeholder="所属企业"
                    />
                  </div>
                  <TextArea
                    v-model:value="item.quote"
                    :rows="2"
                    placeholder="客户评价正文"
                  />
                </div>

                <div
                  v-else-if="form.blockType === 'faq'"
                  class="flex flex-col gap-2"
                >
                  <Input v-model:value="item.question" placeholder="常见问题" />
                  <TextArea
                    v-model:value="item.answer"
                    :rows="2"
                    placeholder="标准解答"
                  />
                </div>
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
