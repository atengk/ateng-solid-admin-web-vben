<script lang="ts" setup>
import { computed } from 'vue';

import { AuthPageLayout } from '@vben/layouts';
import { preferences } from '@vben/preferences';

import { LoginSloganIllustration } from '#/components';
import { $t } from '#/locales';

const logo = computed(() => preferences.logo.source);
const logoDark = computed(() => preferences.logo.sourceDark);
</script>

<template>
  <AuthPageLayout
    app-name="Ateng Solid"
    :logo="logo"
    :logo-dark="logoDark"
    :page-description="$t('authentication.pageDesc')"
    :page-title="$t('authentication.pageTitle')"
  >
    <template #slogan>
      <LoginSloganIllustration
        class="h-72 w-[340px] max-w-[80%] animate-float"
      />
    </template>
  </AuthPageLayout>
</template>
