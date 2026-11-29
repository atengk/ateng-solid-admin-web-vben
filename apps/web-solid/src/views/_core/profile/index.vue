<script setup lang="ts">
import type { PersonalProfileVO, SelectOption } from '#/api';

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

import { Alert, Button, Card, TabPane, Tabs } from 'antdv-next';

import { getPersonalProfileApi, resolveContextualErrorMessage } from '#/api';
import { useAuthStore } from '#/store';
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

type ProfileTabKey = 'basic' | 'password';

const SKELETON_DELAY_MS = 120;

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const overviewCardRef = ref<InstanceType<typeof ProfileOverviewCard>>();
const basicFormRef = ref<InstanceType<typeof ProfileBaseSetting>>();
const passwordFormRef = ref<InstanceType<typeof ProfilePasswordSetting>>();

const profile = ref<null | PersonalProfileVO>(null);
const genderOptions = ref<SelectOption<string>[]>([...DEFAULT_GENDER_OPTIONS]);
const loading = ref(false);
const initialLoadDone = ref(false);
const showSkeleton = ref(false);
const profileError = ref('');
const activeTab = ref<ProfileTabKey>('basic');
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

function resolveTabFromQuery(rawTab: unknown): ProfileTabKey {
  const candidate = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  return candidate === 'password' ? 'password' : 'basic';
}

watch(
  () => route.query?.tab,
  (rawTab) => {
    if (tabWatcherInitialized && route.name !== 'Profile') {
      return;
    }
    const nextTab = resolveTabFromQuery(rawTab);
    if (tabWatcherInitialized && nextTab !== activeTab.value) {
      clearTransientErrors();
    }
    activeTab.value = nextTab;
    tabWatcherInitialized = true;
  },
  { immediate: true },
);

function handleTabChange(nextKey: number | string): void {
  const normalized: ProfileTabKey =
    nextKey === 'password' ? 'password' : 'basic';
  clearTransientErrors();
  const currentQueryTab = resolveTabFromQuery(route.query?.tab);
  if (normalized === currentQueryTab) {
    return;
  }
  const nextQuery = { ...route.query };
  if (normalized === 'password') {
    nextQuery.tab = 'password';
  } else {
    delete nextQuery.tab;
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
        </Tabs>
      </Card>
    </div>
  </Page>
</template>
