<script setup lang="ts">
import type { PersonalProfileVO, SelectOption } from '#/api';
import type { ResolvedExtensionSlot } from '#/extensions';

import {
  computed,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { RotateCw } from '@vben/icons';
import { useAccessStore } from '@vben/stores';

import { Alert, Button, Card, TabPane, Tabs } from 'antdv-next';

import { getPersonalProfileApi, resolveContextualErrorMessage } from '#/api';
import { useResolvedExtensionSlots } from '#/extensions';
import { useAuthStore, useTenantStore } from '#/store';
import {
  DEFAULT_GENDER_OPTIONS,
  getDictData,
  toDictSelectOptions,
} from '#/utils';

import ProfileBaseSetting from './base-setting.vue';
import ProfileOverviewCard from './overview-card.vue';
import ProfilePasswordSetting from './password-setting.vue';

/**
 * 个人中心主视图（`/profile`）：
 * 协调左侧只读身份概览与头像直传卡片，及右侧内存真明文基本资料维护与自助强口令改密双页签。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'Profile' });

const CORE_PROFILE_TAB_KEYS = new Set(['basic', 'password']);
const SKELETON_DELAY_MS = 120;

interface ProfileExtensionTabItem {
  slot: ResolvedExtensionSlot;
  tabKey: string;
}

const route = useRoute();
const router = useRouter();
const accessStore = useAccessStore();
const authStore = useAuthStore();
const tenantStore = useTenantStore();

const isExtensionSlotsReady = computed<boolean>(
  () =>
    authStore.isAuthenticated &&
    authStore.isInitialized &&
    accessStore.isAccessChecked &&
    !tenantStore.switching &&
    authStore.hasAccessibleMenus,
);

const {
  getSlotComponent: getProfileSlotComponent,
  resolvedSlots: rawProfileExtensionSlots,
  slotContext: profileSlotContext,
} = useResolvedExtensionSlots('profile-tab');

const profileExtensionTabs = computed<ProfileExtensionTabItem[]>(() => {
  const safeSlots = rawProfileExtensionSlots.value.filter(
    (slot) => !CORE_PROFILE_TAB_KEYS.has(slot.key),
  );
  const keyCounts = new Map<string, number>();
  for (const slot of safeSlots) {
    keyCounts.set(slot.key, (keyCounts.get(slot.key) ?? 0) + 1);
  }
  const usedKeys = new Set<string>(CORE_PROFILE_TAB_KEYS);
  return safeSlots.map((slot) => {
    const hasCollision = (keyCounts.get(slot.key) ?? 0) > 1;
    const preferredKey = hasCollision
      ? `${slot.moduleId}:${slot.key}`
      : slot.key;
    const tabKey = usedKeys.has(preferredKey)
      ? `${slot.moduleId}:${slot.key}`
      : preferredKey;
    usedKeys.add(tabKey);
    return { slot, tabKey };
  });
});

const availableExtensionTabKeys = computed<Set<string>>(
  () => new Set(profileExtensionTabs.value.map((item) => item.tabKey)),
);

const availableExtensionKeySignature = computed<string>(() =>
  profileExtensionTabs.value.map((item) => item.tabKey).join('|'),
);

const overviewCardRef = ref<InstanceType<typeof ProfileOverviewCard>>();
const basicFormRef = ref<InstanceType<typeof ProfileBaseSetting>>();
const passwordFormRef = ref<InstanceType<typeof ProfilePasswordSetting>>();

const profile = ref<null | PersonalProfileVO>(null);
const genderOptions = ref<SelectOption<string>[]>([...DEFAULT_GENDER_OPTIONS]);
const loading = ref(false);
const initialLoadDone = ref(false);
const showSkeleton = ref(false);
const profileError = ref('');
const activeTab = ref<string>('basic');
let skeletonTimer: null | ReturnType<typeof setTimeout> = null;
let tabWatcherInitialized = false;

const isInitialLoading = computed(
  () => profile.value === null && (!initialLoadDone.value || loading.value),
);

function clearSkeletonTimer(): void {
  if (skeletonTimer !== null) {
    clearTimeout(skeletonTimer);
    skeletonTimer = null;
  }
}

function clearTransientErrors(resetVisibility = false): void {
  if (resetVisibility) {
    overviewCardRef.value?.clearTransientState();
  }
  basicFormRef.value?.clearError();
  passwordFormRef.value?.clearError();
}

function resolveRawTabCandidate(rawTab: unknown): string {
  const candidate = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  return typeof candidate === 'string' ? candidate.trim() : '';
}

function resolveTabFromQuery(rawTab: unknown): string {
  const candidate = resolveRawTabCandidate(rawTab);
  if (candidate === 'password') {
    return 'password';
  }
  if (candidate && availableExtensionTabKeys.value.has(candidate)) {
    return candidate;
  }
  return 'basic';
}

watch(
  [
    () => route.query?.tab,
    availableExtensionKeySignature,
    isExtensionSlotsReady,
  ],
  ([rawTab, _sig, slotsReady]) => {
    if (tabWatcherInitialized && route.name !== 'Profile') {
      return;
    }
    const nextTab = resolveTabFromQuery(rawTab);
    if (tabWatcherInitialized && nextTab !== activeTab.value) {
      clearTransientErrors();
    }
    activeTab.value = nextTab;
    tabWatcherInitialized = true;

    // 仅在会话与动态菜单均已就绪且未处于跨租户切换窗口时清理失效扩展 ?tab=，避免瞬态误擦除
    const rawCandidate = resolveRawTabCandidate(rawTab);
    if (
      slotsReady &&
      route.name === 'Profile' &&
      rawCandidate &&
      rawCandidate !== 'basic' &&
      nextTab === 'basic'
    ) {
      const nextQuery = { ...route.query };
      delete nextQuery.tab;
      void router.replace({ path: route.path, query: nextQuery });
    }
  },
  { immediate: true },
);

function handleTabChange(nextKey: number | string): void {
  const keyText = String(nextKey);
  const normalized =
    keyText === 'password' || availableExtensionTabKeys.value.has(keyText)
      ? keyText
      : 'basic';
  clearTransientErrors();
  const currentQueryTab = resolveTabFromQuery(route.query?.tab);
  if (normalized === currentQueryTab) {
    return;
  }
  const nextQuery = { ...route.query };
  if (normalized === 'basic') {
    delete nextQuery.tab;
  } else {
    nextQuery.tab = normalized;
  }
  void router.replace({ path: route.path, query: nextQuery });
}

async function loadGenderOptions(): Promise<void> {
  try {
    const dictList = await getDictData('sys_user_gender');
    const mapped = toDictSelectOptions(dictList);
    if (mapped.length > 0) {
      genderOptions.value = mapped;
    }
  } catch {
    // 字典接口异常时保留默认性别兜底选项，不阻断个人中心主链路
  }
}

async function loadProfile(): Promise<void> {
  if (loading.value) {
    return;
  }
  loading.value = true;
  profileError.value = '';
  clearSkeletonTimer();

  if (profile.value === null) {
    skeletonTimer = setTimeout(() => {
      if (loading.value && profile.value === null) {
        showSkeleton.value = true;
      }
    }, SKELETON_DELAY_MS);
  }

  try {
    const [loaded] = await Promise.all([
      getPersonalProfileApi(),
      loadGenderOptions(),
    ]);
    profile.value = loaded;
    overviewCardRef.value?.resetAvatarFailed();
    authStore.updateUserSummary({
      avatar: loaded.avatar ?? null,
      nickname: loaded.nickname,
    });
  } catch (error) {
    profileError.value = resolveContextualErrorMessage(
      error,
      '获取个人资料失败，请检查网络连接后重试',
    );
  } finally {
    initialLoadDone.value = true;
    clearSkeletonTimer();
    showSkeleton.value = false;
    loading.value = false;
  }
}

function handleAvatarUploaded(avatarUrl: string): void {
  if (profile.value) {
    profile.value = { ...profile.value, avatar: avatarUrl };
  }
}

onMounted(() => {
  void loadProfile();
});

onDeactivated(() => {
  clearTransientErrors(true);
});

onBeforeUnmount(() => {
  clearSkeletonTimer();
});
</script>

<template>
  <Page
    description="维护本人真实联系资料、更换管理端头像与定期更新登录强口令"
    title="个人中心"
  >
    <div
      class="flex flex-col gap-4 lg:flex-row lg:items-start"
      data-testid="profile-page"
    >
      <ProfileOverviewCard
        ref="overviewCardRef"
        :loading="isInitialLoading"
        :profile="profile"
        :show-skeleton="showSkeleton"
        @avatar-uploaded="handleAvatarUploaded"
      />

      <Card class="min-w-0 flex-1" variant="outlined">
        <Alert
          v-if="profileError"
          class="mb-4"
          data-testid="profile-load-error"
          show-icon
          :title="profileError"
          type="error"
          variant="outlined"
        >
          <template #action>
            <Button
              :loading="loading"
              data-testid="profile-retry-btn"
              size="small"
              variant="outlined"
              @click="loadProfile"
            >
              <template #icon>
                <RotateCw class="size-3.5" />
              </template>
              重新加载
            </Button>
          </template>
        </Alert>

        <Tabs v-model:active-key="activeTab" @change="handleTabChange">
          <TabPane key="basic">
            <template #tab>基本资料</template>
            <ProfileBaseSetting
              ref="basicFormRef"
              :gender-options="genderOptions"
              :loading="loading"
              :profile="profile"
              @saved="loadProfile"
            />
          </TabPane>

          <TabPane key="password">
            <template #tab>修改密码</template>
            <div data-testid="profile-password-panel">
              <ProfilePasswordSetting ref="passwordFormRef" />
            </div>
          </TabPane>

          <TabPane v-for="tab in profileExtensionTabs" :key="tab.tabKey">
            <template #tab>{{ tab.slot.label }}</template>
            <div
              v-if="activeTab === tab.tabKey"
              :data-testid="`profile-extension-panel-${tab.tabKey}`"
            >
              <component
                :is="getProfileSlotComponent(tab.slot)"
                :context="profileSlotContext"
                :profile="profile"
              />
            </div>
          </TabPane>
        </Tabs>
      </Card>
    </div>
  </Page>
</template>
