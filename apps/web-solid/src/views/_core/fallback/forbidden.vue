<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Fallback } from '@vben/common-ui';
import { preferences } from '@vben/preferences';

import { Button } from 'antdv-next';

import { useAuthStore } from '#/store';

/**
 * 403 无权与零菜单安全隔离页：当账号无可访问业务菜单时隐藏“返回工作台”，
 * 仅提供显式“退出登录”出口彻底打破重跳死循环。
 *
 * @author Ateng
 * @since 2026-11-29
 */

defineOptions({ name: 'Fallback403Page' });

const router = useRouter();
const authStore = useAuthStore();
const logoutLoading = ref(false);

const hasAccessibleMenus = computed(() => authStore.hasAccessibleMenus);
const descriptionText = computed(() =>
  hasAccessibleMenus.value
    ? '当前页面或资源暂无访问权限，请联系管理员授权后再试。'
    : '当前账号暂未分配管理台功能菜单，您仍可前往个人中心维护资料与已授权应用，或退出登录切换其他账号。',
);

function handleBackHome() {
  void router.push(preferences.app.defaultHomePath);
}

function handleGoBack() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  handleBackHome();
}

function handleGoProfile() {
  void router.push('/profile');
}

async function handleLogout() {
  logoutLoading.value = true;
  try {
    await authStore.logout({ remote: true, router });
  } finally {
    logoutLoading.value = false;
  }
}
</script>

<template>
  <Fallback :description="descriptionText" status="403" title="暂无访问权限">
    <template #action>
      <div class="flex flex-wrap items-center justify-center gap-3">
        <template v-if="hasAccessibleMenus">
          <Button
            data-testid="forbidden-home-btn"
            type="primary"
            @click="handleBackHome"
          >
            返回工作台
          </Button>
          <Button data-testid="forbidden-back-btn" @click="handleGoBack">
            返回上一页
          </Button>
        </template>
        <template v-else>
          <Button
            data-testid="forbidden-profile-btn"
            type="primary"
            @click="handleGoProfile"
          >
            个人中心
          </Button>
          <Button
            data-testid="forbidden-logout-btn"
            :loading="logoutLoading"
            @click="handleLogout"
          >
            退出登录
          </Button>
        </template>
      </div>
    </template>
  </Fallback>
</template>
