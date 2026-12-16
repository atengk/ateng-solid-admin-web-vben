<script lang="ts" setup>
import type { SsoGrantPageQuery, SsoGrantVO } from '../api/sso-server';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed } from 'vue';

import { useAccess } from '@vben/access';

import { Button, message, Modal, Tag } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import { getSsoGrantPageApi, revokeSsoGrantApi } from '../api/sso-server';
import {
  createSsoGrantColumns,
  createSsoGrantSearchSchema,
} from '../sso-server-config';
import { SSO_SERVER_PERMS } from '../sso-server-helper';

/**
 * VBen 统一身份源用户授权同意记录管理页签（Tab 2）：
 * 按租户分页检索授权同意台账，支持管理员强制撤销并级联吊销活跃令牌家族。
 *
 * @author Ateng
 * @since 2026-12-15
 */
defineOptions({ name: 'SsoGrantTab' });

const { hasAccessByCodes } = useAccess();
const canRevoke = computed(() =>
  hasAccessByCodes([SSO_SERVER_PERMS.REVOKE_GRANT]),
);

const [Grid, gridApi] = useVbenVxeGrid<SsoGrantVO, SsoGrantPageQuery>({
  formOptions: {
    collapsed: false,
    schema: createSsoGrantSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createSsoGrantColumns(canRevoke.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const query = buildPageQuery(params, formValues);
          const page = await getSsoGrantPageApi(query as SsoGrantPageQuery);
          return normalizePageResponse(page);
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

function handleForceRevoke(row: SsoGrantVO): void {
  const clientLabel = row.clientName?.trim() || row.clientId;
  Modal.confirm({
    cancelText: '取消',
    content: `确认强制撤销用户 ${row.userId} 对应用【${clientLabel}】的授权记录吗？撤销后将立即级联吊销该用户在该应用的全部活跃令牌与刷新令牌家族。`,
    okButtonProps: { danger: true },
    okText: '确认强制撤销',
    onOk: async () => {
      try {
        await revokeSsoGrantApi(row.id);
        message.success(`已强制撤销用户 ${row.userId} 的应用授权`);
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '撤销授权记录失败，请稍后重试'),
        );
      }
    },
    title: '强制撤销用户授权确认',
  });
}
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="sso-grant-table">
        <template #userId="{ row }">
          <span class="text-foreground font-mono text-xs">{{
            row.userId
          }}</span>
        </template>

        <template #clientName="{ row }">
          <div class="flex min-w-0 flex-col gap-0.5 py-0.5">
            <span
              class="text-foreground truncate font-medium"
              :title="row.clientName || row.clientId"
            >
              {{ row.clientName || row.clientId }}
            </span>
            <code
              class="text-muted-foreground truncate font-mono text-xs"
              :title="row.clientId"
            >
              {{ row.clientId }}
            </code>
          </div>
        </template>

        <template #grantedScopes="{ row }">
          <div class="flex flex-wrap gap-1 py-0.5">
            <Tag
              v-for="scope in row.grantedScopes"
              :key="scope"
              class="font-mono"
              color="processing"
            >
              {{ scope }}
            </Tag>
          </div>
        </template>

        <template #grantedTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.grantedTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <Button
            v-access:code="[SSO_SERVER_PERMS.REVOKE_GRANT]"
            danger
            :data-testid="`sso-grant-revoke-btn-${row.id}`"
            size="small"
            type="link"
            @click="handleForceRevoke(row)"
          >
            强制撤销
          </Button>
        </template>
      </Grid>
    </div>
  </div>
</template>
