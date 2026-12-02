import type {
  CommonStatus,
  DictDataSaveRequest,
  DictTypeSaveRequest,
  DictTypeVO,
  TagType,
} from '#/api';
import type { AntTagColor } from '#/utils';

import { DEFAULT_TENANT_ID } from '#/api';
import { DICT_TAG_COLOR_MAP, normalizeTagType } from '#/utils';

/**
 * 动态数据字典纯逻辑辅助函数：编码正则、跨租户平台视角守卫、标签语义实时预览与保存载荷归一化。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 字典类型编码正则（小写字母开头，由小写字母、数字和下划线组成，2~64 位） */
export const DICT_TYPE_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

/** 字典明细 6 档回显样式选项 */
export const DICT_TAG_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  testId: string;
  value: TagType;
}> = [
  { label: '默认中性', testId: 'dict-data-tag-default', value: '' },
  {
    label: 'primary（钴蓝）',
    testId: 'dict-data-tag-primary',
    value: 'primary',
  },
  {
    label: 'success（翡翠绿）',
    testId: 'dict-data-tag-success',
    value: 'success',
  },
  {
    label: 'warning（琥珀橙）',
    testId: 'dict-data-tag-warning',
    value: 'warning',
  },
  {
    label: 'danger（警示红）',
    testId: 'dict-data-tag-danger',
    value: 'danger',
  },
  { label: 'info（灰中性）', testId: 'dict-data-tag-info', value: 'info' },
];

/** 字典标签实时预览渲染模型 */
export interface DictPreviewTagModel {
  color: AntTagColor;
  cssClass?: string;
  label: string;
}

/** 字典类型表单提交状态 */
export interface DictTypeFormInput {
  dictName: string;
  dictType: string;
  remark?: null | string;
  status?: CommonStatus;
}

/** 字典数据表单提交状态 */
export interface DictDataFormInput {
  cssClass?: null | string;
  dictLabel: string;
  dictValue: string;
  isDefault?: boolean | CommonStatus;
  remark?: null | string;
  sort?: null | number;
  status?: CommonStatus;
  tagType?: null | TagType;
}

function readStringField(values: Record<string, unknown>, key: string): string {
  const val = values[key];
  return typeof val === 'string' ? val : '';
}

/**
 * 判定当前会话视角是否允许维护平台专属动态字典（单租户默认放行；多租户下仅平台 `'0'` 可访问）。
 *
 * @param tenantEnabled 是否启用多租户
 * @param activeTenantId 当前工作租户主键
 * @returns 是否允许展示与维护平台字典
 */
export function isPlatformDictAccessible(
  tenantEnabled: boolean,
  activeTenantId: string,
): boolean {
  return !tenantEnabled || activeTenantId === DEFAULT_TENANT_ID;
}

/**
 * 归一化字典标签预览模型；明确将空串默认档渲染为 `'default'` 中性色以区隔 `primary` 钴蓝。
 *
 * @param dictLabel 字典展示标签文本
 * @param tagType 后端标签语义值
 * @param cssClass 可选扩展类名
 * @returns 归一化预览模型
 */
export function resolveDictPreviewTag(
  dictLabel?: null | string,
  tagType?: null | string,
  cssClass?: null | string,
): DictPreviewTagModel {
  const normalizedLabel = dictLabel?.trim() || '预览标签效果';
  const normalizedCss = cssClass?.trim() || undefined;
  const normalizedTag = normalizeTagType(tagType);
  return {
    color: normalizedTag ? DICT_TAG_COLOR_MAP[normalizedTag] : 'default',
    cssClass: normalizedCss,
    label: normalizedLabel,
  };
}

/**
 * 在左侧字典类型刷新后保持当前激活选中项；若不存在则自动回落首条字典类型。
 *
 * @param records 当前页字典类型记录列表
 * @param current 当前已选中的字典类型
 * @returns 刷新后应选中的字典类型（无记录返回 `null`）
 */
export function syncSelectedDictType(
  records: readonly DictTypeVO[],
  current: DictTypeVO | null,
): DictTypeVO | null {
  const firstRow = records[0];
  if (!firstRow) {
    return null;
  }
  const currentId = current?.id;
  const matched = currentId
    ? records.find((item) => item.id === currentId)
    : undefined;
  return matched ? { ...matched } : { ...firstRow };
}

/**
 * 构建字典类型保存载荷（编辑态保留主键并收敛空白备注为 `null`）。
 *
 * @param mode 操作模式
 * @param editingId 编辑目标主键
 * @param input 表单输入对象
 * @returns 标准化保存请求体
 */
export function buildDictTypeSavePayload(
  mode: 'create' | 'edit',
  editingId: string | undefined,
  input: DictTypeFormInput,
): DictTypeSaveRequest {
  return {
    dictName: input.dictName.trim(),
    dictType: input.dictType.trim(),
    id: mode === 'edit' ? editingId : undefined,
    remark: input.remark?.trim() || null,
    status: input.status === 1 ? 1 : 0,
  };
}

/**
 * 从原始表单键值对象构建标准字典类型保存载荷。
 *
 * @param mode 操作模式
 * @param editingId 编辑目标主键
 * @param values `useVbenForm` 采集的原始表单值
 * @returns 标准化保存请求体
 */
export function buildDictTypePayloadFromValues(
  mode: 'create' | 'edit',
  editingId: string | undefined,
  values: Record<string, unknown>,
): DictTypeSaveRequest {
  return buildDictTypeSavePayload(mode, editingId, {
    dictName: readStringField(values, 'dictName'),
    dictType: readStringField(values, 'dictType'),
    remark: readStringField(values, 'remark'),
    status: values.status === 1 ? 1 : 0,
  });
}

/**
 * 构建字典明细保存载荷（标准化排序、互斥默认标记与 `tagType` 语义值）。
 *
 * @param mode 操作模式
 * @param editingId 编辑目标主键
 * @param dictType 所属字典类型编码
 * @param input 表单输入对象
 * @returns 标准化保存请求体
 */
export function buildDictDataSavePayload(
  mode: 'create' | 'edit',
  editingId: string | undefined,
  dictType: string,
  input: DictDataFormInput,
): DictDataSaveRequest {
  const normalizedTag = normalizeTagType(input.tagType) ?? '';
  const isDefault: CommonStatus =
    input.isDefault === 1 || input.isDefault === true ? 1 : 0;
  const sort =
    typeof input.sort === 'number' && Number.isFinite(input.sort)
      ? Math.trunc(input.sort)
      : 0;

  return {
    cssClass: input.cssClass?.trim() || null,
    dictLabel: input.dictLabel.trim(),
    dictType: dictType.trim(),
    dictValue: input.dictValue.trim(),
    id: mode === 'edit' ? editingId : undefined,
    isDefault,
    remark: input.remark?.trim() || null,
    sort,
    status: input.status === 1 ? 1 : 0,
    tagType: normalizedTag,
  };
}

/**
 * 从原始表单键值对象构建标准字典明细保存载荷。
 *
 * @param mode 操作模式
 * @param editingId 编辑目标主键
 * @param dictType 所属字典类型编码
 * @param values `useVbenForm` 采集的原始表单值
 * @returns 标准化保存请求体
 */
export function buildDictDataPayloadFromValues(
  mode: 'create' | 'edit',
  editingId: string | undefined,
  dictType: string,
  values: Record<string, unknown>,
): DictDataSaveRequest {
  const rawTagType = readStringField(values, 'tagType');
  return buildDictDataSavePayload(mode, editingId, dictType, {
    cssClass: readStringField(values, 'cssClass'),
    dictLabel: readStringField(values, 'dictLabel'),
    dictValue: readStringField(values, 'dictValue'),
    isDefault: values.isDefault === 1 || values.isDefault === true ? 1 : 0,
    remark: readStringField(values, 'remark'),
    sort: typeof values.sort === 'number' ? values.sort : null,
    status: values.status === 1 ? 1 : 0,
    tagType: normalizeTagType(rawTagType) ?? '',
  });
}
