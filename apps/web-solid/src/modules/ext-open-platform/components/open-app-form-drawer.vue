<script lang="ts" setup>
import type {
  OpenAppCreateRequest,
  OpenAppSecretCreatedVO,
  OpenAppUpdateRequest,
  OpenAppVO,
  OpenPlatformScopeDefinition,
} from '../api/open-platform';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Alert,
  Button,
  Checkbox,
  CheckboxGroup,
  DatePicker,
  Input,
  InputNumber,
  message,
  Skeleton,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createOpenAppApi,
  getOpenAppDetailApi,
  updateOpenAppApi,
} from '../api/open-platform';
import {
  DEFAULT_RATE_LIMIT_PER_MINUTE,
  groupScopesByCategory,
} from '../open-platform-helper';

/**
 * 开放应用新建与编辑抽屉（620px）：
 * 按服务端注册目录分组勾选授权 Scope，支持 IP/CIDR 白名单、单应用限流与授权有效期配置；
 * 编辑态顶部只读展示 AppKey 与脱敏密钥摘要，绝不出现密钥明文。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface OpenAppFormDrawerData {
  appId?: string;
  mode: 'create' | 'edit';
}

defineOptions({ name: 'OpenAppFormDrawer' });

const props = defineProps<{
  /** 服务端注册的可用 Scope 目录 */
  scopes: readonly OpenPlatformScopeDefinition[];
  /** Scope 目录加载状态 */
  scopesLoading?: boolean;
}>();

const emit = defineEmits<{
  created: [secret: OpenAppSecretCreatedVO];
  saved: [];
}>();

interface OpenAppFormState {
  appName: string;
  expireTime: string | undefined;
  ipWhitelist: string;
  rateLimitPerMinute: number | undefined;
  remark: string;
  scopes: string[];
}

function createInitialFormState(): OpenAppFormState {
  return {
    appName: '',
    expireTime: undefined,
    ipWhitelist: '',
    rateLimitPerMinute: undefined,
    remark: '',
    scopes: [],
  };
}

const formState = reactive<OpenAppFormState>(createInitialFormState());
const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<null | OpenAppVO>(null);
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
let openSeq = 0;

const groupedScopes = computed(() => groupScopesByCategory(props.scopes));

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
}

async function prepareDrawer(data?: OpenAppFormDrawerData): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.appId?.trim() ?? '';

  drawerApi.setState({
    title: targetMode === 'create' ? '新建开放应用' : '编辑开放应用',
  });

  if (targetMode === 'create') {
    if (props.scopes.length === 1 && props.scopes[0]) {
      formState.scopes = [props.scopes[0].scope];
    }
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少开放应用主键，无法加载详情';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getOpenAppDetailApi(editingId.value);
    if (currentSeq !== openSeq) {
      return;
    }
    loadedDetail.value = detail;
    formState.appName = detail.appName ?? '';
    formState.scopes = [...(detail.scopes ?? [])];
    formState.ipWhitelist = detail.ipWhitelist ?? '';
    formState.rateLimitPerMinute = detail.rateLimitPerMinute ?? undefined;
    formState.expireTime = detail.expireTime || undefined;
    formState.remark = detail.remark ?? '';
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载开放应用详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function validateForm(): null | string {
  const appName = formState.appName.trim();
  if (!appName) {
    return '请输入应用名称';
  }
  if (appName.length > 120) {
    return '应用名称长度不能超过 120 个字符';
  }
  if (formState.scopes.length === 0) {
    return '请至少勾选一个开放平台 API Scope';
  }
  if (formState.ipWhitelist.trim().length > 2000) {
    return 'IP 白名单长度不能超过 2000 个字符';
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

  const trimmedWhitelist = formState.ipWhitelist.trim();
  const trimmedExpireTime =
    typeof formState.expireTime === 'string' ? formState.expireTime.trim() : '';
  const trimmedRemark = formState.remark.trim();
  const payload: OpenAppCreateRequest & OpenAppUpdateRequest = {
    appName: formState.appName.trim(),
    expireTime: trimmedExpireTime || null,
    ipWhitelist: trimmedWhitelist || undefined,
    rateLimitPerMinute:
      typeof formState.rateLimitPerMinute === 'number' &&
      Number.isFinite(formState.rateLimitPerMinute)
        ? Math.trunc(formState.rateLimitPerMinute)
        : null,
    remark: trimmedRemark || undefined,
    scopes: [...formState.scopes],
  };

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (mode.value === 'create') {
      const created = await createOpenAppApi(payload);
      await drawerApi.close();
      emit('created', created);
      return;
    }
    await updateOpenAppApi(editingId.value, payload);
    message.success('已更新开放应用配置');
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      mode.value === 'create'
        ? '创建开放应用失败，请检查输入'
        : '保存开放应用失败，请检查输入',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<OpenAppFormDrawerData>({
  class: 'w-[620px]',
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
  title: '新建开放应用',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3.5" data-testid="open-app-form-dialog">
      <Alert
        v-if="submitError"
        data-testid="open-app-form-error"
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
          data-testid="open-app-form-readonly-meta"
        >
          <span class="inline-flex items-center gap-1.5">
            <span>AppKey：</span>
            <code class="text-foreground font-mono">{{
              loadedDetail.appKey
            }}</code>
          </span>
          <span class="inline-flex items-center gap-2">
            <span>脱敏密钥：</span>
            <code class="text-foreground font-mono">{{
              loadedDetail.secretMasked
            }}</code>
            <Tag color="default">{{ loadedDetail.signAlgorithm }}</Tag>
          </span>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            应用名称 <span class="text-destructive">*</span>
          </label>
          <Input
            v-model:value="formState.appName"
            allow-clear
            data-testid="open-app-name-input"
            :maxlength="120"
            placeholder="例如：ERP 供应链同步对接"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">
            授权 Scope <span class="text-destructive">*</span>
          </label>
          <Skeleton v-if="scopesLoading" active :paragraph="{ rows: 3 }" />
          <Alert
            v-else-if="groupedScopes.length === 0"
            show-icon
            title="暂未加载到服务端注册的 Scope 目录，请刷新后重试"
            type="info"
            variant="outlined"
          />
          <CheckboxGroup
            v-else
            v-model:value="formState.scopes"
            class="flex flex-col gap-2"
            data-testid="open-app-scopes-group"
          >
            <div
              v-for="group in groupedScopes"
              :key="group.group"
              class="border-border bg-muted/30 rounded-md border p-2.5"
            >
              <div class="text-muted-foreground mb-1.5 text-xs font-medium">
                {{ group.group }}
              </div>
              <div class="flex flex-col gap-1.5">
                <Checkbox
                  v-for="item in group.items"
                  :key="item.scope"
                  :value="item.scope"
                >
                  <div class="flex flex-col leading-snug">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="text-foreground text-[13px]">{{
                        item.label
                      }}</span>
                      <code
                        class="bg-card text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[11px]"
                      >
                        {{ item.scope }}
                      </code>
                    </div>
                    <span
                      v-if="item.description"
                      class="text-muted-foreground whitespace-normal text-xs"
                    >
                      {{ item.description }}
                    </span>
                  </div>
                </Checkbox>
              </div>
            </div>
          </CheckboxGroup>
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">IP 白名单</label>
          <TextArea
            v-model:value="formState.ipWhitelist"
            data-testid="open-app-ip-whitelist-input"
            :maxlength="2000"
            placeholder="可选，支持单个 IP 或 CIDR 网段（如 192.168.10.0/24），多个用逗号或换行分隔；留空不限制"
            :rows="3"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">每分钟限流</label>
          <InputNumber
            v-model:value="formState.rateLimitPerMinute"
            class="w-full"
            data-testid="open-app-rate-limit-input"
            :max="1000000"
            :min="1"
            :placeholder="`留空回落全局默认 ${DEFAULT_RATE_LIMIT_PER_MINUTE} 次/分钟`"
            :precision="0"
            :step="50"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">授权有效期</label>
          <DatePicker
            v-model:value="formState.expireTime"
            allow-clear
            class="w-full"
            data-testid="open-app-expire-time-picker"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="留空表示长期有效"
            show-time
            value-format="YYYY-MM-DD HH:mm:ss"
          />
        </div>

        <div class="flex flex-col gap-1.5">
          <label class="text-foreground text-xs font-medium">备注说明</label>
          <TextArea
            v-model:value="formState.remark"
            data-testid="open-app-remark-input"
            :maxlength="500"
            placeholder="可选，记录合作方联系人或系统用途"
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
          data-testid="open-app-form-submit"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ mode === 'create' ? '创建并签发密钥' : '保存修改' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
