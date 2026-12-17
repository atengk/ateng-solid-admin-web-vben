<script lang="ts" setup>
import type { SolidSlotTarget } from './types';

import { computed } from 'vue';

import { useResolvedExtensionSlots } from './use-extension-slots';

/**
 * 轻量异步扩展插槽宿主组件（仅用于 `login-extra`、`login-header-right`、`header-right` 与 `oper-log-detail` 核心壳位）。
 * `login-tab`、`login-challenge` 与 `profile-tab` 由各自宿主视图内联容器渲染，以保持原生表单控制、MFA 挑战独占视图与 ARIA Tablist 语义。
 * 当后端未启用匹配扩展时完全不渲染容器节点与异步组件，实现零视觉与请求残留。
 *
 * @author Ateng
 * @since 2026-12-03
 */
defineOptions({ name: 'SolidSlotOutlet' });

const props = defineProps<{
  /**
   * 由核心宿主透传给扩展组件的只读上下文附带属性
   */
  slotProps?: Record<string, unknown>;
  /**
   * 挂载目标壳位标识（`login-tab`、`login-challenge` 与 `profile-tab` 由各自宿主视图内联渲染）
   */
  target: Exclude<
    SolidSlotTarget,
    'login-challenge' | 'login-tab' | 'profile-tab'
  >;
}>();

const OUTLET_STYLE_MAP: Record<
  Exclude<SolidSlotTarget, 'login-challenge' | 'login-tab' | 'profile-tab'>,
  string
> = {
  'header-right': 'flex shrink-0 items-center gap-2',
  'login-extra': 'mt-4 flex flex-col gap-3',
  'login-header-right': 'inline-flex shrink-0 items-center gap-1.5',
  'oper-log-detail': 'flex flex-col gap-3',
};

const OUTLET_TESTID_MAP: Record<
  Exclude<SolidSlotTarget, 'login-challenge' | 'login-tab' | 'profile-tab'>,
  string
> = {
  'header-right': 'extension-slot-header-right',
  'login-extra': 'extension-slot-login-extra',
  'login-header-right': 'extension-slot-login-header-right',
  'oper-log-detail': 'extension-slot-oper-log-detail',
};

const { getSlotComponent, resolvedSlots, slotContext } =
  useResolvedExtensionSlots(() => props.target);

const outletClass = computed<string>(() => OUTLET_STYLE_MAP[props.target]);
const outletTestId = computed<string>(() => OUTLET_TESTID_MAP[props.target]);
</script>

<template>
  <div
    v-if="resolvedSlots.length > 0"
    :class="outletClass"
    :data-testid="outletTestId"
  >
    <component
      :is="getSlotComponent(slot)"
      v-for="slot in resolvedSlots"
      :key="`${slot.moduleId}:${slot.target}:${slot.key}`"
      v-bind="slotProps"
      :context="slotContext"
    />
  </div>
</template>
