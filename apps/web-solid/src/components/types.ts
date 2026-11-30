import type { SelectProps } from 'antdv-next';

import type { DeptTreeVO } from '#/api';

/**
 * 业务增强型表单与展示控件共享 Props 类型定义。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 部门树选择器组件 Props */
export interface DeptTreeSelectProps {
  /** 是否允许一键清空 */
  allowClear?: boolean;
  /** 当前编辑节点既有上级部门主键（允许保留已停用原上级） */
  currentParentId?: null | string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 待排除部门主键（编辑态自动禁用自身及全部子孙防自环） */
  excludeDeptId?: null | string;
  /** 是否在顶部追加 `'0'` 顶级部门虚拟节点 */
  includeRoot?: boolean;
  /** 是否默认禁用非当前上级的已停用部门 */
  onlyActive?: boolean;
  /** 占位提示文案 */
  placeholder?: string;
  /** 虚拟顶级根节点展示文案 */
  rootLabel?: string;
  /** 外部传入的完整部门树（未传时组件内部自动拉取 `/admin/system/dept/options`） */
  treeData?: DeptTreeVO[];
}

/** 字典/枚举标签展示组件 Props */
export interface DictTagProps {
  /** 动态字典类型编码（snake_case）或静态枚举别名（lowerCamelCase） */
  code: string;
  /** 字段值为空时的占位符 */
  fallback?: string;
  /** 目标字典/枚举值 */
  value?: null | number | string;
}

/** 动态字典下拉选择组件 Props */
export interface DictSelectProps {
  /** 是否允许一键清空 */
  allowClear?: boolean;
  /** 字典编码别名（兼容 `code` 写法） */
  code?: string;
  /** 动态字典类型编码（如 `sys_user_gender`） */
  dictType?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 选择模式（多选/标签等） */
  mode?: SelectProps['mode'];
  /** 占位提示文案 */
  placeholder?: string;
  /** 是否开启本地关键词检索 */
  showSearch?: boolean;
  /** 选项值归一化目标类型 */
  valueType?: 'number' | 'string';
}

/** 动态字典/静态枚举单选框组 Props */
export interface DictRadioGroupProps {
  /** 字典编码别名（兼容 `code` 写法） */
  code?: string;
  /** 动态字典类型编码或静态枚举别名 */
  dictType?: string;
  /** 是否禁用 */
  disabled?: boolean;
  /** 单选样式类型 */
  optionType?: 'button' | 'default';
  /** 选项值归一化目标类型 */
  valueType?: 'number' | 'string';
}

/** 静态枚举下拉选择组件 Props */
export interface EnumSelectProps {
  /** 是否允许一键清空 */
  allowClear?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
  /** 后端注册的静态枚举别名（如 `commonStatus`、`configType`） */
  enumName: string;
  /** 选择模式 */
  mode?: SelectProps['mode'];
  /** 占位提示文案 */
  placeholder?: string;
  /** 是否开启本地关键词检索 */
  showSearch?: boolean;
  /** 选项值归一化目标类型 */
  valueType?: 'number' | 'string';
}

/** 双向兼容菜单图标选择器 Props */
export interface MenuIconPickerProps {
  /** 是否允许清空 */
  allowClear?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
  /** 编辑存量菜单时的原始图标值，用于同图标无损保留无前缀名称 */
  originalIcon?: string;
  /** 占位提示文案 */
  placeholder?: string;
}

/** 强口令规则实时评估清单 Props */
export interface PasswordPolicyChecklistProps {
  /** 待评估的原始明文密码（不自动 trim） */
  password: string;
  /** 测试定位标识前缀 */
  testId?: string;
}
