<script lang="ts" setup>
import type {
  MemberClientChannelType,
  MemberClientCreateRequest,
  MemberClientUpdateRequest,
  MemberClientVO,
} from '../api/member';

import { computed, reactive, ref, watch } from 'vue';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputPassword,
  message,
  Select,
  Spin,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  createMemberClientApi,
  getMemberClientDetailApi,
  updateMemberClientApi,
} from '../api/member';
import {
  isAppleClientChannel,
  isMobileAppClientChannel,
  isPlatformTenantWorkspace,
  isWechatSecretClientChannel,
  MEMBER_CLIENT_CHANNEL_OPTIONS,
  validateAppleCredentialGroup,
  validateOptionalPublicConfigJson,
} from '../member-helper';

/**
 * VBen 终端应用新增与编辑只写掩码抽屉（600px）：
 * 编辑态锁定 channelType 与 appId 只读；按四渠道动态切换密钥表单：
 * WECHAT_MP/WECHAT_APP 维护 appSecret（新增必填、编辑留空保留原密文）；
 * APPLE 维护 Team ID / Key ID / .p8 私钥（全空仅验签或三项全填启用吊销）；
 * MOBILE_APP 零密钥逻辑外壳隐藏全部密钥项；
 * platformShared 开关仅在当前工作租户为平台租户 "0" 时渲染。
 *
 * @author Ateng
 * @since 2026-12-24
 */
defineOptions({ name: 'MemberClientFormDrawer' });

const props = defineProps<{
  clientId?: string;
  mode: 'create' | 'edit';
  open: boolean;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const tenantStore = useTenantStore();

const isEditMode = computed(() => props.mode === 'edit');
const drawerTitle = computed(() =>
  isEditMode.value ? '编辑终端应用配置' : '新增终端应用',
);
const canSetPlatformShared = computed(() =>
  isPlatformTenantWorkspace(tenantStore.activeTenantId),
);
const channelSelectOptions = MEMBER_CLIENT_CHANNEL_OPTIONS.map((item) => ({
  ...item,
}));

const loading = ref(false);
const loadFailed = ref(false);
const saving = ref(false);
const submitError = ref('');
const loadedDetail = ref<MemberClientVO | null>(null);
let loadSeq = 0;

const form = reactive<{
  appId: string;
  appleKeyId: string;
  applePrivateKeyPem: string;
  appleTeamId: string;
  appSecret: string;
  channelType: MemberClientChannelType;
  clientName: string;
  enabled: boolean;
  isDefault: boolean;
  platformShared: boolean;
  publicConfigJson: string;
  remark: string;
}>({
  appId: '',
  appleKeyId: '',
  applePrivateKeyPem: '',
  appleTeamId: '',
  appSecret: '',
  channelType: 'WECHAT_MP',
  clientName: '',
  enabled: true,
  isDefault: false,
  platformShared: false,
  publicConfigJson: '',
  remark: '',
});

const isWechatSecretChannel = computed(() =>
  isWechatSecretClientChannel(form.channelType),
);
const isAppleChannel = computed(() => isAppleClientChannel(form.channelType));
const isMobileAppChannel = computed(() =>
  isMobileAppClientChannel(form.channelType),
);
const hasExistingApplePrivateKey = computed(
  () =>
    isEditMode.value &&
    isAppleChannel.value &&
    Boolean(loadedDetail.value?.secretMasked),
);

const clientNamePlaceholder = computed(() => {
  if (isAppleChannel.value) {
    return '例如：官方 iOS 原生应用 Apple 登录';
  }
  if (isMobileAppChannel.value) {
    return '例如：官方品牌原生 App 外壳';
  }
  if (form.channelType === 'WECHAT_APP') {
    return '例如：官方移动应用微信登录';
  }
  return '例如：门店官方商城小程序';
});

const appIdPlaceholder = computed(() => {
  if (isAppleChannel.value) {
    return '例如：com.example.solid.app（Bundle ID / Services ID）';
  }
  if (isMobileAppChannel.value) {
    return '例如：solid-mobile-main（供 X-Client-App-Id 识别）';
  }
  return '例如：wx1234567890abcdef';
});

function resetForm(): void {
  loadSeq += 1;
  loading.value = false;
  loadFailed.value = false;
  saving.value = false;
  submitError.value = '';
  loadedDetail.value = null;
  form.channelType = 'WECHAT_MP';
  form.clientName = '';
  form.appId = '';
  form.appSecret = '';
  form.appleTeamId = '';
  form.appleKeyId = '';
  form.applePrivateKeyPem = '';
  form.publicConfigJson = '';
  form.platformShared = false;
  form.isDefault = false;
  form.enabled = true;
  form.remark = '';
}

function handleChannelTypeChange(): void {
  if (isEditMode.value) {
    return;
  }
  form.appSecret = '';
  form.appleTeamId = '';
  form.appleKeyId = '';
  form.applePrivateKeyPem = '';
  submitError.value = '';
}

function applyDetail(detail: MemberClientVO): void {
  loadedDetail.value = detail;
  form.channelType =
    (detail.channelType as MemberClientChannelType) || 'WECHAT_MP';
  form.clientName = detail.clientName ?? '';
  form.appId = detail.appId ?? '';
  // 编辑态所有密钥严格置空，绝不明文回显
  form.appSecret = '';
  form.appleTeamId = detail.appleTeamId ?? '';
  form.appleKeyId = detail.appleKeyId ?? '';
  form.applePrivateKeyPem = '';
  form.publicConfigJson = detail.publicConfigJson ?? '';
  form.platformShared = detail.platformShared === 1;
  form.isDefault = detail.isDefault === 1;
  form.enabled = detail.status === 0;
  form.remark = detail.remark ?? '';
}

async function hydrate(): Promise<void> {
  resetForm();
  if (!isEditMode.value) {
    return;
  }
  const targetId = props.clientId?.trim();
  if (!targetId) {
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  loadFailed.value = false;
  try {
    const detail = await getMemberClientDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    applyDetail(detail);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    loadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载终端应用详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleSubmit(): Promise<void> {
  if (loading.value || loadFailed.value || saving.value) {
    return;
  }
  submitError.value = '';

  const clientName = form.clientName.trim();
  const appId = form.appId.trim();
  const appSecret = form.appSecret.trim();
  const appleTeamId = form.appleTeamId.trim();
  const appleKeyId = form.appleKeyId.trim();
  const applePrivateKeyPem = form.applePrivateKeyPem.trim();
  const publicConfigJson = form.publicConfigJson.trim();
  const remark = form.remark.trim();

  if (!clientName) {
    submitError.value = '请输入应用显示名称';
    return;
  }
  if (!isEditMode.value && !appId) {
    submitError.value = '请输入外部应用 AppID';
    return;
  }
  if (!isEditMode.value && isWechatSecretChannel.value && !appSecret) {
    submitError.value = '新增微信终端应用必须填写 AppSecret';
    return;
  }
  if (isAppleChannel.value) {
    const appleError = validateAppleCredentialGroup({
      appleKeyId,
      applePrivateKeyPem,
      appleTeamId,
      hasExistingPrivateKey: hasExistingApplePrivateKey.value,
    });
    if (appleError) {
      submitError.value = appleError;
      return;
    }
  }
  const jsonError = validateOptionalPublicConfigJson(publicConfigJson);
  if (jsonError) {
    submitError.value = jsonError;
    return;
  }

  saving.value = true;
  try {
    if (!isEditMode.value) {
      const platformSharedFlag =
        canSetPlatformShared.value && form.platformShared ? 1 : 0;
      const payload: MemberClientCreateRequest = {
        appId,
        channelType: form.channelType,
        clientName,
        isDefault: form.isDefault ? 1 : 0,
        platformShared: platformSharedFlag,
        publicConfigJson: publicConfigJson || undefined,
        remark: remark || null,
        status: form.enabled ? 0 : 1,
      };
      if (isWechatSecretChannel.value) {
        payload.appSecret = appSecret;
      } else if (
        isAppleChannel.value &&
        appleTeamId &&
        appleKeyId &&
        applePrivateKeyPem
      ) {
        payload.appleTeamId = appleTeamId;
        payload.appleKeyId = appleKeyId;
        payload.applePrivateKeyPem = applePrivateKeyPem;
      }
      await createMemberClientApi(payload);
      message.success('已创建终端应用');
    } else if (props.clientId?.trim()) {
      // 编辑态锁定 channelType / appId，密钥留空时省略字段以保留服务端原密文
      const payload: MemberClientUpdateRequest = {
        clientName,
        isDefault: form.isDefault ? 1 : 0,
        publicConfigJson: publicConfigJson || undefined,
        remark: remark || null,
      };
      if (isWechatSecretChannel.value && appSecret) {
        payload.appSecret = appSecret;
      } else if (isAppleChannel.value) {
        const hadAppleConfig = Boolean(
          loadedDetail.value?.appleTeamId?.trim() ||
          loadedDetail.value?.appleKeyId?.trim() ||
          loadedDetail.value?.secretMasked,
        );
        if (appleTeamId && appleKeyId) {
          payload.appleTeamId = appleTeamId;
          payload.appleKeyId = appleKeyId;
          if (applePrivateKeyPem) {
            payload.applePrivateKeyPem = applePrivateKeyPem;
          }
        } else if (hadAppleConfig) {
          // 原记录已配置 Apple 凭据但本次主动全清空时，显式传空串通知后端降级仅验签模式
          payload.appleTeamId = '';
          payload.appleKeyId = '';
        }
      }
      if (canSetPlatformShared.value) {
        payload.platformShared = form.platformShared ? 1 : 0;
      }
      await updateMemberClientApi(props.clientId.trim(), payload);
      message.success('已保存终端应用配置');
    }
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    const errMsg = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存终端应用配置失败，请检查输入'
        : '创建终端应用失败，请检查输入',
    );
    submitError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleClose(): void {
  resetForm();
  emit('update:open', false);
}

watch(
  () => [props.open, props.mode, props.clientId] as const,
  ([opened]) => {
    if (opened) {
      void hydrate();
    } else {
      resetForm();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer :open="open" :size="600" :title="drawerTitle" @close="handleClose">
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3" data-testid="member-client-form-drawer">
        <Alert
          v-if="submitError"
          data-testid="member-client-form-error"
          role="alert"
          show-icon
          :title="submitError"
          type="error"
          variant="outlined"
        />

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-channel"
          >
            渠道类型
          </label>
          <Select
            id="member-client-channel"
            v-model:value="form.channelType"
            data-testid="member-client-channel-select"
            :disabled="isEditMode"
            :options="channelSelectOptions"
            @change="handleChannelTypeChange"
          />
          <span v-if="isEditMode" class="text-muted-foreground text-xs">
            渠道类型创建后已锁定，不支持修改。
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-name"
          >
            应用名称
          </label>
          <Input
            id="member-client-name"
            v-model:value="form.clientName"
            allow-clear
            data-testid="member-client-name-input"
            :maxlength="120"
            :placeholder="clientNamePlaceholder"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-appid"
          >
            应用 AppID
          </label>
          <Input
            id="member-client-appid"
            v-model:value="form.appId"
            allow-clear
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            data-testid="member-client-appid-input"
            :disabled="isEditMode"
            :maxlength="64"
            :placeholder="appIdPlaceholder"
            spellcheck="false"
          />
          <span v-if="isEditMode" class="text-muted-foreground text-xs">
            AppID 创建后已锁定，全局唯一且不支持修改。
          </span>
        </div>

        <div v-if="isWechatSecretChannel" class="flex flex-col gap-1.5">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-secret"
          >
            AppSecret
          </label>
          <div
            v-if="isEditMode"
            class="flex flex-wrap items-center gap-2 text-xs"
          >
            <Tag color="success" data-testid="member-client-secret-masked">
              当前掩码：{{ loadedDetail?.secretMasked || '已配置' }}
            </Tag>
            <span class="text-muted-foreground">
              留空提交代表保留原密文不覆盖；如需轮换请输入新密钥
            </span>
          </div>
          <InputPassword
            id="member-client-secret"
            v-model:value="form.appSecret"
            autocapitalize="none"
            autocomplete="new-password"
            autocorrect="off"
            data-testid="member-client-secret-input"
            :maxlength="256"
            :placeholder="
              isEditMode
                ? '留空保留原密文不覆盖，输入新密钥将立即轮换'
                : '请输入微信开放/公众平台 AppSecret（严格加密存储）'
            "
            spellcheck="false"
          />
        </div>

        <template v-else-if="isAppleChannel">
          <Alert
            data-testid="member-client-apple-hint"
            show-icon
            title="Apple Team ID、Key ID 与 .p8 私钥须全空或三项全填；未配置 .p8 私钥仅支持登录验签，解绑或注销账号时无法向 Apple 吊销授权令牌（App Store 合规建议完整配置）。"
            type="info"
            variant="outlined"
          />

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-client-apple-team-id"
            >
              Apple Team ID
            </label>
            <Input
              id="member-client-apple-team-id"
              v-model:value="form.appleTeamId"
              allow-clear
              autocapitalize="none"
              autocorrect="off"
              class="font-mono"
              data-testid="member-client-apple-team-id-input"
              :maxlength="64"
              placeholder="可选，10 位 Apple Developer Team ID"
              spellcheck="false"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label
              class="text-foreground text-xs font-medium"
              for="member-client-apple-key-id"
            >
              Apple Key ID
            </label>
            <Input
              id="member-client-apple-key-id"
              v-model:value="form.appleKeyId"
              allow-clear
              autocapitalize="none"
              autocorrect="off"
              class="font-mono"
              data-testid="member-client-apple-key-id-input"
              :maxlength="64"
              placeholder="可选，10 位 Sign in with Apple Key ID"
              spellcheck="false"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label
              class="text-foreground text-xs font-medium"
              for="member-client-apple-pem"
            >
              Apple .p8 私钥
            </label>
            <div
              v-if="isEditMode"
              class="flex flex-wrap items-center gap-2 text-xs"
            >
              <Tag
                v-if="loadedDetail?.secretMasked"
                color="success"
                data-testid="member-client-apple-pem-masked"
              >
                当前掩码：{{ loadedDetail.secretMasked }}
              </Tag>
              <Tag v-else color="warning">
                未配置 .p8 私钥（仅验签模式，无法吊销）
              </Tag>
              <span
                v-if="loadedDetail?.secretMasked"
                class="text-muted-foreground"
              >
                留空提交代表保留原私钥不覆盖；如需轮换请粘贴新 PEM
              </span>
            </div>
            <TextArea
              id="member-client-apple-pem"
              v-model:value="form.applePrivateKeyPem"
              autocapitalize="none"
              autocomplete="new-password"
              autocorrect="off"
              class="font-mono"
              data-testid="member-client-apple-pem-input"
              :maxlength="4096"
              :placeholder="
                hasExistingApplePrivateKey
                  ? '留空保留原 .p8 私钥，粘贴新 PEM 将立即轮换'
                  : '可选，粘贴 PKCS#8 .p8 私钥 PEM 原文（严格加密存储，永不回显）'
              "
              :rows="4"
              spellcheck="false"
            />
          </div>
        </template>

        <Alert
          v-else-if="isMobileAppChannel"
          data-testid="member-client-mobile-app-hint"
          show-icon
          title="MOBILE_APP 为零密钥原生 App 逻辑外壳，无需填写任何第三方密钥，仅用于通过 X-Client-App-Id 裁决独立品牌锁定租户或平台聚合多门店路由。"
          type="info"
          variant="outlined"
        />

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-public-json"
          >
            公开配置 JSON
          </label>
          <TextArea
            id="member-client-public-json"
            v-model:value="form.publicConfigJson"
            autocapitalize="none"
            autocorrect="off"
            class="font-mono"
            placeholder="可选，非敏感扩展参数 JSON 对象（如 {}）"
            :rows="3"
            spellcheck="false"
          />
          <span class="text-muted-foreground text-xs">
            仅存放非敏感公开参数，严禁写入密钥或令牌。
          </span>
        </div>

        <div
          v-if="canSetPlatformShared"
          class="border-border bg-muted/40 flex flex-col gap-1 rounded-md border p-3"
          data-testid="member-client-platform-shared-item"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-foreground text-xs font-medium">
              平台聚合共享
            </span>
            <Switch
              v-model:checked="form.platformShared"
              checked-children="共享"
              data-testid="member-client-platform-shared-switch"
              un-checked-children="独立"
            />
          </div>
          <span class="text-muted-foreground text-xs">
            仅平台默认租户（0）可见；开启后允许商家租户共用此聚合小程序入口换码。
          </span>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div
            class="border-border flex items-center justify-between rounded-md border px-3 py-2"
          >
            <span class="text-foreground text-xs font-medium">
              渠道默认应用
            </span>
            <Switch
              v-model:checked="form.isDefault"
              checked-children="默认"
              un-checked-children="常规"
            />
          </div>

          <div
            v-if="!isEditMode"
            class="border-border flex items-center justify-between rounded-md border px-3 py-2"
          >
            <span class="text-foreground text-xs font-medium">初始状态</span>
            <Switch
              v-model:checked="form.enabled"
              checked-children="启用"
              un-checked-children="停用"
            />
          </div>
        </div>

        <div class="flex flex-col gap-1">
          <label
            class="text-foreground text-xs font-medium"
            for="member-client-remark"
          >
            备注
          </label>
          <TextArea
            id="member-client-remark"
            v-model:value="form.remark"
            :maxlength="500"
            placeholder="可选应用用途或上线说明"
            :rows="2"
            show-count
          />
        </div>
      </div>
    </Spin>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button :disabled="saving" html-type="button" @click="handleClose">
          取消
        </Button>
        <Button
          data-testid="member-client-submit-btn"
          :disabled="loading || loadFailed"
          html-type="button"
          :loading="saving"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存配置' : '创建应用' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
