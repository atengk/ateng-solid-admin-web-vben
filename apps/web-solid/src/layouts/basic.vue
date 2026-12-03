<script lang="ts" setup>
import { computed, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useWatermark } from '@vben/hooks';
import { LockKeyhole } from '@vben/icons';
import { BasicLayout, LockScreen, UserDropdown } from '@vben/layouts';
import { preferences, usePreferences } from '@vben/preferences';
import { useUserStore } from '@vben/stores';

import { TenantObserveBanner, TenantSwitcher } from '#/components';
import { SolidSlotOutlet, useResolvedExtensionSlots } from '#/extensions';
import { $t } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';
import { formatAvatarInitial, normalizeAvatarSrc } from '#/utils';

const router = useRouter();
const userStore = useUserStore();
const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { resolvedSlots: headerRightSlots } =
  useResolvedExtensionSlots('header-right');
const { destroyWatermark, updateWatermark } = useWatermark();
const { isDark } = usePreferences();

const menus = computed(() => [
  {
    handler: () => {
      void router.push({ name: 'Profile' });
    },
    icon: 'lucide:user',
    text: $t('page.auth.profile'),
  },
  {
    handler: () => {
      void router.push({ name: 'Profile', query: { tab: 'password' } });
    },
    icon: LockKeyhole,
    text: $t('page.auth.changePassword'),
  },
]);

const avatar = computed(() => {
  return normalizeAvatarSrc(userStore.userInfo?.avatar);
});

const avatarText = computed(() => {
  return formatAvatarInitial(
    authStore.profile?.nickname ?? userStore.userInfo?.realName,
    authStore.profile?.username ?? userStore.userInfo?.username,
  );
});

async function handleLogout() {
  await authStore.logout({ remote: true, router });
}

watch(
  () => ({
    content: preferences.app.watermarkContent,
    enable: preferences.app.watermark,
    isDark: isDark.value,
  }),
  async ({ content, enable, isDark: isDarkValue }) => {
    if (enable) {
      const watermarkColor = isDarkValue
        ? 'rgba(255, 255, 255, 0.12)'
        : 'rgba(0, 0, 0, 0.12)';

      await updateWatermark({
        advancedStyle: {
          colorStops: [
            {
              color: watermarkColor,
              offset: 0,
            },
            {
              color: watermarkColor,
              offset: 1,
            },
          ],
          type: 'linear',
        },
        content:
          content ||
          `${userStore.userInfo?.username ?? ''} - ${userStore.userInfo?.realName ?? ''}`,
      });
    } else {
      destroyWatermark();
    }
  },
  {
    immediate: true,
  },
);
</script>

<template>
  <BasicLayout
    :avatar
    logo-text="Ateng Solid"
    :text="userStore.userInfo?.realName"
    @clear-preferences-and-logout="handleLogout"
    @logout="handleLogout"
  >
    <template #header-right-1>
      <TenantSwitcher />
    </template>
    <template v-if="headerRightSlots.length > 0" #header-right-500>
      <SolidSlotOutlet
        target="header-right"
        :slot-props="{ activeTenantId: tenantStore.activeTenantId }"
      />
    </template>
    <template v-if="tenantStore.isObservingTenant" #content-before>
      <TenantObserveBanner />
    </template>
    <template #user-dropdown>
      <UserDropdown
        :avatar
        :avatar-text="avatarText"
        :menus
        :text="userStore.userInfo?.realName"
        :description="userStore.userInfo?.username || ''"
        @clear-preferences-and-logout="handleLogout"
        @logout="handleLogout"
      />
    </template>
    <template #lock-screen>
      <LockScreen
        :avatar
        :avatar-text="avatarText"
        :text="userStore.userInfo?.realName"
        @to-login="handleLogout"
      />
    </template>
  </BasicLayout>
</template>
