import process from 'node:process';

import { defineConfig } from '@vben/vite-config';

import { loadEnv } from 'vite';

const DEFAULT_WEB_PORT = 28_001;
const DEFAULT_PROXY_TARGET = 'http://127.0.0.1:28100';
const LOCAL_PROXY_HOSTS = new Set(['127.0.0.1', '::1', '[::1]', 'localhost']);

/**
 * 判断代理目标是否需要覆写 Host 头。
 * 指向本机后端时保留浏览器原始 Host，使微服务网关按同源请求放行，避免多端并行调试触发 CORS 403。
 */
function shouldChangeProxyOrigin(target: string): boolean {
  try {
    const { hostname } = new URL(target);
    return !LOCAL_PROXY_HOSTS.has(hostname.toLowerCase());
  } catch {
    return true;
  }
}

export default defineConfig(async (config) => {
  const mode = config?.mode || 'development';
  const env = loadEnv(mode, process.cwd());
  const port = Number(env.VITE_PORT || DEFAULT_WEB_PORT);
  const proxyTarget = env.VITE_PROXY_TARGET || DEFAULT_PROXY_TARGET;

  const adminProxy = {
    '/admin/ext/notice/stream': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 1_800_000,
      target: proxyTarget,
      timeout: 1_800_000,
      ws: false,
    },
    // === EXT:SCREEN_PROXY:START ===
    '/admin/ext/screen/ws': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 3_600_000,
      target: proxyTarget,
      timeout: 3_600_000,
      ws: true,
    },
    '/public/ext/screen/ws': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 3_600_000,
      target: proxyTarget,
      timeout: 3_600_000,
      ws: true,
    },
    '/public/ext/screen': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 60_000,
      target: proxyTarget,
      timeout: 60_000,
      ws: false,
    },
    // === EXT:SCREEN_PROXY:END ===
    // === EXT:AI_PROXY:START ===
    '/admin/ext/ai/chat/stream': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 300_000,
      target: proxyTarget,
      timeout: 300_000,
      ws: false,
    },
    // === EXT:AI_PROXY:END ===
    // === EXT:I18N_PROXY:START ===
    '/public/ext/i18n': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    // === EXT:I18N_PROXY:END ===
    // === EXT:JOB_PROXY:START ===
    '/admin/ext/job/console/ateng-job/api/v1/executions': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 1_800_000,
      target: proxyTarget,
      timeout: 1_800_000,
      ws: false,
    },
    '/admin/ext/job/console': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 120_000,
      target: proxyTarget,
      timeout: 120_000,
      ws: false,
    },
    // === EXT:JOB_PROXY:END ===
    '/admin': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 120_000,
      target: proxyTarget,
      timeout: 120_000,
      ws: false,
    },
    '/storage/local/download': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 60_000,
      target: proxyTarget,
      timeout: 60_000,
      ws: false,
    },
    // === EXT:OPENAPI_PROXY:START ===
    '/swagger-ui': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/v3/api-docs': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/docs': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/doc': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/webjars': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/swagger-resources': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    // === EXT:OPENAPI_PROXY:END ===
    // === EXT:SSO_SERVER_PROXY:START ===
    '/.well-known': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    '/oauth2': {
      changeOrigin: shouldChangeProxyOrigin(proxyTarget),
      proxyTimeout: 30_000,
      target: proxyTarget,
      timeout: 30_000,
      ws: false,
    },
    // === EXT:SSO_SERVER_PROXY:END ===
  };

  return {
    application: {
      archiver: false,
      // 禁用上游硬编码仅扫描 src/locales/langs/**/*.json 的预编译插件，确保扩展模块 locales/*.json 与核心语言包同源即时生效
      i18n: false,
      nitroMock: false,
      printInfoMap: {
        'ateng-solid Repo':
          'https://github.com/atengk/ateng-solid-admin-web-vben',
      },
    },
    vite: {
      define: {
        __INTLIFY_PROD_DEVTOOLS__: false,
        __VUE_I18N_FULL_INSTALL__: true,
        __VUE_I18N_LEGACY_API__: false,
      },
      preview: {
        host: true,
        port,
        proxy: adminProxy,
      },
      server: {
        host: true,
        port,
        proxy: adminProxy,
      },
    },
  };
});
