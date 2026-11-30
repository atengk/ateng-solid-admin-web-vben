<script lang="ts" setup>
import type { UserRowProtectionState } from '../user-helper';

import type { UserVO } from '#/api';

import { computed } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import { Button, Tooltip } from 'antdv-next';

import { RESET_PWD_SUPER_FORBIDDEN_TIP } from '../user-helper';

/**
 * 用户表格行操作列组件：
 * 接收父级统一计算的内置超管及当前用户保护状态摘要，按权限码控制编辑、重置密码与删除动作。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'UserRowActions' });

const props = defineProps<{
  /** 当前行保护判定状态 */
  protection: UserRowProtectionState;
  /** 当前列表行用户实体 */
  row: UserVO;
}>();

const emit = defineEmits<{
  /** 触发单个用户删除确认事件 */
  delete: [row: UserVO];
  /** 触发编辑用户抽屉事件 */
  edit: [row: UserVO];
  /** 触发重置密码弹窗事件 */
  resetPassword: [row: UserVO];
}>();

const { hasAccessByCodes } = useAccess();
const canUpdateUser = computed(() => hasAccessByCodes(['system:user:update']));
const canDeleteUser = computed(() => hasAccessByCodes(['system:user:delete']));
</script>

<template>
  <div class="inline-flex items-center justify-center gap-1">
    <Tooltip
      :title="
        props.protection.canEdit
          ? undefined
          : props.protection.editDisableReason
      "
    >
      <Button
        v-if="canUpdateUser"
        :data-testid="`user-edit-btn-${props.row.id}`"
        :disabled="!props.protection.canEdit"
        size="small"
        type="link"
        @click="emit('edit', props.row)"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:edit" />
        </template>
        编辑
      </Button>
    </Tooltip>

    <Tooltip
      :title="
        props.protection.canResetPassword
          ? undefined
          : RESET_PWD_SUPER_FORBIDDEN_TIP
      "
    >
      <Button
        v-if="canUpdateUser"
        :data-testid="`user-reset-pwd-btn-${props.row.id}`"
        :disabled="!props.protection.canResetPassword"
        size="small"
        type="link"
        @click="emit('resetPassword', props.row)"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:key" />
        </template>
        重置密码
      </Button>
    </Tooltip>

    <Tooltip
      :title="
        props.protection.mutableStatusOrDelete
          ? undefined
          : props.protection.disableReason
      "
    >
      <Button
        v-if="canDeleteUser"
        danger
        :data-testid="`user-delete-btn-${props.row.id}`"
        :disabled="!props.protection.mutableStatusOrDelete"
        size="small"
        type="link"
        @click="emit('delete', props.row)"
      >
        <template #icon>
          <IconifyIcon class="size-3.5" icon="ep:delete" />
        </template>
        删除
      </Button>
    </Tooltip>
  </div>
</template>
