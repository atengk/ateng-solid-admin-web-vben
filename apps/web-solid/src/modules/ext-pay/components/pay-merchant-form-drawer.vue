<script lang="ts" setup>
import type {
  PayChannelType,
  PayMerchantCreateRequest,
  PayMerchantDetailVO,
  PayMerchantPublicConfig,
  PayMerchantSecretConfig,
  PayMerchantUpdateRequest,
  PaySecretFieldName,
  PayWechatVerifyMode,
} from '../api/pay';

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
  RadioButton,
  RadioGroup,
  Select,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createPayMerchantApi,
  getPayMerchantDetailApi,
  updatePayMerchantApi,
} from '../api/pay';
import {
  ALIPAY_PROD_GATEWAY_URL,
  ALIPAY_SANDBOX_GATEWAY_URL,
  APP_PAY_APP_ID_PATTERN,
  copyTextToClipboard,
  countUtf8Bytes,
  MERCHANT_CODE_PATTERN,
  PAY_CHANNEL_OPTIONS,
  resolvePayChannelMeta,
} from '../pay-helper';

/**
 * VBen 支付商户新建与编辑只写/掩码抽屉（680px）：
 * 严格按租户隔离（无跨租户平台共享选项），创建态锁定渠道类型与商户编码，
 * 编辑态所有敏感凭据置空并展示已配置徽标/掩码与可选清除复选，
 * 微信/支付宝验签与证书模式切换时明确提示将清理废弃模式的旧密文。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface PayMerchantFormDrawerData {
  merchantId?: string;
  mode: 'create' | 'edit';
}

defineOptions({ name: 'PayMerchantFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

interface MerchantFormState {
  alipayAppId: string;
  alipayCertContent: string;
  alipayPublicKey: string;
  alipayRootCertContent: string;
  apiV3Key: string;
  appCertContent: string;
  certMode: boolean;
  channelType: PayChannelType;
  defaultExpireMinutes: number | undefined;
  enabled: boolean;
  isDefault: boolean;
  mchId: string;
  merchantCode: string;
  merchantName: string;
  merchantSerialNumber: string;
  mockSecret: string;
  notifyBaseUrl: string;
  privateKey: string;
  privateKeyPem: string;
  remark: string;
  returnUrl: string;
  serverUrl: string;
  signType: string;
  verifyMode: PayWechatVerifyMode;
  wechatAppId: string;
  wechatAppPayAppId: string;
  wechatPayPublicKey: string;
  wechatPayPublicKeyId: string;
}

function createInitialFormState(): MerchantFormState {
  return {
    alipayAppId: '',
    alipayCertContent: '',
    alipayPublicKey: '',
    alipayRootCertContent: '',
    apiV3Key: '',
    appCertContent: '',
    certMode: false,
    channelType: 'WECHAT_PAY',
    defaultExpireMinutes: 30,
    enabled: true,
    isDefault: false,
    mchId: '',
    merchantCode: '',
    merchantName: '',
    merchantSerialNumber: '',
    mockSecret: '',
    notifyBaseUrl: '',
    privateKey: '',
    privateKeyPem: '',
    remark: '',
    returnUrl: '',
    serverUrl: ALIPAY_PROD_GATEWAY_URL,
    signType: 'RSA2',
    verifyMode: 'PUBLIC_KEY',
    wechatAppId: '',
    wechatAppPayAppId: '',
    wechatPayPublicKey: '',
    wechatPayPublicKeyId: '',
  };
}

function createInitialClearFlags(): Record<PaySecretFieldName, boolean> {
  return {
    alipayCertContent: false,
    alipayPublicKey: false,
    alipayRootCertContent: false,
    apiV3Key: false,
    appCertContent: false,
    mockSecret: false,
    privateKey: false,
    privateKeyPem: false,
    wechatPayPublicKey: false,
  };
}

const formState = reactive<MerchantFormState>(createInitialFormState());
const clearFlags = reactive<Record<PaySecretFieldName, boolean>>(
  createInitialClearFlags(),
);

const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<null | PayMerchantDetailVO>(null);
const initialWechatVerifyMode = ref<null | PayWechatVerifyMode>(null);
const initialAlipayCertMode = ref<boolean | null>(null);
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
let openSeq = 0;

const isEditMode = computed(() => mode.value === 'edit');
const secretStatus = computed(() => loadedDetail.value?.secretStatus);
const apiV3KeyBytes = computed(() => countUtf8Bytes(formState.apiV3Key));

const showWechatModeSwitchWarning = computed(() => {
  if (!isEditMode.value || formState.channelType !== 'WECHAT_PAY') {
    return false;
  }
  if (
    initialWechatVerifyMode.value &&
    formState.verifyMode !== initialWechatVerifyMode.value
  ) {
    return true;
  }
  return (
    formState.verifyMode === 'AUTO_CERT' &&
    Boolean(secretStatus.value?.wechatPayPublicKeyConfigured)
  );
});

const showAlipayModeSwitchWarning = computed(() => {
  if (!isEditMode.value || formState.channelType !== 'ALIPAY') {
    return false;
  }
  if (
    initialAlipayCertMode.value !== null &&
    formState.certMode !== initialAlipayCertMode.value
  ) {
    return true;
  }
  if (
    formState.certMode &&
    Boolean(secretStatus.value?.alipayPublicKeyConfigured)
  ) {
    return true;
  }
  return (
    !formState.certMode &&
    Boolean(
      secretStatus.value?.appCertConfigured ||
      secretStatus.value?.alipayCertConfigured ||
      secretStatus.value?.alipayRootCertConfigured,
    )
  );
});

function resetState(): void {
  openSeq += 1;
  Object.assign(formState, createInitialFormState());
  Object.assign(clearFlags, createInitialClearFlags());
  mode.value = 'create';
  editingId.value = '';
  loadedDetail.value = null;
  initialWechatVerifyMode.value = null;
  initialAlipayCertMode.value = null;
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
}

function applyDetailToForm(detail: PayMerchantDetailVO): void {
  loadedDetail.value = detail;
  formState.merchantName = detail.merchantName ?? '';
  formState.merchantCode = detail.merchantCode ?? '';
  formState.channelType = detail.channelType;
  formState.isDefault = Boolean(detail.isDefault);
  formState.enabled = Boolean(detail.enabled);
  formState.remark = detail.remark ?? '';

  const pub = detail.publicConfig ?? {};
  formState.notifyBaseUrl = pub.notifyBaseUrl ?? '';

  const wechatMode: PayWechatVerifyMode =
    pub.verifyMode === 'AUTO_CERT' ? 'AUTO_CERT' : 'PUBLIC_KEY';
  formState.wechatAppId = pub.appId ?? detail.appId ?? '';
  formState.wechatAppPayAppId = pub.appPayAppId ?? '';
  formState.mchId = pub.mchId ?? detail.externalMchId ?? '';
  formState.merchantSerialNumber = pub.merchantSerialNumber ?? '';
  formState.verifyMode = wechatMode;
  formState.wechatPayPublicKeyId = pub.wechatPayPublicKeyId ?? '';
  initialWechatVerifyMode.value =
    detail.channelType === 'WECHAT_PAY' ? wechatMode : null;

  const certMode = Boolean(pub.certMode);
  formState.alipayAppId = pub.appId ?? detail.appId ?? '';
  formState.signType = pub.signType ?? 'RSA2';
  formState.certMode = certMode;
  formState.serverUrl = pub.serverUrl ?? ALIPAY_PROD_GATEWAY_URL;
  formState.returnUrl = pub.returnUrl ?? '';
  initialAlipayCertMode.value =
    detail.channelType === 'ALIPAY' ? certMode : null;

  formState.defaultExpireMinutes = pub.defaultExpireMinutes ?? 30;

  // 编辑态所有敏感凭据严格保持为空，零明文回显
  formState.privateKeyPem = '';
  formState.apiV3Key = '';
  formState.wechatPayPublicKey = '';
  formState.privateKey = '';
  formState.alipayPublicKey = '';
  formState.appCertContent = '';
  formState.alipayCertContent = '';
  formState.alipayRootCertContent = '';
  formState.mockSecret = '';
  Object.assign(clearFlags, createInitialClearFlags());
}

async function prepareDrawer(data?: PayMerchantFormDrawerData): Promise<void> {
  resetState();
  const nextMode = data?.mode === 'edit' ? 'edit' : 'create';
  mode.value = nextMode;
  drawerApi.setState({
    title: nextMode === 'edit' ? '编辑支付商户配置' : '新增支付商户配置',
  });
  if (nextMode !== 'edit') {
    return;
  }
  const targetId = data?.merchantId?.trim() ?? '';
  if (!targetId) {
    detailLoadFailed.value = true;
    submitError.value = '缺少支付商户主键，无法加载详情';
    return;
  }
  editingId.value = targetId;
  const currentSeq = openSeq;
  detailLoading.value = true;
  try {
    const detail = await getPayMerchantDetailApi(targetId);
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
      '加载支付商户详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function handleChannelTypeChange(nextType: PayChannelType): void {
  formState.channelType = nextType;
  Object.assign(clearFlags, createInitialClearFlags());
  submitError.value = '';
}

function fillAlipayGateway(url: string): void {
  formState.serverUrl = url;
}

async function handleCopyNotifyUrl(): Promise<void> {
  const notifyUrl = loadedDetail.value?.notifyUrl?.trim();
  if (!notifyUrl) {
    return;
  }
  const copied = await copyTextToClipboard(notifyUrl);
  if (copied) {
    message.success('已复制完整异步回调地址');
  } else {
    message.warning('剪贴板不可用，请手动选择复制回调地址');
  }
}

function trimOrNull(value?: null | string): null | string {
  const trimmed = value?.trim();
  return trimmed || null;
}

function validateForm(): null | string {
  const name = formState.merchantName.trim();
  if (!name) {
    return '请输入商户名称';
  }
  if (name.length > 120) {
    return '商户名称长度不能超过 120 个字符';
  }
  if (!isEditMode.value) {
    const code = formState.merchantCode.trim();
    if (!code) {
      return '请输入商户编码';
    }
    if (!MERCHANT_CODE_PATTERN.test(code)) {
      return '商户编码须以字母或数字开头，仅限字母、数字、点、下划线或连字符';
    }
  }

  if (formState.channelType === 'WECHAT_PAY') {
    if (!formState.wechatAppId.trim()) {
      return '请输入微信应用 AppId';
    }
    const trimmedAppPayAppId = formState.wechatAppPayAppId.trim();
    if (trimmedAppPayAppId) {
      if (trimmedAppPayAppId.length > 64) {
        return 'App 支付附加 AppID 长度不能超过 64 个字符';
      }
      if (!APP_PAY_APP_ID_PATTERN.test(trimmedAppPayAppId)) {
        return 'App 支付附加 AppID 须以字母或数字开头，仅限字母、数字、点、下划线或连字符';
      }
    }
    if (!formState.mchId.trim()) {
      return '请输入微信直连商户号 mchId';
    }
    if (!formState.merchantSerialNumber.trim()) {
      return '请输入商户 API 证书序列号';
    }
    if (
      formState.verifyMode === 'PUBLIC_KEY' &&
      !formState.wechatPayPublicKeyId.trim()
    ) {
      return '请输入微信支付平台公钥 ID';
    }
    const needPrivKey =
      !isEditMode.value ||
      clearFlags.privateKeyPem ||
      !secretStatus.value?.privateKeyPemConfigured;
    if (needPrivKey && !formState.privateKeyPem.trim()) {
      return '请输入 PKCS#8 格式微信商户私钥 PEM';
    }
    const trimmedApiV3 = formState.apiV3Key.trim();
    if (trimmedApiV3) {
      if (countUtf8Bytes(trimmedApiV3) !== 32) {
        return '微信 APIv3 密钥长度必须严格为 32 字节';
      }
    } else if (
      !isEditMode.value ||
      clearFlags.apiV3Key ||
      !secretStatus.value?.apiV3KeyConfigured
    ) {
      return '请输入 32 字节微信 APIv3 密钥';
    }
    const needPubKey =
      formState.verifyMode === 'PUBLIC_KEY' &&
      (!isEditMode.value ||
        clearFlags.wechatPayPublicKey ||
        !secretStatus.value?.wechatPayPublicKeyConfigured);
    if (needPubKey && !formState.wechatPayPublicKey.trim()) {
      return '请输入微信支付平台公钥 PEM';
    }
  } else if (formState.channelType === 'ALIPAY') {
    if (!formState.alipayAppId.trim()) {
      return '请输入支付宝应用 AppId';
    }
    const needAlipayPriv =
      !isEditMode.value ||
      clearFlags.privateKey ||
      !secretStatus.value?.privateKeyConfigured;
    if (needAlipayPriv && !formState.privateKey.trim()) {
      return '请输入 PKCS#8 格式支付宝应用私钥';
    }
    if (formState.certMode) {
      if (
        (!isEditMode.value ||
          clearFlags.appCertContent ||
          !secretStatus.value?.appCertConfigured) &&
        !formState.appCertContent.trim()
      ) {
        return '请粘贴应用公钥证书 PEM 内容';
      }
      if (
        (!isEditMode.value ||
          clearFlags.alipayCertContent ||
          !secretStatus.value?.alipayCertConfigured) &&
        !formState.alipayCertContent.trim()
      ) {
        return '请粘贴支付宝公钥证书 PEM 内容';
      }
      if (
        (!isEditMode.value ||
          clearFlags.alipayRootCertContent ||
          !secretStatus.value?.alipayRootCertConfigured) &&
        !formState.alipayRootCertContent.trim()
      ) {
        return '请粘贴支付宝根证书 PEM 内容';
      }
    } else if (
      (!isEditMode.value ||
        clearFlags.alipayPublicKey ||
        !secretStatus.value?.alipayPublicKeyConfigured) &&
      !formState.alipayPublicKey.trim()
    ) {
      return '请输入支付宝公钥内容';
    }
  } else if (
    isEditMode.value &&
    clearFlags.mockSecret &&
    !formState.mockSecret.trim()
  ) {
    return '清除原密钥后必须填写新的 MOCK 签名密钥';
  }

  if (formState.remark.trim().length > 500) {
    return '备注长度不能超过 500 个字符';
  }
  return null;
}

function buildPublicConfig(): PayMerchantPublicConfig {
  const notifyBaseUrl = trimOrNull(formState.notifyBaseUrl);
  if (formState.channelType === 'WECHAT_PAY') {
    return {
      appId: trimOrNull(formState.wechatAppId),
      appPayAppId: trimOrNull(formState.wechatAppPayAppId),
      mchId: trimOrNull(formState.mchId),
      merchantSerialNumber: trimOrNull(formState.merchantSerialNumber),
      notifyBaseUrl,
      verifyMode: formState.verifyMode,
      wechatPayPublicKeyId:
        formState.verifyMode === 'PUBLIC_KEY'
          ? trimOrNull(formState.wechatPayPublicKeyId)
          : null,
    };
  }
  if (formState.channelType === 'ALIPAY') {
    return {
      appId: trimOrNull(formState.alipayAppId),
      certMode: formState.certMode,
      notifyBaseUrl,
      returnUrl: trimOrNull(formState.returnUrl),
      serverUrl: trimOrNull(formState.serverUrl) ?? ALIPAY_PROD_GATEWAY_URL,
      signType: trimOrNull(formState.signType) ?? 'RSA2',
    };
  }
  return {
    defaultExpireMinutes: formState.defaultExpireMinutes ?? null,
    notifyBaseUrl,
  };
}

function buildSecretConfig(): PayMerchantSecretConfig {
  if (formState.channelType === 'WECHAT_PAY') {
    return {
      apiV3Key: trimOrNull(formState.apiV3Key),
      privateKeyPem: trimOrNull(formState.privateKeyPem),
      wechatPayPublicKey:
        formState.verifyMode === 'PUBLIC_KEY'
          ? trimOrNull(formState.wechatPayPublicKey)
          : null,
    };
  }
  if (formState.channelType === 'ALIPAY') {
    return {
      alipayCertContent: formState.certMode
        ? trimOrNull(formState.alipayCertContent)
        : null,
      alipayPublicKey: formState.certMode
        ? null
        : trimOrNull(formState.alipayPublicKey),
      alipayRootCertContent: formState.certMode
        ? trimOrNull(formState.alipayRootCertContent)
        : null,
      appCertContent: formState.certMode
        ? trimOrNull(formState.appCertContent)
        : null,
      privateKey: trimOrNull(formState.privateKey),
    };
  }
  return {
    mockSecret: trimOrNull(formState.mockSecret),
  };
}

function buildClearSecretFields(): PaySecretFieldName[] {
  let candidates: Array<[PaySecretFieldName, boolean, string]>;
  if (formState.channelType === 'WECHAT_PAY') {
    candidates = [
      ['privateKeyPem', clearFlags.privateKeyPem, formState.privateKeyPem],
      ['apiV3Key', clearFlags.apiV3Key, formState.apiV3Key],
      [
        'wechatPayPublicKey',
        clearFlags.wechatPayPublicKey,
        formState.wechatPayPublicKey,
      ],
    ];
  } else if (formState.channelType === 'ALIPAY') {
    candidates = [
      ['privateKey', clearFlags.privateKey, formState.privateKey],
      [
        'alipayPublicKey',
        clearFlags.alipayPublicKey,
        formState.alipayPublicKey,
      ],
      ['appCertContent', clearFlags.appCertContent, formState.appCertContent],
      [
        'alipayCertContent',
        clearFlags.alipayCertContent,
        formState.alipayCertContent,
      ],
      [
        'alipayRootCertContent',
        clearFlags.alipayRootCertContent,
        formState.alipayRootCertContent,
      ],
    ];
  } else {
    candidates = [['mockSecret', clearFlags.mockSecret, formState.mockSecret]];
  }
  return candidates
    .filter(([, cleared, rawValue]) => cleared && !rawValue.trim())
    .map(([field]) => field);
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

  const publicConfig = buildPublicConfig();
  const secretConfig = buildSecretConfig();

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (isEditMode.value) {
      const clearSecretFields = buildClearSecretFields();
      const payload: PayMerchantUpdateRequest = {
        clearSecretFields:
          clearSecretFields.length > 0 ? clearSecretFields : undefined,
        isDefault: formState.isDefault,
        merchantName: formState.merchantName.trim(),
        publicConfig,
        remark: trimOrNull(formState.remark),
        secretConfig,
      };
      await updatePayMerchantApi(editingId.value, payload);
      message.success('已保存支付商户配置');
    } else {
      const payload: PayMerchantCreateRequest = {
        channelType: formState.channelType,
        enabled: formState.enabled,
        isDefault: formState.isDefault,
        merchantCode: formState.merchantCode.trim(),
        merchantName: formState.merchantName.trim(),
        publicConfig,
        remark: trimOrNull(formState.remark),
        secretConfig,
      };
      await createPayMerchantApi(payload);
      message.success('已创建支付商户');
    }
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存支付商户配置失败，请检查输入'
        : '创建支付商户失败，请检查输入',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<PayMerchantFormDrawerData>({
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
  title: '新增支付商户配置',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3.5" data-testid="pay-merchant-drawer">
      <Alert
        v-if="submitError"
        data-testid="pay-merchant-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 8 }" />

      <template v-else-if="!detailLoadFailed">
        <div
          v-if="isEditMode && loadedDetail"
          class="border-border bg-muted/40 text-muted-foreground flex flex-col gap-2 rounded-md border p-3 text-xs"
          data-testid="pay-merchant-readonly-meta"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5">
              <span>商户编码（不可变）：</span>
              <code class="text-foreground font-mono">{{
                loadedDetail.merchantCode
              }}</code>
            </span>
            <span class="inline-flex items-center gap-2">
              <span>支付渠道：</span>
              <Tag
                :color="resolvePayChannelMeta(loadedDetail.channelType).color"
              >
                {{ resolvePayChannelMeta(loadedDetail.channelType).label }}
              </Tag>
            </span>
          </div>
          <div class="flex flex-col gap-1">
            <span>完整异步回调 URL（只读，请配置至渠道商户后台）：</span>
            <div class="flex items-center gap-2">
              <Input
                class="font-mono"
                readonly
                size="small"
                :value="loadedDetail.notifyUrl"
              />
              <Button
                aria-label="复制完整异步回调 URL"
                html-type="button"
                size="small"
                variant="outlined"
                @click="handleCopyNotifyUrl"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:copy-document" />
                </template>
                复制
              </Button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              商户名称 <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.merchantName"
              allow-clear
              :maxlength="120"
              placeholder="例如：商城直连微信主商户"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              商户编码 <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.merchantCode"
              allow-clear
              class="font-mono"
              :disabled="isEditMode"
              :maxlength="64"
              placeholder="租户内唯一且创建后不可变，如 wechat_main"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            支付渠道类型 <span class="text-destructive">*</span>
          </label>
          <Select
            class="w-full"
            data-testid="pay-merchant-channel-select"
            :disabled="isEditMode"
            :options="
              PAY_CHANNEL_OPTIONS.map((item) => ({
                label: item.label,
                value: item.value,
              }))
            "
            :value="formState.channelType"
            @change="(val) => handleChannelTypeChange(val as PayChannelType)"
          />
        </div>

        <!-- 微信支付直连双模配置 -->
        <template v-if="formState.channelType === 'WECHAT_PAY'">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                应用 AppId <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.wechatAppId"
                allow-clear
                class="font-mono"
                placeholder="例如：wx1234567890abcdef"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                直连商户号 <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.mchId"
                allow-clear
                class="font-mono"
                placeholder="微信商户平台 10 位 mchId"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label
              class="text-foreground text-xs font-medium"
              for="pay-merchant-wechat-app-pay-appid"
            >
              App 支付附加 AppID（可选）
            </label>
            <Input
              id="pay-merchant-wechat-app-pay-appid"
              v-model:value="formState.wechatAppPayAppId"
              allow-clear
              autocapitalize="none"
              autocorrect="off"
              class="font-mono"
              data-testid="pay-merchant-wechat-app-pay-appid-input"
              :maxlength="64"
              placeholder="可选，原生移动应用 AppID（如 wx9876543210fedcba）"
              spellcheck="false"
            />
            <span class="text-muted-foreground text-xs">
              同一微信商户号同时支持小程序与原生 App 支付时填写；留空自动回退主
              AppId。
            </span>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              证书序列号 <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.merchantSerialNumber"
              allow-clear
              class="font-mono"
              placeholder="商户 API 证书序列号"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">验签模式</label>
            <RadioGroup
              v-model:value="formState.verifyMode"
              button-style="solid"
              @change="submitError = ''"
            >
              <RadioButton value="PUBLIC_KEY">平台公钥模式（推荐）</RadioButton>
              <RadioButton value="AUTO_CERT">自动平台证书模式</RadioButton>
            </RadioGroup>
          </div>

          <Alert
            v-if="showWechatModeSwitchWarning"
            data-testid="pay-merchant-mode-switch-tip"
            show-icon
            title="切换验签模式并保存后，服务端将自动清理废弃模式的旧密文（切至自动平台证书会清除原平台公钥）。"
            type="warning"
            variant="outlined"
          />

          <div
            v-if="formState.verifyMode === 'PUBLIC_KEY'"
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">
              平台公钥 ID <span class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.wechatPayPublicKeyId"
              allow-clear
              class="font-mono"
              placeholder="如 PUB_KEY_ID_..."
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              商户私钥 PEM
              <span
                v-if="!isEditMode || !secretStatus?.privateKeyPemConfigured"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <div
              v-if="isEditMode && secretStatus?.privateKeyPemConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原凭据不变）</Tag>
                <code v-if="secretStatus.privateKeyPemMasked" class="font-mono">
                  {{ secretStatus.privateKeyPemMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.privateKeyPem">
                清除旧私钥
              </Checkbox>
            </div>
            <TextArea
              v-model:value="formState.privateKeyPem"
              autocomplete="new-password"
              class="font-mono"
              :disabled="clearFlags.privateKeyPem"
              placeholder="须为 PKCS#8 格式（-----BEGIN PRIVATE KEY-----），不支持 PKCS#1"
              :rows="3"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              APIv3 密钥
              <span
                v-if="!isEditMode || !secretStatus?.apiV3KeyConfigured"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <div
              v-if="isEditMode && secretStatus?.apiV3KeyConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原凭据不变）</Tag>
                <code v-if="secretStatus.apiV3KeyMasked" class="font-mono">
                  {{ secretStatus.apiV3KeyMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.apiV3Key">
                清除旧密钥
              </Checkbox>
            </div>
            <InputPassword
              v-model:value="formState.apiV3Key"
              autocomplete="new-password"
              class="font-mono"
              :disabled="clearFlags.apiV3Key"
              placeholder="严格 32 字节 UTF-8 字符串（仅写入，永不回显明文）"
            />
            <span
              v-if="formState.apiV3Key"
              class="text-xs tabular-nums"
              :class="
                apiV3KeyBytes === 32
                  ? 'text-muted-foreground'
                  : 'text-destructive'
              "
            >
              当前 UTF-8 字节数：{{ apiV3KeyBytes }} / 32
            </span>
          </div>

          <div
            v-if="formState.verifyMode === 'PUBLIC_KEY'"
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">
              平台公钥 PEM
              <span
                v-if="
                  !isEditMode || !secretStatus?.wechatPayPublicKeyConfigured
                "
                class="text-destructive"
              >
                *
              </span>
            </label>
            <div
              v-if="isEditMode && secretStatus?.wechatPayPublicKeyConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原凭据不变）</Tag>
                <code
                  v-if="secretStatus.wechatPayPublicKeyMasked"
                  class="font-mono"
                >
                  {{ secretStatus.wechatPayPublicKeyMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.wechatPayPublicKey">
                清除旧公钥
              </Checkbox>
            </div>
            <TextArea
              v-model:value="formState.wechatPayPublicKey"
              autocomplete="new-password"
              class="font-mono"
              :disabled="clearFlags.wechatPayPublicKey"
              placeholder="请粘贴微信支付平台公钥 PEM（-----BEGIN PUBLIC KEY-----）"
              :rows="3"
            />
          </div>
        </template>

        <!-- 支付宝直连双模配置 -->
        <template v-else-if="formState.channelType === 'ALIPAY'">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                应用 AppId <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.alipayAppId"
                allow-clear
                class="font-mono"
                placeholder="支付宝开放平台应用 AppId"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                签名算法
              </label>
              <Input
                v-model:value="formState.signType"
                allow-clear
                class="font-mono"
                placeholder="默认 RSA2"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">加签模式</label>
            <RadioGroup
              v-model:value="formState.certMode"
              button-style="solid"
              @change="submitError = ''"
            >
              <RadioButton :value="false">普通公钥模式</RadioButton>
              <RadioButton :value="true">公钥证书模式（三证）</RadioButton>
            </RadioGroup>
          </div>

          <Alert
            v-if="showAlipayModeSwitchWarning"
            data-testid="pay-merchant-mode-switch-tip"
            show-icon
            title="切换公钥/证书模式并保存后，服务端将自动清理废弃模式的旧密文与证书内容。"
            type="warning"
            variant="outlined"
          />

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">网关地址</label>
            <div class="flex flex-wrap items-center gap-2">
              <Input
                v-model:value="formState.serverUrl"
                allow-clear
                class="min-w-0 flex-1 font-mono"
                :placeholder="ALIPAY_PROD_GATEWAY_URL"
              />
              <Button
                html-type="button"
                size="small"
                variant="outlined"
                @click="fillAlipayGateway(ALIPAY_PROD_GATEWAY_URL)"
              >
                正式网关
              </Button>
              <Button
                html-type="button"
                size="small"
                variant="outlined"
                @click="fillAlipayGateway(ALIPAY_SANDBOX_GATEWAY_URL)"
              >
                沙箱网关
              </Button>
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              同步回跳 URL
            </label>
            <Input
              v-model:value="formState.returnUrl"
              allow-clear
              class="font-mono"
              placeholder="可选：PC 网页/H5 支付完成后回跳地址"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              应用私钥
              <span
                v-if="!isEditMode || !secretStatus?.privateKeyConfigured"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <div
              v-if="isEditMode && secretStatus?.privateKeyConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原凭据不变）</Tag>
                <code v-if="secretStatus.privateKeyMasked" class="font-mono">
                  {{ secretStatus.privateKeyMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.privateKey">
                清除旧私钥
              </Checkbox>
            </div>
            <TextArea
              v-model:value="formState.privateKey"
              autocomplete="new-password"
              class="font-mono"
              :disabled="clearFlags.privateKey"
              placeholder="请粘贴 PKCS#8 格式支付宝应用私钥（支持 Base64 或 PEM）"
              :rows="3"
            />
          </div>

          <div v-if="!formState.certMode" class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              支付宝公钥
              <span
                v-if="!isEditMode || !secretStatus?.alipayPublicKeyConfigured"
                class="text-destructive"
              >
                *
              </span>
            </label>
            <div
              v-if="isEditMode && secretStatus?.alipayPublicKeyConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原凭据不变）</Tag>
                <code
                  v-if="secretStatus.alipayPublicKeyMasked"
                  class="font-mono"
                >
                  {{ secretStatus.alipayPublicKeyMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.alipayPublicKey">
                清除旧公钥
              </Checkbox>
            </div>
            <TextArea
              v-model:value="formState.alipayPublicKey"
              autocomplete="new-password"
              class="font-mono"
              :disabled="clearFlags.alipayPublicKey"
              placeholder="请粘贴支付宝公钥内容"
              :rows="3"
            />
          </div>

          <template v-else>
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                应用公钥证书
                <span
                  v-if="!isEditMode || !secretStatus?.appCertConfigured"
                  class="text-destructive"
                >
                  *
                </span>
              </label>
              <div
                v-if="isEditMode && secretStatus?.appCertConfigured"
                class="flex items-center justify-between gap-2 text-xs"
              >
                <Tag color="success">已配置（留空保持原证书）</Tag>
                <Checkbox v-model:checked="clearFlags.appCertContent">
                  清除旧证书
                </Checkbox>
              </div>
              <TextArea
                v-model:value="formState.appCertContent"
                autocomplete="new-password"
                class="font-mono"
                :disabled="clearFlags.appCertContent"
                placeholder="请粘贴 appCertPublicKey PEM 内容"
                :rows="2"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                支付宝公钥证书
                <span
                  v-if="!isEditMode || !secretStatus?.alipayCertConfigured"
                  class="text-destructive"
                >
                  *
                </span>
              </label>
              <div
                v-if="isEditMode && secretStatus?.alipayCertConfigured"
                class="flex items-center justify-between gap-2 text-xs"
              >
                <Tag color="success">已配置（留空保持原证书）</Tag>
                <Checkbox v-model:checked="clearFlags.alipayCertContent">
                  清除旧证书
                </Checkbox>
              </div>
              <TextArea
                v-model:value="formState.alipayCertContent"
                autocomplete="new-password"
                class="font-mono"
                :disabled="clearFlags.alipayCertContent"
                placeholder="请粘贴 alipayCertPublicKey_RSA2 PEM 内容"
                :rows="2"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                支付宝根证书
                <span
                  v-if="!isEditMode || !secretStatus?.alipayRootCertConfigured"
                  class="text-destructive"
                >
                  *
                </span>
              </label>
              <div
                v-if="isEditMode && secretStatus?.alipayRootCertConfigured"
                class="flex items-center justify-between gap-2 text-xs"
              >
                <Tag color="success">已配置（留空保持原证书）</Tag>
                <Checkbox v-model:checked="clearFlags.alipayRootCertContent">
                  清除旧证书
                </Checkbox>
              </div>
              <TextArea
                v-model:value="formState.alipayRootCertContent"
                autocomplete="new-password"
                class="font-mono"
                :disabled="clearFlags.alipayRootCertContent"
                placeholder="请粘贴 alipayRootCert PEM 内容"
                :rows="2"
              />
            </div>
          </template>
        </template>

        <!-- MOCK 模拟通道 -->
        <template v-else>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                默认关单时限（分钟）
              </label>
              <InputNumber
                v-model:value="formState.defaultExpireMinutes"
                class="w-full"
                :max="1440"
                :min="1"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              HMAC 模拟密钥
            </label>
            <div
              v-if="isEditMode && secretStatus?.mockSecretConfigured"
              class="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span class="inline-flex items-center gap-1.5">
                <Tag color="success">已配置（留空保持原密钥不变）</Tag>
                <code v-if="secretStatus.mockSecretMasked" class="font-mono">
                  {{ secretStatus.mockSecretMasked }}
                </code>
              </span>
              <Checkbox v-model:checked="clearFlags.mockSecret">
                清除并重填
              </Checkbox>
            </div>
            <InputPassword
              v-model:value="formState.mockSecret"
              autocomplete="new-password"
              class="font-mono"
              placeholder="新增态留空将由服务端自动生成 32 位高强度 HMAC 密钥"
            />
          </div>
        </template>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            回调基址覆盖（可选）
          </label>
          <Input
            v-model:value="formState.notifyBaseUrl"
            allow-clear
            class="font-mono"
            placeholder="留空使用服务端全局 ext.pay.notify-base-url（如 https://pay.example.com）"
          />
        </div>

        <div
          class="border-border bg-muted/30 flex flex-wrap items-center gap-6 rounded-md border px-3 py-2.5 text-xs"
        >
          <label class="inline-flex items-center gap-2">
            <span class="text-foreground font-medium">设为默认商户</span>
            <Switch v-model:checked="formState.isDefault" size="small" />
          </label>
          <label v-if="!isEditMode" class="inline-flex items-center gap-2">
            <span class="text-foreground font-medium">创建后立即启用</span>
            <Switch v-model:checked="formState.enabled" size="small" />
          </label>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">备注</label>
          <TextArea
            v-model:value="formState.remark"
            :maxlength="500"
            placeholder="可选填写商户用途、结算账户说明或运维负责人"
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
          data-testid="pay-merchant-submit-btn"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存配置' : '创建商户' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
