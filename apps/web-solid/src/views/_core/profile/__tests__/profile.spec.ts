import type {
  AdminProfileVO,
  AvatarUploadVO,
  DictDataOptionVO,
  PersonalProfileVO,
  UpdatePasswordRequest,
  UpdateProfileRequest,
} from '#/api';

import { createApp, defineComponent, h, KeepAlive, nextTick, watch } from 'vue';
import {
  createMemoryHistory,
  createRouter,
  RouterView,
  useRoute,
} from 'vue-router';

import {
  getTabKey,
  initStores,
  useAccessStore,
  useTabbarStore,
  useUserStore,
} from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError } from '#/api';
import { coreRoutes } from '#/router/routes/core';
import { registerAuthNavigation, useAuthStore } from '#/store';
import { clearDictCache, registerSolidIcons } from '#/utils';

import ProfileView from '../index.vue';

const profileApiMocks = vi.hoisted(() => ({
  getDictDataByTypeApi:
    vi.fn<(dictType: string) => Promise<DictDataOptionVO[]>>(),
  getPersonalProfileApi: vi.fn<() => Promise<PersonalProfileVO>>(),
  logoutApi: vi.fn<() => Promise<void>>(),
  updatePasswordApi: vi.fn<(data: UpdatePasswordRequest) => Promise<void>>(),
  updatePersonalProfileApi:
    vi.fn<(data: UpdateProfileRequest) => Promise<void>>(),
  uploadProfileAvatarApi: vi.fn<(file: File) => Promise<AvatarUploadVO>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getDictDataByTypeApi: profileApiMocks.getDictDataByTypeApi,
    getPersonalProfileApi: profileApiMocks.getPersonalProfileApi,
    logoutApi: profileApiMocks.logoutApi,
    updatePasswordApi: profileApiMocks.updatePasswordApi,
    updatePersonalProfileApi: profileApiMocks.updatePersonalProfileApi,
    uploadProfileAvatarApi: profileApiMocks.uploadProfileAvatarApi,
  };
});

function createSamplePersonalProfile(
  overrides: Partial<PersonalProfileVO> = {},
): PersonalProfileVO {
  return {
    avatar: 'https://example.com/avatar-init.png',
    createTime: '2026-01-01 00:00:00',
    deptName: '平台研发部',
    email: 'ops@example.com',
    gender: '0',
    loginDate: '2026-11-29 20:00:00',
    loginIp: '10.0.0.8',
    nickname: '张运维',
    passwordNeedsChange: false,
    phone: '13800138000',
    postNames: ['运维主管'],
    roles: ['超级管理员'],
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '20001',
    username: 'ops_admin',
    ...overrides,
  };
}

function createSampleAdminProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: 'https://example.com/avatar-init.png',
    nickname: '张运维',
    passwordNeedsChange: false,
    permissions: ['*:*:*'],
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '20001',
    username: 'ops_admin',
    ...overrides,
  };
}

async function mountProfileHarness(initialPath = '/profile') {
  const testRouter = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        component: { render: () => h('div') },
        name: 'Dashboard',
        path: '/dashboard',
      },
      {
        component: ProfileView,
        name: 'Profile',
        path: '/profile',
      },
      {
        component: { render: () => h('div') },
        meta: { ignoreAccess: true, title: '登录' },
        name: 'Login',
        path: '/auth/login',
      },
    ],
  });

  await testRouter.push(initialPath);
  await testRouter.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(ProfileView) });
  await initStores(app, { namespace: `profile-test-${Date.now()}` });
  app.use(testRouter);
  registerAuthNavigation(testRouter);

  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const userStore = useUserStore();
  const adminProfile = createSampleAdminProfile();
  accessStore.setAccessToken('tok-profile');
  authStore.setTenantEnabled(true);
  authStore.profile = adminProfile;
  userStore.setUserInfo({
    avatar: adminProfile.avatar ?? '',
    homePath: '/dashboard',
    realName: adminProfile.nickname,
    roles: adminProfile.roles,
    userId: adminProfile.userId,
    username: adminProfile.username,
  });

  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    testRouter,
  };
}

function setInputValue(
  container: Element,
  testId: string,
  value: string,
): HTMLInputElement {
  const host = container.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Missing element [data-testid="${testId}"]`);
  }
  const input =
    host instanceof HTMLInputElement ? host : host.querySelector('input');
  if (!input) {
    throw new Error(`Missing input element inside [data-testid="${testId}"]`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return input;
}

function getInputValue(container: Element, testId: string): string {
  const host = container.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Missing element [data-testid="${testId}"]`);
  }
  const input =
    host instanceof HTMLInputElement ? host : host.querySelector('input');
  if (!input) {
    throw new Error(`Missing input element inside [data-testid="${testId}"]`);
  }
  return input.value;
}

function selectGenderRadio(container: Element, value: string): void {
  const wrapper = container.querySelector(
    `[data-testid="profile-gender-radio-${value}"]`,
  ) as HTMLElement | null;
  if (!wrapper) {
    throw new Error(`Missing radio wrapper for value=${value}`);
  }
  const radio = wrapper.querySelector(
    'input[type="radio"]',
  ) as HTMLInputElement | null;
  if (radio) {
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    radio.dispatchEvent(new Event('click', { bubbles: true }));
  } else {
    wrapper.click();
  }
}

async function mountCoreLayoutProfileHarness(initialPath = '/profile') {
  const rootRoute = coreRoutes.find((item) => item.name === 'Root');
  if (!rootRoute?.children) {
    throw new Error('Missing Root route in coreRoutes');
  }
  const profileRoute = rootRoute.children.find(
    (item) => item.name === 'Profile',
  );
  if (!profileRoute) {
    throw new Error('Missing Profile route in coreRoutes');
  }

  const LayoutShell = defineComponent({
    name: 'CoreProfileLayoutShell',
    setup() {
      const currentRoute = useRoute();
      const tabbarStore = useTabbarStore();

      watch(
        () => currentRoute.fullPath,
        () => {
          const matchedMeta =
            currentRoute.matched[currentRoute.matched.length - 1]?.meta;
          tabbarStore.addTab({
            ...currentRoute,
            key: getTabKey(currentRoute),
            meta: matchedMeta || currentRoute.meta,
          });
        },
        { immediate: true },
      );

      return () =>
        h(RouterView, null, {
          default: ({
            Component,
            route: slotRoute,
          }: {
            Component: unknown;
            route: typeof currentRoute;
          }) =>
            Component
              ? h(
                  KeepAlive,
                  { include: tabbarStore.getCachedTabs },
                  {
                    default: () =>
                      h(Component as never, {
                        key: getTabKey(slotRoute),
                      }),
                  },
                )
              : null,
        });
    },
  });

  const testRouter = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        children: rootRoute.children.map((child) =>
          child.name === 'Dashboard'
            ? {
                component: {
                  render: () => h('div', { 'data-testid': 'dashboard-stub' }),
                },
                meta: child.meta,
                name: child.name,
                path: child.path,
              }
            : child,
        ),
        component: LayoutShell,
        meta: rootRoute.meta,
        name: rootRoute.name,
        path: rootRoute.path,
        redirect: rootRoute.redirect,
      },
      {
        component: { render: () => h('div') },
        meta: { ignoreAccess: true, title: '登录' },
        name: 'Login',
        path: '/auth/login',
      },
    ],
  });

  await testRouter.push(initialPath);
  await testRouter.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(RouterView) });
  await initStores(app, { namespace: `profile-tabbar-${Date.now()}` });
  app.use(testRouter);
  registerAuthNavigation(testRouter);

  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const userStore = useUserStore();
  const adminProfile = createSampleAdminProfile();
  accessStore.setAccessToken('tok-profile');
  authStore.setTenantEnabled(true);
  authStore.profile = adminProfile;
  userStore.setUserInfo({
    avatar: adminProfile.avatar ?? '',
    homePath: '/dashboard',
    realName: adminProfile.nickname,
    roles: adminProfile.roles,
    userId: adminProfile.userId,
    username: adminProfile.username,
  });

  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
    profileRoute,
    tabbarStore: useTabbarStore(),
    testRouter,
  };
}

function clickProfileTab(container: Element, label: string): void {
  const tabs = [...container.querySelectorAll('[role="tab"]')];
  const target = tabs.find((item) => item.textContent?.includes(label));
  if (!(target instanceof HTMLElement)) {
    throw new TypeError(`Missing tab with label "${label}"`);
  }
  target.click();
}

describe('/profile personal center integration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    localStorage.clear();
    sessionStorage.clear();
    registerSolidIcons();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays masked contact by default, toggles/copies true plaintext, and saves basic profile with plaintext', async () => {
    const initialProfile = createSamplePersonalProfile();
    const updatedProfile = createSamplePersonalProfile({
      email: null,
      gender: '1',
      nickname: '张全栈',
      phone: null,
    });
    profileApiMocks.getPersonalProfileApi
      .mockResolvedValueOnce(initialProfile)
      .mockResolvedValueOnce(updatedProfile);
    // 验证动态字典接口报错时自动优雅降级至默认性别选项，不阻塞资料编辑
    profileApiMocks.getDictDataByTypeApi.mockRejectedValueOnce(
      new Error('dict unavailable'),
    );
    profileApiMocks.updatePersonalProfileApi.mockResolvedValueOnce(undefined);

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const { cleanup, container } = await mountProfileHarness('/profile');

    try {
      const authStore = useAuthStore();
      const userStore = useUserStore();

      await vi.waitFor(() => {
        expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
        expect(container.textContent).toContain('138****8000');
        expect(container.textContent).toContain('op***@example.com');
      });

      // 左栏默认不泄漏未脱敏明文手机号；切换明文按钮后可见，复制写入内存真明文
      expect(
        container.querySelector('[data-testid="profile-phone-display"]')
          ?.textContent,
      ).toContain('138****8000');
      const phoneToggleBtn = container.querySelector(
        '[data-testid="profile-phone-toggle-btn"]',
      ) as HTMLButtonElement | null;
      phoneToggleBtn?.click();
      await nextTick();
      expect(
        container.querySelector('[data-testid="profile-phone-display"]')
          ?.textContent,
      ).toContain('13800138000');

      const phoneCopyBtn = container.querySelector(
        '[data-testid="profile-phone-copy-btn"]',
      ) as HTMLButtonElement | null;
      phoneCopyBtn?.click();
      await vi.waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith('13800138000');
      });

      // 基本资料表单绑定内存真明文（而非脱敏串）
      expect(getInputValue(container, 'profile-nickname-input')).toBe('张运维');
      expect(
        container
          .querySelector(
            '[data-testid="profile-overview-card"] .ant-descriptions-item-label',
          )
          ?.getAttribute('style'),
      ).toContain('nowrap');
      expect(getInputValue(container, 'profile-phone-input')).toBe(
        '13800138000',
      );
      expect(getInputValue(container, 'profile-email-input')).toBe(
        'ops@example.com',
      );

      // 修改昵称并清空手机与邮箱 ➔ 提交应传 null，同步更新 store 昵称
      setInputValue(container, 'profile-nickname-input', '张全栈');
      setInputValue(container, 'profile-phone-input', '');
      setInputValue(container, 'profile-email-input', '');

      selectGenderRadio(container, '1');
      await nextTick();

      const saveBtn = container.querySelector(
        '[data-testid="profile-save-btn"]',
      ) as HTMLButtonElement;
      saveBtn.click();

      await vi.waitFor(() => {
        expect(profileApiMocks.updatePersonalProfileApi).toHaveBeenCalledWith({
          email: null,
          gender: '1',
          nickname: '张全栈',
          phone: null,
        });
        expect(authStore.profile?.nickname).toBe('张全栈');
        expect(userStore.userInfo?.realName).toBe('张全栈');
      });
    } finally {
      cleanup();
    }
  });

  it('shows inline error preserving draft on save failure and validates/uploads avatar safely', async () => {
    profileApiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile(),
    );
    profileApiMocks.getDictDataByTypeApi.mockResolvedValue([
      {
        dictLabel: '男',
        dictType: 'sys_user_gender',
        dictValue: '0',
        id: '11001',
        isDefault: 0,
        sort: 1,
        status: 0,
      },
      {
        dictLabel: '女',
        dictType: 'sys_user_gender',
        dictValue: '1',
        id: '11002',
        isDefault: 0,
        sort: 2,
        status: 0,
      },
    ]);
    profileApiMocks.updatePersonalProfileApi.mockRejectedValueOnce(
      new AdminApiError({ code: 102_002, msg: '手机号码已被其他用户使用' }),
    );
    profileApiMocks.uploadProfileAvatarApi
      .mockResolvedValueOnce({
        avatarUrl: 'https://example.com/avatar-new.png',
        objectPath: 'avatar/20001/new.png',
      })
      .mockRejectedValueOnce(
        new AdminApiError({ code: 100_004, msg: '图片内容校验未通过' }),
      );

    const { cleanup, container } = await mountProfileHarness('/profile');

    try {
      const userStore = useUserStore();

      await vi.waitFor(() => {
        expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
        expect(getInputValue(container, 'profile-nickname-input')).toBe(
          '张运维',
        );
      });

      // 1. 基本资料提交报错：保留草稿并内联显示错误横幅
      setInputValue(container, 'profile-nickname-input', '草稿保留昵称');
      (
        container.querySelector(
          '[data-testid="profile-save-btn"]',
        ) as HTMLButtonElement
      ).click();

      await vi.waitFor(() => {
        const errorBanner = container.querySelector(
          '[data-testid="profile-basic-error"]',
        );
        expect(errorBanner).not.toBeNull();
        expect(errorBanner?.textContent).toContain('手机号码已被其他用户使用');
      });
      expect(getInputValue(container, 'profile-nickname-input')).toBe(
        '草稿保留昵称',
      );

      // 2. 头像格式/大小拦截
      const fileInput = container.querySelector(
        '[data-testid="profile-avatar-upload-input"] input[type="file"]',
      ) as HTMLInputElement;
      expect(fileInput).not.toBeNull();

      const invalidTxt = new File(['hello'], 'not-image.txt', {
        type: 'text/plain',
      });
      const dtInvalid = new DataTransfer();
      dtInvalid.items.add(invalidTxt);
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: dtInvalid.files,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      await nextTick();

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="profile-avatar-error"]'),
        ).not.toBeNull();
      });
      expect(profileApiMocks.uploadProfileAvatarApi).not.toHaveBeenCalled();

      const oversizedPng = new File(
        [new Uint8Array(2 * 1024 * 1024 + 10)],
        'big.png',
        { type: 'image/png' },
      );
      const dtBig = new DataTransfer();
      dtBig.items.add(oversizedPng);
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: dtBig.files,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      await nextTick();
      expect(profileApiMocks.uploadProfileAvatarApi).not.toHaveBeenCalled();

      // 3. 合法图片直传成功：更新头像预览与 userStore.userInfo.avatar
      const validPng = new File([new Uint8Array([137, 80, 78, 71])], 'ok.png', {
        type: 'image/png',
      });
      const dtOk = new DataTransfer();
      dtOk.items.add(validPng);
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: dtOk.files,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() => {
        expect(profileApiMocks.uploadProfileAvatarApi).toHaveBeenCalledTimes(1);
        expect(userStore.userInfo?.avatar).toBe(
          'https://example.com/avatar-new.png',
        );
      });

      // 4. 二次上传失败：保留新头像并内联提示
      const dtFail = new DataTransfer();
      dtFail.items.add(validPng);
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: dtFail.files,
      });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="profile-avatar-error"]')
            ?.textContent,
        ).toContain('图片内容校验未通过');
      });
      expect(userStore.userInfo?.avatar).toBe(
        'https://example.com/avatar-new.png',
      );
    } finally {
      cleanup();
    }
  });

  it('opens password tab via query param, enforces strong password policy, handles 101006 inline and logs out on success', async () => {
    profileApiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile(),
    );
    profileApiMocks.getDictDataByTypeApi.mockResolvedValue([]);
    profileApiMocks.updatePasswordApi
      .mockRejectedValueOnce(
        new AdminApiError({ code: 101_006, msg: '当前密码错误' }),
      )
      .mockResolvedValueOnce(undefined);

    const { cleanup, container, testRouter } = await mountProfileHarness(
      '/profile?tab=password',
    );

    try {
      const accessStore = useAccessStore();

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="profile-password-panel"]'),
        ).not.toBeNull();
      });

      const submitBtn = container.querySelector(
        '[data-testid="profile-password-submit-btn"]',
      ) as HTMLButtonElement;

      // 1. 弱口令前端拦截不发请求
      setInputValue(container, 'profile-old-password-input', 'OldPass@2026');
      setInputValue(container, 'profile-new-password-input', 'weak12');
      setInputValue(container, 'profile-confirm-password-input', 'weak12');
      submitBtn.click();
      await vi.waitFor(() => {
        expect(container.textContent).toContain('请满足上述全部强口令规则要求');
      });
      expect(profileApiMocks.updatePasswordApi).not.toHaveBeenCalled();

      // 2. 新密码与旧密码一致或确认密码不一致均拦截
      setInputValue(container, 'profile-new-password-input', 'OldPass@2026');
      setInputValue(
        container,
        'profile-confirm-password-input',
        'Different@2026',
      );
      submitBtn.click();
      await vi.waitFor(() => {
        expect(container.textContent).toContain('新密码不能与当前密码完全一致');
        expect(container.textContent).toContain('两次输入的新密码不一致');
      });
      expect(profileApiMocks.updatePasswordApi).not.toHaveBeenCalled();

      // 3. 合法口令提交遇 101006 旧密错误 ➔ 内联报错且不注销登录态
      setInputValue(container, 'profile-new-password-input', 'NewPass@2026');
      setInputValue(
        container,
        'profile-confirm-password-input',
        'NewPass@2026',
      );
      submitBtn.click();

      await vi.waitFor(() => {
        expect(profileApiMocks.updatePasswordApi).toHaveBeenCalledTimes(1);
        expect(
          container.querySelector('[data-testid="profile-password-error"]')
            ?.textContent,
        ).toContain('当前密码错误');
      });
      expect(accessStore.accessToken).toBe('tok-profile');
      expect(profileApiMocks.logoutApi).not.toHaveBeenCalled();

      // 4. 修改成功 ➔ 自动清理本地会话并跳转 /auth/login（不重复调远程 /logout）
      submitBtn.click();

      await vi.waitFor(() => {
        expect(profileApiMocks.updatePasswordApi).toHaveBeenCalledTimes(2);
        expect(accessStore.accessToken).toBeNull();
        expect(testRouter.currentRoute.value.path).toBe('/auth/login');
        expect(testRouter.currentRoute.value.fullPath).toBe('/auth/login');
      });
      expect(profileApiMocks.logoutApi).not.toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });

  it('reuses a single tab and single component instance when switching tabs inside /profile', async () => {
    profileApiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile(),
    );
    profileApiMocks.getDictDataByTypeApi.mockResolvedValue([]);

    const { cleanup, container, tabbarStore, testRouter } =
      await mountCoreLayoutProfileHarness('/profile');

    try {
      await vi.waitFor(() => {
        expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
        expect(profileApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);
      });

      expect(
        tabbarStore.getTabs.filter((tab) => tab.path === '/profile'),
      ).toHaveLength(1);
      expect(getTabKey(testRouter.currentRoute.value)).toBe('/profile');

      // 切换至「修改密码」Tab（URL 变为 /profile?tab=password）
      clickProfileTab(container, '修改密码');
      await vi.waitFor(() => {
        expect(testRouter.currentRoute.value.fullPath).toBe(
          '/profile?tab=password',
        );
        expect(
          container.querySelector('[data-testid="profile-password-panel"]'),
        ).not.toBeNull();
      });

      // 不应新增重复标签，也不应重新挂载组件或触发双份请求
      expect(
        tabbarStore.getTabs.filter((tab) => tab.path === '/profile'),
      ).toHaveLength(1);
      expect(getTabKey(testRouter.currentRoute.value)).toBe('/profile');
      expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
      expect(profileApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);

      // 切回「基本资料」Tab（URL 恢复为 /profile）
      clickProfileTab(container, '基本资料');
      await vi.waitFor(() => {
        expect(testRouter.currentRoute.value.fullPath).toBe('/profile');
      });

      expect(
        tabbarStore.getTabs.filter((tab) => tab.path === '/profile'),
      ).toHaveLength(1);
      expect(getTabKey(testRouter.currentRoute.value)).toBe('/profile');
      expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
      expect(profileApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
    }
  });

  it('keeps a single profile tab when arriving at /profile?tab=password from dashboard and switching back to basic tab', async () => {
    profileApiMocks.getPersonalProfileApi.mockResolvedValue(
      createSamplePersonalProfile(),
    );
    profileApiMocks.getDictDataByTypeApi.mockResolvedValue([]);

    const { cleanup, container, tabbarStore, testRouter } =
      await mountCoreLayoutProfileHarness('/dashboard');

    try {
      await testRouter.push({
        name: 'Profile',
        query: { tab: 'password' },
      });

      await vi.waitFor(() => {
        expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
        expect(
          container.querySelector('[data-testid="profile-password-panel"]'),
        ).not.toBeNull();
      });

      expect(
        tabbarStore.getTabs.filter((tab) => tab.path === '/profile'),
      ).toHaveLength(1);
      expect(getTabKey(testRouter.currentRoute.value)).toBe('/profile');

      clickProfileTab(container, '基本资料');
      await vi.waitFor(() => {
        expect(testRouter.currentRoute.value.fullPath).toBe('/profile');
      });

      expect(
        tabbarStore.getTabs.filter((tab) => tab.path === '/profile'),
      ).toHaveLength(1);
      expect(profileApiMocks.getPersonalProfileApi).toHaveBeenCalledTimes(1);
      expect(profileApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
    }
  });
});
