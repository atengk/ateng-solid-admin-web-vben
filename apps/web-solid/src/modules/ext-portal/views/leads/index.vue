<script lang="ts" setup>
import type {
  PortalLeadPageItemVO,
  PortalLeadStatus,
  PortalLeadType,
  PortalRecipientOptionVO,
} from '../../api/portal';

import { computed, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  message,
  Modal,
  Select,
  Table,
  Tag,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  deletePortalLeadsApi,
  exportPortalLeadsExcelApi,
  getPortalLeadPageApi,
  listPortalRecipientsApi,
} from '../../api/portal';
import PortalLeadDetailDrawer from '../../components/portal-lead-detail-drawer.vue';
import {
  PORTAL_LEAD_STATUS_META,
  PORTAL_LEAD_TYPE_META,
  PORTAL_PERMS,
  resolvePortalErrorMessage,
} from '../../portal-helper';

/**
 * VBen 门户商机留资线索台账视图（菜单 `70600`，`ext/portal/leads/index`）：
 * 列表按服务端脱敏规范展示手机号与邮箱，支持完整手机号/完整邮箱精确查询、
 * Fesod 脱敏 Excel 流式导出、右侧明文详情抽屉（ADR-0007）与只追加跟进留痕。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalLeads' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canList = computed(() => hasAccessByCodes([PORTAL_PERMS.leadList]));
const canDetail = computed(() => hasAccessByCodes([PORTAL_PERMS.leadDetail]));
const canFollow = computed(() => hasAccessByCodes([PORTAL_PERMS.leadFollow]));
const canRemove = computed(() => hasAccessByCodes([PORTAL_PERMS.leadDelete]));
const canExport = computed(() => hasAccessByCodes([PORTAL_PERMS.leadExport]));

const loading = ref(false);
const exporting = ref(false);
const records = ref<PortalLeadPageItemVO[]>([]);
const total = ref(0);
const selectedRowKeys = ref<string[]>([]);
const recipients = ref<PortalRecipientOptionVO[]>([]);

const detailDrawerOpen = ref(false);
const activeLeadId = ref<null | string>(null);

const query = reactive<{
  assigneeUserId?: string;
  createTimeEnd: string;
  createTimeStart: string;
  current: number;
  email: string;
  keyword: string;
  leadType?: string;
  phone: string;
  size: number;
  status?: string;
}>({
  assigneeUserId: undefined,
  createTimeEnd: '',
  createTimeStart: '',
  current: 1,
  email: '',
  keyword: '',
  leadType: undefined,
  phone: '',
  size: 15,
  status: undefined,
});

const statusOptions = (
  Object.entries(PORTAL_LEAD_STATUS_META) as Array<
    [PortalLeadStatus, { label: string }]
  >
).map(([value, meta]) => ({ label: meta.label, value }));

const leadTypeOptions = (
  Object.entries(PORTAL_LEAD_TYPE_META) as Array<
    [PortalLeadType, { label: string }]
  >
).map(([value, meta]) => ({ label: meta.label, value }));

const recipientOptions = computed(() =>
  recipients.value.map((item) => ({
    label: item.nickname
      ? `${item.nickname} (${item.username})`
      : item.username,
    value: item.userId,
  })),
);

const columns = [
  { key: 'contact', title: '联系人 / 企业' },
  { key: 'leadType', title: '线索类型', width: 100 },
  { key: 'contactInfo', title: '联系方式（脱敏）', width: 210 },
  { key: 'status', title: '跟进状态', width: 100 },
  { key: 'assignee', title: '跟进人', width: 110 },
  { key: 'source', title: '来源与时间', width: 180 },
  { key: 'actions', title: '操作', width: 150 },
];

function buildQueryParams() {
  return {
    assigneeUserId: query.assigneeUserId || undefined,
    createTimeEnd: query.createTimeEnd.trim() || undefined,
    createTimeStart: query.createTimeStart.trim() || undefined,
    current: query.current,
    email: query.email.trim() || undefined,
    keyword: query.keyword.trim() || undefined,
    leadType: query.leadType || undefined,
    phone: query.phone.trim() || undefined,
    size: query.size,
    status: query.status || undefined,
  };
}

async function fetchRecipients(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    recipients.value = [];
    return;
  }
  try {
    recipients.value = await listPortalRecipientsApi('', 50);
  } catch {
    recipients.value = [];
  }
}

async function fetchLeads(): Promise<void> {
  if (!extensionEnabled.value || !canList.value) {
    return;
  }
  loading.value = true;
  try {
    const page = await getPortalLeadPageApi(buildQueryParams());
    records.value = page.records;
    total.value = page.total;
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载商机留资列表失败'));
  } finally {
    loading.value = false;
  }
}

function handleSearch(): void {
  query.current = 1;
  void fetchLeads();
}

function handleReset(): void {
  query.status = undefined;
  query.leadType = undefined;
  query.assigneeUserId = undefined;
  query.keyword = '';
  query.phone = '';
  query.email = '';
  query.createTimeStart = '';
  query.createTimeEnd = '';
  query.current = 1;
  void fetchLeads();
}

function handlePageChange(page: number, pageSize: number): void {
  query.current = page;
  query.size = pageSize;
  void fetchLeads();
}

function openDetail(row: PortalLeadPageItemVO): void {
  activeLeadId.value = row.id;
  detailDrawerOpen.value = true;
}

async function handleExportExcel(): Promise<void> {
  if (!canExport.value || exporting.value) {
    return;
  }
  exporting.value = true;
  try {
    const fileName = await exportPortalLeadsExcelApi(buildQueryParams());
    message.success(`已导出脱敏留资台账：${fileName}`);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '导出留资 Excel 失败'));
  } finally {
    exporting.value = false;
  }
}

function handleDeleteIds(ids: string[], label: string): void {
  if (ids.length === 0) {
    return;
  }
  Modal.confirm({
    content: `确认逻辑删除${label}？`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除留资线索确认',
    async onOk() {
      try {
        await deletePortalLeadsApi(ids);
        message.success('所选留资线索已删除');
        selectedRowKeys.value = [];
        await fetchLeads();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除留资线索失败'));
      }
    },
  });
}

onMounted(() => {
  void fetchRecipients();
  void fetchLeads();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-3 overflow-y-auto rounded-lg border p-4"
      data-testid="ext-portal-leads-page"
    >
      <Alert
        v-if="!extensionEnabled"
        show-icon
        title="当前租户尚未启用「门户管理 (portal)」扩展能力。"
        type="warning"
        variant="outlined"
      />
      <Alert
        v-else-if="!canList"
        show-icon
        title="您当前缺少留资线索查看权限（ext:portal:lead:list）。"
        type="warning"
        variant="outlined"
      />

      <template v-else>
        <!-- 多条件筛选区（含完整手机/完整邮箱精确查询） -->
        <div class="flex flex-wrap items-center gap-2">
          <Select
            v-model:value="query.status"
            allow-clear
            class="w-32"
            :options="statusOptions"
            placeholder="跟进状态"
          />
          <Select
            v-model:value="query.leadType"
            allow-clear
            class="w-32"
            :options="leadTypeOptions"
            placeholder="线索类型"
          />
          <Select
            v-model:value="query.assigneeUserId"
            allow-clear
            class="w-44"
            :options="recipientOptions"
            placeholder="按跟进人筛选"
          />
          <Input
            v-model:value="query.keyword"
            allow-clear
            class="w-44"
            placeholder="联系人/公司关键词"
            @press-enter="handleSearch"
          />
          <Input
            v-model:value="query.phone"
            allow-clear
            class="w-44"
            data-testid="portal-leads-phone-input"
            placeholder="完整手机号精确查"
            @press-enter="handleSearch"
          />
          <Input
            v-model:value="query.email"
            allow-clear
            class="w-48"
            data-testid="portal-leads-email-input"
            placeholder="完整邮箱精确查"
            @press-enter="handleSearch"
          />
          <Input
            v-model:value="query.createTimeStart"
            allow-clear
            class="w-44"
            placeholder="开始时间 YYYY-MM-DD"
          />
          <Input
            v-model:value="query.createTimeEnd"
            allow-clear
            class="w-44"
            placeholder="结束时间 YYYY-MM-DD"
          />
          <Button
            data-testid="portal-leads-search-btn"
            html-type="button"
            type="primary"
            @click="handleSearch"
          >
            查询
          </Button>
          <Button html-type="button" @click="handleReset">重置</Button>
        </div>

        <!-- 工具栏 -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-muted-foreground text-xs">
            列表与导出 Excel
            均默认脱敏保护；点击「详情与跟进」查看明文联系信息（ADR-0007）。
          </span>
          <div class="flex items-center gap-2">
            <Button
              v-if="canRemove && selectedRowKeys.length > 0"
              danger
              html-type="button"
              size="small"
              @click="
                handleDeleteIds(
                  selectedRowKeys,
                  `选中的 ${selectedRowKeys.length} 条留资线索`,
                )
              "
            >
              批量删除 ({{ selectedRowKeys.length }})
            </Button>
            <Button
              v-if="canExport"
              data-testid="portal-leads-export-btn"
              html-type="button"
              :loading="exporting"
              size="small"
              @click="handleExportExcel"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:download" />
              </template>
              导出脱敏 Excel
            </Button>
          </div>
        </div>

        <!-- 留资线索台账 -->
        <Table
          bordered
          :columns="columns"
          :data-source="records"
          :loading="loading"
          :locale="{ emptyText: '暂无商机留资记录' }"
          :pagination="{
            current: query.current,
            onChange: handlePageChange,
            pageSize: query.size,
            showSizeChanger: true,
            total,
          }"
          row-key="id"
          :row-selection="
            canRemove
              ? {
                  onChange: (keys) => (selectedRowKeys = keys.map(String)),
                  selectedRowKeys,
                }
              : undefined
          "
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'contact'">
              <div class="flex flex-col">
                <span class="text-foreground text-xs font-medium">
                  {{ (record as PortalLeadPageItemVO).contactName }}
                </span>
                <span class="text-muted-foreground text-[11px]">
                  {{ (record as PortalLeadPageItemVO).companyName || '--' }}
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'leadType'">
              <Tag
                :color="
                  PORTAL_LEAD_TYPE_META[
                    ((record as PortalLeadPageItemVO)
                      .leadType as PortalLeadType) || 'OTHER'
                  ]?.color ?? 'default'
                "
              >
                {{
                  PORTAL_LEAD_TYPE_META[
                    ((record as PortalLeadPageItemVO)
                      .leadType as PortalLeadType) || 'OTHER'
                  ]?.label ?? (record as PortalLeadPageItemVO).leadType
                }}
              </Tag>
            </template>

            <template v-else-if="column.key === 'contactInfo'">
              <div class="flex flex-col font-mono text-xs">
                <span>{{
                  (record as PortalLeadPageItemVO).phone || '--'
                }}</span>
                <span class="text-muted-foreground">
                  {{ (record as PortalLeadPageItemVO).email || '--' }}
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'status'">
              <Tag
                :color="
                  PORTAL_LEAD_STATUS_META[
                    ((record as PortalLeadPageItemVO)
                      .status as PortalLeadStatus) || 'NEW'
                  ]?.color ?? 'default'
                "
              >
                {{
                  PORTAL_LEAD_STATUS_META[
                    ((record as PortalLeadPageItemVO)
                      .status as PortalLeadStatus) || 'NEW'
                  ]?.label ?? (record as PortalLeadPageItemVO).status
                }}
              </Tag>
            </template>

            <template v-else-if="column.key === 'assignee'">
              <span class="text-xs">
                {{ (record as PortalLeadPageItemVO).assigneeName || '待指派' }}
              </span>
            </template>

            <template v-else-if="column.key === 'source'">
              <div class="flex flex-col font-mono text-[11px]">
                <span class="truncate">
                  {{ (record as PortalLeadPageItemVO).sourcePage || '--' }}
                </span>
                <span class="text-muted-foreground">
                  {{ (record as PortalLeadPageItemVO).createTime || '--' }}
                </span>
              </div>
            </template>

            <template v-else-if="column.key === 'actions'">
              <div class="flex items-center gap-1">
                <Button
                  v-if="canDetail"
                  :data-testid="`portal-lead-detail-${(record as PortalLeadPageItemVO).id}`"
                  html-type="button"
                  size="small"
                  type="link"
                  @click="openDetail(record as PortalLeadPageItemVO)"
                >
                  详情与跟进
                </Button>
                <Button
                  v-if="canRemove"
                  danger
                  html-type="button"
                  size="small"
                  type="link"
                  @click="
                    handleDeleteIds(
                      [(record as PortalLeadPageItemVO).id],
                      `联系人「${(record as PortalLeadPageItemVO).contactName}」的留资线索`,
                    )
                  "
                >
                  删除
                </Button>
              </div>
            </template>
          </template>
        </Table>
      </template>
    </div>

    <PortalLeadDetailDrawer
      v-model:open="detailDrawerOpen"
      :can-assign="canFollow"
      :can-follow="canFollow"
      :lead-id="activeLeadId"
      @updated="fetchLeads"
    />
  </Page>
</template>
