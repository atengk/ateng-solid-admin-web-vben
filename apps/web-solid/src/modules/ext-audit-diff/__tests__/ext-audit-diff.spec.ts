/* eslint-disable vue/one-component-per-file */
import type {
  AuditDiffBizTypeVO,
  AuditDiffDetailVO,
  AuditDiffPageQuery,
  AuditDiffSummaryVO,
  AuditDiffTraceListVO,
} from '../api/audit-diff';
import type { FieldDiffItem } from '../audit-diff-helper';

import type {
  AdminProfileVO,
  OperLogDetailVO,
  OperLogQuery,
  OperLogVO,
  OptionItem,
  PageResult,
} from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult, DEFAULT_TENANT_ID } from '#/api';
import { normalizeViewComponentPath, solidSlotRegistry } from '#/extensions';
import { setupI18n } from '#/locales';
import { registerAuthNavigation, useAuthStore } from '#/store';
import {
  clearDictCache,
  isKnownEpIcon,
  registerSolidIcons,
  resolveVbenMenuIcon,
} from '#/utils';
import OperLogDetailDrawer from '#/views/system/oper-log/components/oper-log-detail-drawer.vue';
import SysOperLogView from '#/views/system/oper-log/index.vue';

import * as auditDiffApi from '../api/audit-diff';
import {
  createAuditDiffColumns,
  sumVisibleColumnWidths,
} from '../audit-diff-config';
import {
  AUDIT_DIFF_PERMS,
  formatAuditDiffChangedCount,
  mapAuditDiffItemsToFieldDiff,
} from '../audit-diff-helper';
import FieldDiffTable from '../components/field-diff-table.vue';
import OperLogAuditDiffPanel from '../components/oper-log-audit-diff-panel.vue';
import extAuditDiffModuleDescriptor from '../index';
import ExtAuditDiffView from '../views/index.vue';

/**
 * VBen 端数据变更审计（`ext-audit-diff`）离线 Vitest 测试与源码级架构边界守卫（#251）：
 * 1. 严守 `ADR-0010`：零 `@atengk/*`、零 `ant-design-vue`、零 `solid-ext-*`、1440px 列宽预算与 `Document -> ep:document`；
 * 2. 自建 `FieldDiffTable` 分列/紧凑切换、仅看变更过滤、集合芯片溢出折叠、超长弹窗对照与锁盾禁复制；
 * 3. 第 6 核心壳位 `'oper-log-detail'` 静默双门控、竞态取消、首条展开/余项折叠与超限跳转；
 * 4. `/ext/audit-diff` 独立只读页（`?traceId=`）、880px 详情抽屉与 `/system/oper-log?traceId=` 双向闭环。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const apiMocks = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getOperLogDetailApi: vi.fn<(id: string) => Promise<OperLogDetailVO>>(),
  getOperLogPageApi:
    vi.fn<(params?: OperLogQuery) => Promise<PageResult<OperLogVO>>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: apiMocks.getAuthInfoApi,
    getEnumByNameApi: apiMocks.getEnumByNameApi,
    getEnumsBatchApi: apiMocks.getEnumsBatchApi,
    getOperLogDetailApi: apiMocks.getOperLogDetailApi,
    getOperLogPageApi: apiMocks.getOperLogPageApi,
  };
});

function collectModuleFiles(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (entry === '__tests__' || entry === 'dist') {
        continue;
      }
      result.push(...collectModuleFiles(fullPath));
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
    enabledExtensions: ['audit-diff'],
    nickname: '审计员',
    passwordNeedsChange: false,
    permissions: [AUDIT_DIFF_PERMS.LIST, AUDIT_DIFF_PERMS.OPER_LOG_LIST],
    roles: ['auditor'],
    tenantEnabled: true,
    tenantId: DEFAULT_TENANT_ID,
    tenantName: '平台默认租户',
    userId: '1001',
    username: 'auditor',
    ...overrides,
  };
}

function createSampleSummary(
  overrides: Partial<AuditDiffSummaryVO> = {},
): AuditDiffSummaryVO {
  return {
    bizId: '10001',
    bizLabel: 'zhangmin',
    bizName: '系统用户',
    bizType: 'sys_user',
    changedCount: 3,
    changeSummary: '手机号变更，分配角色变更',
    id: '88001',
    occurredAt: '2026-12-15 11:20:00',
    operateType: 2,
    operatorUserId: '1001',
    operatorUserName: 'auditor',
    originalUserId: '1000',
    runAs: true,
    totalChangedCount: 3,
    traceId: 'trace-diff-88001',
    truncated: false,
    ...overrides,
  };
}

function createSampleDetail(
  overrides: Partial<AuditDiffDetailVO> = {},
): AuditDiffDetailVO {
  return {
    ...createSampleSummary(),
    extra: {},
    items: [
      {
        addedItems: [],
        changeType: 'MODIFIED',
        fieldLabel: '手机号',
        fieldName: 'phone',
        fieldPath: 'phone',
        masked: true,
        newDisplayValue: '139****2222',
        newRawValue: null,
        oldDisplayValue: '138****1111',
        oldRawValue: null,
        order: 1,
        protectionMode: 'MASKED',
        removedItems: [],
        truncated: false,
      },
      {
        addedItems: [],
        changeType: 'MODIFIED',
        fieldLabel: '登录口令',
        fieldName: 'password',
        fieldPath: 'password',
        masked: true,
        newDisplayValue: '***[ENCRYPTED_CHANGED]',
        newRawValue: null,
        oldDisplayValue: '***[ENCRYPTED_CHANGED]',
        oldRawValue: null,
        order: 2,
        protectionMode: 'ENCRYPTED',
        removedItems: [],
        truncated: false,
      },
      {
        addedItems: ['审计管理员'],
        changeType: 'MODIFIED',
        fieldLabel: '分配角色',
        fieldName: 'roleIds',
        fieldPath: 'roleIds',
        masked: false,
        newDisplayValue: null,
        newRawValue: null,
        oldDisplayValue: null,
        oldRawValue: null,
        order: 3,
        protectionMode: 'NONE',
        removedItems: ['访客角色'],
        truncated: false,
      },
    ],
    ...overrides,
  };
}

function createSampleOperLog(overrides: Partial<OperLogVO> = {}): OperLogVO {
  return {
    browser: 'Chrome 130',
    clientIp: '127.0.0.1',
    costTime: 25,
    description: '修改用户',
    errorMsg: null,
    extraJson: null,
    id: '9001',
    module: '用户管理',
    operateLocation: '内网',
    operateTime: '2026-12-15 11:20:00',
    operateType: 2,
    os: 'Windows 11',
    requestMethod: 'PUT',
    requestParams: '{"userId":"10001"}',
    requestUrl: '/admin/system/user',
    responseResult: '{"code":200}',
    status: 0,
    traceId: 'trace-oper-001',
    userId: '1001',
    userName: 'auditor',
    ...overrides,
  };
}

describe('vben ext-audit-diff symmetric FieldDiffTable, slot & views (#251)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');
  const mountedCleanups: Array<() => void> = [];

  function trackCleanup(fn: () => void): void {
    mountedCleanups.push(fn);
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    clearDictCache();
    registerSolidIcons();
    solidSlotRegistry.reset();
    solidSlotRegistry.registerModule(extAuditDiffModuleDescriptor);
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();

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

    const operateTypes: OptionItem[] = [
      { code: 1, label: '新增' },
      { code: 2, label: '修改' },
      { code: 3, label: '删除' },
    ];
    apiMocks.getEnumsBatchApi.mockResolvedValue({
      logStatus: [{ code: 0, label: '成功' }],
      operateType: operateTypes,
    });
    apiMocks.getEnumByNameApi.mockResolvedValue(operateTypes);
  });

  afterEach(() => {
    while (mountedCleanups.length > 0) {
      mountedCleanups.pop()?.();
    }
    solidSlotRegistry.reset();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('enforces zero @atengk/*, ant-design-vue, solid-ext-* tokens, Document icon compat, and 1440px column budgets', () => {
    const files = collectModuleFiles(moduleRoot);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const rel = relative(moduleRoot, filePath).replaceAll('\\', '/');
      if (/@atengk\/|['"]ant-design-vue['"]/.test(content)) {
        violations.push(`${rel}: forbidden legacy dependency`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${rel}: forbidden solid-ext token`);
      }
      if (/\bas\s+any\b|@ts-expect-error/.test(content)) {
        violations.push(`${rel}: forbidden TS escape hatch`);
      }
    }
    expect(violations).toEqual([]);

    expect(normalizeViewComponentPath('ext/audit-diff/index')).toBe(
      '/ext/audit-diff/index.vue',
    );
    expect(resolveVbenMenuIcon('Document')).toBe('ep:document');
    expect(isKnownEpIcon('document')).toBe(true);

    const columns = createAuditDiffColumns();
    const hiddenFields = columns
      .filter((col) => col.visible === false)
      .map((col) => col.field);
    expect(hiddenFields).toEqual(['id', 'bizId', 'traceId']);
    expect(sumVisibleColumnWidths(columns)).toBeLessThanOrEqual(1146);

    const mapped = mapAuditDiffItemsToFieldDiff([
      {
        addedItems: ['r1'],
        changeType: 'ADDED',
        fieldLabel: '角色',
        fieldName: 'roleIds',
        protectionMode: 'NONE',
      },
      {
        changeType: 'MODIFIED',
        fieldLabel: '密钥',
        fieldName: 'secret',
        masked: true,
        newDisplayValue: '***[PROTECTED]',
        newRawValue: 'must-strip',
        oldDisplayValue: '***[PROTECTED]',
        oldRawValue: 'must-strip',
        protectionMode: 'REDACTED',
        truncated: true,
      },
    ]);
    expect(mapped[0]?.changeType).toBe('ADDED');
    expect(mapped[1]).toMatchObject({
      changeType: 'REDACTED',
      masked: true,
      newRawValue: undefined,
      oldRawValue: undefined,
      truncated: true,
    });
    expect(formatAuditDiffChangedCount(20, 32, true)).toBe('20 / 32');
  });

  it('supports split/inline toggle, onlyChanged switch, chip overflow, dialog pretty JSON, and copy lock on FieldDiffTable', async () => {
    const writeTextMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const items: FieldDiffItem[] = [
      {
        addedItems: Array.from({ length: 10 }, (_, idx) => `角色${idx + 1}`),
        changeType: 'UPDATED',
        fieldLabel: '分配角色',
        fieldName: 'roles',
        removedItems: ['旧角色'],
      },
      {
        changeType: 'REDACTED',
        fieldLabel: '登录口令',
        fieldName: 'password',
        masked: true,
        newDisplayValue: '***[ENCRYPTED_CHANGED]',
        oldDisplayValue: '***[ENCRYPTED_CHANGED]',
      },
      {
        changeType: 'UPDATED',
        fieldLabel: '扩展配置',
        fieldName: 'configJson',
        newDisplayValue: `${'{"alpha":1,"beta":"'.padEnd(140, 'x')}"}`,
        newRawValue: '{"alpha":1,"beta":"full"}',
        oldDisplayValue: '{"alpha":0}',
        oldRawValue: '{"alpha":0}',
        truncated: true,
      },
      {
        changeType: 'UNCHANGED',
        fieldLabel: '用户名',
        fieldName: 'username',
        newDisplayValue: 'alice',
        oldDisplayValue: 'alice',
      },
    ];

    const container = document.createElement('div');
    document.body.append(container);
    const layoutRef = ref<'inline' | 'split'>('split');
    const onlyChangedRef = ref(false);

    const app = createApp({
      render: () =>
        h(FieldDiffTable, {
          expandMode: 'dialog',
          items,
          layout: layoutRef.value,
          'onUpdate:layout': (val: 'inline' | 'split') => {
            layoutRef.value = val;
          },
          'onUpdate:onlyChanged': (val: boolean) => {
            onlyChangedRef.value = val;
          },
          onlyChanged: onlyChangedRef.value,
          showLayoutToggle: true,
        }),
    });
    trackCleanup(() => {
      app.unmount();
      container.remove();
    });
    app.mount(container);
    await nextTick();

    const tableRoot = container.querySelector(
      '[data-testid="field-diff-table"]',
    );
    expect(tableRoot).not.toBeNull();
    expect(tableRoot?.textContent).toContain('共 4 项');

    // 受保护字段渲染锁盾且物理不存在复制按钮
    expect(
      container.querySelector(
        '[data-testid="field-diff-masked-badge-password"]',
      ),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="field-diff-copy-password-new"]'),
    ).toBeNull();

    // 集合超过 8 项默认折叠显示 +N 项，点击可展开收起
    const roleRow = container.querySelector(
      '[data-testid="field-diff-row-roles"]',
    );
    expect(roleRow?.textContent).toContain('+2 项');
    const chipToggle = [...(roleRow?.querySelectorAll('button') ?? [])].find(
      (btn) => btn.textContent?.includes('+2 项'),
    );
    chipToggle?.click();
    await nextTick();
    expect(roleRow?.textContent).toContain('角色10');

    // 仅看变更过滤掉 UNCHANGED 行
    const switchEl = container.querySelector(
      '[data-testid="field-diff-only-changed"]',
    ) as HTMLElement | null;
    switchEl?.click();
    await nextTick();
    expect(onlyChangedRef.value).toBe(true);
    expect(
      container.querySelector('[data-testid="field-diff-row-username"]'),
    ).toBeNull();

    // 切换紧凑 inline 视图
    const segmentedItems = [
      ...container.querySelectorAll(
        '[data-testid="field-diff-layout-toggle"] .ant-segmented-item',
      ),
    ];
    const compactOption = segmentedItems.find((item) =>
      item.textContent?.includes('紧凑'),
    ) as HTMLElement | undefined;
    compactOption?.click();
    await nextTick();
    expect(layoutRef.value).toBe('inline');

    // 超长文本点击查看全文打开弹窗并展示 2 空格美化对照
    const expandBtn = container.querySelector(
      '[data-testid="field-diff-expand-configJson"]',
    ) as HTMLButtonElement | null;
    expandBtn?.click();
    await nextTick();
    const dialogBody = document.body.querySelector(
      '[data-testid="field-diff-detail-dialog"]',
    );
    expect(dialogBody?.textContent).toContain('"beta": "full"');
    expect(dialogBody?.textContent).toContain('服务端已截断');
  });

  it('silently gates oper-log-detail slot, aborts stale trace requests, and supports bidirectional jump', async () => {
    const byTraceSpy = vi.spyOn(auditDiffApi, 'getAuditDiffByTraceApi');
    apiMocks.getOperLogDetailApi.mockResolvedValue(createSampleOperLog());

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: SysOperLogView, path: '/system/oper-log' },
        { component: ExtAuditDiffView, path: '/ext/audit-diff' },
      ],
    });
    await router.push('/system/oper-log');
    await router.isReady();

    // 场景 A：打开 OperLogDetailDrawer 且缺少 ext:audit-diff:list 权限时不渲染插槽且零请求
    const containerDenied = document.createElement('div');
    document.body.append(containerDenied);
    const HostDrawer = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: OperLogDetailDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ logId: '9001' }).open();
        });
        return () => h(Drawer);
      },
    });
    const appDenied = createApp(HostDrawer);
    await initStores(appDenied, { namespace: `diff-denied-${Date.now()}` });
    await setupI18n(appDenied);
    registerAccessDirective(appDenied);
    appDenied.use(router);
    registerAuthNavigation(router);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    accessStore.setAccessToken('tok-audit');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    apiMocks.getAuthInfoApi.mockResolvedValueOnce(
      createSampleProfile({
        enabledExtensions: ['audit-diff'],
        permissions: ['system:oper-log:list'],
      }),
    );
    await authStore.fetchUserInfo();

    appDenied.mount(containerDenied);
    await vi.waitFor(() => {
      expect(apiMocks.getOperLogDetailApi).toHaveBeenCalledWith('9001');
      expect(
        document.body.querySelector('[data-testid="oper-log-detail-body"]'),
      ).not.toBeNull();
    });
    expect(
      document.body.querySelector(
        '[data-testid="extension-slot-oper-log-detail"]',
      ),
    ).toBeNull();
    expect(byTraceSpy).not.toHaveBeenCalled();
    appDenied.unmount();
    containerDenied.remove();

    // 场景 B：验证 OperLogAuditDiffPanel 首条展开、超 20 条跳走、竞态中断与空态
    const traceList: AuditDiffTraceListVO = {
      records: [
        createSampleDetail({ id: '88001' }),
        createSampleDetail({
          bizLabel: 'auditor',
          bizName: '角色管理',
          bizType: 'sys_role',
          id: '88002',
        }),
      ],
      totalCount: 25,
      traceId: 'trace-oper-001',
      truncated: true,
    };
    byTraceSpy.mockResolvedValueOnce(traceList);

    const panelContainer = document.createElement('div');
    document.body.append(panelContainer);
    const traceProp = ref<string>('trace-oper-001');
    const panelApp = createApp({
      render: () =>
        h(OperLogAuditDiffPanel, {
          context: {
            enabledExtensions: ['audit-diff'],
            enabledGrantTypes: ['password'],
            hasExtension: (id) => id === 'audit-diff',
            hasPermission: (code) =>
              Array.isArray(code)
                ? code.includes(AUDIT_DIFF_PERMS.LIST)
                : code === AUDIT_DIFF_PERMS.LIST,
            hasRole: () => false,
            loginExtensionMetadata: {},
            permissions: [AUDIT_DIFF_PERMS.LIST],
            roles: ['auditor'],
            tenantEnabled: true,
          },
          operLogId: '9001',
          traceId: traceProp.value,
        }),
    });
    await initStores(panelApp, { namespace: `diff-panel-${Date.now()}` });
    await setupI18n(panelApp);
    panelApp.use(router);
    trackCleanup(() => {
      panelApp.unmount();
      panelContainer.remove();
    });
    panelApp.mount(panelContainer);

    await vi.waitFor(() => {
      expect(
        panelContainer.querySelector(
          '[data-testid="audit-diff-oper-log-item-0"]',
        ),
      ).not.toBeNull();
    });
    const firstCard = panelContainer.querySelector(
      '[data-testid="audit-diff-oper-log-item-0"]',
    );
    const secondCard = panelContainer.querySelector(
      '[data-testid="audit-diff-oper-log-item-1"]',
    );
    expect(
      firstCard?.querySelector('[data-testid="field-diff-table"]'),
    ).not.toBeNull();
    expect(
      secondCard?.querySelector('[data-testid="field-diff-table"]'),
    ).toBeNull();

    const moreLink = panelContainer.querySelector(
      '[data-testid="audit-diff-oper-log-more-link"]',
    ) as HTMLButtonElement | null;
    expect(moreLink).not.toBeNull();
    moreLink?.click();
    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe(
        '/ext/audit-diff?traceId=trace-oper-001',
      );
    });

    let abortedSignal: AbortSignal | undefined;
    byTraceSpy.mockImplementationOnce(
      (_trace, _limit, signal) =>
        new Promise<AuditDiffTraceListVO>((resolvePromise) => {
          abortedSignal = signal;
          signal?.addEventListener('abort', () => {
            resolvePromise({
              records: [],
              totalCount: 0,
              traceId: 'trace-a',
              truncated: false,
            });
          });
        }),
    );
    byTraceSpy.mockResolvedValueOnce({
      records: [],
      totalCount: 0,
      traceId: 'trace-b',
      truncated: false,
    });
    traceProp.value = 'trace-a';
    await nextTick();
    traceProp.value = 'trace-b';
    await vi.waitFor(() => {
      expect(abortedSignal?.aborted).toBe(true);
      expect(
        panelContainer.querySelector(
          '[data-testid="audit-diff-oper-log-empty"]',
        ),
      ).not.toBeNull();
    });
  });

  it('mounts read-only ExtAuditDiffView with ?traceId=, opens 880px drawer, and links cleanly back to SysOperLogView', async () => {
    const bizTypes: AuditDiffBizTypeVO[] = [
      { bizName: '系统用户', bizType: 'sys_user' },
    ];
    vi.spyOn(auditDiffApi, 'getAuditDiffBizTypesApi').mockResolvedValue(
      bizTypes,
    );
    const pageSpy = vi
      .spyOn(auditDiffApi, 'getAuditDiffPageApi')
      .mockResolvedValue(
        createPageResult([createSampleSummary()], 1, {
          current: 1,
          pages: 1,
          size: 10,
        }),
      );
    const detailSpy = vi
      .spyOn(auditDiffApi, 'getAuditDiffDetailApi')
      .mockResolvedValue(createSampleDetail());
    apiMocks.getOperLogPageApi.mockResolvedValue(
      createPageResult([createSampleOperLog()], 1, {
        current: 1,
        pages: 1,
        size: 10,
      }),
    );

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: ExtAuditDiffView, path: '/ext/audit-diff' },
        { component: SysOperLogView, path: '/system/oper-log' },
      ],
    });
    await router.push('/ext/audit-diff?traceId=trace-diff-88001');
    await router.isReady();

    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(ExtAuditDiffView);
    await initStores(app, { namespace: `diff-view-${Date.now()}` });
    await setupI18n(app);
    registerAccessDirective(app);
    app.use(router);
    trackCleanup(() => {
      app.unmount();
      container.remove();
    });

    useAccessStore().setAccessCodes([
      AUDIT_DIFF_PERMS.LIST,
      AUDIT_DIFF_PERMS.OPER_LOG_LIST,
    ]);
    useUserStore().setUserInfo({
      avatar: '',
      homePath: '/dashboard',
      realName: 'Auditor',
      roles: ['auditor'],
      userId: '1001',
      username: 'auditor',
    });

    app.mount(container);

    await vi.waitFor(() => {
      expect(pageSpy).toHaveBeenCalledWith(
        expect.objectContaining<Partial<AuditDiffPageQuery>>({
          traceId: 'trace-diff-88001',
        }),
      );
      expect(container.textContent).toContain('zhangmin');
    });

    const buttons = [...container.querySelectorAll('button')].map(
      (btn) => btn.textContent?.trim() ?? '',
    );
    for (const label of buttons) {
      expect(label).not.toMatch(/新增|编辑|删除|清空|导出/);
    }

    const detailBtn = container.querySelector(
      '[data-testid="audit-diff-detail-btn-88001"]',
    ) as HTMLButtonElement | null;
    detailBtn?.click();

    await vi.waitFor(() => {
      expect(detailSpy).toHaveBeenCalledWith('88001');
      expect(
        document.body.querySelector('[data-testid="audit-diff-detail-drawer"]'),
      ).not.toBeNull();
    });

    // 无 system:oper-log:list 时隐藏跳转按钮
    useAccessStore().setAccessCodes([AUDIT_DIFF_PERMS.LIST]);
    await nextTick();
    expect(
      document.body.querySelector('[data-testid="audit-diff-jump-oper-log"]'),
    ).toBeNull();

    // 恢复权限后可点击跳转 /system/oper-log?traceId=...
    useAccessStore().setAccessCodes([
      AUDIT_DIFF_PERMS.LIST,
      AUDIT_DIFF_PERMS.OPER_LOG_LIST,
    ]);
    await nextTick();
    const jumpBtn = document.body.querySelector(
      '[data-testid="audit-diff-jump-oper-log"]',
    ) as HTMLButtonElement | null;
    expect(jumpBtn).not.toBeNull();
    jumpBtn?.click();

    await vi.waitFor(() => {
      expect(router.currentRoute.value.fullPath).toBe(
        '/system/oper-log?traceId=trace-diff-88001',
      );
    });

    // SysOperLogView 读取初始 ?traceId= 并发起带参查询
    const operContainer = document.createElement('div');
    document.body.append(operContainer);
    const operApp = createApp(SysOperLogView);
    await initStores(operApp, { namespace: `oper-jump-${Date.now()}` });
    await setupI18n(operApp);
    registerAccessDirective(operApp);
    operApp.use(router);
    useAccessStore().setAccessCodes([AUDIT_DIFF_PERMS.OPER_LOG_LIST]);
    useUserStore().setUserInfo({
      avatar: '',
      homePath: '/dashboard',
      realName: 'Auditor',
      roles: ['auditor'],
      userId: '1001',
      username: 'auditor',
    });
    trackCleanup(() => {
      operApp.unmount();
      operContainer.remove();
    });
    operApp.mount(operContainer);

    await vi.waitFor(() => {
      expect(apiMocks.getOperLogPageApi).toHaveBeenCalledWith(
        expect.objectContaining({ traceId: 'trace-diff-88001' }),
      );
    });
  });
});
