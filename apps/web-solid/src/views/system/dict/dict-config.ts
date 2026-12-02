import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { DictDataVO, DictTypeVO } from '#/api';

import { z } from '#/adapter/form';

import { DICT_TYPE_PATTERN } from './dict-helper';

/**
 * 动态数据字典双面板表格列配置、检索 Schema 与弹窗表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建左侧字典类型检索表单配置（窄分栏启用折叠）。
 */
export function createDictTypeSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-type-query-name',
        placeholder: '请输入字典名称',
      },
      fieldName: 'dictName',
      label: '字典名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'dict-type-query-code',
        placeholder: '请输入字典编码',
      },
      fieldName: 'dictType',
      label: '字典类型',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-type-query-status',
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
 * 构建左侧字典类型表格列配置。
 *
 * @param hasRowActions 当前是否具备编辑或删除操作权限
 */
export function createDictTypeColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<DictTypeVO> {
  return [
    {
      align: 'left',
      field: 'dictName',
      minWidth: 100,
      slots: { default: 'dictName' },
      title: '字典名称',
    },
    {
      align: 'left',
      field: 'dictType',
      minWidth: 112,
      slots: { default: 'dictType' },
      title: '字典类型',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 82,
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
 * 构建右侧字典数据检索表单配置（2 项精简检索不折叠）。
 */
export function createDictDataSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-data-query-label',
        placeholder: '请输入字典标签',
      },
      fieldName: 'dictLabel',
      label: '字典标签',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-data-query-status',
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
 * 构建右侧字典数据表格列配置。
 *
 * @param hasRowActions 当前是否具备编辑或删除操作权限
 */
export function createDictDataColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<DictDataVO> {
  return [
    {
      align: 'left',
      field: 'dictLabel',
      minWidth: 100,
      slots: { default: 'dictLabel' },
      title: '字典标签',
    },
    {
      align: 'left',
      field: 'dictValue',
      minWidth: 92,
      slots: { default: 'dictValue' },
      title: '字典键值',
    },
    {
      align: 'center',
      field: 'sort',
      slots: { default: 'sort' },
      title: '排序',
      width: 64,
    },
    {
      align: 'center',
      field: 'isDefault',
      slots: { default: 'isDefault' },
      title: '默认',
      width: 68,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 82,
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
 * 构建字典类型编码输入框共享属性（编辑态锁定只读且禁止清空）。
 *
 * @param isEdit 是否处于编辑模式
 * @returns 适配 `Input` 的属性配置
 */
export function createDictTypeCodeComponentProps(isEdit: boolean) {
  return {
    allowClear: !isEdit,
    class: 'font-mono',
    'data-testid': 'dict-type-form-code',
    disabled: isEdit,
    maxlength: 64,
    placeholder: '小写下划线格式，例如 sys_user_gender',
  };
}

/**
 * 构建字典类型新增/编辑表单 Schema（编辑态锁定 `dictType` 不可修改）。
 *
 * @param getMode 获取当前弹窗模式的函数
 */
export function createDictTypeFormSchema(
  getMode: () => 'create' | 'edit',
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-type-form-name',
        maxlength: 50,
        placeholder: '例如 用户性别',
      },
      defaultValue: '',
      fieldName: 'dictName',
      label: '字典名称',
      rules: z
        .string('请输入字典名称')
        .trim()
        .min(2, '字典名称长度须在 2~50 个字符之间')
        .max(50, '字典名称长度须在 2~50 个字符之间'),
    },
    {
      component: 'Input',
      componentProps: createDictTypeCodeComponentProps(false),
      defaultValue: '',
      fieldName: 'dictType',
      label: '字典类型',
      rules: z
        .string('请输入字典类型编码')
        .trim()
        .refine(
          (val) => getMode() === 'edit' || DICT_TYPE_PATTERN.test(val),
          '须为小写字母开头的 2~64 位字母、数字或下划线',
        ),
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        'data-testid': 'dict-type-form-status',
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '状态',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'dict-type-form-remark',
        maxlength: 500,
        placeholder: '可选填写该字典用途与消费模块说明',
        rows: 3,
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
 * 构建字典明细新增/编辑表单 Schema（集成 `InputNumber` 清空兜底与互斥默认项插槽）。
 */
export function createDictDataFormSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        class: 'font-mono',
        'data-testid': 'dict-data-form-type',
        disabled: true,
      },
      defaultValue: '',
      fieldName: 'dictType',
      label: '字典类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'dict-data-form-label',
        maxlength: 64,
        placeholder: '例如 男 / 正常 / 启用',
      },
      defaultValue: '',
      fieldName: 'dictLabel',
      label: '字典标签',
      rules: z
        .string('请输入字典标签')
        .trim()
        .min(1, '字典标签长度须在 1~64 个字符之间')
        .max(64, '字典标签长度须在 1~64 个字符之间'),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'dict-data-form-value',
        maxlength: 64,
        placeholder: '例如 0 / Y / PENDING',
      },
      defaultValue: '',
      fieldName: 'dictValue',
      label: '字典键值',
      rules: z
        .string('请输入字典键值')
        .trim()
        .min(1, '字典键值长度须在 1~64 个字符之间')
        .max(64, '字典键值长度须在 1~64 个字符之间'),
    },
    {
      component: 'RadioGroup',
      defaultValue: '',
      fieldName: 'tagType',
      label: '回显样式',
      labelClass: 'self-start pt-1',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'dict-data-form-css',
        maxlength: 100,
        placeholder: '可选自定义 CSS 类名',
      },
      defaultValue: '',
      fieldName: 'cssClass',
      label: '扩展类名',
      rules: z
        .string()
        .trim()
        .max(100, '自定义样式类名长度不能超过 100 个字符')
        .nullish(),
    },
    {
      component: 'InputNumber',
      componentProps: {
        class: 'w-full tabular-nums',
        'data-testid': 'dict-data-form-sort',
        max: 9999,
        min: 0,
        precision: 0,
      },
      defaultValue: 0,
      fieldName: 'sort',
      label: '显示排序',
      rules: z
        .number('显示排序须为 0~9999 之间的整数')
        .nullish()
        .refine(
          (val) =>
            typeof val === 'number' &&
            Number.isInteger(val) &&
            val >= 0 &&
            val <= 9999,
          '显示排序须为 0~9999 之间的整数',
        ),
    },
    {
      component: 'Switch',
      defaultValue: 0,
      description:
        '同一字典类型下仅允许一个默认项，开启后保存时将自动取消同类型其他默认项',
      fieldName: 'isDefault',
      label: '默认选项',
      labelClass: 'self-start',
    },
    {
      component: 'DictRadioGroup',
      componentProps: {
        'data-testid': 'dict-data-form-status',
        dictType: 'commonStatus',
        valueType: 'number',
      },
      defaultValue: 0,
      fieldName: 'status',
      label: '状态',
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'dict-data-form-remark',
        maxlength: 500,
        placeholder: '可选填写该字典项业务含义',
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
