<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocSealPageItemVO,
  DocSealPageQuery,
  DocumentSealScope,
} from '../api/document';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  message,
  Modal,
  RadioButton,
  RadioGroup,
  Switch,
  Tag,
} from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';

import {
  deleteDocSealsApi,
  DOC_PERMS,
  fetchDocSealImageBlobApi,
  getDocSealPageApi,
  updateDocSealStatusApi,
} from '../api/document';
import {
  createDocSealColumns,
  createDocSealSearchSchema,
} from '../document-config';
import {
  DEFAULT_VISUAL_SEAL_DISCLAIMER,
  normalizeSealSearchQuery,
  resolveDocErrorMessage,
  resolveSealScopeLabel,
} from '../document-helper';
import DocSealFormDrawer from './doc-seal-form-drawer.vue';

/**
 * VBen 视觉印章库页签（Tab 2）：
 * 顶部常驻非法定电子签名合规警示横幅，双视角分组（租户公章 / 个人签名章），
 * 缩略图统一经同源 Blob API 拉取并按生命周期确定性 revokeObjectURL。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocSealTab' });

const props = defineProps<{
  /** 文档中心能力快照。 */
  capabilities: DocCapabilitiesVO;
}>();

const { hasAccessByCodes } = useAccess();
const canAddSeal = computed(
  () =>
    hasAccessByCodes([DOC_PERMS.SEAL_MANAGE]) ||
    hasAccessByCodes([DOC_PERMS.SEAL_PERSONAL]),
);
const disclaimerText = computed(
  () =>
    props.capabilities.visualSealDisclaimer || DEFAULT_VISUAL_SEAL_DISCLAIMER,
);

const scopeFilter = ref<'ALL' | DocumentSealScope>('ALL');
const statusUpdatingId = ref('');
const sealThumbUrls = ref<Record<string, string>>({});
let thumbFetchController: AbortController | null = null;

const [SealDrawer, sealDrawerApi] = useVbenDrawer({
  connectedComponent: DocSealFormDrawer,
});

function revokeAllThumbUrls(): void {
  if (thumbFetchController) {
    thumbFetchController.abort();
    thumbFetchController = null;
  }
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    for (const objectUrl of Object.values(sealThumbUrls.value)) {
      URL.revokeObjectURL(objectUrl);
    }
  }
  sealThumbUrls.value = {};
}

async function loadThumbnailsForRows(rows: DocSealPageItemVO[]): Promise<void> {
  revokeAllThumbUrls();
  if (
    rows.length === 0 ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return;
  }
  const controller = new AbortController();
  thumbFetchController = controller;
  const nextMap: Record<string, string> = {};

  await Promise.allSettled(
    rows.map(async (item) => {
      try {
        const blob = await fetchDocSealImageBlobApi(item.id, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        nextMap[item.id] = URL.createObjectURL(blob);
      } catch {
        // 单张缩略图拉取失败不阻断表格展示
      }
    }),
  );

  if (thumbFetchController === controller && !controller.signal.aborted) {
    sealThumbUrls.value = nextMap;
  } else if (
    typeof URL !== 'undefined' &&
    typeof URL.revokeObjectURL === 'function'
  ) {
    for (const objectUrl of Object.values(nextMap)) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

const [Grid, gridApi] = useVbenVxeGrid<DocSealPageItemVO, DocSealPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createDocSealSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createDocSealColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeSealSearchQuery(formValues);
          const query = buildPageQuery(params, {
            ...filters,
            sealScope:
              scopeFilter.value === 'ALL' ? undefined : scopeFilter.value,
          } as Record<string, unknown>);
          const page = await getDocSealPageApi(query as DocSealPageQuery);
          const normalized = normalizePageResponse(page);
          void loadThumbnailsForRows(page.records);
          return normalized;
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'id',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

watch(scopeFilter, () => {
  void gridApi.query();
});

function openCreateDrawer(): void {
  sealDrawerApi
    .setData({
      capabilities: props.capabilities,
      mode: 'create',
      sealItem: null,
    })
    .open();
}

function openEditDrawer(row: DocSealPageItemVO): void {
  sealDrawerApi
    .setData({
      capabilities: props.capabilities,
      mode: 'edit',
      sealItem: row,
    })
    .open();
}

async function handleToggleStatus(
  row: DocSealPageItemVO,
  nextEnabled: boolean,
): Promise<void> {
  if (!row.canManage || statusUpdatingId.value === row.id) {
    return;
  }
  const prev = row.enabled;
  if (prev === nextEnabled) {
    return;
  }
  row.enabled = nextEnabled;
  statusUpdatingId.value = row.id;
  try {
    await updateDocSealStatusApi(row.id, nextEnabled);
    message.success(
      nextEnabled
        ? `已启用印章【${row.sealName}】`
        : `已停用印章【${row.sealName}】`,
    );
    await gridApi.query();
  } catch (error) {
    row.enabled = prev;
    message.error(
      resolveDocErrorMessage(error, '切换印章状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleDeleteSeal(row: DocSealPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除视觉印章【${row.sealName}】（${row.sealCode}）吗？删除后将同时清理底层图片对象，历史已盖章产物不受影响。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteDocSealsApi(row.id);
        message.success(`已删除印章【${row.sealName}】`);
        await gridApi.query();
      } catch (error) {
        message.error(resolveDocErrorMessage(error, '删除视觉印章失败'));
      }
    },
    title: '删除视觉印章确认',
  });
}

onBeforeUnmount(() => {
  revokeAllThumbUrls();
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <Alert
      class="shrink-0"
      :closable="false"
      data-testid="doc-seal-disclaimer"
      role="alert"
      show-icon
      :title="disclaimerText"
      type="warning"
    />

    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="doc-seal-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canAddSeal"
              data-testid="doc-seal-add-btn"
              html-type="button"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              上传印章
            </Button>

            <RadioGroup
              v-model:value="scopeFilter"
              data-testid="doc-seal-scope-tabs"
              size="small"
            >
              <RadioButton value="ALL">全部可见</RadioButton>
              <RadioButton value="TENANT_PUBLIC">企业公章</RadioButton>
              <RadioButton value="PERSONAL">我的个人章</RadioButton>
            </RadioGroup>
          </div>
        </template>

        <template #thumbnail="{ row }">
          <div
            class="border-border bg-muted/30 mx-auto flex h-10 w-10 items-center justify-center overflow-hidden rounded border"
          >
            <img
              v-if="sealThumbUrls[row.id]"
              :alt="row.sealName"
              class="h-full w-full object-contain"
              :data-testid="`doc-seal-preview-img-${row.id}`"
              :src="sealThumbUrls[row.id]"
            />
            <span
              v-else
              class="text-muted-foreground text-[10px]"
              :data-testid="`doc-seal-preview-img-${row.id}`"
            >
              无图
            </span>
          </div>
        </template>

        <template #sealCode="{ row }">
          <span class="text-foreground font-mono text-xs">{{
            row.sealCode
          }}</span>
        </template>

        <template #sealName="{ row }">
          <span class="font-medium">{{ row.sealName }}</span>
        </template>

        <template #sealScope="{ row }">
          <Tag :color="row.sealScope === 'PERSONAL' ? 'success' : 'processing'">
            {{ resolveSealScopeLabel(row.sealScope) }}
          </Tag>
        </template>

        <template #defaultSize="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.defaultWidthPt }} × {{ row.defaultHeightPt }}
          </span>
        </template>

        <template #enabled="{ row }">
          <Switch
            :checked="row.enabled"
            checked-children="启"
            :disabled="!row.canManage || statusUpdatingId === row.id"
            :loading="statusUpdatingId === row.id"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #actions="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="row.canManage"
              class="px-1"
              html-type="button"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              v-if="row.canManage"
              class="px-1"
              danger
              html-type="button"
              size="small"
              type="link"
              @click="handleDeleteSeal(row)"
            >
              删除
            </Button>
            <span v-if="!row.canManage" class="text-muted-foreground text-xs">
              只读
            </span>
          </div>
        </template>
      </Grid>
    </div>

    <SealDrawer @saved="() => gridApi.query()" />
  </div>
</template>
