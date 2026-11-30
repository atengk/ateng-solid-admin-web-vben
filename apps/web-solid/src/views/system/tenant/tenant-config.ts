import type { TenantDrawerFormState } from './tenant-helper';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { TenantPackageOptionVO, TenantVO } from '#/api';

import { z } from '#/adapter/form';
import { evaluatePasswordPolicy, PASSWORD_POLICY_SHORT_MESSAGE } from '#/utils';

import {
  ADMIN_USERNAME_PATTERN,
  DEFAULT_TENANT_ACCOUNT_QUOTA,
  PLATFORM_TENANT_CODE,
  TENANT_CODE_PATTERN,
} from './tenant-helper';

/**
 * SaaS 租户管理表格列配置、检索表单 Schema 与新增/编辑抽屉表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建租户分页搜索表单字段定义。
 */
export function createTenantSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'tenant-query-code',
        placeholder: '如 000000 / 100002',
      },
      fieldName: 'tenantCode',
      label: '租户编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'tenant-query-name',
        placeholder: '请输入租户名称',
      },
      fieldName: 'tenantName',
      label: '租户名称',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'tenant-query-status',
        enumName: 'commonStatus',
        placeholder: '全部状态',
        valueType: 'number',
      },
      fieldName: 'status',
      label: '租户状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'tenant-query-package',
        optionFilterProp: 'label',
        options: [],
        placeholder: '全部套餐',
        showSearch: true,
      },
      fieldName: 'packageId',
      label: '所属套餐',
    },
  ];
}

/**
 * 构建同步更新检索栏「所属套餐」下拉选项的局部 Schema。
 */
export function createTenantPackageFilterUpdate(
  packages: readonly TenantPackageOptionVO[],
): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'tenant-query-package',
        optionFilterProp: 'label',
        options: packages.map((pkg) => ({
          label: pkg.packageName,
          value: pkg.id,
        })),
        placeholder: '全部套餐',
        showSearch: true,
      },
      fieldName: 'packageId',
    },
  ];
}

/**
 * 构建租户分页表格列配置。
 *
 * @param hasRowActions 当前操作态是否显示操作列
 */
export function createTenantColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<TenantVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    {
      field: 'id',
      minWidth: 148,
      slots: { default: 'id' },
      title: '租户 ID',
    },
    {
      field: 'tenantCode',
      minWidth: 162,
      slots: { default: 'tenantCode' },
      title: '租户编码',
    },
    { field: 'tenantName', minWidth: 148, title: '租户名称' },
    {
      field: 'packageName',
      minWidth: 160,
      slots: { default: 'packageName' },
      title: '关联套餐',
    },
    {
      align: 'center',
      field: 'accountCount',
      minWidth: 132,
      slots: { default: 'accountCount' },
      title: '用户配额',
    },
    {
      field: 'expireTime',
      minWidth: 204,
      slots: { default: 'expireTime' },
      title: '过期时间',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 108,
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
      width: 156,
    },
  ];
}

export interface TenantFormSchemaFlags {
  getMode: () => 'create' | 'edit';
  getPermanentExpire: () => boolean;
  getPlatformZero: () => boolean;
  getUnlimitedAccount: () => boolean;
}

/**
 * 构建租户新增与编辑抽屉表单字段及 Zod 校验规则。
 */
export function createTenantFormSchema(
  flags: TenantFormSchemaFlags,
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      defaultValue: '',
      fieldName: 'tenantCode',
      label: '租户编码',
      rules: z
        .string('请输入租户编码')
        .trim()
        .refine(
          (val) => flags.getMode() === 'edit' || TENANT_CODE_PATTERN.test(val),
          '租户编码须为 4~32 位字母、数字、下划线或短横线',
        )
        .refine(
          (val) => flags.getMode() === 'edit' || val !== PLATFORM_TENANT_CODE,
          '禁止使用平台默认租户保留编码 000000',
        ),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'tenant-form-name',
        maxlength: 50,
        placeholder: '请输入 2~50 个字符',
      },
      defaultValue: '',
      fieldName: 'tenantName',
      label: '租户名称',
      rules: z
        .string('请输入租户名称')
        .trim()
        .min(2, '租户名称长度须在 2~50 个字符之间')
        .max(50, '租户名称长度须在 2~50 个字符之间'),
    },
    {
      component: 'Select',
      defaultValue: undefined,
      dependencies: {
        resolve: () => ({
          if: !flags.getPlatformZero(),
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'packageId',
      label: '关联套餐',
      rules: z
        .string()
        .optional()
        .refine(
          (val) => flags.getPlatformZero() || Boolean(val?.trim()),
          '请选择关联租户套餐',
        ),
    },
    {
      component: 'InputNumber',
      defaultValue: DEFAULT_TENANT_ACCOUNT_QUOTA,
      dependencies: {
        resolve: () => ({
          if: !flags.getPlatformZero(),
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'accountCount',
      label: '账号配额',
      labelClass: 'self-start',
      rules: z
        .number('账号配额须为 >= 1 的正整数（或勾选“不限制”）')
        .nullish()
        .refine((val) => {
          if (flags.getPlatformZero() || flags.getUnlimitedAccount()) {
            return true;
          }
          return Number.isInteger(val) && (val ?? 0) >= 1;
        }, '账号配额须为 >= 1 的正整数（或勾选“不限制”）'),
    },
    {
      component: 'DatePicker',
      defaultValue: '',
      dependencies: {
        resolve: () => ({
          if: !flags.getPlatformZero(),
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'expireTime',
      label: '过期时间',
      labelClass: 'self-start',
      rules: z
        .string()
        .optional()
        .nullish()
        .refine((val) => {
          if (flags.getPlatformZero() || flags.getPermanentExpire()) {
            return true;
          }
          return Boolean(val?.trim());
        }, '请选择租户授权过期时间（或勾选“永久有效”）'),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        'data-testid': 'tenant-form-status',
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      dependencies: {
        resolve: () => ({
          if: !flags.getPlatformZero(),
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'status',
      label: '租户状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'tenant-form-admin-username',
        maxlength: 30,
        placeholder: '默认如 admin（2~30 位字母、数字或下划线）',
      },
      defaultValue: '',
      dependencies: {
        resolve: () => ({
          if: flags.getMode() === 'create',
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'adminUsername',
      label: '管理员账号',
      rules: z
        .string()
        .optional()
        .refine(
          (val) =>
            flags.getMode() !== 'create' ||
            ADMIN_USERNAME_PATTERN.test((val ?? '').trim()),
          '管理员账号须为 2~30 位字母、数字或下划线',
        ),
    },
    {
      component: 'InputPassword',
      defaultValue: '',
      dependencies: {
        resolve: () => ({
          if: flags.getMode() === 'create',
        }),
        triggerFields: ['tenantCode', 'tenantName'],
      },
      fieldName: 'adminPassword',
      label: '初始密码',
      labelClass: 'self-start pt-1',
      rules: z
        .string()
        .optional()
        .refine(
          (val) =>
            flags.getMode() !== 'create' ||
            evaluatePasswordPolicy(val ?? '').valid,
          PASSWORD_POLICY_SHORT_MESSAGE,
        ),
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'tenant-form-remark',
        maxlength: 500,
        placeholder: '可选填写租户业务背景与授权备注',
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
 * 将后端详情或新建默认值转换为租户抽屉表单初始化值及关联开关标志。
 */
export function buildTenantInitialFormState(
  detail: null | TenantVO,
  initPassword?: null | string,
): {
  permanentExpire: boolean;
  unlimitedAccount: boolean;
  values: Record<string, unknown>;
} {
  if (detail) {
    const unlimitedAccount = detail.accountCount === -1;
    const permanentExpire = !detail.expireTime;
    return {
      permanentExpire,
      unlimitedAccount,
      values: {
        accountCount: unlimitedAccount
          ? DEFAULT_TENANT_ACCOUNT_QUOTA
          : detail.accountCount,
        expireTime: detail.expireTime ?? '',
        packageId: detail.packageId ?? undefined,
        remark: detail.remark ?? '',
        status: detail.status ?? 0,
        tenantCode: detail.tenantCode ?? '',
        tenantName: detail.tenantName ?? '',
      },
    };
  }
  return {
    permanentExpire: false,
    unlimitedAccount: false,
    values: {
      accountCount: DEFAULT_TENANT_ACCOUNT_QUOTA,
      adminPassword: initPassword ?? '',
      adminUsername: '',
      expireTime: '',
      packageId: undefined,
      remark: '',
      status: 0,
      tenantCode: '',
      tenantName: '',
    },
  };
}

/**
 * 将表单键值对收敛为 {@link TenantDrawerFormState}。
 */
export function toTenantDrawerFormState(
  editingId: string | undefined,
  unlimitedAccount: boolean,
  permanentExpire: boolean,
  values: Record<string, unknown>,
): TenantDrawerFormState {
  const asString = (val: unknown): string =>
    typeof val === 'string' ? val : '';
  return {
    accountCount:
      typeof values.accountCount === 'number' &&
      Number.isFinite(values.accountCount)
        ? values.accountCount
        : DEFAULT_TENANT_ACCOUNT_QUOTA,
    adminPassword: asString(values.adminPassword),
    adminUsername: asString(values.adminUsername),
    expireTime: asString(values.expireTime),
    id: editingId,
    packageId: asString(values.packageId),
    permanentExpire,
    remark: asString(values.remark),
    status: values.status === 1 ? 1 : 0,
    tenantCode: asString(values.tenantCode),
    tenantName: asString(values.tenantName),
    unlimitedAccount,
  };
}
