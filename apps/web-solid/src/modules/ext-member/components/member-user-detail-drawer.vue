<script lang="ts" setup>
import type { MemberAdminDetailVO } from '../api/member';

import { computed, reactive, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Avatar,
  Button,
  Descriptions,
  DescriptionsItem,
  Drawer,
  Input,
  message,
  Spin,
  Table,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { getMemberUserDetailApi, updateMemberUserApi } from '../api/member';
import {
  copyTextToClipboard,
  MEMBER_PERMS,
  resolveClientChannelMeta,
  resolveGenderLabel,
  resolveMemberAvatarFallback,
  resolveRegisterChannelMeta,
} from '../member-helper';

/**
 * VBen 后台 C 端会员详情与客服资料编辑抽屉（720px）：
 * 遵循 ADR-0007 展示明文手机号供客服核验，并附带只读渠道身份绑定子表；
 * 仅开放昵称与客服备注编辑，禁止修改手机号与会员编号。
 *
 * @author Ateng
 * @since 2026-12-24
 */
defineOptions({ name: 'MemberUserDetailDrawer' });

const props = defineProps<{
  memberId?: string;
  open: boolean;
}>();

const emit = defineEmits<{
  updated: [];
  'update:open': [value: boolean];
}>();

const { hasAccessByCodes } = useAccess();
const canUpdateMember = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.USER_UPDATE]),
);

const loading = ref(false);
const saving = ref(false);
const loadError = ref('');
const submitError = ref('');
const detail = ref<MemberAdminDetailVO | null>(null);
let loadSeq = 0;

const form = reactive({
  nickname: '',
  remark: '',
});

const identityColumns = [
  {
    align: 'center' as const,
    dataIndex: 'channelType',
    key: 'channelType',
    title: '渠道类型',
    width: 112,
  },
  {
    dataIndex: 'appId',
    key: 'appId',
    title: 'AppID',
  },
  {
    dataIndex: 'openId',
    key: 'openId',
    title: 'OpenID',
  },
  {
    dataIndex: 'unionId',
    key: 'unionId',
    title: 'UnionID',
  },
  {
    dataIndex: 'boundTime',
    key: 'boundTime',
    title: '绑定时间',
    width: 144,
  },
  {
    dataIndex: 'lastLoginTime',
    key: 'lastLoginTime',
    title: '最近登录',
    width: 144,
  },
];

function resetState(): void {
  loadSeq += 1;
  detail.value = null;
  loading.value = false;
  saving.value = false;
  loadError.value = '';
  submitError.value = '';
  form.nickname = '';
  form.remark = '';
}

function syncFormFromDetail(data: MemberAdminDetailVO): void {
  detail.value = data;
  form.nickname = data.nickname ?? '';
  form.remark = data.remark ?? '';
}

async function fetchDetail(): Promise<void> {
  const targetId = props.memberId?.trim();
  if (!targetId) {
    resetState();
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  loadError.value = '';
  submitError.value = '';
  try {
    const loaded = await getMemberUserDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    syncFormFromDetail(loaded);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载会员详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleCopyPhone(): Promise<void> {
  const phone = detail.value?.phone?.trim();
  if (!phone) {
    return;
  }
  const ok = await copyTextToClipboard(phone);
  if (ok) {
    message.success('已复制会员手机号');
  } else {
    message.warning('剪贴板不可用，请手动选择复制手机号');
  }
}

async function handleSaveProfile(): Promise<void> {
  if (!detail.value || !canUpdateMember.value || saving.value) {
    return;
  }
  const nickname = form.nickname.trim();
  if (!nickname) {
    submitError.value = '请输入会员昵称';
    return;
  }
  if (nickname.length > 64) {
    submitError.value = '会员昵称长度不能超过 64 个字符';
    return;
  }
  if (form.remark.length > 500) {
    submitError.value = '客服备注长度不能超过 500 个字符';
    return;
  }

  saving.value = true;
  submitError.value = '';
  try {
    const updated = await updateMemberUserApi(detail.value.id, {
      nickname,
      remark: form.remark.trim() || null,
    });
    syncFormFromDetail(updated);
    message.success('已保存会员资料');
    emit('updated');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      '保存会员资料失败，请检查输入后重试',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.memberId] as const,
  ([opened]) => {
    if (opened) {
      void fetchDetail();
    } else {
      resetState();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer :open="open" :size="720" title="会员详情" @close="handleClose">
    <Spin :spinning="loading">
      <div class="flex flex-col gap-4" data-testid="member-user-detail-drawer">
        <Alert
          v-if="loadError"
          data-testid="member-detail-error"
          role="alert"
          show-icon
          :title="loadError"
          type="error"
          variant="outlined"
        />

        <template v-else-if="detail">
          <div
            class="border-border bg-muted/40 flex flex-wrap items-center gap-4 rounded-md border p-4"
          >
            <Avatar :size="48" :src="detail.avatarUrl || undefined">
              {{ resolveMemberAvatarFallback(detail.nickname) }}
            </Avatar>
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-foreground truncate text-base font-semibold">
                  {{ detail.nickname }}
                </span>
                <Tag :color="detail.status === 0 ? 'success' : 'error'">
                  {{ detail.status === 0 ? '正常' : '停用' }}
                </Tag>
                <Tag
                  :color="
                    resolveRegisterChannelMeta(detail.registerChannel).color
                  "
                >
                  {{ resolveRegisterChannelMeta(detail.registerChannel).label }}
                </Tag>
              </div>
              <span class="text-muted-foreground font-mono text-xs">
                会员编号：{{ detail.memberNo }}
              </span>
            </div>
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground m-0 text-sm font-semibold">基础档案</h3>
            <Descriptions bordered :column="2" size="small">
              <DescriptionsItem label="会员 ID">
                <span class="text-muted-foreground font-mono text-xs">
                  {{ detail.id }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="会员编号">
                <span class="text-foreground font-mono text-xs">
                  {{ detail.memberNo }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="明文手机号（客服核验）">
                <div class="flex items-center gap-2">
                  <span
                    class="text-foreground font-mono text-xs"
                    data-testid="member-detail-phone"
                  >
                    {{ detail.phone || '未绑定' }}
                  </span>
                  <Button
                    v-if="detail.phone"
                    aria-label="复制会员手机号"
                    html-type="button"
                    size="small"
                    type="link"
                    @click="handleCopyPhone"
                  >
                    复制
                  </Button>
                </div>
              </DescriptionsItem>
              <DescriptionsItem label="性别">
                <span class="text-foreground text-xs">
                  {{ resolveGenderLabel(detail.gender) }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="注册渠道">
                <span class="text-foreground text-xs">
                  {{ resolveRegisterChannelMeta(detail.registerChannel).label }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="注册时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.createTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="最近登录时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.lastLoginTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="最近登录 IP">
                <span class="text-muted-foreground font-mono text-xs">
                  {{ detail.lastLoginIp || '--' }}
                </span>
              </DescriptionsItem>
            </Descriptions>
          </section>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground m-0 text-sm font-semibold">
              昵称与客服备注
            </h3>
            <Alert
              v-if="submitError"
              role="alert"
              show-icon
              :title="submitError"
              type="error"
              variant="outlined"
            />
            <form
              v-if="canUpdateMember"
              class="border-border flex flex-col gap-3 rounded-md border p-4"
              @submit.prevent="handleSaveProfile"
            >
              <div class="flex flex-col gap-1">
                <label
                  class="text-foreground text-xs font-medium"
                  for="member-detail-nickname"
                >
                  会员昵称
                </label>
                <Input
                  id="member-detail-nickname"
                  v-model:value="form.nickname"
                  allow-clear
                  data-testid="member-detail-nickname-input"
                  :maxlength="64"
                  placeholder="请输入会员显示昵称"
                />
              </div>
              <div class="flex flex-col gap-1">
                <label
                  class="text-foreground text-xs font-medium"
                  for="member-detail-remark"
                >
                  客服备注
                </label>
                <TextArea
                  id="member-detail-remark"
                  v-model:value="form.remark"
                  data-testid="member-detail-remark-input"
                  :maxlength="500"
                  placeholder="仅后台客服可见的内部跟进说明"
                  :rows="3"
                  show-count
                />
              </div>
              <div class="flex justify-end">
                <Button
                  data-testid="member-detail-save-btn"
                  html-type="submit"
                  :loading="saving"
                  type="primary"
                >
                  保存会员资料
                </Button>
              </div>
            </form>
            <div
              v-else
              class="border-border bg-muted/40 text-muted-foreground rounded-md border p-3 text-xs"
            >
              {{ detail.remark || '暂无客服备注' }}
            </div>
          </section>

          <section class="flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-foreground m-0 text-sm font-semibold">
                已绑定渠道身份
              </h3>
              <span class="text-muted-foreground text-xs tabular-nums">
                共 {{ detail.identities.length }} 条
              </span>
            </div>
            <Table
              bordered
              :columns="identityColumns"
              :data-source="detail.identities"
              data-testid="member-identities-table"
              :locale="{ emptyText: '暂未绑定外部渠道身份' }"
              :pagination="false"
              row-key="id"
              size="small"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'channelType'">
                  <Tag
                    :color="resolveClientChannelMeta(record.channelType).color"
                  >
                    {{ resolveClientChannelMeta(record.channelType).label }}
                  </Tag>
                </template>
                <template v-else-if="column.key === 'appId'">
                  <span class="font-mono text-xs">{{ record.appId }}</span>
                </template>
                <template v-else-if="column.key === 'openId'">
                  <span class="text-muted-foreground font-mono text-xs">
                    {{ record.openId }}
                  </span>
                </template>
                <template v-else-if="column.key === 'unionId'">
                  <span class="text-muted-foreground font-mono text-xs">
                    {{ record.unionId || '--' }}
                  </span>
                </template>
                <template v-else-if="column.key === 'boundTime'">
                  <span class="text-muted-foreground text-xs tabular-nums">
                    {{ record.boundTime || '--' }}
                  </span>
                </template>
                <template v-else-if="column.key === 'lastLoginTime'">
                  <span class="text-muted-foreground text-xs tabular-nums">
                    {{ record.lastLoginTime || '--' }}
                  </span>
                </template>
              </template>
            </Table>
          </section>
        </template>
      </div>
    </Spin>
  </Drawer>
</template>
