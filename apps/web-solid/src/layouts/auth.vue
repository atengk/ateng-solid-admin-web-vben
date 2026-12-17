<script lang="ts" setup>
import { computed } from 'vue';

import {
  AuthenticationColorToggle,
  AuthenticationLayoutToggle,
  AuthPageLayout,
  ThemeToggle,
} from '@vben/layouts';
import { preferences } from '@vben/preferences';

import { LoginSloganIllustration } from '#/components';
import { SolidSlotOutlet } from '#/extensions';
import { $t } from '#/locales';

import { version as packageVersion } from '../../package.json';

const logo = computed(() => preferences.logo.source);
const logoDark = computed(() => preferences.logo.sourceDark);
const copyright = computed(() => preferences.copyright);

const rawEnvVersion: unknown = import.meta.env.VITE_APP_VERSION;
const fallbackVersion =
  typeof packageVersion === 'string' && packageVersion.trim()
    ? packageVersion.trim()
    : '1.1.0';
const rawVersion =
  typeof rawEnvVersion === 'string' && rawEnvVersion.trim()
    ? rawEnvVersion.trim()
    : fallbackVersion;
const appVersion = rawVersion.startsWith('v') ? rawVersion : `v${rawVersion}`;
</script>

<template>
  <AuthPageLayout
    app-name="Ateng Solid"
    :logo="logo"
    :logo-dark="logoDark"
    :page-description="$t('authentication.pageDesc')"
    :page-title="$t('authentication.pageTitle')"
  >
    <template #toolbar>
      <div
        class="flex-center bg-accent absolute top-4 right-2 z-10 gap-1 rounded-3xl px-3 py-1"
        data-testid="auth-toolbar"
      >
        <div class="hidden md:flex">
          <AuthenticationColorToggle />
          <AuthenticationLayoutToggle />
        </div>
        <SolidSlotOutlet target="login-header-right" />
        <ThemeToggle v-if="preferences.widget.themeToggle" />
      </div>
    </template>
    <template #slogan>
      <LoginSloganIllustration
        class="h-72 w-[340px] max-w-[80%] animate-float"
      />
    </template>
    <template #copyright>
      <div
        data-testid="auth-footer"
        class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground"
      >
        <span data-testid="auth-footer-version" class="font-mono">
          {{ appVersion }}
        </span>
        <template v-if="copyright.enable">
          <span aria-hidden="true">·</span>
          <a
            v-if="copyright.icp"
            :href="copyright.icpLink || undefined"
            class="transition-colors hover:text-foreground"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ copyright.icp }}
          </a>
          <span>Copyright © {{ copyright.date }}</span>
          <template v-if="copyright.companyName">
            <a
              v-if="copyright.companySiteLink"
              :href="copyright.companySiteLink"
              class="transition-colors hover:text-foreground"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ copyright.companyName }}
            </a>
            <span v-else>{{ copyright.companyName }}</span>
          </template>
        </template>
      </div>
    </template>
  </AuthPageLayout>
</template>
