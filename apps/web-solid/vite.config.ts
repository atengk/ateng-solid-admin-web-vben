import process from 'node:process';

import { defineConfig } from '@vben/vite-config';

import { loadEnv } from 'vite';

const DEFAULT_WEB_PORT = 28_001;
const DEFAULT_PROXY_TARGET = 'http://127.0.0.1:28100';

export default defineConfig(async (config) => {
  const mode = config?.mode || 'development';
  const env = loadEnv(mode, process.cwd());
  const port = Number(env.VITE_PORT || DEFAULT_WEB_PORT);
  const proxyTarget = env.VITE_PROXY_TARGET || DEFAULT_PROXY_TARGET;

  const adminProxy = {
    '/admin': {
      changeOrigin: true,
      target: proxyTarget,
      ws: false,
    },
  };

  return {
    application: {
      archiver: false,
      nitroMock: false,
      printInfoMap: {
        'ateng-solid Repo':
          'https://github.com/atengk/ateng-solid-admin-web-vben',
      },
    },
    vite: {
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
