<script lang="ts" setup>
import type { TableColumnsType, TablePaginationConfig } from 'antdv-next';

import type {
  I18nLanguageVO,
  I18nMessageMergedVO,
  I18nMessagePageQuery,
  I18nMissingSummaryVO,
} from '../api/i18n';
import type {
  AntdTagColor,
  I18nMessageCategory,
  I18nMessageSource,
} from '../i18n-helper';

import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import {
  Badge,
  Button,
  Empty,
  Input,
  message,
  Modal,
  Select,
  Switch,
  Table,
  Tag,
} from 'antdv-next';

import { DEFAULT_TENANT_ID } from '#/api';
import { refreshAccessAndRoutes } from '#/router/access';
import { useAuthStore, useTenantStore } from '#/store';
import { clearDictCache } from '#/utils';

import {
  deleteI18nMessagesApi,
  exportI18nExcelApi,
  getI18nMessagePageApi,
  getI18nMissingSummaryApi,
  upsertI18nMessageApi,
} from '../api/i18n';
import { useI18nRuntime } from '../composables/use-i18n-runtime';
import {
  I18N_CATEGORY_OPTIONS,
  I18N_PERMS,
  I18N_SOURCE_OPTIONS,
  resolveCategoryMeta,
  resolveUnhandledI18nErrorMessage,
  toI18nLanguageSelectOptions,
  translateI18n,
} from '../i18n-helper';
import I18nExcelImportModal from './i18n-excel-import-modal.vue';
import I18nJsonExportModal from './i18n-json-export-modal.vue';
import I18nJsonImportModal from './i18n-json-import-modal.vue';
import I18nMessageFormModal from './i18n-message-form-modal.vue';

/**
 * 多语言治理 Tab 2 — 双视角词条管理：
 * 支持平台基线维护、租户基线合并视图与行内补译、未译缺失统计筛查、
 * 一键租户覆写与还原基线，以及 JSON/Excel 原子校验导入导出与批注纠错联动。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nMessageTab' });

const props = defineProps<{
  /** 全量语种清单 */
  languages: I18nLanguageVO[];
  /** 语种清单是否已加载就绪 */
  languagesReady: boolean;
}>();

const emit = defineEmits<{
  missingSummaryChange: [summary: I18nMissingSummaryVO | null];
}>();

const router = useRouter();
const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();
const { reloadActiveBundleAfterMutation } = useI18nRuntime();

const records = ref<I18nMessageMergedVO[]>([]);
const total = ref<number>(0);
const loading = ref<boolean>(false);

const inlineDrafts = ref<Record<string, string>>(
  Object.create(null) as Record<string, string>,
);
const inlineSavingKey = ref<string>('');
const missingSummary = ref<I18nMissingSummaryVO | null>(null);
const exportingMissing = ref<boolean>(false);
const exportingExcel = ref<boolean>(false);

const formModalOpen = ref<boolean>(false);
const formModalMode = ref<'create' | 'edit' | 'override'>('create');
const activeTargetRow = ref<I18nMessageMergedVO | null>(null);

const jsonImportOpen = ref<boolean>(false);
const jsonExportOpen = ref<boolean>(false);
const excelImportOpen = ref<boolean>(false);

const enabledLanguages = computed<I18nLanguageVO[]>(() =>
  props.languages.filter((item) => item.status === 0),
);

const languageSelectOptions = computed(() =>
  toI18nLanguageSelectOptions(props.languages),
);
const categorySelectOptions = computed(() =>
  I18N_CATEGORY_OPTIONS.map((item) => {
    const keyMap: Record<I18nMessageCategory, string> = {
      DICT: 'ui.i18n.msg.catDict',
      ENUM: 'ui.i18n.msg.catEnum',
      ERROR: 'ui.i18n.msg.catError',
      MENU: 'ui.i18n.msg.catMenu',
      UI: 'ui.i18n.msg.catUi',
    };
    return { ...item, label: translateI18n(keyMap[item.value], item.label) };
  }),
);
const sourceSelectOptions = computed(() =>
  I18N_SOURCE_OPTIONS.map((item) => {
    const keyMap: Record<I18nMessageSource, string> = {
      OVERRIDE: 'ui.i18n.msg.sourceOverride',
      PLATFORM: 'ui.i18n.msg.sourcePlatform',
      TENANT_ONLY: 'ui.i18n.msg.sourceTenantOnly',
    };
    return { ...item, label: translateI18n(keyMap[item.value], item.label) };
  }),
);

const initialBaseLocale = computed<string>(() => {
  const defaultItem =
    enabledLanguages.value.find((item) => item.isDefault) ?? props.languages[0];
  return defaultItem?.localeCode ?? 'zh-CN';
});

const initialTargetLocale = computed<string>(() => {
  const nonDefault = enabledLanguages.value.find((item) => !item.isDefault);
  return nonDefault?.localeCode ?? initialBaseLocale.value;
});

const isPlatformScope = computed<boolean>(
  () =>
    tenantStore.activeTenantId === DEFAULT_TENANT_ID &&
    !tenantStore.isObservingTenant,
);

const canCreateMessage = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_CREATE]),
);
const canUpdateMessage = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_UPDATE]),
);
const canDeleteMessage = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_DELETE]),
);
const canImportMessage = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_IMPORT]),
);
const canExportMessage = computed<boolean>(() =>
  hasAccessByCodes([I18N_PERMS.MESSAGE_EXPORT]),
);
const canInlineSavePermission = computed<boolean>(
  () => canCreateMessage.value || canUpdateMessage.value,
);

const query = reactive<{
  baseLocale: string;
  category: I18nMessageCategory | undefined;
  current: number;
  keyword: string;
  missingOnly: boolean;
  size: number;
  source: I18nMessageSource | undefined;
  targetLocale: string;
}>({
  baseLocale: 'zh-CN',
  category: undefined,
  current: 1,
  keyword: '',
  missingOnly: false,
  size: 20,
  source: undefined,
  targetLocale: 'en-US',
});

const queryFiltersReady = ref<boolean>(false);
let loadSeq = 0;

const missingCount = computed<number>(
  () => missingSummary.value?.totalMissing ?? 0,
);

const tableColumns = computed<TableColumnsType<I18nMessageMergedVO>>(() => [
  {
    dataIndex: 'messageKey',
    ellipsis: true,
    key: 'messageKey',
    title: translateI18n('ui.i18n.msg.colMessageKey', '词条键名'),
    width: 220,
  },
  {
    align: 'center',
    dataIndex: 'category',
    key: 'category',
    title: translateI18n('ui.i18n.msg.colCategory', '分类'),
    width: 112,
  },
  {
    align: 'center',
    dataIndex: 'source',
    key: 'source',
    title: translateI18n('ui.i18n.msg.colSource', '来源'),
    width: 108,
  },
  {
    dataIndex: 'baselineValue',
    ellipsis: true,
    key: 'baselineValue',
    title: translateI18n('ui.i18n.msg.colBaselineValue', '基准对照原文'),
    width: 180,
  },
  {
    dataIndex: 'effectiveValue',
    key: 'effectiveValue',
    title: translateI18n(
      'ui.i18n.msg.colEffectiveValue',
      '目标语种译文（行内补译）',
    ),
    width: 320,
  },
  {
    dataIndex: 'updateTime',
    key: 'updateTime',
    title: translateI18n('ui.i18n.msg.colUpdateTime', '更新时间'),
    width: 156,
  },
  {
    align: 'center',
    fixed: 'right',
    key: 'actions',
    title: translateI18n('ui.i18n.common.actions', '操作'),
    width: 168,
  },
]);

const tablePagination = computed<TablePaginationConfig>(() => ({
  current: query.current,
  pageSize: query.size,
  showSizeChanger: true,
  showTotal: (count: number) => `共 ${count} 条`,
  size: 'small',
  total: total.value,
}));

function asMessageRow(record: unknown): I18nMessageMergedVO {
  return record as I18nMessageMergedVO;
}

function hasOwnDraft(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(inlineDrafts.value, key);
}

function syncInlineDrafts(rows: readonly I18nMessageMergedVO[]): void {
  const nextDrafts = Object.create(null) as Record<string, string>;
  for (const row of rows) {
    nextDrafts[row.messageKey] = isPlatformScope.value
      ? (row.effectiveValue ?? '')
      : (row.overrideValue ?? '');
  }
  inlineDrafts.value = nextDrafts;
}

async function fetchMessagePage(): Promise<void> {
  if (!queryFiltersReady.value || !query.targetLocale) {
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  try {
    const params: I18nMessagePageQuery = {
      baseLocale: query.baseLocale || undefined,
      category: query.category || undefined,
      current: query.current,
      keyword: query.keyword.trim() || undefined,
      missingOnly: query.missingOnly,
      size: query.size,
      source: query.source || undefined,
      targetLocale: query.targetLocale,
    };
    const page = await getI18nMessagePageApi(params);
    if (currentSeq !== loadSeq) {
      return;
    }
    records.value = page.records;
    total.value = page.total;
    syncInlineDrafts(page.records);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '查询词条分页列表失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function loadMissingSummary(): Promise<void> {
  if (!props.languagesReady || !query.targetLocale) {
    return;
  }
  try {
    const summary = await getI18nMissingSummaryApi({
      baseLocale: query.baseLocale || undefined,
      targetLocale: query.targetLocale,
    });
    missingSummary.value = summary;
    emit('missingSummaryChange', summary);
  } catch {
    missingSummary.value = null;
    emit('missingSummaryChange', null);
  }
}

watch(
  [() => props.languagesReady, initialTargetLocale, initialBaseLocale],
  ([ready, nextTarget, nextBase]) => {
    if (!ready) {
      queryFiltersReady.value = false;
      return;
    }
    const enabledCodes = new Set(
      props.languages.map((item) => item.localeCode),
    );
    if (!query.targetLocale || !enabledCodes.has(query.targetLocale)) {
      query.targetLocale = nextTarget;
    }
    if (!query.baseLocale || !enabledCodes.has(query.baseLocale)) {
      query.baseLocale = nextBase;
    }
    queryFiltersReady.value = Boolean(query.targetLocale);
    if (queryFiltersReady.value) {
      void Promise.all([fetchMessagePage(), loadMissingSummary()]);
    }
  },
  { immediate: true },
);

watch(
  [
    () => query.targetLocale,
    () => query.baseLocale,
    () => query.category,
    () => query.source,
    () => query.missingOnly,
  ],
  (nextVals, prevVals) => {
    if (!queryFiltersReady.value) {
      return;
    }
    query.current = 1;
    void fetchMessagePage();
    if (nextVals[0] !== prevVals[0] || nextVals[1] !== prevVals[1]) {
      void loadMissingSummary();
    }
  },
);

function handleSearch(): void {
  query.current = 1;
  void fetchMessagePage();
}

function handleReset(): void {
  query.targetLocale = initialTargetLocale.value;
  query.baseLocale = initialBaseLocale.value;
  query.category = undefined;
  query.source = undefined;
  query.keyword = '';
  query.missingOnly = false;
  query.current = 1;
  void Promise.all([fetchMessagePage(), loadMissingSummary()]);
}

function handleTableChange(paginationConfig: TablePaginationConfig): void {
  query.current = paginationConfig.current ?? 1;
  query.size = paginationConfig.pageSize ?? 20;
  void fetchMessagePage();
}

function resolveSourceMeta(source: string): {
  label: string;
  tagColor: AntdTagColor;
} {
  if (source === 'OVERRIDE') {
    return {
      label: translateI18n('ui.i18n.msg.sourceOverride', '租户覆写'),
      tagColor: 'warning',
    };
  }
  if (source === 'TENANT_ONLY') {
    return {
      label: translateI18n('ui.i18n.msg.sourceTenantOnly', '租户专属'),
      tagColor: 'success',
    };
  }
  return {
    label: translateI18n('ui.i18n.msg.sourcePlatform', '平台基线'),
    tagColor: 'default',
  };
}

function canInlineEditRow(row: I18nMessageMergedVO): boolean {
  if (!canInlineSavePermission.value) {
    return false;
  }
  if (isPlatformScope.value) {
    return row.canEdit;
  }
  return true;
}

function getInlinePlaceholder(row: I18nMessageMergedVO): string {
  if (
    !isPlatformScope.value &&
    row.source === 'PLATFORM' &&
    row.platformValue
  ) {
    return `继承平台：${row.platformValue}（输入后保存即覆写）`;
  }
  if (row.baselineValue) {
    return row.baselineValue;
  }
  return translateI18n('ui.i18n.msg.inlinePlaceholder', '输入译文后点击保存');
}

async function syncAfterMessageMutation(
  affectedLocale?: string,
  affectedCategory?: I18nMessageCategory,
): Promise<void> {
  await Promise.all([fetchMessagePage(), loadMissingSummary()]);

  const tasks: Promise<unknown>[] = [];
  if (!affectedCategory || affectedCategory === 'UI') {
    tasks.push(reloadActiveBundleAfterMutation(affectedLocale));
  }
  if (
    !affectedCategory ||
    affectedCategory === 'DICT' ||
    affectedCategory === 'ENUM'
  ) {
    clearDictCache();
  }
  if (
    (!affectedCategory || affectedCategory === 'MENU') &&
    authStore.isAuthenticated &&
    authStore.isInitialized
  ) {
    tasks.push(refreshAccessAndRoutes(router));
  }
  await Promise.allSettled(tasks);
}

async function handleInlineSave(row: I18nMessageMergedVO): Promise<void> {
  if (!canInlineEditRow(row) || inlineSavingKey.value) {
    return;
  }
  const rawDraft = hasOwnDraft(row.messageKey)
    ? inlineDrafts.value[row.messageKey]
    : '';
  const trimmed = (rawDraft ?? '').trim();
  if (!trimmed) {
    message.warning('请输入非空译文后再保存');
    return;
  }
  inlineSavingKey.value = row.messageKey;
  try {
    await upsertI18nMessageApi({
      category: row.category,
      localeCode: row.localeCode,
      messageKey: row.messageKey,
      messageValue: trimmed,
      remark: row.remark ?? null,
      status: row.status ?? 0,
    });
    message.success(`已保存词条【${row.messageKey}】译文`);
    await syncAfterMessageMutation(row.localeCode, row.category);
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '保存行内译文失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    inlineSavingKey.value = '';
  }
}

function openCreateModal(): void {
  formModalMode.value = 'create';
  activeTargetRow.value = null;
  formModalOpen.value = true;
}

function openEditModal(row: I18nMessageMergedVO): void {
  formModalMode.value = 'edit';
  activeTargetRow.value = row;
  formModalOpen.value = true;
}

function openOverrideModal(row: I18nMessageMergedVO): void {
  formModalMode.value = 'override';
  activeTargetRow.value = row;
  formModalOpen.value = true;
}

function handleRestoreBaseline(row: I18nMessageMergedVO): void {
  const deleteId = row.overrideMessageId || row.id;
  if (!deleteId) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认撤销当前租户对【${row.messageKey}】的个性化覆写，并立即恢复平台基线译文吗？`,
    okText: '还原基线',
    onOk: async () => {
      try {
        await deleteI18nMessagesApi(deleteId);
        message.success(`已还原词条【${row.messageKey}】至平台基线`);
        await syncAfterMessageMutation(row.localeCode, row.category);
      } catch (error) {
        const msg = resolveUnhandledI18nErrorMessage(
          error,
          '还原基线失败，请稍后重试',
        );
        if (msg) {
          message.error(msg);
        }
      }
    },
    title: '还原平台基线确认',
  });
}

function handleDeleteMessage(row: I18nMessageMergedVO): void {
  const targetId = row.id;
  if (!targetId) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除词条【${row.messageKey}】（${row.localeCode}）吗？此操作为物理删除。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteI18nMessagesApi(targetId);
        message.success(`已删除词条【${row.messageKey}】`);
        await syncAfterMessageMutation(row.localeCode, row.category);
      } catch (error) {
        const msg = resolveUnhandledI18nErrorMessage(
          error,
          '删除词条失败，请稍后重试',
        );
        if (msg) {
          message.error(msg);
        }
      }
    },
    title: '删除词条确认',
  });
}

async function handleExportExcel(
  mode: 'ALL' | 'MISSING_TEMPLATE',
): Promise<void> {
  const loadingState =
    mode === 'MISSING_TEMPLATE' ? exportingMissing : exportingExcel;
  if (loadingState.value) {
    return;
  }
  loadingState.value = true;
  try {
    await exportI18nExcelApi({
      baseLocale: query.baseLocale || undefined,
      category: query.category || undefined,
      keyword: query.keyword.trim() || undefined,
      mode,
      source: query.source || undefined,
      targetLocale: query.targetLocale || undefined,
    });
    message.success(
      mode === 'MISSING_TEMPLATE'
        ? '已导出待补译对比模板'
        : '已导出多语言词条台账',
    );
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '导出 Excel 文件失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    loadingState.value = false;
  }
}

async function handleFormSaved(info: {
  category: I18nMessageCategory;
  localeCode: string;
}): Promise<void> {
  await syncAfterMessageMutation(info.localeCode, info.category);
}

async function handleJsonImported(info: {
  category: I18nMessageCategory;
  localeCode: string;
}): Promise<void> {
  await syncAfterMessageMutation(info.localeCode, info.category);
}

async function handleExcelImported(): Promise<void> {
  await syncAfterMessageMutation();
}

defineExpose({
  refresh: async () => {
    await Promise.all([fetchMessagePage(), loadMissingSummary()]);
  },
});
</script>

<template>
  <div class="bg-card flex h-full min-h-0 flex-col gap-3 rounded-md p-4">
    <div
      class="grid shrink-0 grid-cols-1 gap-x-4 gap-y-3 rounded-md border border-border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div class="flex items-center gap-2">
        <span class="w-24 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.targetLocale', '目标语种')
        }}</span>
        <Select
          v-model:value="query.targetLocale"
          class="min-w-0 flex-1"
          data-testid="i18n-target-locale-select"
          :options="languageSelectOptions"
          :placeholder="
            translateI18n('ui.i18n.msg.targetLocalePlaceholder', '选择目标语种')
          "
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="w-24 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.baseLocale', '基准对照语种')
        }}</span>
        <Select
          v-model:value="query.baseLocale"
          class="min-w-0 flex-1"
          data-testid="i18n-base-locale-select"
          :options="languageSelectOptions"
          :placeholder="
            translateI18n('ui.i18n.msg.baseLocalePlaceholder', '选择基准语种')
          "
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="w-20 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.category', '词条分类')
        }}</span>
        <Select
          v-model:value="query.category"
          allow-clear
          class="min-w-0 flex-1"
          :options="categorySelectOptions"
          :placeholder="translateI18n('ui.i18n.msg.categoryAll', '全部分类')"
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="w-20 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.source', '词条来源')
        }}</span>
        <Select
          v-model:value="query.source"
          allow-clear
          class="min-w-0 flex-1"
          :options="sourceSelectOptions"
          :placeholder="translateI18n('ui.i18n.msg.sourceAll', '全部来源')"
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="w-24 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.keyword', '关键字')
        }}</span>
        <Input
          v-model:value="query.keyword"
          allow-clear
          class="min-w-0 flex-1"
          :placeholder="
            translateI18n('ui.i18n.msg.keywordPlaceholder', '匹配键名或译文')
          "
          @press-enter="handleSearch"
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="w-24 shrink-0 text-right text-xs text-muted-foreground">{{
          translateI18n('ui.i18n.msg.missingOnly', '仅看缺失')
        }}</span>
        <div class="flex items-center gap-2">
          <Switch
            v-model:checked="query.missingOnly"
            :checked-children="translateI18n('ui.i18n.common.yes', '是')"
            data-testid="i18n-missing-only-switch"
            :un-checked-children="translateI18n('ui.i18n.common.no', '否')"
          />
          <Badge
            class="tabular-nums"
            :count="missingCount"
            :overflow-count="999"
            size="small"
          >
            <Tag
              class="tabular-nums"
              :color="missingCount > 0 ? 'warning' : 'success'"
            >
              {{
                missingCount > 0
                  ? translateI18n('ui.i18n.msg.missingCount', '未译 {count}', {
                      count: missingCount,
                    })
                  : translateI18n('ui.i18n.msg.allTranslated', '已译齐')
              }}
            </Tag>
          </Badge>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 sm:col-span-2">
        <Button
          data-testid="i18n-msg-reset-btn"
          html-type="button"
          @click="handleReset"
        >
          {{ translateI18n('ui.i18n.common.reset', '重置') }}
        </Button>
        <Button
          data-testid="i18n-msg-search-btn"
          html-type="button"
          type="primary"
          @click="handleSearch"
        >
          {{ translateI18n('ui.i18n.common.search', '查询') }}
        </Button>
      </div>
    </div>

    <div class="flex shrink-0 flex-wrap items-center gap-2">
      <Button
        v-if="canCreateMessage"
        data-testid="i18n-msg-create-btn"
        html-type="button"
        type="primary"
        @click="openCreateModal"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:plus" />
        </template>
        {{ translateI18n('ui.i18n.msg.create', '新增词条') }}
      </Button>

      <Button
        v-if="canImportMessage"
        data-testid="i18n-import-json-btn"
        html-type="button"
        @click="jsonImportOpen = true"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:upload" />
        </template>
        {{ translateI18n('ui.i18n.msg.importJson', '导入 JSON') }}
      </Button>

      <Button
        v-if="canExportMessage"
        data-testid="i18n-export-json-btn"
        html-type="button"
        @click="jsonExportOpen = true"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:download" />
        </template>
        {{ translateI18n('ui.i18n.msg.exportJson', '导出 JSON') }}
      </Button>

      <Button
        v-if="canImportMessage"
        data-testid="i18n-import-excel-btn"
        html-type="button"
        @click="excelImportOpen = true"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:upload" />
        </template>
        {{ translateI18n('ui.i18n.msg.importExcel', '导入 Excel') }}
      </Button>

      <Button
        v-if="canExportMessage"
        data-testid="i18n-export-excel-btn"
        html-type="button"
        :loading="exportingExcel"
        @click="handleExportExcel('ALL')"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:download" />
        </template>
        {{ translateI18n('ui.i18n.msg.exportExcel', '导出 Excel') }}
      </Button>

      <Button
        v-if="canExportMessage"
        data-testid="i18n-export-missing-btn"
        html-type="button"
        :loading="exportingMissing"
        @click="handleExportExcel('MISSING_TEMPLATE')"
      >
        <template #icon>
          <IconifyIcon class="size-4" icon="ep:download" />
        </template>
        {{ translateI18n('ui.i18n.msg.exportMissing', '导出缺失模板') }}
      </Button>
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <Table
        bordered
        :columns="tableColumns"
        data-testid="i18n-msg-table"
        :data-source="records"
        :loading="loading"
        :pagination="tablePagination"
        row-key="messageKey"
        :scroll="{ x: 'max-content' }"
        size="small"
        @change="handleTableChange"
      >
        <template #emptyText>
          <Empty
            :description="
              translateI18n('ui.i18n.msg.empty', '暂无多语言词条数据')
            "
          />
        </template>

        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'messageKey'">
            <div class="flex items-center gap-1.5">
              <span
                class="font-mono truncate text-xs font-medium text-foreground"
              >
                {{ asMessageRow(record).messageKey }}
              </span>
              <Tag
                v-if="asMessageRow(record).missing"
                class="shrink-0"
                color="warning"
              >
                {{ translateI18n('ui.i18n.msg.missingTag', '缺失') }}
              </Tag>
            </div>
          </template>

          <template v-else-if="column.key === 'category'">
            <Tag
              :color="
                resolveCategoryMeta(asMessageRow(record).category).tagColor
              "
            >
              {{ asMessageRow(record).category }}
            </Tag>
          </template>

          <template v-else-if="column.key === 'source'">
            <Tag
              :color="resolveSourceMeta(asMessageRow(record).source).tagColor"
            >
              {{ resolveSourceMeta(asMessageRow(record).source).label }}
            </Tag>
          </template>

          <template v-else-if="column.key === 'baselineValue'">
            <span class="text-xs text-muted-foreground">
              {{ asMessageRow(record).baselineValue || '--' }}
            </span>
          </template>

          <template v-else-if="column.key === 'effectiveValue'">
            <div class="flex flex-col gap-1">
              <div class="flex items-center gap-1.5">
                <Input
                  v-model:value="inlineDrafts[asMessageRow(record).messageKey]"
                  :data-testid="`i18n-inline-input-${asMessageRow(record).messageKey}`"
                  :disabled="!canInlineEditRow(asMessageRow(record))"
                  :placeholder="getInlinePlaceholder(asMessageRow(record))"
                  size="small"
                  @press-enter="handleInlineSave(asMessageRow(record))"
                />
                <Button
                  v-if="canInlineEditRow(asMessageRow(record))"
                  :data-testid="`i18n-inline-save-${asMessageRow(record).messageKey}`"
                  html-type="button"
                  :loading="inlineSavingKey === asMessageRow(record).messageKey"
                  size="small"
                  type="primary"
                  @click="handleInlineSave(asMessageRow(record))"
                >
                  {{ translateI18n('ui.i18n.common.save', '保存') }}
                </Button>
              </div>
              <div
                v-if="
                  !isPlatformScope &&
                  asMessageRow(record).source === 'PLATFORM' &&
                  asMessageRow(record).platformValue
                "
                class="truncate text-[11px] text-muted-foreground"
              >
                {{ asMessageRow(record).platformValue }}
              </div>
            </div>
          </template>

          <template v-else-if="column.key === 'updateTime'">
            <span class="font-mono text-xs tabular-nums text-muted-foreground">
              {{ asMessageRow(record).updateTime || '--' }}
            </span>
          </template>

          <template v-else-if="column.key === 'actions'">
            <div
              class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Button
                v-if="
                  !isPlatformScope &&
                  asMessageRow(record).source === 'PLATFORM' &&
                  canInlineSavePermission
                "
                :data-testid="`i18n-override-btn-${asMessageRow(record).messageKey}`"
                html-type="button"
                size="small"
                type="link"
                @click="openOverrideModal(asMessageRow(record))"
              >
                {{ translateI18n('ui.i18n.msg.override', '租户覆写') }}
              </Button>

              <Button
                v-if="
                  asMessageRow(record).canEdit &&
                  asMessageRow(record).id &&
                  canUpdateMessage
                "
                html-type="button"
                size="small"
                type="link"
                @click="openEditModal(asMessageRow(record))"
              >
                {{ translateI18n('ui.i18n.common.edit', '编辑') }}
              </Button>

              <Button
                v-if="
                  !isPlatformScope &&
                  (asMessageRow(record).canRestoreBaseline ||
                    asMessageRow(record).source === 'OVERRIDE') &&
                  canDeleteMessage
                "
                :data-testid="`i18n-restore-baseline-btn-${asMessageRow(record).messageKey}`"
                html-type="button"
                size="small"
                type="link"
                @click="handleRestoreBaseline(asMessageRow(record))"
              >
                {{ translateI18n('ui.i18n.msg.restoreBaseline', '还原基线') }}
              </Button>

              <Button
                v-else-if="
                  (isPlatformScope ||
                    asMessageRow(record).source === 'TENANT_ONLY') &&
                  asMessageRow(record).canEdit &&
                  asMessageRow(record).id &&
                  canDeleteMessage
                "
                danger
                html-type="button"
                size="small"
                type="link"
                @click="handleDeleteMessage(asMessageRow(record))"
              >
                {{ translateI18n('ui.i18n.common.delete', '删除') }}
              </Button>
            </div>
          </template>
        </template>
      </Table>
    </div>

    <I18nMessageFormModal
      v-model:open="formModalOpen"
      :default-locale-code="query.targetLocale"
      :languages="languages"
      :mode="formModalMode"
      :target-row="activeTargetRow"
      @saved="handleFormSaved"
    />

    <I18nJsonImportModal
      v-model:open="jsonImportOpen"
      :default-locale-code="query.targetLocale"
      :languages="languages"
      @imported="handleJsonImported"
    />

    <I18nJsonExportModal
      v-model:open="jsonExportOpen"
      :default-locale-code="query.targetLocale"
      :is-tenant-scope="!isPlatformScope"
      :languages="languages"
    />

    <I18nExcelImportModal
      v-model:open="excelImportOpen"
      :base-locale-code="query.baseLocale"
      :default-locale-code="query.targetLocale"
      :languages="languages"
      @imported="handleExcelImported"
    />
  </div>
</template>
