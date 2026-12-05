import type { ExtNoticeQuery, ExtNoticeVO, NoticeInboxVO } from '../api/notice';

import type { OptionItem, PageResult } from '#/api';

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult } from '#/api';
import { normalizeViewComponentPath, solidSlotRegistry } from '#/extensions';
import { $t, setupI18n } from '#/locales';
import { clearDictCache, registerSolidIcons } from '#/utils';

import { resetNoticeCenterForTest } from '../composables/use-notice-center';
import { createExtNoticeColumns } from '../ext-notice-config';
import {
  formatNoticeReadSummary,
  validateNoticeBizUrl,
} from '../notice-helper';
import ExtNoticeInboxView from '../views/inbox/index.vue';
import ExtNoticeIndexView from '../views/index.vue';

/**
 * VBen 通知公告与站内信视图、1440px 列宽预算、防外链校验及内聚语言包单元测试（#149）。
 *
 * @author Ateng
 * @since 2026-12-05
 */

const noticeApiMocks = vi.hoisted(() => ({
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  getExtNoticePageApi:
    vi.fn<(params?: ExtNoticeQuery) => Promise<PageResult<ExtNoticeVO>>>(),
  getNoticeInboxDetailApi: vi.fn<(id: string) => Promise<NoticeInboxVO>>(),
  getNoticeInboxPageApi: vi.fn<() => Promise<PageResult<NoticeInboxVO>>>(),
  getNoticeUnreadCountApi: vi.fn<() => Promise<number>>(),
  hideInboxNoticeApi: vi.fn<(id: string) => Promise<void>>(),
  markAllNoticesReadApi: vi.fn<() => Promise<void>>(),
  revokeExtNoticeApi: vi.fn<(id: string) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getEnumByNameApi: noticeApiMocks.getEnumByNameApi,
    getEnumsBatchApi: noticeApiMocks.getEnumsBatchApi,
  };
});

vi.mock('../api/notice', async () => {
  const actual =
    await vi.importActual<typeof import('../api/notice')>('../api/notice');
  return {
    ...actual,
    getExtNoticePageApi: noticeApiMocks.getExtNoticePageApi,
    getNoticeInboxDetailApi: noticeApiMocks.getNoticeInboxDetailApi,
    getNoticeInboxPageApi: noticeApiMocks.getNoticeInboxPageApi,
    getNoticeUnreadCountApi: noticeApiMocks.getNoticeUnreadCountApi,
    hideInboxNoticeApi: noticeApiMocks.hideInboxNoticeApi,
    markAllNoticesReadApi: noticeApiMocks.markAllNoticesReadApi,
    revokeExtNoticeApi: noticeApiMocks.revokeExtNoticeApi,
  };
});

async function mountView(
  viewComponent: any,
  permissions: string[] = ['ext:notice:list'],
) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { component: ExtNoticeIndexView, path: '/ext/notice' },
      { component: ExtNoticeInboxView, path: '/ext/notice/inbox' },
      { component: { render: () => h('div') }, path: '/system/user' },
    ],
  });
  await router.push('/ext/notice');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(viewComponent) });
  await initStores(app, { namespace: `vben-ext-notice-${Date.now()}` });
  app.use(router);
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  accessStore.setAccessCodes(permissions);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Tester',
    roles: [],
    userId: '1',
    username: 'tester',
  });

  app.mount(container);
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, 30));

  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('vben ext-notice module descriptor, i18n, 1440px column budget & views (#149)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(() => {
    clearDictCache();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    noticeApiMocks.getEnumByNameApi.mockResolvedValue([]);
    noticeApiMocks.getEnumsBatchApi.mockResolvedValue({
      noticeLevel: [{ code: 'NORMAL', label: '普通' }],
      noticeStatus: [
        { code: 'DRAFT', label: '草稿' },
        { code: 'PUBLISHED', label: '已发布' },
      ],
      noticeTargetType: [{ code: 'ALL', label: '全员' }],
      noticeType: [{ code: 'ANNOUNCEMENT', label: '公告' }],
    });
    noticeApiMocks.getNoticeUnreadCountApi.mockResolvedValue(1);
    noticeApiMocks.getExtNoticePageApi.mockResolvedValue(
      createPageResult([], 0),
    );
    noticeApiMocks.getNoticeInboxPageApi.mockResolvedValue(
      createPageResult([], 0),
    );
  });

  afterEach(() => {
    resetNoticeCenterForTest();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('normalizes ext/notice view paths, exposes protected inbox route, and merges zh-CN extNotice i18n', async () => {
    expect(normalizeViewComponentPath('ext/notice/index')).toBe(
      '/ext/notice/index.vue',
    );
    expect(normalizeViewComponentPath('ext/notice/inbox/index')).toBe(
      '/ext/notice/inbox/index.vue',
    );
    const protectedRoutes = solidSlotRegistry.getProtectedRoutes(['notice']);
    expect(protectedRoutes.map((route) => route.path)).toContain(
      '/ext/notice/inbox',
    );

    const mounted = await mountView(ExtNoticeInboxView);
    try {
      expect($t('extNotice.inboxTitle')).toBe('我的通知');
      expect($t('extNotice.bell.viewAll')).toBe('查看全部通知');
    } finally {
      mounted.unmount();
    }
  });

  it('validates bizUrl strictly, enforces 1440px column budget & hidden low-frequency columns, and bans v-html', () => {
    expect(validateNoticeBizUrl('/system/user')).toEqual({
      normalized: '/system/user',
      valid: true,
    });
    expect(validateNoticeBizUrl('https://evil.com').valid).toBe(false);
    expect(validateNoticeBizUrl('//evil.com').valid).toBe(false);
    expect(validateNoticeBizUrl('/../secret').valid).toBe(false);
    expect(validateNoticeBizUrl('/system/user?id=1').valid).toBe(false);

    const columns = createExtNoticeColumns();
    const hiddenFields = columns
      .filter((col) => col.visible === false)
      .map((col) => col.field);
    expect(hiddenFields).toEqual(['id', 'publishUserName', 'createTime']);

    const visibleWidthSum = columns
      .filter((col) => col.visible !== false)
      .reduce((sum, col) => sum + Number(col.width ?? col.minWidth ?? 0), 0);
    expect(visibleWidthSum).toBeLessThanOrEqual(1146);

    const detailModalSource = readFileSync(
      resolve(moduleRoot, 'components/notice-inbox-detail-modal.vue'),
      'utf8',
    );
    const manageDetailSource = readFileSync(
      resolve(moduleRoot, 'components/notice-manage-detail-drawer.vue'),
      'utf8',
    );
    expect(detailModalSource).toContain('whitespace-pre-wrap');
    expect(detailModalSource).not.toContain('v-html');
    expect(manageDetailSource).toContain('whitespace-pre-wrap');
    expect(manageDetailSource).not.toContain('v-html');
  });

  it('supports inbox hide confirmation and management state-machine action permissions', async () => {
    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((config) => {
        void config.onOk?.();
        return { destroy: () => {}, update: () => {} };
      });
    noticeApiMocks.hideInboxNoticeApi.mockResolvedValue();
    noticeApiMocks.getNoticeInboxPageApi.mockResolvedValue(
      createPageResult<NoticeInboxVO>(
        [
          {
            id: '301',
            isRead: 0,
            level: 'NORMAL',
            noticeType: 'MESSAGE',
            publishTime: '2026-12-05 14:00:00',
            targetType: 'USER',
            title: '个人站内提醒',
          },
        ],
        1,
      ),
    );

    const inboxMounted = await mountView(ExtNoticeInboxView);
    try {
      const hideBtn = inboxMounted.container.querySelector(
        '[data-testid="notice-inbox-hide-btn-301"]',
      ) as HTMLElement | null;
      expect(hideBtn).not.toBeNull();
      hideBtn?.click();
      await nextTick();
      await new Promise((resolveTimer) => setTimeout(resolveTimer, 20));
      expect(confirmSpy).toHaveBeenCalled();
      expect(noticeApiMocks.hideInboxNoticeApi).toHaveBeenCalledWith('301');
    } finally {
      inboxMounted.unmount();
    }

    expect(
      formatNoticeReadSummary({
        readCount: '12',
        snapshotRecipientCount: 30,
        status: 'PUBLISHED',
        targetType: 'USER',
      }),
    ).toBe('12 / 30');
    expect(
      formatNoticeReadSummary({
        readCount: 5,
        snapshotRecipientCount: 0,
        status: 'PUBLISHED',
        targetType: 'ALL',
      }),
    ).toBe('5 (全员)');

    noticeApiMocks.getExtNoticePageApi.mockResolvedValue(
      createPageResult<ExtNoticeVO>(
        [
          {
            content: '正文',
            createBy: 'admin',
            createTime: '2026-12-05 10:00:00',
            id: '401',
            level: 'NORMAL',
            noticeType: 'ANNOUNCEMENT',
            readCount: 0,
            snapshotRecipientCount: 0,
            status: 'DRAFT',
            targetIds: [],
            targetNames: [],
            targetType: 'ALL',
            tenantId: '0',
            title: '草稿记录',
            updateTime: '2026-12-05 10:00:00',
          },
        ],
        1,
      ),
    );

    const manageMounted = await mountView(ExtNoticeIndexView, [
      'ext:notice:list',
      'ext:notice:create',
      'ext:notice:update',
      'ext:notice:publish',
      'ext:notice:delete',
    ]);
    try {
      expect(
        manageMounted.container.querySelector(
          '[data-testid="ext-notice-edit-btn-401"]',
        ),
      ).not.toBeNull();
      expect(
        manageMounted.container.querySelector(
          '[data-testid="ext-notice-publish-btn-401"]',
        ),
      ).not.toBeNull();
      expect(
        manageMounted.container.querySelector(
          '[data-testid="ext-notice-delete-btn-401"]',
        ),
      ).not.toBeNull();
    } finally {
      manageMounted.unmount();
    }
  });
});
