<script lang="ts" setup>
import type {
  OpenAppVO,
  OpenWebhookCreateRequest,
  OpenWebhookEventDefinition,
  OpenWebhookSecretCreatedVO,
  OpenWebhookUpdateRequest,
  OpenWebhookVO,
} from '../api/open-platform';
import type { CustomHeaderRow } from '../open-platform-helper';

import { computed, reactive, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Checkbox,
  CheckboxGroup,
  Input,
  InputNumber,
  message,
  Select,
  Skeleton,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createOpenWebhookApi,
  getOpenWebhookDetailApi,
  updateOpenWebhookApi,
} from '../api/open-platform';
import {
  DEFAULT_WEBHOOK_MAX_RETRIES,
  DEFAULT_WEBHOOK_TIMEOUT_MS,
  formatJsonPretty,
  groupEventsByCategory,
  MAX_CUSTOM_HEADER_COUNT,
  MAX_WEBHOOK_TIMEOUT_MS,
  MIN_WEBHOOK_TIMEOUT_MS,
  toCustomHeaderRows,
  validateCustomHeaderEntries,
} from '../open-platform-helper';

/**
 * 出站 Webhook 订阅端点新建与编辑抽屉（660px）：
 * 支持可选弱关联开放应用（留空为独立订阅）、多选服务端事件目录并即时预览示例载荷、
 * 自定义非保留 HTTP 请求头键值编辑，以及读取超时与最大重试配置。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface OpenWebhookFormDrawerData {
  mode: 'create' | 'edit';
  webhookId?: string;
}

defineOptions({ name: 'OpenWebhookFormDrawer' });

const props = defineProps<{
  /** 当前租户开放应用候选清单 */
  appOptions: readonly OpenAppVO[];
  /** 服务端注册的可订阅事件目录 */
  eventTypes: readonly OpenWebhookEventDefinition[];
  /** 事件目录加载状态 */
  eventTypesLoading?: boolean;
}>();

const emit = defineEmits<{
  created: [secret: OpenWebhookSecretCreatedVO];
  saved: [];
}>();

interface OpenWebhookFormState {
  appId: string | undefined;
  customHeaderRows: CustomHeaderRow[];
  maxRetries: number;
  remark: string;
  subscribedEvents: string[];
  targetUrl: string;
  timeoutMs: number;
  webhookName: string;
}

function createInitialFormState(): OpenWebhookFormState {
  return {
    appId: undefined,
    customHeaderRows: [],
    maxRetries: DEFAULT_WEBHOOK_MAX_RETRIES,
    remark: '',
    subscribedEvents: [],
    targetUrl: '',
    timeoutMs: DEFAULT_WEBHOOK_TIMEOUT_MS,
    webhookName: '',
  };
}

const formState = reactive<OpenWebhookFormState>(createInitialFormState());
const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<null | OpenWebhookVO>(null);
const previewEventType = ref('');
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
let openSeq = 0;

const groupedEvents = computed(() => groupEventsByCategory(props.eventTypes));

const appSelectOptions = computed(() =>
  props.appOptions.map((app) => ({
    label: `${app.appName} (${app.appKey})`,
    value: app.id,
  })),
);

const previewEventSelectOptions = computed(() =>
  props.eventTypes.map((evt) => ({
    label: evt.eventType,
    value: evt.eventType,
  })),
);

const previewEventDefinition = computed<OpenWebhookEventDefinition | undefined>(
  () => {
    if (props.eventTypes.length === 0) {
      return undefined;
    }
    const target =
      previewEventType.value ||
      formState.subscribedEvents[0] ||
      props.eventTypes[0]?.eventType ||
      '';
    return (
      props.eventTypes.find((item) => item.eventType === target) ??
      props.eventTypes[0]
    );
  },
);

function syncPreviewEvent(preferred?: string): void {
  if (
    preferred &&
    props.eventTypes.some((item) => item.eventType === preferred)
  ) {
    previewEventType.value = preferred;
    return;
  }
  const firstSelected = formState.subscribedEvents[0];
  if (firstSelected) {
    previewEventType.value = firstSelected;
    return;
  }
  previewEventType.value = props.eventTypes[0]?.eventType ?? '';
}

function addCustomHeaderRow(): void {
  if (formState.customHeaderRows.length >= MAX_CUSTOM_HEADER_COUNT) {
    message.warning(`最多支持配置 ${MAX_CUSTOM_HEADER_COUNT} 个自定义请求头`);
    return;
  }
  formState.customHeaderRows.push({ key: '', value: '' });
}

function removeCustomHeaderRow(index: number): void {
  formState.customHeaderRows.splice(index, 1);
}

function resetState(): void {
  openSeq += 1;
  Object.assign(formState, createInitialFormState());
  mode.value = 'create';
  editingId.value = '';
  loadedDetail.value = null;
  previewEventType.value = '';
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
}

async function prepareDrawer(data?: OpenWebhookFormDrawerData): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.webhookId?.trim() ?? '';

  drawerApi.setState({
    title: targetMode === 'create' ? '新建 Webhook 订阅' : '编辑 Webhook 订阅',
  });

  if (targetMode === 'create') {
    const firstEvent = props.eventTypes[0]?.eventType;
    if (firstEvent) {
      formState.subscribedEvents = [firstEvent];
    }
    syncPreviewEvent();
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少 Webhook 订阅主键，无法加载详情';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getOpenWebhookDetailApi(editingId.value);
    if (currentSeq !== openSeq) {
      return;
    }
    loadedDetail.value = detail;
    formState.webhookName = detail.webhookName ?? '';
    formState.appId = detail.appId || undefined;
    formState.targetUrl = detail.targetUrl ?? '';
    formState.subscribedEvents = [...(detail.subscribedEvents ?? [])];
    formState.customHeaderRows = toCustomHeaderRows(detail.customHeaders);
    formState.timeoutMs = detail.timeoutMs || DEFAULT_WEBHOOK_TIMEOUT_MS;
    formState.maxRetries = detail.maxRetries ?? DEFAULT_WEBHOOK_MAX_RETRIES;
    formState.remark = detail.remark ?? '';
    syncPreviewEvent();
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载 Webhook 订阅详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function validateForm(): {
  error?: string;
  headers?: Record<string, string>;
} {
  const webhookName = formState.webhookName.trim();
  if (!webhookName) {
    return { error: '请输入订阅名称' };
  }
  if (webhookName.length > 120) {
    return { error: '订阅名称长度不能超过 120 个字符' };
  }
  const targetUrl = formState.targetUrl.trim();
  if (!targetUrl) {
    return { error: '请输入回调目标 URL' };
  }
  if (targetUrl.length > 512) {
    return { error: '回调目标 URL 不能超过 512 个字符' };
  }
  if (!/^https?:\/\/\S+$/i.test(targetUrl)) {
    return { error: '回调地址须以 http:// 或 https:// 开头' };
  }
  if (formState.subscribedEvents.length === 0) {
    return { error: '请至少选择一个订阅事件类型' };
  }
  const headerCheck = validateCustomHeaderEntries(formState.customHeaderRows);
  if (!headerCheck.valid) {
    return { error: headerCheck.message ?? '自定义请求头不合法' };
  }
  if (formState.remark.trim().length > 500) {
    return { error: '备注长度不能超过 500 个字符' };
  }
  return { headers: headerCheck.headers };
}

async function handleSubmit(): Promise<void> {
  if (detailLoading.value || detailLoadFailed.value || submitting.value) {
    return;
  }
  submitError.value = '';
  const check = validateForm();
  if (check.error) {
    submitError.value = check.error;
    return;
  }

  const trimmedAppId =
    typeof formState.appId === 'string' ? formState.appId.trim() : '';
  const trimmedRemark = formState.remark.trim();
  const payload: OpenWebhookCreateRequest & OpenWebhookUpdateRequest = {
    appId: trimmedAppId || null,
    customHeaders:
      check.headers && Object.keys(check.headers).length > 0
        ? check.headers
        : undefined,
    maxRetries: formState.maxRetries,
    remark: trimmedRemark || undefined,
    subscribedEvents: [...formState.subscribedEvents],
    targetUrl: formState.targetUrl.trim(),
    timeoutMs: formState.timeoutMs,
    webhookName: formState.webhookName.trim(),
  };

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (mode.value === 'create') {
      const created = await createOpenWebhookApi(payload);
      await drawerApi.close();
      emit('created', created);
      return;
    }
    await updateOpenWebhookApi(editingId.value, payload);
    message.success('已更新 Webhook 订阅配置');
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      mode.value === 'create'
        ? '创建 Webhook 订阅失败，请检查配置'
        : '保存 Webhook 订阅失败，请检查配置',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

watch(
  () => formState.subscribedEvents,
  (events) => {
    if (events.length > 0 && !events.includes(previewEventType.value)) {
      syncPreviewEvent(events[0]);
    }
  },
);

const [Drawer, drawerApi] = useVbenDrawer<OpenWebhookFormDrawerData>({
  class: 'w-[660px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    const data = drawerApi.getData();
    void prepareDrawer(data);
  },
  title: '新建 Webhook 订阅',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3.5" data-testid="open-webhook-form-dialog">
      <Alert
        v-if="submitError"
        data-testid="open-webhook-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 6 }" />

      <template v-else>
        <div
          v-if="mode === 'edit' && loadedDetail"
          class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
          data-testid="open-webhook-form-readonly-meta"
        >
          <span>
            脱敏签名密钥：
            <code class="text-foreground font-mono">{{
              loadedDetail.secretMasked
            }}</code>
          </span>
          <Tag color="default">
            连续失败 {{ loadedDetail.consecutiveFailures }} · 熔断跳过
            {{ loadedDetail.skippedCount }}
          </Tag>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            订阅名称 <span class="text-destructive">*</span>
          </label>
          <Input
            v-model:value="formState.webhookName"
            allow-clear
            data-testid="open-webhook-name-input"
            :maxlength="120"
            placeholder="例如：用户生命周期回调通知"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            关联开放应用
          </label>
          <Select
            v-model:value="formState.appId"
            allow-clear
            data-testid="open-webhook-app-select"
            option-filter-prop="label"
            :options="appSelectOptions"
            placeholder="留空则作为独立订阅（可选弱关联本租户应用）"
            show-search
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            回调地址 <span class="text-destructive">*</span>
          </label>
          <Input
            v-model:value="formState.targetUrl"
            allow-clear
            data-testid="open-webhook-url-input"
            :maxlength="512"
            placeholder="https://example.com/webhooks/solid"
          />
          <span class="text-muted-foreground text-xs">
            投递时强制执行全链路 SSRF 防护与 DNS Pinning，生产环境仅允许公网
            HTTPS 端点。
          </span>
        </div>

        <div class="flex flex-col gap-2">
          <label class="text-foreground text-xs font-medium">
            订阅事件 <span class="text-destructive">*</span>
          </label>
          <Skeleton v-if="eventTypesLoading" active :paragraph="{ rows: 3 }" />
          <Alert
            v-else-if="groupedEvents.length === 0"
            show-icon
            title="暂未加载到服务端注册的事件目录，请刷新后重试"
            type="info"
            variant="outlined"
          />
          <CheckboxGroup
            v-else
            v-model:value="formState.subscribedEvents"
            class="flex flex-col gap-2"
            data-testid="open-webhook-events-group"
          >
            <div
              v-for="group in groupedEvents"
              :key="group.group"
              class="border-border bg-muted/30 rounded-md border p-2.5"
            >
              <div class="text-muted-foreground mb-1.5 text-xs font-medium">
                {{ group.group }}
              </div>
              <div class="flex flex-col gap-1.5">
                <div
                  v-for="evt in group.items"
                  :key="evt.eventType"
                  class="flex items-start justify-between gap-2"
                >
                  <Checkbox :value="evt.eventType">
                    <div class="flex flex-col leading-snug">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="text-foreground text-[13px]">{{
                          evt.label
                        }}</span>
                        <code
                          class="bg-card text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[11px]"
                        >
                          {{ evt.eventType }}
                        </code>
                      </div>
                      <span
                        v-if="evt.description"
                        class="text-muted-foreground whitespace-normal text-xs"
                      >
                        {{ evt.description }}
                      </span>
                    </div>
                  </Checkbox>
                  <Button
                    class="shrink-0"
                    size="small"
                    type="link"
                    @click="syncPreviewEvent(evt.eventType)"
                  >
                    预览载荷
                  </Button>
                </div>
              </div>
            </div>
          </CheckboxGroup>

          <div
            v-if="previewEventDefinition"
            class="border-border bg-muted/40 rounded-md border p-2.5"
            data-testid="open-webhook-event-sample-preview"
          >
            <div
              class="mb-1.5 flex flex-wrap items-center justify-between gap-2"
            >
              <span class="text-foreground text-xs font-medium">
                样例载荷预览：{{ previewEventDefinition.label }}
                <code class="text-muted-foreground ml-1 font-mono">
                  ({{ previewEventDefinition.eventType }})
                </code>
              </span>
              <Select
                v-if="eventTypes.length > 1"
                v-model:value="previewEventType"
                aria-label="切换预览事件"
                class="w-48"
                :options="previewEventSelectOptions"
                size="small"
              />
            </div>
            <pre
              class="border-border bg-card text-foreground m-0 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded border p-2 font-mono text-xs leading-relaxed"
              >{{
                formatJsonPretty(previewEventDefinition.samplePayload)
              }}</pre>
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <label class="text-foreground text-xs font-medium">
            自定义请求头
          </label>
          <div
            v-for="(headerRow, idx) in formState.customHeaderRows"
            :key="idx"
            class="flex items-center gap-2"
          >
            <Input
              v-model:value="headerRow.key"
              allow-clear
              :data-testid="`open-webhook-header-key-${idx}`"
              placeholder="Header 键名（如 X-Partner-Env）"
            />
            <Input
              v-model:value="headerRow.value"
              allow-clear
              :data-testid="`open-webhook-header-value-${idx}`"
              placeholder="Header 键值"
            />
            <Button
              aria-label="删除请求头行"
              danger
              type="link"
              @click="removeCustomHeaderRow(idx)"
            >
              <template #icon>
                <IconifyIcon class="size-4" icon="ep:delete" />
              </template>
            </Button>
          </div>
          <div class="flex items-center justify-between gap-2">
            <Button
              data-testid="open-webhook-add-header-btn"
              size="small"
              variant="outlined"
              @click="addCustomHeaderRow"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:plus" />
              </template>
              添加自定义请求头
            </Button>
            <span class="text-muted-foreground text-xs">
              禁止覆盖 Host、Authorization、X-Webhook-* 等保留头
            </span>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              读取超时 (ms)
            </label>
            <InputNumber
              v-model:value="formState.timeoutMs"
              class="w-full"
              data-testid="open-webhook-timeout-input"
              :max="MAX_WEBHOOK_TIMEOUT_MS"
              :min="MIN_WEBHOOK_TIMEOUT_MS"
              :precision="0"
              :step="500"
            />
          </div>
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              最大重试次数
            </label>
            <InputNumber
              v-model:value="formState.maxRetries"
              class="w-full"
              data-testid="open-webhook-retries-input"
              :max="5"
              :min="0"
              :precision="0"
              :step="1"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">备注说明</label>
          <TextArea
            v-model:value="formState.remark"
            data-testid="open-webhook-remark-input"
            :maxlength="500"
            placeholder="可选，记录接收端负责人或签名校验说明"
            :rows="2"
            show-count
          />
        </div>
      </template>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          取消
        </Button>
        <Button
          v-if="!detailLoadFailed"
          data-testid="open-webhook-form-submit"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ mode === 'create' ? '创建订阅并签发密钥' : '保存修改' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
