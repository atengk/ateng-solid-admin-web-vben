import { computed } from 'vue';

import { preferences, updatePreferences } from '@vben/preferences';
import { useAccessStore, useUserStore } from '@vben/stores';

const SUPER_ADMIN_ROLE = 'super_admin';
const ALL_PERMISSION_WILDCARD = '*:*:*';

type PermissionMatchMode = 'every' | 'some';

function useAccess() {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const accessMode = computed(() => {
    return preferences.app.accessMode;
  });

  /**
   * 基于角色判断是否有权限（不做任何超管或别名免检）
   * @param roles 目标角色编码数组
   * @param mode 匹配模式（默认 'some'）
   */
  function hasAccessByRoles(
    roles: string[],
    mode: PermissionMatchMode = 'some',
  ) {
    if (roles.length === 0) {
      return false;
    }
    const userRoleSet = new Set(userStore.userRoles);
    return mode === 'every'
      ? roles.every((item) => userRoleSet.has(item))
      : roles.some((item) => userRoleSet.has(item));
  }

  /**
   * 基于权限码判断是否有权限（识别 super_admin 与 *:*:* 通配，严禁将 admin 视为超管）
   * @param codes 目标权限码数组
   * @param mode 匹配模式（默认 'some'）
   */
  function hasAccessByCodes(
    codes: string[],
    mode: PermissionMatchMode = 'some',
  ) {
    if (
      userStore.userRoles.includes(SUPER_ADMIN_ROLE) ||
      accessStore.accessCodes.includes(ALL_PERMISSION_WILDCARD)
    ) {
      return true;
    }
    if (codes.length === 0) {
      return false;
    }
    const userCodesSet = new Set(accessStore.accessCodes);
    return mode === 'every'
      ? codes.every((item) => userCodesSet.has(item))
      : codes.some((item) => userCodesSet.has(item));
  }

  async function toggleAccessMode() {
    updatePreferences({
      app: {
        accessMode:
          preferences.app.accessMode === 'frontend' ? 'backend' : 'frontend',
      },
    });
  }

  return {
    accessMode,
    hasAccessByCodes,
    hasAccessByRoles,
    toggleAccessMode,
  };
}

export {
  ALL_PERMISSION_WILDCARD,
  type PermissionMatchMode,
  SUPER_ADMIN_ROLE,
  useAccess,
};
