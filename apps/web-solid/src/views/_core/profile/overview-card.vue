<script setup lang="ts">
import type { UploadProps } from 'antdv-next';

import type { PersonalProfileVO } from '#/api';

import { computed, ref } from 'vue';

import { Copy, Eye, EyeOff, ImagePlus, LoaderCircle } from '@vben/icons';

import {
  Alert,
  Avatar,
  Button,
  Card,
  Descriptions,
  DescriptionsItem,
  message,
  Skeleton,
  Tag,
  Upload,
} from 'antdv-next';

import { resolveContextualErrorMessage, uploadProfileAvatarApi } from '#/api';
import { useAuthStore } from '#/store';
import {
  formatAvatarInitial,
  maskEmail,
  maskPhone,
  normalizeAvatarSrc,
} from '#/utils';

/**
 * 个人中心左侧身份概览与头像直传卡片：
 * 展示用户基础角色归属、2MB 图片格式强拦截上传及手机/邮箱默认脱敏展示与内存真明文切换复制。
 *
 * @author Ateng
 * @since 2026-11-29
 */
defineOptions({ name: 'ProfileOverviewCard' });

const props = withDefaults(
  defineProps<{
    /** 是否处于首次加载中状态 */
    loading?: boolean;
    /** 后端拉取的内存真明文个人资料 */
    profile: null | PersonalProfileVO;
    /** 延迟 120ms 骨架屏开关 */
    showSkeleton?: boolean;
  }>(),
  {
    loading: false,
    showSkeleton: false,
  },
);

const emit = defineEmits<{
  /** 头像直传成功后通知父容器更新本地档案地址 */
  avatarUploaded: [avatarUrl: string];
}>();

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_ACCEPT = '.jpg,.jpeg,.png,.webp';
const ALLOWED_AVATAR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const ALLOWED_AVATAR_EXT_PATTERN = /\.(?:jpe?g|png|webp)$/i;
const AVATAR_LIMIT_HINT = '仅支持 JPG、PNG、WEBP 格式且大小不超过 2MB 的图片';

const authStore = useAuthStore();

const avatarUploading = ref(false);
const avatarFailed = ref(false);
const avatarError = ref('');
const phoneVisible = ref(false);
const emailVisible = ref(false);

const displayName = computed(
  () =>
    props.profile?.nickname ||
    authStore.profile?.nickname ||
    props.profile?.username ||
    '管理员',
);

const avatarInitial = computed(() =>
  formatAvatarInitial(
    props.profile?.nickname ?? authStore.profile?.nickname,
    props.profile?.username ?? authStore.profile?.username,
  ),
);

const resolvedAvatarSrc = computed<string | undefined>(() => {
  if (avatarFailed.value) {
    return undefined;
  }
  return normalizeAvatarSrc(props.profile?.avatar ?? authStore.profile?.avatar);
});

const tenantDisplay = computed(() => {
  if (!props.profile) {
    return '--';
  }
  return authStore.tenantEnabled
    ? `${props.profile.tenantName} (${props.profile.tenantId})`
    : '平台默认租户';
});

const deptDisplay = computed(() => props.profile?.deptName?.trim() || '--');

const postDisplay = computed(() =>
  props.profile && props.profile.postNames.length > 0
    ? props.profile.postNames.join(' / ')
    : '--',
);

const lastLoginDisplay = computed(() => {
  const current = props.profile;
  if (!current) {
    return '--';
  }
  return current.loginIp || current.loginDate
    ? `${current.loginIp || '--'} · ${current.loginDate || '--'}`
    : '首次登录管理台';
});

const phoneDisplay = computed(() => {
  const rawPhone = props.profile?.phone?.trim() || '';
  if (!rawPhone) {
    return '--';
  }
  return phoneVisible.value ? rawPhone : maskPhone(rawPhone);
});

const emailDisplay = computed(() => {
  const rawEmail = props.profile?.email?.trim() || '';
  if (!rawEmail) {
    return '--';
  }
  return emailVisible.value ? rawEmail : maskEmail(rawEmail);
});

function handleAvatarError(): boolean {
  avatarFailed.value = true;
  return true;
}

function isValidAvatarFile(file: File): boolean {
  const mimeType = file.type?.toLowerCase().trim() || '';
  const hasValidMime = mimeType
    ? ALLOWED_AVATAR_MIME_TYPES.has(mimeType)
    : ALLOWED_AVATAR_EXT_PATTERN.test(file.name);
  const hasValidExt = !file.name || ALLOWED_AVATAR_EXT_PATTERN.test(file.name);
  return (
    hasValidMime &&
    hasValidExt &&
    file.size > 0 &&
    file.size <= AVATAR_MAX_BYTES
  );
}

const handleBeforeUpload: NonNullable<UploadProps['beforeUpload']> = (file) => {
  if (!isValidAvatarFile(file)) {
    avatarError.value = AVATAR_LIMIT_HINT;
    return false;
  }
  avatarError.value = '';
  return true;
};

const handleCustomUpload: NonNullable<UploadProps['customRequest']> = async (
  options,
) => {
  const rawFile = options.file;
  if (!(rawFile instanceof File)) {
    avatarError.value = AVATAR_LIMIT_HINT;
    options.onError?.(new Error(AVATAR_LIMIT_HINT));
    return;
  }

  if (!isValidAvatarFile(rawFile)) {
    avatarError.value = AVATAR_LIMIT_HINT;
    options.onError?.(new Error(AVATAR_LIMIT_HINT));
    return;
  }

  avatarUploading.value = true;
  avatarError.value = '';
  try {
    const res = await uploadProfileAvatarApi(rawFile);
    avatarFailed.value = false;
    authStore.updateUserSummary({ avatar: res.avatarUrl });
    emit('avatarUploaded', res.avatarUrl);
    message.success('头像已更新');
    options.onSuccess?.(res);
  } catch (error) {
    avatarError.value = resolveContextualErrorMessage(error, AVATAR_LIMIT_HINT);
    options.onError?.(
      error instanceof Error ? error : new Error(avatarError.value),
    );
  } finally {
    avatarUploading.value = false;
  }
};

async function copyPlaintext(
  value: null | string | undefined,
  label: string,
): Promise<void> {
  const trimmed = value?.trim();
  if (!trimmed) {
    return;
  }
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    message.warning(
      `当前浏览器环境不支持自动复制${label}，请切换明文后手动复制`,
    );
    return;
  }
  try {
    await navigator.clipboard.writeText(trimmed);
    message.success(`已复制${label}`);
  } catch {
    message.warning(`复制${label}失败，请切换明文后手动复制`);
  }
}

/**
 * 清理头像失败横幅并复位敏感联系方式明文显隐状态（供切换页签/页面失活调用）。
 */
function clearTransientState(): void {
  avatarError.value = '';
  phoneVisible.value = false;
  emailVisible.value = false;
}

/**
 * 重置头像图片加载失败标记（供父容器刷新资料后恢复渲染）。
 */
function resetAvatarFailed(): void {
  avatarFailed.value = false;
}

defineExpose({
  clearTransientState,
  resetAvatarFailed,
});
</script>

<template>
  <Card
    class="w-full shrink-0 lg:w-96"
    data-testid="profile-overview-card"
    variant="outlined"
  >
    <div
      class="flex flex-col items-center gap-3 border-b border-border pb-4 text-center"
    >
      <Avatar
        :alt="`${displayName}头像`"
        :on-error="handleAvatarError"
        :size="72"
        :src="resolvedAvatarSrc"
        class="bg-primary/12 text-xl font-semibold text-primary"
      >
        {{ avatarInitial }}
      </Avatar>

      <div>
        <h2 class="m-0 text-base font-semibold text-foreground">
          {{ displayName }}
        </h2>
        <div class="mt-0.5 font-mono text-xs text-muted-foreground">
          {{ profile?.username || authStore.profile?.username || '--' }}
        </div>
      </div>

      <div class="flex min-h-6 flex-wrap items-center justify-center gap-1.5">
        <Tag
          v-for="role in profile?.roles ?? []"
          :key="role"
          :color="
            role === '超级管理员' || role === 'super_admin' ? 'blue' : 'default'
          "
        >
          {{ role }}
        </Tag>
        <Tag v-if="!profile?.roles?.length" color="default">普通账号</Tag>
      </div>

      <div data-testid="profile-avatar-upload-input">
        <Upload
          :accept="AVATAR_ACCEPT"
          :before-upload="handleBeforeUpload"
          :custom-request="handleCustomUpload"
          :disabled="avatarUploading"
          :show-upload-list="false"
        >
          <Button :loading="avatarUploading" size="small" variant="outlined">
            <template #icon>
              <LoaderCircle
                v-if="avatarUploading"
                class="size-3.5 animate-spin"
              />
              <ImagePlus v-else class="size-3.5" />
            </template>
            {{ avatarUploading ? '上传中...' : '更换头像' }}
          </Button>
        </Upload>
      </div>

      <Alert
        v-if="avatarError"
        class="w-full text-left"
        closable
        data-testid="profile-avatar-error"
        show-icon
        :title="avatarError"
        type="error"
        variant="outlined"
        @close="avatarError = ''"
      />
    </div>

    <div v-if="loading" class="pt-4" data-testid="profile-overview-loading">
      <Skeleton v-if="showSkeleton" active :paragraph="{ rows: 6 }" />
    </div>

    <Descriptions
      v-else
      bordered
      class="mt-4"
      :column="1"
      size="small"
      :styles="{
        content: { minWidth: 0, wordBreak: 'break-word' },
        label: { whiteSpace: 'nowrap', width: '92px' },
      }"
    >
      <DescriptionsItem label="所属租户">
        {{ tenantDisplay }}
      </DescriptionsItem>
      <DescriptionsItem label="所属部门">
        {{ deptDisplay }}
      </DescriptionsItem>
      <DescriptionsItem label="所属岗位">
        {{ postDisplay }}
      </DescriptionsItem>
      <DescriptionsItem label="手机号码">
        <div class="flex items-center justify-between gap-2">
          <span
            class="font-mono tabular-nums"
            data-testid="profile-phone-display"
          >
            {{ phoneDisplay }}
          </span>
          <span
            v-if="profile?.phone"
            class="inline-flex shrink-0 items-center gap-1"
          >
            <button
              :aria-label="phoneVisible ? '隐藏明文手机' : '显示明文手机'"
              class="inline-flex size-6 cursor-pointer items-center justify-center rounded border-none bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              data-testid="profile-phone-toggle-btn"
              type="button"
              @click="phoneVisible = !phoneVisible"
            >
              <EyeOff v-if="phoneVisible" class="size-3.5" />
              <Eye v-else class="size-3.5" />
            </button>
            <button
              aria-label="复制手机号码"
              class="inline-flex size-6 cursor-pointer items-center justify-center rounded border-none bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              data-testid="profile-phone-copy-btn"
              type="button"
              @click="copyPlaintext(profile?.phone, '手机号码')"
            >
              <Copy class="size-3.5" />
            </button>
          </span>
        </div>
      </DescriptionsItem>
      <DescriptionsItem label="电子邮箱">
        <div class="flex items-center justify-between gap-2">
          <span
            class="truncate font-mono tabular-nums"
            data-testid="profile-email-display"
          >
            {{ emailDisplay }}
          </span>
          <span
            v-if="profile?.email"
            class="inline-flex shrink-0 items-center gap-1"
          >
            <button
              :aria-label="emailVisible ? '隐藏明文邮箱' : '显示明文邮箱'"
              class="inline-flex size-6 cursor-pointer items-center justify-center rounded border-none bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              data-testid="profile-email-toggle-btn"
              type="button"
              @click="emailVisible = !emailVisible"
            >
              <EyeOff v-if="emailVisible" class="size-3.5" />
              <Eye v-else class="size-3.5" />
            </button>
            <button
              aria-label="复制电子邮箱"
              class="inline-flex size-6 cursor-pointer items-center justify-center rounded border-none bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              data-testid="profile-email-copy-btn"
              type="button"
              @click="copyPlaintext(profile?.email, '电子邮箱')"
            >
              <Copy class="size-3.5" />
            </button>
          </span>
        </div>
      </DescriptionsItem>
      <DescriptionsItem label="创建时间">
        <span class="font-mono tabular-nums">
          {{ profile?.createTime || '--' }}
        </span>
      </DescriptionsItem>
      <DescriptionsItem label="最近登录">
        <span class="font-mono tabular-nums">
          {{ lastLoginDisplay }}
        </span>
      </DescriptionsItem>
    </Descriptions>
  </Card>
</template>
