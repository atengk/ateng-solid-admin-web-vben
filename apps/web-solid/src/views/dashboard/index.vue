<script lang="ts" setup>
import type { DashboardShortcutItem } from './dashboard-helper';

import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { useAccess } from '@vben/access';
import {
  ChevronRight,
  ExternalLink,
  IconifyIcon,
  LockKeyhole,
  LogOut,
  UserRoundPen,
} from '@vben/icons';
import { useAccessStore } from '@vben/stores';
import { isHttpUrl, openWindow } from '@vben/utils';

import { Alert, Avatar, Button, Card, Tag } from 'antdv-next';

import {
  PASSWORD_REMINDER_DISMISS_PREFIX,
  useAuthStore,
  useTenantStore,
} from '#/store';
import {
  formatAvatarInitial,
  normalizeAvatarSrc,
  resolveVbenMenuIcon,
} from '#/utils';

import {
  flattenDashboardShortcuts,
  hasAccessibleMenuPath,
  resolveGreetingText,
} from './dashboard-helper';

defineOptions({ name: 'DashboardWorkspacePage' });

const ONLINE_SESSION_PATH = '/system/online';

const PASSWORD_REMINDER_TITLE =
  '当前账号仍在使用初始或管理员重置口令，为保障账号安全建议尽快修改密码。';

const SECURITY_GUIDELINES = [
  '1. 个人资料页遵循列表脱敏与内存真明文分离，编辑提交使用完整未脱敏值。',
  '2. 角色与菜单权限通过 /admin/auth/info 实时下发，切换租户视角后将自动刷新导航。',
  '3. 修改密码提交后系统将主动注销当前会话，请使用新密码重新登录。',
  '4. 平台专属（platformOnly）菜单仅在平台默认租户视角下展示，不向普通租户公开。',
] as const;

const router = useRouter();
const accessStore = useAccessStore();
const authStore = useAuthStore();
const tenantStore = useTenantStore();
const { hasAccessByCodes } = useAccess();

const dismissedReminder = ref(false);

const profile = computed(() => authStore.profile);
const displayName = computed(
  () => profile.value?.nickname || profile.value?.username || '管理员',
);
const greetingText = computed(() => resolveGreetingText());
const avatarSrc = computed(() => normalizeAvatarSrc(profile.value?.avatar));
const avatarText = computed(() =>
  formatAvatarInitial(profile.value?.nickname, profile.value?.username),
);
const roleList = computed(() => authStore.roles);

const tenantDisplay = computed(() => {
  if (!authStore.tenantEnabled) {
    return '未开启多租户（单租户默认上下文）';
  }
  return `${tenantStore.activeTenantName} (${tenantStore.activeTenantId})`;
});

const loginRecordDisplay = computed(
  () =>
    [profile.value?.loginIp, profile.value?.loginDate]
      .filter(Boolean)
      .join(' · ') || '暂无登录记录',
);

const permissionSummary = computed(() => {
  if (authStore.permissions.includes('*:*:*')) {
    return '全权限通配 (*:*:*)';
  }
  return `${authStore.permissions.length} 项`;
});

const tenantRuntimeModeLabel = computed(() => {
  if (!authStore.tenantEnabled) {
    return '单租户默认态';
  }
  return tenantStore.isObservingTenant ? '跨租户观察中' : '多租户隔离已开启';
});

const shortcuts = computed(() =>
  flattenDashboardShortcuts(accessStore.accessMenus),
);

const canViewOnlineUsers = computed(() => {
  if (
    !hasAccessByCodes(['auth:online:list']) ||
    !hasAccessibleMenuPath(accessStore.accessMenus, ONLINE_SESSION_PATH)
  ) {
    return false;
  }
  // 同时核验当前路由表存在真实可达页面，避免跨租户观察态保留超管通配权限码时越权跳转
  const resolved = router.resolve(ONLINE_SESSION_PATH);
  return (
    resolved.matched.length > 0 &&
    resolved.name !== 'FallbackNotFound' &&
    resolved.name !== 'Forbidden' &&
    resolved.matched.some((record) => record.path !== '/:path(.*)*')
  );
});

const dismissStorageKey = computed(
  () =>
    `${PASSWORD_REMINDER_DISMISS_PREFIX}${profile.value?.userId || 'anonymous'}`,
);

function syncDismissedFromStorage(): void {
  if (typeof sessionStorage === 'undefined') {
    dismissedReminder.value = false;
    return;
  }
  try {
    dismissedReminder.value =
      sessionStorage.getItem(dismissStorageKey.value) === '1';
  } catch {
    dismissedReminder.value = false;
  }
}

watch(dismissStorageKey, syncDismissedFromStorage, { immediate: true });

const showPwdReminder = computed<boolean>(
  () => authStore.passwordNeedsChange && !dismissedReminder.value,
);

function dismissPasswordReminder(): void {
  dismissedReminder.value = true;
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    sessionStorage.setItem(dismissStorageKey.value, '1');
  } catch {
    // 浏览器禁用会话存储时静默降级为内存状态
  }
}

async function goToProfile(focusPassword = false): Promise<void> {
  await router.push({
    name: 'Profile',
    query: focusPassword ? { tab: 'password' } : undefined,
  });
}

async function handleOpenShortcut(item: DashboardShortcutItem): Promise<void> {
  if (item.isExternal || isHttpUrl(item.path)) {
    openWindow(item.path);
    return;
  }
  await router.push(item.path);
}

async function goToOnline(): Promise<void> {
  await router.push(ONLINE_SESSION_PATH);
}

async function handleEmptyLogout(): Promise<void> {
  await authStore.logout();
}
</script>

<template>
  <div class="space-y-4 p-4 md:p-5" data-testid="dashboard-page">
    <!-- 1. 非阻塞改密提醒横幅 -->
    <Alert
      v-if="showPwdReminder"
      :title="PASSWORD_REMINDER_TITLE"
      data-testid="dashboard-pwd-reminder"
      show-icon
      type="warning"
    >
      <template #icon>
        <LockKeyhole class="size-4" />
      </template>
      <template #action>
        <div class="flex flex-wrap items-center gap-2">
          <Button
            data-testid="dashboard-pwd-go-btn"
            size="small"
            type="primary"
            @click="goToProfile(true)"
          >
            立即修改密码
          </Button>
          <Button
            data-testid="dashboard-pwd-dismiss-btn"
            size="small"
            @click="dismissPasswordReminder"
          >
            本次不再提醒
          </Button>
        </div>
      </template>
    </Alert>

    <!-- 2. 问候与身份摘要卡片（含三列工作态摘要） -->
    <Card>
      <div
        class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"
      >
        <div class="flex items-center gap-4">
          <Avatar
            :size="52"
            :src="avatarSrc || undefined"
            class="bg-primary/10 text-primary shrink-0 font-semibold"
          >
            {{ avatarText }}
          </Avatar>
          <div class="space-y-1.5">
            <h1 class="text-foreground text-lg font-semibold leading-tight">
              {{ greetingText }}，{{ displayName }}
            </h1>
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-muted-foreground font-mono text-xs">
                {{ profile?.username || '-' }}
              </span>
              <span
                v-if="roleList.length > 0"
                class="text-muted-foreground text-xs"
              >
                ·
              </span>
              <Tag v-for="role in roleList" :key="role" color="blue">
                {{ role }}
              </Tag>
              <Tag v-if="roleList.length === 0">已认证用户</Tag>
            </div>
          </div>
        </div>

        <Button @click="goToProfile(false)">
          <span class="inline-flex items-center gap-1.5">
            <UserRoundPen class="size-4" />
            个人中心
          </span>
        </Button>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="border-border bg-muted/40 rounded-lg border px-4 py-3">
          <div class="text-muted-foreground text-xs">当前账号</div>
          <div
            class="text-foreground mt-1 truncate font-mono text-sm font-medium"
          >
            {{ profile?.username || '-' }}
          </div>
        </div>

        <div class="border-border bg-muted/40 rounded-lg border px-4 py-3">
          <div class="flex items-center justify-between gap-2">
            <span class="text-muted-foreground text-xs">当前工作租户</span>
            <Tag v-if="tenantStore.isObservingTenant" color="warning">
              跨租户观察中
            </Tag>
          </div>
          <div class="text-foreground mt-1 truncate text-sm font-medium">
            {{ tenantDisplay }}
          </div>
        </div>

        <div class="border-border bg-muted/40 rounded-lg border px-4 py-3">
          <div class="text-muted-foreground text-xs">最近登录记录</div>
          <div
            class="text-foreground mt-1 truncate font-mono text-sm font-medium"
          >
            {{ loginRecordDisplay }}
          </div>
        </div>
      </div>
    </Card>

    <!-- 3. 快捷功能导航卡片（动态扁平化菜单入口 / 零菜单安全兜底） -->
    <Card>
      <template #title>
        <span class="text-base font-semibold">快捷功能导航</span>
      </template>
      <template v-if="shortcuts.length > 0" #extra>
        <span class="text-muted-foreground text-xs">
          共 {{ shortcuts.length }} 项可用入口
        </span>
      </template>

      <div
        v-if="!authStore.hasAccessibleMenus || shortcuts.length === 0"
        class="border-border bg-muted/30 flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center"
        data-testid="dashboard-empty-menus-card"
      >
        <div class="space-y-1">
          <div class="text-foreground text-sm font-medium">
            当前账号暂无可访问的业务菜单
          </div>
          <div class="text-muted-foreground text-xs">
            请联系管理员分配角色与菜单权限，或退出当前账号后切换有权限的管理员登录。
          </div>
        </div>
        <Button
          data-testid="dashboard-empty-logout-btn"
          danger
          type="primary"
          @click="handleEmptyLogout"
        >
          <span class="inline-flex items-center gap-1.5">
            <LogOut class="size-4" />
            退出登录
          </span>
        </Button>
      </div>

      <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          v-for="item in shortcuts"
          :key="item.path"
          :data-testid="`dashboard-shortcut-${item.path}`"
          class="border-border bg-card hover:border-primary/60 hover:bg-accent/40 group flex cursor-pointer flex-col justify-between gap-2.5 rounded-lg border p-3.5 text-left transition-colors"
          type="button"
          @click="handleOpenShortcut(item)"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <IconifyIcon
                :icon="resolveVbenMenuIcon(item.icon) || 'ep:menu'"
                class="text-primary size-4 shrink-0"
              />
              <span
                class="text-foreground group-hover:text-primary truncate text-sm font-medium transition-colors"
              >
                {{ item.title }}
              </span>
              <ExternalLink
                v-if="item.isExternal"
                class="text-muted-foreground size-3.5 shrink-0"
              />
            </div>
            <Tag v-if="item.platformOnly" class="shrink-0">平台专属</Tag>
          </div>

          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="text-muted-foreground truncate">
              {{
                item.groupTitle || (item.isExternal ? '外部链接' : '业务功能')
              }}
            </span>
            <span class="text-muted-foreground truncate font-mono">
              {{ item.path }}
            </span>
          </div>
        </button>
      </div>
    </Card>

    <!-- 4. 框架运行态概要 & 账号与安全规范指引 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <template #title>
          <span class="text-base font-semibold">框架运行态概要</span>
        </template>

        <div class="divide-border divide-y text-sm">
          <div
            class="flex items-center justify-between gap-4 py-2.5 first:pt-0"
          >
            <span class="text-muted-foreground">多租户运行模式</span>
            <span class="text-foreground font-medium">
              {{ tenantRuntimeModeLabel }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-4 py-2.5">
            <span class="text-muted-foreground">当前工作租户 ID</span>
            <span class="text-foreground font-mono">
              {{ tenantStore.activeTenantId }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-4 py-2.5">
            <span class="text-muted-foreground">所属租户 ID</span>
            <span class="text-foreground font-mono">
              {{ tenantStore.ownerTenantId }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-4 py-2.5">
            <span class="text-muted-foreground">权限点总数</span>
            <span class="text-foreground font-medium">
              {{ permissionSummary }}
            </span>
          </div>
          <div class="flex items-center justify-between gap-4 py-2.5 last:pb-0">
            <span class="text-muted-foreground">前端运行架构</span>
            <span class="text-foreground text-right text-xs">
              VBen Admin v5 · antdv-next · Vue 3.5 · Pinia
            </span>
          </div>
        </div>
      </Card>

      <Card>
        <template #title>
          <span class="text-base font-semibold">账号与安全规范指引</span>
        </template>
        <template v-if="canViewOnlineUsers" #extra>
          <Button
            data-testid="dashboard-online-link"
            size="small"
            type="link"
            @click="goToOnline"
          >
            <span class="inline-flex items-center gap-1">
              查看在线会话
              <ChevronRight class="size-3.5" />
            </span>
          </Button>
        </template>

        <ul class="text-muted-foreground space-y-2.5 text-xs leading-relaxed">
          <li v-for="line in SECURITY_GUIDELINES" :key="line">
            {{ line }}
          </li>
        </ul>
      </Card>
    </div>
  </div>
</template>
