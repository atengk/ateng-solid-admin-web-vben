import type { AdminProfileVO } from '#/api';

import { computed, ref } from 'vue';

import { SUPER_ADMIN_ROLE } from '@vben/access';
import { useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import { DEFAULT_TENANT_ID } from '#/api';

import { useAuthStore } from './auth';

/**
 * 多租户运行时上下文 Store（维护归属租户、工作租户与超管跨租户观察态及 `100002` 安全回退）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

export const ACTIVE_TENANT_STORAGE_KEY = 'solid-vben-active-tenant-id';
export const DEFAULT_TENANT_NAME = '平台默认租户';

function readStoredActiveTenantId(): string {
  if (typeof localStorage === 'undefined') {
    return DEFAULT_TENANT_ID;
  }
  try {
    const raw = localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY)?.trim();
    return raw || DEFAULT_TENANT_ID;
  } catch {
    return DEFAULT_TENANT_ID;
  }
}

function writeStoredActiveTenantId(tenantId: string): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  try {
    localStorage.setItem(
      ACTIVE_TENANT_STORAGE_KEY,
      tenantId || DEFAULT_TENANT_ID,
    );
  } catch {
    // 存储空间受限或无权限时静默忽略
  }
}

export const useTenantStore = defineStore('solid-tenant', () => {
  const ownerTenantId = ref<string>(DEFAULT_TENANT_ID);
  const activeTenantId = ref<string>(readStoredActiveTenantId());
  const activeTenantName = ref<string>(DEFAULT_TENANT_NAME);
  const switching = ref<boolean>(false);
  const guardInitDepth = ref<boolean[]>([]);

  const isGuardInitializing = computed<boolean>(
    () => guardInitDepth.value.length > 0,
  );

  const isSuperAdminTenantSwitchAllowed = computed<boolean>(() => {
    const authStore = useAuthStore();
    const userStore = useUserStore();
    return (
      authStore.tenantEnabled &&
      ownerTenantId.value === DEFAULT_TENANT_ID &&
      userStore.userRoles.includes(SUPER_ADMIN_ROLE)
    );
  });

  const isObservingTenant = computed<boolean>(
    () =>
      isSuperAdminTenantSwitchAllowed.value &&
      activeTenantId.value !== DEFAULT_TENANT_ID,
  );

  function setActiveTenant(tenantId: string, tenantName?: null | string): void {
    const normalizedId = tenantId.trim() || DEFAULT_TENANT_ID;
    activeTenantId.value = normalizedId;
    if (normalizedId === DEFAULT_TENANT_ID) {
      activeTenantName.value = tenantName?.trim() || DEFAULT_TENANT_NAME;
    } else if (tenantName?.trim()) {
      activeTenantName.value = tenantName.trim();
    }
    writeStoredActiveTenantId(normalizedId);
  }

  /**
   * 登录成功阶段暂存当前归属与默认工作租户（具体越权与开关校准以 `/admin/auth/info` 为准）。
   */
  function recordLoginTenant(
    tenantId?: null | string,
    tenantName?: null | string,
  ): void {
    const authStore = useAuthStore();
    if (!authStore.tenantEnabled) {
      ownerTenantId.value = DEFAULT_TENANT_ID;
      setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
      return;
    }
    const normalizedOwner = tenantId?.trim() || DEFAULT_TENANT_ID;
    ownerTenantId.value = normalizedOwner;
    setActiveTenant(normalizedOwner, tenantName);
  }

  /**
   * 依据 `/admin/auth/info` 校准真实归属租户与工作视角权限边界。
   */
  function initForUser(profile: AdminProfileVO): void {
    const authStore = useAuthStore();
    if (!authStore.tenantEnabled) {
      ownerTenantId.value = DEFAULT_TENANT_ID;
      setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
      return;
    }

    const realOwner = profile.tenantId?.trim() || DEFAULT_TENANT_ID;
    ownerTenantId.value = realOwner;
    const isSuper =
      realOwner === DEFAULT_TENANT_ID &&
      (profile.roles ?? []).includes(SUPER_ADMIN_ROLE);

    if (!isSuper) {
      setActiveTenant(realOwner, profile.tenantName);
      return;
    }

    const stored = readStoredActiveTenantId();
    if (stored && stored !== DEFAULT_TENANT_ID) {
      activeTenantId.value = stored;
      activeTenantName.value =
        profile.tenantId === stored && profile.tenantName
          ? profile.tenantName
          : `租户 #${stored}`;
      writeStoredActiveTenantId(stored);
      return;
    }

    setActiveTenant(realOwner, profile.tenantName);
  }

  /**
   * 本地清除当前租户状态回退平台默认租户 `'0'`。
   */
  function resetLocalTenant(): void {
    ownerTenantId.value = DEFAULT_TENANT_ID;
    switching.value = false;
    setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
  }

  /**
   * `100002` 目标租户失效时安全回退至平台 `'0'`（绝不注销平台超管登录态）。
   */
  function recoverToDefaultTenant(): void {
    setActiveTenant(DEFAULT_TENANT_ID, DEFAULT_TENANT_NAME);
  }

  /**
   * 标记路由守卫是否正在执行首次会话初始化（避免并发 `100002` 时与全局回调竞态）。
   */
  function setGuardInitializationActive(active: boolean): void {
    if (active) {
      guardInitDepth.value.push(true);
    } else if (guardInitDepth.value.length > 0) {
      guardInitDepth.value.pop();
    }
  }

  return {
    activeTenantId,
    activeTenantName,
    initForUser,
    isGuardInitializing,
    isObservingTenant,
    isSuperAdminTenantSwitchAllowed,
    ownerTenantId,
    recordLoginTenant,
    recoverToDefaultTenant,
    resetLocalTenant,
    setGuardInitializationActive,
    switching,
  };
});
