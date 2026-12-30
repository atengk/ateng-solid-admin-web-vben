import type { OnlineSessionQuery, OnlineSessionVO, PageResult } from '#/api';

import { createApp, h } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError } from '#/api';
import { setupI18n } from '#/locales';
import { registerSolidIcons } from '#/utils';

import SysOnlineView from '../index.vue';
import {
  createOnlineSessionColumns,
  createOnlineSessionSearchSchema,
} from '../online-config';
import {
  canKickoutOnlineSession,
  CODE_CANNOT_KICKOUT_SELF,
  formatDeviceLabel,
  formatRemainingTimeout,
  isSessionExpiringSoon,
  normalizeOnlineSessionQuery,
  resolveDeviceTagColor,
} from '../online-helper';

const onlineApiMocks = vi.hoisted(() => ({
  getOnlineSessionPageApi:
    vi.fn<
      (params?: OnlineSessionQuery) => Promise<PageResult<OnlineSessionVO>>
    >(),
  kickoutOnlineSessionApi:
    vi.fn<(sessionId: string, config?: unknown) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getOnlineSessionPageApi: onlineApiMocks.getOnlineSessionPageApi,
    kickoutOnlineSessionApi: onlineApiMocks.kickoutOnlineSessionApi,
  };
});

function createSampleSessions(): OnlineSessionVO[] {
  return [
    {
      clientIp: '10.10.2.15',
      currentSession: true,
      deviceId: 'web-fp-00112233',
      loginDevice: 'WEB',
      loginTime: '2026-11-30 09:00:00',
      nickname: '平台超管',
      sessionId: 'opaque-handle-self',
      tenantId: '0',
      tokenMask: 'f9a2c1****7e3b',
      tokenTimeout: 86_388,
      userId: '1',
      username: 'superadmin',
    },
    {
      clientIp: '10.10.2.99',
      currentSession: false,
      deviceId: 'desktop-mac-99887766',
      loginDevice: 'DESKTOP',
      loginTime: '2026-11-30 09:40:00',
      nickname: '运维专员',
      sessionId: 'opaque-handle-other',
      tenantId: '0',
      tokenMask: 'b8c4d2****1a9f',
      tokenTimeout: 180,
      userId: '2',
      username: 'opsadmin',
    },
  ];
}

async function mountOnlinePage(
  permissions: string[],
  roles: string[] = ['tenant_admin'],
) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysOnlineView) });
  await initStores(app, { namespace: `online-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  useAccessStore().setAccessCodes(permissions);
  useUserStore().setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'PlatformAdmin',
    roles,
    userId: '1',
    username: 'superadmin',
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

describe('/system/online opaque session governance & self-protection', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'error').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.error>,
    );
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('online-helper formats remaining timeout, device label, self-protection, and query params', () => {
    expect(formatRemainingTimeout(-1)).toBe('长期有效');
    expect(formatRemainingTimeout(-2)).toBe('即将失效');
    expect(formatRemainingTimeout(0)).toBe('即将失效');
    expect(formatRemainingTimeout(45)).toBe('45秒');
    expect(formatRemainingTimeout(180)).toBe('3分0秒');
    expect(formatRemainingTimeout(86_388)).toBe('23小时59分');

    expect(isSessionExpiringSoon(-1)).toBe(false);
    expect(isSessionExpiringSoon(300)).toBe(true);
    expect(isSessionExpiringSoon(301)).toBe(false);

    expect(formatDeviceLabel('WEB')).toBe('PC 网页端');
    expect(formatDeviceLabel('default')).toBe('PC 网页端');
    expect(formatDeviceLabel('def')).toBe('PC 网页端');
    expect(formatDeviceLabel(null)).toBe('PC 网页端');
    expect(formatDeviceLabel('DESKTOP')).toBe('桌面工作台');
    expect(formatDeviceLabel('H5')).toBe('H5');

    expect(resolveDeviceTagColor('DESKTOP')).toBe('processing');
    expect(resolveDeviceTagColor('WEB')).toBe('default');

    expect(canKickoutOnlineSession({ currentSession: true })).toBe(false);
    expect(canKickoutOnlineSession({ currentSession: false })).toBe(true);

    expect(
      normalizeOnlineSessionQuery({
        clientIp: ' 10.10.2.0/24 ',
        deviceId: ' desktop-mac-01 ',
        loginDevice: ' DESKTOP ',
        username: ' ops ',
      }),
    ).toEqual({
      clientIp: '10.10.2.0/24',
      deviceId: 'desktop-mac-01',
      loginDevice: 'DESKTOP',
      username: 'ops',
    });

    const searchSchema = createOnlineSessionSearchSchema();
    expect(searchSchema).toHaveLength(3);
    expect(searchSchema.map((item) => item.fieldName)).toEqual([
      'username',
      'clientIp',
      'loginDevice',
    ]);

    const columns = createOnlineSessionColumns(true);
    const deviceIdCol = columns.find((col) => col.field === 'deviceId');
    expect(deviceIdCol?.visible).toBe(false);
  });

  it('displays masked tokens, disables self-session kickout, kicks out other sessions via opaque handle, and surfaces 101007', async () => {
    onlineApiMocks.getOnlineSessionPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleSessions(),
      size: 10,
      total: 2000,
    });
    onlineApiMocks.kickoutOnlineSessionApi
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        new AdminApiError({
          code: CODE_CANNOT_KICKOUT_SELF,
          msg: '当前会话正在使用中，不可强退自身会话',
        }),
      );

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountOnlinePage([
      'auth:online:list',
      'auth:online:kickout',
    ]);

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('f9a2c1****7e3b');
        expect(container.textContent).toContain('当前会话');
        expect(container.textContent).toContain('PC 网页端');
        expect(container.textContent).toContain('桌面工作台');
        expect(container.textContent).toContain('23小时59分');
        expect(container.textContent).toContain('3分0秒');
        expect(container.textContent).toContain('最近扫描的 2000 条活跃会话');
        // deviceId 默认隐藏不溢出 1440px 列宽预算
        expect(container.textContent).not.toContain('desktop-mac-99887766');
      });

      // 自身会话强制禁用强退按钮且点击无调用
      const selfBtn = container.querySelector(
        '[data-testid="online-kickout-btn-opaque-handle-self"]',
      ) as HTMLButtonElement;
      expect(selfBtn.disabled).toBe(true);
      selfBtn.click();
      expect(onlineApiMocks.kickoutOnlineSessionApi).not.toHaveBeenCalled();

      // 非自身会话点击强退：触发确认弹窗并携带不透明会话句柄请求强退
      const otherBtn = container.querySelector(
        '[data-testid="online-kickout-btn-opaque-handle-other"]',
      ) as HTMLButtonElement;
      expect(otherBtn.disabled).toBe(false);
      otherBtn.click();

      await vi.waitFor(() => {
        expect(onlineApiMocks.kickoutOnlineSessionApi).toHaveBeenCalledWith(
          'opaque-handle-other',
        );
        expect(message.success).toHaveBeenCalledWith('已强退在线会话');
      });

      // 后端兜底 101007 时交由全局拦截器提示且不误报成功
      const successCountBeforeFailure = vi.mocked(message.success).mock.calls
        .length;
      otherBtn.click();
      await vi.waitFor(() => {
        expect(onlineApiMocks.kickoutOnlineSessionApi).toHaveBeenCalledTimes(2);
      });
      expect(vi.mocked(message.success).mock.calls.length).toBe(
        successCountBeforeFailure,
      );
    } finally {
      cleanup();
    }
  });

  it('hides kickout actions when auth:online:kickout permission is missing', async () => {
    onlineApiMocks.getOnlineSessionPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleSessions(),
      size: 10,
      total: 2,
    });

    const { cleanup, container } = await mountOnlinePage(['auth:online:list']);

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('b8c4d2****1a9f');
      });
      expect(
        container.querySelector(
          '[data-testid="online-kickout-btn-opaque-handle-other"]',
        ),
      ).toBeNull();
    } finally {
      cleanup();
    }
  });
});
