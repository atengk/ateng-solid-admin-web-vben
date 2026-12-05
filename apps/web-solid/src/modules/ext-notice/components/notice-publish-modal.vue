<script lang="ts" setup>
import type { ExtNoticeVO } from '../api/notice';

import { ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import {
  Alert,
  DatePicker,
  message,
  RadioButton,
  RadioGroup,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import { publishExtNoticeApi } from '../api/notice';
import { isFutureScheduleTime } from '../notice-helper';

/**
 * 草稿发布弹窗（`480px`）：支持立即发布或指定未来时刻定时发布。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticePublishModal' });

const emit = defineEmits<{
  published: [];
}>();

export interface NoticePublishModalData {
  notice: ExtNoticeVO;
}

const currentNotice = ref<ExtNoticeVO | null>(null);
const publishMode = ref<'IMMEDIATE' | 'SCHEDULE'>('IMMEDIATE');
const publishTime = ref('');
const submitError = ref('');

function resetState(): void {
  currentNotice.value = null;
  publishMode.value = 'IMMEDIATE';
  publishTime.value = '';
  submitError.value = '';
}

const [Modal, modalApi] = useVbenModal<NoticePublishModalData>({
  cancelText: '取消',
  class: 'w-[480px]',
  confirmText: $t('extNotice.publishModal.confirmImmediate'),
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    resetState();
    const data = modalApi.getData() as NoticePublishModalData | undefined;
    currentNotice.value = data?.notice ?? null;
    modalApi.setState({
      confirmLoading: false,
      confirmText: $t('extNotice.publishModal.confirmImmediate'),
    });
  },
  title: $t('extNotice.publishModal.title'),
});

function handleModeChange(nextMode: 'IMMEDIATE' | 'SCHEDULE'): void {
  publishMode.value = nextMode;
  submitError.value = '';
  if (nextMode === 'IMMEDIATE') {
    publishTime.value = '';
  }
  modalApi.setState({
    confirmText:
      nextMode === 'SCHEDULE'
        ? $t('extNotice.publishModal.confirmSchedule')
        : $t('extNotice.publishModal.confirmImmediate'),
  });
}

async function handleConfirm(): Promise<void> {
  const target = currentNotice.value;
  if (!target) {
    return;
  }
  submitError.value = '';
  if (
    publishMode.value === 'SCHEDULE' &&
    (!publishTime.value.trim() || !isFutureScheduleTime(publishTime.value))
  ) {
    submitError.value = '请选择严格晚于当前时间的定时发布时刻';
    return;
  }

  modalApi.setState({ confirmLoading: true });
  try {
    await publishExtNoticeApi(
      target.id,
      publishMode.value === 'SCHEDULE'
        ? { publishTime: publishTime.value.trim() }
        : undefined,
    );
    message.success(
      publishMode.value === 'SCHEDULE'
        ? `已将【${target.title}】提交定时发布`
        : `已立即发布通知【${target.title}】`,
    );
    await modalApi.close();
    emit('published');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '发布通知失败，请稍后重试',
    );
  } finally {
    modalApi.setState({ confirmLoading: false });
  }
}
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-4" data-testid="notice-publish-body">
      <Alert
        v-if="submitError"
        data-testid="notice-publish-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="currentNotice"
        class="border-border bg-muted/40 text-foreground rounded-md border px-3 py-2 text-sm"
      >
        目标通知：<span class="font-medium">{{ currentNotice.title }}</span>
      </div>

      <div class="flex flex-col gap-2">
        <span class="text-muted-foreground text-xs font-medium">发布方式</span>
        <RadioGroup
          button-style="solid"
          data-testid="notice-publish-mode"
          :value="publishMode"
          @update:value="
            (val) => handleModeChange(val as 'IMMEDIATE' | 'SCHEDULE')
          "
        >
          <RadioButton value="IMMEDIATE">
            {{ $t('extNotice.publishModal.immediate') }}
          </RadioButton>
          <RadioButton value="SCHEDULE">
            {{ $t('extNotice.publishModal.schedule') }}
          </RadioButton>
        </RadioGroup>
      </div>

      <div v-if="publishMode === 'SCHEDULE'" class="flex flex-col gap-2">
        <span class="text-muted-foreground text-xs font-medium">
          计划发布时间
        </span>
        <DatePicker
          v-model:value="publishTime"
          class="w-full"
          data-testid="notice-publish-time"
          format="YYYY-MM-DD HH:mm:ss"
          placeholder="请选择晚于当前时间的时刻"
          show-time
          value-format="YYYY-MM-DD HH:mm:ss"
        />
      </div>
    </div>
  </Modal>
</template>
