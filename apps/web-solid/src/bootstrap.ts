import { createApp, h, watchEffect } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { registerLoadingDirective } from '@vben/common-ui/es/loading';
import { preferences } from '@vben/preferences';
import { initStores, useAccessStore } from '@vben/stores';
import '@vben/styles';
import '@vben/styles/antdv-next';

import { useTitle } from '@vueuse/core';
import { ConfigProvider, message } from 'antdv-next';

import { isServerErrorCode, registerRequestHandlers } from '#/api';
import { $t, setupI18n } from '#/locales';
import { reloadAccessRoutes } from '#/router/access';
import {
  registerAuthNavigation,
  registerTenantRouteController,
  useAuthStore,
  useTenantStore,
} from '#/store';
import { registerSolidIcons } from '#/utils';

import { renderLayeredAntdHolder } from './adapter/antd-layer';
import { initComponentAdapter } from './adapter/component';
import { initSetupVbenForm } from './adapter/form';
import { initVbenVxeTable } from './adapter/vxe-table';
import App from './app.vue';
import TraceErrorToast from './components/trace-error-toast.vue';
import { resetDynamicRoutes, resetRoutes, router } from './router';

async function bootstrap(namespace: string) {
  // 1. 注册离线图标集、初始化组件适配器与 VBen 表单/表格底座，并前置锁定 antd 全局浮层级联层
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();
  ConfigProvider.config({
    holderRender: renderLayeredAntdHolder,
  });

  const app = createApp(App);

  registerLoadingDirective(app, {
    loading: 'loading',
    spinning: 'spinning',
  });

  await setupI18n(app);
  await initStores(app, { namespace });
  registerAccessDirective(app);

  const { initTippy } = await import('@vben/common-ui/es/tippy');
  initTippy(app);

  app.use(router);

  // 2. 注入导航控制、跨租户路由重置器并挂载 /admin 请求客户端 4 段运行时处理器
  registerAuthNavigation(router, resetRoutes);
  registerTenantRouteController({
    reloadAccessRoutes,
    resetDynamicRoutes,
  });
  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const tenantStore = useTenantStore();

  registerRequestHandlers({
    getAccessToken: () => accessStore.accessToken,
    getActiveTenantId: () => tenantStore.activeTenantId,
    getLocale: () => preferences.app.locale,
    onErrorMessage: (msg, error) => {
      const traceId = error.traceId?.trim();
      if (isServerErrorCode(error.code) && traceId) {
        const toastKey = `server-trace-${traceId}`;
        message.error({
          content: h(TraceErrorToast, {
            message: msg,
            onClose: () => {
              message.destroy(toastKey);
            },
            traceId,
          }),
          duration: 6,
          key: toastKey,
          pauseOnHover: true,
        });
        return;
      }
      message.error(msg);
    },
    onInvalidTenantSwitch: async (msg) => {
      if (tenantStore.isGuardInitializing) {
        return;
      }
      message.warning(msg);
      await tenantStore.handleHttpInvalidTenantSwitch(router);
    },
    onUnauthorized: async (_reason, msg) => {
      message.warning(msg);
      await authStore.logout({
        redirect: router.currentRoute.value.fullPath,
        remote: false,
        router,
      });
    },
  });

  const { MotionPlugin } = await import('@vben/plugins/motion');
  app.use(MotionPlugin);

  watchEffect(() => {
    if (preferences.app.dynamicTitle) {
      const routeTitle = router.currentRoute.value.meta?.title;
      const pageTitle =
        (routeTitle ? `${$t(routeTitle)} - ` : '') + preferences.app.name;
      useTitle(pageTitle);
    }
  });

  app.mount('#app');
}

export { bootstrap };
