import type { ComputedRef, MaybeRefOrGetter } from 'vue';

import type {
  ResolvedExtensionSlot,
  SolidSlotContext,
  SolidSlotTarget,
} from './types';

import { computed, toValue } from 'vue';

import { useAccessStore } from '@vben/stores';

import { useAuthStore, useTenantStore } from '#/store';

import { solidSlotRegistry } from './registry';

/**
 * 核心壳位插槽上下文与响应式插槽解析组合式函数。
 * 统一绑定 VBen 认证、租户切换与路由初始化状态，在未就绪、切换租户窗口与零菜单账号态严格 Fail-Closed。
 *
 * @author Ateng
 * @since 2026-12-03
 */

/**
 * 构造面向扩展插槽组件的只读能力上下文（按登录前/登录后模式自动隔离数据来源）。
 *
 * @param mode 上下文模式（'login' 消费 login-config，'authenticated' 消费 info 与权限状态）
 * @returns 响应式只读能力上下文计算属性
 */
export function useExtensionSlotContext(
  mode: MaybeRefOrGetter<'authenticated' | 'login'>,
): ComputedRef<SolidSlotContext> {
  const accessStore = useAccessStore();
  const authStore = useAuthStore();
  const tenantStore = useTenantStore();

  return computed<SolidSlotContext>(() => {
    const resolvedMode = toValue(mode);
    if (resolvedMode === 'login') {
      const metadataMap = Object.create(null) as Record<
        string,
        Readonly<Record<string, unknown>>
      >;
      const ids: string[] = [];
      for (const ext of authStore.loginExtensions) {
        ids.push(ext.id);
        metadataMap[ext.id] = ext.metadata;
      }
      return {
        enabledExtensions: ids,
        enabledGrantTypes: authStore.enabledGrantTypes,
        hasExtension: (extensionId) => authStore.hasLoginExtension(extensionId),
        hasPermission: () => false,
        hasRole: () => false,
        loginExtensionMetadata: metadataMap,
        permissions: [],
        roles: [],
        tenantEnabled: authStore.tenantEnabled,
      };
    }

    const hydrationPending =
      !authStore.isAuthenticated ||
      !authStore.isInitialized ||
      tenantStore.switching ||
      !accessStore.isAccessChecked;

    if (hydrationPending) {
      return {
        enabledExtensions: [],
        enabledGrantTypes: authStore.enabledGrantTypes,
        hasExtension: () => false,
        hasPermission: () => false,
        hasRole: () => false,
        loginExtensionMetadata: Object.create(null) as Record<
          string,
          Readonly<Record<string, unknown>>
        >,
        permissions: [],
        roles: [],
        tenantEnabled: authStore.tenantEnabled,
        zeroMenuRestricted: false,
      };
    }

    return {
      enabledExtensions: authStore.enabledExtensions,
      enabledGrantTypes: authStore.enabledGrantTypes,
      hasExtension: (extensionId) => authStore.hasExtension(extensionId),
      hasPermission: (code, matchMode) =>
        authStore.hasPermission(code, matchMode),
      hasRole: (role, matchMode) => authStore.hasRole(role, matchMode),
      loginExtensionMetadata: Object.create(null) as Record<
        string,
        Readonly<Record<string, unknown>>
      >,
      permissions: authStore.permissions,
      roles: authStore.roles,
      tenantEnabled: authStore.tenantEnabled,
      zeroMenuRestricted: !authStore.hasAccessibleMenus,
    };
  });
}

/**
 * 解析指定核心壳位下按当前能力上下文生效且已排序的异步扩展插槽列表。
 *
 * @param target 核心壳位标识或返回壳位标识的 getter
 * @returns 插槽上下文、解析后插槽集合与异步组件获取器
 */
export function useResolvedExtensionSlots(
  target: MaybeRefOrGetter<SolidSlotTarget>,
) {
  const slotContext = useExtensionSlotContext(() => {
    const resolvedTarget = toValue(target);
    return resolvedTarget === 'login-tab' ||
      resolvedTarget === 'login-extra' ||
      resolvedTarget === 'login-challenge' ||
      resolvedTarget === 'login-header-right'
      ? 'login'
      : 'authenticated';
  });

  const resolvedSlots = computed<ResolvedExtensionSlot[]>(() =>
    solidSlotRegistry.resolveSlots(toValue(target), slotContext.value),
  );

  return {
    getSlotComponent: solidSlotRegistry.getAsyncComponent,
    resolvedSlots,
    slotContext,
  };
}
