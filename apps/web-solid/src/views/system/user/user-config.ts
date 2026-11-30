import type { UserDrawerFormState } from './user-helper';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { GenderValue, UserDetailVO, UserVO } from '#/api';

import { z } from '#/adapter/form';
import { evaluatePasswordPolicy, PASSWORD_POLICY_SHORT_MESSAGE } from '#/utils';

import {
  CN_MOBILE_PHONE_PATTERN,
  PHONE_QUERY_PLACEHOLDER,
  USER_EMAIL_PATTERN,
  USERNAME_PATTERN,
} from './user-helper';

/**
 * 用户管理表格列配置、分栏顶部检索表单 Schema 与用户新增/编辑抽屉表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建用户列表筛选表单字段定义。
 */
export function createUserSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'user-query-username',
        placeholder: '请输入用户账号或昵称',
      },
      fieldName: 'username',
      label: '账号/昵称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'user-query-phone',
        maxlength: 11,
        placeholder: PHONE_QUERY_PLACEHOLDER,
      },
      fieldName: 'phone',
      label: '手机号码',
      rules: z
        .string()
        .trim()
        .refine(
          (val) => !val || CN_MOBILE_PHONE_PATTERN.test(val),
          '请输入完整的 11 位手机号码（支持精确查询）',
        )
        .nullish(),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'user-query-status',
        enumName: 'commonStatus',
        placeholder: '全部状态',
        valueType: 'number',
      },
      fieldName: 'status',
      label: '账号状态',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'user-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'createTimeRange',
      label: '创建时间',
    },
  ];
}

/**
 * 构建用户管理表格列配置。
 *
 * @param hasRowActions 当前登录态是否具备编辑或删除权限
 */
export function createUserColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<UserVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    {
      field: 'username',
      minWidth: 135,
      slots: { default: 'username' },
      title: '用户账号',
    },
    { field: 'nickname', minWidth: 100, title: '用户昵称' },
    {
      field: 'avatar',
      slots: { default: 'avatar' },
      title: '头像',
      width: 64,
    },
    {
      field: 'deptName',
      minWidth: 112,
      slots: { default: 'deptName' },
      title: '归属部门',
    },
    {
      field: 'phone',
      slots: { default: 'phone' },
      title: '手机号码',
      width: 132,
    },
    {
      field: 'email',
      minWidth: 168,
      slots: { default: 'email' },
      title: '电子邮箱',
    },
    {
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 100,
    },
    {
      field: 'createTime',
      slots: { default: 'createTime' },
      sortable: true,
      title: '创建时间',
      width: 175,
    },
    {
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      visible: hasRowActions,
      width: 240,
    },
  ];
}

/**
 * 构建用户新增/编辑抽屉表单字段与校验规则（新增支持密码留空回退后端默认初始化密码，非空则强口令校验）。
 *
 * @param getMode 获取当前抽屉模式的函数
 */
export function createUserFormSchema(
  getMode: () => 'create' | 'edit',
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'user-form-username',
        maxlength: 30,
        placeholder: '2~30 位字母、数字或下划线',
      },
      defaultValue: '',
      fieldName: 'username',
      label: '登录账号',
      rules: z
        .string('请输入登录账号')
        .trim()
        .refine(
          (val) => getMode() === 'edit' || USERNAME_PATTERN.test(val),
          '用户账号须为 2~30 位字母、数字或下划线',
        ),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'user-form-nickname',
        maxlength: 30,
        placeholder: '请输入 2~30 个字符',
      },
      defaultValue: '',
      fieldName: 'nickname',
      label: '用户昵称',
      rules: z
        .string('请输入用户昵称')
        .trim()
        .min(2, '用户昵称长度须在 2~30 个字符之间')
        .max(30, '用户昵称长度须在 2~30 个字符之间'),
    },
    {
      component: 'InputPassword',
      defaultValue: '',
      dependencies: {
        resolve: () => ({
          if: getMode() === 'create',
        }),
        triggerFields: ['username'],
      },
      fieldName: 'password',
      label: '初始密码',
      labelClass: 'self-start pt-1',
      rules: z
        .string()
        .optional()
        .refine((val) => {
          if (getMode() === 'edit') {
            return true;
          }
          const raw = val ?? '';
          return raw === '' || evaluatePasswordPolicy(raw).valid;
        }, PASSWORD_POLICY_SHORT_MESSAGE),
    },
    {
      component: 'TreeSelect',
      defaultValue: undefined,
      fieldName: 'deptId',
      label: '归属部门',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'user-form-phone',
        maxlength: 11,
        placeholder: '请输入 11 位手机号',
      },
      defaultValue: '',
      fieldName: 'phone',
      label: '手机号码',
      rules: z
        .string()
        .trim()
        .refine(
          (val) => !val || CN_MOBILE_PHONE_PATTERN.test(val),
          '请输入合法的 11 位中国大陆手机号码',
        )
        .nullish(),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'user-form-email',
        maxlength: 64,
        placeholder: '请输入电子邮箱',
      },
      defaultValue: '',
      fieldName: 'email',
      label: '电子邮箱',
      rules: z
        .string()
        .trim()
        .refine(
          (val) => !val || (val.length <= 64 && USER_EMAIL_PATTERN.test(val)),
          '请输入合法电子邮箱（不超过 64 个字符）',
        )
        .nullish(),
    },
    {
      component: 'Select',
      defaultValue: [],
      fieldName: 'postIds',
      label: '所属岗位',
      labelClass: 'self-start pt-1',
    },
    {
      component: 'Select',
      defaultValue: [],
      fieldName: 'roleIds',
      label: '分配角色',
      labelClass: 'self-start pt-1',
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'sys_user_gender',
        valueType: 'string',
      },
      defaultValue: '2',
      fieldName: 'gender',
      label: '用户性别',
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '账号状态',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'user-form-remark',
        maxlength: 500,
        placeholder: '可选填写用户岗位职责与权限补充说明',
        rows: 2,
        showCount: true,
      },
      defaultValue: '',
      fieldName: 'remark',
      label: '备注',
      labelClass: 'self-start pt-1',
      rules: z
        .string()
        .trim()
        .max(500, '备注长度不能超过 500 个字符')
        .nullish(),
    },
  ];
}

/**
 * 构建用户抽屉打开时需按模式与保护状态同步更新的动态字段属性。
 */
export function createUserDynamicFieldUpdates(
  isEdit: boolean,
  isStatusLocked: boolean,
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: !isEdit,
        class: 'font-mono',
        'data-testid': 'user-form-username',
        disabled: isEdit,
        maxlength: 30,
        placeholder: '2~30 位字母、数字或下划线',
      },
      fieldName: 'username',
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        disabled: isStatusLocked,
        valueType: 'number',
      },
      fieldName: 'status',
    },
  ];
}

/**
 * 将详情响应或新增默认值整理为用户抽屉初始表单字段对象。
 */
export function buildUserInitialFormValues(
  detail: null | UserDetailVO,
  initialDeptId?: string,
  initPassword?: null | string,
): Record<string, unknown> {
  if (detail) {
    const gender: GenderValue =
      detail.gender === '0' || detail.gender === '1' || detail.gender === '2'
        ? detail.gender
        : '2';
    return {
      deptId: detail.deptId || undefined,
      email: detail.email ?? '',
      gender,
      nickname: detail.nickname ?? '',
      phone: detail.phone ?? '',
      postIds: [...detail.postIds],
      remark: detail.remark ?? '',
      roleIds: [...detail.roleIds],
      status: detail.status ?? 0,
      username: detail.username ?? '',
    };
  }
  return {
    deptId: initialDeptId?.trim() || undefined,
    email: '',
    gender: '2',
    nickname: '',
    password: initPassword ?? '',
    phone: '',
    postIds: [],
    remark: '',
    roleIds: [],
    status: 0,
    username: '',
  };
}

/**
 * 将表单运行时键值对收敛为 {@link UserDrawerFormState}。
 */
export function toUserDrawerFormState(
  editingId: string | undefined,
  values: Record<string, unknown>,
): UserDrawerFormState {
  const asString = (val: unknown): string =>
    typeof val === 'string' ? val : '';
  const gender: GenderValue =
    values.gender === '0' || values.gender === '1' || values.gender === '2'
      ? values.gender
      : '2';
  return {
    deptId:
      typeof values.deptId === 'string'
        ? values.deptId.trim() || undefined
        : undefined,
    email: asString(values.email),
    gender,
    id: editingId,
    nickname: asString(values.nickname),
    password: asString(values.password),
    phone: asString(values.phone),
    postIds: Array.isArray(values.postIds) ? values.postIds.map(String) : [],
    remark: asString(values.remark),
    roleIds: Array.isArray(values.roleIds) ? values.roleIds.map(String) : [],
    status: values.status === 1 ? 1 : 0,
    username: asString(values.username),
  };
}
