<script lang="ts" setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { preferences } from '@vben/preferences';

import {
  Alert,
  Avatar,
  Button,
  Card,
  Descriptions,
  DescriptionsItem,
  Tag,
} from 'antdv-next';

import {
  PASSWORD_REMINDER_DISMISS_PREFIX,
  useAuthStore,
  useTenantStore,
} from '#/store';

/**
 * 管理端受保护首页工作台：展示当前会话身份摘要、工作租户观察态标识与弱口令安全改密提醒。
 *
 * @author Ateng
 * @since 2026-11-29
 */

defineOptions({ name: 'DashboardWorkspace' });

const router = useRouter();
const authStore = useAuthStore();
const tenantStore = useTenantStore();

const reminderDismissed = ref(false);

const profile = computed(() => authStore.profile);
const displayName = computed(
  () => profile.value?.nickname || profile.value?.username || '管理员',
);
const avatarText = computed(() => displayName.value.slice(0, 1).toUpperCase());
const dismissStorageKey = computed(() =>
  profile.value?.userId
    ? `${PASSWORD_REMINDER_DISMISS_PREFIX}${profile.value.userId}`
    : '',
);

function syncDismissedFromSession(storageKey: string): void {
  if (!storageKey || typeof sessionStorage === 'undefined') {
    reminderDismissed.value = false;
    return;
  }
  try {
    reminderDismissed.value = sessionStorage.getItem(storageKey) === '1';
  } catch {
    reminderDismissed.value = false;
  }
}

watch(
  dismissStorageKey,
  (nextKey) => {
    syncDismissedFromSession(nextKey);
  },
  { immediate: true },
);

const showPasswordReminder = computed(
  () => authStore.passwordNeedsChange && !reminderDismissed.value,
);

const tenantSummaryLabel = computed(() => {
  if (!authStore.tenantEnabled) {
    return '未开启多租户（单租户默认上下文）';
  }
  return tenantStore.activeTenantName
    ? `${tenantStore.activeTenantName} (#${tenantStore.activeTenantId})`
    : `租户 #${tenantStore.activeTenantId}`;
});

function handleDismissReminder() {
  const key = dismissStorageKey.value;
  if (key && typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      // 会话存储受限时静默保留内存关闭态
    }
  }
  reminderDismissed.value = true;
}

function handleGoChangePassword() {
  void router.push({ path: '/profile', query: { tab: 'password' } });
}

function handleGoProfile() {
  void router.push({ name: 'Profile' });
}
</script>

<template>
  <Page
    description="展示当前管理端会话身份、租户运行态上下文与系统安全基线信息"
    :title="`欢迎回来，${displayName}`"
  >
    <div class="space-y-4">
      <Alert
        v-if="showPasswordReminder"
        data-testid="dashboard-pwd-reminder"
        show-icon
        title="安全提醒：当前账号仍在使用初始密码或弱口令，建议立即前往个人中心修改密码。"
        type="warning"
        variant="outlined"
      >
        <template #action>
          <div class="flex flex-wrap items-center gap-2">
            <Button size="small" type="primary" @click="handleGoChangePassword">
              立即修改密码
            </Button>
            <Button
              data-testid="dashboard-pwd-dismiss-btn"
              size="small"
              variant="outlined"
              @click="handleDismissReminder"
            >
              暂不提示
            </Button>
          </div>
        </template>
      </Alert>

      <Card title="身份与会话摘要" variant="outlined">
        <template #extra>
          <Button size="small" variant="outlined" @click="handleGoProfile">
            个人中心
          </Button>
        </template>

        <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div class="flex items-center gap-3">
            <Avatar
              :size="56"
              :src="profile?.avatar || preferences.app.defaultAvatar"
            >
              {{ avatarText }}
            </Avatar>
            <div class="space-y-1">
              <div class="text-base font-semibold">
                {{ displayName }}
              </div>
              <div class="text-xs opacity-70">
                账号：{{ profile?.username || '-' }}
              </div>
              <div class="flex flex-wrap gap-1 pt-0.5">
                <Tag
                  v-for="roleCode in authStore.roles"
                  :key="roleCode"
                  color="blue"
                >
                  {{ roleCode }}
                </Tag>
                <Tag v-if="authStore.roles.length === 0">无显式角色</Tag>
              </div>
            </div>
          </div>

          <div class="min-w-0 flex-1">
            <Descriptions :column="{ xs: 1, sm: 2, lg: 3 }" size="small">
              <DescriptionsItem label="用户 ID">
                {{ profile?.userId || '-' }}
              </DescriptionsItem>
              <DescriptionsItem label="工作租户">
                <span>{{ tenantSummaryLabel }}</span>
                <Tag
                  v-if="tenantStore.isObservingTenant"
                  class="ml-2"
                  color="orange"
                >
                  跨租户观察中
                </Tag>
              </DescriptionsItem>
              <DescriptionsItem label="权限点数量">
                {{ authStore.permissions.length }}
              </DescriptionsItem>
              <DescriptionsItem label="最近登录 IP">
                {{ profile?.loginIp || '-' }}
              </DescriptionsItem>
              <DescriptionsItem label="最近登录时间">
                {{ profile?.loginDate || '-' }}
              </DescriptionsItem>
              <DescriptionsItem label="认证头部协议">
                satoken-admin (裸令牌)
              </DescriptionsItem>
            </Descriptions>
          </div>
        </div>
      </Card>

      <div class="grid gap-4 md:grid-cols-2">
        <Card title="多租户运行时基线" variant="outlined">
          <Descriptions :column="1" size="small">
            <DescriptionsItem label="多租户开关状态">
              <Tag :color="authStore.tenantEnabled ? 'green' : 'default'">
                {{ authStore.tenantEnabled ? '已启用' : '未启用' }}
              </Tag>
            </DescriptionsItem>
            <DescriptionsItem label="归属租户 ID">
              {{ tenantStore.ownerTenantId }}
            </DescriptionsItem>
            <DescriptionsItem label="当前请求头 X-Tenant-Id">
              {{ tenantStore.activeTenantId }}
            </DescriptionsItem>
          </Descriptions>
        </Card>

        <Card title="架构与技术栈基线" variant="outlined">
          <Descriptions :column="1" size="small">
            <DescriptionsItem label="核心底座">
              VBen Admin v5 · antdv-next · Vue 3.5 · Pinia
            </DescriptionsItem>
            <DescriptionsItem label="鉴权模式">
              backend 动态路由 + *:*:* 与 super_admin 通配校验
            </DescriptionsItem>
            <DescriptionsItem label="业务模块占位">
              M1 鉴权闭环已就绪，业务菜单自动适配 coming-soon 占位页
            </DescriptionsItem>
          </Descriptions>
        </Card>
      </div>
    </div>
  </Page>
</template>
