import type { TenantPackageFormState } from './tenant-package-helper';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { TenantPackageVO } from '#/api';

import { z } from '#/adapter/form';

/**
 * 租户套餐分页搜索、表格列与新增/编辑抽屉表单 Schema 配置。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建租户套餐分页筛选表单字段定义。
 */
export function createPackageSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'pkg-query-name',
        placeholder: '请输入套餐名称',
      },
      fieldName: 'packageName',
      label: '套餐名称',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'pkg-query-status',
        enumName: 'commonStatus',
        placeholder: '全部状态',
        valueType: 'number',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/**
 * 构建租户套餐分页表格列定义。
 *
 * @param hasRowActions 当前操作态是否显示行操作列
 */
export function createPackageColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<TenantPackageVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    { field: 'packageName', minWidth: 180, title: '套餐名称' },
    {
      align: 'center',
      field: 'menuCount',
      slots: { default: 'menuCount' },
      title: '包含菜单数',
      width: 120,
    },
    {
      align: 'center',
      field: 'tenantCount',
      slots: { default: 'tenantCount' },
      title: '绑定租户数',
      width: 130,
    },
    {
      align: 'center',
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 108,
    },
    {
      field: 'remark',
      minWidth: 200,
      slots: { default: 'remark' },
      title: '备注',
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

/**
 * 构建租户套餐新增/编辑抽屉表单字段与 Zod 校验规则。
 */
export function createPackageFormSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'pkg-form-name',
        maxlength: 50,
        placeholder: '请输入 2~50 个字符',
      },
      defaultValue: '',
      fieldName: 'packageName',
      label: '套餐名称',
      rules: z
        .string('请输入套餐名称')
        .trim()
        .min(2, '套餐名称长度须在 2~50 个字符之间')
        .max(50, '套餐名称长度须在 2~50 个字符之间'),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '套餐状态',
    },
    {
      component: 'Input',
      defaultValue: [],
      fieldName: 'menuIds',
      label: '菜单权限',
      labelClass: 'self-start pt-1',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'pkg-form-remark',
        maxlength: 500,
        placeholder: '可选填写套餐适用客户群体与权限说明',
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
 * 将套餐表单运行时键值对转换为 {@link TenantPackageFormState}。
 */
export function toTenantPackageFormState(
  editingId: string | undefined,
  menuCheckStrictly: boolean,
  values: Record<string, unknown>,
): TenantPackageFormState {
  const asString = (val: unknown): string =>
    typeof val === 'string' ? val : '';
  return {
    id: editingId,
    menuCheckStrictly,
    packageName: asString(values.packageName),
    remark: asString(values.remark),
    status: values.status === 1 ? 1 : 0,
  };
}
