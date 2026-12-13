<script lang="ts" setup>
import type {
  MessageBinaryFlag,
  MessageChannelCreateRequest,
  MessageChannelDetailVO,
  MessageChannelPublicConfig,
  MessageChannelSecretConfig,
  MessageChannelTestRequest,
  MessageChannelTestResultVO,
  MessageChannelType,
  MessageChannelUpdateRequest,
  MessageEmailAuthMode,
} from '../api/message';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Checkbox,
  Input,
  InputNumber,
  InputPassword,
  message,
  Select,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  createMessageChannelApi,
  getMessageChannelDetailApi,
  testMessageChannelApi,
  updateMessageChannelApi,
} from '../api/message';
import {
  canTogglePlatformShared,
  CHANNEL_TYPE_OPTIONS,
  EMAIL_AUTH_MODE_OPTIONS,
  formatDurationMs,
  isRobotChannelType,
  isValidCode,
  SMS_SUPPLIER_OPTIONS,
  supportsPlatformShared,
} from '../message-helper';

/**
 * VBen 多通道消息渠道新建、编辑与连通性测试抽屉（680px）：
 * 按五类通道动态切换公开配置与敏感凭据字段，编辑态凭据零明文回显且支持留空不变/显式清除，
 * 并内置未保存直测与编辑态合并库内凭据的「测试连通性 / 试发」诊断面板。
 *
 * @author Ateng
 * @since 2026-12-13
 */
export interface MessageChannelFormDrawerData {
  channelId?: string;
  mode: 'create' | 'edit';
}

defineOptions({ name: 'MessageChannelFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

const tenantStore = useTenantStore();

interface ChannelFormState {
  accessKeyId: string;
  accessKeySecret: string;
  accessToken: string;
  appId: string;
  archiveBcc: string;
  authMode: MessageEmailAuthMode;
  burstPermitsPerSecond: number | undefined;
  channelCode: string;
  channelName: string;
  channelType: MessageChannelType;
  clearAccessKeySecret: boolean;
  clearAccessToken: boolean;
  clearPassword: boolean;
  clearWebhookSecret: boolean;
  connectTimeoutMs: number | undefined;
  dailyQuota: number;
  defaultFrom: string;
  defaultFromName: string;
  defaultTemplateId: string;
  endpoint: string;
  extCode: string;
  host: string;
  isDefault: MessageBinaryFlag;
  password: string;
  permitsPerMinute: number | undefined;
  platformShared: MessageBinaryFlag;
  port: number;
  protocol: string;
  providerCode: string;
  readTimeoutMs: number | undefined;
  region: string;
  remark: string;
  signId: string;
  signName: string;
  ssl: boolean;
  sslTrust: string;
  starttls: boolean;
  status: MessageBinaryFlag;
  statusCallback: string;
  supplier: string;
  username: string;
  webhookSecret: string;
  webhookUrl: string;
}

function createInitialFormState(): ChannelFormState {
  return {
    accessKeyId: '',
    accessKeySecret: '',
    accessToken: '',
    appId: '',
    archiveBcc: '',
    authMode: 'AUTO',
    burstPermitsPerSecond: undefined,
    channelCode: '',
    channelName: '',
    channelType: 'WECOM',
    clearAccessKeySecret: false,
    clearAccessToken: false,
    clearPassword: false,
    clearWebhookSecret: false,
    connectTimeoutMs: undefined,
    dailyQuota: 0,
    defaultFrom: '',
    defaultFromName: '',
    defaultTemplateId: '',
    endpoint: '',
    extCode: '',
    host: '',
    isDefault: 0,
    password: '',
    permitsPerMinute: 20,
    platformShared: 0,
    port: 465,
    protocol: 'smtp',
    providerCode: '',
    readTimeoutMs: undefined,
    region: '',
    remark: '',
    signId: '',
    signName: '',
    ssl: true,
    sslTrust: '',
    starttls: false,
    status: 0,
    statusCallback: '',
    supplier: 'ALIYUN',
    username: '',
    webhookSecret: '',
    webhookUrl: '',
  };
}

const formState = reactive<ChannelFormState>(createInitialFormState());
const testState = reactive({
  providerTemplateId: '',
  testContent: '',
  testReceiver: '',
  testSubject: '',
  variablesText: '',
});

const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<MessageChannelDetailVO | null>(null);
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
const testing = ref(false);
const testError = ref('');
const testResult = ref<MessageChannelTestResultVO | null>(null);
let openSeq = 0;

const isEditMode = computed(() => mode.value === 'edit');
const isRobot = computed(() => isRobotChannelType(formState.channelType));
const showPlatformSharedSwitch = computed(() =>
  canTogglePlatformShared(tenantStore.activeTenantId, formState.channelType),
);
const secretStatus = computed(() => loadedDetail.value?.secretStatus);

function resetState(): void {
  openSeq += 1;
  Object.assign(formState, createInitialFormState());
  testState.providerTemplateId = '';
  testState.testContent = '';
  testState.testReceiver = '';
  testState.testSubject = '';
  testState.variablesText = '';
  mode.value = 'create';
  editingId.value = '';
  loadedDetail.value = null;
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
  testing.value = false;
  testError.value = '';
  testResult.value = null;
}

function handleChannelTypeChange(nextType: MessageChannelType): void {
  formState.channelType = nextType;
  if (!supportsPlatformShared(nextType)) {
    formState.platformShared = 0;
  }
  if (
    nextType === 'FEISHU' &&
    (!formState.permitsPerMinute || formState.permitsPerMinute === 20)
  ) {
    formState.permitsPerMinute = 100;
  } else if (
    (nextType === 'WECOM' || nextType === 'DINGTALK') &&
    formState.permitsPerMinute === 100
  ) {
    formState.permitsPerMinute = 20;
  }
  testResult.value = null;
  testError.value = '';
}

function applyDetailToForm(detail: MessageChannelDetailVO): void {
  loadedDetail.value = detail;
  formState.channelName = detail.channelName ?? '';
  formState.channelCode = detail.channelCode ?? '';
  formState.channelType = detail.channelType;
  formState.providerCode = detail.providerCode ?? '';
  formState.isDefault = detail.isDefault;
  formState.platformShared = detail.platformShared;
  formState.status = detail.status;
  formState.remark = detail.remark ?? '';

  const pub = detail.publicConfig ?? {};
  formState.permitsPerMinute = pub.permitsPerMinute ?? undefined;
  formState.burstPermitsPerSecond = pub.burstPermitsPerSecond ?? undefined;
  formState.connectTimeoutMs = pub.connectTimeoutMs ?? undefined;
  formState.readTimeoutMs = pub.readTimeoutMs ?? undefined;

  formState.supplier = (pub.supplier || 'ALIYUN').toUpperCase();
  formState.accessKeyId = pub.accessKeyId ?? '';
  formState.signName = pub.signName ?? '';
  formState.signId = pub.signId ?? '';
  formState.extCode = pub.extCode ?? '';
  formState.appId = pub.appId ?? '';
  formState.region = pub.region ?? '';
  formState.endpoint = pub.endpoint ?? '';
  formState.defaultTemplateId = pub.defaultTemplateId ?? '';
  formState.statusCallback = pub.statusCallback ?? '';
  formState.dailyQuota = pub.dailyQuota ?? 0;

  formState.host = pub.host ?? '';
  formState.port = pub.port ?? 465;
  formState.username = pub.username ?? '';
  formState.authMode =
    ((pub.authMode || 'AUTO').toUpperCase() as MessageEmailAuthMode) || 'AUTO';
  formState.protocol = pub.protocol ?? 'smtp';
  formState.ssl = pub.ssl !== false;
  formState.starttls = Boolean(pub.starttls);
  formState.sslTrust = pub.sslTrust ?? '';
  formState.defaultFrom = pub.defaultFrom ?? '';
  formState.defaultFromName = pub.defaultFromName ?? '';
  formState.archiveBcc = pub.archiveBcc ?? '';

  // 编辑态敏感凭据永不回显明文
  formState.webhookUrl = '';
  formState.webhookSecret = '';
  formState.accessKeySecret = '';
  formState.password = '';
  formState.accessToken = '';
  formState.clearWebhookSecret = false;
  formState.clearAccessKeySecret = false;
  formState.clearPassword = false;
  formState.clearAccessToken = false;
}

async function prepareDrawer(
  data?: MessageChannelFormDrawerData,
): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.channelId?.trim() ?? '';

  drawerApi.setState({
    title: targetMode === 'create' ? '新建消息渠道' : '编辑消息渠道',
  });

  if (targetMode === 'create') {
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少消息渠道主键，无法加载详情';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getMessageChannelDetailApi(editingId.value);
    if (currentSeq !== openSeq) {
      return;
    }
    applyDetailToForm(detail);
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载消息渠道详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function trimOrNull(value?: null | string): null | string {
  const trimmed = value?.trim();
  return trimmed || null;
}

function buildPublicConfig(): MessageChannelPublicConfig {
  if (isRobot.value) {
    return {
      burstPermitsPerSecond: formState.burstPermitsPerSecond ?? null,
      connectTimeoutMs: formState.connectTimeoutMs ?? null,
      permitsPerMinute: formState.permitsPerMinute ?? null,
      readTimeoutMs: formState.readTimeoutMs ?? null,
    };
  }
  if (formState.channelType === 'SMS') {
    return {
      accessKeyId: trimOrNull(formState.accessKeyId),
      appId: trimOrNull(formState.appId),
      dailyQuota: Number.isFinite(formState.dailyQuota)
        ? Math.max(0, Math.trunc(formState.dailyQuota))
        : 0,
      defaultTemplateId: trimOrNull(formState.defaultTemplateId),
      endpoint: trimOrNull(formState.endpoint),
      extCode: trimOrNull(formState.extCode),
      providerCode: trimOrNull(formState.providerCode),
      region: trimOrNull(formState.region),
      signId: trimOrNull(formState.signId),
      signName: trimOrNull(formState.signName),
      statusCallback: trimOrNull(formState.statusCallback),
      supplier: formState.supplier.trim(),
    };
  }
  return {
    archiveBcc: trimOrNull(formState.archiveBcc),
    authMode: formState.authMode,
    defaultFrom: trimOrNull(formState.defaultFrom),
    defaultFromName: trimOrNull(formState.defaultFromName),
    host: formState.host.trim(),
    port: Number.isFinite(formState.port) ? Math.trunc(formState.port) : 465,
    protocol: trimOrNull(formState.protocol) ?? 'smtp',
    ssl: formState.ssl,
    sslTrust: trimOrNull(formState.sslTrust),
    starttls: formState.starttls,
    username: trimOrNull(formState.username),
  };
}

function buildSecretConfig(): MessageChannelSecretConfig {
  if (isRobot.value) {
    return {
      webhookSecret:
        formState.channelType === 'WECOM'
          ? null
          : trimOrNull(formState.webhookSecret),
      webhookUrl: trimOrNull(formState.webhookUrl),
    };
  }
  if (formState.channelType === 'SMS') {
    return {
      accessKeySecret: trimOrNull(formState.accessKeySecret),
    };
  }
  return {
    accessToken: trimOrNull(formState.accessToken),
    password: trimOrNull(formState.password),
  };
}

function parseTestVariables(raw: string): Record<string, string> | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON 参数必须为扁平对象格式，如 {"code":"123456"}');
    }
    const map: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      map[key] = val === null || val === undefined ? '' : String(val);
    }
    return map;
  }
  const map: Record<string, string> = {};
  for (const line of trimmed.split(/\r?\n/)) {
    const lineTrimmed = line.trim();
    if (!lineTrimmed) {
      continue;
    }
    const sepIndex = lineTrimmed.indexOf('=');
    if (sepIndex <= 0) {
      throw new Error(`变量行格式不合法（请使用 key=value）：${lineTrimmed}`);
    }
    const key = lineTrimmed.slice(0, sepIndex).trim();
    const val = lineTrimmed.slice(sepIndex + 1).trim();
    if (key) {
      map[key] = val;
    }
  }
  return Object.keys(map).length > 0 ? map : undefined;
}

async function handleTestConnection(): Promise<void> {
  if (testing.value || detailLoading.value) {
    return;
  }
  testError.value = '';
  testResult.value = null;

  let variables: Record<string, string> | undefined;
  if (formState.channelType === 'SMS') {
    try {
      variables = parseTestVariables(testState.variablesText);
    } catch (error) {
      testError.value =
        error instanceof Error ? error.message : '测试模板参数格式不合法';
      return;
    }
    if (!testState.testReceiver.trim()) {
      testError.value = '短信试发必须填写测试手机号码';
      return;
    }
    const tplId =
      testState.providerTemplateId.trim() || formState.defaultTemplateId.trim();
    if (!tplId) {
      testError.value = '短信试发请填写厂商模板 ID 或上方渠道默认模板 ID';
      return;
    }
  }

  const payload: MessageChannelTestRequest = {
    channelId: isEditMode.value ? editingId.value || null : null,
    channelType: formState.channelType,
    providerCode: trimOrNull(formState.providerCode),
    providerTemplateId: trimOrNull(testState.providerTemplateId),
    publicConfig: buildPublicConfig(),
    secretConfig: buildSecretConfig(),
    testContent: trimOrNull(testState.testContent),
    testReceiver: trimOrNull(testState.testReceiver),
    testSubject: trimOrNull(testState.testSubject),
    variables,
  };

  testing.value = true;
  try {
    testResult.value = await testMessageChannelApi(payload);
  } catch (error) {
    testError.value = resolveContextualErrorMessage(
      error,
      '通道连通性测试失败，请核对配置后重试',
    );
  } finally {
    testing.value = false;
  }
}

function validateForm(): null | string {
  const channelName = formState.channelName.trim();
  if (!channelName) {
    return '请输入渠道名称';
  }
  if (channelName.length > 120) {
    return '渠道名称长度不能超过 120 个字符';
  }
  if (!isEditMode.value) {
    const channelCode = formState.channelCode.trim();
    if (!channelCode) {
      return '请输入渠道编码';
    }
    if (!isValidCode(channelCode)) {
      return '渠道编码仅允许小写字母、数字、下划线或短横线，且以字母或数字开头';
    }
  }
  if (isRobot.value) {
    if (!isEditMode.value && !formState.webhookUrl.trim()) {
      return '请输入群机器人 Webhook 地址';
    }
  } else if (formState.channelType === 'SMS') {
    if (!formState.supplier.trim()) {
      return '请选择云短信厂商';
    }
    if (formState.supplier === 'CUSTOM' && !formState.providerCode.trim()) {
      return '选择 CUSTOM 自定义驱动时必须填写驱动标识 providerCode';
    }
    if (
      !isEditMode.value &&
      formState.supplier !== 'CUSTOM' &&
      !formState.accessKeySecret.trim()
    ) {
      return '请输入云短信 AccessKeySecret';
    }
  } else {
    if (!formState.host.trim()) {
      return '请输入 SMTP 服务器主机';
    }
    if (
      !Number.isFinite(formState.port) ||
      formState.port < 1 ||
      formState.port > 65_535
    ) {
      return 'SMTP 端口须在 1 ~ 65535 之间';
    }
    if (
      !isEditMode.value &&
      formState.authMode === 'PASSWORD' &&
      !formState.password.trim()
    ) {
      return 'PASSWORD 认证模式下 SMTP 口令不能为空';
    }
    if (
      !isEditMode.value &&
      formState.authMode === 'XOAUTH2' &&
      !formState.accessToken.trim()
    ) {
      return 'XOAUTH2 认证模式下访问令牌不能为空';
    }
  }
  if (formState.remark.trim().length > 500) {
    return '备注长度不能超过 500 个字符';
  }
  return null;
}

async function handleSubmit(): Promise<void> {
  if (detailLoading.value || detailLoadFailed.value || submitting.value) {
    return;
  }
  submitError.value = '';
  const validationError = validateForm();
  if (validationError) {
    submitError.value = validationError;
    return;
  }

  const platformSharedValue: MessageBinaryFlag = showPlatformSharedSwitch.value
    ? formState.platformShared
    : 0;
  const publicConfig = buildPublicConfig();
  const secretConfig = buildSecretConfig();

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (isEditMode.value) {
      const updatePayload: MessageChannelUpdateRequest = {
        channelName: formState.channelName.trim(),
        clearAccessKeySecret: formState.clearAccessKeySecret,
        clearAccessToken: formState.clearAccessToken,
        clearPassword: formState.clearPassword,
        clearWebhookSecret: formState.clearWebhookSecret,
        isDefault: formState.isDefault,
        platformShared: platformSharedValue,
        providerCode: trimOrNull(formState.providerCode),
        publicConfig,
        remark: trimOrNull(formState.remark),
        secretConfig,
        version: loadedDetail.value?.version,
      };
      await updateMessageChannelApi(editingId.value, updatePayload);
      message.success('已保存消息渠道配置');
    } else {
      const createPayload: MessageChannelCreateRequest = {
        channelCode: formState.channelCode.trim(),
        channelName: formState.channelName.trim(),
        channelType: formState.channelType,
        isDefault: formState.isDefault,
        platformShared: platformSharedValue,
        providerCode: trimOrNull(formState.providerCode),
        publicConfig,
        remark: trimOrNull(formState.remark),
        secretConfig,
        status: formState.status,
      };
      await createMessageChannelApi(createPayload);
      message.success('已创建消息渠道');
    }
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存消息渠道失败，请检查输入'
        : '创建消息渠道失败，请检查输入',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<MessageChannelFormDrawerData>({
  class: 'w-[680px]',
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
  title: '新建消息渠道',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3.5" data-testid="message-channel-drawer">
      <Alert
        v-if="submitError"
        data-testid="message-channel-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 7 }" />

      <template v-else-if="!detailLoadFailed">
        <div
          v-if="isEditMode && loadedDetail"
          class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
          data-testid="message-channel-readonly-meta"
        >
          <span class="inline-flex items-center gap-1.5">
            <span>渠道编码（不可变）：</span>
            <code class="text-foreground font-mono">{{
              loadedDetail.channelCode
            }}</code>
          </span>
          <span class="inline-flex items-center gap-2">
            <span>通道类型：</span>
            <Tag color="processing">{{ loadedDetail.channelType }}</Tag>
          </span>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              渠道名称 <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.channelName"
              allow-clear
              data-testid="message-channel-name-input"
              :maxlength="120"
              placeholder="例如：运维告警企微群"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              渠道编码 <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.channelCode"
              allow-clear
              class="font-mono"
              data-testid="message-channel-code-input"
              :disabled="isEditMode"
              :maxlength="64"
              placeholder="小写字母/数字开头，如 ops_wecom"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            通道类型 <span class="text-destructive">*</span>
          </label>
          <Select
            class="w-full"
            data-testid="message-channel-type-select"
            :disabled="isEditMode"
            :options="CHANNEL_TYPE_OPTIONS.map((item) => ({ ...item }))"
            :value="formState.channelType"
            @change="
              (val) => handleChannelTypeChange(val as MessageChannelType)
            "
          />
        </div>

        <template v-if="isRobot">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              Webhook 地址
              <span v-if="!isEditMode" class="text-destructive">*</span>
            </label>
            <InputPassword
              v-model:value="formState.webhookUrl"
              autocomplete="new-password"
              data-testid="message-channel-webhook-url-input"
              :placeholder="
                isEditMode && secretStatus?.webhookUrlConfigured
                  ? `已配置（${secretStatus.webhookUrlMasked || '已加密存储'}），留空保持不变`
                  : '请输入官方 https:// Webhook 完整地址'
              "
            />
            <span
              v-if="isEditMode && secretStatus?.webhookUrlConfigured"
              class="text-muted-foreground text-xs"
            >
              当前已存脱敏摘要：<code class="font-mono">{{
                secretStatus.webhookUrlMasked
              }}</code>
            </span>
          </div>

          <div
            v-if="formState.channelType !== 'WECOM'"
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">加签密钥</label>
            <InputPassword
              v-model:value="formState.webhookSecret"
              autocomplete="new-password"
              data-testid="message-channel-webhook-secret-input"
              :disabled="formState.clearWebhookSecret"
              :placeholder="
                isEditMode && secretStatus?.webhookSecretConfigured
                  ? '已配置（留空保持不变）'
                  : '可选，如钉钉 SEC 开头密钥或飞书签名密钥'
              "
            />
            <Checkbox
              v-if="isEditMode && secretStatus?.webhookSecretConfigured"
              v-model:checked="formState.clearWebhookSecret"
            >
              清除已有加签密钥
            </Checkbox>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                每分钟限流
              </label>
              <InputNumber
                v-model:value="formState.permitsPerMinute"
                class="w-full"
                :max="10000"
                :min="1"
                placeholder="企微/钉钉建议 20"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                每秒突发令牌
              </label>
              <InputNumber
                v-model:value="formState.burstPermitsPerSecond"
                class="w-full"
                :max="1000"
                :min="1"
                placeholder="可选"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                连接超时 (ms)
              </label>
              <InputNumber
                v-model:value="formState.connectTimeoutMs"
                class="w-full"
                :max="60000"
                :min="500"
                :step="500"
                placeholder="可选"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                读取超时 (ms)
              </label>
              <InputNumber
                v-model:value="formState.readTimeoutMs"
                class="w-full"
                :max="60000"
                :min="500"
                :step="500"
                placeholder="可选"
              />
            </div>
          </div>
        </template>

        <template v-else-if="formState.channelType === 'SMS'">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                短信云厂商 <span class="text-destructive">*</span>
              </label>
              <Select
                v-model:value="formState.supplier"
                class="w-full"
                data-testid="message-channel-sms-supplier-select"
                option-filter-prop="label"
                :options="SMS_SUPPLIER_OPTIONS.map((item) => ({ ...item }))"
                show-search
              />
            </div>

            <div
              v-if="formState.supplier === 'CUSTOM'"
              class="flex flex-col gap-1.5"
            >
              <label class="text-foreground text-xs font-medium">
                自定义驱动标识 <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.providerCode"
                allow-clear
                class="font-mono"
                data-testid="message-channel-sms-provider-code-input"
                placeholder="输入后端 SPI 驱动 providerCode"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                AccessKeyId
              </label>
              <Input
                v-model:value="formState.accessKeyId"
                allow-clear
                class="font-mono"
                placeholder="云厂商 AccessKeyId"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                短信签名
              </label>
              <Input
                v-model:value="formState.signName"
                allow-clear
                placeholder="例如：阿腾科技"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              AccessKeySecret
              <span
                v-if="!isEditMode && formState.supplier !== 'CUSTOM'"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <InputPassword
              v-model:value="formState.accessKeySecret"
              autocomplete="new-password"
              data-testid="message-channel-sms-secret-input"
              :disabled="formState.clearAccessKeySecret"
              :placeholder="
                isEditMode && secretStatus?.accessKeySecretConfigured
                  ? '已配置（留空保持不变）'
                  : '请输入云厂商 AccessKeySecret'
              "
            />
            <Checkbox
              v-if="isEditMode && secretStatus?.accessKeySecretConfigured"
              v-model:checked="formState.clearAccessKeySecret"
            >
              清除已有 AccessKeySecret
            </Checkbox>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                默认厂商模板 ID
              </label>
              <Input
                v-model:value="formState.defaultTemplateId"
                allow-clear
                class="font-mono"
                placeholder="如 SMS_123456789"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                每日发送上限
              </label>
              <InputNumber
                v-model:value="formState.dailyQuota"
                class="w-full"
                :max="10000000"
                :min="0"
                placeholder="0 表示继承全局默认"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                应用 AppId
              </label>
              <Input
                v-model:value="formState.appId"
                allow-clear
                placeholder="腾讯云等厂商必填"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                地域 Region
              </label>
              <Input
                v-model:value="formState.region"
                allow-clear
                placeholder="可选，如 cn-hangzhou"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              自定义 Endpoint
            </label>
            <Input
              v-model:value="formState.endpoint"
              allow-clear
              placeholder="可选，专有云或特定网关接入点"
            />
          </div>
        </template>

        <template v-else>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                SMTP 主机 <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.host"
                allow-clear
                class="font-mono"
                data-testid="message-channel-email-host-input"
                placeholder="例如：smtp.example.com"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                SMTP 端口 <span class="text-destructive">*</span>
              </label>
              <InputNumber
                v-model:value="formState.port"
                class="w-full"
                data-testid="message-channel-email-port-input"
                :max="65535"
                :min="1"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                认证模式
              </label>
              <Select
                v-model:value="formState.authMode"
                class="w-full"
                :options="EMAIL_AUTH_MODE_OPTIONS.map((item) => ({ ...item }))"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                认证用户名
              </label>
              <Input
                v-model:value="formState.username"
                allow-clear
                placeholder="通常为发件邮箱账号"
              />
            </div>
          </div>

          <div
            v-if="
              formState.authMode === 'AUTO' || formState.authMode === 'PASSWORD'
            "
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">
              SMTP 口令 / 授权码
              <span
                v-if="!isEditMode && formState.authMode === 'PASSWORD'"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <InputPassword
              v-model:value="formState.password"
              autocomplete="new-password"
              data-testid="message-channel-email-password-input"
              :disabled="formState.clearPassword"
              :placeholder="
                isEditMode && secretStatus?.passwordConfigured
                  ? '已配置（留空保持不变）'
                  : '请输入 SMTP 密码或授权码'
              "
            />
            <Checkbox
              v-if="isEditMode && secretStatus?.passwordConfigured"
              v-model:checked="formState.clearPassword"
            >
              清除已有 SMTP 口令
            </Checkbox>
          </div>

          <div
            v-if="
              formState.authMode === 'AUTO' || formState.authMode === 'XOAUTH2'
            "
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">
              XOAUTH2 访问令牌
              <span
                v-if="!isEditMode && formState.authMode === 'XOAUTH2'"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <InputPassword
              v-model:value="formState.accessToken"
              autocomplete="new-password"
              data-testid="message-channel-email-token-input"
              :disabled="formState.clearAccessToken"
              :placeholder="
                isEditMode && secretStatus?.accessTokenConfigured
                  ? '已配置（留空保持不变）'
                  : '可选，OAuth2 访问令牌'
              "
            />
            <Checkbox
              v-if="isEditMode && secretStatus?.accessTokenConfigured"
              v-model:checked="formState.clearAccessToken"
            >
              清除已有 XOAUTH2 令牌
            </Checkbox>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                默认发件邮箱
              </label>
              <Input
                v-model:value="formState.defaultFrom"
                allow-clear
                placeholder="noreply@example.com"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                发件人昵称
              </label>
              <Input
                v-model:value="formState.defaultFromName"
                allow-clear
                placeholder="系统通知中心"
              />
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-foreground text-xs font-medium">启用 SSL</span>
              <Switch
                v-model:checked="formState.ssl"
                aria-label="启用 SMTP SSL 加密"
              />
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <span class="text-foreground text-xs font-medium">
                启用 STARTTLS
              </span>
              <Switch
                v-model:checked="formState.starttls"
                aria-label="启用 SMTP STARTTLS"
              />
            </div>
          </div>
        </template>

        <div
          class="border-border bg-muted/30 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-foreground text-xs font-medium">默认渠道</span>
            <Switch
              aria-label="设为同通道默认渠道"
              :checked="formState.isDefault === 1"
              @change="(val) => (formState.isDefault = val ? 1 : 0)"
            />
          </div>

          <div
            v-if="showPlatformSharedSwitch"
            class="flex items-center justify-between gap-2"
          >
            <span class="text-foreground text-xs font-medium">平台共享</span>
            <Switch
              aria-label="允许作为平台共享兜底渠道"
              :checked="formState.platformShared === 1"
              data-testid="message-channel-platform-shared-switch"
              @change="(val) => (formState.platformShared = val ? 1 : 0)"
            />
          </div>

          <div
            v-if="!isEditMode"
            class="flex items-center justify-between gap-2"
          >
            <span class="text-foreground text-xs font-medium">初始状态</span>
            <Switch
              aria-label="初始启用状态"
              :checked="formState.status === 0"
              checked-children="启用"
              un-checked-children="停用"
              @change="(val) => (formState.status = val ? 0 : 1)"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">备注说明</label>
          <TextArea
            v-model:value="formState.remark"
            :maxlength="500"
            placeholder="可选，记录渠道负责人或使用范围"
            :rows="2"
            show-count
          />
        </div>

        <section
          aria-label="渠道连通性测试面板"
          class="border-border bg-muted/30 flex flex-col gap-2.5 rounded-md border p-3"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-foreground m-0 text-sm font-semibold">
                测试连通性 / 试发
              </h3>
              <p class="text-muted-foreground m-0 mt-0.5 text-xs">
                {{
                  isEditMode
                    ? '未重填密钥时自动合并库内密文执行测试并写入测试台账'
                    : '无需提前保存，直接使用当前表单草稿发起探针或试发测试'
                }}
              </p>
            </div>
            <Button
              data-testid="message-channel-test-btn"
              :loading="testing"
              size="small"
              type="primary"
              variant="outlined"
              @click="handleTestConnection"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:connection" />
              </template>
              测试连通性
            </Button>
          </div>

          <div
            v-if="formState.channelType === 'SMS'"
            class="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <Input
              v-model:value="testState.testReceiver"
              allow-clear
              aria-label="短信测试手机号"
              data-testid="message-channel-test-receiver-input"
              placeholder="测试手机号（必填）"
            />
            <Input
              v-model:value="testState.providerTemplateId"
              allow-clear
              aria-label="测试短信厂商模板 ID"
              class="font-mono"
              placeholder="厂商模板 ID（留空取默认）"
            />
            <TextArea
              v-model:value="testState.variablesText"
              aria-label="短信测试模板参数"
              class="sm:col-span-2"
              placeholder="可选模板参数（key=value 或 JSON，如 code=123456）"
              :rows="2"
            />
          </div>

          <div
            v-else-if="formState.channelType === 'EMAIL'"
            class="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <Input
              v-model:value="testState.testReceiver"
              allow-clear
              aria-label="测试收件邮箱"
              placeholder="可选收件邮箱（留空仅测 SMTP 握手）"
            />
            <Input
              v-model:value="testState.testSubject"
              allow-clear
              aria-label="测试邮件主题"
              placeholder="可选测试邮件主题"
            />
            <TextArea
              v-model:value="testState.testContent"
              aria-label="测试邮件正文"
              class="sm:col-span-2"
              placeholder="可选测试邮件正文"
              :rows="2"
            />
          </div>

          <TextArea
            v-else
            v-model:value="testState.testContent"
            aria-label="群机器人测试消息内容"
            placeholder="可选测试文本消息（留空发送默认连通性测试文案；已禁用 @all）"
            :rows="2"
          />

          <Alert
            v-if="testError"
            role="alert"
            show-icon
            :title="testError"
            type="error"
            variant="outlined"
          />

          <div
            v-if="testResult"
            aria-live="polite"
            class="border-border bg-card flex flex-col gap-1.5 rounded-md border px-3 py-2 text-xs"
            data-testid="message-channel-test-result"
            role="status"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <Tag :color="testResult.success ? 'success' : 'error'">
                  {{ testResult.success ? '连通性测试通过' : '测试未通过' }}
                </Tag>
                <span class="text-muted-foreground tabular-nums">
                  耗时 {{ formatDurationMs(testResult.durationMs) }}
                </span>
              </div>
              <span class="text-muted-foreground font-mono">
                台账 ID: {{ testResult.logId }}
              </span>
            </div>
            <div v-if="testResult.errorMessage" class="text-destructive">
              {{ testResult.errorMessage }}
            </div>
            <div
              v-if="testResult.providerMsgId"
              class="text-muted-foreground font-mono"
            >
              回执 ID: {{ testResult.providerMsgId }}
            </div>
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          取消
        </Button>
        <Button
          v-if="!detailLoadFailed"
          data-testid="message-channel-form-submit"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存修改' : '创建渠道' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
