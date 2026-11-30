<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { CommonStatus, DictTypeQuery, DictTypeVO } from '#/api';

import { computed, onActivated, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Alert, Button, message, Modal, Switch } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import {
  createPageResult,
  deleteDictTypesApi,
  getDictTypePageApi,
  updateDictTypeStatusApi,
} from '#/api';
import { clearDictCache, preloadDicts } from '#/utils';

import {
  createDictTypeColumns,
  createDictTypeSearchSchema,
} from '../dict-config';
import { syncSelectedDictType } from '../dict-helper';
import DictTypeFormModal from './dict-type-form-modal.vue';

/**
 * 动态字典左侧字典类型管理面板：
 * 提供字典类型筛选、选中联动右侧、编辑锁定保护及含明细 `102005` 删前守卫提示。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'DictTypePanel' });

const props = defineProps<{
  /** 是否允许平台专属管理操作 */
  platformAccessible: boolean;
}>();

const selectedType = defineModel<DictTypeVO | null>('selectedType', {
  default: null,
});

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

const [TypeModal, typeModalApi] = useVbenModal({
  connectedComponent: DictTypeFormModal,
});

function selectDictType(row: DictTypeVO): void {
  selectedType.value = { ...row };
}

const [Grid, gridApi] = useVbenVxeGrid<DictTypeVO, DictTypeQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createDictTypeSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridEvents: {
    cellClick: ({ row }: { row: DictTypeVO }) => {
      selectDictType(row);
    },
  },
  gridOptions: {
    columns: createDictTypeColumns(hasRowActions.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!props.platformAccessible) {
            selectedType.value = null;
            return normalizePageResponse(createPageResult<DictTypeVO>());
          }
          const query = buildPageQuery(params, formValues);
          const [page] = await Promise.all([
            getDictTypePageApi(query as DictTypeQuery),
            preloadDicts(['commonStatus']),
          ]);
          const normalized = normalizePageResponse(page);
          selectedType.value = syncSelectedDictType(
            normalized.records,
            selectedType.value,
          );
          return normalized;
        },
      },
    },
    rowConfig: { isCurrent: true, isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

watch(hasRowActions, (visible) => {
  gridApi.setGridOptions({
    columns: createDictTypeColumns(visible),
  });
});

watch(
  () => props.platformAccessible,
  (accessible) => {
    if (accessible) {
      void gridApi.query();
    } else {
      selectedType.value = null;
    }
  },
);

let hasActivatedOnce = false;
onActivated(() => {
  if (!hasActivatedOnce) {
    hasActivatedOnce = true;
    return;
  }
  if (props.platformAccessible) {
    void gridApi.query();
  }
});

function openCreateTypeModal(): void {
  if (!canCreateDict.value) {
    return;
  }
  typeModalApi.setData({ mode: 'create' }).open();
}

function openEditTypeModal(row: DictTypeVO): void {
  if (!canUpdateDict.value) {
    return;
  }
  typeModalApi.setData({ dictTypeId: row.id, mode: 'edit' }).open();
}

function handleToggleTypeStatus(row: DictTypeVO): void {
  if (!canUpdateDict.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: CommonStatus = row.status === 0 ? 1 : 0;
  const actionText = nextStatus === 0 ? '启用' : '停用';

  Modal.confirm({
    cancelText: '取消',
    content: `确认要${actionText}字典类型【${row.dictName}】吗？`,
    okText: `确认${actionText}`,
    onOk: async () => {
      statusUpdatingId.value = row.id;
      try {
        await updateDictTypeStatusApi(row.id, nextStatus);
        clearDictCache(row.dictType);
        message.success(`已${actionText}字典类型【${row.dictName}】`);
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

function handleDeleteType(row: DictTypeVO): void {
  if (!canDeleteDict.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除字典类型【${row.dictName}】（${row.dictType}）吗？`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDictTypesApi(row.id);
        clearDictCache(row.dictType);
        message.success(`已删除字典类型【${row.dictName}】`);
        await gridApi.query();
      } catch {
        // 全局拦截器已完成异常提示（含 102005 尚有字典数据阻断提示）
      }
    },
    title: '删除确认',
  });
}

async function handleTypeSaved(): Promise<void> {
  await gridApi.query();
}
</script>

<template>
  <div class="flex h-full min-h-0 min-w-0 flex-col gap-3">
    <Alert
      v-if="!platformAccessible"
      data-testid="dict-platform-guard"
      show-icon
      title="数据字典属平台专属资源，观察他租户视角下仅保留只读消费且已关闭字典维护入口"
      type="warning"
      variant="outlined"
    />

    <Grid class="min-h-0 flex-1">
      <template #toolbar-actions>
        <Button
          v-if="canCreateDict"
          data-testid="dict-type-add-btn"
          type="primary"
          @click="openCreateTypeModal"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:plus" />
          </template>
          新增类型
        </Button>
      </template>

      <template #dictName="{ row }">
        <button
          :class="
            selectedType?.id === row.id
              ? 'font-semibold text-primary'
              : 'font-medium text-foreground hover:text-primary'
          "
          :data-testid="`dict-type-select-${row.id}`"
          class="cursor-pointer border-0 bg-transparent p-0 text-left transition-colors"
          type="button"
          @click.stop="selectDictType(row)"
        >
          {{ row.dictName }}
        </button>
      </template>

      <template #dictType="{ row }">
        <span class="font-mono text-xs text-muted-foreground">
          {{ row.dictType }}
        </span>
      </template>

      <template #status="{ row }">
        <div @click.stop>
          <Switch
            :checked="row.status === 0"
            :data-testid="`dict-type-status-switch-${row.id}`"
            :disabled="!canUpdateDict"
            :loading="statusUpdatingId === row.id"
            checked-children="启用"
            un-checked-children="停用"
            @change="handleToggleTypeStatus(row)"
          />
        </div>
      </template>

      <template #actions="{ row }">
        <div class="inline-flex items-center justify-center gap-1" @click.stop>
          <Button
            v-if="canUpdateDict"
            :data-testid="`dict-type-edit-btn-${row.id}`"
            size="small"
            type="link"
            @click="openEditTypeModal(row)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:edit" />
            </template>
            编辑
          </Button>
          <Button
            v-if="canDeleteDict"
            :data-testid="`dict-type-delete-btn-${row.id}`"
            danger
            size="small"
            type="link"
            @click="handleDeleteType(row)"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:delete" />
            </template>
            删除
          </Button>
        </div>
      </template>
    </Grid>

    <TypeModal @saved="handleTypeSaved" />
  </div>
</template>
