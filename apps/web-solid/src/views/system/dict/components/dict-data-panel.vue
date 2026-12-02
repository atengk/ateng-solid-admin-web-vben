<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type {
  CommonStatus,
  DictDataQuery,
  DictDataVO,
  DictTypeVO,
} from '#/api';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, Empty, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import {
  createPageResult,
  deleteDictDataApi,
  getDictDataPageApi,
  updateDictDataStatusApi,
} from '#/api';
import { clearDictCache, preloadDicts } from '#/utils';

import {
  createDictDataColumns,
  createDictDataSearchSchema,
} from '../dict-config';
import { resolveDictPreviewTag } from '../dict-helper';
import DictDataFormModal from './dict-data-form-modal.vue';

/**
 * 动态字典右侧明细管理面板：
 * 联动左侧选中字典类型、展示实时样式标签、维护默认互斥项及刷新客户端缓存。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'DictDataPanel' });

const props = defineProps<{
  /** 是否允许平台专属管理操作 */
  platformAccessible: boolean;
  /** 左侧当前选中的字典类型对象 */
  selectedType: DictTypeVO | null;
}>();

const { hasAccessByCodes } = useAccess();

const canCreateDict = computed(
  () => props.platformAccessible && hasAccessByCodes(['system:dict:create']),
);
const canUpdateDict = computed(
  () => props.platformAccessible && hasAccessByCodes(['system:dict:update']),
);
const canDeleteDict = computed(
  () => props.platformAccessible && hasAccessByCodes(['system:dict:delete']),
);
const hasRowActions = computed(
  () => canUpdateDict.value || canDeleteDict.value,
);

const statusUpdatingId = ref('');

const [DataModal, dataModalApi] = useVbenModal({
  connectedComponent: DictDataFormModal,
});

const [Grid, gridApi] = useVbenVxeGrid<DictDataVO, DictDataQuery>({
  formOptions: {
    collapsed: false,
    schema: createDictDataSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createDictDataColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const activeType = props.selectedType?.dictType;
          if (!props.platformAccessible || !activeType) {
            return normalizePageResponse(createPageResult<DictDataVO>());
          }
          const query = buildPageQuery(params, {
            ...formValues,
            dictType: activeType,
          });
          const [page] = await Promise.all([
            getDictDataPageApi(query as DictDataQuery),
            preloadDicts(['commonStatus']),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createDictDataColumns(visible),
  });
});

watch(
  () => props.selectedType?.dictType,
  async (nextType, prevType) => {
    if (!nextType || nextType === prevType || !prevType) {
      return;
    }
    try {
      await gridApi.formApi.reset({
        values: {
          dictLabel: '',
          status: undefined,
        },
      });
      gridApi.formApi.setLatestSubmissionValues({});
      await gridApi.reload({});
    } catch {
      // 切换字典类型时若表格实例已卸载或查询中断，忽略局部重置异常
    }
  },
);

function buildRowTagProps(row: DictDataVO) {
  const preview = resolveDictPreviewTag(
    row.dictLabel,
    row.tagType,
    row.cssClass,
  );
  return {
    class: preview.cssClass,
    color: preview.color,
  };
}

function openCreateModal(): void {
  if (!props.selectedType || !canCreateDict.value) {
    return;
  }
  dataModalApi
    .setData({
      dictType: props.selectedType.dictType,
      mode: 'create',
    })
    .open();
}

function openEditModal(row: DictDataVO): void {
  if (!canUpdateDict.value) {
    return;
  }
  dataModalApi
    .setData({
      dictDataId: row.id,
      dictType: row.dictType,
      mode: 'edit',
    })
    .open();
}

function handleToggleStatus(row: DictDataVO): void {
  if (!canUpdateDict.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}字典项【${row.dictLabel}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateDictDataStatusApi(row.id, nextStatus);
        clearDictCache(row.dictType);
        message.success(`已${actionText}字典项【${row.dictLabel}】`);
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示
      } finally {
        statusUpdatingId.value = '';
      }
    },
    title: '操作确认',
  });
}

function handleDelete(row: DictDataVO): void {
  if (!canDeleteDict.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除字典项【${row.dictLabel}】（键值：${row.dictValue}）吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDictDataApi(row.id);
        clearDictCache(row.dictType);
        message.success(`已删除字典项【${row.dictLabel}】`);
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示
      }
    },
    title: '删除确认',
  });
}

async function handleRefreshActiveCache(): Promise<void> {
  const active = props.selectedType;
  if (!active || !props.platformAccessible) {
    return;
  }
  clearDictCache(active.dictType);
  message.success(`已刷新字典【${active.dictType}】客户端缓存`);
  await gridApi.query();
}

async function handleDataSaved(): Promise<void> {
  await gridApi.query();
}
</script>

<template>
  <div class="flex h-full min-h-0 min-w-0 flex-col gap-3">
    <div
      v-if="selectedType"
      class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
    >
      <div
        class="flex flex-wrap items-center gap-2 text-sm"
        data-testid="dict-active-type-badge"
      >
        <span class="font-medium text-foreground">
          {{ selectedType.dictName }}
        </span>
        <code
          class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
        >
          {{ selectedType.dictType }}
        </code>
        <Tag v-if="selectedType.status === 1" color="default">
          已停用（消费返回空列表）
        </Tag>
      </div>

      <Button
        data-testid="dict-refresh-cache-btn"
        size="small"
        @click="handleRefreshActiveCache"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:refresh" />
        </template>
        刷新字典缓存
      </Button>
    </div>

    <div
      v-if="!selectedType"
      class="flex flex-1 items-center justify-center rounded-md border border-border bg-card p-6"
    >
      <Empty
        description="请先在左侧选择或新增一个字典类型，以查看和维护字典数据"
      />
    </div>

    <Grid v-else class="min-h-0 flex-1">
      <template #toolbar-actions>
        <Button
          v-if="canCreateDict"
          data-testid="dict-data-add-btn"
          type="primary"
          @click="openCreateModal"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:plus" />
          </template>
          新增字典数据
        </Button>
      </template>

      <template #dictLabel="{ row }">
        <Tag v-bind="buildRowTagProps(row)">
          {{ row.dictLabel }}
        </Tag>
      </template>

      <template #dictValue="{ row }">
        <span class="font-mono text-foreground">{{ row.dictValue }}</span>
      </template>

      <template #sort="{ row }">
        <span class="tabular-nums">{{ row.sort }}</span>
      </template>

      <template #isDefault="{ row }">
        <Tag v-if="row.isDefault === 1" color="processing">默认</Tag>
        <span v-else class="text-muted-foreground">--</span>
      </template>

      <template #status="{ row }">
        <Switch
          :checked="row.status === 0"
          :data-testid="`dict-data-status-switch-${row.id}`"
          :disabled="!canUpdateDict"
          :loading="statusUpdatingId === row.id"
          checked-children="启用"
          un-checked-children="停用"
          @change="handleToggleStatus(row)"
        />
      </template>

      <template #actions="{ row }">
        <div class="inline-flex items-center justify-center gap-1">
          <Button
            v-if="canUpdateDict"
            :data-testid="`dict-data-edit-btn-${row.id}`"
            size="small"
            type="link"
            @click="openEditModal(row)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:edit" />
            </template>
            编辑
          </Button>
          <Button
            v-if="canDeleteDict"
            :data-testid="`dict-data-delete-btn-${row.id}`"
            danger
            size="small"
            type="link"
            @click="handleDelete(row)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:delete" />
            </template>
            删除
          </Button>
        </div>
      </template>
    </Grid>

    <DataModal @saved="handleDataSaved" />
  </div>
</template>
