<script lang="ts" setup>
import type { VxeProxyQueryParams } from '#/adapter/vxe-table';
import type { LoginLogQuery, LoginLogVO } from '#/api';

import { Page } from '@vben/common-ui';

import { Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { getLoginLogPageApi } from '#/api';
import { preloadDicts } from '#/utils';

import { normalizeLoginLogSearchQuery } from '../log/log-helper';
import {
  createLoginLogColumns,
  createLoginLogSearchSchema,
} from './login-log-config';

/**
 * 登录审计日志严格只读视图（`/system/login-log`，`keepAlive: false`）：
 * 展示登录轨迹、终端浏览器、操作系统、客户端地址、状态与详细提示消息，无任何增删改或导出操作。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysLoginLog' });

const [Grid] = useVbenVxeGrid<LoginLogVO, LoginLogQuery>({
  formOptions: {
    collapsed: true,
    collapsedRows: 1,
    schema: createLoginLogSearchSchema(),
    showCollapseButton: true,
    submitOnEnter: true,
  },
  gridOptions: {
    columns: createLoginLogColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeLoginLogSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const [page] = await Promise.all([
            getLoginLogPageApi(query as LoginLogQuery),
            preloadDicts(['logStatus']),
          ]);
          return normalizePageResponse(page);
        },
      },
    },
    rowConfig: { isHover: true, keyField: 'id' },
    toolbarConfig: { custom: true, refresh: true, zoom: true },
  },
});
</script>

<template>
  <Page auto-content-height>
    <div class="h-full" data-testid="sys-login-log-page">
      <Grid>
        <template #id="{ row }">
          <span class="font-mono text-muted-foreground">{{ row.id }}</span>
        </template>

        <template #username="{ row }">
          <span
            class="block truncate font-mono text-foreground"
            :title="row.username || undefined"
          >
            {{ row.username || '--' }}
          </span>
        </template>

        <template #loginType="{ row }">
          <Tag color="default">{{ row.loginType || '--' }}</Tag>
        </template>

        <template #clientIp="{ row }">
          <span class="font-mono tabular-nums">
            {{ row.clientIp || '--' }}
          </span>
        </template>

        <template #loginLocation="{ row }">
          <span class="block truncate" :title="row.loginLocation || undefined">
            {{ row.loginLocation || '--' }}
          </span>
        </template>

        <template #browser="{ row }">
          <span class="block truncate" :title="row.browser || undefined">
            {{ row.browser || '--' }}
          </span>
        </template>

        <template #os="{ row }">
          <span class="block truncate" :title="row.os || undefined">
            {{ row.os || '--' }}
          </span>
        </template>

        <template #msg="{ row }">
          <Tooltip v-if="row.msg" :title="row.msg">
            <span class="block truncate text-muted-foreground">
              {{ row.msg }}
            </span>
          </Tooltip>
          <span v-else class="text-muted-foreground">--</span>
        </template>

        <template #loginTime="{ row }">
          <span class="tabular-nums">{{ row.loginTime || '--' }}</span>
        </template>
      </Grid>
    </div>
  </Page>
</template>
