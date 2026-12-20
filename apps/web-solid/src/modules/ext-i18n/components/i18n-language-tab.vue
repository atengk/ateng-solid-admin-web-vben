<script lang="ts" setup>
import type { TableColumnsType } from 'antdv-next';

import type { I18nLanguageVO } from '../api/i18n';

import type { CommonStatus } from '#/api';

import { computed, ref } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Empty,
  message,
  Modal,
  Switch,
  Table,
  Tag,
  Tooltip,
} from 'antdv-next';

import { DEFAULT_TENANT_ID } from '#/api';
import { useTenantStore } from '#/store';

import {
  deleteI18nLanguageApi,
  setDefaultI18nLanguageApi,
  updateI18nLanguageStatusApi,
} from '../api/i18n';
import { useI18nRuntime } from '../composables/use-i18n-runtime';
import {
  I18N_PERMS,
  resolveUnhandledI18nErrorMessage,
  translateI18n,
} from '../i18n-helper';
import I18nLanguageFormModal from './i18n-language-form-modal.vue';

/**
 * 多语言治理 Tab 1 — 全局语种管理：
 * 严格执行“仅平台默认租户非观察态 + `ext:i18n:lang-manage` 可写”双门禁，
 * 普通租户与跨租户观察态只读展示可用语种并提示边界；受保护语种禁用停用/删除并附语义提示。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nLanguageTab' });

const props = defineProps<{
  /** 全量语种列表（由父页面统一拉取同步） */
  languages: I18nLanguageVO[];
  /** 加载中状态 */
  loading: boolean;
}>();

const emit = defineEmits<{
  languagesChanged: [];
  refresh: [];
}>();

const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();
const { refreshPublicLanguages } = useI18nRuntime();

const statusUpdatingId = ref<string>('');
const defaultUpdatingId = ref<string>('');
const modalOpen = ref<boolean>(false);
const modalMode = ref<'create' | 'edit'>('create');
const editingLanguageId = ref<string | undefined>(undefined);

const canManageLanguage = computed<boolean>(
  () =>
    hasAccessByCodes([I18N_PERMS.LANG_MANAGE]) &&
    tenantStore.ownerTenantId === DEFAULT_TENANT_ID &&
    tenantStore.activeTenantId === DEFAULT_TENANT_ID &&
    !tenantStore.isObservingTenant,
);

const enabledLanguageCount = computed<number>(
  () => props.languages.filter((item) => item.status === 0).length,
);

const platformOnlyTip = computed<string>(() =>
  translateI18n(
    'ui.i18n.lang.platformOnlyTip',
    '仅平台默认租户（非观察态）可维护全局语种配置，当前为只读视图',
  ),
);

const columns = computed<TableColumnsType<I18nLanguageVO>>(() => {
  const base: TableColumnsType<I18nLanguageVO> = [
    {
      dataIndex: 'localeCode',
      key: 'localeCode',
      title: translateI18n('ui.i18n.lang.colLocaleCode', '语种编码'),
      width: 150,
    },
    {
      dataIndex: 'displayName',
      ellipsis: true,
      key: 'displayName',
      title: translateI18n('ui.i18n.lang.colDisplayName', '母语展示名称'),
      width: 160,
    },
    {
      dataIndex: 'englishName',
      ellipsis: true,
      key: 'englishName',
      title: translateI18n('ui.i18n.lang.colEnglishName', '英文名称'),
      width: 160,
    },
    {
      align: 'center',
      dataIndex: 'sort',
      key: 'sort',
      title: translateI18n('ui.i18n.lang.colSort', '排序'),
      width: 84,
    },
    {
      align: 'center',
      dataIndex: 'status',
      key: 'status',
      title: translateI18n('ui.i18n.lang.colStatus', '状态'),
      width: 108,
    },
    {
      dataIndex: 'remark',
      ellipsis: true,
      key: 'remark',
      title: translateI18n('ui.i18n.lang.colRemark', '备注'),
    },
  ];
  if (canManageLanguage.value) {
    base.push({
      align: 'center',
      fixed: 'right',
      key: 'actions',
      title: translateI18n('ui.i18n.common.actions', '操作'),
      width: 224,
    });
  }
  return base;
});

function asLanguageRow(record: unknown): I18nLanguageVO {
  return record as I18nLanguageVO;
}

function isStatusSwitchDisabled(row: I18nLanguageVO): boolean {
  if (!canManageLanguage.value || statusUpdatingId.value === row.id) {
    return true;
  }
  if (row.isDefault && row.status === 0) {
    return true;
  }
  return row.status === 0 && enabledLanguageCount.value <= 1;
}

function getStatusSwitchReason(row: I18nLanguageVO): string | undefined {
  if (!canManageLanguage.value) {
    return platformOnlyTip.value;
  }
  if (row.isDefault && row.status === 0) {
    return translateI18n(
      'ui.i18n.lang.defaultProtectedTip',
      '系统默认语种受保护，禁止停用',
    );
  }
  if (row.status === 0 && enabledLanguageCount.value <= 1) {
    return translateI18n(
      'ui.i18n.lang.lastEnabledTip',
      '系统至少须保留一个启用态语种',
    );
  }
  return undefined;
}

function openCreateModal(): void {
  if (!canManageLanguage.value) {
    return;
  }
  modalMode.value = 'create';
  editingLanguageId.value = undefined;
  modalOpen.value = true;
}

function openEditModal(row: I18nLanguageVO): void {
  if (!canManageLanguage.value) {
    return;
  }
  modalMode.value = 'edit';
  editingLanguageId.value = row.id;
  modalOpen.value = true;
}

async function syncAfterLanguageMutation(): Promise<void> {
  await refreshPublicLanguages();
  emit('languagesChanged');
}

async function handleToggleStatus(
  row: I18nLanguageVO,
  enabled: boolean,
): Promise<void> {
  if (isStatusSwitchDisabled(row)) {
    return;
  }
  const nextStatus: CommonStatus = enabled ? 0 : 1;
  if (nextStatus === row.status) {
    return;
  }
  statusUpdatingId.value = row.id;
  try {
    await updateI18nLanguageStatusApi(row.id, nextStatus);
    message.success(
      nextStatus === 0
        ? `已启用语种【${row.displayName}】`
        : `已停用语种【${row.displayName}】`,
    );
    await syncAfterLanguageMutation();
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '切换语种状态失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    statusUpdatingId.value = '';
  }
}

async function handleSetDefault(row: I18nLanguageVO): Promise<void> {
  if (
    !canManageLanguage.value ||
    row.isDefault ||
    row.status !== 0 ||
    defaultUpdatingId.value
  ) {
    return;
  }
  defaultUpdatingId.value = row.id;
  try {
    await setDefaultI18nLanguageApi(row.id);
    message.success(
      `已将【${row.displayName} (${row.localeCode})】设为系统默认语种`,
    );
    await syncAfterLanguageMutation();
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '设置系统默认语种失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    defaultUpdatingId.value = '';
  }
}

function handleDelete(row: I18nLanguageVO): void {
  if (!canManageLanguage.value || row.isDefault) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除语种【${row.displayName}】（${row.localeCode}）吗？若该语种下仍关联词条将被拦截。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteI18nLanguageApi(row.id);
        message.success(`已删除语种【${row.displayName}】`);
        await syncAfterLanguageMutation();
      } catch (error) {
        const msg = resolveUnhandledI18nErrorMessage(
          error,
          '删除语种失败，请确认该语种下无关联词条后重试',
        );
        if (msg) {
          message.error(msg);
        }
      }
    },
    title: '删除语种确认',
  });
}
</script>

<template>
  <div class="bg-card flex h-full min-h-0 flex-col gap-3 rounded-md p-4">
    <Alert
      v-if="!canManageLanguage"
      :closable="false"
      class="shrink-0"
      data-testid="i18n-lang-readonly-banner"
      show-icon
      :title="platformOnlyTip"
      type="info"
      variant="outlined"
    />

    <div class="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <Button
          v-if="canManageLanguage"
          data-testid="i18n-lang-create-btn"
          html-type="button"
          type="primary"
          @click="openCreateModal"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:plus" />
          </template>
          {{ translateI18n('ui.i18n.lang.create', '新增语种') }}
        </Button>
      </div>

      <Button
        html-type="button"
        :loading="loading"
        size="small"
        @click="emit('refresh')"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:refresh" />
        </template>
        {{ translateI18n('ui.i18n.common.refreshList', '刷新列表') }}
      </Button>
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <Table
        bordered
        :columns="columns"
        data-testid="i18n-lang-table"
        :data-source="languages"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #emptyText>
          <Empty
            :description="translateI18n('ui.i18n.lang.empty', '暂无语种配置')"
          />
        </template>

        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'localeCode'">
            <div class="flex items-center gap-1.5">
              <span class="font-mono font-medium text-foreground">
                {{ asLanguageRow(record).localeCode }}
              </span>
              <Tag v-if="asLanguageRow(record).isDefault" color="processing">
                {{ translateI18n('ui.i18n.lang.defaultTag', '默认') }}
              </Tag>
            </div>
          </template>

          <template v-else-if="column.key === 'displayName'">
            <span
              class="font-medium text-foreground"
              :lang="asLanguageRow(record).localeCode"
            >
              {{ asLanguageRow(record).displayName }}
            </span>
          </template>

          <template v-else-if="column.key === 'englishName'">
            <span class="text-muted-foreground">
              {{ asLanguageRow(record).englishName || '--' }}
            </span>
          </template>

          <template v-else-if="column.key === 'sort'">
            <span class="font-mono tabular-nums text-muted-foreground">
              {{ asLanguageRow(record).sort }}
            </span>
          </template>

          <template v-else-if="column.key === 'status'">
            <Tooltip :title="getStatusSwitchReason(asLanguageRow(record))">
              <span class="inline-flex">
                <Switch
                  :aria-label="`${translateI18n('ui.i18n.lang.colStatus', '状态')}: ${asLanguageRow(record).displayName}`"
                  :checked="asLanguageRow(record).status === 0"
                  :checked-children="
                    translateI18n('ui.i18n.lang.statusEnabled', '启用')
                  "
                  :data-testid="`i18n-lang-status-switch-${asLanguageRow(record).localeCode}`"
                  :disabled="isStatusSwitchDisabled(asLanguageRow(record))"
                  :loading="statusUpdatingId === asLanguageRow(record).id"
                  size="small"
                  :un-checked-children="
                    translateI18n('ui.i18n.lang.statusDisabled', '停用')
                  "
                  @update:checked="
                    (val) =>
                      handleToggleStatus(asLanguageRow(record), Boolean(val))
                  "
                />
              </span>
            </Tooltip>
          </template>

          <template v-else-if="column.key === 'remark'">
            <span class="text-xs text-muted-foreground">
              {{ asLanguageRow(record).remark || '--' }}
            </span>
          </template>

          <template v-else-if="column.key === 'actions'">
            <div
              class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Button
                :data-testid="`i18n-lang-default-btn-${asLanguageRow(record).localeCode}`"
                :disabled="
                  asLanguageRow(record).isDefault ||
                  asLanguageRow(record).status !== 0
                "
                html-type="button"
                :loading="defaultUpdatingId === asLanguageRow(record).id"
                size="small"
                type="link"
                @click="handleSetDefault(asLanguageRow(record))"
              >
                {{ translateI18n('ui.i18n.lang.setDefault', '设为默认') }}
              </Button>
              <Button
                html-type="button"
                size="small"
                type="link"
                @click="openEditModal(asLanguageRow(record))"
              >
                {{ translateI18n('ui.i18n.common.edit', '编辑') }}
              </Button>
              <Button
                danger
                :data-testid="`i18n-lang-delete-btn-${asLanguageRow(record).localeCode}`"
                :disabled="asLanguageRow(record).isDefault"
                html-type="button"
                size="small"
                type="link"
                @click="handleDelete(asLanguageRow(record))"
              >
                {{ translateI18n('ui.i18n.common.delete', '删除') }}
              </Button>
            </div>
          </template>
        </template>
      </Table>
    </div>

    <I18nLanguageFormModal
      v-model:open="modalOpen"
      :language-id="editingLanguageId"
      :mode="modalMode"
      @saved="syncAfterLanguageMutation"
    />
  </div>
</template>
