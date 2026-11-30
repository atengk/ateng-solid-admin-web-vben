import type { AdminRequestConfig } from '../request';
import type { CommonStatus, PageQuery, PageResult, TagType } from '../types';

import { formatBatchPathIds, requestClient } from '../request';
import { createPageResult } from '../types';

/**
 * 动态数据字典管理与消费域强类型 API 契约（对齐后端 `SysDictController` 全量 14 个端点，路径前缀 `/admin/system/dict`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 字典类型分页查询条件（`GET /admin/system/dict/type/page`） */
export interface DictTypeQuery extends PageQuery {
  /** 字典名称模糊匹配 */
  dictName?: string;
  /** 字典类型编码模糊匹配 */
  dictType?: string;
  /** 启停状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/** 字典类型视图对象（分页列表与详情通用） */
export interface DictTypeVO {
  /** 创建时间 */
  createTime: string;
  /** 字典名称 */
  dictName: string;
  /** 字典类型编码（`snake_case`，全局唯一且创建后只读） */
  dictType: string;
  /** 字典类型主键（64 位雪花 ID 字符串） */
  id: string;
  /** 备注说明 */
  remark?: null | string;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
}

/** 启用态字典类型轻量化下拉选项（`GET /admin/system/dict/type/options`） */
export interface DictTypeOptionVO {
  /** 字典名称 */
  dictName: string;
  /** 字典类型编码 */
  dictType: string;
  /** 字典类型主键（64 位雪花 ID 字符串） */
  id: string;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
}

/** 字典类型新增/修改请求载荷（`POST` / `PUT /admin/system/dict/type`） */
export interface DictTypeSaveRequest {
  /** 字典名称（2~50 字符） */
  dictName: string;
  /** 字典类型编码（新增必填，修改保持原值只读） */
  dictType?: string;
  /** 字典类型主键（新增留空，修改必填） */
  id?: string;
  /** 备注说明（不超过 500 字符） */
  remark?: null | string;
  /** 启停状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/** 字典数据分页查询条件（`GET /admin/system/dict/data/page`） */
export interface DictDataQuery extends PageQuery {
  /** 字典标签模糊匹配 */
  dictLabel?: string;
  /** 所属字典类型编码（精确匹配） */
  dictType?: string;
  /** 启停状态（0=正常，1=停用） */
  status?: CommonStatus;
}

/** 动态字典明细视图模型（对齐后端 `DictDataVO`） */
export interface DictDataOptionVO {
  /** 创建时间 */
  createTime?: string;
  /** 自定义扩展 CSS 类名 */
  cssClass?: null | string;
  /** 字典展示标签 */
  dictLabel: string;
  /** 所属字典类型编码 */
  dictType: string;
  /** 字典真实键值 */
  dictValue: string;
  /** 字典数据主键（64 位雪花 ID 字符串） */
  id: string;
  /** 是否默认项（0=否，1=是） */
  isDefault: CommonStatus;
  /** 备注 */
  remark?: null | string;
  /** 显示排序（升序） */
  sort: number;
  /** 启停状态（0=正常，1=停用） */
  status: CommonStatus;
  /** 回显标签语义样式 */
  tagType?: null | TagType;
}

/** 动态数据字典项列表与详情视图对象 */
export type DictDataVO = DictDataOptionVO;

/** 字典数据新增/修改请求载荷（`POST` / `PUT /admin/system/dict/data`） */
export interface DictDataSaveRequest {
  /** 自定义扩展 CSS 类名 */
  cssClass?: null | string;
  /** 字典标签（1~64 字符） */
  dictLabel: string;
  /** 所属字典类型编码（修改须与原值一致） */
  dictType: string;
  /** 字典键值（1~64 字符，同 `dictType` 内唯一） */
  dictValue: string;
  /** 字典明细主键（新增留空，修改必填） */
  id?: string;
  /** 是否默认项（0=否，1=是，同 `dictType` 互斥唯一） */
  isDefault?: CommonStatus;
  /** 备注说明（不超过 500 字符） */
  remark?: null | string;
  /** 显示排序（0~9999） */
  sort: number;
  /** 启用状态（0=正常，1=停用） */
  status?: CommonStatus;
  /** Tag 语义回显样式 */
  tagType?: null | TagType;
}

/**
 * 分页查询动态字典类型列表（平台默认租户 `0` 专属）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全字典类型分页结果
 */
export async function getDictTypePageApi(
  params?: DictTypeQuery,
): Promise<PageResult<DictTypeVO>> {
  const page = await requestClient.get<PageResult<DictTypeVO>>(
    '/admin/system/dict/type/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 获取启用状态的动态字典类型下拉选项；无数据时保底返回空数组。
 *
 * @returns 空安全字典类型选项数组
 */
export async function getDictTypeOptionsApi(): Promise<DictTypeOptionVO[]> {
  const list = await requestClient.get<DictTypeOptionVO[]>(
    '/admin/system/dict/type/options',
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 查询指定字典类型详情。
 *
 * @param id 字典类型主键
 * @returns 字典类型详情对象
 */
export async function getDictTypeDetailApi(id: string): Promise<DictTypeVO> {
  return await requestClient.get<DictTypeVO>(
    `/admin/system/dict/type/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 新增动态字典类型。
 *
 * @param data 字典类型保存请求
 * @param config 可选请求配置
 * @returns 新建字典类型主键（64 位雪花 ID 字符串）
 */
export async function createDictTypeApi(
  data: DictTypeSaveRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>(
    '/admin/system/dict/type',
    data,
    config,
  );
}

/**
 * 修改动态字典类型基本信息（后端强校验锁定 `dictType` 不可变更）。
 *
 * @param data 字典类型修改请求
 * @param config 可选请求配置
 */
export async function updateDictTypeApi(
  data: DictTypeSaveRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/dict/type', data, config);
}

/**
 * 切换字典类型启停状态。
 *
 * @param id 字典类型主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateDictTypeStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/dict/type/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 批量删除字典类型（任一类型下存在未删除明细时后端返回 `102005` 整批阻断）。
 *
 * @param ids 单个、逗号分隔或数组形式的字典类型主键集合
 * @param config 可选请求配置
 */
export async function deleteDictTypesApi(
  ids: readonly string[] | string,
  config?: AdminRequestConfig,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/system/dict/type/${pathIds}`,
    config,
  );
}

/**
 * 分页查询动态字典数据明细。
 *
 * @param params 分页与筛选参数
 * @returns 空安全字典数据分页结果
 */
export async function getDictDataPageApi(
  params?: DictDataQuery,
): Promise<PageResult<DictDataVO>> {
  const page = await requestClient.get<PageResult<DictDataVO>>(
    '/admin/system/dict/data/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单条字典数据明细详情。
 *
 * @param id 字典数据主键
 * @returns 字典数据详情对象
 */
export async function getDictDataDetailApi(id: string): Promise<DictDataVO> {
  return await requestClient.get<DictDataVO>(
    `/admin/system/dict/data/${encodeURIComponent(id.trim())}`,
  );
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

/**
 * 新增动态字典数据明细。
 *
 * @param data 字典数据保存请求
 * @param config 可选请求配置
 * @returns 新建字典数据主键（64 位雪花 ID 字符串）
 */
export async function createDictDataApi(
  data: DictDataSaveRequest,
  config?: AdminRequestConfig,
): Promise<string> {
  return await requestClient.post<string>(
    '/admin/system/dict/data',
    data,
    config,
  );
}

/**
 * 修改动态字典数据明细。
 *
 * @param data 字典数据修改请求
 * @param config 可选请求配置
 */
export async function updateDictDataApi(
  data: DictDataSaveRequest,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>('/admin/system/dict/data', data, config);
}

/**
 * 切换动态字典数据启停状态。
 *
 * @param id 字典数据主键
 * @param status 目标状态（0=正常，1=停用）
 * @param config 可选请求配置
 */
export async function updateDictDataStatusApi(
  id: string,
  status: CommonStatus,
  config?: AdminRequestConfig,
): Promise<void> {
  await requestClient.put<unknown>(
    `/admin/system/dict/data/${encodeURIComponent(id.trim())}/status`,
    { status },
    config,
  );
}

/**
 * 批量删除动态字典数据明细。
 *
 * @param ids 单个、逗号分隔或数组形式的字典数据主键集合
 * @param config 可选请求配置
 */
export async function deleteDictDataApi(
  ids: readonly string[] | string,
  config?: AdminRequestConfig,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/system/dict/data/${pathIds}`,
    config,
  );
}
