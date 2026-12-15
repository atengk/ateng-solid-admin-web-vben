import type {
  StarterSelectableNodeVO,
  WorkflowDeptOptionVO,
  WorkflowRecipientOptionsVO,
  WorkflowRoleOptionVO,
  WorkflowUserOptionVO,
} from '../api/types';

import { computed, ref, watch } from 'vue';

import { useTenantStore } from '#/store';

import { getRecipientOptionsApi } from '../api/workflow';

/**
 * 统一审批选人非敏感选项缓存 Composable（租户切换自动清空并支持按发起人自选范围过滤候选人员）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

export function formatWorkflowUserLabel(user: WorkflowUserOptionVO): string {
  const name = user.nickname?.trim() || user.username;
  return user.deptName ? `${name}（${user.deptName}）` : name;
}

/** 按后端 `StarterSelectableNodeVO` 规则筛选允许的在职候选审批人。 */
export function filterSelectableUsers(
  node: StarterSelectableNodeVO,
  users: readonly WorkflowUserOptionVO[],
): WorkflowUserOptionVO[] {
  const candidateIds = node.candidateIds ?? [];
  if (candidateIds.length === 0) {
    return [...users];
  }
  const type = (node.candidateType ?? '').trim().toUpperCase();
  const idSet = new Set(candidateIds);
  if (type === 'DEPT') {
    return users.filter((u) => u.deptId && idSet.has(u.deptId));
  }
  if (type === 'USER') {
    return users.filter((u) => idSet.has(u.userId));
  }
  return [...users];
}

export function useWorkflowRecipients() {
  const tenantStore = useTenantStore();
  const loading = ref(false);
  const loaded = ref(false);
  const departments = ref<WorkflowDeptOptionVO[]>([]);
  const roles = ref<WorkflowRoleOptionVO[]>([]);
  const users = ref<WorkflowUserOptionVO[]>([]);
  let loadSeq = 0;

  const recipients = computed<WorkflowRecipientOptionsVO>(() => ({
    departments: departments.value,
    roles: roles.value,
    users: users.value,
  }));

  function resetRecipients(): void {
    loadSeq += 1;
    departments.value = [];
    roles.value = [];
    users.value = [];
    loaded.value = false;
  }

  async function loadRecipients(options?: {
    force?: boolean;
    keyword?: string;
    limit?: number;
  }): Promise<WorkflowRecipientOptionsVO> {
    if (loaded.value && !options?.force && !options?.keyword) {
      return recipients.value;
    }
    loadSeq += 1;
    const currentSeq = loadSeq;
    loading.value = true;
    try {
      const result = await getRecipientOptionsApi({
        keyword: options?.keyword,
        limit: options?.limit ?? 200,
      });
      if (currentSeq !== loadSeq) {
        return recipients.value;
      }
      departments.value = result.departments;
      roles.value = result.roles;
      users.value = result.users;
      loaded.value = !options?.keyword;
      return result;
    } catch {
      if (currentSeq === loadSeq && !options?.keyword) {
        resetRecipients();
      }
      return recipients.value;
    } finally {
      if (currentSeq === loadSeq) {
        loading.value = false;
      }
    }
  }

  watch(
    () => tenantStore.activeTenantId,
    (nextTenant, prevTenant) => {
      if (prevTenant !== undefined && nextTenant !== prevTenant) {
        resetRecipients();
      }
    },
  );

  return {
    departments,
    loaded,
    loading,
    loadRecipients,
    recipients,
    resetRecipients,
    roles,
    users,
  };
}
