<script setup lang="ts">
import type { BasicOption } from '@vben/types';

import type { VbenFormSchema } from '#/adapter/form';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { ProfileBaseSetting } from '@vben/common-ui';

import { getAuthInfoApi } from '#/api';

const profileBaseSettingRef = ref();

const MOCK_ROLES_OPTIONS: BasicOption[] = [
  {
    label: '管理员',
    value: 'super',
  },
  {
    label: '用户',
    value: 'user',
  },
  {
    label: '测试',
    value: 'test',
  },
];

const formSchema = computed((): VbenFormSchema[] => {
  return [
    {
      fieldName: 'realName',
      component: 'Input',
      label: '姓名',
    },
    {
      fieldName: 'username',
      component: 'Input',
      label: '用户名',
    },
    {
      fieldName: 'roles',
      component: 'Select',
      componentProps: {
        mode: 'tags',
        options: MOCK_ROLES_OPTIONS,
      },
      label: '角色',
    },
    {
      fieldName: 'introduction',
      component: 'Textarea',
      label: '个人简介',
    },
  ];
});

let isUnmounted = false;

onBeforeUnmount(() => {
  isUnmounted = true;
});

onMounted(async () => {
  try {
    const data = await getAuthInfoApi();
    if (!isUnmounted) {
      profileBaseSettingRef.value?.getFormApi()?.setValues(data);
    }
  } catch {
    // 会话失效或网络异常由全局请求拦截器统一提示
  }
});
</script>
<template>
  <ProfileBaseSetting ref="profileBaseSettingRef" :form-schema="formSchema" />
</template>
