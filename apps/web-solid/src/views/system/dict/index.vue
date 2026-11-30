<script lang="ts" setup>
import type { DictTypeVO } from '#/api';

import { computed, ref } from 'vue';

import { ColPage, Page } from '@vben/common-ui';

import { useMediaQuery } from '@vueuse/core';

import { useAuthSessionStore, useTenantStore } from '#/store';

import DictDataPanel from './components/dict-data-panel.vue';
import DictTypePanel from './components/dict-type-panel.vue';
import { isPlatformDictAccessible } from './dict-helper';

/**
 * 动态数据字典双面板管理视图（`/system/dict`，平台专属 `platformOnly = true`）：
 * 桌面宽屏（`>= 1120px`）采用 `ColPage` 左类型右数据双栏分栏联动，窄屏（`< 1120px`）自动切为上下堆叠滚动布局。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'SysDict' });

const authSessionStore = useAuthSessionStore();
const tenantStore = useTenantStore();
const isStackedLayout = useMediaQuery('(max-width: 1119px)');

const isPlatformAccessible = computed(() =>
  isPlatformDictAccessible(
    authSessionStore.tenantEnabled,
    tenantStore.activeTenantId,
  ),
);

const selectedType = ref<DictTypeVO | null>(null);
</script>

<template>
  <ColPage
    v-if="!isStackedLayout"
    auto-content-height
    data-testid="sys-dict-page"
    :left-max-width="58"
    :left-min-width="32"
    :left-width="46"
    resizable
    :right-width="54"
    split-line
  >
    <template #left>
      <DictTypePanel
        v-model:selected-type="selectedType"
        :platform-accessible="isPlatformAccessible"
      />
    </template>

    <DictDataPanel
      :platform-accessible="isPlatformAccessible"
      :selected-type="selectedType"
    />
  </ColPage>

  <Page v-else data-testid="sys-dict-page">
    <div class="flex flex-col gap-4" data-testid="sys-dict-stacked">
      <DictTypePanel
        v-model:selected-type="selectedType"
        :platform-accessible="isPlatformAccessible"
      />
      <DictDataPanel
        :platform-accessible="isPlatformAccessible"
        :selected-type="selectedType"
      />
    </div>
  </Page>
</template>
