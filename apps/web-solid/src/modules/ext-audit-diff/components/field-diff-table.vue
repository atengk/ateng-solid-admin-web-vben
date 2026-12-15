<script lang="ts" setup>
import type { SegmentedOptions, TableColumnsType } from 'antdv-next';

import type {
  FieldDiffActionMeta,
  FieldDiffChangeType,
  FieldDiffChip,
  FieldDiffExpandMode,
  FieldDiffItem,
  FieldDiffLayout,
  FieldDiffTagType,
  NormalizedFieldDiffRow,
} from '../audit-diff-helper';

import { computed, onUnmounted, ref, watch } from 'vue';

import {
  Button,
  Empty,
  message,
  Modal,
  Segmented,
  Switch,
  Table,
  Tag,
} from 'antdv-next';

import {
  formatFieldDiffPrettyText,
  normalizeFieldDiffRows,
  resolveFieldDiffActionMeta,
  summarizeFieldDiffRows,
} from '../audit-diff-helper';
import FieldDiffCell from './field-diff-cell.vue';

/**
 * 零外部自研组件库原生结构化字段 Diff 对比表格组件（基于 `antdv-next` 与 `@vben/icons` 自建）：
 * 1:1 对称复刻 `split` 四列 / `inline` 三列切换、`onlyChanged` 过滤与汇总统计、
 * 集合芯片、长文本全文对照弹窗及脱敏锁盾防误复制语义，全面适配明暗主题令牌。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'FieldDiffTable' });

const props = withDefaults(
  defineProps<{
    actionColumnLabel?: string;
    actionColumnWidth?: number;
    actionMap?: Partial<
      Record<FieldDiffChangeType, Partial<FieldDiffActionMeta>>
    >;
    bordered?: boolean;
    collapseLength?: number;
    collapseLines?: number;
    copyable?: boolean;
    dialogWidth?: string;
    emptyText?: string;
    emptyValueText?: string;
    expandMode?: FieldDiffExpandMode;
    fieldColumnLabel?: string;
    fieldColumnWidth?: number;
    filteredEmptyText?: string;
    inlineColumnLabel?: string;
    items?: readonly FieldDiffItem[];
    layout?: FieldDiffLayout;
    maxVisibleChips?: number;
    newColumnLabel?: string;
    oldColumnLabel?: string;
    onlyChanged?: boolean;
    onlyChangedLabel?: string;
    redactedText?: string;
    showFieldName?: boolean;
    showLayoutToggle?: boolean;
    showOnlyChangedToggle?: boolean;
    showSummary?: boolean;
    showToolbar?: boolean;
    size?: 'large' | 'middle' | 'small';
    truncatedText?: string;
  }>(),
  {
    actionColumnLabel: '变更动作',
    actionColumnWidth: 112,
    actionMap: undefined,
    bordered: true,
    collapseLength: 120,
    collapseLines: 3,
    copyable: true,
    dialogWidth: '760px',
    emptyText: '暂无字段变更记录',
    emptyValueText: '--',
    expandMode: 'inline',
    fieldColumnLabel: '字段名',
    fieldColumnWidth: 180,
    filteredEmptyText: '当前无发生变更的字段',
    inlineColumnLabel: '变更内容',
    items: () => [],
    layout: 'split',
    maxVisibleChips: 8,
    newColumnLabel: '变更后',
    oldColumnLabel: '变更前',
    onlyChanged: false,
    onlyChangedLabel: '仅看变更字段',
    redactedText: '已脱敏保护',
    showFieldName: true,
    showLayoutToggle: false,
    showOnlyChangedToggle: true,
    showSummary: true,
    showToolbar: true,
    size: 'small',
    truncatedText: '已截断',
  },
);

const emit = defineEmits<{
  copy: [
    payload: {
      fieldLabel: string;
      fieldName: string;
      item: FieldDiffItem;
      side: 'new' | 'old';
      text: string;
    },
  ];
  expandChange: [
    payload: {
      expanded: boolean;
      fieldName: string;
      item: FieldDiffItem;
      mode: FieldDiffExpandMode;
    },
  ];
  'update:layout': [value: FieldDiffLayout];
  'update:onlyChanged': [value: boolean];
}>();

const currentLayout = ref<FieldDiffLayout>(props.layout);
const currentOnlyChanged = ref<boolean>(props.onlyChanged);
const expandedRowMap = ref<Record<string, boolean>>({});
const copiedCellKey = ref('');
const detailDialogOpen = ref(false);
const activeDialogFieldName = ref('');

let copyResetTimer: null | ReturnType<typeof setTimeout> = null;
let copySeq = 0;

watch(
  () => props.layout,
  (nextLayout) => {
    currentLayout.value = nextLayout;
  },
);

watch(
  () => props.onlyChanged,
  (nextOnlyChanged) => {
    currentOnlyChanged.value = nextOnlyChanged;
  },
);

const normalizedRows = computed<NormalizedFieldDiffRow[]>(() =>
  normalizeFieldDiffRows(props.items),
);

const summaryStats = computed(() =>
  summarizeFieldDiffRows(normalizedRows.value),
);

const visibleRows = computed<NormalizedFieldDiffRow[]>(() =>
  currentOnlyChanged.value
    ? normalizedRows.value.filter((row) => row.isChanged)
    : normalizedRows.value,
);

const isFilteredEmpty = computed<boolean>(
  () =>
    normalizedRows.value.length > 0 &&
    visibleRows.value.length === 0 &&
    currentOnlyChanged.value,
);

const activeDialogRow = computed<NormalizedFieldDiffRow | undefined>(() => {
  if (!activeDialogFieldName.value) {
    return undefined;
  }
  return normalizedRows.value.find(
    (row) => row.fieldName === activeDialogFieldName.value,
  );
});

watch(normalizedRows, (rows) => {
  if (
    detailDialogOpen.value &&
    activeDialogFieldName.value &&
    !rows.some((row) => row.fieldName === activeDialogFieldName.value)
  ) {
    detailDialogOpen.value = false;
    activeDialogFieldName.value = '';
  }
});

const dialogOldText = computed<string>(() => {
  const row = activeDialogRow.value;
  if (!row) {
    return props.emptyValueText;
  }
  return formatFieldDiffPrettyText(
    row.raw.oldRawValue,
    row.oldDisplayText,
    props.emptyValueText,
    row.isMasked || row.isRedacted,
    props.redactedText,
  );
});

const dialogNewText = computed<string>(() => {
  const row = activeDialogRow.value;
  if (!row) {
    return props.emptyValueText;
  }
  return formatFieldDiffPrettyText(
    row.raw.newRawValue,
    row.newDisplayText,
    props.emptyValueText,
    row.isMasked || row.isRedacted,
    props.redactedText,
  );
});

const layoutOptions: SegmentedOptions<FieldDiffLayout> = [
  { label: '分列', value: 'split' },
  { label: '紧凑', value: 'inline' },
];

const tableColumns = computed<TableColumnsType>(() => {
  const baseColumns: TableColumnsType = [
    {
      dataIndex: 'fieldLabel',
      key: 'field',
      title: props.fieldColumnLabel,
      width: props.fieldColumnWidth,
    },
    {
      align: 'center',
      dataIndex: 'changeType',
      key: 'action',
      title: props.actionColumnLabel,
      width: props.actionColumnWidth,
    },
  ];

  if (currentLayout.value === 'split') {
    baseColumns.push(
      {
        dataIndex: 'oldDisplayText',
        key: 'oldValue',
        title: props.oldColumnLabel,
      },
      {
        dataIndex: 'newDisplayText',
        key: 'newValue',
        title: props.newColumnLabel,
      },
    );
  } else {
    baseColumns.push({
      dataIndex: 'newDisplayText',
      key: 'inlineValue',
      title: props.inlineColumnLabel,
    });
  }

  return baseColumns;
});

function asNormalizedRow(record: unknown): NormalizedFieldDiffRow {
  return record as NormalizedFieldDiffRow;
}

function resolveTagColor(tagType: FieldDiffTagType): string {
  switch (tagType) {
    case 'danger': {
      return 'error';
    }
    case 'primary': {
      return 'processing';
    }
    case 'redacted':
    case 'warning': {
      return 'warning';
    }
    case 'success': {
      return 'success';
    }
    default: {
      return 'default';
    }
  }
}

function resolveAction(row: NormalizedFieldDiffRow): FieldDiffActionMeta {
  return resolveFieldDiffActionMeta(row.changeType, props.actionMap);
}

function buildMixedChips(row: NormalizedFieldDiffRow): FieldDiffChip[] {
  const mixed: FieldDiffChip[] = [];
  for (const label of row.removedItems) {
    mixed.push({ kind: 'removed', label });
  }
  for (const label of row.addedItems) {
    mixed.push({ kind: 'added', label });
  }
  return mixed;
}

function isRowCopied(rowKey: string, side: 'new' | 'old'): boolean {
  return copiedCellKey.value === `${rowKey}:${side}`;
}

function setOnlyChanged(nextValue: boolean): void {
  currentOnlyChanged.value = nextValue;
  emit('update:onlyChanged', nextValue);
}

function handleSwitchChange(checked: unknown): void {
  setOnlyChanged(Boolean(checked));
}

function setLayout(nextLayout: FieldDiffLayout): void {
  currentLayout.value = nextLayout;
  emit('update:layout', nextLayout);
}

function handleSegmentedChange(value: unknown): void {
  if (value === 'split' || value === 'inline') {
    setLayout(value);
  }
}

function toggleRowExpand(row: NormalizedFieldDiffRow): void {
  const nextExpanded = !expandedRowMap.value[row.rowKey];
  expandedRowMap.value[row.rowKey] = nextExpanded;
  emit('expandChange', {
    expanded: nextExpanded,
    fieldName: row.fieldName,
    item: row.raw,
    mode: props.expandMode,
  });
}

function openDetailDialog(fieldName: string): void {
  const target = normalizedRows.value.find(
    (row) => row.fieldName === fieldName,
  );
  if (!target) {
    return;
  }
  activeDialogFieldName.value = target.fieldName;
  detailDialogOpen.value = true;
  emit('expandChange', {
    expanded: true,
    fieldName: target.fieldName,
    item: target.raw,
    mode: 'dialog',
  });
}

function closeDetailDialog(): void {
  if (!detailDialogOpen.value) {
    return;
  }
  const current = activeDialogRow.value;
  detailDialogOpen.value = false;
  activeDialogFieldName.value = '';
  if (current) {
    emit('expandChange', {
      expanded: false,
      fieldName: current.fieldName,
      item: current.raw,
      mode: 'dialog',
    });
  }
}

function clearCopyTimer(): void {
  if (copyResetTimer !== null) {
    clearTimeout(copyResetTimer);
    copyResetTimer = null;
  }
}

async function copyCellValue(
  row: NormalizedFieldDiffRow,
  side: 'new' | 'old',
): Promise<boolean> {
  if (row.isMasked || row.isRedacted || !props.copyable) {
    return false;
  }
  const text = side === 'old' ? row.oldCopyText : row.newCopyText;
  if (!text) {
    return false;
  }
  const currentSeq = ++copySeq;
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      message.warning('当前环境不支持自动写入剪贴板，请手动选择复制');
      return false;
    }
    await navigator.clipboard.writeText(text);
    if (currentSeq !== copySeq) {
      return false;
    }
    copiedCellKey.value = `${row.rowKey}:${side}`;
    clearCopyTimer();
    copyResetTimer = setTimeout(() => {
      copyResetTimer = null;
      copiedCellKey.value = '';
    }, 2000);
    emit('copy', {
      fieldLabel: row.fieldLabel,
      fieldName: row.fieldName,
      item: row.raw,
      side,
      text,
    });
    message.success('已复制');
    return true;
  } catch {
    if (currentSeq === copySeq) {
      message.error('复制失败，请手动选择文本复制');
    }
    return false;
  }
}

function buildCustomRow(record: unknown): Record<string, unknown> {
  const row = asNormalizedRow(record);
  return {
    'data-testid': `field-diff-row-${row.fieldName}`,
  };
}

onUnmounted(() => {
  copySeq += 1;
  clearCopyTimer();
});

defineExpose({
  closeDetailDialog,
  getVisibleItems: () => visibleRows.value.map((row) => row.raw),
  openDetailDialog,
  setLayout,
  setOnlyChanged,
});
</script>

<template>
  <div
    class="flex flex-col gap-2.5"
    :class="`at-vben-field-diff--${currentLayout}`"
    data-testid="field-diff-table"
  >
    <div
      v-if="showToolbar"
      class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2"
    >
      <div
        v-if="showSummary"
        class="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground"
      >
        <span class="font-medium text-foreground">
          共 {{ summaryStats.total }} 项
        </span>
        <span
          v-if="summaryStats.added > 0"
          class="text-emerald-600 dark:text-emerald-400"
        >
          新增 {{ summaryStats.added }}
        </span>
        <span
          v-if="summaryStats.updated > 0"
          class="text-blue-600 dark:text-blue-400"
        >
          修改 {{ summaryStats.updated }}
        </span>
        <span
          v-if="summaryStats.removed > 0"
          class="text-rose-600 dark:text-rose-400"
        >
          移除 {{ summaryStats.removed }}
        </span>
        <span
          v-if="summaryStats.redacted > 0"
          class="text-amber-600 dark:text-amber-400"
        >
          脱敏保护 {{ summaryStats.redacted }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <Segmented
          v-if="showLayoutToggle"
          data-testid="field-diff-layout-toggle"
          :options="layoutOptions"
          size="small"
          :value="currentLayout"
          @change="handleSegmentedChange"
        />

        <label
          v-if="showOnlyChangedToggle"
          class="inline-flex cursor-pointer items-center gap-1.5 text-xs text-foreground select-none"
        >
          <Switch
            aria-label="仅看变更字段"
            :checked="currentOnlyChanged"
            data-testid="field-diff-only-changed"
            size="small"
            @update:checked="handleSwitchChange"
          />
          <span>{{ onlyChangedLabel }}</span>
        </label>
      </div>
    </div>

    <Table
      :bordered="bordered"
      :columns="tableColumns"
      :custom-row="buildCustomRow"
      :data-source="visibleRows"
      :pagination="false"
      row-key="rowKey"
      :size="size"
    >
      <template #emptyText>
        <div class="py-4">
          <Empty :description="isFilteredEmpty ? filteredEmptyText : emptyText">
            <Button
              v-if="isFilteredEmpty"
              size="small"
              type="primary"
              @click="setOnlyChanged(false)"
            >
              显示全部字段
            </Button>
          </Empty>
        </div>
      </template>

      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'field'">
          <div class="flex flex-col gap-0.5">
            <span class="font-medium text-foreground">
              {{ asNormalizedRow(record).fieldLabel }}
            </span>
            <span
              v-if="showFieldName && asNormalizedRow(record).showSubtitle"
              class="font-mono text-[11px] text-muted-foreground"
            >
              {{ asNormalizedRow(record).fieldName }}
            </span>
            <span
              v-if="asNormalizedRow(record).description"
              class="text-xs text-muted-foreground"
            >
              {{ asNormalizedRow(record).description }}
            </span>
          </div>
        </template>

        <template v-else-if="column.key === 'action'">
          <Tag
            class="m-0"
            :color="
              resolveTagColor(resolveAction(asNormalizedRow(record)).tagType)
            "
          >
            {{ resolveAction(asNormalizedRow(record)).label }}
          </Tag>
        </template>

        <template v-else-if="column.key === 'oldValue'">
          <FieldDiffCell
            :chips="asNormalizedRow(record).removedItems"
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copy-text="asNormalizedRow(record).oldCopyText"
            :copyable="copyable"
            :display-text="asNormalizedRow(record).oldDisplayText"
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'old')"
            :is-masked="asNormalizedRow(record).isMasked"
            :is-redacted="asNormalizedRow(record).isRedacted"
            :max-visible-chips="maxVisibleChips"
            :redacted-text="redactedText"
            side="old"
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @copy="copyCellValue(asNormalizedRow(record), 'old')"
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />
        </template>

        <template v-else-if="column.key === 'newValue'">
          <FieldDiffCell
            :chips="asNormalizedRow(record).addedItems"
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copy-text="asNormalizedRow(record).newCopyText"
            :copyable="copyable"
            :display-text="asNormalizedRow(record).newDisplayText"
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'new')"
            :is-masked="asNormalizedRow(record).isMasked"
            :is-redacted="asNormalizedRow(record).isRedacted"
            :max-visible-chips="maxVisibleChips"
            :redacted-text="redactedText"
            side="new"
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @copy="copyCellValue(asNormalizedRow(record), 'new')"
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />
        </template>

        <template v-else-if="column.key === 'inlineValue'">
          <FieldDiffCell
            v-if="
              asNormalizedRow(record).addedItems.length > 0 ||
              asNormalizedRow(record).removedItems.length > 0
            "
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copy-text="
              asNormalizedRow(record).newCopyText ||
              asNormalizedRow(record).oldCopyText
            "
            :copyable="copyable"
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            :is-copied="
              isRowCopied(
                asNormalizedRow(record).rowKey,
                asNormalizedRow(record).newCopyText ? 'new' : 'old',
              )
            "
            :is-masked="asNormalizedRow(record).isMasked"
            :is-redacted="asNormalizedRow(record).isRedacted"
            :max-visible-chips="maxVisibleChips"
            :mixed-chips="buildMixedChips(asNormalizedRow(record))"
            :redacted-text="redactedText"
            :side="
              asNormalizedRow(record).addedItems.length > 0 ? 'new' : 'old'
            "
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @copy="
              copyCellValue(
                asNormalizedRow(record),
                asNormalizedRow(record).newCopyText ? 'new' : 'old',
              )
            "
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />

          <FieldDiffCell
            v-else-if="asNormalizedRow(record).isRedacted"
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copyable="false"
            :display-text="
              asNormalizedRow(record).newDisplayText ||
              asNormalizedRow(record).oldDisplayText
            "
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            is-masked
            is-redacted
            :redacted-text="redactedText"
            side="new"
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />

          <FieldDiffCell
            v-else-if="asNormalizedRow(record).changeType === 'ADDED'"
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copy-text="asNormalizedRow(record).newCopyText"
            :copyable="copyable"
            :display-text="asNormalizedRow(record).newDisplayText"
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'new')"
            :is-masked="asNormalizedRow(record).isMasked"
            :redacted-text="redactedText"
            side="new"
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @copy="copyCellValue(asNormalizedRow(record), 'new')"
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />

          <FieldDiffCell
            v-else-if="asNormalizedRow(record).changeType === 'REMOVED'"
            :collapse-length="collapseLength"
            :collapse-lines="collapseLines"
            :copy-text="asNormalizedRow(record).oldCopyText"
            :copyable="copyable"
            :display-text="asNormalizedRow(record).oldDisplayText"
            :empty-value-text="emptyValueText"
            :expand-mode="expandMode"
            :expanded="Boolean(expandedRowMap[asNormalizedRow(record).rowKey])"
            :field-label="asNormalizedRow(record).fieldLabel"
            :field-name="asNormalizedRow(record).fieldName"
            :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'old')"
            :is-masked="asNormalizedRow(record).isMasked"
            :redacted-text="redactedText"
            side="old"
            :truncated="asNormalizedRow(record).truncated"
            :truncated-text="truncatedText"
            @copy="copyCellValue(asNormalizedRow(record), 'old')"
            @open-dialog="openDetailDialog(asNormalizedRow(record).fieldName)"
            @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
          />

          <div v-else class="flex min-w-0 flex-wrap items-center gap-2">
            <div class="min-w-0 flex-1">
              <FieldDiffCell
                :collapse-length="collapseLength"
                :collapse-lines="collapseLines"
                :copy-text="asNormalizedRow(record).oldCopyText"
                :copyable="copyable"
                :display-text="asNormalizedRow(record).oldDisplayText"
                :empty-value-text="emptyValueText"
                :expand-mode="expandMode"
                :expanded="
                  Boolean(expandedRowMap[asNormalizedRow(record).rowKey])
                "
                :field-label="asNormalizedRow(record).fieldLabel"
                :field-name="asNormalizedRow(record).fieldName"
                :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'old')"
                :is-masked="asNormalizedRow(record).isMasked"
                :redacted-text="redactedText"
                side="old"
                :truncated="false"
                :truncated-text="truncatedText"
                @copy="copyCellValue(asNormalizedRow(record), 'old')"
                @open-dialog="
                  openDetailDialog(asNormalizedRow(record).fieldName)
                "
                @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
              />
            </div>
            <span
              aria-hidden="true"
              class="shrink-0 text-xs text-muted-foreground"
            >
              ➔
            </span>
            <div class="min-w-0 flex-1">
              <FieldDiffCell
                :collapse-length="collapseLength"
                :collapse-lines="collapseLines"
                :copy-text="asNormalizedRow(record).newCopyText"
                :copyable="copyable"
                :display-text="asNormalizedRow(record).newDisplayText"
                :empty-value-text="emptyValueText"
                :expand-mode="expandMode"
                :expanded="
                  Boolean(expandedRowMap[asNormalizedRow(record).rowKey])
                "
                :field-label="asNormalizedRow(record).fieldLabel"
                :field-name="asNormalizedRow(record).fieldName"
                :is-copied="isRowCopied(asNormalizedRow(record).rowKey, 'new')"
                :is-masked="asNormalizedRow(record).isMasked"
                :redacted-text="redactedText"
                side="new"
                :truncated="asNormalizedRow(record).truncated"
                :truncated-text="truncatedText"
                @copy="copyCellValue(asNormalizedRow(record), 'new')"
                @open-dialog="
                  openDetailDialog(asNormalizedRow(record).fieldName)
                "
                @toggle-expand="toggleRowExpand(asNormalizedRow(record))"
              />
            </div>
          </div>
        </template>
      </template>
    </Table>

    <Modal
      v-model:open="detailDialogOpen"
      destroy-on-hidden
      :footer="null"
      :title="
        activeDialogRow
          ? `${activeDialogRow.fieldLabel} - 变更详情对照`
          : '变更详情对照'
      "
      :width="dialogWidth"
      @cancel="closeDetailDialog"
    >
      <div
        v-if="activeDialogRow"
        class="flex flex-col gap-3"
        data-testid="field-diff-detail-dialog"
      >
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-mono text-xs text-muted-foreground">
            {{ activeDialogRow.fieldName }}
          </span>
          <Tag
            class="m-0"
            :color="resolveTagColor(resolveAction(activeDialogRow).tagType)"
          >
            {{ resolveAction(activeDialogRow).label }}
          </Tag>
          <Tag v-if="activeDialogRow.truncated" class="m-0" color="warning">
            {{ truncatedText }}（服务端已截断）
          </Tag>
        </div>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div
            class="flex flex-col gap-1.5 rounded-md border border-border p-2.5"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-muted-foreground">
                {{ oldColumnLabel }}
              </span>
              <Button
                v-if="
                  copyable &&
                  !activeDialogRow.isMasked &&
                  !activeDialogRow.isRedacted &&
                  activeDialogRow.oldCopyText
                "
                size="small"
                type="link"
                @click="copyCellValue(activeDialogRow, 'old')"
              >
                {{
                  isRowCopied(activeDialogRow.rowKey, 'old')
                    ? '✓ 已复制'
                    : '复制'
                }}
              </Button>
            </div>
            <pre
              class="m-0 max-h-[360px] overflow-auto rounded bg-muted/30 p-2.5 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground"
              >{{ dialogOldText }}</pre>
          </div>

          <div
            class="flex flex-col gap-1.5 rounded-md border border-border p-2.5"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-muted-foreground">
                {{ newColumnLabel }}
              </span>
              <Button
                v-if="
                  copyable &&
                  !activeDialogRow.isMasked &&
                  !activeDialogRow.isRedacted &&
                  activeDialogRow.newCopyText
                "
                size="small"
                type="link"
                @click="copyCellValue(activeDialogRow, 'new')"
              >
                {{
                  isRowCopied(activeDialogRow.rowKey, 'new')
                    ? '✓ 已复制'
                    : '复制'
                }}
              </Button>
            </div>
            <pre
              class="m-0 max-h-[360px] overflow-auto rounded bg-muted/30 p-2.5 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground"
              >{{ dialogNewText }}</pre>
          </div>
        </div>
      </div>
    </Modal>
  </div>
</template>
