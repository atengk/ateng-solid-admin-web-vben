<script lang="ts" setup>
import { onBeforeUnmount, ref } from 'vue';

import { Check, Copy, Download } from '@vben/icons';

import { Alert, Button } from 'antdv-next';

import { copyTextToClipboard, downloadRecoveryCodesTxt } from '../api';

/**
 * 一次性应急恢复码安全备份与确认面板：
 * 展示 8 组等宽恢复码，提供一键复制全部、下载 `.txt` 离线备份及显式确认继续门禁。
 *
 * @author Ateng
 * @since 2026-12-11
 */
defineOptions({ name: 'MfaRecoveryCodesPanel' });

const props = withDefaults(
  defineProps<{
    /** 可选账号或租户标识（写入下载文件名与备份文件头） */
    accountLabel?: string;
    /** 服务端一次性颁发的明文应急恢复码列表 */
    codes: readonly string[];
    /** 底部确认按钮文案 */
    confirmButtonText?: string;
    /** 确认按钮加载态（防止跳转或关闭期间重复点击） */
    confirmLoading?: boolean;
  }>(),
  {
    accountLabel: '',
    confirmButtonText: '我已妥善保存，进入工作台',
    confirmLoading: false,
  },
);

const emit = defineEmits<{
  /** 用户明确确认已妥善保存恢复码并继续下一步 */
  confirm: [];
}>();

const FEEDBACK_DURATION_MS = 2000;

const copyState = ref<'copied' | 'failed' | 'idle'>('idle');
const copyStatusText = ref<string>('');
const downloadHint = ref<string>('');
let copyFeedbackTimer: ReturnType<typeof setTimeout> | undefined;
let feedbackSequence = 0;

function clearFeedbackTimer(): void {
  if (copyFeedbackTimer !== undefined) {
    clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = undefined;
  }
}

function showCopyStatus(ok: boolean): void {
  clearFeedbackTimer();
  copyState.value = ok ? 'copied' : 'failed';
  feedbackSequence += 1;
  const baseText = ok ? '已复制全部恢复码' : '复制失败，请手动下载备份';
  // 交替附加不换行空格，避免屏幕阅读器重复点击时忽略相同状态文本
  copyStatusText.value =
    feedbackSequence % 2 === 0 ? `${baseText}\u00A0` : baseText;
  copyFeedbackTimer = setTimeout(() => {
    copyState.value = 'idle';
    copyStatusText.value = '';
  }, FEEDBACK_DURATION_MS);
}

async function handleCopyAll(): Promise<void> {
  const joined = props.codes.join('\n');
  const ok = await copyTextToClipboard(joined);
  showCopyStatus(ok);
}

function handleDownload(): void {
  const ok = downloadRecoveryCodesTxt(props.codes, props.accountLabel);
  downloadHint.value = ok
    ? '恢复码文本文件已开始下载'
    : '当前浏览器不支持自动下载，请点击“复制全部”保存';
}

function handleConfirm(): void {
  if (props.confirmLoading) {
    return;
  }
  emit('confirm');
}

onBeforeUnmount(() => {
  clearFeedbackTimer();
});
</script>

<template>
  <div
    class="flex flex-col gap-4 rounded-lg border border-border bg-card p-5"
    data-testid="mfa-recovery-codes-panel"
  >
    <Alert
      description="当手机认证器丢失或无法读取动态口令时，可使用以下单次恢复码应急登录。离开本页面后系统将不再显示明文。"
      show-icon
      title="请立即保存您的应急恢复码（仅展示这一次）"
      type="warning"
      variant="outlined"
    />

    <div
      class="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/50 p-3"
    >
      <div
        v-for="(code, index) in codes"
        :key="`${index}-${code}`"
        class="flex items-center gap-2 rounded border border-border/70 bg-card px-2.5 py-1.5 text-[13px] font-medium text-foreground"
      >
        <span class="tabular-nums text-[11px] text-muted-foreground">
          {{ String(index + 1).padStart(2, '0') }}.
        </span>
        <code class="font-mono tracking-wider tabular-nums select-all">
          {{ code }}
        </code>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <Button
          data-testid="mfa-recovery-copy-btn"
          html-type="button"
          variant="outlined"
          @click="handleCopyAll"
        >
          <template #icon>
            <Check v-if="copyState === 'copied'" class="size-3.5" />
            <Copy v-else class="size-3.5" />
          </template>
          {{ copyState === 'copied' ? '已复制' : '复制全部' }}
        </Button>

        <Button
          data-testid="mfa-recovery-download-btn"
          html-type="button"
          variant="outlined"
          @click="handleDownload"
        >
          <template #icon>
            <Download class="size-3.5" />
          </template>
          下载备份 (.txt)
        </Button>
      </div>

      <span
        aria-live="polite"
        class="text-xs"
        :class="
          copyState === 'failed'
            ? 'text-destructive'
            : 'text-emerald-600 dark:text-emerald-400'
        "
        role="status"
      >
        {{ copyStatusText || downloadHint }}
      </span>
    </div>

    <Button
      block
      data-testid="mfa-recovery-confirm-enter-btn"
      html-type="button"
      :loading="confirmLoading"
      size="large"
      type="primary"
      @click="handleConfirm"
    >
      {{ confirmButtonText }}
    </Button>
  </div>
</template>
