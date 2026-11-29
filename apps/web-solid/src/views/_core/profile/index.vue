<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { Profile } from '@vben/common-ui';
import { useUserStore } from '@vben/stores';

import ProfileBase from './base-setting.vue';
import ProfileNotificationSetting from './notification-setting.vue';
import ProfilePasswordSetting from './password-setting.vue';
import ProfileSecuritySetting from './security-setting.vue';

const VALID_TABS = new Set(['basic', 'notice', 'password', 'security']);

const route = useRoute();
const userStore = useUserStore();

function resolveInitialTab(rawTab: unknown): string {
  const candidate = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  return typeof candidate === 'string' && VALID_TABS.has(candidate)
    ? candidate
    : 'basic';
}

const tabsValue = ref<string>(resolveInitialTab(route.query?.tab));

watch(
  () => route.query?.tab,
  (nextTab) => {
    const resolved = resolveInitialTab(nextTab);
    if (resolved !== tabsValue.value) {
      tabsValue.value = resolved;
    }
  },
);

const tabs = ref([
  {
    label: '基本设置',
    value: 'basic',
  },
  {
    label: '安全设置',
    value: 'security',
  },
  {
    label: '修改密码',
    value: 'password',
  },
  {
    label: '新消息提醒',
    value: 'notice',
  },
]);
</script>
<template>
  <Profile
    v-model:model-value="tabsValue"
    title="个人中心"
    :user-info="userStore.userInfo"
    :tabs="tabs"
  >
    <template #content>
      <ProfileBase v-if="tabsValue === 'basic'" />
      <ProfileSecuritySetting v-if="tabsValue === 'security'" />
      <ProfilePasswordSetting v-if="tabsValue === 'password'" />
      <ProfileNotificationSetting v-if="tabsValue === 'notice'" />
    </template>
  </Profile>
</template>
