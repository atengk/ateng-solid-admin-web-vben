import type { CommonStatus, TagType } from '../types';

import { requestClient } from '../request';

/**
 * 动态数据字典只读消费 API（对齐后端 `SysDictController#listDataByType`，路径前缀 `/admin/system/dict`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 动态字典明细视图模型（对齐后端 `DictDataVO`） */
export interface DictDataOptionVO {
  /** 字典数据主键（64 位雪花 ID 字符串） */
  id: string;
  /** 所属字典类型编码 */
  dictType: string;
  /** 字典展示标签 */
  dictLabel: string;
  /** 字典真实键值 */
  dictValue: string;
  /** 回显标签语义样式 */
  tagType?: null | TagType;
  /** 自定义扩展 CSS 类名 */
  cssClass?: null | string;
  /** 显示排序（升序） */
  sort: number;
  /** 是否默认项（0=否，1=是） */
  isDefault: CommonStatus;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 备注 */
  remark?: null | string;
  /** 创建时间 */
  createTime?: string;
}

/**
 * 按字典类型编码只读拉取启用中的动态字典明细集合；无数据时保底返回空数组。
 *
 * @param dictType 字典类型编码（如 `sys_user_gender`）
 * @returns 启用中的字典明细数组
 */
export async function getDictDataByTypeApi(
  dictType: string,
): Promise<DictDataOptionVO[]> {
  const trimmed = dictType.trim();
  if (!trimmed) {
    return [];
  }
  const list = await requestClient.get<DictDataOptionVO[]>(
    `/admin/system/dict/data/type/${encodeURIComponent(trimmed)}`,
  );
  return Array.isArray(list) ? list : [];
}
