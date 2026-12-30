<script lang="ts" setup>
import type { DesktopDeviceVO } from '../api/desktop';

import { onUnmounted, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Descriptions,
  DescriptionsItem,
  Drawer,
  message,
  Spin,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import { getDesktopDeviceDetailApi } from '../api/desktop';
import {
  copyTextToClipboard,
  formatDeviceOsSummary,
  resolveDesktopChannelMeta,
  resolveDesktopOsMeta,
  resolveDesktopTrustStatusMeta,
} from '../desktop-helper';

/**
 * VBen 桌面终端审计详情抽屉（680px）：
 * 完整呈现终端指纹、运行环境、心跳快照与全生命周期安全审计轨迹
 * （含吊销人/吊销时间/原因、擦除发起人/发起时间及客户端 wipedAt 回执时间）。
 *
 * @author Ateng
 * @since 2026-12-30
 */
defineOptions({ name: 'DesktopDeviceDetailDrawer' });

const props = defineProps<{
  deviceId?: string;
  open: boolean;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const loading = ref(false);
const loadError = ref('');
const detail = ref<DesktopDeviceVO | null>(null);
const copiedState = ref(false);
const copyAnnouncement = ref('');
let loadSeq = 0;
let copyResetTimer: ReturnType<typeof setTimeout> | undefined;

function clearCopyFeedback(): void {
  if (copyResetTimer !== undefined) {
    clearTimeout(copyResetTimer);
    copyResetTimer = undefined;
  }
  copiedState.value = false;
  copyAnnouncement.value = '';
}

function resetState(): void {
  loadSeq += 1;
  clearCopyFeedback();
  loading.value = false;
  loadError.value = '';
  detail.value = null;
}

async function fetchDetail(): Promise<void> {
  const targetId = props.deviceId?.trim();
  if (!targetId) {
    resetState();
    return;
  }
  const currentSeq = ++loadSeq;
  loading.value = true;
  loadError.value = '';
  try {
    const loaded = await getDesktopDeviceDetailApi(targetId);
    if (currentSeq !== loadSeq) {
      return;
    }
    detail.value = loaded;
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    loadError.value = resolveContextualErrorMessage(
      error,
      '加载桌面终端审计详情失败，请关闭后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

async function handleCopyDeviceFingerprint(): Promise<void> {
  const fingerprint = detail.value?.deviceId?.trim();
  if (!fingerprint) {
    return;
  }
  const ok = await copyTextToClipboard(fingerprint);
  clearCopyFeedback();
  if (ok) {
    copiedState.value = true;
    copyAnnouncement.value = '已复制设备指纹';
    message.success('已复制设备指纹');
    copyResetTimer = setTimeout(() => {
      copiedState.value = false;
      copyAnnouncement.value = '';
      copyResetTimer = undefined;
    }, 2000);
  } else {
    copyAnnouncement.value = '复制设备指纹失败';
    message.warning('剪贴板不可用，请手动选择复制设备指纹');
  }
}

function handleClose(): void {
  resetState();
  emit('update:open', false);
}

watch(
  () => [props.open, props.deviceId] as const,
  ([opened]) => {
    if (opened) {
      void fetchDetail();
    } else {
      resetState();
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  clearCopyFeedback();
});
</script>

<template>
  <Drawer
    :open="open"
    :size="680"
    title="桌面终端审计详情"
    @close="handleClose"
  >
    <Spin :spinning="loading">
      <div
        class="flex flex-col gap-4"
        data-testid="desktop-device-detail-drawer"
      >
        <Alert
          v-if="loadError"
          data-testid="desktop-device-detail-error"
          role="alert"
          show-icon
          :title="loadError"
          type="error"
          variant="outlined"
        />

        <template v-else-if="detail">
          <div
            class="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-md border p-4"
          >
            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-foreground truncate text-base font-semibold">
                  {{ detail.deviceName || '未命名桌面终端' }}
                </span>
                <Tag
                  :color="
                    resolveDesktopTrustStatusMeta(detail.trustStatus).color
                  "
                >
                  {{ resolveDesktopTrustStatusMeta(detail.trustStatus).label }}
                </Tag>
                <Tag :color="resolveDesktopOsMeta(detail.osType).color">
                  {{ resolveDesktopOsMeta(detail.osType).label }}
                </Tag>
              </div>
              <span class="text-muted-foreground text-xs">
                员工账号：<strong class="text-foreground font-mono">
                  {{ detail.username }}
                </strong>
                <span class="mx-2">|</span>
                客户端：<span class="text-foreground font-mono">
                  {{ detail.appVersion || '--' }}
                </span>
                （{{ resolveDesktopChannelMeta(detail.channel).label }}）
              </span>
            </div>
          </div>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground m-0 text-sm font-semibold">
              终端标识与心跳快照
            </h3>
            <Descriptions bordered :column="2" size="small">
              <DescriptionsItem label="终端记录 ID">
                <span class="text-muted-foreground font-mono text-xs">
                  {{ detail.id }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="员工账号 / ID">
                <span class="text-foreground font-mono text-xs">
                  {{ detail.username }}（{{ detail.userId }}）
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="设备指纹 (deviceId)" :span="2">
                <div class="flex items-center gap-2">
                  <span
                    class="text-foreground min-w-0 flex-1 font-mono text-xs break-all"
                    data-testid="desktop-device-detail-fingerprint"
                  >
                    {{ detail.deviceId }}
                  </span>
                  <Button
                    :aria-label="`复制设备指纹 ${detail.deviceId}`"
                    class="min-h-6 min-w-6 shrink-0"
                    data-testid="desktop-device-detail-copy-btn"
                    html-type="button"
                    size="small"
                    type="link"
                    @click="handleCopyDeviceFingerprint"
                  >
                    <template #icon>
                      <IconifyIcon
                        class="size-3.5"
                        :icon="copiedState ? 'ep:check' : 'ep:copy-document'"
                      />
                    </template>
                    {{ copiedState ? '已复制' : '复制' }}
                  </Button>
                  <span aria-live="polite" class="sr-only" role="status">
                    {{ copyAnnouncement }}
                  </span>
                </div>
              </DescriptionsItem>
              <DescriptionsItem label="操作系统与架构" :span="2">
                <span class="text-foreground text-xs">
                  {{
                    formatDeviceOsSummary(
                      detail.osType,
                      detail.osVersion,
                      detail.arch,
                    )
                  }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="客户端版本">
                <span class="text-foreground font-mono text-xs">
                  {{ detail.appVersion || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="订阅通道">
                <Tag :color="resolveDesktopChannelMeta(detail.channel).color">
                  {{ resolveDesktopChannelMeta(detail.channel).label }}
                </Tag>
              </DescriptionsItem>
              <DescriptionsItem label="最近心跳时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.lastHeartbeatTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="最近心跳 IP">
                <span
                  class="text-muted-foreground font-mono text-xs tabular-nums"
                >
                  {{ detail.lastIp || '--' }}
                </span>
              </DescriptionsItem>
            </Descriptions>
          </section>

          <section class="flex flex-col gap-2">
            <h3 class="text-foreground m-0 text-sm font-semibold">
              生命周期与安全审计轨迹
            </h3>
            <Descriptions
              bordered
              :column="2"
              data-testid="desktop-device-audit-descriptions"
              size="small"
            >
              <DescriptionsItem label="首次登记时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.createTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="最近更新时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.updateTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="吊销操作人">
                <span class="text-foreground font-mono text-xs">
                  {{ detail.revokedBy || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="吊销时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.revokedTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="擦除发起人">
                <span class="text-foreground font-mono text-xs">
                  {{ detail.wipeRequestedBy || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="擦除发起时间">
                <span class="text-muted-foreground text-xs tabular-nums">
                  {{ detail.wipeRequestedTime || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="擦除完成回执 (wipedAt)" :span="2">
                <span
                  class="text-foreground text-xs font-medium tabular-nums"
                  data-testid="desktop-device-detail-wiped-at"
                >
                  {{ detail.wipedAt || '--' }}
                </span>
              </DescriptionsItem>
              <DescriptionsItem label="吊销 / 擦除原因" :span="2">
                <span
                  class="text-muted-foreground text-xs break-words whitespace-pre-wrap"
                  data-testid="desktop-device-detail-reason"
                >
                  {{ detail.revokeReason || '--' }}
                </span>
              </DescriptionsItem>
            </Descriptions>
          </section>
        </template>
      </div>
    </Spin>
  </Drawer>
</template>
