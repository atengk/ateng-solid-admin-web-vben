<script lang="ts" setup>
import { useRouter } from 'vue-router';

import { Fallback } from '@vben/common-ui';
import { preferences } from '@vben/preferences';

import { Button } from 'antdv-next';

/**
 * 404 页面不存在兜底视图：已登录且有菜单时嵌入主工作区布局，提供返回工作台与返回上一页出口。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'Fallback404Page' });

const router = useRouter();

function handleBackHome() {
  void router.replace(preferences.app.defaultHomePath);
}

function handleGoBack() {
  if (window.history.length > 1) {
    router.back();
    return;
  }
  handleBackHome();
}
</script>

<template>
  <Fallback
    description="访问的地址不存在或当前页面暂未开放，请返回工作台或返回上一页。"
    status="404"
    title="404 · 页面不存在"
  >
    <template #action>
      <div class="flex flex-wrap items-center justify-center gap-3">
        <Button
          data-testid="notfound-home-btn"
          type="primary"
          @click="handleBackHome"
        >
          返回工作台
        </Button>
        <Button data-testid="notfound-back-btn" @click="handleGoBack">
          返回上一页
        </Button>
      </div>
    </template>
  </Fallback>
</template>
