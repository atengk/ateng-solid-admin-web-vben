import type { LoginLogQuery, LoginLogVO, OptionItem, PageResult } from '#/api';

import { createApp, h } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import { normalizeLoginLogSearchQuery } from '../../log/log-helper';
import SysLoginLogView from '../index.vue';

const loginLogApiMocks = vi.hoisted(() => ({
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getLoginLogPageApi:
    vi.fn<(params?: LoginLogQuery) => Promise<PageResult<LoginLogVO>>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getEnumByNameApi: loginLogApiMocks.getEnumByNameApi,
    getEnumsBatchApi: loginLogApiMocks.getEnumsBatchApi,
    getLoginLogPageApi: loginLogApiMocks.getLoginLogPageApi,
  };
});

function createSampleLoginLogs(): LoginLogVO[] {
  return [
    {
      browser: 'Chrome 130',
      clientIp: '127.0.0.1',
      id: '9001',
      loginLocation: '内网 IP',
      loginTime: '2026-11-30 09:30:00',
      loginType: 'admin',
      msg: '登录成功',
      os: 'Windows 11',
      status: 0,
      traceId: 'trace-login-9001',
      username: 'superadmin',
    },
    {
      browser: 'Firefox 132',
      clientIp: '10.10.9.5',
      id: '9002',
      loginLocation: null,
      loginTime: '2026-11-30 09:35:00',
      loginType: 'admin',
      msg: '连续登录失败已锁定 (101004)',
      os: 'Ubuntu Linux',
      status: 1,
      traceId: 'trace-login-9002',
      username: 'tester',
    },
  ];
}

async function mountLoginLogPage() {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysLoginLogView) });
  await initStores(app, { namespace: `login-log-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  useAccessStore().setAccessCodes(['system:login-log:list']);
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

describe('/system/login-log strictly read-only view', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );

    const logStatuses: OptionItem[] = [
      { code: 0, label: '成功' },
      { code: 1, label: '失败' },
    ];
    loginLogApiMocks.getEnumsBatchApi.mockResolvedValue({
      logStatus: logStatuses,
    });
    loginLogApiMocks.getEnumByNameApi.mockResolvedValue(logStatuses);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('normalizes login-log query filters and range boundaries', () => {
    expect(
      normalizeLoginLogSearchQuery({
        clientIp: ' 10.10.9.5 ',
        loginTimeRange: ['2026-11-30 00:00:00', '2026-11-30 23:59:59'],
        status: 1,
        traceId: ' trace-login-9002 ',
        username: ' tester ',
      }),
    ).toEqual({
      beginTime: '2026-11-30 00:00:00',
      clientIp: '10.10.9.5',
      endTime: '2026-11-30 23:59:59',
      status: 1,
      traceId: 'trace-login-9002',
      username: 'tester',
    });
  });

  it('renders browser, os, clientIp, status tags, and message strictly read-only', async () => {
    loginLogApiMocks.getLoginLogPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleLoginLogs(),
      size: 10,
      total: 2,
    });

    const { cleanup, container } = await mountLoginLogPage();

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('Chrome 130');
        expect(container.textContent).toContain('Windows 11');
        expect(container.textContent).toContain('127.0.0.1');
        expect(container.textContent).toContain('连续登录失败已锁定 (101004)');
      });

      const buttonLabels = [...container.querySelectorAll('button')].map(
        (btn) => btn.textContent?.replaceAll(/\s+/g, '') ?? '',
      );
      expect(
        buttonLabels.some((label) =>
          ['删除', '清空', '导出', '新增', '编辑', '详情'].some((forbidden) =>
            label.includes(forbidden),
          ),
        ),
      ).toBe(false);

      const ipInput = container.querySelector(
        '[data-testid="login-log-query-ip"]',
      ) as HTMLInputElement;
      ipInput.value = '10.10.9.5';
      ipInput.dispatchEvent(new Event('input', { bubbles: true }));
      ipInput.dispatchEvent(new Event('change', { bubbles: true }));

      const searchBtn = [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.replaceAll(/\s+/g, '') === '搜索',
      );
      expect(searchBtn).toBeDefined();
      searchBtn?.click();

      await vi.waitFor(() => {
        expect(loginLogApiMocks.getLoginLogPageApi).toHaveBeenLastCalledWith(
          expect.objectContaining({ clientIp: '10.10.9.5' }),
        );
      });
    } finally {
      cleanup();
    }
  });
});
