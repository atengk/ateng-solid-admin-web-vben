<script lang="ts" setup>
import type {
  JobInfoVO,
  JobTriggerAcceptedVO,
  JobTriggerRequest,
} from '../api/job-local';

import type { TenantOptionVO } from '#/api';

import { computed, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { Alert, Button, message, Select, TextArea } from 'antdv-next';

import { getTenantOptionsApi, resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';
import { useAuthStore } from '#/store';

import { getJobDetailApi, triggerJobApi } from '../api/job-local';
import {
  RESERVED_PARAM_KEYS,
  validateJsonObjectString,
} from '../job-local-helper';

/**
 * 手动触发定时任务确认弹窗（`540px`）：
 * 支持透传 JSON Object 参数，提示保留键自动剔除，并按需渲染 PARAM 租户选择器。
 *
 * @author Ateng
 * @since 2026-12-08
 */
defineOptions({ name: 'JobTriggerModal' });

const emit = defineEmits<{
  triggered: [accepted: JobTriggerAcceptedVO];
}>();

export interface JobTriggerModalData {
  job: JobInfoVO;
}

const authStore = useAuthStore();
const currentJob = ref<JobInfoVO | null>(null);
const paramsText = ref('{}');
const targetTenantId = ref<string | undefined>(undefined);
const tenantOptions = ref<TenantOptionVO[]>([]);
const tenantsLoading = ref(false);
const submitting = ref(false);
const submitError = ref('');

const showTenantSelector = computed(
  () =>
    Boolean(authStore.tenantEnabled) &&
    currentJob.value?.tenantMode === 'PARAM',
);

const tenantSelectOptions = computed(() =>
  tenantOptions.value.map((item) => ({
    label: `${item.tenantName} (${item.tenantCode})`,
    value: item.id,
  })),
);

function resetState(): void {
  currentJob.value = null;
  paramsText.value = '{}';
  targetTenantId.value = undefined;
  tenantOptions.value = [];
  tenantsLoading.value = false;
  submitting.value = false;
  submitError.value = '';
}

async function prepareModal(job?: JobInfoVO): Promise<void> {
  resetState();
  if (!job) {
    return;
  }
  currentJob.value = job;

  const tasks: Array<Promise<void>> = [
    getJobDetailApi(job.id)
      .then((detail) => {
        if (detail.defaultParams?.trim()) {
          paramsText.value = detail.defaultParams.trim();
        }
      })
      .catch(() => {
        // 默认参数读取失败时维持空白 JSON 对象兜底
      }),
  ];

  if (authStore.tenantEnabled && job.tenantMode === 'PARAM') {
    tenantsLoading.value = true;
    tasks.push(
      getTenantOptionsApi()
        .then((list) => {
          tenantOptions.value = list;
        })
        .catch(() => {
          tenantOptions.value = [];
        })
        .finally(() => {
          tenantsLoading.value = false;
        }),
    );
  }

  await Promise.all(tasks);
}

async function handleSubmit(): Promise<void> {
  const job = currentJob.value;
  if (!job || submitting.value) {
    return;
  }

  submitError.value = '';
  const validation = validateJsonObjectString(paramsText.value);
  if (!validation.valid) {
    submitError.value = validation.message ?? '参数 JSON 格式不合法';
    return;
  }

  if (showTenantSelector.value && !targetTenantId.value) {
    submitError.value = $t('extJobLocal.triggerModal.tenantRequired');
    return;
  }

  const payload: JobTriggerRequest = {
    params: validation.normalized || undefined,
    targetTenantId: showTenantSelector.value ? targetTenantId.value : undefined,
  };

  submitting.value = true;
  modalApi.setState({ submitting: true });
  try {
    const accepted = await triggerJobApi(job.id, payload);
    if (!accepted.accepted) {
      message.warning(
        $t('extJobLocal.messages.triggerRejected', { name: job.jobName }),
      );
      return;
    }
    await modalApi.close();
    emit('triggered', accepted);
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '手动触发任务失败，请稍后重试',
    );
  } finally {
    submitting.value = false;
    modalApi.setState({ submitting: false });
  }
}

const [Modal, modalApi] = useVbenModal<JobTriggerModalData>({
  class: 'w-[540px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = modalApi.getData() as JobTriggerModalData | undefined;
    void prepareModal(data?.job);
  },
  title: $t('extJobLocal.triggerModal.title'),
});
</script>

<template>
  <Modal>
    <div class="flex flex-col gap-3.5" data-testid="job-local-trigger-dialog">
      <Alert
        v-if="submitError"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="currentJob"
        class="border-border bg-muted/40 text-foreground rounded-md border px-3 py-2 text-sm"
      >
        {{ $t('extJobLocal.triggerModal.jobLabel') }}：
        <span class="font-mono font-medium">{{ currentJob.jobName }}</span>
      </div>

      <div v-if="showTenantSelector" class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">
          {{ $t('extJobLocal.triggerModal.targetTenantLabel') }}
          <span class="text-destructive">*</span>
        </label>
        <Select
          v-model:value="targetTenantId"
          allow-clear
          data-testid="job-local-trigger-tenant-select"
          :loading="tenantsLoading"
          option-filter-prop="label"
          :options="tenantSelectOptions"
          :placeholder="$t('extJobLocal.triggerModal.targetTenantPlaceholder')"
          show-search
        />
      </div>

      <div class="flex flex-col gap-1.5">
        <label class="text-foreground text-xs font-medium">
          {{ $t('extJobLocal.triggerModal.paramsLabel') }}
        </label>
        <TextArea
          v-model:value="paramsText"
          data-testid="job-local-trigger-params-input"
          :placeholder="$t('extJobLocal.triggerModal.paramsPlaceholder')"
          :rows="5"
        />
      </div>

      <Alert
        show-icon
        :title="$t('extJobLocal.triggerModal.reservedHint')"
        type="warning"
        variant="outlined"
      />
      <div class="text-muted-foreground flex flex-wrap gap-1.5 text-xs">
        <span>保留键：</span>
        <code
          v-for="key in RESERVED_PARAM_KEYS"
          :key="key"
          class="bg-muted rounded px-1.5 py-0.5 font-mono"
        >
          {{ key }}
        </code>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => modalApi.close()">
          {{ $t('extJobLocal.triggerModal.cancel') }}
        </Button>
        <Button
          data-testid="job-local-trigger-submit"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ $t('extJobLocal.triggerModal.confirm') }}
        </Button>
      </div>
    </template>
  </Modal>
</template>
