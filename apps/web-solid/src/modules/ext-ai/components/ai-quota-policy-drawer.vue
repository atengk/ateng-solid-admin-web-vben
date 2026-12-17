<script lang="ts" setup>
import type {
  AiModelOptionVO,
  AiQuotaPolicyVO,
  AiQuotaScopeType,
} from '../api/types';

import type { UserOptionVO } from '#/api';

import { reactive, ref, watch } from 'vue';

import {
  Alert,
  Drawer,
  Input,
  message,
  Select,
  SelectOption,
  Spin,
} from 'antdv-next';

import { getUserOptionsApi } from '#/api';

import {
  AI_QUOTA_SCOPE_OPTIONS,
  formatQuotaInputValue,
  parseOptionalQuotaInput,
  resolveAiErrorMessage,
} from '../ai-helper';
import { getAiModelOptionsApi, upsertAiQuotaPolicyApi } from '../api/ai';

/**
 * 双层配额策略新增与覆写抽屉：
 * 严格区分三态语义（留空 = `null` 不限 / `0` = 显式禁止 / 正整数 = 硬上限）。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiQuotaPolicyDrawer' });

const props = defineProps<{
  open: boolean;
  policy?: AiQuotaPolicyVO | null;
}>();

const emit = defineEmits<{
  saved: [];
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const saving = ref(false);
const userOptions = ref<UserOptionVO[]>([]);
const modelOptions = ref<AiModelOptionVO[]>([]);

const form = reactive<{
  dailyRequestLimit: string;
  dailyTokenLimit: string;
  modelId: string;
  monthlyRequestLimit: string;
  monthlyTokenLimit: string;
  remark: string;
  scopeType: AiQuotaScopeType;
  targetUserId: string | undefined;
  userDefaultDailyRequestLimit: string;
  userDefaultDailyTokenLimit: string;
  userDefaultMonthlyRequestLimit: string;
  userDefaultMonthlyTokenLimit: string;
}>({
  dailyRequestLimit: '',
  dailyTokenLimit: '',
  modelId: '0',
  monthlyRequestLimit: '',
  monthlyTokenLimit: '',
  remark: '',
  scopeType: 'TENANT_DEFAULT',
  targetUserId: undefined,
  userDefaultDailyRequestLimit: '',
  userDefaultDailyTokenLimit: '',
  userDefaultMonthlyRequestLimit: '',
  userDefaultMonthlyTokenLimit: '',
});

async function loadOptions(): Promise<void> {
  loading.value = true;
  try {
    const [users, models] = await Promise.all([
      getUserOptionsApi().catch(() => [] as UserOptionVO[]),
      getAiModelOptionsApi().catch(() => [] as AiModelOptionVO[]),
    ]);
    userOptions.value = users;
    modelOptions.value = models;
  } finally {
    loading.value = false;
  }
}

function hydrate(): void {
  const target = props.policy;
  if (target) {
    form.scopeType = target.scopeType;
    form.targetUserId =
      target.scopeType === 'USER_OVERRIDE' ? target.targetUserId : undefined;
    form.modelId = target.modelId || '0';
    form.dailyRequestLimit = formatQuotaInputValue(target.dailyRequestLimit);
    form.dailyTokenLimit = formatQuotaInputValue(target.dailyTokenLimit);
    form.monthlyRequestLimit = formatQuotaInputValue(
      target.monthlyRequestLimit,
    );
    form.monthlyTokenLimit = formatQuotaInputValue(target.monthlyTokenLimit);
    form.userDefaultDailyRequestLimit = formatQuotaInputValue(
      target.userDefaultDailyRequestLimit,
    );
    form.userDefaultDailyTokenLimit = formatQuotaInputValue(
      target.userDefaultDailyTokenLimit,
    );
    form.userDefaultMonthlyRequestLimit = formatQuotaInputValue(
      target.userDefaultMonthlyRequestLimit,
    );
    form.userDefaultMonthlyTokenLimit = formatQuotaInputValue(
      target.userDefaultMonthlyTokenLimit,
    );
    form.remark = target.remark ?? '';
  } else {
    form.scopeType = 'TENANT_DEFAULT';
    form.targetUserId = undefined;
    form.modelId = '0';
    form.dailyRequestLimit = '';
    form.dailyTokenLimit = '';
    form.monthlyRequestLimit = '';
    form.monthlyTokenLimit = '';
    form.userDefaultDailyRequestLimit = '';
    form.userDefaultDailyTokenLimit = '';
    form.userDefaultMonthlyRequestLimit = '';
    form.userDefaultMonthlyTokenLimit = '';
    form.remark = '';
  }
}

async function handleSubmit(): Promise<void> {
  if (form.scopeType === 'USER_OVERRIDE' && !form.targetUserId) {
    message.warning('用户覆写策略必须选择目标用户');
    return;
  }

  const dailyReq = parseOptionalQuotaInput(form.dailyRequestLimit);
  const dailyTok = parseOptionalQuotaInput(form.dailyTokenLimit);
  const monthReq = parseOptionalQuotaInput(form.monthlyRequestLimit);
  const monthTok = parseOptionalQuotaInput(form.monthlyTokenLimit);
  const uDailyReq = parseOptionalQuotaInput(form.userDefaultDailyRequestLimit);
  const uDailyTok = parseOptionalQuotaInput(form.userDefaultDailyTokenLimit);
  const uMonthReq = parseOptionalQuotaInput(
    form.userDefaultMonthlyRequestLimit,
  );
  const uMonthTok = parseOptionalQuotaInput(form.userDefaultMonthlyTokenLimit);

  if (
    [
      dailyReq,
      dailyTok,
      monthReq,
      monthTok,
      uDailyReq,
      uDailyTok,
      uMonthReq,
      uMonthTok,
    ].some((v) => Number.isNaN(v))
  ) {
    message.warning('配额上限仅支持留空（不限）、0（禁止）或非负整数');
    return;
  }

  saving.value = true;
  try {
    await upsertAiQuotaPolicyApi({
      dailyRequestLimit: dailyReq,
      dailyTokenLimit: dailyTok,
      modelId: form.modelId || '0',
      monthlyRequestLimit: monthReq,
      monthlyTokenLimit: monthTok,
      remark: form.remark.trim() || undefined,
      scopeType: form.scopeType,
      targetUserId:
        form.scopeType === 'USER_OVERRIDE' ? form.targetUserId : '0',
      userDefaultDailyRequestLimit:
        form.scopeType === 'TENANT_DEFAULT' ? uDailyReq : null,
      userDefaultDailyTokenLimit:
        form.scopeType === 'TENANT_DEFAULT' ? uDailyTok : null,
      userDefaultMonthlyRequestLimit:
        form.scopeType === 'TENANT_DEFAULT' ? uMonthReq : null,
      userDefaultMonthlyTokenLimit:
        form.scopeType === 'TENANT_DEFAULT' ? uMonthTok : null,
    });
    message.success('配额策略已保存');
    emit('update:open', false);
    emit('saved');
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '保存配额策略失败'));
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.open,
  (opened) => {
    if (opened) {
      hydrate();
      void loadOptions();
    }
  },
);
</script>

<template>
  <Drawer
    :open="open"
    :title="policy ? '编辑 AI 配额策略' : '新增 / 覆写 AI 配额策略'"
    :width="540"
    @close="emit('update:open', false)"
  >
    <Spin :spinning="loading">
      <div class="flex flex-col gap-3" data-testid="ai-quota-drawer">
        <Alert
          message="输入语义：留空表示不限制（null），填 0 表示显式禁止调用，正整数表示硬性配额上限。"
          show-icon
          type="info"
        />

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-scope">作用域</label>
            <Select
              id="ai-q-scope"
              v-model:value="form.scopeType"
              :disabled="Boolean(policy)"
            >
              <SelectOption
                v-for="opt in AI_QUOTA_SCOPE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </SelectOption>
            </Select>
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-model">适用模型</label>
            <Select
              id="ai-q-model"
              v-model:value="form.modelId"
              :disabled="Boolean(policy)"
            >
              <SelectOption value="0">全局汇总（全部模型）</SelectOption>
              <SelectOption v-for="m in modelOptions" :key="m.id" :value="m.id">
                {{ m.modelName }} ({{ m.modelType }})
              </SelectOption>
            </Select>
          </div>
        </div>

        <div
          v-if="form.scopeType === 'USER_OVERRIDE'"
          class="flex flex-col gap-1"
        >
          <label class="text-xs font-medium" for="ai-q-user">目标用户</label>
          <Select
            id="ai-q-user"
            v-model:value="form.targetUserId"
            :disabled="Boolean(policy)"
            placeholder="选择需覆写配额的用户"
            show-search
          >
            <SelectOption
              v-for="u in userOptions"
              :key="u.userId"
              :value="u.userId"
            >
              {{ u.nickname || u.username }} ({{ u.username }})
            </SelectOption>
          </Select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-dr">日请求上限</label>
            <Input
              id="ai-q-dr"
              v-model:value="form.dailyRequestLimit"
              placeholder="留空不限 / 0 禁止"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-dt">
              日 Token 上限
            </label>
            <Input
              id="ai-q-dt"
              v-model:value="form.dailyTokenLimit"
              placeholder="留空不限 / 0 禁止"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-mr">月请求上限</label>
            <Input
              id="ai-q-mr"
              v-model:value="form.monthlyRequestLimit"
              placeholder="留空不限 / 0 禁止"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-xs font-medium" for="ai-q-mt">
              月 Token 上限
            </label>
            <Input
              id="ai-q-mt"
              v-model:value="form.monthlyTokenLimit"
              placeholder="留空不限 / 0 禁止"
            />
          </div>
        </div>

        <template v-if="form.scopeType === 'TENANT_DEFAULT'">
          <div
            class="text-muted-foreground border-border border-t pt-2 text-xs font-medium"
          >
            默认单人基线配额（未单独覆写的用户按此生效）
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="flex flex-col gap-1">
              <label class="text-xs font-medium" for="ai-q-udr">
                单人日请求上限
              </label>
              <Input
                id="ai-q-udr"
                v-model:value="form.userDefaultDailyRequestLimit"
                placeholder="留空不限 / 0 禁止"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-xs font-medium" for="ai-q-udt">
                单人日 Token 上限
              </label>
              <Input
                id="ai-q-udt"
                v-model:value="form.userDefaultDailyTokenLimit"
                placeholder="留空不限 / 0 禁止"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-xs font-medium" for="ai-q-umr">
                单人月请求上限
              </label>
              <Input
                id="ai-q-umr"
                v-model:value="form.userDefaultMonthlyRequestLimit"
                placeholder="留空不限 / 0 禁止"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label class="text-xs font-medium" for="ai-q-umt">
                单人月 Token 上限
              </label>
              <Input
                id="ai-q-umt"
                v-model:value="form.userDefaultMonthlyTokenLimit"
                placeholder="留空不限 / 0 禁止"
              />
            </div>
          </div>
        </template>

        <div class="flex flex-col gap-1">
          <label class="text-xs font-medium" for="ai-q-remark">备注</label>
          <Input id="ai-q-remark" v-model:value="form.remark" />
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button
            class="border-border bg-card text-foreground cursor-pointer rounded border px-4 py-1.5 text-sm"
            type="button"
            @click="emit('update:open', false)"
          >
            取消
          </button>
          <button
            class="bg-primary text-primary-foreground cursor-pointer rounded border-0 px-4 py-1.5 text-sm disabled:opacity-60"
            :disabled="saving"
            type="button"
            @click="handleSubmit"
          >
            {{ saving ? '保存中...' : '保存策略' }}
          </button>
        </div>
      </div>
    </Spin>
  </Drawer>
</template>
