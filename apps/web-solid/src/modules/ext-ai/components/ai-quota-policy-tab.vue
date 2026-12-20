<script lang="ts" setup>
import type { AiQuotaPolicyVO } from '../api/types';

import { computed, onMounted, ref } from 'vue';

import { useAccess } from '@vben/access';
import { IconifyIcon } from '@vben/icons';

import { Button, message, Modal, Table, Tag } from 'antdv-next';

import {
  AI_PERMS,
  formatQuotaLimit,
  resolveAiErrorMessage,
} from '../ai-helper';
import { deleteAiQuotaPolicyApi, getAiQuotaPoliciesApi } from '../api/ai';
import AiQuotaPolicyDrawer from './ai-quota-policy-drawer.vue';

/**
 * 双层配额策略页签（Tab A）：
 * 区分展示租户默认（`TENANT_DEFAULT`）与用户覆写（`USER_OVERRIDE`），支持一键删除还原默认基线。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'AiQuotaPolicyTab' });

const { hasAccessByCodes } = useAccess();
const canManage = computed(() => hasAccessByCodes([AI_PERMS.QUOTA_MANAGE]));

const loading = ref(false);
const policies = ref<AiQuotaPolicyVO[]>([]);
const drawerOpen = ref(false);
const activePolicy = ref<AiQuotaPolicyVO | null>(null);

const columns = [
  { dataIndex: 'scopeType', key: 'scopeType', title: '作用域', width: 118 },
  {
    dataIndex: 'targetUserId',
    key: 'targetUserId',
    title: '目标用户',
    width: 132,
  },
  { dataIndex: 'modelId', key: 'modelId', title: '模型范围', width: 140 },
  {
    align: 'right' as const,
    dataIndex: 'dailyRequestLimit',
    key: 'dailyRequestLimit',
    title: '日请求上限',
    width: 110,
  },
  {
    align: 'right' as const,
    dataIndex: 'dailyTokenLimit',
    key: 'dailyTokenLimit',
    title: '日 Token 上限',
    width: 118,
  },
  {
    align: 'right' as const,
    dataIndex: 'monthlyRequestLimit',
    key: 'monthlyRequestLimit',
    title: '月请求上限',
    width: 110,
  },
  {
    align: 'right' as const,
    dataIndex: 'monthlyTokenLimit',
    key: 'monthlyTokenLimit',
    title: '月 Token 上限',
    width: 118,
  },
  { dataIndex: 'remark', ellipsis: true, key: 'remark', title: '备注' },
  { key: 'action', title: '操作', width: 142 },
];

function asRow(record: unknown): AiQuotaPolicyVO {
  return record as AiQuotaPolicyVO;
}

async function loadPolicies(): Promise<void> {
  loading.value = true;
  try {
    policies.value = await getAiQuotaPoliciesApi();
  } catch (error) {
    message.error(resolveAiErrorMessage(error, '加载配额策略列表失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  activePolicy.value = null;
  drawerOpen.value = true;
}

function openEdit(row: AiQuotaPolicyVO): void {
  activePolicy.value = row;
  drawerOpen.value = true;
}

function handleDelete(row: AiQuotaPolicyVO): void {
  Modal.confirm({
    cancelText: '取消',
    content: '确认删除该配额策略吗？删除后将还原为上级默认规则。',
    okButtonProps: { danger: true },
    okText: '确认删除',
    onOk: async () => {
      try {
        await deleteAiQuotaPolicyApi(row.id);
        message.success('已删除配额策略');
        await loadPolicies();
      } catch (error) {
        message.error(resolveAiErrorMessage(error, '删除配额策略失败'));
      }
    },
    title: '删除配额策略',
  });
}

onMounted(() => {
  void loadPolicies();
});
</script>

<template>
  <div
    class="bg-card flex h-full min-h-0 flex-col gap-3 overflow-auto rounded-md p-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="canManage"
          data-testid="ai-quota-add-btn"
          type="primary"
          @click="openCreate"
        >
          <template #icon>
            <IconifyIcon class="size-4" icon="ep:plus" />
          </template>
          新增 / 覆写策略
        </Button>
        <span class="text-muted-foreground text-xs">
          留空 = 不限 · 0 = 显式禁止 · 正整数 = 硬上限
        </span>
      </div>
      <Button size="small" @click="loadPolicies">刷新</Button>
    </div>

    <Table
      bordered
      :columns="columns"
      data-testid="ai-quota-policy-table"
      :data-source="policies"
      :loading="loading"
      :pagination="false"
      row-key="id"
      size="small"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'scopeType'">
          <Tag
            :color="
              asRow(record).scopeType === 'TENANT_DEFAULT' ? 'blue' : 'warning'
            "
          >
            {{
              asRow(record).scopeType === 'TENANT_DEFAULT'
                ? '租户默认'
                : '用户覆写'
            }}
          </Tag>
        </template>
        <template v-else-if="column.key === 'targetUserId'">
          <span class="font-mono text-xs tabular-nums">
            {{
              asRow(record).scopeType === 'USER_OVERRIDE'
                ? asRow(record).targetUserId
                : '全员默认'
            }}
          </span>
        </template>
        <template v-else-if="column.key === 'modelId'">
          {{
            asRow(record).modelId === '0'
              ? '全部模型'
              : asRow(record).modelName || asRow(record).modelId
          }}
        </template>
        <template v-else-if="column.key === 'dailyRequestLimit'">
          <span class="tabular-nums">{{
            formatQuotaLimit(asRow(record).dailyRequestLimit)
          }}</span>
        </template>
        <template v-else-if="column.key === 'dailyTokenLimit'">
          <span class="tabular-nums">{{
            formatQuotaLimit(asRow(record).dailyTokenLimit)
          }}</span>
        </template>
        <template v-else-if="column.key === 'monthlyRequestLimit'">
          <span class="tabular-nums">{{
            formatQuotaLimit(asRow(record).monthlyRequestLimit)
          }}</span>
        </template>
        <template v-else-if="column.key === 'monthlyTokenLimit'">
          <span class="tabular-nums">{{
            formatQuotaLimit(asRow(record).monthlyTokenLimit)
          }}</span>
        </template>
        <template v-else-if="column.key === 'action'">
          <div class="flex items-center gap-1">
            <Button
              v-if="canManage"
              size="small"
              type="link"
              @click="openEdit(asRow(record))"
            >
              编辑
            </Button>
            <Button
              v-if="canManage"
              danger
              size="small"
              type="link"
              @click="handleDelete(asRow(record))"
            >
              删除
            </Button>
          </div>
        </template>
      </template>
    </Table>

    <AiQuotaPolicyDrawer
      v-model:open="drawerOpen"
      :policy="activePolicy"
      @saved="loadPolicies"
    />
  </div>
</template>
