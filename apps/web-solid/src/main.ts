import { initPreferences } from '@vben/preferences';
import { unmountGlobalLoading } from '@vben/utils';

import {
  applySolidPreferenceMigrations,
  overridesPreferences,
} from './preferences';

/**
 * 应用初始化完成之后再进行页面加载渲染。
 */
async function initApplication() {
  const env = import.meta.env.PROD ? 'prod' : 'dev';
  // 使用固定实例命名空间，避免包版本升级导致用户本地偏好与工作租户缓存失效
  const namespace = `${import.meta.env.VITE_APP_NAMESPACE}-${env}`;

  await initPreferences({
    namespace,
    overrides: overridesPreferences,
  });
  applySolidPreferenceMigrations(namespace);

  const { bootstrap } = await import('./bootstrap');
  await bootstrap(namespace);

  unmountGlobalLoading();
}

void initApplication();
