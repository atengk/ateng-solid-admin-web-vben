<script lang="ts" setup>
import type { TableColumnsType } from 'antdv-next';

import type { ScreenPageItemVO, ScreenShareVO } from '../api/types';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer, useVbenModal } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  DatePicker,
  Input,
  InputPassword,
  message,
  Modal,
  Table,
  Tag,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';

import {
  createScreenShareApi,
  deleteScreenShareApi,
  getScreenSharesApi,
  revokeScreenShareApi,
} from '../api/screen-admin';
import ScreenShareOnceModal from './screen-share-once-modal.vue';

/**
 * 大屏投屏分享治理抽屉（760px）：
 * 仅允许已发布大屏创建免登录分享链接（可选口令与过期时间），
 * 创建后一次性弹出完整投屏 URL 弹窗；列表实时展示 `onlineCount` 在线投屏人数并支持撤销与删除瞬断。
 *
 * @author Ateng
 * @since 2026-12-12
 */
export interface ScreenShareDrawerData {
  screen: ScreenPageItemVO;
}

defineOptions({ name: 'ScreenShareDrawer' });

const emit = defineEmits<{
  changed: [];
}>();

const currentScreen = ref<null | ScreenPageItemVO>(null);
const loading = ref<boolean>(false);
const creating = ref<boolean>(false);
const shares = ref<ScreenShareVO[]>([]);
const formError = ref<string>('');

const formState = reactive<{
  expireTime: string | undefined;
  passcode: string;
  shareName: string;
}>({
  expireTime: undefined,
  passcode: '',
  shareName: '',
});

const isPublishedScreen = computed(
  () => currentScreen.value?.status === 'PUBLISHED',
);

const [ShareOnceModal, shareOnceModalApi] = useVbenModal({
  connectedComponent: ScreenShareOnceModal,
});

const tableColumns: TableColumnsType<ScreenShareVO> = [
  { dataIndex: 'shareName', key: 'shareName', title: '分享名称', width: 150 },
  {
    dataIndex: 'tokenPrefix',
    key: 'tokenPrefix',
    title: '凭证前缀',
    width: 110,
  },
  {
    align: 'center',
    dataIndex: 'passcodeRequired',
    key: 'passcodeRequired',
    title: '口令保护',
    width: 88,
  },
  {
    align: 'center',
    dataIndex: 'onlineCount',
    key: 'onlineCount',
    title: '在线人数',
    width: 84,
  },
  {
    align: 'center',
    dataIndex: 'revoked',
    key: 'status',
    title: '状态',
    width: 84,
  },
  {
    dataIndex: 'expireTime',
    key: 'expireTime',
    title: '有效期至',
    width: 150,
  },
  {
    align: 'center',
    key: 'actions',
    title: '操作',
    width: 120,
  },
];

function resolveShareStatusMeta(share: ScreenShareVO): {
  color: 'default' | 'error' | 'success';
  label: string;
} {
  if (share.revoked) {
    return { color: 'error', label: '已撤销' };
  }
  if (share.expireTime) {
    const normalized = share.expireTime.includes('T')
      ? share.expireTime
      : share.expireTime.replace(' ', 'T');
    const expireMs = Date.parse(normalized);
    if (Number.isFinite(expireMs) && expireMs <= Date.now()) {
      return { color: 'default', label: '已过期' };
    }
  }
  return { color: 'success', label: '生效中' };
}

function resetForm(): void {
  formError.value = '';
  formState.shareName = '';
  formState.passcode = '';
  formState.expireTime = undefined;
}

async function loadShares(): Promise<void> {
  const screenId = currentScreen.value?.id;
  if (!screenId) {
    shares.value = [];
    return;
  }
  loading.value = true;
  try {
    shares.value = await getScreenSharesApi(screenId);
  } catch (error) {
    message.error(resolveContextualErrorMessage(error, '加载投屏分享记录失败'));
  } finally {
    loading.value = false;
  }
}

async function handleCreateShare(): Promise<void> {
  const screenId = currentScreen.value?.id;
  if (!screenId || creating.value) {
    return;
  }
  const shareName = formState.shareName.trim();
  const passcode = formState.passcode.trim();
  if (!shareName) {
    formError.value = '请输入分享名称';
    return;
  }
  if (passcode && (passcode.length < 4 || passcode.length > 32)) {
    formError.value = '查看口令长度需在 4 ~ 32 位之间，或留空表示免口令';
    return;
  }

  formError.value = '';
  creating.value = true;
  try {
    const created = await createScreenShareApi(screenId, {
      expireTime: formState.expireTime?.trim() || null,
      passcode: passcode || undefined,
      shareName,
    });
    shareOnceModalApi
      .setData({
        expireTime: created.expireTime,
        passcodeRequired: created.passcodeRequired,
        shareName: created.shareName,
        sharePath: created.sharePath,
        shareToken: created.shareToken,
      })
      .open();
    resetForm();
    await loadShares();
    emit('changed');
  } catch (error) {
    formError.value = resolveContextualErrorMessage(
      error,
      '创建投屏分享失败，请检查输入',
    );
  } finally {
    creating.value = false;
  }
}

function handleRevokeShare(row: ScreenShareVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认撤销投屏分享【${row.shareName}】吗？正在观看该链接的投屏端将在毫秒内强制断线且不可恢复。`,
    okButtonProps: { danger: true },
    okText: '确认撤销',
    onOk: async () => {
      try {
        await revokeScreenShareApi(row.id);
        message.success(`已撤销分享【${row.shareName}】`);
        await loadShares();
        emit('changed');
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '撤销投屏分享失败'));
      }
    },
    title: '撤销投屏分享确认',
  });
}

function handleDeleteShare(row: ScreenShareVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: `确认删除投屏分享【${row.shareName}】吗？相关凭证与连接将被永久清理。`,
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteScreenShareApi(row.id);
        message.success(`已删除分享【${row.shareName}】`);
        await loadShares();
        emit('changed');
      } catch (error) {
        message.error(resolveContextualErrorMessage(error, '删除投屏分享失败'));
      }
    },
    title: '删除投屏分享确认',
  });
}

const [Drawer, drawerApi] = useVbenDrawer<ScreenShareDrawerData>({
  class: 'w-[780px]',
  onClosed: () => {
    currentScreen.value = null;
    shares.value = [];
    resetForm();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      resetForm();
      return;
    }
    const incoming = drawerApi.getData();
    currentScreen.value = incoming?.screen ?? null;
    drawerApi.setState({
      title: incoming?.screen
        ? `投屏分享治理 · ${incoming.screen.screenName}`
        : '投屏分享治理',
    });
    resetForm();
    void loadShares();
  },
  showCancelButton: false,
  showConfirmButton: false,
  title: '投屏分享治理',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="screen-share-drawer">
      <Alert
        v-if="currentScreen && !isPublishedScreen"
        show-icon
        title="当前大屏尚未处于已发布状态，仅已发布的大屏允许新建免登录投屏分享。"
        type="warning"
        variant="outlined"
      />

      <div class="border-border bg-muted/40 rounded-lg border p-3.5">
        <div class="mb-2.5 flex items-center justify-between">
          <span class="text-foreground text-sm font-medium">
            新建受控投屏分享
          </span>
          <Button size="small" type="link" @click="loadShares">
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:refresh" />
            </template>
            刷新列表
          </Button>
        </div>

        <Alert
          v-if="formError"
          class="mb-3"
          data-testid="screen-share-form-error"
          show-icon
          :title="formError"
          type="error"
          variant="outlined"
        />

        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">
              分享名称 <span class="text-red-500">*</span>
            </label>
            <Input
              v-model:value="formState.shareName"
              allow-clear
              data-testid="screen-share-name-input"
              :maxlength="120"
              placeholder="例如：一楼展厅电视墙"
            />
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">查看口令</label>
            <InputPassword
              v-model:value="formState.passcode"
              allow-clear
              data-testid="screen-share-passcode-input-create"
              :maxlength="32"
              placeholder="留空免口令，填写需 4 ~ 32 位"
            />
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div class="flex min-w-[240px] flex-1 flex-col gap-1">
            <label class="text-foreground text-xs font-medium">过期时间</label>
            <DatePicker
              v-model:value="formState.expireTime"
              allow-clear
              class="w-full"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="留空表示长期有效"
              show-time
              value-format="YYYY-MM-DD HH:mm:ss"
            />
          </div>

          <Button
            data-testid="screen-share-create-btn"
            :disabled="!isPublishedScreen"
            :loading="creating"
            type="primary"
            @click="handleCreateShare"
          >
            <template #icon>
              <IconifyIcon class="size-3.5" icon="ep:plus" />
            </template>
            生成投屏链接
          </Button>
        </div>
      </div>

      <Table
        bordered
        :columns="tableColumns"
        :data-source="shares"
        :loading="loading"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'tokenPrefix'">
            <code class="text-muted-foreground font-mono text-xs">
              {{ (record as ScreenShareVO).tokenPrefix }}***
            </code>
          </template>

          <template v-else-if="column.key === 'passcodeRequired'">
            <Tag
              :color="
                (record as ScreenShareVO).passcodeRequired
                  ? 'warning'
                  : 'default'
              "
            >
              {{
                (record as ScreenShareVO).passcodeRequired ? '口令' : '免口令'
              }}
            </Tag>
          </template>

          <template v-else-if="column.key === 'onlineCount'">
            <span class="font-medium tabular-nums">
              {{ (record as ScreenShareVO).onlineCount }}
            </span>
          </template>

          <template v-else-if="column.key === 'status'">
            <Tag :color="resolveShareStatusMeta(record as ScreenShareVO).color">
              {{ resolveShareStatusMeta(record as ScreenShareVO).label }}
            </Tag>
          </template>

          <template v-else-if="column.key === 'expireTime'">
            <span class="text-muted-foreground text-xs tabular-nums">
              {{ (record as ScreenShareVO).expireTime || '长期有效' }}
            </span>
          </template>

          <template v-else-if="column.key === 'actions'">
            <div class="inline-flex items-center gap-1 whitespace-nowrap">
              <Button
                v-if="!(record as ScreenShareVO).revoked"
                class="px-1"
                :data-testid="`screen-share-revoke-btn-${(record as ScreenShareVO).id}`"
                size="small"
                type="link"
                @click="handleRevokeShare(record as ScreenShareVO)"
              >
                撤销
              </Button>
              <Button
                class="px-1"
                danger
                :data-testid="`screen-share-delete-btn-${(record as ScreenShareVO).id}`"
                size="small"
                type="link"
                @click="handleDeleteShare(record as ScreenShareVO)"
              >
                删除
              </Button>
            </div>
          </template>
        </template>
      </Table>
    </div>

    <ShareOnceModal />
  </Drawer>
</template>
