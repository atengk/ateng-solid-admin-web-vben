import type { Ref } from 'vue';

import type { DeptTreeVO, PostOptionVO, RoleOptionVO } from '#/api';

import { nextTick } from 'vue';

import { message } from 'antdv-next';

import {
  createUserApi,
  getConfigByKeyApi,
  getDeptOptionsApi,
  getPostOptionsApi,
  getRoleOptionsApi,
  getUserDetailApi,
  INIT_PASSWORD_CONFIG_KEY,
  resolveContextualErrorMessage,
  updateUserApi,
} from '#/api';
import { preloadDicts } from '#/utils';

import {
  buildUserInitialFormValues,
  toUserDrawerFormState,
} from './user-config';
import { buildUserDrawerPayload } from './user-helper';

/**
 * 用户表单抽屉异步依赖加载（竞态序保护）与新增/编辑提交控制器。
 *
 * @author Ateng
 * @since 2026-11-30
 */

export interface UserDrawerInitPayload {
  deptOptions?: DeptTreeVO[];
  initialDeptId?: string;
  mode: 'create' | 'edit';
  userId?: string;
}

export interface UserDrawerControllerContext {
  currentPassword: Ref<string>;
  currentPostIds: Ref<string[]>;
  currentRoleIds: Ref<string[]>;
  deptTreeRaw: Ref<DeptTreeVO[]>;
  detailLoadFailed: Ref<boolean>;
  drawerApi: {
    close: () => Promise<unknown>;
    lock: () => void;
    setState: (state: Record<string, unknown>) => void;
    unlock: () => void;
  };
  editingId: Ref<string | undefined>;
  formApi: {
    clearValidation: () => Promise<unknown>;
    getValues: () => Promise<Record<string, unknown>>;
    reset: (opts: { values: Record<string, unknown> }) => Promise<unknown>;
    setValues: (values: Record<string, unknown>) => Promise<unknown>;
    validate: () => Promise<{ valid: boolean }>;
  };
  mode: Ref<'create' | 'edit'>;
  onSaved: () => void;
  originalDeptId: Ref<string | undefined>;
  originalDeptName: Ref<string | undefined>;
  postOptionsRaw: Ref<PostOptionVO[]>;
  resetLocalState: () => void;
  roleOptionsRaw: Ref<RoleOptionVO[]>;
  submitError: Ref<string>;
  syncDynamicFieldProps: () => void;
  targetBuiltinSuperAdmin: Ref<boolean>;
}

/**
 * 创建带防竞态序列号的用户抽屉初始化与提交动作处理器。
 */
export function useUserDrawerActions(ctx: UserDrawerControllerContext) {
  let openSeq = 0;

  async function initializeDrawer(data: UserDrawerInitPayload): Promise<void> {
    openSeq += 1;
    const currentSeq = openSeq;

    ctx.resetLocalState();
    ctx.mode.value = data.mode;

    ctx.drawerApi.setState({
      confirmLoading: false,
      loading: true,
      showConfirmButton: false,
      title: data.mode === 'edit' ? '编辑用户' : '新增用户',
    });

    try {
      const preloadedDepts = data.deptOptions?.length ? data.deptOptions : null;
      const isEdit = data.mode === 'edit' && Boolean(data.userId);

      const [, depts, posts, roles, detail, initPassword] = await Promise.all([
        preloadDicts(['sys_user_gender', 'commonStatus']),
        preloadedDepts
          ? Promise.resolve(preloadedDepts)
          : getDeptOptionsApi().catch(() => [] as DeptTreeVO[]),
        getPostOptionsApi().catch(() => [] as PostOptionVO[]),
        getRoleOptionsApi().catch(() => [] as RoleOptionVO[]),
        isEdit && data.userId
          ? getUserDetailApi(data.userId)
          : Promise.resolve(null),
        isEdit
          ? Promise.resolve(null)
          : getConfigByKeyApi(INIT_PASSWORD_CONFIG_KEY).catch(() => null),
      ]);

      if (currentSeq !== openSeq) {
        return;
      }

      ctx.deptTreeRaw.value = depts;
      ctx.postOptionsRaw.value = posts;
      ctx.roleOptionsRaw.value = roles;

      if (detail) {
        ctx.editingId.value = detail.id;
        ctx.originalDeptId.value = detail.deptId ?? undefined;
        ctx.originalDeptName.value = detail.deptName ?? undefined;
        ctx.targetBuiltinSuperAdmin.value = detail.builtinSuperAdmin;
        ctx.currentRoleIds.value = [...detail.roleIds];
        ctx.currentPostIds.value = [...detail.postIds];
        ctx.syncDynamicFieldProps();

        await nextTick();
        await ctx.formApi.setValues(
          buildUserInitialFormValues(detail, data.initialDeptId),
        );
      } else {
        const values = buildUserInitialFormValues(
          null,
          data.initialDeptId,
          initPassword,
        );
        ctx.currentPassword.value =
          typeof values.password === 'string' ? values.password : '';
        ctx.syncDynamicFieldProps();

        await nextTick();
        await ctx.formApi.reset({ values });
      }

      await ctx.formApi.clearValidation();
      if (currentSeq === openSeq) {
        ctx.drawerApi.setState({ loading: false, showConfirmButton: true });
      }
    } catch (error) {
      if (currentSeq !== openSeq) {
        return;
      }
      ctx.detailLoadFailed.value = true;
      ctx.submitError.value = resolveContextualErrorMessage(
        error,
        '加载用户信息失败，请关闭重试',
      );
      ctx.drawerApi.setState({ loading: false, showConfirmButton: false });
    }
  }

  async function handleConfirm(): Promise<void> {
    if (ctx.detailLoadFailed.value) {
      return;
    }
    const { valid } = await ctx.formApi.validate();
    if (!valid) {
      return;
    }

    const values = await ctx.formApi.getValues();
    const action = buildUserDrawerPayload(
      ctx.mode.value,
      toUserDrawerFormState(ctx.editingId.value, values),
    );

    ctx.submitError.value = '';
    ctx.drawerApi.lock();
    try {
      if (action.mode === 'edit') {
        await updateUserApi(action.data, { silentError: true });
        message.success(`已保存用户【${action.data.nickname}】`);
      } else {
        await createUserApi(action.data, { silentError: true });
        message.success(`已新增用户【${action.data.nickname}】`);
      }
      ctx.onSaved();
      await ctx.drawerApi.close();
    } catch (error) {
      ctx.submitError.value = resolveContextualErrorMessage(
        error,
        '保存用户失败，请核对后重试',
      );
    } finally {
      ctx.drawerApi.unlock();
    }
  }

  return {
    handleConfirm,
    initializeDrawer,
  };
}
