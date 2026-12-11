<script lang="ts" setup>
import type {
  MfaAdminPageQuery,
  MfaAdminPolicyVO,
  MfaAdminRecordVO,
} from '../api';

import type {
  VxeGridPropTypes,
  VxeProxyQueryParams,
} from '#/adapter/vxe-table';

import { computed, onMounted, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { LockKeyhole, RotateCw } from '@vben/icons';

import { Button, message, Modal, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  formatEnforcePolicyMeta,
  getMfaAdminPageApi,
  getMfaAdminPolicyApi,
  MFA_RECOVERY_LOW_THRESHOLD,
  resetUserMfaApi,
} from '../api';

/**
 * VBen 管理台已启用 MFA 用户台账与紧急重置主视图（动态路由 `ext/auth-mfa/index` · 菜单 `54000`）：
 * 顶部只读展示全局安全策略徽标与豁免主授权，主台账展示脱敏绑定摘要与低恢复码告警，
 * 禁止在管理台自重置本人 MFA，并支持二次确认重置他人 MFA 后强退全端在线会话。
 *
 * @author Ateng
 * @since 2026-12-11
 */
defineOptions({ name: 'ExtAuthMfa' });

const { hasAccessByCodes } = useAccess();
const authStore = useAuthStore();

const policy = ref<MfaAdminPolicyVO | null>(null);
const policyLoading = ref<boolean>(false);
const policyError = ref<string>('');
const resettingUserId = ref<string>('');

const canResetMfa = computed<boolean>(() =>
  hasAccessByCodes(['ext:auth-mfa:reset']),
);
const policyMeta = computed(() =>
  formatEnforcePolicyMeta(policy.value?.enforcePolicy),
);

function isSelfRow(row: MfaAdminRecordVO): boolean {
  const currentUserId = authStore.profile?.userId?.trim();
  return Boolean(currentUserId) && row.userId.trim() === currentUserId;
}

function resolveRecoveryTagColor(
  remaining: number,
): 'error' | 'success' | 'warning' {
  if (remaining <= 0) {
    return 'error';
  }
  if (remaining <= MFA_RECOVERY_LOW_THRESHOLD) {
    return 'warning';
  }
  return 'success';
}

function createColumns(): VxeGridPropTypes.Columns<MfaAdminRecordVO> {
  return [
    {
      align: 'left',
      field: 'username',
      minWidth: 140,
      slots: { default: 'username' },
      title: '登录账号',
    },
    {
      align: 'left',
      field: 'nickname',
      minWidth: 150,
      slots: { default: 'nickname' },
      title: '用户昵称',
    },
    {
      align: 'left',
      field: 'deptName',
      minWidth: 140,
      slots: { default: 'deptName' },
      title: '归属部门',
    },
    {
      align: 'center',
      field: 'boundTime',
      slots: { default: 'boundTime' },
      title: '绑定时间',
      width: 170,
    },
    {
      align: 'center',
      field: 'lastVerifiedTime',
      slots: { default: 'lastVerifiedTime' },
      title: '最近验证时间',
      width: 170,
    },
    {
      align: 'center',
      field: 'remainingRecoveryCodes',
      slots: { default: 'remainingRecoveryCodes' },
      title: '剩余恢复码',
      width: 132,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 120,
    },
  ];
}

const [Grid, gridApi] = useVbenVxeGrid<MfaAdminRecordVO, MfaAdminPageQuery>({
  formOptions: {
    collapsed: false,
    schema: [
      {
        component: 'Input',
        componentProps: {
          allowClear: true,
          'data-testid': 'mfa-admin-keyword-input',
          placeholder: '请输入账号或昵称关键字',
        },
        fieldName: 'keyword',
        label: '账号/昵称',
      },
    ],
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getMfaAdminPageApi(query as MfaAdminPageQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: {
      isHover: true,
      keyField: 'userId',
    },
    toolbarConfig: {
      custom: true,
      refresh: true,
      zoom: true,
    },
  },
});

async function loadPolicy(): Promise<void> {
  policyLoading.value = true;
  policyError.value = '';
  try {
    policy.value = await getMfaAdminPolicyApi();
  } catch (error) {
    policyError.value = resolveContextualErrorMessage(
      error,
      '加载全局 MFA 安全策略失败',
    );
  } finally {
    policyLoading.value = false;
  }
}

async function handleManualRefresh(): Promise<void> {
  await Promise.all([loadPolicy(), gridApi.query()]);
}

function handleResetUserMfa(row: MfaAdminRecordVO): void {
  if (
    !canResetMfa.value ||
    isSelfRow(row) ||
    resettingUserId.value === row.userId
  ) {
    return;
  }
  const displayName =
    row.nickname?.trim() || row.username?.trim() || row.userId;

  Modal.confirm({
    cancelText: '取消',
    content: `确定要重置用户【${displayName}】的多因素认证吗？重置后将立即清空其 TOTP 密钥及全部恢复码，并强制退出该用户当前全部在线会话。`,
    okButtonProps: { danger: true },
    okText: '确认重置并强退',
    onOk: async () => {
      resettingUserId.value = row.userId;
      try {
        await resetUserMfaApi(row.userId);
        message.success(`已重置用户【${displayName}】的 MFA 并强退在线会话`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '重置用户 MFA 失败，请稍后重试'),
        );
      } finally {
        resettingUserId.value = '';
      }
    },
    title: '紧急重置用户 MFA 确认',
  });
}

onMounted(() => {
  void loadPolicy();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="mfa-admin-page"
    >
      <!-- 顶部全局安全策略只读摘要栏 -->
      <div
        class="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground"
        data-testid="mfa-admin-policy-bar"
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span
            class="inline-flex items-center gap-1.5 font-medium text-foreground"
          >
            <LockKeyhole class="size-3.5 text-primary" />
            <span>全局 MFA 安全策略：</span>
          </span>
          <Tag :color="policyMeta.tagColor" data-testid="mfa-admin-policy-tag">
            {{ policyMeta.label }}
          </Tag>
          <span>{{ policyMeta.description }}</span>
          <span v-if="policyError" class="text-destructive">
            （{{ policyError }}）
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span
            v-if="(policy?.exemptGrantTypes.length ?? 0) > 0"
            class="text-muted-foreground"
          >
            豁免主授权：
            <strong class="font-mono text-foreground">
              {{ policy?.exemptGrantTypes.join('、') }}
            </strong>
          </span>
          <span v-else class="text-muted-foreground">
            已启用的管理员台账（不含密钥与恢复码明文）
          </span>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-hidden">
        <Grid data-testid="mfa-admin-table">
          <template #toolbar-actions>
            <Button :loading="policyLoading" @click="handleManualRefresh">
              <template #icon>
                <RotateCw class="size-3.5" />
              </template>
              刷新
            </Button>
          </template>

          <template #username="{ row }">
            <span class="font-mono font-medium text-foreground">
              {{ row.username || '--' }}
            </span>
          </template>

          <template #nickname="{ row }">
            <div class="flex items-center gap-1.5">
              <span class="text-foreground">{{ row.nickname || '--' }}</span>
              <Tag v-if="isSelfRow(row)" color="default" variant="outlined">
                当前账号
              </Tag>
            </div>
          </template>

          <template #deptName="{ row }">
            <span class="text-muted-foreground">
              {{ row.deptName || '--' }}
            </span>
          </template>

          <template #boundTime="{ row }">
            <span class="text-xs tabular-nums text-muted-foreground">
              {{ row.boundTime || '--' }}
            </span>
          </template>

          <template #lastVerifiedTime="{ row }">
            <span class="text-xs tabular-nums text-muted-foreground">
              {{ row.lastVerifiedTime || '暂无验证记录' }}
            </span>
          </template>

          <template #remainingRecoveryCodes="{ row }">
            <Tag
              class="tabular-nums"
              :color="resolveRecoveryTagColor(row.remainingRecoveryCodes)"
            >
              {{ row.remainingRecoveryCodes }} 组
              {{
                row.remainingRecoveryCodes <= MFA_RECOVERY_LOW_THRESHOLD
                  ? '· 低'
                  : ''
              }}
            </Tag>
          </template>

          <template #actions="{ row }">
            <Tooltip
              v-if="canResetMfa"
              :title="
                isSelfRow(row)
                  ? '不能在管理台重置本人 MFA，请前往个人中心操作'
                  : undefined
              "
            >
              <span class="inline-flex">
                <Button
                  v-access:code="['ext:auth-mfa:reset']"
                  danger
                  :data-testid="`mfa-admin-reset-btn-${row.userId}`"
                  :disabled="isSelfRow(row) || resettingUserId === row.userId"
                  :loading="resettingUserId === row.userId"
                  size="small"
                  type="link"
                  @click="handleResetUserMfa(row)"
                >
                  重置 MFA
                </Button>
              </span>
            </Tooltip>
          </template>
        </Grid>
      </div>
    </div>
  </Page>
</template>
