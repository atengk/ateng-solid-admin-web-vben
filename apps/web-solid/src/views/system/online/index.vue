<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { OnlineSessionQuery, OnlineSessionVO } from '#/api';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { getOnlineSessionPageApi, kickoutOnlineSessionApi } from '#/api';

import {
  createOnlineSessionColumns,
  createOnlineSessionSearchSchema,
} from './online-config';
import {
  canKickoutOnlineSession,
  formatDeviceLabel,
  formatRemainingTimeout,
  isSessionExpiringSoon,
  MAX_ONLINE_SCAN_LIMIT,
  normalizeOnlineSessionQuery,
  resolveDeviceTagColor,
  SELF_SESSION_PROTECTED_TIP,
} from './online-helper';

/**
 * 管理端在线会话治理视图（`/system/online`，`keepAlive: false`）：
 * 仅消费脱敏 `tokenMask` 与服务端签密不透明句柄 `sessionId`，高亮并锁定当前自身会话禁止自踢，
 * 支持 CIDR 网段 IP 检索与二次确认安全强退。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'OnlineSession' });

const { hasAccessByCodes } = useAccess();
const canKickout = computed(() => hasAccessByCodes(['auth:online:kickout']));
const totalCount = ref(0);
const kickoutLoadingId = ref('');

const isScanCapped = computed(() => totalCount.value >= MAX_ONLINE_SCAN_LIMIT);

const [Grid, gridApi] = useVbenVxeGrid<OnlineSessionVO, OnlineSessionQuery>({
  formOptions: {
    collapsed: false,
    schema: createOnlineSessionSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createOnlineSessionColumns(canKickout.value),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeOnlineSessionQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getOnlineSessionPageApi(
            query as OnlineSessionQuery,
          );
          const normalized = normalizePageResponse(page);
          totalCount.value = normalized.total;
          return normalized;
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'sessionId' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});

watch(canKickout, (visible) => {
  gridApi.setGridOptions({
    columns: createOnlineSessionColumns(visible),
  });
});

function handleKickout(row: OnlineSessionVO): void {
  if (
    !canKickout.value ||
    !canKickoutOnlineSession(row) ||
    kickoutLoadingId.value === row.sessionId
  ) {
    return;
  }

  Modal.confirm({
    cancelText: '取消',
    content: `确认将账号【${row.username}】（IP: ${row.clientIp || '--'}）强制下线？下线后该会话需重新登录。`,
    okButtonProps: { danger: true },
    okText: '确认强退',
    onOk: async () => {
      kickoutLoadingId.value = row.sessionId;
      try {
        await kickoutOnlineSessionApi(row.sessionId);
        message.success('已强退在线会话');
      } catch {
        // 统一由 request.ts 全局拦截器按状态码提示（101007/403/429/5xx）或处理 401/101005 登出
        return;
      } finally {
        kickoutLoadingId.value = '';
      }

      try {
        await gridApi.query();
      } catch {
        // 列表刷新异常不阻断强退成功反馈与确认弹窗关闭
      }
    },
    title: '确认强退在线会话',
  });
}
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="online-session-page">
      <Grid>
        <template #toolbar-actions>
          <div
            class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
          >
            <span class="tabular-nums">活跃会话共 {{ totalCount }} 条</span>
            <Tag v-if="isScanCapped" color="warning">
              当前仅展示最近扫描的 2000 条活跃会话，请通过账号或 IP 缩小范围
            </Tag>
          </div>
        </template>

        <template #tokenMask="{ row }">
          <span class="inline-flex items-center gap-1.5">
            <span class="font-mono text-foreground">{{ row.tokenMask }}</span>
            <Tag v-if="row.currentSession" color="processing">当前会话</Tag>
          </span>
        </template>

        <template #username="{ row }">
          <span class="font-mono">{{ row.username }}</span>
        </template>

        <template #loginDevice="{ row }">
          <Tag :color="resolveDeviceTagColor(row.loginDevice)">
            {{ formatDeviceLabel(row.loginDevice) }}
          </Tag>
        </template>

        <template #deviceId="{ row }">
          <span class="text-muted-foreground font-mono">
            {{ row.deviceId || '--' }}
          </span>
        </template>

        <template #clientIp="{ row }">
          <span class="font-mono tabular-nums">
            {{ row.clientIp || '--' }}
          </span>
        </template>

        <template #loginTime="{ row }">
          <span class="tabular-nums">{{ row.loginTime || '--' }}</span>
        </template>

        <template #tokenTimeout="{ row }">
          <span
            :class="
              isSessionExpiringSoon(row.tokenTimeout)
                ? 'font-medium text-warning'
                : 'text-foreground'
            "
            class="tabular-nums"
          >
            {{ formatRemainingTimeout(row.tokenTimeout) }}
          </span>
        </template>

        <template #actions="{ row }">
          <span
            v-if="canKickout"
            class="inline-flex items-center justify-center"
          >
            <Tooltip
              v-if="row.currentSession"
              :title="SELF_SESSION_PROTECTED_TIP"
            >
              <span>
                <Button
                  :data-testid="`online-kickout-btn-${row.sessionId}`"
                  danger
                  disabled
                  size="small"
                  type="link"
                >
                  <template #icon>
                    <IconifyIcon class="size-3.5" icon="ep:switch-button" />
                  </template>
                  强退
                </Button>
              </span>
            </Tooltip>

            <Button
              v-else
              :data-testid="`online-kickout-btn-${row.sessionId}`"
              :loading="kickoutLoadingId === row.sessionId"
              danger
              size="small"
              type="link"
              @click="handleKickout(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:switch-button" />
              </template>
              强退
            </Button>
          </span>
        </template>
      </Grid>
    </div>
  </Page>
</template>
