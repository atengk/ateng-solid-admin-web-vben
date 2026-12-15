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

/** Excel 导出范围标识 */
export type ExcelExportScope = 'all' | 'selected';

/** Excel 导出动作入参 */
export interface ExcelExportActionParams {
  /** 已勾选行主键集合（仅 `scope === 'selected'` 时携带） */
  ids?: string[];
  /** 当前触发的导出范围 */
  scope: ExcelExportScope;
}

/**
 * 异步导出任务入队回执（与扩展任务中心创建任务响应对齐）。
 */
export interface AsyncExportReceipt {
  async?: true;
  message?: string;
  status?: string;
  taskCode?: string;
  taskId: string;
}

/** 受控流式与异步 Excel 导出按钮 Props */
export interface ExcelExportButtonProps {
  /** 全部异步导出选项文案 */
  asyncAllText?: string;
  /** 可选异步导出动作回调（传入时升级为含同步/异步四选项的下拉菜单） */
  asyncExportAction?: (
    params: ExcelExportActionParams,
  ) => Promise<AsyncExportReceipt | null>;
  /** 勾选异步导出选项文案 */
  asyncSelectedText?: string;
  /** 是否禁用导出按钮 */
  disabled?: boolean;
  /** 触发同步或自适应导出请求回调（支持返回 Blob / BlobDownloadResult 或 AsyncExportReceipt） */
  exportAction: (
    params: ExcelExportActionParams,
  ) => Promise<AsyncExportReceipt | Blob | import('#/api').BlobDownloadResult>;
  /** 服务端未返回 `Content-Disposition` 时的默认下载文件名 */
  fallbackFilename?: string;
  /** 当前表格已勾选行主键数组 */
  selectedIds?: readonly string[];
  /** 全部同步导出选项文案 */
  syncAllText?: string;
  /** 勾选同步导出选项文案 */
  syncSelectedText?: string;
  /** 组件 `data-testid` 前缀 */
  testId?: string;
  /** 默认导出按钮文案 */
  text?: string;
}

/** 受控原子 Excel 导入与批注反馈弹窗 Props */
export interface ExcelImportModalProps {
  /** 按 `feedbackToken` 下载标红批注工作簿的受控请求回调 */
  feedbackAction?: (
    feedbackToken: string,
  ) => Promise<Blob | import('#/api').BlobDownloadResult>;
  /** 缺失响应头文件名时的默认批注文件名 */
  feedbackFileName?: string;
  /** 执行原子导入上传的受控请求回调（须显式启用 120 秒长超时） */
  importAction: (file: File) => Promise<import('#/api').ImportResultVO>;
  /** 单文件最大字节上限（默认 2MB） */
  maxBytes?: number;
  /** 规则提示中的最大支持导入行数（默认 500 行） */
  maxRows?: number;
  /** 导入规则说明副标题（未传时按 `maxRows` / `maxBytes` 生成） */
  subtitle?: string;
  /** 下载标准导入模板的受控请求回调 */
  templateAction?: () => Promise<Blob | import('#/api').BlobDownloadResult>;
  /** 缺失响应头文件名时的默认模板文件名 */
  templateFileName?: string;
  /** 导入弹窗标题 */
  title?: string;
}

/** 受控导入校验失败与标红批注下载弹窗 Props */
export interface ExcelFeedbackModalProps {
  /** 导入提交模式（用于区分原子导入与异步部分提交说明文案） */
  commitMode?: 'PARTIAL_COMMIT' | 'READ_ONLY' | 'VALIDATE_ALL_FIRST';
  /** 异步纠错清单直链下载回调（优先于或替代 feedbackToken 下载） */
  directDownloadAction?: () => Promise<void>;
  /** 下载按钮文案 */
  downloadButtonText?: string;
  /** 按 `feedbackToken` 下载标红批注工作簿的受控请求回调 */
  feedbackAction?: (
    feedbackToken: string,
  ) => Promise<Blob | import('#/api').BlobDownloadResult>;
  /** 缺失响应头文件名时的默认批注文件名 */
  feedbackFileName?: string;
  /** 本次导入失败汇总结果 */
  result: import('#/api').ImportResultVO | null;
  /** 弹窗内容根容器定位标识 */
  testId?: string;
  /** 真实失败总条数（用于识别预览截断并激活引导提示） */
  totalFailCount?: number;
}

/** 树形权限选择器顶部工具栏 Props */
export interface TreeSelectionToolbarProps {
  /** 当前是否处于全选状态 */
  allSelected: boolean;
  /** 当前是否处于全部展开状态 */
  expandedAll: boolean;
  /** 控件 `data-testid` 前缀 */
  testIdPrefix: string;
}
