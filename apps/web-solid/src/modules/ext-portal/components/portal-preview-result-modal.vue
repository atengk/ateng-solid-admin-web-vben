<script lang="ts" setup>
import type { PortalPreviewTokenVO } from '../api/portal';

import { ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  message,
  Modal,
  Tag,
} from 'antdv-next';

/**
 * VBen 门户 10 分钟只读草稿预览令牌（`ptk_`）展示与一键复制弹窗。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalPreviewResultModal' });

const props = defineProps<{
  open: boolean;
  result?: null | PortalPreviewTokenVO;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const copiedKey = ref<'' | 'path' | 'token'>('');

async function copyText(
  text: string,
  kind: 'path' | 'token',
  label: string,
): Promise<void> {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard?.writeText(text);
    copiedKey.value = kind;
    message.success(`已复制${label}`);
  } catch {
    message.warning('当前浏览器不支持自动复制，请手动选择复制');
  }
}

function handleClose(): void {
  copiedKey.value = '';
  emit('update:open', false);
}
</script>

<template>
  <Modal
    :footer="null"
    :open="props.open"
    title="门户草稿只读预览令牌"
    :width="560"
    @cancel="handleClose"
  >
    <div
      v-if="props.result"
      class="flex flex-col gap-3"
      data-testid="portal-preview-result-modal"
    >
      <Alert
        show-icon
        title="令牌有效期 10 分钟，期间允许重复刷新只读预览，不会修改已发布线上版本。"
        type="info"
        variant="outlined"
      />

      <Descriptions bordered :column="1" size="small">
        <DescriptionsItem label="预览目标">
          <Tag color="blue">
            {{ props.result.targetType === 'HOME' ? '官网首页' : '单篇内容' }}
          </Tag>
        </DescriptionsItem>
        <DescriptionsItem label="过期时间">
          <span class="font-mono text-xs">
            {{ props.result.expireAt || '10 分钟内有效' }}
          </span>
        </DescriptionsItem>
        <DescriptionsItem label="预览令牌 (ptk_)">
          <div class="flex items-center justify-between gap-2">
            <code
              class="text-foreground break-all font-mono text-xs"
              data-testid="portal-preview-token-value"
            >
              {{ props.result.previewToken }}
            </code>
            <Button
              data-testid="portal-preview-copy-token"
              html-type="button"
              size="small"
              type="link"
              @click="
                copyText(props.result.previewToken, 'token', '草稿预览令牌')
              "
            >
              <template #icon>
                <IconifyIcon
                  class="size-3.5"
                  :icon="copiedKey === 'token' ? 'lucide:check' : 'lucide:copy'"
                />
              </template>
              {{ copiedKey === 'token' ? '已复制' : '复制' }}
            </Button>
          </div>
        </DescriptionsItem>
        <DescriptionsItem label="推荐预览路径">
          <div class="flex items-center justify-between gap-2">
            <code
              class="text-foreground break-all font-mono text-xs"
              data-testid="portal-preview-path-value"
            >
              {{ props.result.suggestedPath }}
            </code>
            <Button
              data-testid="portal-preview-copy-path"
              html-type="button"
              size="small"
              type="link"
              @click="
                copyText(props.result.suggestedPath, 'path', '推荐预览路径')
              "
            >
              <template #icon>
                <IconifyIcon
                  class="size-3.5"
                  :icon="copiedKey === 'path' ? 'lucide:check' : 'lucide:copy'"
                />
              </template>
              {{ copiedKey === 'path' ? '已复制' : '复制' }}
            </Button>
          </div>
        </DescriptionsItem>
      </Descriptions>

      <div aria-live="polite" class="sr-only" role="status">
        {{ copiedKey ? '已复制到剪贴板' : '' }}
      </div>

      <div class="flex justify-end">
        <Button html-type="button" type="primary" @click="handleClose">
          完成
        </Button>
      </div>
    </div>
  </Modal>
</template>
