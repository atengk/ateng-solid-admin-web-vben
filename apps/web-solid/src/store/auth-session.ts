import type { AdminProfileVO, LoginConfigVO, LoginExtensionVO } from '#/api';

import { computed, ref } from 'vue';

import { preferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import {
  DEFAULT_TENANT_ID,
  getAuthInfoApi,
  normalizeExtensionId,
  normalizeExtensionIds,
} from '#/api';

/**
 * 管理端基础认证会话状态仓库（作为 `auth` 与 `tenant` 共享的底层单向依赖底座，避免 Store 循环依赖）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const TENANT_ENABLED_STORAGE_KEY = 'solid-vben-tenant-enabled';

function readStoredTenantEnabledState(): { known: boolean; value: boolean } {
  if (typeof localStorage === 'undefined') {
    return { known: false, value: false };
  }
  try {
    const raw = localStorage.getItem(TENANT_ENABLED_STORAGE_KEY);
    if (raw === 'true' || raw === 'false') {
      return { known: true, value: raw === 'true' };
    }
    return { known: false, value: false };
  } catch {
    return { known: false, value: false };
  }
}

function writeStoredTenantEnabled(enabled: boolean): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(TENANT_ENABLED_STORAGE_KEY, String(enabled));
  } catch {
    // 存储空间受限或无权限时静默忽略
  }
}

export const useAuthSessionStore = defineStore('solid-auth-session', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();

  const storedTenantState = readStoredTenantEnabledState();
  const profile = ref<AdminProfileVO | null>(null);
  const loginConfig = ref<LoginConfigVO | null>(null);
  const tenantEnabled = ref<boolean>(storedTenantState.value);
  const tenantEnabledKnown = ref<boolean>(storedTenantState.known);
  const isInitialized = ref<boolean>(false);
  const hasAccessibleMenus = ref<boolean>(true);

  const isAuthenticated = computed<boolean>(() =>
    Boolean(accessStore.accessToken),
  );
  const enabledExtensions = computed<string[]>(() =>
    normalizeExtensionIds(profile.value?.enabledExtensions),
  );
  const enabledGrantTypes = computed<string[]>(
    () => loginConfig.value?.enabledGrantTypes ?? ['password'],
  );
  const loginExtensions = computed<LoginExtensionVO[]>(
    () => loginConfig.value?.loginExtensions ?? [],
  );

  function setTenantEnabled(enabled: boolean): void {
    tenantEnabled.value = enabled;
    tenantEnabledKnown.value = true;
    writeStoredTenantEnabled(enabled);
  }

  function setLoginConfig(config: LoginConfigVO | null): void {
    loginConfig.value = config;
    if (config) {
      setTenantEnabled(config.tenantEnabled);
    }
  }

  function hasExtension(extensionId: string): boolean {
    const normalized = normalizeExtensionId(extensionId);
    return normalized ? enabledExtensions.value.includes(normalized) : false;
  }

  function hasLoginExtension(extensionId: string): boolean {
    const normalized = normalizeExtensionId(extensionId);
    if (!normalized) {
      return false;
    }
    return loginExtensions.value.some((item) => item.id === normalized);
  }

  function setHasAccessibleMenus(accessible: boolean): void {
    hasAccessibleMenus.value = accessible;
  }

  function inferTenantEnabledFromId(tenantId?: null | string): void {
    if (tenantId && tenantId !== DEFAULT_TENANT_ID && !tenantEnabled.value) {
      setTenantEnabled(true);
    }
  }

  /**
   * 拉取 `/admin/auth/info` 并将角色、权限码与身份摘要写入 Pinia 状态。
   */
  async function refreshProfile(): Promise<AdminProfileVO> {
    const info = await getAuthInfoApi();
    const roleList = info.roles ?? [];
    const permissionList = info.permissions ?? [];
    const extensionList = normalizeExtensionIds(info.enabledExtensions);

    if (typeof info.tenantEnabled === 'boolean') {
      setTenantEnabled(info.tenantEnabled);
    } else {
      inferTenantEnabledFromId(info.tenantId);
    }

    profile.value = {
      ...info,
      enabledExtensions: extensionList,
      permissions: permissionList,
      roles: roleList,
    };

    accessStore.setAccessCodes(permissionList);
    userStore.setUserInfo({
      avatar: info.avatar ?? '',
      homePath: preferences.app.defaultHomePath,
      realName: info.nickname || info.username,
      roles: roleList,
      userId: info.userId,
      username: info.username,
    });

    isInitialized.value = true;
    return profile.value;
  }

  /**
   * 局部刷新个人中心已变更的昵称与头像摘要，同步驱动顶栏用户区与页签展示更新。
   */
  function updateUserSummary(patch: {
    avatar?: null | string;
    nickname?: string;
  }): void {
    const nextAvatar =
      patch.avatar === undefined ? profile.value?.avatar : patch.avatar;
    const nextNickname =
      patch.nickname === undefined
        ? profile.value?.nickname
        : patch.nickname.trim() || profile.value?.nickname;

    if (profile.value) {
      profile.value = {
        ...profile.value,
        avatar: nextAvatar,
        nickname: nextNickname ?? profile.value.nickname,
      };
    }

    if (userStore.userInfo) {
      userStore.setUserInfo({
        ...userStore.userInfo,
        avatar: nextAvatar ?? '',
        realName: nextNickname || userStore.userInfo.realName,
      });
    }
  }

  function resetSessionState(): void {
    profile.value = null;
    loginConfig.value = null;
    isInitialized.value = false;
    hasAccessibleMenus.value = true;
  }

  return {
    enabledExtensions,
    enabledGrantTypes,
    hasAccessibleMenus,
    hasExtension,
    hasLoginExtension,
    inferTenantEnabledFromId,
    isAuthenticated,
    isInitialized,
    loginConfig,
    loginExtensions,
    profile,
    refreshProfile,
    resetSessionState,
    setHasAccessibleMenus,
    setLoginConfig,
    setTenantEnabled,
    tenantEnabled,
    tenantEnabledKnown,
    updateUserSummary,
  };
});
