<script lang="ts" setup>
import type { FormInstance, Rule } from 'antdv-next';

import type {
  SsoClientCreateRequest,
  SsoClientSecretOnceVO,
  SsoClientType,
  SsoClientUpdateRequest,
  SsoClientVO,
} from '../api/sso-server';

import { computed, reactive, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Checkbox,
  CheckboxGroup,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  RadioButton,
  RadioGroup,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useAuthStore, useTenantStore } from '#/store';

import {
  createSsoClientApi,
  getSsoClientDetailApi,
  updateSsoClientApi,
} from '../api/sso-server';
import {
  CLIENT_ID_PATTERN,
  formatMultiLineEntries,
  MAX_ACCESS_TTL_SECONDS,
  MAX_REFRESH_TTL_SECONDS,
  MAX_SSO_SCOPE_ITEMS,
  MAX_SSO_SCOPE_LENGTH,
  mergeClientAllowedScopes,
  MIN_ACCESS_TTL_SECONDS,
  MIN_REFRESH_TTL_SECONDS,
  parseMultiLineEntries,
  resolveClientTypeMeta,
  SSO_AUTH_METHOD_OPTIONS,
  SSO_CLIENT_TYPE_OPTIONS,
  SSO_GRANT_TYPE_OPTIONS,
  STANDARD_OIDC_SCOPES,
  validateExactUriList,
  validateLogoUrl,
  validateOriginList,
} from '../sso-server-helper';

/**
 * VBen OIDC 客户端新建与编辑抽屉（680px）：
 * 严格执行 `CONFIDENTIAL` / `PUBLIC` 约束联动（公开端强锁 `authMethods=["none"]`、`requirePkce=true`、
 * 禁用 `client_credentials`），平台默认租户视角独占渲染 `allowCrossTenant` 开关。
 *
 * @author Ateng
 * @since 2026-12-15
 */
export interface SsoClientFormDrawerData {
  clientRecordId?: string;
  mode: 'create' | 'edit';
}

defineOptions({ name: 'SsoClientFormDrawer' });

const emit = defineEmits<{
  created: [payload: SsoClientSecretOnceVO];
  saved: [client: SsoClientVO];
}>();

const STANDARD_SCOPE_SET = new Set<string>(
  STANDARD_OIDC_SCOPES.map((item) => item.scope),
);

const authStore = useAuthStore();
const tenantStore = useTenantStore();
const formRef = ref<FormInstance>();

const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<null | SsoClientVO>(null);
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
let openSeq = 0;

interface SsoClientFormState {
  accessTokenTtlSeconds: number | undefined;
  allowCrossTenant: boolean;
  allowedOriginsText: string;
  authorizedGrantTypes: string[];
  autoApprove: boolean;
  clientId: string;
  clientName: string;
  clientType: SsoClientType;
  description: string;
  extraScopesText: string;
  idTokenTtlSeconds: number | undefined;
  logoUrl: string;
  postLogoutRedirectUrisText: string;
  redirectUrisText: string;
  refreshTokenTtlSeconds: number | undefined;
  requirePkce: boolean;
  standardScopes: string[];
  tokenEndpointAuthMethods: string[];
}

function createInitialFormState(): SsoClientFormState {
  return {
    accessTokenTtlSeconds: undefined,
    allowCrossTenant: false,
    allowedOriginsText: '',
    authorizedGrantTypes: ['authorization_code', 'refresh_token'],
    autoApprove: false,
    clientId: '',
    clientName: '',
    clientType: 'CONFIDENTIAL',
    description: '',
    extraScopesText: '',
    idTokenTtlSeconds: undefined,
    logoUrl: '',
    postLogoutRedirectUrisText: '',
    redirectUrisText: '',
    refreshTokenTtlSeconds: undefined,
    requirePkce: true,
    standardScopes: ['openid', 'profile'],
    tokenEndpointAuthMethods: ['client_secret_basic', 'client_secret_post'],
  };
}

const formState = reactive<SsoClientFormState>(createInitialFormState());

const isPublicClient = computed<boolean>(
  () => formState.clientType === 'PUBLIC',
);
const canConfigureCrossTenant = computed<boolean>(() => {
  const profileTenant = authStore.profile?.tenantId?.trim();
  if (profileTenant && profileTenant !== '0') {
    return false;
  }
  return tenantStore.activeTenantId === '0' && !tenantStore.isObservingTenant;
});

function applyClientTypeConstraints(type: SsoClientType): void {
  if (type === 'PUBLIC') {
    formState.tokenEndpointAuthMethods = ['none'];
    formState.requirePkce = true;
    formState.authorizedGrantTypes = formState.authorizedGrantTypes.filter(
      (item) => item !== 'client_credentials',
    );
    if (formState.authorizedGrantTypes.length === 0) {
      formState.authorizedGrantTypes = ['authorization_code'];
    }
    return;
  }

  const confidentialMethods = formState.tokenEndpointAuthMethods.filter(
    (item) => item === 'client_secret_basic' || item === 'client_secret_post',
  );
  formState.tokenEndpointAuthMethods =
    confidentialMethods.length > 0
      ? confidentialMethods
      : ['client_secret_basic', 'client_secret_post'];
}

watch(
  () => formState.clientType,
  (nextType) => {
    applyClientTypeConstraints(nextType);
  },
);

const formRules = computed<Record<string, Rule[]>>(() => ({
  allowedOriginsText: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const list = parseMultiLineEntries(value ?? '');
        const err = validateOriginList(list);
        if (err) {
          throw new Error(err);
        }
      },
    },
  ],
  authorizedGrantTypes: [
    {
      trigger: 'change',
      validator: async (_rule, value: string[]) => {
        if (!Array.isArray(value) || value.length === 0) {
          throw new Error('请至少选择一种授权模式');
        }
      },
    },
  ],
  clientId: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        if (mode.value === 'edit') {
          return;
        }
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          return;
        }
        if (!CLIENT_ID_PATTERN.test(trimmed)) {
          throw new Error('须以字母或数字开头，3~64 位，仅含字母/数字/./_/-');
        }
      },
    },
  ],
  clientName: [
    { message: '请输入客户端应用名称', required: true, trigger: 'blur' },
    { max: 120, message: '客户端名称长度不能超过 120 个字符', trigger: 'blur' },
  ],
  description: [
    { max: 512, message: '应用简介长度不能超过 512 个字符', trigger: 'blur' },
  ],
  logoUrl: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const err = validateLogoUrl(value);
        if (err) {
          throw new Error(err);
        }
      },
    },
  ],
  postLogoutRedirectUrisText: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const list = parseMultiLineEntries(value ?? '');
        const err = validateExactUriList(list, {
          label: '登出回调地址 (Post-Logout Redirect URI)',
          required: false,
        });
        if (err) {
          throw new Error(err);
        }
      },
    },
  ],
  redirectUrisText: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const list = parseMultiLineEntries(value ?? '');
        const err = validateExactUriList(list, {
          label: '回调地址 (Redirect URI)',
          required: true,
        });
        if (err) {
          throw new Error(err);
        }
      },
    },
  ],
  standardScopes: [
    {
      trigger: 'change',
      validator: async () => {
        const merged = mergeClientAllowedScopes(
          formState.standardScopes,
          formState.extraScopesText,
        );
        if (merged.length === 0) {
          throw new Error('请至少配置一个允许请求的 Scope');
        }
        if (merged.length > MAX_SSO_SCOPE_ITEMS) {
          throw new Error(`Scope 数量不能超过 ${MAX_SSO_SCOPE_ITEMS} 个`);
        }
        const invalid = merged.find(
          (item) => item.length > MAX_SSO_SCOPE_LENGTH,
        );
        if (invalid) {
          throw new Error(
            `单个 Scope 长度不能超过 ${MAX_SSO_SCOPE_LENGTH} 字符`,
          );
        }
      },
    },
  ],
  tokenEndpointAuthMethods: [
    {
      trigger: 'change',
      validator: async (_rule, value: string[]) => {
        if (formState.clientType === 'PUBLIC') {
          return;
        }
        if (!Array.isArray(value) || value.length === 0) {
          throw new Error('机密客户端至少须保留一种令牌认证方式');
        }
      },
    },
  ],
}));

function resetState(): void {
  openSeq += 1;
  Object.assign(formState, createInitialFormState());
  mode.value = 'create';
  editingId.value = '';
  loadedDetail.value = null;
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
  formRef.value?.clearValidate();
}

async function prepareDrawer(data?: SsoClientFormDrawerData): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.clientRecordId?.trim() ?? '';

  drawerApi.setState({
    title: targetMode === 'create' ? '新建 OIDC 客户端' : '编辑 OIDC 客户端',
  });

  if (targetMode === 'create') {
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少客户端主键，无法加载详情';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getSsoClientDetailApi(editingId.value);
    if (currentSeq !== openSeq) {
      return;
    }
    loadedDetail.value = detail;
    formState.clientId = detail.clientId;
    formState.clientName = detail.clientName;
    formState.clientType = detail.clientType;
    formState.tokenEndpointAuthMethods = [...detail.tokenEndpointAuthMethods];
    formState.authorizedGrantTypes = [...detail.authorizedGrantTypes];
    formState.redirectUrisText = formatMultiLineEntries(detail.redirectUris);
    formState.postLogoutRedirectUrisText = formatMultiLineEntries(
      detail.postLogoutRedirectUris,
    );
    formState.allowedOriginsText = formatMultiLineEntries(
      detail.allowedOrigins,
    );
    const standard: string[] = [];
    const extra: string[] = [];
    for (const scope of detail.allowedScopes) {
      if (STANDARD_SCOPE_SET.has(scope)) {
        standard.push(scope);
      } else {
        extra.push(scope);
      }
    }
    formState.standardScopes = standard;
    formState.extraScopesText = extra.join(', ');
    formState.requirePkce =
      detail.clientType === 'PUBLIC' ? true : Boolean(detail.requirePkce);
    formState.autoApprove = Boolean(detail.autoApprove);
    formState.allowCrossTenant = canConfigureCrossTenant.value
      ? Boolean(detail.allowCrossTenant)
      : false;
    formState.accessTokenTtlSeconds = detail.accessTokenTtlSeconds ?? undefined;
    formState.idTokenTtlSeconds = detail.idTokenTtlSeconds ?? undefined;
    formState.refreshTokenTtlSeconds =
      detail.refreshTokenTtlSeconds ?? undefined;
    formState.logoUrl = detail.logoUrl ?? '';
    formState.description = detail.description ?? '';
    applyClientTypeConstraints(detail.clientType);
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载客户端详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function validateFallbackFields(): null | string {
  const clientName = formState.clientName.trim();
  if (!clientName) {
    return '请输入客户端应用名称';
  }
  if (mode.value === 'create' && formState.clientId.trim()) {
    const idTrimmed = formState.clientId.trim();
    if (!CLIENT_ID_PATTERN.test(idTrimmed)) {
      return '自定义 Client ID 须以字母或数字开头，3~64 位，仅含字母/数字/./_/-';
    }
  }
  if (
    formState.clientType === 'CONFIDENTIAL' &&
    formState.tokenEndpointAuthMethods.length === 0
  ) {
    return '机密客户端至少须保留一种令牌认证方式';
  }
  if (formState.authorizedGrantTypes.length === 0) {
    return '请至少选择一种授权模式';
  }
  const redirectErr = validateExactUriList(
    parseMultiLineEntries(formState.redirectUrisText),
    { label: '回调地址 (Redirect URI)', required: true },
  );
  if (redirectErr) {
    return redirectErr;
  }
  const logoutErr = validateExactUriList(
    parseMultiLineEntries(formState.postLogoutRedirectUrisText),
    { label: '登出回调地址 (Post-Logout Redirect URI)', required: false },
  );
  if (logoutErr) {
    return logoutErr;
  }
  const originErr = validateOriginList(
    parseMultiLineEntries(formState.allowedOriginsText),
  );
  if (originErr) {
    return originErr;
  }
  const mergedScopes = mergeClientAllowedScopes(
    formState.standardScopes,
    formState.extraScopesText,
  );
  if (mergedScopes.length === 0) {
    return '请至少配置一个允许请求的 Scope';
  }
  if (mergedScopes.length > MAX_SSO_SCOPE_ITEMS) {
    return `Scope 数量不能超过 ${MAX_SSO_SCOPE_ITEMS} 个`;
  }
  if (mergedScopes.some((item) => item.length > MAX_SSO_SCOPE_LENGTH)) {
    return `单个 Scope 长度不能超过 ${MAX_SSO_SCOPE_LENGTH} 字符`;
  }
  const logoErr = validateLogoUrl(formState.logoUrl);
  if (logoErr) {
    return logoErr;
  }
  return null;
}

function buildCreatePayload(): SsoClientCreateRequest {
  const effectiveType = formState.clientType;
  const authMethods =
    effectiveType === 'PUBLIC'
      ? ['none']
      : [...formState.tokenEndpointAuthMethods];
  const grantTypes =
    effectiveType === 'PUBLIC'
      ? formState.authorizedGrantTypes.filter(
          (item) => item !== 'client_credentials',
        )
      : [...formState.authorizedGrantTypes];
  return {
    accessTokenTtlSeconds: formState.accessTokenTtlSeconds ?? null,
    allowCrossTenant: canConfigureCrossTenant.value
      ? formState.allowCrossTenant
      : false,
    allowedOrigins: parseMultiLineEntries(formState.allowedOriginsText),
    allowedScopes: mergeClientAllowedScopes(
      formState.standardScopes,
      formState.extraScopesText,
    ),
    authorizedGrantTypes: grantTypes,
    autoApprove: formState.autoApprove,
    clientId: formState.clientId.trim() || undefined,
    clientName: formState.clientName.trim(),
    clientType: effectiveType,
    description: formState.description.trim() || undefined,
    idTokenTtlSeconds: formState.idTokenTtlSeconds ?? null,
    logoUrl: formState.logoUrl.trim() || undefined,
    postLogoutRedirectUris: parseMultiLineEntries(
      formState.postLogoutRedirectUrisText,
    ),
    redirectUris: parseMultiLineEntries(formState.redirectUrisText),
    refreshTokenTtlSeconds: formState.refreshTokenTtlSeconds ?? null,
    requirePkce: effectiveType === 'PUBLIC' ? true : formState.requirePkce,
    tokenEndpointAuthMethods: authMethods,
  };
}

function buildUpdatePayload(): SsoClientUpdateRequest {
  const base = buildCreatePayload();
  return {
    accessTokenTtlSeconds: base.accessTokenTtlSeconds,
    allowCrossTenant: base.allowCrossTenant,
    allowedOrigins: base.allowedOrigins,
    allowedScopes: base.allowedScopes,
    authorizedGrantTypes: base.authorizedGrantTypes,
    autoApprove: base.autoApprove,
    clientName: base.clientName,
    description: base.description,
    idTokenTtlSeconds: base.idTokenTtlSeconds,
    logoUrl: base.logoUrl,
    postLogoutRedirectUris: base.postLogoutRedirectUris,
    redirectUris: base.redirectUris,
    refreshTokenTtlSeconds: base.refreshTokenTtlSeconds,
    requirePkce: base.requirePkce,
    tokenEndpointAuthMethods: base.tokenEndpointAuthMethods,
    version: loadedDetail.value?.version,
  };
}

async function handleSubmit(): Promise<void> {
  if (detailLoading.value || detailLoadFailed.value || submitting.value) {
    return;
  }
  submitError.value = '';
  try {
    if (formRef.value) {
      await formRef.value.validate();
    }
  } catch {
    const firstMsg = validateFallbackFields();
    if (firstMsg) {
      submitError.value = firstMsg;
    }
    return;
  }

  const fallbackErr = validateFallbackFields();
  if (fallbackErr) {
    submitError.value = fallbackErr;
    return;
  }

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (mode.value === 'create') {
      const created = await createSsoClientApi(buildCreatePayload());
      await drawerApi.close();
      emit('created', created);
      return;
    }
    if (!editingId.value) {
      return;
    }
    const updated = await updateSsoClientApi(
      editingId.value,
      buildUpdatePayload(),
    );
    message.success('已更新客户端应用配置');
    await drawerApi.close();
    emit('saved', updated);
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      mode.value === 'create'
        ? '创建客户端失败，请检查输入'
        : '保存客户端配置失败，请检查输入',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<SsoClientFormDrawerData>({
  class: 'w-[680px]',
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
  title: '新建 OIDC 客户端',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="sso-client-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="sso-client-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 6 }" />

      <div v-else class="flex flex-col gap-3">
        <!-- 编辑态不可变标识与脱敏密钥摘要 -->
        <div
          v-if="mode === 'edit' && loadedDetail"
          class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
          data-testid="sso-client-form-readonly-meta"
        >
          <span class="inline-flex items-center gap-1.5">
            <span>Client ID：</span>
            <code class="text-foreground font-mono">{{
              loadedDetail.clientId
            }}</code>
          </span>
          <span class="inline-flex items-center gap-2">
            <Tag :color="resolveClientTypeMeta(loadedDetail.clientType).color">
              {{ resolveClientTypeMeta(loadedDetail.clientType).label }}
            </Tag>
            <code
              v-if="loadedDetail.secretMask"
              class="text-foreground font-mono"
            >
              {{ loadedDetail.secretMask }}
            </code>
            <span v-else class="text-muted-foreground">公开客户端无密钥</span>
          </span>
        </div>

        <Form
          ref="formRef"
          :model="formState"
          :rules="formRules"
          layout="vertical"
        >
          <div class="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <FormItem label="应用名称" name="clientName">
              <Input
                v-model:value="formState.clientName"
                allow-clear
                data-testid="sso-client-form-name"
                :maxlength="120"
                placeholder="例如：企业研发协作门户"
              />
            </FormItem>

            <FormItem
              v-if="mode === 'create'"
              label="自定义 Client ID（可选）"
              name="clientId"
            >
              <Input
                v-model:value="formState.clientId"
                allow-clear
                class="font-mono"
                data-testid="sso-client-form-client-id"
                :maxlength="64"
                placeholder="留空自动生成 ssocli_ 前缀标识"
              />
            </FormItem>
          </div>

          <FormItem
            v-if="mode === 'create'"
            label="客户端类型"
            name="clientType"
          >
            <RadioGroup
              v-model:value="formState.clientType"
              button-style="solid"
              data-testid="sso-client-form-type"
            >
              <RadioButton
                v-for="item in SSO_CLIENT_TYPE_OPTIONS"
                :key="item.value"
                :data-testid="`sso-client-form-type-${item.value}`"
                :value="item.value"
              >
                {{ item.label }}
              </RadioButton>
            </RadioGroup>
          </FormItem>

          <FormItem label="令牌端点认证方式" name="tokenEndpointAuthMethods">
            <div
              v-if="isPublicClient"
              class="text-muted-foreground text-xs"
              data-testid="sso-client-form-auth-locked"
            >
              <Tag class="font-mono" color="default">none</Tag>
              <span class="ml-1">
                公开客户端强锁无密钥认证（none），仅凭 PKCE 校验身份
              </span>
            </div>
            <CheckboxGroup
              v-else
              v-model:value="formState.tokenEndpointAuthMethods"
              class="flex flex-wrap gap-3"
              data-testid="sso-client-form-auth-methods"
            >
              <Checkbox
                v-for="item in SSO_AUTH_METHOD_OPTIONS"
                :key="item.value"
                :value="item.value"
              >
                {{ item.label }}
              </Checkbox>
            </CheckboxGroup>
          </FormItem>

          <FormItem label="授权模式 (Grant Types)" name="authorizedGrantTypes">
            <CheckboxGroup
              v-model:value="formState.authorizedGrantTypes"
              class="flex flex-wrap gap-3"
              data-testid="sso-client-form-grant-types"
            >
              <Checkbox
                v-for="item in SSO_GRANT_TYPE_OPTIONS"
                :key="item.value"
                :data-testid="`sso-client-form-grant-${item.value}`"
                :disabled="
                  isPublicClient && item.value === 'client_credentials'
                "
                :value="item.value"
              >
                {{ item.label }}
              </Checkbox>
            </CheckboxGroup>
          </FormItem>

          <FormItem
            label="回调地址 Redirect URIs（每行一条精确地址）"
            name="redirectUrisText"
          >
            <TextArea
              v-model:value="formState.redirectUrisText"
              class="font-mono"
              data-testid="sso-client-form-redirect-uris"
              placeholder="https://app.example.com/oidc/callback"
              :rows="3"
            />
          </FormItem>

          <FormItem
            label="登出回调地址 Post-Logout Redirect URIs（可选，每行一条）"
            name="postLogoutRedirectUrisText"
          >
            <TextArea
              v-model:value="formState.postLogoutRedirectUrisText"
              class="font-mono"
              data-testid="sso-client-form-logout-uris"
              placeholder="https://app.example.com/logout-callback"
              :rows="2"
            />
          </FormItem>

          <FormItem
            label="允许跨域来源 CORS Origins（可选，仅精确 Origin 不含路径，每行一条）"
            name="allowedOriginsText"
          >
            <TextArea
              v-model:value="formState.allowedOriginsText"
              class="font-mono"
              data-testid="sso-client-form-origins"
              placeholder="https://app.example.com"
              :rows="2"
            />
          </FormItem>

          <FormItem label="允许请求的 Scope" name="standardScopes">
            <div class="flex w-full flex-col gap-2">
              <CheckboxGroup
                v-model:value="formState.standardScopes"
                class="flex flex-wrap gap-3"
                data-testid="sso-client-form-scopes"
              >
                <Checkbox
                  v-for="item in STANDARD_OIDC_SCOPES"
                  :key="item.scope"
                  :value="item.scope"
                >
                  {{ item.scope }}
                </Checkbox>
              </CheckboxGroup>
              <Input
                v-model:value="formState.extraScopesText"
                allow-clear
                class="font-mono"
                data-testid="sso-client-form-extra-scopes"
                placeholder="可选额外自定义 Scope，多个用逗号或空格分隔"
              />
            </div>
          </FormItem>

          <div class="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
            <FormItem label="强制 PKCE (S256)">
              <Switch
                v-model:checked="formState.requirePkce"
                checked-children="强制"
                data-testid="sso-client-form-pkce"
                :disabled="isPublicClient"
                un-checked-children="可选"
              />
            </FormItem>

            <FormItem label="跳过同意确认">
              <Switch
                v-model:checked="formState.autoApprove"
                checked-children="自动"
                data-testid="sso-client-form-auto-approve"
                un-checked-children="确认"
              />
            </FormItem>

            <FormItem v-if="canConfigureCrossTenant" label="允许跨租户登录">
              <Switch
                v-model:checked="formState.allowCrossTenant"
                checked-children="允许"
                data-testid="sso-client-form-cross-tenant"
                un-checked-children="隔离"
              />
            </FormItem>
          </div>

          <div class="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
            <FormItem label="Access Token TTL (秒)">
              <InputNumber
                v-model:value="formState.accessTokenTtlSeconds"
                class="w-full"
                :max="MAX_ACCESS_TTL_SECONDS"
                :min="MIN_ACCESS_TTL_SECONDS"
                placeholder="默认 3600"
                :precision="0"
                :step="60"
              />
            </FormItem>

            <FormItem label="ID Token TTL (秒)">
              <InputNumber
                v-model:value="formState.idTokenTtlSeconds"
                class="w-full"
                :max="MAX_ACCESS_TTL_SECONDS"
                :min="MIN_ACCESS_TTL_SECONDS"
                placeholder="默认 3600"
                :precision="0"
                :step="60"
              />
            </FormItem>

            <FormItem label="Refresh Token TTL (秒)">
              <InputNumber
                v-model:value="formState.refreshTokenTtlSeconds"
                class="w-full"
                :max="MAX_REFRESH_TTL_SECONDS"
                :min="MIN_REFRESH_TTL_SECONDS"
                placeholder="默认 604800"
                :precision="0"
                :step="300"
              />
            </FormItem>
          </div>

          <FormItem label="应用图标 URL（可选）" name="logoUrl">
            <Input
              v-model:value="formState.logoUrl"
              allow-clear
              data-testid="sso-client-form-logo"
              :maxlength="512"
              placeholder="https://app.example.com/logo.png 或 /logo.png"
            />
          </FormItem>

          <FormItem label="应用简介（可选）" name="description">
            <TextArea
              v-model:value="formState.description"
              data-testid="sso-client-form-description"
              :maxlength="512"
              placeholder="展示在授权确认页中的应用说明文案"
              :rows="2"
              show-count
            />
          </FormItem>
        </Form>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          取消
        </Button>
        <Button
          v-if="!detailLoadFailed"
          data-testid="sso-client-form-submit"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ mode === 'create' ? '创建客户端' : '保存修改' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
