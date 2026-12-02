<script setup lang="ts">
import type { FormInstance, Rule } from 'antdv-next';

import type { GenderValue, PersonalProfileVO, SelectOption } from '#/api';

import { computed, reactive, ref, watch } from 'vue';

import { RotateCw } from '@vben/icons';

import {
  Alert,
  Button,
  Form,
  FormItem,
  Input,
  message,
  Radio,
  RadioGroup,
} from 'antdv-next';

import { resolveContextualErrorMessage, updatePersonalProfileApi } from '#/api';
import { useAuthStore } from '#/store';
import { DEFAULT_GENDER_OPTIONS } from '#/utils';

/**
 * 个人中心基本资料表单面板：绑定内存真明文个人资料，支持字段校验、还原及冲突内联错误提示。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'ProfileBaseSetting' });

const props = withDefaults(
  defineProps<{
    /** 动态性别字典下拉项（含默认兜底） */
    genderOptions?: SelectOption<string>[];
    /** 外部资料加载状态 */
    loading?: boolean;
    /** 后端拉取的内存真明文个人资料 */
    profile: null | PersonalProfileVO;
  }>(),
  {
    genderOptions: () => [...DEFAULT_GENDER_OPTIONS],
    loading: false,
  },
);

const emit = defineEmits<{
  /** 基本资料成功更新后触发，通知父容器刷新档案摘要 */
  saved: [];
}>();

const PHONE_PATTERN = /^1[3-9]\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const authStore = useAuthStore();
const formRef = ref<FormInstance>();
const saving = ref(false);
const submitError = ref('');

const formState = reactive<{
  email: string;
  gender: GenderValue;
  nickname: string;
  phone: string;
}>({
  email: '',
  gender: '2',
  nickname: '',
  phone: '',
});

const resolvedGenderOptions = computed(() =>
  props.genderOptions.length > 0 ? props.genderOptions : DEFAULT_GENDER_OPTIONS,
);

function syncFormFromProfile(source: null | PersonalProfileVO): void {
  formState.nickname = source?.nickname ?? '';
  formState.phone = source?.phone ?? '';
  formState.email = source?.email ?? '';
  formState.gender = source?.gender ?? '2';
  submitError.value = '';
  formRef.value?.clearValidate();
}

watch(
  () => props.profile,
  (nextProfile) => {
    syncFormFromProfile(nextProfile);
  },
  { immediate: true },
);

const formRules: Record<string, Rule[]> = {
  email: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          return;
        }
        if (trimmed.length > 64 || !EMAIL_PATTERN.test(trimmed)) {
          throw new Error('请输入合法电子邮箱（不超过 64 个字符）');
        }
      },
    },
  ],
  nickname: [
    {
      required: true,
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (trimmed.length < 2 || trimmed.length > 30) {
          throw new Error('用户昵称长度须为 2~30 个字符');
        }
      },
    },
  ],
  phone: [
    {
      trigger: 'blur',
      validator: async (_rule, value: string) => {
        const trimmed = (value ?? '').trim();
        if (!trimmed) {
          return;
        }
        if (!PHONE_PATTERN.test(trimmed)) {
          throw new Error('请输入正确的 11 位手机号码');
        }
      },
    },
  ],
};

function handleReset(): void {
  syncFormFromProfile(props.profile);
}

async function handleSave(): Promise<void> {
  if (saving.value || props.loading || !props.profile) {
    return;
  }
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  saving.value = true;
  submitError.value = '';
  try {
    const trimmedNickname = formState.nickname.trim();
    const trimmedPhone = formState.phone.trim();
    const trimmedEmail = formState.email.trim();
    await updatePersonalProfileApi({
      email: trimmedEmail || null,
      gender: formState.gender,
      nickname: trimmedNickname,
      phone: trimmedPhone || null,
    });
    authStore.updateUserSummary({ nickname: trimmedNickname });
    message.success('已保存个人资料');
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存个人资料失败，请核对手机或邮箱后重试',
    );
  } finally {
    saving.value = false;
  }
}

function handleFormKeydownEnter(event: KeyboardEvent): void {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.tagName === 'BUTTON' || target.tagName === 'TEXTAREA')
  ) {
    return;
  }
  event.preventDefault();
  void handleSave();
}

/**
 * 仅清理提交失败错误横幅，保留用户已输入草稿内容。
 */
function clearError(): void {
  submitError.value = '';
}

defineExpose({
  clearError,
});
</script>

<template>
  <div
    class="flex max-w-xl flex-col gap-4"
    @keydown.enter="handleFormKeydownEnter"
  >
    <Alert
      v-if="submitError"
      data-testid="profile-basic-error"
      show-icon
      :title="submitError"
      type="error"
      variant="outlined"
    />

    <Form
      ref="formRef"
      :label-col="{ style: { width: '96px' } }"
      :model="formState"
      :rules="formRules"
      layout="horizontal"
    >
      <FormItem label="登录账号">
        <Input disabled :value="profile?.username ?? ''" />
        <template #extra>
          <span class="text-xs text-muted-foreground">
            登录账号不可自助修改，如需变更请联系管理员
          </span>
        </template>
      </FormItem>

      <FormItem label="用户昵称" name="nickname" required>
        <Input
          v-model:value="formState.nickname"
          allow-clear
          data-testid="profile-nickname-input"
          :maxlength="30"
          placeholder="请输入 2~30 位用户昵称"
        />
      </FormItem>

      <FormItem label="手机号码" name="phone">
        <Input
          v-model:value="formState.phone"
          allow-clear
          data-testid="profile-phone-input"
          :maxlength="11"
          placeholder="请输入 11 位手机号码，留空可清空"
        />
      </FormItem>

      <FormItem label="电子邮箱" name="email">
        <Input
          v-model:value="formState.email"
          allow-clear
          data-testid="profile-email-input"
          :maxlength="64"
          placeholder="请输入电子邮箱，留空可清空"
        />
      </FormItem>

      <FormItem label="用户性别" name="gender">
        <RadioGroup
          v-model:value="formState.gender"
          data-testid="profile-gender-group"
        >
          <Radio
            v-for="item in resolvedGenderOptions"
            :key="item.value"
            :data-testid="`profile-gender-radio-${item.value}`"
            :value="item.value"
          >
            {{ item.label }}
          </Radio>
        </RadioGroup>
      </FormItem>

      <FormItem>
        <div class="flex flex-wrap items-center gap-2.5 sm:pl-[96px]">
          <Button
            :disabled="loading || !profile"
            :loading="saving"
            data-testid="profile-save-btn"
            type="primary"
            @click="handleSave"
          >
            保存基本资料
          </Button>
          <Button
            :disabled="saving || loading || !profile"
            data-testid="profile-reset-btn"
            variant="outlined"
            @click="handleReset"
          >
            <template #icon>
              <RotateCw class="size-3.5" />
            </template>
            重置还原
          </Button>
        </div>
      </FormItem>
    </Form>
  </div>
</template>
