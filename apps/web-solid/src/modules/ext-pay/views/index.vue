<script lang="ts" setup>
import type { PayMerchantOptionVO } from '../api/pay';

import { computed, onMounted, ref, watch } from 'vue';

import { useAccess } from '@vben/access';
import { Page, useVbenDrawer } from '@vben/common-ui';

import { Button, TabPane, Tabs } from 'antdv-next';

import { getPayMerchantOptionsApi, PAY_PERMS } from '../api/pay';
import PayMerchantTab from '../components/pay-merchant-tab.vue';
import PayNotifyLogTab from '../components/pay-notify-log-tab.vue';
import PayOrderDetailDrawer from '../components/pay-order-detail-drawer.vue';
import PayOrderTab from '../components/pay-order-tab.vue';
import PayReconcileTab from '../components/pay-reconcile-tab.vue';
import PayRefundTab from '../components/pay-refund-tab.vue';
import PaySandboxModal from '../components/pay-sandbox-modal.vue';

/**
 * VBen 统一商业支付中心单页五 Tab 控制台（ext/pay/index · 菜单 65000）：
 * 统一承载商户通道配置、支付订单、退款单、异步通知日志与日终对账差异五大治理域，
 * 支持按 11 项权限自适应默认页签、按需懒挂载、共享订单详情抽屉与沙箱收银测试弹窗联动。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'ExtPay' });

type PayTabKey =
  | 'merchants'
  | 'notify-logs'
  | 'orders'
  | 'reconcile'
  | 'refunds';

const { hasAccessByCodes } = useAccess();

const canQueryMerchant = computed(() =>
  hasAccessByCodes([PAY_PERMS.MERCHANT_QUERY]),
);
const canQueryOrder = computed(() => hasAccessByCodes([PAY_PERMS.ORDER_QUERY]));
const canQueryRefund = computed(() =>
  hasAccessByCodes([PAY_PERMS.REFUND_QUERY]),
);
const canQueryNotify = computed(() =>
  hasAccessByCodes([PAY_PERMS.NOTIFY_QUERY]),
);
const canQueryReconcile = computed(() =>
  hasAccessByCodes([PAY_PERMS.RECONCILE_QUERY]),
);
const canTestSandbox = computed(() =>
  hasAccessByCodes([PAY_PERMS.SANDBOX_TEST]),
);

const availableTabs = computed<PayTabKey[]>(() => {
  const keys: PayTabKey[] = [];
  if (canQueryMerchant.value) {
    keys.push('merchants');
  }
  if (canQueryOrder.value) {
    keys.push('orders');
  }
  if (canQueryRefund.value) {
    keys.push('refunds');
  }
  if (canQueryNotify.value) {
    keys.push('notify-logs');
  }
  if (canQueryReconcile.value) {
    keys.push('reconcile');
  }
  return keys;
});

const activeTab = ref<PayTabKey>('merchants');
const mountedTabs = ref<Record<PayTabKey, boolean>>({
  merchants: false,
  'notify-logs': false,
  orders: false,
  reconcile: false,
  refunds: false,
});

const merchantOptions = ref<PayMerchantOptionVO[]>([]);
const sandboxModalOpen = ref(false);

const orderTabRef = ref<InstanceType<typeof PayOrderTab> | null>(null);
const refundTabRef = ref<InstanceType<typeof PayRefundTab> | null>(null);
const notifyTabRef = ref<InstanceType<typeof PayNotifyLogTab> | null>(null);

const [OrderDetailDrawer, orderDetailDrawerApi] = useVbenDrawer({
  connectedComponent: PayOrderDetailDrawer,
});

async function refreshMerchantOptions(): Promise<void> {
  if (!canQueryMerchant.value) {
    merchantOptions.value = [];
    return;
  }
  try {
    merchantOptions.value = await getPayMerchantOptionsApi();
  } catch {
    merchantOptions.value = [];
  }
}

function openOrderDetail(orderId: string): void {
  if (!orderId) {
    return;
  }
  orderDetailDrawerApi.setData({ orderId }).open();
}

async function handleOrderRelatedChanged(): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  if (mountedTabs.value.orders && orderTabRef.value) {
    tasks.push(orderTabRef.value.refresh());
  }
  if (mountedTabs.value.refunds && refundTabRef.value) {
    tasks.push(refundTabRef.value.refresh());
  }
  if (mountedTabs.value['notify-logs'] && notifyTabRef.value) {
    tasks.push(notifyTabRef.value.refresh());
  }
  await Promise.allSettled(tasks);
}

watch(
  availableTabs,
  (tabs) => {
    const firstTab = tabs[0];
    if (!firstTab) {
      return;
    }
    if (!tabs.includes(activeTab.value)) {
      activeTab.value = firstTab;
    }
  },
  { immediate: true },
);

watch(
  activeTab,
  (tab) => {
    if (!availableTabs.value.includes(tab)) {
      return;
    }
    mountedTabs.value[tab] = true;
  },
  { immediate: true },
);

onMounted(() => {
  if (canQueryMerchant.value) {
    void refreshMerchantOptions();
  }
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden"
      data-testid="ext-pay-page"
    >
      <header
        class="bg-card flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-md px-4 py-3"
      >
        <div class="flex flex-col gap-0.5">
          <h1 class="text-foreground m-0 text-base font-semibold">支付中心</h1>
          <p class="text-muted-foreground m-0 text-xs">
            多租户直连微信支付、支付宝与 MOCK
            模拟通道，统一收单、退款、验签通知与三源日终对账。
          </p>
        </div>

        <Button
          v-if="canTestSandbox"
          data-testid="ext-pay-open-sandbox-btn"
          html-type="button"
          type="primary"
          @click="sandboxModalOpen = true"
        >
          沙箱收银测试
        </Button>
      </header>

      <template v-if="availableTabs.length > 0">
        <div class="bg-card shrink-0 rounded-md px-4 pt-1">
          <Tabs
            v-model:active-key="activeTab"
            class="ext-pay-tabs"
            data-testid="ext-pay-tabs"
          >
            <TabPane v-if="canQueryMerchant" key="merchants">
              <template #tab>
                <span data-testid="ext-pay-tab-merchants">商户通道配置</span>
              </template>
            </TabPane>

            <TabPane v-if="canQueryOrder" key="orders">
              <template #tab>
                <span data-testid="ext-pay-tab-orders">支付订单台账</span>
              </template>
            </TabPane>

            <TabPane v-if="canQueryRefund" key="refunds">
              <template #tab>
                <span data-testid="ext-pay-tab-refunds">退款单台账</span>
              </template>
            </TabPane>

            <TabPane v-if="canQueryNotify" key="notify-logs">
              <template #tab>
                <span data-testid="ext-pay-tab-notify-logs">异步通知日志</span>
              </template>
            </TabPane>

            <TabPane v-if="canQueryReconcile" key="reconcile">
              <template #tab>
                <span data-testid="ext-pay-tab-reconcile">日终对账与差异</span>
              </template>
            </TabPane>
          </Tabs>
        </div>

        <div class="min-h-0 flex-1 overflow-hidden">
          <div
            v-if="canQueryMerchant && mountedTabs.merchants"
            v-show="activeTab === 'merchants'"
            class="h-full"
          >
            <PayMerchantTab @merchants-changed="refreshMerchantOptions" />
          </div>

          <div
            v-if="canQueryOrder && mountedTabs.orders"
            v-show="activeTab === 'orders'"
            class="h-full"
          >
            <PayOrderTab
              ref="orderTabRef"
              :merchant-options="merchantOptions"
              @refunded="handleOrderRelatedChanged"
              @view-order="openOrderDetail"
            />
          </div>

          <div
            v-if="canQueryRefund && mountedTabs.refunds"
            v-show="activeTab === 'refunds'"
            class="h-full"
          >
            <PayRefundTab
              ref="refundTabRef"
              :merchant-options="merchantOptions"
              @view-order="openOrderDetail"
            />
          </div>

          <div
            v-if="canQueryNotify && mountedTabs['notify-logs']"
            v-show="activeTab === 'notify-logs'"
            class="h-full"
          >
            <PayNotifyLogTab
              ref="notifyTabRef"
              :merchant-options="merchantOptions"
            />
          </div>

          <div
            v-if="canQueryReconcile && mountedTabs.reconcile"
            v-show="activeTab === 'reconcile'"
            class="h-full"
          >
            <PayReconcileTab :merchant-options="merchantOptions" />
          </div>
        </div>
      </template>

      <div
        v-else
        class="bg-card text-muted-foreground flex flex-1 items-center justify-center rounded-md p-8 text-sm"
        data-testid="ext-pay-no-access"
      >
        当前账号暂无支付中心查询权限。
      </div>

      <OrderDetailDrawer @changed="handleOrderRelatedChanged" />

      <PaySandboxModal
        v-if="canTestSandbox"
        v-model:open="sandboxModalOpen"
        :merchant-options="merchantOptions"
        @activity="handleOrderRelatedChanged"
      />
    </div>
  </Page>
</template>

<style scoped>
.ext-pay-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 0;
}

.ext-pay-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}

.ext-pay-tabs :deep(.ant-tabs-content-holder) {
  display: none;
}
</style>
