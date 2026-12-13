<script lang="ts" setup>
import type {
  MessageChannelOptionVO,
  MessageRecipientUserDTO,
  MessageSendRequest,
  MessageSendResultVO,
  MessageTemplateDetailVO,
  MessageTemplateOptionVO,
} from '../api/message';

import { computed, reactive, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Input,
  message,
  Select,
  SelectOption,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  getMessageChannelOptionsApi,
  getMessageRecipientUsersApi,
  getMessageTemplateDetailApi,
  getMessageTemplateOptionsApi,
  sendMessageApi,
} from '../api/message';
import {
  isRobotChannelType,
  MAX_SEND_RECEIVER_COUNT,
  parseExplicitReceivers,
  resolveChannelTypeMeta,
  resolveContentTypeMeta,
  resolveSendStatusMeta,
} from '../message-helper';

/**
 * VBen 统一手动发信与试发抽屉（660px）：
 * 依据所选模板动态生成变量表单与示例默认值一键填充，支持显式地址与零 PII 内部在职用户远程检索（上限 100），
 * 试发模式自动禁用 `@all` 全员提醒，发送后即时展示脱敏投递明细并支持携带批次号跳转至发送台账页签。
 *
 * @author Ateng
 * @since 2026-12-13
 */
export interface MessageSendDrawerData {
  templateId?: string;
}

defineOptions({ name: 'MessageSendDrawer' });

const props = withDefaults(
  defineProps<{
    /** 可选外部缓存的启用态渠道选项 */
    channelOptions?: readonly MessageChannelOptionVO[];
    /** 可选外部缓存的启用态模板选项 */
    templateOptions?: readonly MessageTemplateOptionVO[];
  }>(),
  {
    channelOptions: () => [],
    templateOptions: () => [],
  },
);

const emit = defineEmits<{
  sent: [batchId: string];
  viewLogs: [batchId: string];
}>();

interface SendFormState {
  bizId: string;
  bizType: string;
  channelId: string;
  explicitReceiversText: string;
  isTest: boolean;
  mentionAll: boolean;
  mentionMobilesText: string;
  mentionUserIdsText: string;
  selectedUserIds: string[];
  templateId: string;
  variables: Record<string, string>;
}

function createInitialSendState(): SendFormState {
  return {
    bizId: '',
    bizType: '',
    channelId: '',
    explicitReceiversText: '',
    isTest: true,
    mentionAll: false,
    mentionMobilesText: '',
    mentionUserIdsText: '',
    selectedUserIds: [],
    templateId: '',
    variables: {},
  };
}

const formState = reactive<SendFormState>(createInitialSendState());
const localTemplateOptions = ref<MessageTemplateOptionVO[]>([]);
const localChannelOptions = ref<MessageChannelOptionVO[]>([]);
const loadedDetail = ref<MessageTemplateDetailVO | null>(null);
const loading = ref(false);
const submitting = ref(false);
const submitError = ref('');
const sendResult = ref<MessageSendResultVO | null>(null);
const recipientOptions = ref<MessageRecipientUserDTO[]>([]);
const recipientLoading = ref(false);
let openSeq = 0;
let recipientSearchSeq = 0;

const effectiveTemplateOptions = computed<MessageTemplateOptionVO[]>(() => {
  const base =
    props.templateOptions.length > 0
      ? [...props.templateOptions]
      : [...localTemplateOptions.value];
  const detail = loadedDetail.value;
  if (detail && !base.some((item) => item.id === detail.id)) {
    base.unshift({
      allowMentionAll: detail.allowMentionAll,
      channelId: detail.channelId,
      channelType: detail.channelType,
      contentType: detail.contentType,
      id: detail.id,
      providerTemplateId: detail.providerTemplateId,
      templateCode: detail.templateCode,
      templateName: detail.templateName,
      variableSchema: detail.variableSchema,
    });
  }
  return base;
});

const effectiveChannelOptions = computed(() =>
  props.channelOptions.length > 0
    ? props.channelOptions
    : localChannelOptions.value,
);

const selectedTemplate = computed<MessageTemplateOptionVO | undefined>(() =>
  effectiveTemplateOptions.value.find(
    (item) => item.id === formState.templateId,
  ),
);

const isRobot = computed(() =>
  isRobotChannelType(selectedTemplate.value?.channelType),
);

const filteredChannelOptions = computed(() => {
  const channelType = selectedTemplate.value?.channelType;
  if (!channelType) {
    return [];
  }
  return effectiveChannelOptions.value.filter(
    (item) => item.channelType === channelType,
  );
});

const explicitReceivers = computed(() =>
  parseExplicitReceivers(formState.explicitReceiversText),
);

const totalReceiverCount = computed(
  () => explicitReceivers.value.length + formState.selectedUserIds.length,
);

const isOverReceiverLimit = computed(
  () => totalReceiverCount.value > MAX_SEND_RECEIVER_COUNT,
);

const allowMentionAllActive = computed(
  () =>
    isRobot.value &&
    !formState.isTest &&
    selectedTemplate.value?.allowMentionAll === 1,
);

function formatRecipientLabel(user: MessageRecipientUserDTO): string {
  const displayName = user.nickname?.trim() || user.username;
  const accountPart = user.username
    ? `${displayName} (${user.username})`
    : displayName;
  return user.deptName?.trim()
    ? `${accountPart} · ${user.deptName.trim()}`
    : accountPart;
}

function clearVariables(): void {
  formState.variables = {};
}

function initVariablesFromTemplate(tpl?: MessageTemplateOptionVO): void {
  clearVariables();
  if (!tpl) {
    return;
  }
  for (const item of tpl.variableSchema) {
    formState.variables[item.key] = item.defaultValue ?? '';
  }
}

function fillExampleValues(): void {
  const tpl = selectedTemplate.value;
  if (!tpl) {
    return;
  }
  for (const item of tpl.variableSchema) {
    if (item.exampleValue) {
      formState.variables[item.key] = item.exampleValue;
    } else if (item.defaultValue) {
      formState.variables[item.key] = item.defaultValue;
    }
  }
}

async function handleSearchRecipients(keyword = ''): Promise<void> {
  if (isRobot.value) {
    return;
  }
  const currentSearchSeq = ++recipientSearchSeq;
  recipientLoading.value = true;
  try {
    const fetched = await getMessageRecipientUsersApi({ keyword, limit: 50 });
    if (currentSearchSeq !== recipientSearchSeq) {
      return;
    }
    const mergedMap = new Map<string, MessageRecipientUserDTO>();
    for (const opt of recipientOptions.value) {
      if (formState.selectedUserIds.includes(opt.userId)) {
        mergedMap.set(opt.userId, opt);
      }
    }
    for (const opt of fetched) {
      mergedMap.set(opt.userId, opt);
    }
    recipientOptions.value = [...mergedMap.values()];
  } catch {
    // 忽略远程下拉瞬时错误，保留当前候选
  } finally {
    if (currentSearchSeq === recipientSearchSeq) {
      recipientLoading.value = false;
    }
  }
}

function resetState(): void {
  openSeq += 1;
  recipientSearchSeq += 1;
  clearVariables();
  Object.assign(formState, createInitialSendState());
  formState.selectedUserIds = [];
  loadedDetail.value = null;
  loading.value = false;
  submitting.value = false;
  submitError.value = '';
  sendResult.value = null;
  recipientOptions.value = [];
  recipientLoading.value = false;
}

async function prepareDrawer(data?: MessageSendDrawerData): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const initialTemplateId = data?.templateId?.trim() ?? '';

  loading.value = true;
  try {
    const tasks: Promise<unknown>[] = [];
    if (props.templateOptions.length === 0) {
      tasks.push(
        getMessageTemplateOptionsApi().then((list) => {
          if (currentSeq === openSeq) {
            localTemplateOptions.value = list;
          }
        }),
      );
    }
    if (props.channelOptions.length === 0) {
      tasks.push(
        getMessageChannelOptionsApi().then((list) => {
          if (currentSeq === openSeq) {
            localChannelOptions.value = list;
          }
        }),
      );
    }
    if (initialTemplateId) {
      tasks.push(
        getMessageTemplateDetailApi(initialTemplateId).then((detail) => {
          if (currentSeq === openSeq) {
            loadedDetail.value = detail;
          }
        }),
      );
    }
    await Promise.all(tasks);
  } catch (error) {
    if (currentSeq === openSeq) {
      submitError.value = resolveContextualErrorMessage(
        error,
        '加载发信模板或渠道配置失败，请关闭重试',
      );
    }
  } finally {
    if (currentSeq === openSeq) {
      loading.value = false;
    }
  }

  if (currentSeq !== openSeq) {
    return;
  }

  if (
    initialTemplateId &&
    effectiveTemplateOptions.value.some((item) => item.id === initialTemplateId)
  ) {
    formState.templateId = initialTemplateId;
  } else if (
    effectiveTemplateOptions.value.length === 1 &&
    effectiveTemplateOptions.value[0]
  ) {
    formState.templateId = effectiveTemplateOptions.value[0].id;
  }
  initVariablesFromTemplate(selectedTemplate.value);
  if (
    selectedTemplate.value &&
    !isRobotChannelType(selectedTemplate.value.channelType)
  ) {
    void handleSearchRecipients('');
  }
}

function handleTemplateChange(nextTemplateId: string): void {
  formState.templateId = nextTemplateId;
  formState.channelId = '';
  formState.mentionAll = false;
  sendResult.value = null;
  submitError.value = '';
  initVariablesFromTemplate(selectedTemplate.value);
  if (
    selectedTemplate.value &&
    !isRobotChannelType(selectedTemplate.value.channelType)
  ) {
    void handleSearchRecipients('');
  }
}

watch(
  () => formState.isTest,
  (isTestVal) => {
    if (isTestVal) {
      formState.mentionAll = false;
    }
  },
);

async function handleSubmit(): Promise<void> {
  if (loading.value || submitting.value) {
    return;
  }
  submitError.value = '';
  sendResult.value = null;

  const tpl = selectedTemplate.value;
  if (!tpl) {
    submitError.value = '请先选择消息模板';
    return;
  }

  if (isRobot.value) {
    if (
      formState.mentionAll &&
      (formState.isTest || tpl.allowMentionAll !== 1)
    ) {
      submitError.value = formState.isTest
        ? '试发模式禁止触发 @所有人 全员提醒'
        : '当前消息模板未授权允许 @所有人';
      return;
    }
  } else {
    if (totalReceiverCount.value === 0) {
      submitError.value =
        tpl.channelType === 'SMS'
          ? '请至少填写一个接收手机号或选择系统内部用户'
          : '请至少填写一个接收邮箱或选择系统内部用户';
      return;
    }
    if (isOverReceiverLimit.value) {
      submitError.value = `单批发送目标总人数不能超过 ${MAX_SEND_RECEIVER_COUNT} 人`;
      return;
    }
  }

  const variablesPayload: Record<string, string> = {};
  for (const item of tpl.variableSchema) {
    const val = formState.variables[item.key] ?? '';
    const trimmed = val.trim();
    if (item.required !== false && !trimmed && !item.defaultValue?.trim()) {
      submitError.value = `请填写模板必填变量：${item.label || item.key} (${item.key})`;
      return;
    }
    if (val !== '') {
      variablesPayload[item.key] = val;
    }
  }

  const payload: MessageSendRequest = {
    bizId: formState.bizId.trim() || null,
    bizType: formState.bizType.trim() || null,
    channelId: formState.channelId.trim() || null,
    isTest: formState.isTest,
    templateId: tpl.id,
    variables: variablesPayload,
    ...(isRobot.value
      ? {
          mentionAll: allowMentionAllActive.value
            ? formState.mentionAll
            : false,
          mentionMobiles: parseExplicitReceivers(formState.mentionMobilesText),
          mentionUserIds: parseExplicitReceivers(formState.mentionUserIdsText),
        }
      : {
          receivers: explicitReceivers.value,
          userIds: [...formState.selectedUserIds],
        }),
  };

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    const res = await sendMessageApi(payload);
    sendResult.value = res;
    if (res.status === 'SUCCESS') {
      message.success(formState.isTest ? '试发消息已送达' : '消息发送成功');
    } else if (res.status === 'PARTIAL_SUCCESS') {
      message.warning(
        `部分目标发送成功（成功 ${res.successCount} / 总计 ${res.totalCount}）`,
      );
    } else {
      message.warning('发信已完成处理，请查看下方逐目标脱敏回执明细');
    }
    emit('sent', res.batchId);
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '发送消息失败，请检查配置与接收目标',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

async function handleViewLogs(): Promise<void> {
  const batchId = sendResult.value?.batchId?.trim();
  if (!batchId) {
    return;
  }
  await drawerApi.close();
  emit('viewLogs', batchId);
}

const [Drawer, drawerApi] = useVbenDrawer<MessageSendDrawerData>({
  class: 'w-[660px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    void prepareDrawer(drawerApi.getData());
  },
  title: '发送 / 试发消息',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3.5" data-testid="message-send-drawer">
      <Alert
        v-if="submitError"
        data-testid="message-send-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="loading" active :paragraph="{ rows: 6 }" />

      <template v-else>
        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            消息模板 <span class="text-destructive">*</span>
          </label>
          <Select
            class="w-full"
            data-testid="message-send-template-select"
            option-filter-prop="label"
            :options="
              effectiveTemplateOptions.map((tpl) => ({
                label: `${tpl.templateName} (${tpl.templateCode})`,
                value: tpl.id,
              }))
            "
            placeholder="请选择启用态消息模板"
            show-search
            :value="formState.templateId || undefined"
            @change="(val) => handleTemplateChange(String(val ?? ''))"
          />
        </div>

        <div
          v-if="selectedTemplate"
          class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs"
        >
          <span>通道：</span>
          <Tag
            :color="resolveChannelTypeMeta(selectedTemplate.channelType).color"
          >
            {{ resolveChannelTypeMeta(selectedTemplate.channelType).label }}
          </Tag>
          <span>体裁：</span>
          <Tag
            :color="resolveContentTypeMeta(selectedTemplate.contentType).color"
          >
            {{ resolveContentTypeMeta(selectedTemplate.contentType).label }}
          </Tag>
          <span v-if="selectedTemplate.providerTemplateId" class="font-mono">
            厂商模板：{{ selectedTemplate.providerTemplateId }}
          </span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            覆盖发信渠道
          </label>
          <Select
            v-model:value="formState.channelId"
            allow-clear
            class="w-full"
            data-testid="message-send-channel-select"
            :options="
              filteredChannelOptions.map((ch) => ({
                label: `${ch.channelName} (${ch.channelCode})`,
                value: ch.id,
              }))
            "
            placeholder="留空按模板绑定 > 租户默认 > 受控平台兜底路由"
          />
        </div>

        <div
          class="border-border bg-muted/30 flex items-center justify-between gap-2 rounded-md border px-3 py-2"
        >
          <div class="flex flex-col">
            <span class="text-foreground text-xs font-medium">发送性质</span>
            <span class="text-muted-foreground text-xs">
              {{
                formState.isTest
                  ? '管理台试发（is_test=1，禁止重发与 @all）'
                  : '正式业务发信（失败可触发不可变人工重发）'
              }}
            </span>
          </div>
          <Switch
            v-model:checked="formState.isTest"
            aria-label="切换试发或正式发送"
            checked-children="试发"
            data-testid="message-send-is-test-switch"
            un-checked-children="正式"
          />
        </div>

        <template v-if="selectedTemplate">
          <template v-if="isRobot">
            <Alert
              show-icon
              title="群机器人按渠道配置的群 Webhook 自动推送，无需填写个人手机或邮箱。"
              type="info"
              variant="outlined"
            />

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  @提醒手机号
                </label>
                <Input
                  v-model:value="formState.mentionMobilesText"
                  allow-clear
                  placeholder="可选，多个手机号用逗号或换行分隔"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  @提醒用户 ID
                </label>
                <Input
                  v-model:value="formState.mentionUserIdsText"
                  allow-clear
                  placeholder="可选，多个平台 UserId 用逗号或换行分隔"
                />
              </div>
            </div>

            <div
              class="border-border bg-muted/30 flex items-center justify-between gap-2 rounded-md border px-3 py-2"
            >
              <div class="flex flex-col">
                <span class="text-foreground text-xs font-medium">
                  @所有人 全员提醒
                </span>
                <span class="text-muted-foreground text-xs">
                  {{
                    formState.isTest
                      ? '试发模式强制禁用 @all'
                      : selectedTemplate.allowMentionAll !== 1
                        ? '当前模板未授权 allowMentionAll'
                        : '允许触发全员提醒'
                  }}
                </span>
              </div>
              <Switch
                v-model:checked="formState.mentionAll"
                aria-label="是否触发全员提醒"
                data-testid="message-send-mention-all-switch"
                :disabled="!allowMentionAllActive"
              />
            </div>
          </template>

          <template v-else>
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                {{
                  selectedTemplate.channelType === 'SMS'
                    ? '显式手机号'
                    : '显式收件邮箱'
                }}
              </label>
              <TextArea
                v-model:value="formState.explicitReceiversText"
                data-testid="message-send-receivers-input"
                :placeholder="
                  selectedTemplate.channelType === 'SMS'
                    ? '输入手机号码，多个用逗号或换行分隔'
                    : '输入电子邮箱，多个用逗号或换行分隔'
                "
                :rows="2"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                内部在职用户（零手机号 / 邮箱暴露）
              </label>
              <Select
                v-model:value="formState.selectedUserIds"
                allow-clear
                class="w-full"
                data-testid="message-send-user-select"
                :filter-option="false"
                :loading="recipientLoading"
                mode="multiple"
                placeholder="输入账号或昵称检索内部用户（单次最多返回 50 条）"
                show-search
                @search="(keyword) => handleSearchRecipients(keyword)"
              >
                <SelectOption
                  v-for="user in recipientOptions"
                  :key="user.userId"
                  :value="user.userId"
                >
                  {{ formatRecipientLabel(user) }}
                </SelectOption>
              </Select>
              <div class="flex items-center justify-between text-xs">
                <span class="text-muted-foreground">
                  真实联系方式由服务端脱敏解析，前端仅呈现姓名、账号与部门
                </span>
                <span
                  class="font-medium tabular-nums"
                  :class="
                    isOverReceiverLimit
                      ? 'text-destructive'
                      : 'text-muted-foreground'
                  "
                  data-testid="message-send-receiver-count"
                >
                  已选目标：{{ totalReceiverCount }} /
                  {{ MAX_SEND_RECEIVER_COUNT }}
                </span>
              </div>
            </div>
          </template>

          <div
            v-if="selectedTemplate.variableSchema.length > 0"
            class="border-border bg-muted/30 flex flex-col gap-2 rounded-md border p-3"
          >
            <div class="flex items-center justify-between">
              <span class="text-foreground text-xs font-semibold">
                模板变量参数
              </span>
              <Button size="small" type="link" @click="fillExampleValues">
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:magic-stick" />
                </template>
                填入示例值
              </Button>
            </div>
            <div class="flex flex-col gap-2">
              <div
                v-for="varItem in selectedTemplate.variableSchema"
                :key="varItem.key"
                class="flex flex-col gap-1"
              >
                <label class="text-foreground text-xs font-medium">
                  {{ varItem.label || varItem.key }}
                  <code class="text-muted-foreground font-mono">
                    ({{ varItem.key }})
                  </code>
                  <span
                    v-if="varItem.required !== false"
                    class="text-destructive"
                  >
                    *
                  </span>
                </label>
                <Input
                  v-model:value="formState.variables[varItem.key]"
                  allow-clear
                  :aria-label="`变量 ${varItem.label || varItem.key}`"
                  :placeholder="
                    varItem.exampleValue
                      ? `示例：${varItem.exampleValue}`
                      : varItem.defaultValue
                        ? `默认：${varItem.defaultValue}`
                        : `请输入 ${varItem.key}`
                  "
                />
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                业务标签（可选）
              </label>
              <Input
                v-model:value="formState.bizType"
                allow-clear
                :maxlength="64"
                placeholder="如 ORDER_ALERT"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                业务单号（可选）
              </label>
              <Input
                v-model:value="formState.bizId"
                allow-clear
                :maxlength="64"
                placeholder="如 SO20261213001"
              />
            </div>
          </div>
        </template>

        <section
          v-if="sendResult"
          aria-live="polite"
          class="border-border bg-muted/30 flex flex-col gap-2.5 rounded-md border p-3"
          data-testid="message-send-result"
          role="status"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Tag :color="resolveSendStatusMeta(sendResult.status).color">
                {{ resolveSendStatusMeta(sendResult.status).label }}
              </Tag>
              <span class="text-muted-foreground text-xs tabular-nums">
                成功 {{ sendResult.successCount }} / 失败
                {{ sendResult.failedCount }} / 总计 {{ sendResult.totalCount }}
              </span>
            </div>
            <Button
              v-if="sendResult.batchId"
              data-testid="message-send-view-logs-btn"
              size="small"
              type="link"
              @click="handleViewLogs"
            >
              查看本批发送日志
            </Button>
          </div>

          <Descriptions bordered :column="2" size="small">
            <DescriptionsItem label="发送批次号" :span="2">
              <span class="font-mono text-xs">{{ sendResult.batchId }}</span>
            </DescriptionsItem>
          </Descriptions>

          <div
            v-if="sendResult.items.length > 0"
            class="flex flex-col gap-1.5 text-xs"
          >
            <div
              v-for="(item, idx) in sendResult.items"
              :key="idx"
              class="border-border bg-card flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5"
            >
              <span class="text-foreground font-mono">
                {{ item.receiverMasked }}
              </span>
              <div class="flex items-center gap-2">
                <Tag :color="item.success ? 'success' : 'error'">
                  {{ item.success ? '成功' : '失败' }}
                </Tag>
                <span v-if="item.errorMessage" class="text-destructive">
                  {{ item.errorMessage }}
                </span>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          关闭
        </Button>
        <Button
          data-testid="message-send-submit-btn"
          :disabled="loading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          确认发送
        </Button>
      </div>
    </template>
  </Drawer>
</template>
