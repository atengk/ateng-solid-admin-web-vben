<script lang="ts" setup>
import type {
  PortalLeadActionType,
  PortalLeadDetailVO,
  PortalLeadStatus,
  PortalLeadType,
  PortalRecipientOptionVO,
} from '../api/portal';

import { computed, reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Drawer,
  Empty,
  message,
  Select,
  Spin,
  Tag,
  TextArea,
} from 'antdv-next';

import {
  followPortalLeadApi,
  getPortalLeadDetailApi,
  listPortalRecipientsApi,
} from '../api/portal';
import {
  PORTAL_LEAD_ACTION_META,
  PORTAL_LEAD_STATUS_META,
  PORTAL_LEAD_TYPE_META,
  resolvePortalErrorMessage,
} from '../portal-helper';

/**
 * VBen 门户商机留资详情与只追加跟进抽屉（ADR-0007）：
 * 详情接口直接返回明文手机/邮箱供授权坐席一键联系与复制；
 * 支持状态流转、在职跟进人指派与备注提交，时间线按严格只追加模式展示且不提供任何编辑或删除入口。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalLeadDetailDrawer' });

const props = withDefaults(
  defineProps<{
    canAssign?: boolean;
    canFollow?: boolean;
    leadId?: null | string;
    open: boolean;
  }>(),
  {
    canAssign: false,
    canFollow: false,
    leadId: null,
  },
);

const emit = defineEmits<{
  updated: [detail: PortalLeadDetailVO];
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const submitting = ref(false);
const submitError = ref('');
const detail = ref<null | PortalLeadDetailVO>(null);
const recipients = ref<PortalRecipientOptionVO[]>([]);
const recipientsLoading = ref(false);

const followForm = reactive<{
  assigneeUserId: null | string;
  content: string;
  status: null | PortalLeadStatus;
}>({
  assigneeUserId: null,
  content: '',
  status: null,
});

const statusOptions = (
  Object.entries(PORTAL_LEAD_STATUS_META) as Array<
    [PortalLeadStatus, { label: string }]
  >
).map(([value, meta]) => ({
  label: meta.label,
  value,
}));

const recipientOptions = computed(() =>
  recipients.value.map((item) => ({
    label: item.nickname
      ? `${item.nickname} (${item.username})${item.deptName ? ` · ${item.deptName}` : ''}`
      : item.username,
    value: item.userId,
  })),
);

function resolveTypeMeta(leadType?: string) {
  return (
    PORTAL_LEAD_TYPE_META[(leadType as PortalLeadType) || 'OTHER'] ??
    PORTAL_LEAD_TYPE_META.OTHER
  );
}

function resolveStatusMeta(status?: string) {
  return (
    PORTAL_LEAD_STATUS_META[(status as PortalLeadStatus) || 'NEW'] ??
    PORTAL_LEAD_STATUS_META.NEW
  );
}

function resolveActionMeta(actionType?: string) {
  return (
    PORTAL_LEAD_ACTION_META[
      (actionType as PortalLeadActionType) || 'FOLLOW_NOTE'
    ] ?? PORTAL_LEAD_ACTION_META.FOLLOW_NOTE
  );
}

async function fetchRecipients(keyword = ''): Promise<void> {
  if (!props.canAssign) {
    return;
  }
  recipientsLoading.value = true;
  try {
    recipients.value = await listPortalRecipientsApi(keyword, 50);
  } catch {
    recipients.value = [];
  } finally {
    recipientsLoading.value = false;
  }
}

async function fetchDetail(): Promise<void> {
  if (!props.leadId) {
    detail.value = null;
    return;
  }
  loading.value = true;
  submitError.value = '';
  try {
    const data = await getPortalLeadDetailApi(props.leadId);
    detail.value = data;
    followForm.status = (data.status as PortalLeadStatus) || 'NEW';
    followForm.assigneeUserId = data.assigneeUserId ?? null;
    followForm.content = '';
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '加载留资详情失败');
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    loading.value = false;
  }
}

async function handleCopyContact(text: string, label: string): Promise<void> {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard?.writeText(text);
    message.success(`已复制${label}`);
  } catch {
    message.warning('自动复制失败，请手动选中复制');
  }
}

async function handleSubmitFollow(): Promise<void> {
  if (!detail.value || submitting.value) {
    return;
  }
  submitError.value = '';
  const hasStatusChange =
    props.canFollow &&
    followForm.status &&
    followForm.status !== detail.value.status;
  const hasAssignChange =
    props.canAssign &&
    (followForm.assigneeUserId || null) !==
      (detail.value.assigneeUserId || null);
  const content = followForm.content.trim();

  if (!hasStatusChange && !hasAssignChange && !content) {
    submitError.value = '请修改状态、指派跟进人或填写本次跟进备注后再提交';
    return;
  }

  submitting.value = true;
  try {
    const updated = await followPortalLeadApi(detail.value.id, {
      assigneeUserId: props.canAssign
        ? followForm.assigneeUserId || null
        : undefined,
      content: content || null,
      status: props.canFollow ? followForm.status : undefined,
    });
    detail.value = updated;
    followForm.status = (updated.status as PortalLeadStatus) || 'NEW';
    followForm.assigneeUserId = updated.assigneeUserId ?? null;
    followForm.content = '';
    message.success('跟进记录已追加');
    emit('updated', updated);
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '提交跟进记录失败');
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    submitting.value = false;
  }
}

watch(
  () => [props.open, props.leadId] as const,
  ([opened, leadId]) => {
    if (opened && leadId) {
      void fetchDetail();
      if (props.canAssign && recipients.value.length === 0) {
        void fetchRecipients();
      }
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer
    :open="props.open"
    :size="680"
    title="商机留资详情与跟进"
    @close="emit('update:open', false)"
  >
    <Spin :spinning="loading">
      <div
        v-if="detail"
        class="flex flex-col gap-4"
        data-testid="portal-lead-detail-drawer"
      >
        <Alert
          v-if="submitError"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <!-- 明文联系信息与线索画像 -->
        <Descriptions bordered :column="2" size="small">
          <DescriptionsItem label="联系人">
            <span class="font-medium">{{ detail.contactName }}</span>
          </DescriptionsItem>
          <DescriptionsItem label="所属企业">
            {{ detail.companyName || '--' }}
          </DescriptionsItem>
          <DescriptionsItem label="明文手机号">
            <div class="flex items-center justify-between gap-2">
              <span
                class="font-mono text-xs font-medium"
                data-testid="portal-lead-detail-phone"
              >
                {{ detail.phone || '--' }}
              </span>
              <Button
                v-if="detail.phone"
                html-type="button"
                size="small"
                type="link"
                @click="handleCopyContact(detail.phone, '手机号')"
              >
                复制
              </Button>
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="明文邮箱">
            <div class="flex items-center justify-between gap-2">
              <span
                class="font-mono text-xs font-medium"
                data-testid="portal-lead-detail-email"
              >
                {{ detail.email || '--' }}
              </span>
              <Button
                v-if="detail.email"
                html-type="button"
                size="small"
                type="link"
                @click="handleCopyContact(detail.email, '邮箱')"
              >
                复制
              </Button>
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="线索类型">
            <Tag :color="resolveTypeMeta(detail.leadType).color">
              {{ resolveTypeMeta(detail.leadType).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="跟进状态">
            <Tag :color="resolveStatusMeta(detail.status).color">
              {{ resolveStatusMeta(detail.status).label }}
            </Tag>
          </DescriptionsItem>
          <DescriptionsItem label="当前跟进人">
            {{ detail.assigneeName || '待指派' }}
          </DescriptionsItem>
          <DescriptionsItem label="提交时间">
            <span class="font-mono text-xs">
              {{ detail.createTime || '--' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="咨询需求说明" :span="2">
            <div class="whitespace-pre-wrap text-xs leading-6">
              {{ detail.requirement || '未填写需求说明' }}
            </div>
          </DescriptionsItem>
          <DescriptionsItem label="来源页面 / 语种">
            <span class="font-mono text-xs">
              {{ detail.sourcePage || '--' }}
              {{ detail.sourceLocale ? `(${detail.sourceLocale})` : '' }}
            </span>
          </DescriptionsItem>
          <DescriptionsItem label="UTM / 客户端 IP">
            <span class="font-mono text-xs">
              {{
                [detail.utmSource, detail.utmMedium, detail.utmCampaign]
                  .filter(Boolean)
                  .join(' / ') || '--'
              }}
              {{ detail.clientIp ? ` · ${detail.clientIp}` : '' }}
            </span>
          </DescriptionsItem>
        </Descriptions>

        <!-- 跟进流转与指派 -->
        <div
          v-if="props.canFollow || props.canAssign"
          class="border-border bg-muted/20 flex flex-col gap-3 rounded-md border p-3"
        >
          <div class="text-foreground text-xs font-semibold">
            追加跟进记录 / 状态流转
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div v-if="props.canFollow" class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                更新跟进状态
              </label>
              <Select
                v-model:value="followForm.status"
                data-testid="portal-lead-follow-status"
                :options="statusOptions"
              />
            </div>
            <div v-if="props.canAssign" class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium">
                指派在职跟进人
              </label>
              <Select
                v-model:value="followForm.assigneeUserId"
                allow-clear
                data-testid="portal-lead-follow-assignee"
                :filter-option="false"
                :loading="recipientsLoading"
                :options="recipientOptions"
                placeholder="输入姓名/账号搜索本租户在职员工"
                show-search
                @search="fetchRecipients"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              本次跟进纪要
            </label>
            <TextArea
              v-model:value="followForm.content"
              data-testid="portal-lead-follow-content"
              :rows="3"
              placeholder="记录沟通要点、客户意向与下一步计划（提交后仅追加留痕，不可修改或删除）"
            />
          </div>

          <div class="flex justify-end">
            <Button
              data-testid="portal-lead-follow-submit"
              html-type="button"
              :loading="submitting"
              type="primary"
              @click="handleSubmitFollow"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="lucide:send" />
              </template>
              提交跟进记录
            </Button>
          </div>
        </div>

        <!-- 只追加不可变跟进时间线 -->
        <div class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="text-foreground text-xs font-semibold">
              跟进留痕时间线（只追加不可篡改）
            </span>
            <span class="text-muted-foreground text-xs">
              共 {{ detail.logs.length }} 条记录
            </span>
          </div>

          <Empty
            v-if="detail.logs.length === 0"
            description="暂无跟进留痕记录"
          />

          <div
            v-else
            class="flex flex-col gap-2"
            data-testid="portal-lead-timeline"
          >
            <div
              v-for="log in detail.logs"
              :key="log.id"
              class="border-border bg-background flex flex-col gap-1 rounded-md border p-2.5 text-xs"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <Tag :color="resolveActionMeta(log.actionType).color">
                    {{ resolveActionMeta(log.actionType).label }}
                  </Tag>
                  <span
                    v-if="log.fromStatus || log.toStatus"
                    class="text-muted-foreground font-mono"
                  >
                    {{ log.fromStatus || '--' }} → {{ log.toStatus || '--' }}
                  </span>
                  <span class="text-foreground font-medium">
                    {{ log.operatorName || '系统' }}
                  </span>
                </div>
                <span class="text-muted-foreground font-mono">
                  {{ log.createTime || '--' }}
                </span>
              </div>
              <div
                v-if="log.content"
                class="text-foreground whitespace-pre-wrap leading-5"
              >
                {{ log.content }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Spin>
  </Drawer>
</template>
