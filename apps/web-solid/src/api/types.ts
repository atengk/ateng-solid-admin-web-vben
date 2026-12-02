/**
 * `/admin/**` 跨端通信基础契约、分页结构与系统业务状态码常量。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 默认平台租户主键 */
export const DEFAULT_TENANT_ID = '0';

/** 默认平台租户业务编码 */
export const DEFAULT_TENANT_CODE = '000000';

/** 管理端独立认证请求头名称（裸 Token，严禁拼接 Bearer 前缀） */
export const AUTH_TOKEN_HEADER = 'satoken-admin';

/** 工作租户请求头名称 */
export const TENANT_ID_HEADER = 'X-Tenant-Id';

/** 链路追踪请求头名称 */
export const TRACE_ID_HEADER = 'X-Trace-Id';

/** 统一业务成功响应码 */
export const SUCCESS_CODE = 200;

export const HTTP_STATUS_UNAUTHORIZED = 401;
export const HTTP_STATUS_FORBIDDEN = 403;
export const HTTP_STATUS_NOT_FOUND = 404;
export const HTTP_STATUS_TOO_MANY_REQUESTS = 429;
export const HTTP_STATUS_INTERNAL_ERROR = 500;
export const HTTP_STATUS_BAD_GATEWAY = 502;
export const HTTP_STATUS_SERVICE_UNAVAILABLE = 503;
export const HTTP_STATUS_GATEWAY_TIMEOUT = 504;

/** 底座幂等重复提交错误码 */
export const BIZ_IDEMPOTENT_DUPLICATE = 40_003;

/** 超管跨租户观察目标不存在/已停用/已过期 */
export const BIZ_INVALID_TENANT_SWITCH = 100_002;

/** 登录连续失败触发账户或 IP 防爆破锁定 */
export const BIZ_LOGIN_LOCKED = 101_004;

/** 所属租户停用或过期导致当前会话/登录不可用 */
export const BIZ_TENANT_UNAVAILABLE = 101_005;

/** 统一响应信封 */
export interface Result<T = unknown> {
  code: number;
  msg: string;
  data: T;
  timestamp?: number;
  success?: boolean;
  traceId?: string;
}

/** 排序字段项 */
export interface PageSort {
  property: string;
  direction: 'ASC' | 'DESC';
}

/** 统一分页入参 */
export interface PageQuery {
  current?: number;
  size?: number;
  sorts?: PageSort[];
}

/** 统一分页出参 */
export interface PageResult<T> {
  records: T[];
  total: number;
  size: number;
  current: number;
  pages: number;
}

/**
 * 构造空安全分页结果（列表为空时固定兜底 `[]`）。
 *
 * @param records 分页记录数组
 * @param total 总记录数
 * @param meta 分页元信息
 * @returns 归一化分页结果
 */
export function createPageResult<T>(
  records?: null | T[],
  total?: null | number,
  meta?: {
    current?: null | number;
    pages?: null | number;
    size?: null | number;
  },
): PageResult<T> {
  const safeRecords = Array.isArray(records) ? records : [];
  const safeSize =
    typeof meta?.size === 'number' && meta.size > 0 ? meta.size : 20;
  const safeTotal = typeof total === 'number' && total >= 0 ? total : 0;
  const safeCurrent =
    typeof meta?.current === 'number' && meta.current > 0 ? meta.current : 1;
  const computedPages =
    typeof meta?.pages === 'number' && meta.pages >= 0
      ? meta.pages
      : Math.ceil(safeTotal / safeSize);

  return {
    records: safeRecords,
    total: safeTotal,
    size: safeSize,
    current: safeCurrent,
    pages: computedPages,
  };
}

/**
 * 递归归一化树节点的 `children` 字段，保证无子节点时恒返回空数组 `[]`。
 *
 * @param nodes 原始树节点数组
 * @returns 空安全的树节点数组
 */
export function normalizeTreeChildren<T extends { children?: T[] }>(
  nodes?: null | readonly T[],
): T[] {
  if (!Array.isArray(nodes)) {
    return [];
  }
  return nodes.map((node) => ({
    ...node,
    children: normalizeTreeChildren(node.children),
  }));
}

/** 通用启停状态字面量（0=正常，1=停用） */
export type CommonStatus = 0 | 1;

/** 用户性别字典值（0=男，1=女，2=未知） */
export type GenderValue = '0' | '1' | '2';

/** 菜单节点类型（M=目录，C=菜单，F=按钮） */
export type MenuType = 'C' | 'F' | 'M';

/** 系统内置布尔标识（Y=是/内置，N=否/自建） */
export type YesNoValue = 'N' | 'Y';

/** 侧栏显隐状态（0=显示，1=隐藏） */
export type VisibleStatus = 0 | 1;

/** 字典标签语义类型 */
export type TagType =
  | ''
  | 'danger'
  | 'info'
  | 'primary'
  | 'success'
  | 'warning';

/** 后端静态枚举选项模型 */
export interface OptionItem<T = number | string> {
  code: T;
  label: string;
  disabled?: boolean;
  extra?: Record<string, unknown>;
}

/** 前端通用下拉选项模型 */
export interface SelectOption<T = number | string> {
  label: string;
  value: T;
  disabled?: boolean;
}
