<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';
import { $t } from '@vben/locales';

import { Button } from 'antdv-next';

/**
 * 顶栏右侧 API 文档快速入口（仅在平台超管可见时挂载）。
 *
 * @author Ateng
 * @since 2026-12-06
 */

defineOptions({
  name: 'OpenApiHeaderSlot',
});

const router = useRouter();
const tooltip = computed(() => $t('extOpenapi.slot.tooltip'));

async function handleOpenDocs() {
  await router.push('/ext/openapi');
}
</script>

<template>
  <div class="inline-flex items-center">
    <Button
      :aria-label="tooltip"
      class="flex h-8 w-8 items-center justify-center rounded-md p-0"
      data-testid="openapi-header-trigger"
      :title="tooltip"
      type="text"
      @click="handleOpenDocs"
    >
      <IconifyIcon class="size-4" icon="ep:document" />
    </Button>
  </div>
</template>
