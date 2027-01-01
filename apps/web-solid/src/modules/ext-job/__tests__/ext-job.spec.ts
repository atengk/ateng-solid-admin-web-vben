import type { ExtJobMetaVO } from '../api/job';
import type {
  JobEmbedBridgeHandle,
  JobEmbedMountOptions,
  JobEmbedSdkApi,
} from '../embed-sdk-loader';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, nextTick } from 'vue';

import { updatePreferences } from '@vben/preferences';
import { initStores, useAccessStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import {
  resetJobEmbedSdkLoaderForTest,
  resolveJobEmbedSdkUrl,
} from '../embed-sdk-loader';
import extJobDescriptor from '../index';
import ExtJobConsoleView from '../views/index.vue';

/**
 * VBen 生态端 ext-job 分布式任务调度中心同源 IIFE 桥接加载、主题/租户/令牌联动、
 * 卸载回收、代理围栏与零私有依赖边界单元测试。
 *
 * @author Ateng
 * @since 2027-01-01
 */

const jobApiMocks = vi.hoisted(() => ({
  getExtJobMetaApi: vi.fn<() => Promise<ExtJobMetaVO>>(),
}));

vi.mock('../api/job', async () => {
  const actual =
    await vi.importActual<typeof import('../api/job')>('../api/job');
  return {
    ...actual,
    getExtJobMetaApi: jobApiMocks.getExtJobMetaApi,
  };
});

interface TestGlobalWindow extends Window {
  AtengJobEmbed?: JobEmbedSdkApi;
}

function createMeta(overrides: Partial<ExtJobMetaVO> = {}): ExtJobMetaVO {
  return {
    allowedWorkerGroups: [],
    authHeaderName: 'satoken-admin',
    authHeaderPrefix: '',
    canSwitchTenant: true,
    consoleUrl: '/admin/ext/job/console/ateng-job/',
    grantedPermissions: ['ext:job:view', 'ext:job:definition:write'],
    initialTenantScope: '0',
    mode: 'remote',
    multiTenantEnabled: true,
    tenantHeaderName: 'X-Ateng-Job-Tenant',
    upstreamConfigured: true,
    workerAuthMode: 'HMAC_SHA256',
    workerEnabled: true,
    workerGroup: 'solid-server',
    workerRunning: true,
    ...overrides,
  };
}

function collectSourceFiles(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      result.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(fullPath);
    }
  }
  return result;
}

async function flushUi(waitMs = 30): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, waitMs));
  await nextTick();
}

describe('vben ext-job distributed console embed, dynamic IIFE loader & pure vben guards', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const vbenRepoRoot = resolve(currentDir, '../../../../../..');
  const webSolidRoot = resolve(currentDir, '../../../..');

  beforeEach(() => {
    vi.clearAllMocks();
    resetJobEmbedSdkLoaderForTest();
    delete (window as TestGlobalWindow).AtengJobEmbed;
    updatePreferences({ theme: { mode: 'light' } });
    jobApiMocks.getExtJobMetaApi.mockResolvedValue(createMeta());
  });

  afterEach(() => {
    document.body.innerHTML = '';
    delete (window as TestGlobalWindow).AtengJobEmbed;
    resetJobEmbedSdkLoaderForTest();
    vi.restoreAllMocks();
  });

  it('registers descriptor, enforces zero private package deps and verifies Vite & Nginx SSE proxy fences', () => {
    expect(extJobDescriptor.id).toBe('job');
    expect(
      normalizeViewComponentPath('../modules/ext-job/views/index.vue'),
    ).toBe('/ext/job/index.vue');
    expect(normalizeViewComponentPath('ext/job/index')).toBe(
      '/ext/job/index.vue',
    );
    expect(resolveJobEmbedSdkUrl('/admin/ext/job/console/ateng-job/')).toBe(
      '/admin/ext/job/console/ateng-job/embed-sdk.js',
    );
    expect(resolveJobEmbedSdkUrl('/admin/ext/job/console/ateng-job')).toBe(
      '/admin/ext/job/console/ateng-job/embed-sdk.js',
    );

    const rootPkg = readFileSync(resolve(vbenRepoRoot, 'package.json'), 'utf8');
    const appPkg = readFileSync(resolve(webSolidRoot, 'package.json'), 'utf8');
    expect(rootPkg).not.toMatch(/@atengk\//);
    expect(appPkg).not.toMatch(/@atengk\//);

    const sourceFiles = collectSourceFiles(moduleRoot);
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(content).not.toMatch(
        /(?:@atengk\/|['"]ant-design-vue['"]|@logicflow\/|\bas\s+any\b|@ts-expect-error|\bv-html\b|innerHTML|!important|#[0-9a-fA-F]{3,8}\b)/,
      );
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }

    const viteCfg = readFileSync(
      resolve(webSolidRoot, 'vite.config.ts'),
      'utf8',
    );
    expect(viteCfg).toContain('// === EXT:JOB_PROXY:START ===');
    expect(viteCfg).toContain('// === EXT:JOB_PROXY:END ===');
    expect(viteCfg).toContain(
      '/admin/ext/job/console/ateng-job/api/v1/executions',
    );

    const nginxTpl = readFileSync(
      resolve(vbenRepoRoot, 'deploy/docker/default.conf.template'),
      'utf8',
    );
    expect(nginxTpl).toContain('# === EXT:JOB_PROXY:START ===');
    expect(nginxTpl).toContain('# === EXT:JOB_PROXY:END ===');
    expect(nginxTpl).toContain(
      'location ^~ /admin/ext/job/console/ateng-job/api/v1/executions/',
    );
    expect(nginxTpl).toContain('logs/stream$');
    expect(nginxTpl).toContain('proxy_buffering off;');
    expect(nginxTpl).toContain('proxy_read_timeout 1800s;');
  });

  it('mounts AtengJobEmbed via same-origin global SDK, syncs theme/tenant/token and destroys on unmount', async () => {
    const handles: Array<{
      destroy: ReturnType<typeof vi.fn>;
      setTenant: ReturnType<typeof vi.fn>;
      setTheme: ReturnType<typeof vi.fn>;
      setToken: ReturnType<typeof vi.fn>;
    }> = [];
    const mountSpy = vi.fn(
      (options: JobEmbedMountOptions): JobEmbedBridgeHandle => {
        const iframe = document.createElement('iframe');
        options.container?.append(iframe);
        const handle = {
          destroy: vi.fn(() => {
            iframe.remove();
          }),
          getCapabilities: vi.fn(() => null),
          iframe,
          navigate: vi.fn(),
          setSidebar: vi.fn(),
          setTenant: vi.fn(),
          setTheme: vi.fn(),
          setToken: vi.fn(),
        };
        handles.push(handle);
        return handle;
      },
    );
    (window as TestGlobalWindow).AtengJobEmbed = { mount: mountSpy };

    registerSolidIcons();
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ExtJobConsoleView);
    await initStores(app, { namespace: `vben-ext-job-${Date.now()}` });
    await setupI18n(app);

    const accessStore = useAccessStore();
    accessStore.setAccessToken('vben-satoken-001');
    const tenantStore = useTenantStore();
    tenantStore.initForUser({
      avatar: '',
      enabledExtensions: ['job'],
      nickname: '超级管理员',
      passwordNeedsChange: false,
      permissions: ['ext:job:view'],
      roles: ['super_admin'],
      tenantEnabled: true,
      tenantId: '0',
      tenantName: '平台默认租户',
      userId: '1',
      username: 'admin',
    });

    app.mount(container);
    await flushUi(50);

    expect(mountSpy).toHaveBeenCalledTimes(1);
    const opts = mountSpy.mock.calls[0]?.[0];
    expect(opts?.consoleUrl).toBe('/admin/ext/job/console/ateng-job/');
    expect(opts?.authMode).toBe('token');
    expect(opts?.authHeaderName).toBe('satoken-admin');
    expect(opts?.authHeaderPrefix).toBe('');
    expect(opts?.tenantHeaderName).toBe('X-Ateng-Job-Tenant');
    expect(opts?.tenantId).toBe('0');
    expect(opts?.density).toBe('compact');
    expect(opts?.sidebar).toBe('collapsed');
    expect(opts?.syncHostQuery).toBe('jobPath');
    expect(await opts?.getAccessToken?.('init')).toBe('vben-satoken-001');

    opts?.onReady?.();
    opts?.onCapabilities?.({ celExpression: true, logSearch: true });
    await flushUi(20);
    expect(
      container.querySelector('[data-testid="ext-job-console-status-badge"]')
        ?.textContent,
    ).toContain('控制台已就绪');
    expect(
      container.querySelector('[data-testid="ext-job-cap-log-search"]'),
    ).not.toBeNull();

    // 切换暗黑模式应同步桥接
    updatePreferences({ theme: { mode: 'dark' } });
    await flushUi(20);
    expect(handles[0]?.setTheme).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'dark' }),
    );

    // 刷新令牌应同步桥接
    accessStore.setAccessToken('vben-satoken-002');
    await flushUi(20);
    expect(handles[0]?.setToken).toHaveBeenCalledWith(
      'vben-satoken-002',
      undefined,
      '0',
    );

    app.unmount();
    container.remove();
    expect(handles[0]?.destroy).toHaveBeenCalledTimes(1);
  });

  it('shows warning alert and skips console mount when upstream server is unconfigured', async () => {
    jobApiMocks.getExtJobMetaApi.mockResolvedValueOnce(
      createMeta({ upstreamConfigured: false }),
    );
    const mountSpy = vi.fn();
    (window as TestGlobalWindow).AtengJobEmbed = { mount: mountSpy };

    registerSolidIcons();
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ExtJobConsoleView);
    await initStores(app, { namespace: `vben-ext-job-unconf-${Date.now()}` });
    await setupI18n(app);

    app.mount(container);
    await flushUi(50);

    expect(mountSpy).not.toHaveBeenCalled();
    expect(
      container.querySelector('[data-testid="ext-job-unconfigured"]'),
    ).not.toBeNull();

    app.unmount();
    container.remove();
  });
});
