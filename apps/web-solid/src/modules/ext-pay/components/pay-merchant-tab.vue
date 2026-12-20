<script lang="ts" setup>
import type { PayMerchantPageItemVO, PayMerchantPageQuery } from '../api/pay';

import type { VxeProxyQueryParams } from '#/adapter/vxe-table';

import { computed, reactive } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Switch, Tag, Tooltip } from 'antdv-next';

import {
  buildPageQuery,
  normalizePageResponse,
  useVbenVxeGrid,
} from '#/adapter/vxe-table';
import { resolveContextualErrorMessage } from '#/api';

import {
  deletePayMerchantsApi,
  getPayMerchantPageApi,
  PAY_PERMS,
  rotatePayMerchantNotifyTokenApi,
  updatePayMerchantStatusApi,
} from '../api/pay';
import {
  createPayMerchantColumns,
  createPayMerchantSearchSchema,
} from '../pay-config';
import {
  copyTextToClipboard,
  normalizeMerchantSearchQuery,
  resolvePayChannelMeta,
  resolveVerifyModeLabel,
} from '../pay-helper';
import PayMerchantFormDrawer from './pay-merchant-form-drawer.vue';

/**
 * VBen 支付商户通道配置页签（Tab 1）：
 * 管理租户隔离的微信支付、支付宝与 MOCK 商户通道，提供只写/掩码抽屉、
 * 一键复制异步回调 URL、强二次确认轮换防伪令牌、乐观启停回滚与有流水商户删除保护。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'PayMerchantTab' });

const emit = defineEmits<{
  merchantsChanged: [];
}>();

const { hasAccessByCodes } = useAccess();
const canManageMerchant = computed(() =>
  hasAccessByCodes([PAY_PERMS.MERCHANT_MANAGE]),
);
const statusUpdatingIds = reactive(new Set<string>());

const [MerchantDrawer, merchantDrawerApi] = useVbenDrawer({
  connectedComponent: PayMerchantFormDrawer,
});

const [Grid, gridApi] = useVbenVxeGrid<
  PayMerchantPageItemVO,
  PayMerchantPageQuery
>({
  formOptions: {
    collapsed: false,
    schema: createPayMerchantSearchSchema(),
    showCollapseButton: false,
    submitOnEnter: true,
  },
  gridOptions: {
    cellConfig: {
      height: 60,
    },
    columns: createPayMerchantColumns(),
    height: 'auto',
    proxyConfig: {
      ajax: {
        query: async (
          params: VxeProxyQueryParams,
          formValues: Record<string, unknown>,
        ) => {
          const filters = normalizeMerchantSearchQuery(formValues);
          const query = buildPageQuery(
            params,
            filters as Record<string, unknown>,
          );
          const page = await getPayMerchantPageApi(
            query as PayMerchantPageQuery,
          );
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

function openCreateDrawer(): void {
  merchantDrawerApi.setData({ mode: 'create' }).open();
}

function openEditDrawer(row: PayMerchantPageItemVO): void {
  merchantDrawerApi.setData({ merchantId: row.id, mode: 'edit' }).open();
}

function handleDrawerSaved(): void {
  emit('merchantsChanged');
  void gridApi.query();
}

async function handleCopyNotifyUrl(row: PayMerchantPageItemVO): Promise<void> {
  const ok = await copyTextToClipboard(row.notifyUrl);
  if (ok) {
    message.success(`已复制【${row.merchantName}】的完整回调 URL`);
  } else {
    message.warning('剪贴板不可用，请进入编辑抽屉手动复制回调 URL');
  }
}

async function handleToggleStatus(
  row: PayMerchantPageItemVO,
  nextEnabled: boolean,
): Promise<void> {
  if (!canManageMerchant.value || statusUpdatingIds.has(row.id)) {
    return;
  }
  const previousEnabled = row.enabled;
  if (previousEnabled === nextEnabled) {
    return;
  }
  row.enabled = nextEnabled;
  statusUpdatingIds.add(row.id);
  try {
    await updatePayMerchantStatusApi(row.id, nextEnabled);
    message.success(
      nextEnabled
        ? `已启用支付商户【${row.merchantName}】`
        : `已停用支付商户【${row.merchantName}】（在途订单仍正常结算与退款）`,
    );
    emit('merchantsChanged');
    await gridApi.query();
  } catch (error) {
    row.enabled = previousEnabled;
    message.error(
      resolveContextualErrorMessage(error, '切换商户状态失败，已恢复原状态'),
    );
  } finally {
    statusUpdatingIds.delete(row.id);
  }
}

function handleRotateToken(row: PayMerchantPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认轮换商户【${row.merchantName}】（${row.merchantCode}）的回调令牌吗？旧回调地址将即时失效并驱逐路由缓存，请同步更新渠道商户后台回调配置。`,
    okText: '确认轮换令牌',
    onOk: async () => {
      try {
        await rotatePayMerchantNotifyTokenApi(row.id);
        message.success(
          `已轮换【${row.merchantName}】的回调令牌，请复制新回调 URL 并更新渠道后台`,
        );
        emit('merchantsChanged');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(error, '轮换回调令牌失败，请稍后重试'),
        );
      }
    },
    title: '轮换回调防伪令牌确认',
  });
}

function handleDeleteMerchant(row: PayMerchantPageItemVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除支付商户【${row.merchantName}】（${row.merchantCode}）吗？若该商户已产生支付订单或退款记录，删除将被服务端拦截，请改用停用。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deletePayMerchantsApi(row.id);
        message.success(`已删除支付商户【${row.merchantName}】`);
        emit('merchantsChanged');
        await gridApi.query();
      } catch (error) {
        message.error(
          resolveContextualErrorMessage(
            error,
            '删除支付商户失败，请确认是否已存在历史交易',
          ),
        );
      }
    },
    title: '删除支付商户确认',
  });
}

defineExpose({
  refresh: () => gridApi.query(),
});
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-hidden">
      <Grid data-testid="pay-merchant-table">
        <template #toolbar-actions>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              v-access:code="[PAY_PERMS.MERCHANT_MANAGE]"
              data-testid="pay-merchant-add-btn"
              type="primary"
              @click="openCreateDrawer"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:plus" />
              </template>
              新增商户
            </Button>
          </div>
        </template>

        <template #merchantName="{ row }">
          <div class="inline-flex max-w-full items-center gap-1.5">
            <span class="text-foreground truncate font-medium">
              {{ row.merchantName }}
            </span>
            <Tag v-if="row.isDefault" color="processing">默认</Tag>
          </div>
        </template>

        <template #merchantCode="{ row }">
          <span class="text-foreground font-mono text-xs">
            {{ row.merchantCode }}
          </span>
        </template>

        <template #channelType="{ row }">
          <Tag :color="resolvePayChannelMeta(row.channelType).color">
            {{ resolvePayChannelMeta(row.channelType).label }}
          </Tag>
        </template>

        <template #appId="{ row }">
          <div class="flex min-w-0 flex-col gap-0.5 leading-tight">
            <span
              class="text-foreground truncate font-mono text-xs"
              :title="row.appId || '--'"
            >
              {{ row.appId || '--' }}
            </span>
            <span
              v-if="row.externalMchId"
              class="text-muted-foreground truncate font-mono text-[11px]"
              :title="row.externalMchId"
            >
              {{ row.externalMchId }}
            </span>
          </div>
        </template>

        <template #verifyMode="{ row }">
          <Tag color="default">
            {{ resolveVerifyModeLabel(row.channelType, row.verifyMode) }}
          </Tag>
        </template>

        <template #notifyUrl="{ row }">
          <div class="flex items-center gap-1">
            <Tooltip :title="row.notifyUrl">
              <span
                class="text-muted-foreground min-w-0 flex-1 truncate font-mono text-xs"
              >
                {{ row.notifyTokenMasked || '已生成' }}
              </span>
            </Tooltip>
            <Button
              :aria-label="`复制商户 ${row.merchantName} 完整回调地址`"
              class="px-1"
              :data-testid="`pay-merchant-copy-notify-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleCopyNotifyUrl(row)"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:copy-document" />
              </template>
              复制
            </Button>
          </div>
        </template>

        <template #enabled="{ row }">
          <Switch
            :aria-label="`切换商户 ${row.merchantName} 状态（${row.enabled ? '启用' : '停用'}）`"
            :checked="row.enabled"
            checked-children="启"
            :disabled="!canManageMerchant || statusUpdatingIds.has(row.id)"
            :loading="statusUpdatingIds.has(row.id)"
            un-checked-children="停"
            @change="(checked) => handleToggleStatus(row, Boolean(checked))"
          />
        </template>

        <template #updateTime="{ row }">
          <span class="text-muted-foreground text-xs tabular-nums">
            {{ row.updateTime || '--' }}
          </span>
        </template>

        <template #actions="{ row }">
          <div
            v-if="canManageMerchant"
            class="inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Button
              class="px-1"
              size="small"
              type="link"
              @click="openEditDrawer(row)"
            >
              编辑
            </Button>
            <Button
              class="px-1"
              :data-testid="`pay-merchant-rotate-token-btn-${row.id}`"
              size="small"
              type="link"
              @click="handleRotateToken(row)"
            >
              轮换
            </Button>
            <Button
              class="px-1"
              danger
              size="small"
              type="link"
              @click="handleDeleteMerchant(row)"
            >
              删除
            </Button>
          </div>
          <span v-else class="text-muted-foreground text-xs">--</span>
        </template>
      </Grid>
    </div>

    <MerchantDrawer @saved="handleDrawerSaved" />
  </div>
</template>
