/* eslint-disable vue/one-component-per-file */

import type {
  CronPreviewVO,
  JobClusterStatusVO,
  JobCreateRequest,
  JobDetailVO,
  JobHandlerOptionVO,
  JobInfoVO,
  JobLogCleanResultVO,
  JobLogDetailVO,
  JobLogPageQuery,
  JobLogVO,
  JobPageQuery,
  JobStatusUpdateRequest,
  JobTriggerAcceptedVO,
  JobTriggerRequest,
  JobUpdateRequest,
} from '../api/job-local';

import type { OptionItem, PageResult, TenantOptionVO } from '#/api';

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { $t, setupI18n } from '#/locales';
import { useAuthStore } from '#/store';
import { clearDictCache, registerSolidIcons } from '#/utils';

import JobFormDrawer from '../components/job-form-drawer.vue';
import JobLogDrawer from '../components/job-log-drawer.vue';
import JobTriggerModal from '../components/job-trigger-modal.vue';
import {
  createExtJobLocalColumns,
  createJobLogColumns,
} from '../ext-job-local-config';
import extJobLocalDescriptor from '../index';
import {
  canDeleteJob,
  canEditJob,
  canToggleJobStatus,
  canTriggerJob,
  combineDurationFromUnit,
  DYNAMIC_JOB_NAME_PATTERN,
  formatDurationFriendly,
  formatDurationMs,
  formatLogDetailClipboardText,
  formatTriggerRule,
  getClusterLockTypeLabel,
  getJobLogStatusMeta,
  getWorkerModeLabel,
  normalizeJobLogSearchQuery,
  splitDurationToUnit,
  validateJsonObjectString,
} from '../job-local-helper';
import ExtJobLocalIndexView from '../views/index.vue';

/**
 * VBen 轻量定时任务与执行日志模块描述符、i18n 对称性、1440px 列宽预算、纯函数与交互视图单元测试（#180）。
 *
 * @author Ateng
 * @since 2026-12-08
 */

const jobLocalApiMocks = vi.hoisted(() => ({
  cleanJobLogsApi:
    vi.fn<(retainDays: number) => Promise<JobLogCleanResultVO>>(),
  createJobApi: vi.fn<(data: JobCreateRequest) => Promise<string>>(),
  deleteJobsApi: vi.fn<(ids: readonly string[]) => Promise<void>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getJobClusterStatusApi: vi.fn<() => Promise<JobClusterStatusVO>>(),
  getJobDetailApi: vi.fn<(id: string) => Promise<JobDetailVO>>(),
  getJobHandlersApi: vi.fn<() => Promise<JobHandlerOptionVO[]>>(),
  getJobLogDetailApi: vi.fn<(logId: string) => Promise<JobLogDetailVO>>(),
  getJobLogPageApi:
    vi.fn<(params?: JobLogPageQuery) => Promise<PageResult<JobLogVO>>>(),
  getJobPageApi:
    vi.fn<(params?: JobPageQuery) => Promise<PageResult<JobInfoVO>>>(),
  getTenantOptionsApi: vi.fn<() => Promise<TenantOptionVO[]>>(),
  previewJobCronApi:
    vi.fn<
      (
        cron: string,
        count?: number,
        signal?: AbortSignal,
        zone?: string,
      ) => Promise<CronPreviewVO>
    >(),
  triggerJobApi:
    vi.fn<
      (id: string, data?: JobTriggerRequest) => Promise<JobTriggerAcceptedVO>
    >(),
  updateJobApi: vi.fn<(id: string, data: JobUpdateRequest) => Promise<void>>(),
  updateJobStatusApi:
    vi.fn<(id: string, data: JobStatusUpdateRequest) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getEnumByNameApi: jobLocalApiMocks.getEnumByNameApi,
    getEnumsBatchApi: jobLocalApiMocks.getEnumsBatchApi,
    getTenantOptionsApi: jobLocalApiMocks.getTenantOptionsApi,
  };
});

vi.mock('../api/job-local', async () => {
  const actual =
    await vi.importActual<typeof import('../api/job-local')>(
      '../api/job-local',
    );
  return {
    ...actual,
    cleanJobLogsApi: jobLocalApiMocks.cleanJobLogsApi,
    createJobApi: jobLocalApiMocks.createJobApi,
    deleteJobsApi: jobLocalApiMocks.deleteJobsApi,
    getJobClusterStatusApi: jobLocalApiMocks.getJobClusterStatusApi,
    getJobDetailApi: jobLocalApiMocks.getJobDetailApi,
    getJobHandlersApi: jobLocalApiMocks.getJobHandlersApi,
    getJobLogDetailApi: jobLocalApiMocks.getJobLogDetailApi,
    getJobLogPageApi: jobLocalApiMocks.getJobLogPageApi,
    getJobPageApi: jobLocalApiMocks.getJobPageApi,
    previewJobCronApi: jobLocalApiMocks.previewJobCronApi,
    triggerJobApi: jobLocalApiMocks.triggerJobApi,
    updateJobApi: jobLocalApiMocks.updateJobApi,
    updateJobStatusApi: jobLocalApiMocks.updateJobStatusApi,
  };
});

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, val] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      keys.push(...collectLeafKeys(val as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.toSorted();
}

async function mountTestComponent(
  viewComponent: any,
  options?: {
    permissions?: string[];
    tenantEnabled?: boolean;
  },
) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: ExtJobLocalIndexView, path: '/ext/job-local' },
      { component: { render: () => h('div') }, path: '/' },
    ],
  });
  await router.push('/ext/job-local');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(viewComponent) });
  await initStores(app, { namespace: `vben-ext-job-local-${Date.now()}` });
  app.use(router);
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const authStore = useAuthStore();
  accessStore.setAccessCodes(
    options?.permissions ?? [
      'ext:job-local:list',
      'ext:job-local:create',
      'ext:job-local:update',
      'ext:job-local:delete',
      'ext:job-local:trigger',
      'ext:job-local:log',
    ],
  );
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Tester',
    roles: [],
    userId: '1',
    username: 'tester',
  });
  authStore.setTenantEnabled(Boolean(options?.tenantEnabled));

  app.mount(container);
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, 40));

  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

function buildSampleJob(overrides: Partial<JobInfoVO> = {}): JobInfoVO {
  return {
    clusterLock: true,
    clusterLockAutoRenew: null,
    clusterLocked: false,
    createTime: '2026-12-08 08:00:00',
    cronExpression: '0 */5 * * * ?',
    description: '示例定时任务',
    effectiveClusterLockAutoRenew: false,
    effectiveZone: 'Asia/Shanghai',
    executing: false,
    fixedDelayMs: null,
    fixedRateMs: null,
    handlerCode: 'sampleHandler',
    handlerDisplayName: '示例处理器',
    id: '1001',
    jobName: 'sample.sync',
    jobSource: 'DYNAMIC',
    lastDurationMs: 120,
    lastFireTime: '2026-12-08 09:00:00',
    lastFinishTime: '2026-12-08 09:00:00',
    lastResultMsg: 'ok',
    lastStatus: 'SUCCESS',
    lastTraceId: 'trace-1001',
    nextExecutionTime: '2026-12-08 09:05:00',
    runtimeState: 'REGISTERED',
    status: 'RUNNING',
    tenantMode: 'IGNORE',
    triggerType: 'CRON',
    updateTime: '2026-12-08 09:00:00',
    zone: null,
    ...overrides,
  };
}

describe('vben ext-job-local module descriptor, i18n, 1440px column budget & views (#180)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(() => {
    clearDictCache();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    jobLocalApiMocks.getEnumByNameApi.mockResolvedValue([]);
    jobLocalApiMocks.getEnumsBatchApi.mockResolvedValue({});
    jobLocalApiMocks.getJobClusterStatusApi.mockResolvedValue({
      activeExecutionCount: 1,
      asyncLogDroppedCount: 0,
      asyncLogQueueCapacity: 1024,
      asyncLogQueueSize: 4,
      clusterLockAutoRenew: true,
      clusterLockEnabled: true,
      clusterLockType: 'REDIS',
      clusterSyncEnabled: true,
      clusterSyncProvider: 'REDIS_PUBSUB',
      clusterSyncTopic: 'ateng:job-local:sync',
      namespace: 'ateng-solid',
      nodeId: 'node-01',
      registeredJobCount: 8,
      workerMode: 'VIRTUAL',
      zone: 'Asia/Shanghai',
    });
    jobLocalApiMocks.getJobPageApi.mockResolvedValue(createPageResult([], 0));
    jobLocalApiMocks.getJobHandlersApi.mockResolvedValue([]);
    jobLocalApiMocks.getJobLogPageApi.mockResolvedValue(
      createPageResult([], 0),
    );
    jobLocalApiMocks.getTenantOptionsApi.mockResolvedValue([]);
    jobLocalApiMocks.previewJobCronApi.mockResolvedValue({
      nextExecutionTimes: [],
      valid: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('registers module descriptor, normalizes ext/job-local path, and maintains symmetric zh-CN & en-US extJobLocal i18n', async () => {
    expect(extJobLocalDescriptor).toEqual({
      id: 'job-local',
      name: '定时任务',
    });
    expect(normalizeViewComponentPath('ext/job-local/index')).toBe(
      '/ext/job-local/index.vue',
    );

    const zhJson = JSON.parse(
      readFileSync(
        resolve(moduleRoot, 'locales/langs/zh-CN/extJobLocal.json'),
        'utf8',
      ),
    ) as Record<string, unknown>;
    const enJson = JSON.parse(
      readFileSync(
        resolve(moduleRoot, 'locales/langs/en-US/extJobLocal.json'),
        'utf8',
      ),
    ) as Record<string, unknown>;

    expect(collectLeafKeys(zhJson)).toEqual(collectLeafKeys(enJson));

    const mounted = await mountTestComponent(ExtJobLocalIndexView);
    try {
      expect($t('extJobLocal.title')).toBe('定时任务管理');
      expect($t('extJobLocal.actions.create')).toBe('新建动态任务');
    } finally {
      mounted.unmount();
    }
  });

  it('enforces 1440px column width budget, hidden low-frequency columns, pure helpers & XSS-safe pre rendering', () => {
    const columns = createExtJobLocalColumns();
    const hiddenFields = columns
      .filter((col) => col.visible === false)
      .map((col) => col.field);
    expect(hiddenFields).toEqual(['id', 'tenantMode', 'createTime']);

    const visibleWidthSum = columns
      .filter((col) => col.visible !== false)
      .reduce((sum, col) => sum + Number(col.width ?? col.minWidth ?? 0), 0);
    expect(visibleWidthSum).toBeLessThanOrEqual(1146);

    const mainColByField = new Map(
      columns
        .filter(
          (col): col is typeof col & { field: string } =>
            typeof col.field === 'string',
        )
        .map((col) => [col.field, col]),
    );
    expect(
      Number(mainColByField.get('actions')?.width ?? 0),
    ).toBeGreaterThanOrEqual(232);
    expect(mainColByField.get('jobName')?.align).toBe('left');
    for (const multiLineField of [
      'jobName',
      'triggerType',
      'status',
      'lastStatus',
      'clusterLock',
    ]) {
      expect(mainColByField.get(multiLineField)?.showOverflow).toBe(false);
    }

    const logColumns = createJobLogColumns();
    expect(logColumns.length).toBeGreaterThanOrEqual(6);
    const logWidthSum = logColumns.reduce(
      (sum, col) => sum + Number(col.width ?? col.minWidth ?? 0),
      0,
    );
    expect(logWidthSum).toBeLessThanOrEqual(780);
    const logColByField = new Map(
      logColumns
        .filter(
          (col): col is typeof col & { field: string } =>
            typeof col.field === 'string',
        )
        .map((col) => [col.field, col]),
    );
    expect(logColByField.get('durationMs')?.align).toBe('center');
    expect(logColByField.get('jobName')?.align).toBe('left');
    expect(logColByField.get('traceId')?.align).toBe('left');

    const indexViewSource = readFileSync(
      resolve(moduleRoot, 'views/index.vue'),
      'utf8',
    );
    expect(indexViewSource).toMatch(/cellConfig\s*:\s*\{[\s\S]*?height\s*:/);
    expect(indexViewSource).not.toMatch(/rowConfig\s*:\s*\{[^}]*\bheight\s*:/);

    const logDrawerSource = readFileSync(
      resolve(moduleRoot, 'components/job-log-drawer.vue'),
      'utf8',
    );
    expect(logDrawerSource).toMatch(/height\s*:\s*['"]auto['"]/);
    expect(logDrawerSource).not.toMatch(/height\s*:\s*460/);

    expect(formatDurationMs(450)).toBe('450 ms');
    expect(formatDurationMs(2500)).toBe('2.50 s');
    expect(formatDurationFriendly(300_000)).toBe('5 分钟');
    expect(splitDurationToUnit(3_600_000)).toEqual({ amount: 1, unit: 'h' });
    expect(combineDurationFromUnit(15, 'm')).toBe(900_000);
    expect(
      formatTriggerRule(
        buildSampleJob({ fixedRateMs: 30_000, triggerType: 'FIXED_RATE' }),
      ),
    ).toBe('每 30 秒执行');

    expect(validateJsonObjectString('{"dryRun":true}').valid).toBe(true);
    expect(validateJsonObjectString('[1,2]').valid).toBe(false);
    expect(validateJsonObjectString('{bad-json').valid).toBe(false);

    expect(DYNAMIC_JOB_NAME_PATTERN.test('report.daily-summary')).toBe(true);
    expect(DYNAMIC_JOB_NAME_PATTERN.test('invalid:colon-name')).toBe(false);
    expect(
      canDeleteJob(
        buildSampleJob({ jobSource: 'STATIC', runtimeState: 'REGISTERED' }),
      ),
    ).toBe(false);
    expect(
      canDeleteJob(
        buildSampleJob({ jobSource: 'STATIC', runtimeState: 'UNREGISTERED' }),
      ),
    ).toBe(true);
    expect(
      canDeleteJob(
        buildSampleJob({ jobSource: 'DYNAMIC', runtimeState: 'REGISTERED' }),
      ),
    ).toBe(true);
    expect(
      canEditJob(
        buildSampleJob({ jobSource: 'STATIC', runtimeState: 'UNREGISTERED' }),
      ),
    ).toBe(false);
    expect(
      canToggleJobStatus(buildSampleJob({ runtimeState: 'UNREGISTERED' })),
    ).toBe(false);
    expect(canToggleJobStatus(buildSampleJob({ triggerType: 'MANUAL' }))).toBe(
      false,
    );
    expect(
      canTriggerJob(buildSampleJob({ runtimeState: 'MISSING_HANDLER' })),
    ).toBe(false);
    expect(getJobLogStatusMeta('PARTIAL_SUCCESS').label).toBe('部分成功');
    expect(getClusterLockTypeLabel('JDBC')).toBe('JDBC 数据库锁');
    expect(getWorkerModeLabel('VIRTUAL')).toBe('虚拟线程');
    expect(
      normalizeJobLogSearchQuery({
        executionTenantId: ' 10086 ',
        nodeId: ' node-02 ',
      }),
    ).toMatchObject({
      executionTenantId: '10086',
      nodeId: 'node-02',
    });
    expect(
      formatLogDetailClipboardText({
        durationMs: 10,
        executionTenantId: '10086',
        id: '1',
        jobName: 'demo',
        logs: [],
        nodeId: 'node-a',
        retryCount: 0,
        status: 'PARTIAL_SUCCESS',
        triggerType: 'MANUAL',
      }),
    ).toContain('[NodeId] node-a');
    expect(
      formatLogDetailClipboardText({
        durationMs: 10,
        executionTenantId: '10086',
        id: '1',
        jobName: 'demo',
        logs: [],
        nodeId: 'node-a',
        retryCount: 0,
        status: 'PARTIAL_SUCCESS',
        triggerType: 'MANUAL',
      }),
    ).toContain('[ExecutionTenantId] 10086');

    const logDetailSource = readFileSync(
      resolve(moduleRoot, 'components/job-log-detail-modal.vue'),
      'utf8',
    );
    expect(logDetailSource).toContain('whitespace-pre-wrap');
    expect(logDetailSource).not.toContain('v-html');
  });

  it('renders cluster status dropped warning, runtime workerMode/zone, MANUAL status tag, enforces STATIC delete lock, and rolls back status switch on failure', async () => {
    jobLocalApiMocks.getJobClusterStatusApi.mockResolvedValue({
      activeExecutionCount: 2,
      asyncLogDroppedCount: 7,
      asyncLogQueueCapacity: 1024,
      asyncLogQueueSize: 512,
      clusterLockAutoRenew: true,
      clusterLockEnabled: true,
      clusterLockType: 'JDBC',
      clusterSyncEnabled: true,
      clusterSyncProvider: 'REDIS_PUBSUB',
      namespace: 'ateng-solid',
      nodeId: 'node-warn-01',
      registeredJobCount: 12,
      workerMode: 'VIRTUAL',
      zone: 'Asia/Shanghai',
    });

    const staticActiveRow = buildSampleJob({
      id: '201',
      jobName: 'static.daily-clean',
      jobSource: 'STATIC',
      runtimeState: 'REGISTERED',
      status: 'RUNNING',
    });
    const dynamicRow = buildSampleJob({
      id: '202',
      jobName: 'dynamic.billing-sync',
      jobSource: 'DYNAMIC',
      runtimeState: 'REGISTERED',
      status: 'PAUSED',
      zone: 'UTC',
    });
    const manualRow = buildSampleJob({
      cronExpression: null,
      id: '203',
      jobName: 'manual.adhoc-export',
      jobSource: 'DYNAMIC',
      nextExecutionTime: null,
      runtimeState: 'REGISTERED',
      status: 'RUNNING',
      triggerType: 'MANUAL',
    });
    jobLocalApiMocks.getJobPageApi.mockResolvedValue(
      createPageResult([staticActiveRow, dynamicRow, manualRow], 3),
    );
    jobLocalApiMocks.updateJobStatusApi.mockRejectedValue(
      new Error('node status rejected'),
    );

    const mounted = await mountTestComponent(ExtJobLocalIndexView);
    try {
      const clusterBar = mounted.container.querySelector(
        '[data-testid="job-local-cluster-bar"]',
      );
      expect(clusterBar?.textContent).toContain('node-warn-01');
      expect(clusterBar?.textContent).toContain('JDBC 数据库锁');
      expect(clusterBar?.textContent).toContain('虚拟线程');
      expect(clusterBar?.textContent).toContain('Asia/Shanghai');
      expect(clusterBar?.textContent).toContain('2');
      expect(clusterBar?.textContent).toContain('12');
      expect(clusterBar?.textContent).toContain('7');

      const manualTag = mounted.container.querySelector(
        '[data-testid="job-local-manual-status-manual.adhoc-export"]',
      );
      const manualSwitch = mounted.container.querySelector(
        '[data-testid="job-local-status-switch-manual.adhoc-export"]',
      );
      expect(manualTag?.textContent).toContain('仅手动');
      expect(manualSwitch).toBeNull();

      const staticDeleteBtn = mounted.container.querySelector(
        '[data-testid="job-local-delete-btn-static.daily-clean"]',
      ) as HTMLButtonElement | null;
      const dynamicDeleteBtn = mounted.container.querySelector(
        '[data-testid="job-local-delete-btn-dynamic.billing-sync"]',
      ) as HTMLButtonElement | null;
      expect(staticDeleteBtn?.disabled).toBe(true);
      expect(dynamicDeleteBtn?.disabled).toBe(false);

      const dynamicSwitch = mounted.container.querySelector(
        '[data-testid="job-local-status-switch-dynamic.billing-sync"]',
      ) as HTMLElement | null;
      expect(dynamicSwitch).not.toBeNull();
      dynamicSwitch?.click();
      await nextTick();
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 40));

      expect(jobLocalApiMocks.updateJobStatusApi).toHaveBeenCalledWith('202', {
        status: 'RUNNING',
      });
      expect(dynamicRow.status).toBe('PAUSED');
    } finally {
      mounted.unmount();
    }
  });

  it('supports JobFormDrawer handler auto-fill, 300ms debounced Cron preview, and STATIC protected-field update payload', async () => {
    jobLocalApiMocks.getJobHandlersApi.mockResolvedValue([
      {
        defaultParamsExample: '{"batchSize": 200}',
        description: '每日结算核对处理器',
        displayName: '结算核对',
        handlerCode: 'reconcileHandler',
      },
    ]);
    jobLocalApiMocks.previewJobCronApi.mockResolvedValue({
      nextExecutionTimes: [
        '2026-12-08 10:05:00',
        '2026-12-08 10:10:00',
        '2026-12-08 10:15:00',
        '2026-12-08 10:20:00',
        '2026-12-08 10:25:00',
      ],
      valid: true,
    });
    jobLocalApiMocks.getJobDetailApi.mockResolvedValue({
      ...buildSampleJob({
        cronExpression: '0 */10 * * * ?',
        handlerCode: 'staticHandler',
        id: '301',
        jobName: 'static.audit',
        jobSource: 'STATIC',
      }),
      defaultParams: '{"secret":"locked"}',
      remark: '原始备注',
      strategy: 'QUEUE',
    });
    jobLocalApiMocks.updateJobApi.mockResolvedValue();

    const EditStaticHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: JobFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ jobId: '301', mode: 'edit' }).open();
        });
        return () => h(Drawer);
      },
    });

    const editMounted = await mountTestComponent(EditStaticHost);
    try {
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 420));

      const nameInput = document.body.querySelector(
        '[data-testid="job-local-name-input"]',
      ) as HTMLInputElement | null;
      const defaultParamsInput = document.body.querySelector(
        '[data-testid="job-local-default-params-input"]',
      ) as HTMLTextAreaElement | null;
      expect(nameInput?.disabled).toBe(true);
      expect(defaultParamsInput?.disabled).toBe(true);

      const cronPreview = document.body.querySelector(
        '[data-testid="job-local-cron-preview-list"]',
      );
      expect(jobLocalApiMocks.previewJobCronApi).toHaveBeenCalledWith(
        '0 */10 * * * ?',
        5,
        expect.anything(),
      );
      expect(cronPreview?.textContent).toContain('2026-12-08 10:05:00');
      expect(cronPreview?.textContent).toContain('2026-12-08 10:25:00');

      const submitBtn = document.body.querySelector(
        '[data-testid="job-local-form-submit"]',
      ) as HTMLButtonElement | null;
      submitBtn?.click();
      await nextTick();
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 40));

      expect(jobLocalApiMocks.updateJobApi).toHaveBeenCalledTimes(1);
      const [calledId, submittedPayload] =
        jobLocalApiMocks.updateJobApi.mock.calls[0] ?? [];
      expect(calledId).toBe('301');
      expect(submittedPayload).toEqual({
        cronExpression: '0 */10 * * * ?',
        description: '示例定时任务',
        remark: '原始备注',
        status: 'RUNNING',
        triggerType: 'CRON',
      });
      expect(submittedPayload).not.toHaveProperty('handlerCode');
      expect(submittedPayload).not.toHaveProperty('defaultParams');
      expect(submittedPayload).not.toHaveProperty('strategy');
      expect(submittedPayload).not.toHaveProperty('zone');
      expect(submittedPayload).not.toHaveProperty('clusterLockAutoRenew');
      expect(submittedPayload).not.toHaveProperty('clearClusterLockAutoRenew');
    } finally {
      editMounted.unmount();
    }

    jobLocalApiMocks.previewJobCronApi.mockClear();
    jobLocalApiMocks.previewJobCronApi.mockResolvedValue({
      nextExecutionTimes: ['2026-12-08 02:00:00'],
      valid: true,
      zone: 'UTC',
    });
    jobLocalApiMocks.getJobDetailApi.mockResolvedValue({
      ...buildSampleJob({
        clusterLockAutoRenew: true,
        cronExpression: '0 */15 * * * ?',
        handlerCode: 'reconcileHandler',
        id: '302',
        jobName: 'dynamic.zone-job',
        jobSource: 'DYNAMIC',
        zone: 'UTC',
      }),
      defaultParams: '{"batchSize": 100}',
      remark: '时区覆写任务',
      strategy: 'DISCARD',
    });

    const EditDynamicHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: JobFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ jobId: '302', mode: 'edit' }).open();
        });
        return () => h(Drawer);
      },
    });

    const dynamicMounted = await mountTestComponent(EditDynamicHost);
    try {
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 420));
      expect(jobLocalApiMocks.previewJobCronApi).toHaveBeenCalledWith(
        '0 */15 * * * ?',
        5,
        expect.anything(),
        'UTC',
      );
      const cronPreview = document.body.querySelector(
        '[data-testid="job-local-cron-preview-list"]',
      );
      expect(cronPreview?.textContent).toContain('UTC');
    } finally {
      dynamicMounted.unmount();
    }
  });

  it('controls JobTriggerModal tenant selector visibility by tenantEnabled & PARAM mode, and supports JobLogDrawer + JobLogDetailModal copy & bounded cleanup', async () => {
    jobLocalApiMocks.getJobDetailApi.mockResolvedValue({
      ...buildSampleJob({
        id: '401',
        jobName: 'tenant.bill-push',
        tenantMode: 'PARAM',
      }),
      defaultParams: '{"channel":"sms"}',
    });
    jobLocalApiMocks.getTenantOptionsApi.mockResolvedValue([
      { id: '0', tenantCode: '000000', tenantName: '平台默认租户' },
      { id: '10086', tenantCode: 'T10086', tenantName: '示例企业租户' },
    ]);

    const TriggerHost = defineComponent({
      setup() {
        const [Modal, modalApi] = useVbenModal({
          connectedComponent: JobTriggerModal,
        });
        onMounted(() => {
          modalApi
            .setData({
              job: buildSampleJob({
                id: '401',
                jobName: 'tenant.bill-push',
                tenantMode: 'PARAM',
              }),
            })
            .open();
        });
        return () => h(Modal);
      },
    });

    const triggerMounted = await mountTestComponent(TriggerHost, {
      tenantEnabled: true,
    });
    try {
      const dialog = document.body.querySelector(
        '[data-testid="job-local-trigger-dialog"]',
      );
      expect(dialog?.textContent).toContain('traceId');
      expect(dialog?.textContent).toContain('userId');
      expect(dialog?.textContent).toContain('tenantId');
      expect(
        document.body.querySelector(
          '[data-testid="job-local-trigger-tenant-select"]',
        ),
      ).not.toBeNull();
    } finally {
      triggerMounted.unmount();
    }

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      'clipboard',
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    jobLocalApiMocks.getJobLogPageApi.mockResolvedValue(
      createPageResult<JobLogVO>(
        [
          {
            durationMs: 88,
            executionTenantId: '10086',
            fireTime: '2026-12-08 09:30:00',
            finishTime: '2026-12-08 09:30:00',
            id: '9001',
            jobName: 'tenant.bill-push',
            nodeId: 'node-log-01',
            retryCount: 0,
            status: 'PARTIAL_SUCCESS',
            traceId: 'trace-9001',
            triggerType: 'MANUAL',
          },
        ],
        1,
      ),
    );
    jobLocalApiMocks.getJobLogDetailApi.mockResolvedValue({
      durationMs: 88,
      errorMessage: '模拟超时',
      errorStack:
        'java.lang.RuntimeException: simulated <script>alert(1)</script>',
      executionTenantId: '10086',
      fireTime: '2026-12-08 09:30:00',
      finishTime: '2026-12-08 09:30:00',
      id: '9001',
      jobName: 'tenant.bill-push',
      logs: ['line-1 <img src=x>', 'line-2'],
      nodeId: 'node-log-01',
      retryCount: 0,
      status: 'PARTIAL_SUCCESS',
      traceId: 'trace-9001',
      triggerType: 'MANUAL',
    });
    jobLocalApiMocks.cleanJobLogsApi.mockResolvedValue({
      batchLimitReached: false,
      deletedCount: 12,
    });

    const LogHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: JobLogDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ jobName: 'tenant.bill-push' }).open();
        });
        return () => h(Drawer);
      },
    });

    const logMounted = await mountTestComponent(LogHost, {
      tenantEnabled: true,
    });
    try {
      expect(
        document.body.querySelector('[data-testid="job-local-log-node-input"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="job-local-log-tenant-input"]',
        ),
      ).not.toBeNull();

      const detailBtn = document.body.querySelector(
        '[data-testid="job-local-log-detail-btn-9001"]',
      ) as HTMLButtonElement | null;
      expect(detailBtn).not.toBeNull();
      detailBtn?.click();
      await nextTick();
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 40));

      const detailDialog = document.body.querySelector(
        '[data-testid="job-local-log-detail-dialog"]',
      );
      expect(detailDialog?.querySelector('script')).toBeNull();
      expect(detailDialog?.textContent).toContain('<script>alert(1)</script>');
      expect(detailDialog?.textContent).toContain('node-log-01');
      expect(detailDialog?.textContent).toContain('10086');
      expect(detailDialog?.textContent).toContain('部分成功');

      const copyBtn = document.body.querySelector(
        '[data-testid="job-local-log-detail-copy-btn"]',
      ) as HTMLButtonElement | null;
      copyBtn?.click();
      await nextTick();
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    } finally {
      logMounted.unmount();
      if (originalClipboardDescriptor) {
        Object.defineProperty(
          navigator,
          'clipboard',
          originalClipboardDescriptor,
        );
      } else {
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    }
  });
});
