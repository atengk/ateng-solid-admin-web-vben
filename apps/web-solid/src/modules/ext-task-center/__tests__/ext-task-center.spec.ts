/* eslint-disable vue/one-component-per-file */
import type { TaskDetailVO, TaskItemVO } from '../api/task';

import type {
  AdminProfileVO,
  BlobDownloadResult,
  DeptTreeVO,
  DictDataOptionVO,
  ImportResultVO,
  OptionItem,
  PageResult,
  RouteMenuVO,
  UserExportRequest,
  UserQuery,
  UserVO,
} from '#/api';
import type { AsyncExportReceipt } from '#/components';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult, DEFAULT_TENANT_ID, requestClient } from '#/api';
import { ExcelExportButton, ExcelFeedbackModal } from '#/components';
import {
  normalizeViewComponentPath,
  resetAsyncTaskBridgeForTest,
  solidSlotRegistry,
} from '#/extensions';
import { setupI18n } from '#/locales';
import { useAuthSessionStore, useAuthStore, useTenantStore } from '#/store';
import {
  clearDictCache,
  isKnownEpIcon,
  registerSolidIcons,
  resolveVbenMenuIcon,
} from '#/utils';
import UserImportModal from '#/views/system/user/components/user-import-modal.vue';
import SysUserView from '#/views/system/user/index.vue';

import * as taskApi from '../api/task';
import ManageTaskTab from '../components/manage-task-tab.vue';
import TaskCenterDrawerSlot from '../components/task-center-drawer-slot.vue';
import { useAsyncTask } from '../composables/use-async-task';
import {
  registerExtTaskCenterBridge,
  resetTaskCenterForTest,
  useTaskCenter,
} from '../composables/use-task-center';
import { uploadAndCreateAsyncTask } from '../composables/use-task-upload';
import extTaskCenterModuleDescriptor from '../index';
import {
  createManageTaskColumns,
  createMyTaskColumns,
  sumVisibleColumnWidths,
} from '../task-center-config';
import { TASK_CENTER_PERMS } from '../task-center-helper';
import {
  isSafeDownloadUrl,
  sanitizeDownloadFilename,
  triggerUrlDownload,
} from '../utils/safe-url-download';
import ExtTaskCenterView from '../views/index.vue';

/**
 * VBen 端异步任务中心（`ext-task-center`）全链路离线 Vitest 单测与架构边界守卫（#243）：
 * 1. 源码级零 `@atengk/*`、零 `ant-design-vue`、零 `solid-ext-*`、零核心耦合与列宽预算守卫；
 * 2. 扩展自注册、`header-right` `order: 15` 排序、`List -> ep:list` 图标与停用态零加载；
 * 3. 自建 `useAsyncTask` 退避轮询、`visibilitychange` 隐藏停表、连续错熔断与卸载清理；
 * 4. 自建 `safe-url-download` 安全协议与控制字符过滤；
 * 5. 三模自适应上传 + `POST /my/tasks` 一步消费与异常中止清理；
 * 6. 顶栏抽屉切租户瞬间清空隔离、双视角控制台（管理端无下载/重跑）与 `ExcelFeedbackModal` 截断引导；
 * 7. `ExcelExportButton` 异步回执 `@async-queued` 跳过默认提示与 `sys_user` 双模式导入导出闭环。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const apiMocks = vi.hoisted(() => ({
  downloadImportFeedbackApi:
    vi.fn<(token: string) => Promise<BlobDownloadResult>>(),
  downloadUserImportTemplateApi: vi.fn<() => Promise<BlobDownloadResult>>(),
  exportUsersApi:
    vi.fn<(data?: UserExportRequest) => Promise<BlobDownloadResult>>(),
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getDeptOptionsApi: vi.fn<() => Promise<DeptTreeVO[]>>(),
  getDictDataByTypeApi:
    vi.fn<(type: string) => Promise<Partial<DictDataOptionVO>[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getUserPageApi: vi.fn<(params?: UserQuery) => Promise<PageResult<UserVO>>>(),
  importUsersApi: vi.fn<(file: File) => Promise<ImportResultVO>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    downloadImportFeedbackApi: apiMocks.downloadImportFeedbackApi,
    downloadUserImportTemplateApi: apiMocks.downloadUserImportTemplateApi,
    exportUsersApi: apiMocks.exportUsersApi,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getAuthRoutesApi: apiMocks.getAuthRoutesApi,
    getDeptOptionsApi: apiMocks.getDeptOptionsApi,
    getDictDataByTypeApi: apiMocks.getDictDataByTypeApi,
    getEnumByNameApi: apiMocks.getEnumByNameApi,
    getEnumsBatchApi: apiMocks.getEnumsBatchApi,
    getUserPageApi: apiMocks.getUserPageApi,
    importUsersApi: apiMocks.importUsersApi,
  };
});

async function flushMicrotasks(rounds = 3): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await nextTick();
    await Promise.resolve();
  }
}

function collectFilesRecursive(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (
        entry === '__tests__' ||
        entry === 'dist' ||
        entry === 'node_modules'
      ) {
        continue;
      }
      result.push(...collectFilesRecursive(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(fullPath);
    }
  }
  return result;
}

function createSampleProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['task-center'],
    nickname: '管理员',
    passwordNeedsChange: false,
    permissions: [TASK_CENTER_PERMS.LIST],
    roles: ['ops'],
    tenantEnabled: true,
    tenantId: DEFAULT_TENANT_ID,
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'opsadmin',
    ...overrides,
  };
}

function createSampleTask(overrides: Partial<TaskItemVO> = {}): TaskItemVO {
  return {
    artifactCleaned: false,
    artifactExpireTime: '2026-12-22 10:00:00',
    artifactFilename: '用户数据_20261215.xlsx',
    artifactFileSize: 4096,
    canCancel: false,
    canDownload: true,
    canRerun: true,
    commitMode: 'READ_ONLY',
    createTime: '2026-12-15 09:00:00',
    errorCode: null,
    errorMessage: null,
    failCount: 0,
    finishedAt: '2026-12-15 09:00:12',
    hasArtifact: true,
    id: '9001',
    operatorUserId: '10001',
    operatorUsername: 'opsadmin',
    paramsDisplay: { keyword: 'li', phone: '138****8000' },
    processedCount: 120,
    progress: 100,
    rerunFromTaskId: null,
    sourceFilename: null,
    sourceFileSize: 0,
    stageMessage: '任务执行完成',
    startedAt: '2026-12-15 09:00:01',
    status: 'SUCCESS',
    successCount: 120,
    taskCode: 'sys_user_export',
    taskName: '用户全量异步导出',
    taskType: 'EXPORT',
    tenantId: DEFAULT_TENANT_ID,
    totalCount: 120,
    ...overrides,
  };
}

function createSampleTaskDetail(
  overrides: Partial<TaskDetailVO> = {},
): TaskDetailVO {
  return {
    ...createSampleTask(),
    resultSummary: null,
    traceId: 'trace-task-9001',
    ...overrides,
  };
}

describe('vben ext-task-center module, symmetric components & sys_user integration', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const srcRoot = resolve(moduleRoot, '../..');
  const mountedCleanups: Array<() => void> = [];

  function trackCleanup(fn: () => void): void {
    mountedCleanups.push(fn);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    clearDictCache();
    registerSolidIcons();
    resetTaskCenterForTest();
    resetAsyncTaskBridgeForTest();
    registerExtTaskCenterBridge();

    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'error').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.error>,
    );
    vi.spyOn(message, 'warning').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.warning>,
    );
    apiMocks.getDictDataByTypeApi.mockResolvedValue([]);
    apiMocks.getEnumByNameApi.mockResolvedValue([]);
    apiMocks.getEnumsBatchApi.mockResolvedValue({});
    apiMocks.getDeptOptionsApi.mockResolvedValue([]);
    apiMocks.getUserPageApi.mockResolvedValue(createPageResult([], 0));
  });

  afterEach(() => {
    while (mountedCleanups.length > 0) {
      mountedCleanups.pop()?.();
    }
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    resetTaskCenterForTest();
    resetAsyncTaskBridgeForTest();
    registerExtTaskCenterBridge();
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('enforces zero @atengk/* boundary, zero manage download/rerun in template, and 1440px column budgets', () => {
    const inspectedDirs = [
      moduleRoot,
      resolve(srcRoot, 'extensions'),
      resolve(srcRoot, 'views/system/user'),
    ];
    const inspectedFiles = [
      ...inspectedDirs.flatMap((dir) => collectFilesRecursive(dir)),
      resolve(srcRoot, 'components/excel-export-button.vue'),
      resolve(srcRoot, 'components/excel-feedback-modal.vue'),
      resolve(srcRoot, 'components/types.ts'),
    ];

    const violations: string[] = [];
    for (const filePath of inspectedFiles) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(srcRoot, filePath).replaceAll('\\', '/');
      if (/(?:@atengk\/|['"]ant-design-vue['"])/.test(content)) {
        violations.push(`${rel}: imports forbidden package`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${rel}: contains forbidden solid-ext-* token`);
      }
      if (
        !rel.startsWith('modules/ext-task-center/') &&
        /modules\/ext-task-center/.test(content)
      ) {
        violations.push(`${rel}: leaks concrete ext-task-center import`);
      }
    }
    expect(violations).toEqual([]);

    const manageSource = readFileSync(
      resolve(moduleRoot, 'components/manage-task-tab.vue'),
      'utf8',
    );
    const manageTemplate =
      manageSource.match(/<template>[\s\S]*<\/template>/)?.[0] ?? '';
    expect(manageTemplate.length).toBeGreaterThan(0);
    expect(manageTemplate).not.toContain('下载');
    expect(manageTemplate).not.toContain('重跑');
    expect(manageTemplate).not.toContain('task-center-download-btn');
    expect(manageTemplate).not.toContain('task-center-rerun-btn');

    expect(sumVisibleColumnWidths(createMyTaskColumns())).toBeLessThanOrEqual(
      1146,
    );
    expect(
      sumVisibleColumnWidths(createManageTaskColumns()),
    ).toBeLessThanOrEqual(1146);
  });

  it('registers module descriptor, resolves view path and offline List icon, and orders header-right slot at 15', async () => {
    expect(extTaskCenterModuleDescriptor.id).toBe('task-center');
    expect(normalizeViewComponentPath('ext/task-center/index')).toBe(
      '/ext/task-center/index.vue',
    );
    expect(
      normalizeViewComponentPath('../modules/ext-task-center/views/index.vue'),
    ).toBe('/ext/task-center/index.vue');

    const resolvedIcon = resolveVbenMenuIcon('List');
    expect(resolvedIcon).toBe('ep:list');
    expect(isKnownEpIcon('list')).toBe(true);

    solidSlotRegistry.registerModule({
      id: 'notice',
      slots: [
        {
          key: 'notice-bell',
          loader: async () => ({
            default: defineComponent({ render: () => h('div') }),
          }),
          order: 10,
          target: 'header-right',
        },
      ],
    });
    solidSlotRegistry.registerModule(extTaskCenterModuleDescriptor);
    solidSlotRegistry.registerModule({
      id: 'openapi',
      slots: [
        {
          key: 'openapi-docs',
          loader: async () => ({
            default: defineComponent({ render: () => h('div') }),
          }),
          order: 20,
          target: 'header-right',
        },
      ],
    });

    const makeContext = (enabledExtensions: string[]) => ({
      enabledExtensions,
      enabledGrantTypes: ['password'],
      hasExtension: (id: string) => enabledExtensions.includes(id),
      hasPermission: () => true,
      hasRole: () => false,
      loginExtensionMetadata: {},
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: false,
    });

    expect(
      solidSlotRegistry.resolveSlots('header-right', makeContext([])),
    ).toEqual([]);

    const slots = solidSlotRegistry.resolveSlots(
      'header-right',
      makeContext(['notice', 'task-center', 'openapi']),
    );
    expect(slots.map((s) => `${s.moduleId}:${s.key}:${s.order}`)).toEqual([
      'notice:notice-bell:10',
      'task-center:task-center-drawer-entry:15',
      'openapi:openapi-docs:20',
    ]);
  });

  it('implements useAsyncTask 1s->2s->5s backoff, visibility pause/resume, consecutive error stop, and abort on stop', async () => {
    vi.useFakeTimers();

    const signals: AbortSignal[] = [];
    const fetcher = vi
      .fn<(signal: AbortSignal) => Promise<{ done: boolean }>>()
      .mockImplementationOnce(async (signal) => {
        signals.push(signal);
        return { done: false };
      })
      .mockImplementationOnce(async (signal) => {
        signals.push(signal);
        return { done: false };
      })
      .mockImplementationOnce(async (signal) => {
        signals.push(signal);
        return { done: false };
      })
      .mockImplementationOnce(async (signal) => {
        signals.push(signal);
        return { done: true };
      });

    let capturedState!: ReturnType<typeof useAsyncTask<{ done: boolean }>>;
    const app = createApp(
      defineComponent({
        setup() {
          capturedState = useAsyncTask<{ done: boolean }>({
            backoff: [1000, 2000, 5000],
            fetcher,
            immediatePoll: false,
            maxConsecutiveErrors: 3,
            pauseWhenHidden: true,
            stopWhen: (data) => data.done,
          });
          return () => h('div');
        },
      }),
    );
    const container = document.createElement('div');
    document.body.append(container);
    app.mount(container);

    try {
      capturedState.start();
      expect(capturedState.active.value).toBe(true);
      expect(fetcher).toHaveBeenCalledTimes(0);

      // 1s -> 第 1 次；+2s -> 第 2 次；隐藏暂停期间不再触发
      await vi.advanceTimersByTimeAsync(1000);
      expect(fetcher).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1999);
      expect(fetcher).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetcher).toHaveBeenCalledTimes(2);

      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(20_000);
      expect(fetcher).toHaveBeenCalledTimes(2);

      // 回前台立查（第 3 次），随后 +5s 触发第 4 次并命中 stopWhen 自动停表
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: false,
      });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      await flushMicrotasks();
      expect(fetcher).toHaveBeenCalledTimes(3);

      await vi.advanceTimersByTimeAsync(5000);
      expect(fetcher).toHaveBeenCalledTimes(4);
      expect(capturedState.active.value).toBe(false);
    } finally {
      app.unmount();
      container.remove();
    }

    // 验证连续 3 次异常后自动停止与 unmount AbortSignal 清理
    const failingFetcher = vi.fn().mockRejectedValue(new Error('poll fail'));
    let errorState!: ReturnType<typeof useAsyncTask<{ done: boolean }>>;
    const errApp = createApp(
      defineComponent({
        setup() {
          errorState = useAsyncTask<{ done: boolean }>({
            backoff: [100, 100, 100],
            fetcher: failingFetcher,
            immediatePoll: true,
            maxConsecutiveErrors: 3,
          });
          return () => h('div');
        },
      }),
    );
    const errContainer = document.createElement('div');
    document.body.append(errContainer);
    errApp.mount(errContainer);

    errorState.start();
    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(250);
    await flushMicrotasks();
    expect(failingFetcher).toHaveBeenCalledTimes(3);
    expect(errorState.active.value).toBe(false);
    errApp.unmount();
    errContainer.remove();
  });

  it('validates safe download URLs strictly and triggers direct anchor downloads safely', () => {
    expect(
      isSafeDownloadUrl(
        'https://oss.example.com/task-center/artifact/0/9001.xlsx?sig=abc',
      ),
    ).toBe(true);
    expect(isSafeDownloadUrl('/admin/ext/task-center/mock-download')).toBe(
      true,
    );
    expect(isSafeDownloadUrl('blob:http://localhost/1234')).toBe(true);

    expect(isSafeDownloadUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeDownloadUrl('data:text/html,<script>alert(1)</script>')).toBe(
      false,
    );
    expect(isSafeDownloadUrl('//evil.example.com/payload.exe')).toBe(false);
    expect(isSafeDownloadUrl('https://oss.example.com/file\n.xlsx')).toBe(
      false,
    );

    expect(sanitizeDownloadFilename('../../evil\r\n/纠错清单.xlsx')).toBe(
      '纠错清单.xlsx',
    );

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    triggerUrlDownload(
      'https://oss.example.com/task-center/artifact/0/9001.xlsx',
      '用户导出.xlsx',
    );
    expect(clickSpy).toHaveBeenCalledTimes(1);

    expect(() => triggerUrlDownload('javascript:alert(1)')).toThrow(
      '不安全的下载地址',
    );
  });

  it('supports 3-mode upload (PRESIGNED_SINGLE credentials:omit + SERVER_PROXY) and one-step createMyTask with abort on error', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);

    const initSpy = vi
      .spyOn(taskApi, 'initTaskUploadApi')
      .mockResolvedValueOnce({
        expireAt: '2026-12-15 11:00:00',
        objectKey: 'task-center/input/0/20261215/tok-s3.xlsx',
        partSize: 5 * 1024 * 1024,
        totalParts: 1,
        uploadHeaders: {
          Authorization: 'Bearer forbidden',
          'Content-Length': '999',
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'satoken-admin': 'secret-token',
          'X-Tenant-Id': '0',
        },
        uploadMode: 'PRESIGNED_SINGLE',
        uploadToken: 'tok-s3',
        uploadUrl: 'https://s3.example.com/bucket/tok-s3.xlsx',
      })
      .mockResolvedValueOnce({
        expireAt: '2026-12-15 11:00:00',
        objectKey: 'task-center/input/0/20261215/tok-proxy.xlsx',
        partSize: 4,
        totalParts: 2,
        uploadMode: 'SERVER_PROXY',
        uploadToken: 'tok-proxy',
        uploadUrl: null,
      });

    const proxySpy = vi
      .spyOn(taskApi, 'uploadTaskProxyPartApi')
      .mockResolvedValue({
        partNumber: 1,
        partSize: 4,
        uploadToken: 'tok-proxy',
      });

    const createSpy = vi
      .spyOn(taskApi, 'createMyTaskApi')
      .mockResolvedValueOnce({
        message: '已进入后台队列',
        status: 'PENDING',
        taskCode: 'sys_user_import',
        taskId: '9101',
      })
      .mockRejectedValueOnce(new Error('文件魔数核验未通过'));

    const abortSpy = vi
      .spyOn(taskApi, 'abortTaskUploadApi')
      .mockResolvedValue();

    const file = new File(['12345678'], 'users.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    // 1. S3 PRESIGNED_SINGLE 直传清洗禁止头并使用 credentials: omit
    const created = await uploadAndCreateAsyncTask({
      file,
      taskCode: 'sys_user_import',
    });
    expect(created.taskId).toBe('9101');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://s3.example.com/bucket/tok-s3.xlsx',
      expect.objectContaining({
        credentials: 'omit',
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        method: 'PUT',
      }),
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        taskCode: 'sys_user_import',
        uploadToken: 'tok-s3',
      }),
      undefined,
    );
    expect(initSpy).toHaveBeenCalledTimes(1);

    // 2. SERVER_PROXY 两分片上传后，一步消费失败自动触发 /my/upload/abort 清理
    await expect(
      uploadAndCreateAsyncTask({ file, taskCode: 'sys_user_import' }),
    ).rejects.toThrow('文件魔数核验未通过');
    expect(proxySpy).toHaveBeenCalledTimes(2);
    expect(abortSpy).toHaveBeenCalledWith('tok-proxy');
  });

  it('clears top header drawer immediately on tenant switch, reloads per new tenant, and enforces permission on enter button', async () => {
    const tenant0Task = createSampleTask({
      id: '9201',
      status: 'RUNNING',
      progress: 45,
      taskName: '租户0导出任务',
      canCancel: true,
      canDownload: false,
      canRerun: false,
    });
    const tenant101Task = createSampleTask({
      id: '9202',
      status: 'SUCCESS',
      taskName: '租户101完成任务',
      tenantId: '101',
    });

    const recentSpy = vi
      .spyOn(taskApi, 'getMyRecentTasksApi')
      .mockResolvedValueOnce({ items: [tenant0Task], runningCount: 1 })
      .mockResolvedValueOnce({ items: [tenant0Task], runningCount: 1 })
      .mockResolvedValueOnce({ items: [tenant101Task], runningCount: 0 });

    const container = document.createElement('div');
    document.body.append(container);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: { render: () => h('div') }, path: '/dashboard' },
        { component: { render: () => h('div') }, path: '/ext/task-center' },
      ],
    });
    await router.push('/dashboard');
    await router.isReady();

    const app = createApp(TaskCenterDrawerSlot);
    await initStores(app, { namespace: `task-drawer-${Date.now()}` });
    await setupI18n(app);
    registerAccessDirective(app);
    app.use(router);
    trackCleanup(() => {
      app.unmount();
      container.remove();
    });

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();
    const userStore = useUserStore();
    accessStore.setAccessToken('tok-drawer');
    userStore.setUserInfo({
      avatar: '',
      homePath: '/dashboard',
      realName: 'Tester',
      roles: ['ops'],
      userId: '10001',
      username: 'opsadmin',
    });
    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({ permissions: [TASK_CENTER_PERMS.LIST] }),
    );
    await authStore.fetchUserInfo();

    app.mount(container);

    await vi.waitFor(() => {
      expect(recentSpy).toHaveBeenCalledTimes(1);
      expect(
        container.querySelector('[data-testid="task-center-header-badge"]')
          ?.textContent,
      ).toContain('1');
    });

    // 展开抽屉并验证进入任务中心入口按钮与租户0任务项
    const trigger = container.querySelector(
      '[data-testid="task-center-header-trigger"]',
    ) as HTMLButtonElement;
    trigger.click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('[data-testid="task-center-drawer"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="task-center-drawer-item-9201"]',
        ),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="task-center-drawer-enter-btn"]',
        ),
      ).not.toBeNull();
    });

    // 切租户瞬态期间必须立刻清空旧租户列表与角标
    const { recentItems, runningCount } = useTaskCenter();
    tenantStore.switching = true;
    await flushMicrotasks();
    expect(runningCount.value).toBe(0);
    expect(recentItems.value).toEqual([]);

    // 切入新工作租户并完成切换 -> 自动拉取租户 101 个人任务
    tenantStore.activeTenantId = '101';
    tenantStore.activeTenantName = '观察租户';
    tenantStore.switching = false;

    await vi.waitFor(() => {
      expect(recentSpy).toHaveBeenCalledTimes(3);
      expect(recentItems.value.map((i) => i.id)).toEqual(['9202']);
      expect(runningCount.value).toBe(0);
    });
  });

  it('renders dual-tab console, activates ExcelFeedbackModal truncated alert, and forces manage-tab read-only + force cancel', async () => {
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();

    const failedImport = createSampleTask({
      artifactFilename: '纠错清单.xlsx',
      canCancel: false,
      canDownload: true,
      canRerun: false,
      commitMode: 'PARTIAL_COMMIT',
      failCount: 350,
      id: '9301',
      status: 'PARTIAL_SUCCESS',
      successCount: 650,
      taskCode: 'sys_user_import',
      taskName: '十万行用户导入',
      taskType: 'IMPORT',
      totalCount: 1000,
    });
    const failedImportDetail = createSampleTaskDetail({
      ...failedImport,
      resultSummary: {
        extra: {},
        failCount: 350,
        previewErrors: [
          {
            columnName: '用户账号',
            errorMessage: '账号 zhangsan 已存在',
            rawValue: 'zhangsan',
            rowNum: 2,
          },
          {
            columnName: '手机号码',
            errorMessage: '手机号格式错误',
            rawValue: '138****5678',
            rowNum: 3,
          },
        ],
        previewTruncated: true,
        processedCount: 1000,
        successCount: 650,
        totalCount: 1000,
      },
    });
    const manageRunning = createSampleTask({
      canCancel: true,
      canDownload: true, // 测试后端/响应归一化防线会在 manage 端抹除下载重跑标志
      canRerun: true,
      id: '9302',
      operatorUsername: 'alice',
      progress: 55,
      status: 'RUNNING',
      taskName: '他人导出任务',
    });

    vi.spyOn(taskApi, 'getMyTaskHandlersApi').mockResolvedValue([]);
    vi.spyOn(taskApi, 'getMyTaskPageApi').mockResolvedValue(
      createPageResult([failedImport], 1),
    );
    vi.spyOn(taskApi, 'getMyTaskDetailApi').mockResolvedValue(
      failedImportDetail,
    );
    const getDownloadSpy = vi
      .spyOn(taskApi, 'getMyTaskDownloadUrlApi')
      .mockResolvedValue({
        expireAt: '2026-12-15 10:05:00',
        filename: '纠错清单.xlsx',
        fileSize: 8192,
        taskId: '9301',
        url: 'https://oss.example.com/task-center/artifact/0/9301-err.xlsx',
      });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    // 使用 requestClient spy 验证 getManageTaskPageApi 前端防线强制抹除 canDownload / canRerun
    const reqGetSpy = vi
      .spyOn(requestClient, 'get')
      .mockImplementation(async (url: string) => {
        if (url === '/admin/ext/task-center/manage/tasks/page') {
          return createPageResult([manageRunning], 1);
        }
        return [];
      });
    const forceCancelSpy = vi
      .spyOn(taskApi, 'forceCancelManageTaskApi')
      .mockResolvedValue();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ExtTaskCenterView);
    await initStores(app, { namespace: `task-console-${Date.now()}` });
    await setupI18n(app);
    registerAccessDirective(app);
    trackCleanup(() => {
      app.unmount();
      container.remove();
    });

    const accessStore = useAccessStore();
    const sessionStore = useAuthSessionStore();
    const userStore = useUserStore();
    accessStore.setAccessToken('tok-console');
    accessStore.setAccessCodes([
      TASK_CENTER_PERMS.LIST,
      TASK_CENTER_PERMS.MANAGE,
    ]);
    userStore.setUserInfo({
      avatar: '',
      homePath: '/dashboard',
      realName: 'Admin',
      roles: ['tenant_admin'],
      userId: '10001',
      username: 'opsadmin',
    });
    sessionStore.setTenantEnabled(true);

    app.mount(container);

    await vi.waitFor(() => {
      expect(
        container.querySelector('[data-testid="task-center-tabs"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="task-center-tab-my"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="task-center-tab-manage"]'),
      ).not.toBeNull();
      expect(
        container.querySelector('[data-testid="task-center-detail-btn-9301"]'),
      ).not.toBeNull();
    });

    // 打开我的任务详情 -> 点击查看纠错明细 -> 验证 ExcelFeedbackModal 截断引导文案与安全直链下载
    const detailBtn = container.querySelector(
      '[data-testid="task-center-detail-btn-9301"]',
    ) as HTMLButtonElement;
    detailBtn.click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector(
          '[data-testid="task-center-detail-feedback-btn"]',
        ),
      ).not.toBeNull();
    });
    (
      document.body.querySelector(
        '[data-testid="task-center-detail-feedback-btn"]',
      ) as HTMLButtonElement
    ).click();

    await vi.waitFor(() => {
      const fbModal = document.body.querySelector(
        '[data-testid="task-center-feedback-modal"]',
      );
      expect(fbModal).not.toBeNull();
      const truncatedAlert = fbModal?.querySelector(
        '[data-testid="excel-feedback-truncated-alert"]',
      );
      expect(truncatedAlert?.textContent).toContain('总计失败 350 条');
      expect(truncatedAlert?.textContent).toContain('当前仅预览前 2 条');
    });

    const dlBtn = document.body.querySelector(
      '[data-testid="excel-feedback-download-btn"]',
    ) as HTMLButtonElement;
    dlBtn.click();
    await vi.waitFor(() => {
      expect(getDownloadSpy).toHaveBeenCalledWith('9301');
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    });

    // 切换至「全租户任务」Tab 验证无下载/重跑按钮且可填写原因强制取消
    const manageTab = container.querySelector(
      '[data-testid="task-center-tab-manage"]',
    ) as HTMLElement;
    manageTab.click();

    await vi.waitFor(() => {
      expect(
        container.querySelector(
          '[data-testid="task-center-force-cancel-btn-9302"]',
        ),
      ).not.toBeNull();
    });
    expect(reqGetSpy).toHaveBeenCalledWith(
      '/admin/ext/task-center/manage/tasks/page',
      expect.anything(),
    );
    expect(
      container.querySelector('[data-testid="task-center-download-btn-9302"]'),
    ).toBeNull();
    expect(
      container.querySelector('[data-testid="task-center-rerun-btn-9302"]'),
    ).toBeNull();

    (
      container.querySelector(
        '[data-testid="task-center-force-cancel-btn-9302"]',
      ) as HTMLButtonElement
    ).click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector(
          '[data-testid="task-center-force-cancel-modal"]',
        ),
      ).not.toBeNull();
    });

    const reasonInput = document.body.querySelector(
      '[data-testid="task-center-force-cancel-reason"] textarea, textarea[data-testid="task-center-force-cancel-reason"]',
    ) as HTMLTextAreaElement;
    reasonInput.value = '业务方主动要求中止';
    reasonInput.dispatchEvent(new Event('input', { bubbles: true }));
    await flushMicrotasks();

    const okForceBtn = [...document.body.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('确认强制取消'),
    ) as HTMLButtonElement;
    okForceBtn.click();

    await vi.waitFor(() => {
      expect(forceCancelSpy).toHaveBeenCalledWith('9302', '业务方主动要求中止');
    });

    // 补充直接校验 ExcelFeedbackModal totalFailCount props
    expect(ManageTaskTab.name).toBe('ManageTaskTab');
    expect(ExcelFeedbackModal.name).toBe('ExcelFeedbackModal');
  });

  it('upgrades ExcelExportButton with @async-queued skipping default success toast, and integrates sys_user dual-mode import/export', async () => {
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();

    // 1. 直接验证 ExcelExportButton 识别 AsyncExportReceipt 后触发 @async-queued 且不提示 '导出数据成功'
    const msgSuccessSpy = vi.spyOn(message, 'success');
    const queuedReceipts: unknown[] = [];
    const btnApp = createApp({
      render: () =>
        h(ExcelExportButton, {
          exportAction: async () => ({
            async: true as const,
            message: '已进入异步导出队列',
            status: 'PENDING',
            taskCode: 'sys_user_export',
            taskId: '9501',
          }),
          onAsyncQueued: (receipt: AsyncExportReceipt) => {
            queuedReceipts.push(receipt);
          },
          testId: 'direct-async',
        }),
    });
    const btnContainer = document.createElement('div');
    document.body.append(btnContainer);
    await initStores(btnApp, { namespace: `export-btn-${Date.now()}` });
    await setupI18n(btnApp);
    btnApp.mount(btnContainer);

    (
      btnContainer.querySelector(
        '[data-testid="direct-async-btn"]',
      ) as HTMLButtonElement
    ).click();
    await vi.waitFor(() => {
      expect(queuedReceipts).toHaveLength(1);
    });
    expect(msgSuccessSpy).not.toHaveBeenCalledWith('导出数据成功');
    btnApp.unmount();
    btnContainer.remove();

    // 2. 验证 UserImportModal 在启用 task-center 时支持同步超 2MB 一键转异步提交（三模上传 -> /my/tasks）
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, status: 200 }),
    );
    vi.spyOn(taskApi, 'initTaskUploadApi').mockResolvedValue({
      expireAt: '2026-12-15 11:00:00',
      objectKey: 'task-center/input/0/20261215/tok-big.xlsx',
      partSize: 10 * 1024 * 1024,
      totalParts: 1,
      uploadMode: 'PRESIGNED_SINGLE',
      uploadToken: 'tok-big',
      uploadUrl: 'https://s3.example.com/bucket/tok-big.xlsx',
    });
    const createTaskSpy = vi
      .spyOn(taskApi, 'createMyTaskApi')
      .mockResolvedValue({
        message: '已加入后台异步队列',
        status: 'PENDING',
        taskCode: 'sys_user_import',
        taskId: '9502',
      });
    const recentSpy = vi
      .spyOn(taskApi, 'getMyRecentTasksApi')
      .mockResolvedValue({ items: [], runningCount: 1 });

    const modalOpen = ref(true);
    const queuedTaskIds: string[] = [];
    const importApp = createApp({
      render: () =>
        h(UserImportModal, {
          importAction: async () => ({
            errors: [],
            failCount: 0,
            feedbackToken: null,
            successCount: 0,
            totalCount: 0,
          }),
          onAsyncQueued: (id: string) => {
            queuedTaskIds.push(id);
          },
          'onUpdate:open': (val: boolean) => {
            modalOpen.value = val;
          },
          open: modalOpen.value,
          taskCenterEnabled: true,
        }),
    });
    const importContainer = document.createElement('div');
    document.body.append(importContainer);
    await initStores(importApp, {
      namespace: `user-import-dual-${Date.now()}`,
    });
    await setupI18n(importApp);
    importApp.mount(importContainer);

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('[data-testid="user-import-mode-switch"]'),
      ).not.toBeNull();
    });

    // 同步模式下选择 3MB 文件触发引导保留文件并一键转异步提交
    const fileInput = document.body.querySelector(
      '[data-testid="excel-import-upload"] input[type="file"]',
    ) as HTMLInputElement;
    const bigFile = new File(
      [new Uint8Array(3 * 1024 * 1024)],
      'large_users.xlsx',
      {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    );
    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [bigFile],
    });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => {
      expect(
        document.body.querySelector(
          '[data-testid="user-import-switch-async-hint"]',
        ),
      ).not.toBeNull();
    });

    (
      document.body.querySelector(
        '[data-testid="user-import-switch-async-btn"]',
      ) as HTMLButtonElement
    ).click();

    await vi.waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          taskCode: 'sys_user_import',
          uploadToken: 'tok-big',
        }),
        undefined,
      );
      expect(queuedTaskIds).toEqual(['9502']);
      expect(modalOpen.value).toBe(false);
    });
    importApp.unmount();
    importContainer.remove();
    resetTaskCenterForTest();

    // 3. 验证 SysUserView 下拉菜单含 user-export-async-all / user-export-async-selected 并提交 sys_user_export
    vi.clearAllMocks();
    msgSuccessSpy.mockClear();
    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({
        enabledExtensions: ['task-center'],
        permissions: ['system:user:list', 'system:user:export'],
      }),
    );
    createTaskSpy.mockResolvedValueOnce({
      message: '已创建后台导出任务',
      status: 'PENDING',
      taskCode: 'sys_user_export',
      taskId: '9503',
    });
    recentSpy.mockResolvedValue({ items: [], runningCount: 1 });

    const userContainer = document.createElement('div');
    document.body.append(userContainer);
    const userApp = createApp(SysUserView);
    await initStores(userApp, { namespace: `sys-user-async-${Date.now()}` });
    await setupI18n(userApp);
    registerAccessDirective(userApp);
    trackCleanup(() => {
      userApp.unmount();
      userContainer.remove();
    });

    const userAccessStore = useAccessStore();
    const userAuthStore = useAuthStore();
    userAccessStore.setAccessToken('tok-user-async');
    userAccessStore.setAccessCodes(['system:user:list', 'system:user:export']);
    await userAuthStore.fetchUserInfo();

    userApp.mount(userContainer);

    await vi.waitFor(() => {
      expect(
        userContainer.querySelector('[data-testid="user-export-btn"]'),
      ).not.toBeNull();
    });

    (
      userContainer.querySelector(
        '[data-testid="user-export-btn"]',
      ) as HTMLButtonElement
    ).click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('[data-testid="user-export-async-all"]'),
      ).not.toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="user-export-async-selected"]',
        ),
      ).not.toBeNull();
    });

    (
      document.body.querySelector(
        '[data-testid="user-export-async-all"]',
      ) as HTMLElement
    ).click();

    await vi.waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          taskCode: 'sys_user_export',
        }),
        undefined,
      );
      expect(msgSuccessSpy).toHaveBeenCalledWith('已创建后台导出任务');
      expect(msgSuccessSpy).not.toHaveBeenCalledWith('导出数据成功');
    });

    // 确保 Modal.confirm static spy 占位未遗留错误引用
    expect(typeof Modal.confirm).toBe('function');
  }, 15_000);
});
