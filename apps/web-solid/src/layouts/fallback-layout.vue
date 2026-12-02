<script lang="ts" setup>
import { computed } from 'vue';
import { RouterView } from 'vue-router';

import { useAccessStore } from '@vben/stores';

import BasicLayout from '#/layouts/basic.vue';
import { useAuthStore } from '#/store';

/**
 * 异常兜底页条件布局壳：已登录且持有可用菜单时嵌入工作区布局，
 * 零菜单账号或未登录态维持全屏安全隔离展示，避免露出空导航壳。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'FallbackLayout' });

const accessStore = useAccessStore();
const authStore = useAuthStore();

const shouldEmbedLayout = computed(() =>
  Boolean(accessStore.accessToken && authStore.hasAccessibleMenus),
);
</script>

<template>
  <BasicLayout v-if="shouldEmbedLayout" />
  <RouterView v-else />
</template>
