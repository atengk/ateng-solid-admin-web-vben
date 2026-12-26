<script lang="ts" setup>
import type {
  MemberAdminPageItemVO,
  MemberStatusValue,
  MemberUserPageQuery,
} from '../../api/member';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, onActivated, onDeactivated, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';

import { Avatar, Button, message, Modal, Switch, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { createPageResult, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';

import {
  getMemberUserPageApi,
  kickoutMemberUserApi,
  updateMemberUserStatusApi,
} from '../../api/member';
import MemberUserDetailDrawer from '../../components/member-user-detail-drawer.vue';
import {
  createMemberUserColumns,
  createMemberUserSearchSchema,
} from '../../member-config';
import {
  EXACT_PHONE_HINT,
  formatMemberPhoneDisplay,
  MEMBER_DISABLE_CONFIRM_TIP,
  MEMBER_PERMS,
  normalizeMemberUserSearchQuery,
  resolveGenderLabel,
  resolveMemberAvatarFallback,
  resolveRegisterChannelMeta,
} from '../../member-helper';

/**
 * VBen 后台 C 端会员管理页（ext/member/users/index · 菜单 66100）：
 * 仅支持查询、明文详情与渠道身份查看、昵称备注编辑、启停及强退离线；
 * 不提供手工新建或删除会员入口，手机号仅支持完整 11 位精确检索并出参脱敏。
 *
 * @author Ateng
 * @since 2026-12-24
 */
defineOptions({ name: 'ExtMemberUsers' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionReady = computed(
  () =>
    authStore.hasExtension('member') &&
    hasAccessByCodes([MEMBER_PERMS.USER_LIST]),
);
const canQueryDetail = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.USER_QUERY]),
);
const canUpdateMember = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.USER_UPDATE]),
);
const canKickoutMember = computed(() =>
  hasAccessByCodes([MEMBER_PERMS.USER_KICKOUT]),
);

const statusUpdatingId = ref('');
const detailDrawerOpen = ref(false);
const activeMemberId = ref<string | undefined>(undefined);

const [Grid, gridApi] = useVbenVxeGrid<
  MemberAdminPageItemVO,
  MemberUserPageQuery
>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createMemberUserSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createMemberUserColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          if (!extensionReady.value) {
            return normalizePageResponse(createPageResult([], 0));
          }
          const normalizedFilters = normalizeMemberUserSearchQuery(formValues);
          const query = buildPageQuery(params, normalizedFilters);
          const page = await getMemberUserPageApi(query as MemberUserPageQuery);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

let shouldRefreshOnActivate = false;
onDeactivated(() => {
  shouldRefreshOnActivate = true;
});
onActivated(() => {
  if (!shouldRefreshOnActivate) {
    return;
  }
  shouldRefreshOnActivate = false;
  if (extensionReady.value) {
    void gridApi.query();
  }
});

function openDetailDrawer(row: MemberAdminPageItemVO): void {
  activeMemberId.value = row.id;
  detailDrawerOpen.value = true;
}

async function applyMemberStatus(
  row: MemberAdminPageItemVO,
  nextStatus: MemberStatusValue,
): Promise<void> {
  statusUpdatingId.value = row.id;
  try {
    await updateMemberUserStatusApi(row.id, nextStatus);
    row.status = nextStatus;
    message.success(
      nextStatus === 0
        ? `已恢复启用会员【${row.nickname}】`
        : `已停用会员【${row.nickname}】，已踢除全部端在线会话`,
    );
    await gridApi.query();
  } catch (error) {
    message.error(
      resolveContextualErrorMessage(error, '切换会员状态失败，请稍后重试'),
    );
  } finally {
    statusUpdatingId.value = '';
  }
}

function handleToggleStatus(
  row: MemberAdminPageItemVO,
  nextEnabled: boolean,
): void {
  if (!canUpdateMember.value || statusUpdatingId.value === row.id) {
    return;
  }
  const nextStatus: MemberStatusValue = nextEnabled ? 0 : 1;
  if (row.status === nextStatus) {
    return;
  }

  if (nextStatus === 1) {
    Modal.confirm({
      cancelText: '取消',
      content: `确认停用会员【${row.nickname}】（${row.memberNo}）吗？${MEMBER_DISABLE_CONFIRM_TIP}。`,
      okButtonProps: { danger: true },
      okText: '确认停用',
      onOk: () => applyMemberStatus(row, 1),
      title: '停用会员确认',
    });
    return;
  }
  void applyMemberStatus(row, 0);
}

function handleKickout(row: MemberAdminPageItemVO): void {
  if (!canKickoutMember.value) {
    return;
  }
  Modal.confirm({
    cancelText: '取消',
    content: `确认强退会员【${row.nickname}】（${row.memberNo}）在全部 C 端设备上的在线会话吗？`,
    okButtonProps: { danger: true },
    okText: '确认强退离线',
    onOk: async () => {
      try {
        await kickoutMemberUserApi(row.id);
        message.success(`已强退会员【${row.nickname}】全部端在线会话`);
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '强退会员离线失败，请稍后重试'),
        );
      }
    },
    title: '强退会员离线确认',
  });
}
</script>

<template>
  <Page auto-content-height>
    <section
      v-if="extensionReady"
      class="flex h-full min-h-0 flex-col overflow-hidden"
      data-testid="ext-member-users-page"
    >
      <Grid data-testid="member-users-table">
        <template #toolbar-actions>
          <span
            class="text-muted-foreground text-xs"
            data-testid="member-users-phone-hint"
          >
            {{ EXACT_PHONE_HINT }}；会员档案仅由 C
            端认证产生，不支持手工新增或删除。
          </span>
        </template>

        <template #nickname="{ row }">
          <div class="flex items-center gap-2">
            <Avatar
              class="shrink-0"
              :size="28"
              :src="row.avatarUrl || undefined"
            >
              {{ resolveMemberAvatarFallback(row.nickname) }}
            </Avatar>
            <span class="text-foreground truncate font-medium">
              {{ row.nickname }}
            </span>
          </div>
        </template>

        <template #memberNo="{ row }">
          <span class="font-mono text-xs">{{ row.memberNo }}</span>
        </template>

        <template #phone="{ row }">
          <span
            class="font-mono text-xs"
            :class="row.phone ? 'text-foreground' : 'text-muted-foreground'"
          >
            {{ formatMemberPhoneDisplay(row.phone) }}
          </span>
        </template>

        <template #gender="{ row }">
          <span class="text-muted-foreground text-xs">
            {{ resolveGenderLabel(row.gender) }}
          </span>
        </template>

        <template #registerChannel="{ row }">
          <Tag :color="resolveRegisterChannelMeta(row.registerChannel).color">
            {{ resolveRegisterChannelMeta(row.registerChannel).label }}
          </Tag>
        </template>

        <template #status="{ row }">
          <Switch
            :aria-label="`切换会员 ${row.nickname} 状态（${row.status === 0 ? '正常' : '停用'}）`"
            :checked="row.status === 0"
            checked-children="正常"
            :data-testid="`member-user-status-switch-${row.id}`"
            :disabled="!canUpdateMember || statusUpdatingId === row.id"
            :loading="statusUpdatingId === row.id"
            size="small"
            un-checked-children="停用"
            @change="(val) => handleToggleStatus(row, Boolean(val))"
          />
        </template>

        <template #lastLoginTime="{ row }">
          <div class="flex flex-col leading-tight">
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ row.lastLoginTime || '--' }}
            </span>
            <span
              v-if="row.lastLoginIp"
              class="text-muted-foreground font-mono text-[11px]"
            >
              {{ row.lastLoginIp }}
            </span>
          </div>
        </template>

        <template #action="{ row }">
          <div
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              v-if="canQueryDetail"
              :data-testid="`member-user-detail-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="openDetailDrawer(row)"
            >
              详情
            </Button>
            <Button
              v-if="canKickoutMember"
              danger
              :data-testid="`member-user-kickout-btn-${row.id}`"
              html-type="button"
              size="small"
              type="link"
              @click="handleKickout(row)"
            >
              强退离线
            </Button>
          </div>
        </template>
      </Grid>

      <MemberUserDetailDrawer
        v-model:open="detailDrawerOpen"
        :member-id="activeMemberId"
        @updated="gridApi.query()"
      />
    </section>
  </Page>
</template>
