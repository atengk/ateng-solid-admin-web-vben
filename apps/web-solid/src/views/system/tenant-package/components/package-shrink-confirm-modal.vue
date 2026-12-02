<script lang="ts" setup>
import type { TenantPackageShrinkPreviewVO } from '#/api';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, Button, Tag } from 'antdv-next';

/**
 * 租户套餐菜单缩减影响范围二次确认弹窗：
 * 在执行破坏性跨租户 `sys_role_menu` 裁剪前明示被移除菜单标题清单与受影响关联租户清单。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'PackageShrinkConfirmModal' });

/** 缩减预览弹窗打开载荷 */
export interface PackageShrinkConfirmModalData {
  /** 确认缩减后执行的异步提交函数（返回 `true` 关闭弹窗） */
  confirmAction: () => Promise<boolean>;
  /** 后端返回的缩减影响范围预览数据 */
  preview: TenantPackageShrinkPreviewVO;
}

const MAX_COLLAPSED_TITLES = 6;

const preview = ref<null | TenantPackageShrinkPreviewVO>(null);
const confirmHandler = ref<(() => Promise<boolean>) | null>(null);
const showAllRemoved = ref(false);

const visibleRemovedTitles = computed<string[]>(() => {
  const all = preview.value?.removedMenuTitles ?? [];
  if (showAllRemoved.value || all.length <= MAX_COLLAPSED_TITLES) {
    return all;
  }
  return all.slice(0, MAX_COLLAPSED_TITLES);
});

const hiddenRemovedCount = computed<number>(() => {
  const total = preview.value?.removedMenuTitles.length ?? 0;
  return total > MAX_COLLAPSED_TITLES ? total - MAX_COLLAPSED_TITLES : 0;
});

const [Modal, modalApi] = useVbenModal<PackageShrinkConfirmModalData>({
  cancelText: '取消',
  class: 'w-[520px]',
  confirmText: '确认缩减并裁剪权限',
  destroyOnClose: true,
  onClosed: () => {
    preview.value = null;
    confirmHandler.value = null;
    showAllRemoved.value = false;
  },
  onConfirm: async () => {
    const fn = confirmHandler.value;
    if (!fn) {
      await modalApi.close();
      return;
    }
    modalApi.lock();
    try {
      await fn();
    } finally {
      modalApi.unlock();
      // 无论裁剪成功或失败均收起确认窗，失败时确保后方抽屉错提示 Alert 可见且可重试提交
      await modalApi.close();
    }
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      const data = modalApi.getData();
      preview.value = data?.preview ?? null;
      confirmHandler.value = data?.confirmAction ?? null;
      showAllRemoved.value = false;
    }
  },
  title: '套餐权限缩减影响确认',
});
</script>

<template>
  <Modal>
    <div
      v-if="preview"
      class="flex flex-col gap-3"
      data-testid="pkg-shrink-confirm-modal"
    >
      <Alert
        show-icon
        :title="`本次移除了 ${preview.removedMenuTitles.length} 项菜单，将同步裁剪 ${preview.affectedTenantCount} 个关联租户下全部角色的越界权限`"
        type="warning"
        variant="outlined"
      />

      <div class="flex flex-col gap-1.5">
        <div
          class="flex items-center justify-between text-xs font-medium text-muted-foreground"
        >
          <span>被移除的菜单与权限节点</span>
          <Button
            v-if="hiddenRemovedCount > 0"
            size="small"
            type="link"
            @click="showAllRemoved = !showAllRemoved"
          >
            {{ showAllRemoved ? '收起' : `展开其余 ${hiddenRemovedCount} 项` }}
          </Button>
        </div>
        <div
          class="flex flex-wrap gap-1.5 rounded-md border border-border bg-muted/20 p-2.5"
        >
          <Tag
            v-for="(title, index) in visibleRemovedTitles"
            :key="`${title}-${index}`"
            color="error"
          >
            {{ title }}
          </Tag>
          <Tag v-if="!showAllRemoved && hiddenRemovedCount > 0" color="default">
            +{{ hiddenRemovedCount }} 项
          </Tag>
        </div>
      </div>

      <div class="flex flex-col gap-1.5">
        <span class="text-xs font-medium text-muted-foreground">
          受影响的关联租户（共
          <span class="tabular-nums">{{ preview.affectedTenantCount }}</span>
          个）
        </span>
        <div
          class="flex max-h-[160px] flex-wrap gap-1.5 overflow-y-auto rounded-md border border-border bg-muted/20 p-2.5"
        >
          <Tag
            v-for="tenant in preview.affectedTenants"
            :key="tenant.id"
            color="warning"
          >
            {{ tenant.tenantName }}
            <span class="font-mono">({{ tenant.tenantCode }})</span>
          </Tag>
        </div>
      </div>

      <p class="m-0 text-xs text-muted-foreground">
        保存后将在事务内同步裁剪上述租户下全部角色的越界菜单权限，并立即刷新相关租户权限缓存，确认继续保存？
      </p>
    </div>
  </Modal>
</template>
