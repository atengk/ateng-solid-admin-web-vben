<script lang="ts" setup>
import type { DeptTreeVO, PostOptionVO, RoleOptionVO } from '#/api';

import { computed, ref } from 'vue';

import { SUPER_ADMIN_ROLE } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { useUserStore } from '@vben/stores';

import { Alert, InputPassword, Select, Tag, TreeSelect } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import { DEFAULT_TENANT_ID } from '#/api';
import { PasswordPolicyChecklist } from '#/components';
import { useTenantStore } from '#/store';

import { useUserDrawerActions } from '../use-user-drawer';
import {
  createUserDynamicFieldUpdates,
  createUserFormSchema,
} from '../user-config';
import {
  buildAssignablePostOptions,
  buildUserDeptTreeOptions,
  filterAssignableRoles,
} from '../user-helper';

/**
 * 用户新增与编辑表单抽屉：
 * 新增模式自动预填 `sys.user.initPassword`（支持留空回退后端默认或按强口令规则自定义）；
 * 编辑模式锁定登录账号只读、拉取详情真明文联系方式（ADR-0007），并在本人或内置超管时锁定状态及自身角色。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'UserFormDrawer' });

const emit = defineEmits<{
  /** 用户新增或修改成功后触发，通知列表页刷新 */
  saved: [];
}>();

/** 用户抽屉打开入参载荷 */
export interface UserFormDrawerData {
  /** 父视图已缓存的部门选项树（非空时免重复拉取） */
  deptOptions?: DeptTreeVO[];
  /** 新增模式下按左侧部门树预填的归属部门主键 */
  initialDeptId?: string;
  /** 抽屉操作模式 */
  mode: 'create' | 'edit';
  /** 编辑模式下的用户雪花主键 */
  userId?: string;
}

const userStore = useUserStore();
const tenantStore = useTenantStore();

const mode = ref<'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const currentPassword = ref('');
const currentRoleIds = ref<string[]>([]);
const currentPostIds = ref<string[]>([]);
const deptTreeRaw = ref<DeptTreeVO[]>([]);
const postOptionsRaw = ref<PostOptionVO[]>([]);
const roleOptionsRaw = ref<RoleOptionVO[]>([]);
const originalDeptId = ref<string | undefined>(undefined);
const originalDeptName = ref<string | undefined>(undefined);
const targetBuiltinSuperAdmin = ref(false);
const detailLoadFailed = ref(false);
const submitError = ref('');

const allowSuperAdminAssign = computed<boolean>(
  () =>
    tenantStore.activeTenantId === DEFAULT_TENANT_ID &&
    userStore.userRoles.includes(SUPER_ADMIN_ROLE),
);

const isEditingSelf = computed<boolean>(
  () =>
    mode.value === 'edit' &&
    Boolean(editingId.value && editingId.value === userStore.userInfo?.userId),
);

const isStatusLocked = computed<boolean>(
  () =>
    mode.value === 'edit' &&
    (targetBuiltinSuperAdmin.value || isEditingSelf.value),
);

const deptSelectorOptions = computed(() =>
  buildUserDeptTreeOptions(
    deptTreeRaw.value,
    mode.value === 'edit' ? originalDeptId.value : undefined,
    mode.value === 'edit' ? originalDeptName.value : undefined,
  ),
);

const assignablePostOptions = computed(() =>
  buildAssignablePostOptions(
    postOptionsRaw.value,
    mode.value === 'edit' ? currentPostIds.value : [],
  ),
);

const assignableRoleOptions = computed(() =>
  filterAssignableRoles(
    roleOptionsRaw.value,
    allowSuperAdminAssign.value,
    currentRoleIds.value,
    targetBuiltinSuperAdmin.value,
  ),
);

const postSelectOptions = computed(() =>
  assignablePostOptions.value.map((item) => ({
    disabled: item.disabled,
    label: item.postName,
    status: item.status,
    value: item.id,
  })),
);

const roleSelectOptions = computed(() =>
  assignableRoleOptions.value.map((item) => ({
    disabled: item.disabled,
    label: item.roleName,
    value: item.id,
  })),
);

const [Form, formApi] = useVbenForm({
  commonConfig: { componentProps: { class: 'w-full' }, labelWidth: 88 },
  handleValuesChange: (values) => {
    currentPassword.value =
      typeof values.password === 'string' ? values.password : '';
    if (Array.isArray(values.roleIds)) {
      currentRoleIds.value = values.roleIds.map(String);
    }
    if (Array.isArray(values.postIds)) {
      currentPostIds.value = values.postIds.map(String);
    }
  },
  layout: 'horizontal',
  schema: createUserFormSchema(() => mode.value),
  showDefaultActions: false,
});

function syncDynamicFieldProps(): void {
  formApi.updateSchema(
    createUserDynamicFieldUpdates(mode.value === 'edit', isStatusLocked.value),
  );
}

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  currentPassword.value = '';
  currentRoleIds.value = [];
  currentPostIds.value = [];
  deptTreeRaw.value = [];
  postOptionsRaw.value = [];
  roleOptionsRaw.value = [];
  originalDeptId.value = undefined;
  originalDeptName.value = undefined;
  targetBuiltinSuperAdmin.value = false;
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Drawer, drawerApi] = useVbenDrawer<UserFormDrawerData>({
  cancelText: '取消',
  class: 'w-[560px]',
  confirmText: '保存用户',
  destroyOnClose: true,
  onClosed: () => {
    resetLocalState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void initializeDrawer(drawerApi.getData() ?? { mode: 'create' });
    }
  },
});

const { handleConfirm, initializeDrawer } = useUserDrawerActions({
  currentPassword,
  currentPostIds,
  currentRoleIds,
  deptTreeRaw,
  detailLoadFailed,
  drawerApi,
  editingId,
  formApi,
  mode,
  onSaved: () => emit('saved'),
  originalDeptId,
  originalDeptName,
  postOptionsRaw,
  resetLocalState,
  roleOptionsRaw,
  submitError,
  syncDynamicFieldProps,
  targetBuiltinSuperAdmin,
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="user-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="user-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="user-detail-error"
      >
        未能加载用户详情，请关闭抽屉后重试
      </div>

      <Form v-else>
        <template v-if="mode === 'create'" #password="slotProps">
          <div class="flex w-full flex-col gap-1.5">
            <InputPassword
              autocomplete="new-password"
              data-testid="user-form-password"
              :maxlength="20"
              placeholder="已预填系统初始密码，留空由服务端使用默认密码或按规则自定义"
              :value="slotProps.modelValue"
              @update:value="
                (val) => slotProps.componentField['onUpdate:modelValue'](val)
              "
            />
            <PasswordPolicyChecklist :password="currentPassword" />
          </div>
        </template>

        <template #deptId="slotProps">
          <TreeSelect
            allow-clear
            class="w-full"
            data-testid="user-form-dept"
            :field-names="{ children: 'children', label: 'label', value: 'id' }"
            placeholder="请选择归属部门"
            :show-search="{ treeNodeFilterProp: 'label' }"
            tree-default-expand-all
            :tree-data="deptSelectorOptions"
            :value="slotProps.modelValue || undefined"
            @update:value="
              (val) =>
                slotProps.componentField['onUpdate:modelValue'](
                  val || undefined,
                )
            "
          >
            <template #treeTitleRender="node">
              <div class="inline-flex items-center gap-1.5">
                <span>{{ node.label }}</span>
                <Tag v-if="node.status === 1" color="default">已停用</Tag>
              </div>
            </template>
          </TreeSelect>
        </template>

        <template #postIds="slotProps">
          <Select
            allow-clear
            class="w-full"
            data-testid="user-form-posts"
            :max-tag-count="3"
            mode="multiple"
            option-filter-prop="label"
            :options="postSelectOptions"
            placeholder="请选择所属岗位"
            show-search
            :value="
              Array.isArray(slotProps.modelValue) ? slotProps.modelValue : []
            "
            @update:value="
              (val) => slotProps.componentField['onUpdate:modelValue'](val)
            "
          >
            <template #optionRender="{ option }">
              <div class="flex items-center justify-between gap-2">
                <span>{{ option.label }}</span>
                <Tag v-if="option.data?.status === 1" color="default">
                  已停用
                </Tag>
              </div>
            </template>
          </Select>
        </template>

        <template #roleIds="slotProps">
          <div class="flex w-full flex-col gap-1">
            <Select
              allow-clear
              class="w-full"
              data-testid="user-form-roles"
              :disabled="isEditingSelf"
              :max-tag-count="3"
              mode="multiple"
              option-filter-prop="label"
              :options="roleSelectOptions"
              placeholder="请选择分配角色"
              show-search
              :value="
                Array.isArray(slotProps.modelValue) ? slotProps.modelValue : []
              "
              @update:value="
                (val) => slotProps.componentField['onUpdate:modelValue'](val)
              "
            />
            <p
              v-if="isEditingSelf"
              class="m-0 text-xs text-muted-foreground"
              data-testid="user-self-role-lock-hint"
            >
              当前登录账号不可自行修改角色授权
            </p>
          </div>
        </template>
      </Form>
    </div>
  </Drawer>
</template>
