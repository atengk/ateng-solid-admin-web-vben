<script lang="ts" setup>
import type { PasswordPolicyChecklistProps } from './types';

import { computed } from 'vue';

import { CircleAlert, CircleCheckBig } from '@vben/icons';

import { evaluatePasswordPolicy, PASSWORD_MAX_LENGTH } from '#/utils';

/**
 * 全站强口令规则实时评估清单：复用 `evaluatePasswordPolicy` 展示长度、空白禁止与 4 类字符命中状态。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'PasswordPolicyChecklist' });

const props = withDefaults(defineProps<PasswordPolicyChecklistProps>(), {
  testId: 'password-policy-checklist',
});

const policy = computed(() => evaluatePasswordPolicy(props.password));

const whitespaceStatusClass = computed(() => {
  if (policy.value.hasWhitespace) {
    return 'font-medium text-destructive';
  }
  if (policy.value.noWhitespace) {
    return 'font-medium text-emerald-600 dark:text-emerald-400';
  }
  return 'text-muted-foreground';
});

const categoryChips = computed(() => [
  { hit: policy.value.hasUpper, key: 'upper', label: '大写 A-Z' },
  { hit: policy.value.hasLower, key: 'lower', label: '小写 a-z' },
  { hit: policy.value.hasDigit, key: 'digit', label: '数字 0-9' },
  { hit: policy.value.hasSpecial, key: 'special', label: '符号 !@#' },
]);
</script>

<template>
  <div
    :data-testid="props.testId"
    class="mt-1 flex flex-col gap-1.5 rounded-md border border-border bg-muted/30 px-3 py-2 text-xs"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span
        :class="
          policy.lengthOk
            ? 'font-medium text-emerald-600 dark:text-emerald-400'
            : 'text-muted-foreground'
        "
        class="inline-flex items-center gap-1.5"
      >
        <CircleCheckBig v-if="policy.lengthOk" class="size-3.5" />
        <CircleAlert v-else class="size-3.5 opacity-60" />
        <span>8~20 位</span>
        <span class="font-mono tabular-nums opacity-85">
          ({{ policy.length }}/{{ PASSWORD_MAX_LENGTH }})
        </span>
      </span>

      <span
        :class="whitespaceStatusClass"
        class="inline-flex items-center gap-1.5"
      >
        <CircleAlert v-if="policy.hasWhitespace" class="size-3.5" />
        <CircleCheckBig v-else-if="policy.noWhitespace" class="size-3.5" />
        <CircleAlert v-else class="size-3.5 opacity-60" />
        <span>
          {{ policy.hasWhitespace ? '检测到空白字符，请删除' : '不含空白字符' }}
        </span>
      </span>
    </div>

    <div class="flex items-center justify-between text-muted-foreground">
      <span>字符组合至少 3 类</span>
      <span
        :class="
          policy.categoriesOk
            ? 'font-medium text-emerald-600 dark:text-emerald-400'
            : ''
        "
        class="tabular-nums"
      >
        {{ policy.categoryCount }} / 3 类
      </span>
    </div>

    <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      <span
        v-for="chip in categoryChips"
        :key="chip.key"
        :class="
          chip.hit
            ? 'border-emerald-500/40 bg-emerald-500/12 font-medium text-emerald-700 dark:text-emerald-300'
            : 'border-border bg-background text-muted-foreground'
        "
        :data-testid="`${props.testId}-${chip.key}`"
        class="inline-flex h-6 items-center justify-center gap-1 rounded border px-1.5 text-xs"
      >
        <CircleCheckBig v-if="chip.hit" class="size-3" />
        <span>{{ chip.label }}</span>
      </span>
    </div>
  </div>
</template>
