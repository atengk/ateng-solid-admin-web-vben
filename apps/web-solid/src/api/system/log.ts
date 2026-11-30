import type { PageQuery, PageResult } from '../types';

import { requestClient } from '../request';
import { createPageResult } from '../types';

/**
 * 审计日志严格只读强类型 API 契约（对齐后端 `SysLogController`，路径前缀 `/admin/system/log`）。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 审计执行状态字面量（0=成功，1=失败） */
export type LogStatus = 0 | 1;

/** 操作审计类型编码（对齐后端 `OperateTypeEnum.code`，如 0~10） */
export type OperateTypeCode = number;

/** 操作审计日志分页检索参数（`GET /admin/system/log/oper/page`） */
export interface OperLogQuery extends PageQuery {
  /** 操作时间起始边界（`yyyy-MM-dd HH:mm:ss`） */
  beginTime?: string;
  /** 操作时间截止边界（`yyyy-MM-dd HH:mm:ss`） */
  endTime?: string;
  /** 操作模块名模糊匹配 */
  module?: string;
  /** 操作类型编码（对齐 `OperateTypeEnum.code`） */
  operateType?: OperateTypeCode;
  /** 执行状态（0=成功，1=失败） */
  status?: LogStatus;
  /** 全链路追踪标识精确匹配 */
  traceId?: string;
  /** 操作人账号或昵称模糊匹配 */
  userName?: string;
}

/** 操作审计日志列表与详情视图对象 */
export interface OperLogVO {
  /** 解析后的浏览器标识 */
  browser?: null | string;
  /** 客户端来源 IP */
  clientIp?: null | string;
  /** 执行耗时（毫秒） */
  costTime?: null | number;
  /** 操作语义描述 */
  description?: null | string;
  /** 脱敏后错误摘要 */
  errorMsg?: null | string;
  /** 扩展 JSON */
  extraJson?: null | string;
  /** 操作日志主键（64 位雪花 ID 字符串） */
  id: string;
  /** 操作模块名 */
  module?: null | string;
  /** 操作归属地（首期可空） */
  operateLocation?: null | string;
  /** 操作发生时间 */
  operateTime: string;
  /** 操作类型编码 */
  operateType: OperateTypeCode;
  /** 解析后的操作系统标识 */
  os?: null | string;
  /** HTTP 请求方法 */
  requestMethod?: null | string;
  /** 脱敏后请求参数 JSON */
  requestParams?: null | string;
  /** HTTP 请求路径 */
  requestUrl?: null | string;
  /** 响应摘要 JSON */
  responseResult?: null | string;
  /** 执行状态（0=成功，1=失败） */
  status: LogStatus;
  /** 全链路追踪标识 */
  traceId?: null | string;
  /** 操作人用户主键（64 位雪花 ID 字符串） */
  userId?: null | string;
  /** 操作人真实账号或昵称 */
  userName?: null | string;
}

/** 操作审计日志详情视图对象（与 `OperLogVO` 同构） */
export type OperLogDetailVO = OperLogVO;

/** 登录审计日志分页检索参数（`GET /admin/system/log/login/page`） */
export interface LoginLogQuery extends PageQuery {
  /** 登录时间起始边界（`yyyy-MM-dd HH:mm:ss`） */
  beginTime?: string;
  /** 客户端来源 IP 模糊匹配 */
  clientIp?: string;
  /** 登录时间截止边界（`yyyy-MM-dd HH:mm:ss`） */
  endTime?: string;
  /** 登录状态（0=成功，1=失败） */
  status?: LogStatus;
  /** 全链路追踪标识精确匹配 */
  traceId?: string;
  /** 登录尝试账号模糊匹配 */
  username?: string;
}

/** 登录审计日志分页视图对象 */
export interface LoginLogVO {
  /** 解析后的浏览器标识 */
  browser?: null | string;
  /** 客户端来源 IP */
  clientIp?: null | string;
  /** 登录日志主键（64 位雪花 ID 字符串） */
  id: string;
  /** 登录归属地（首期可空） */
  loginLocation?: null | string;
  /** 登录发生时间 */
  loginTime: string;
  /** 登录账号体系标识 */
  loginType?: null | string;
  /** 登录结果提示消息 */
  msg?: null | string;
  /** 解析后的操作系统标识 */
  os?: null | string;
  /** 登录执行状态（0=成功，1=失败） */
  status: LogStatus;
  /** 全链路追踪标识 */
  traceId?: null | string;
  /** 登录尝试账号 */
  username?: null | string;
}

/**
 * 只读分页查询当前工作租户下的操作审计日志。
 *
 * @param params 分页与筛选参数
 * @returns 空安全操作日志分页结果
 */
export async function getOperLogPageApi(
  params?: OperLogQuery,
): Promise<PageResult<OperLogVO>> {
  const page = await requestClient.get<PageResult<OperLogVO>>(
    '/admin/system/log/oper/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询当前工作租户下单条操作审计日志详情。
 *
 * @param id 操作日志主键（64 位雪花 ID 字符串）
 * @returns 操作审计日志完整详情对象
 */
export async function getOperLogDetailApi(
  id: string,
): Promise<OperLogDetailVO> {
  return await requestClient.get<OperLogDetailVO>(
    `/admin/system/log/oper/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 只读分页查询当前工作租户下的登录审计日志。
 *
 * @param params 分页与筛选参数
 * @returns 空安全登录日志分页结果
 */
export async function getLoginLogPageApi(
  params?: LoginLogQuery,
): Promise<PageResult<LoginLogVO>> {
  const page = await requestClient.get<PageResult<LoginLogVO>>(
    '/admin/system/log/login/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}
