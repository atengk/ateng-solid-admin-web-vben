import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { RoleVO } from '#/api';

import { z } from '#/adapter/form';

import { isReservedRoleKey, ROLE_KEY_PATTERN } from './role-helper';

/**
 * 角色管理表格列定义、分页搜索 Schema 与新增/编辑抽屉表单 Schema 配置。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建角色分页搜索表单字段定义。
 */
export function createRoleSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'role-query-name',
        placeholder: '请输入角色名称',
      },
      fieldName: 'roleName',
      label: '角色名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'role-query-key',
        placeholder: '请输入角色编码',
      },
      fieldName: 'roleKey',
      label: '角色编码',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'role-query-status',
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
 * 构建角色管理表格列配置。
 *
 * @param hasRowActions 当前登录态是否至少拥有编辑或删除权限
 */
export function createRoleColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<RoleVO> {
  return [
    { align: 'center', type: 'checkbox', width: 48 },
    { field: 'roleName', minWidth: 150, title: '角色名称' },
    {
      field: 'roleKey',
      minWidth: 190,
      slots: { default: 'roleKey' },
      title: '角色编码',
    },
    {
      cellRender: { name: 'CellDictTag', props: { code: 'dataScopeType' } },
      field: 'dataScope',
      minWidth: 150,
      title: '数据范围',
    },
    {
      field: 'sort',
      slots: { default: 'sort' },
      sortable: true,
      title: '排序',
      width: 88,
    },
    {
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
      width: 240,
    },
  ];
}

/**
 * 构建角色新增/编辑抽屉表单字段与 Zod 校验规则。
 */
export function createRoleFormSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'role-form-name',
        maxlength: 50,
        placeholder: '请输入 2~50 个字符',
      },
      defaultValue: '',
      fieldName: 'roleName',
      label: '角色名称',
      rules: z
        .string('请输入角色名称')
        .trim()
        .min(2, '角色名称长度须在 2~50 个字符之间')
        .max(50, '角色名称长度须在 2~50 个字符之间'),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'role-form-key',
        maxlength: 64,
        placeholder: '例如 dept_manager（禁填 super_admin / admin）',
      },
      defaultValue: '',
      fieldName: 'roleKey',
      label: '角色编码',
      rules: z
        .string('请输入角色编码')
        .trim()
        .regex(
          ROLE_KEY_PATTERN,
          '角色编码须为 2~64 位字母、数字、下划线或短横线',
        )
        .refine(
          (val) => !isReservedRoleKey(val),
          '禁止使用保留角色编码 super_admin 或 admin',
        ),
    },
    {
      component: 'InputNumber',
      componentProps: {
        class: 'w-full tabular-nums',
        'data-testid': 'role-form-sort',
        max: 9999,
        min: 0,
        precision: 0,
      },
      defaultValue: 0,
      fieldName: 'sort',
      label: '显示排序',
      rules: z
        .number('请输入显示排序（0~9999 整数）')
        .int('显示排序须为整数')
        .min(0, '显示排序不能小于 0')
        .max(9999, '显示排序不能大于 9999'),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '角色状态',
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
        'data-testid': 'role-form-remark',
        maxlength: 500,
        placeholder: '可选填写角色职责与授权范围说明',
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
