<script lang="ts" setup>
import type { MenuProps } from 'antdv-next';

import type { SolidSlotContext } from '#/extensions';

import { computed, h, onMounted } from 'vue';
import { useRouter } from 'vue-router';

import { Check, ChevronDown, IconifyIcon } from '@vben/icons';

import { Dropdown } from 'antdv-next';

import { normalizeLocaleCode } from '#/locales';

import { useI18nRuntime } from '../composables/use-i18n-runtime';
import { translateI18n } from '../i18n-helper';

/**
 * 认证页右上角 `#toolbar`（`'login-header-right'`）与主框架顶栏（`'header-right'`）共用语言切换器插槽：
 * 仅在后端声明启用 `i18n` 扩展后由宿主按需挂载，触发 5 步原地无刷新热切换与第三语种平滑回退。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nLocaleSwitcherSlot' });

const props = defineProps<{
  /** 当前工作租户主键（由 `header-right` 宿主可选透传） */
  activeTenantId?: string;
  /** 由核心插槽宿主透传的只读能力上下文 */
  context?: SolidSlotContext;
}>();

const router = useRouter();
const {
  bootstrapI18nRuntime,
  currentLocale,
  enabledLanguages,
  switching,
  switchLocale,
} = useI18nRuntime();

const displayOptions = computed(() => {
  if (enabledLanguages.value.length > 0) {
    return enabledLanguages.value;
  }
  return [
    {
      displayName: currentLocale.value === 'en-US' ? 'English' : '简体中文',
      englishName:
        currentLocale.value === 'en-US'
          ? 'English (US)'
          : 'Chinese (Simplified)',
      id: 'fallback-default',
      isDefault: true,
      localeCode: currentLocale.value,
      sort: 1,
      status: 0 as const,
    },
  ];
});

const activeLanguageLabel = computed<string>(() => {
  const matched = displayOptions.value.find(
    (item) => normalizeLocaleCode(item.localeCode) === currentLocale.value,
  );
  return matched?.displayName || currentLocale.value;
});

const switcherTooltip = computed<string>(() =>
  translateI18n('ui.i18n.switcher.tooltip', '切换语言'),
);

async function handleSelectLocale(localeCode: string): Promise<void> {
  if (!localeCode.trim()) {
    return;
  }
  await switchLocale(localeCode, router);
}

const dropdownMenu = computed<MenuProps>(() => ({
  items: displayOptions.value.map((lang) => {
    const isActive =
      normalizeLocaleCode(lang.localeCode) === currentLocale.value;
    return {
      'data-testid': `i18n-locale-option-${lang.localeCode}`,
      disabled: switching.value,
      key: lang.localeCode,
      label: h(
        'span',
        {
          class: 'flex min-w-[168px] items-center justify-between gap-3',
          lang: lang.localeCode,
        },
        [
          h('span', { class: 'flex min-w-0 items-center gap-2' }, [
            h(
              'span',
              {
                class: isActive
                  ? 'truncate text-[13px] font-semibold text-primary'
                  : 'truncate text-[13px] text-foreground',
              },
              lang.displayName,
            ),
            h(
              'span',
              {
                class:
                  'font-mono text-[11px] text-muted-foreground tabular-nums',
              },
              lang.localeCode,
            ),
          ]),
          isActive
            ? h(Check, { class: 'size-3.5 shrink-0 text-primary' })
            : null,
        ],
      ),
    };
  }),
  onClick: ({ key }) => {
    const nextCode = String(key ?? '').trim();
    if (nextCode) {
      void handleSelectLocale(nextCode);
    }
  },
  selectedKeys: [currentLocale.value],
}));

onMounted(() => {
  const metadata = props.context?.loginExtensionMetadata?.i18n;
  void bootstrapI18nRuntime(metadata);
});
</script>

<template>
  <Dropdown
    :disabled="switching"
    :menu="dropdownMenu"
    placement="bottomRight"
    :trigger="['click']"
  >
    <button
      :aria-label="`${switcherTooltip}（当前：${activeLanguageLabel}）`"
      class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-transparent bg-transparent px-2 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
      data-testid="i18n-locale-switcher"
      :disabled="switching"
      :title="switcherTooltip"
      type="button"
    >
      <IconifyIcon aria-hidden="true" class="size-4" icon="lucide:languages" />
      <span class="hidden max-w-24 truncate sm:inline" :lang="currentLocale">
        {{ activeLanguageLabel }}
      </span>
      <ChevronDown aria-hidden="true" class="size-3.5 text-muted-foreground" />
    </button>
  </Dropdown>
</template>
