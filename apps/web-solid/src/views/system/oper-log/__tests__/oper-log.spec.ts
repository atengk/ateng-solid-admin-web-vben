import type {
  OperLogDetailVO,
  OperLogQuery,
  OperLogVO,
  OptionItem,
  PageResult,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import {
  buildAuditTimePresets,
  formatAuditClientEnv,
  formatAuditOperator,
  formatAuditPayload,
  normalizeOperLogSearchQuery,
} from '../../log/log-helper';
import SysOperLogView from '../index.vue';

const operLogApiMocks = vi.hoisted(() => ({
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
    getEnumByNameApi: operLogApiMocks.getEnumByNameApi,
    getEnumsBatchApi: operLogApiMocks.getEnumsBatchApi,
    getOperLogDetailApi: operLogApiMocks.getOperLogDetailApi,
    getOperLogPageApi: operLogApiMocks.getOperLogPageApi,
  };
});

function createSampleOperLogs(): OperLogVO[] {
  return [
    {
      browser: 'Chrome 130',
      clientIp: '10.10.2.15',
      costTime: 42,
      description: '修改字典类型名称',
      errorMsg: null,
      extraJson: null,
      id: '7001',
      module: '数据字典',
      operateLocation: '内网 IP',
      operateTime: '2026-11-30 10:15:00',
      operateType: 2,
      os: 'Windows 11',
      requestMethod: 'PUT',
      requestParams: '{"id":"10001","password":"[EXCLUDED]"}',
      requestUrl: '/admin/system/dict/type',
      responseResult: '{"code":200,"msg":"ok"}',
      status: 0,
      traceId: 'trace-oper-7001',
      userId: '1',
      userName: 'superadmin',
    },
    {
      browser: 'Edge 131',
      clientIp: '10.10.2.88',
      costTime: 18,
      description: '强退当前会话拦截',
      errorMsg: '当前会话正在使用中，不可强退自身会话',
      extraJson: '{"target":"self"}',
      id: '7002',
      module: '在线会话',
      operateLocation: null,
      operateTime: '2026-11-30 10:18:00',
      operateType: 3,
      os: 'macOS 15',
      requestMethod: 'DELETE',
      requestParams: '{"sessionId":"opaque-1"}',
      requestUrl: '/admin/auth/online/{sessionId}',
      responseResult: '{"code":101007}',
      status: 1,
      traceId: 'trace-oper-7002',
      userId: '2',
      userName: 'secadmin',
    },
  ];
}

async function mountOperLogPage() {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysOperLogView) });
  await initStores(app, { namespace: `oper-log-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  useAccessStore().setAccessCodes(['system:oper-log:list']);
  useUserStore().setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Auditor',
    roles: ['auditor'],
    userId: '10',
    username: 'auditor',
  });

  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
  };
}

describe('/system/oper-log strictly read-only audit & detail drawer', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'warning').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.warning>,
    );

    const operateTypes: OptionItem[] = [
      { code: 0, label: '其他' },
      { code: 2, label: '修改' },
      { code: 3, label: '删除' },
    ];
    const logStatuses: OptionItem[] = [
      { code: 0, label: '成功' },
      { code: 1, label: '失败' },
    ];
    operLogApiMocks.getEnumsBatchApi.mockResolvedValue({
      logStatus: logStatuses,
      operateType: operateTypes,
    });
    operLogApiMocks.getEnumByNameApi.mockImplementation(async (name) =>
      name === 'operateType' ? operateTypes : logStatuses,
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('log-helper formats JSON payloads, operators, client env, time presets, and query filters', () => {
    expect(formatAuditPayload('  ')).toEqual({
      formatted: '--',
      isJson: false,
    });
    expect(formatAuditPayload('plain text')).toEqual({
      formatted: 'plain text',
      isJson: false,
    });
    expect(formatAuditPayload('{"a":1,"b":"[EXCLUDED]"}')).toEqual({
      formatted: '{\n  "a": 1,\n  "b": "[EXCLUDED]"\n}',
      isJson: true,
    });

    expect(formatAuditOperator('张敏', '1001')).toBe('张敏 (1001)');
    expect(formatAuditOperator(null, '1001')).toBe('-- (1001)');
    expect(formatAuditOperator('', '')).toBe('--');

    expect(formatAuditClientEnv('Chrome 130', 'Windows 10')).toBe(
      'Chrome 130 / Windows 10',
    );
    expect(formatAuditClientEnv(null, null)).toBe('--');

    const presets = buildAuditTimePresets();
    expect(presets.map((p) => p.label)).toEqual([
      '今天',
      '最近 7 天',
      '最近 30 天',
    ]);

    expect(
      normalizeOperLogSearchQuery({
        module: ' 数据字典 ',
        operateTimeRange: ['2026-11-01 00:00:00', '2026-11-30 23:59:59'],
        operateType: 2,
        status: 0,
        traceId: ' trace-1 ',
        userName: ' admin ',
      }),
    ).toEqual({
      beginTime: '2026-11-01 00:00:00',
      endTime: '2026-11-30 23:59:59',
      module: '数据字典',
      operateType: 2,
      status: 0,
      traceId: 'trace-1',
      userName: 'admin',
    });
  });

  it('renders strictly read-only oper-log table, supports filtering, copies traceId, and opens 720px detail drawer with JSON formatting & error alert', async () => {
    const records = createSampleOperLogs();
    const [firstRecord, secondRecord] = records;
    if (!firstRecord || !secondRecord) {
      throw new Error('Missing sample oper log records');
    }
    operLogApiMocks.getOperLogPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records,
      size: 10,
      total: 2,
    });
    operLogApiMocks.getOperLogDetailApi
      .mockResolvedValueOnce(firstRecord)
      .mockResolvedValueOnce(secondRecord);

    const writeTextSpy = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextSpy },
    });

    const { cleanup, container } = await mountOperLogPage();

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('数据字典');
        expect(container.textContent).toContain('在线会话');
        expect(container.textContent).toContain('trace-oper-7001');
      });

      // 严格只读：绝不存在新增、编辑、删除、清空或导出操作按钮（允许表格数据中操作类型为“删除”的标签文本）
      const buttonLabels = [...container.querySelectorAll('button')].map(
        (btn) => btn.textContent?.replaceAll(/\s+/g, '') ?? '',
      );
      expect(
        buttonLabels.some((label) =>
          ['删除', '清空', '导出', '新增', '编辑'].some((forbidden) =>
            label.includes(forbidden),
          ),
        ),
      ).toBe(false);

      // 支持条件检索（如操作模块输入 + 点击搜索）
      const moduleInput = container.querySelector(
        '[data-testid="oper-log-query-module"]',
      ) as HTMLInputElement;
      moduleInput.value = '数据字典';
      moduleInput.dispatchEvent(new Event('input', { bubbles: true }));
      moduleInput.dispatchEvent(new Event('change', { bubbles: true }));
      const searchBtn = [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.replaceAll(/\s+/g, '') === '搜索',
      );
      expect(searchBtn).toBeDefined();
      searchBtn?.click();
      await vi.waitFor(() => {
        expect(operLogApiMocks.getOperLogPageApi).toHaveBeenLastCalledWith(
          expect.objectContaining({ module: '数据字典' }),
        );
      });

      // 1. 打开成功记录详情抽屉：美化 JSON、可展开收起、复制 TraceId 与复制报文，且不展示失败异常警告
      const detailBtn1 = container.querySelector(
        '[data-testid="oper-log-detail-btn-7001"]',
      ) as HTMLButtonElement;
      detailBtn1.click();

      await vi.waitFor(() => {
        expect(operLogApiMocks.getOperLogDetailApi).toHaveBeenCalledWith(
          '7001',
        );
        expect(
          document.body.querySelector('[data-testid="oper-log-detail-body"]'),
        ).not.toBeNull();
        expect(
          document.body.querySelector('[data-testid="oper-log-req-params"]')
            ?.textContent,
        ).toContain('"password": "[EXCLUDED]"');
      });
      expect(
        document.body.querySelector('[data-testid="oper-log-error-msg"]'),
      ).toBeNull();

      // 展开与收起代码区
      const reqExpandBtn = document.body.querySelector(
        '[data-testid="oper-log-req-params-toggle"]',
      ) as HTMLButtonElement;
      expect(reqExpandBtn.textContent).toContain('展开完整');
      reqExpandBtn.click();
      await nextTick();
      expect(reqExpandBtn.textContent).toContain('收起');

      // 抽屉内一键复制 TraceId
      const copyTraceBtn = document.body.querySelector(
        '[data-testid="oper-log-copy-trace"]',
      ) as HTMLButtonElement;
      copyTraceBtn.click();
      await vi.waitFor(() => {
        expect(writeTextSpy).toHaveBeenCalledWith('trace-oper-7001');
      });

      // 关闭抽屉并打开失败记录详情：展示失败异常摘要警告条
      const closeBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.replaceAll(/\s+/g, '') === '关闭',
      ) as HTMLButtonElement;
      closeBtn?.click();
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="oper-log-detail-body"]'),
        ).toBeNull();
      });

      const detailBtn2 = container.querySelector(
        '[data-testid="oper-log-detail-btn-7002"]',
      ) as HTMLButtonElement;
      detailBtn2.click();

      await vi.waitFor(() => {
        expect(operLogApiMocks.getOperLogDetailApi).toHaveBeenCalledWith(
          '7002',
        );
        const errorBox = document.body.querySelector(
          '[data-testid="oper-log-error-msg"]',
        );
        expect(errorBox).not.toBeNull();
        expect(errorBox?.textContent).toContain(
          '当前会话正在使用中，不可强退自身会话',
        );
      });
    } finally {
      cleanup();
    }
  }, 15_000);
});
