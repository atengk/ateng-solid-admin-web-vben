import type { AdminProfileVO, RouteMenuVO } from '#/api';

import { createApp, h } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { initStores, useAccessStore } from '@vben/stores';

import { notification } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  registerAuthNavigation,
  registerTenantRouteController,
  useAuthStore,
  useTenantStore,
} from '#/store';

import * as noticeApi from '../api/notice';
import {
  resetNoticeCenterForTest,
  useNoticeCenter,
} from '../composables/use-notice-center';
import {
  createSseFrameParser,
  NOTICE_POLL_INTERVAL_MS,
} from '../notice-helper';

/**
 * VBen 通知中心模块级 SSE 单例、超管观察态不断连、令牌零 Query 传递及降级聚焦/60s 校准单测（#149）。
 *
 * @author Ateng
 * @since 2026-12-05
 */

const mockedAuthApi = vi.hoisted(() => ({
  getAuthInfoApi: vi.fn<() => Promise<AdminProfileVO>>(),
  getAuthRoutesApi: vi.fn<() => Promise<RouteMenuVO[]>>(),
  getTenantOptionsApi: vi.fn().mockResolvedValue([]),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getAuthInfoApi: mockedAuthApi.getAuthInfoApi,
    getAuthRoutesApi: mockedAuthApi.getAuthRoutesApi,
    getTenantOptionsApi: mockedAuthApi.getTenantOptionsApi,
  };
});

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['notice'],
    nickname: '超级管理员',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '1001',
    username: 'superadmin',
    ...overrides,
  };
}

function createControllableSseResponse(initialChunk?: string) {
  const encoder = new TextEncoder();
  let streamController: null | ReadableStreamDefaultController<Uint8Array> =
    null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
      if (initialChunk) {
        controller.enqueue(encoder.encode(initialChunk));
      }
    },
  });

  const response = new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream;charset=UTF-8' },
    status: 200,
  });

  return {
    close() {
      streamController?.close();
    },
    push(text: string) {
      streamController?.enqueue(encoder.encode(text));
    },
    response,
  };
}

async function flushMicrotasks(rounds = 8): Promise<void> {
  for (let idx = 0; idx < rounds; idx += 1) {
    await Promise.resolve();
  }
}

describe('vben ext-notice SSE singleton & fallback polling (#149)', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    const app = createApp({ render: () => h('div') });
    await initStores(app, { namespace: `vben-notice-sse-${Date.now()}` });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { component: { render: () => h('div') }, path: '/dashboard' },
        { component: { render: () => h('div') }, path: '/login' },
      ],
    });
    registerAuthNavigation(router);
    registerTenantRouteController({
      reloadAccessRoutes: async () => [],
      resetDynamicRoutes: () => {},
    });
    vi.spyOn(notification, 'open').mockImplementation(() => ({}) as never);
  });

  afterEach(() => {
    resetNoticeCenterForTest();
    localStorage.clear();
    sessionStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('parses SSE frames incrementally and ignores :keepalive comments', () => {
    const events: Array<{ data: string; event: string }> = [];
    const parser = createSseFrameParser((evt) => events.push(evt));

    parser.feed(':keepalive\n\n');
    parser.feed('event: notice\ndata: {"noticeId":"1","title":"发布');
    parser.feed('公告","noticeType":"ANNOUNCEMENT","level":"NORMAL"}\n\n');
    parser.feed('event: custom\ndata: ignored\n\n');

    expect(events).toHaveLength(2);
    expect(events[0]?.event).toBe('notice');
    expect(events[1]?.event).toBe('custom');
  });

  it('connects with header auth/ownerTenantId only, ignores tenant switch jitter, and disconnects on logout', async () => {
    const sse = createControllableSseResponse(':keepalive\n\n');
    const fetchMock = vi.fn().mockResolvedValue(sse.response);
    vi.stubGlobal('fetch', fetchMock);

    vi.spyOn(noticeApi, 'getNoticeUnreadCountApi').mockResolvedValue(2);
    mockedAuthApi.getAuthInfoApi.mockResolvedValue(createProfile());
    mockedAuthApi.getAuthRoutesApi.mockResolvedValue([]);

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    const tenantStore = useTenantStore();

    accessStore.setAccessToken('vben-secret-token');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    await authStore.fetchUserInfo();

    const center = useNoticeCenter();
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/admin\/ext\/notice\/stream$/);
    expect(url).not.toContain('?');
    expect(url).not.toContain('token');
    expect(init.headers).toMatchObject({
      'satoken-admin': 'vben-secret-token',
      'X-Tenant-Id': '0',
    });
    expect(center.connectionStatus.value).toBe('connected');
    expect(center.unreadCount.value).toBe(2);

    // 推送新通知事件，忽略非 notice 事件
    vi.spyOn(noticeApi, 'getNoticeUnreadCountApi').mockResolvedValue(3);
    sse.push(
      'event: notice\ndata: {"noticeId":"55","title":"重要通知","noticeType":"MESSAGE","level":"URGENT"}\n\nevent: ping\ndata: {"ok":true}\n\n',
    );
    await flushMicrotasks();
    expect(center.lastIncomingEnvelope.value?.noticeId).toBe('55');
    expect(center.unreadCount.value).toBe(3);

    // 切租户进入观察态：switching 瞬态期间与完成后不断连、不重复 fetch
    mockedAuthApi.getAuthInfoApi.mockResolvedValueOnce(
      createProfile({
        enabledExtensions: ['notice'],
        tenantId: '200',
        tenantName: '目标租户',
      }),
    );
    await tenantStore.switchTenant('200');
    await flushMicrotasks();
    expect(tenantStore.activeTenantId).toBe('200');
    expect(tenantStore.ownerTenantId).toBe('0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(center.connectionStatus.value).toBe('connected');

    // 登出立即断开并清零状态
    authStore.clearLocalSession();
    await flushMicrotasks();
    expect(center.connectionStatus.value).toBe('idle');
    expect(center.unreadCount.value).toBe(0);
  });

  it('degrades to focus and 60s unread polling without reconnect loop on 111009', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        Response.json({ code: 111_009, msg: '实时未启用' }, { status: 403 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const unreadSpy = vi
      .spyOn(noticeApi, 'getNoticeUnreadCountApi')
      .mockResolvedValue(1);
    mockedAuthApi.getAuthInfoApi.mockResolvedValue(createProfile());

    const accessStore = useAccessStore();
    const authStore = useAuthStore();
    accessStore.setAccessToken('vben-secret-token');
    accessStore.setIsAccessChecked(true);
    authStore.setHasAccessibleMenus(true);
    await authStore.fetchUserInfo();

    const center = useNoticeCenter();
    await flushMicrotasks();

    expect(center.connectionStatus.value).toBe('disabled');
    expect(unreadSpy).toHaveBeenCalledTimes(1);

    unreadSpy.mockResolvedValue(4);
    window.dispatchEvent(new Event('focus'));
    await flushMicrotasks();
    expect(center.unreadCount.value).toBe(4);

    unreadSpy.mockResolvedValue(5);
    await vi.advanceTimersByTimeAsync(NOTICE_POLL_INTERVAL_MS);
    await flushMicrotasks();
    expect(center.unreadCount.value).toBe(5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
