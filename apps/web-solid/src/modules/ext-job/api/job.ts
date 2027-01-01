import { requestClient } from '#/api';

/**
 * 分布式任务调度中心嵌入挂载元数据与本节点远程执行器状态摘要契约（对齐后端 ExtJobMetaController）。
 *
 * @author Ateng
 * @since 2027-01-01
 */

/**
 * 调度中心运行模式（embedded 内嵌 / remote 外接独立服务端）。
 */
export type ExtJobMode = 'embedded' | 'remote';

/**
 * 调度中心控制台免登挂载元数据与执行器健康摘要（GET /admin/ext/job/meta）。
 */
export interface ExtJobMetaVO {
  /** 当前操作人允许观测的工作组白名单（空集合表示不限制） */
  allowedWorkerGroups: string[];
  /** 前端免登桥接发送的认证请求头名（默认 satoken-admin） */
  authHeaderName: string;
  /** 前端免登桥接认证头值前缀（默认空串） */
  authHeaderPrefix: string;
  /** 当前操作人是否获准跨租户/全局域切换 */
  canSwitchTenant: boolean;
  /** 同源受权控制台入口路径（默认 /admin/ext/job/console/ateng-job/） */
  consoleUrl: string;
  /** 当前操作人获准的宿主 ext:job:* 权限清单 */
  grantedPermissions: string[];
  /** 进入控制台时的初始调度租户域（单租户为 default，多租户为归属或当前工作租户） */
  initialTenantScope: string;
  /** 运行模式（embedded 内嵌 / remote 外接独立服务端） */
  mode: ExtJobMode;
  /** 当前宿主是否开启行级多租户模式 */
  multiTenantEnabled: boolean;
  /** 前端免登桥接发送的独立调度租户头名（默认 X-Ateng-Job-Tenant） */
  tenantHeaderName: string;
  /** 是否已配置外置调度服务端地址 */
  upstreamConfigured: boolean;
  /** 远程执行器机器鉴权模式名称（脱敏枚举，不含密钥） */
  workerAuthMode: string;
  /** 本业务节点是否启用了远程 Pull 执行器 */
  workerEnabled: boolean;
  /** 本业务节点注册的远程执行器工作组名称 */
  workerGroup: string;
  /** 本业务节点远程执行器当前是否处于运行态 */
  workerRunning: boolean;
}

const DEFAULT_CONSOLE_URL = '/admin/ext/job/console/ateng-job/';
const DEFAULT_AUTH_HEADER_NAME = 'satoken-admin';
const DEFAULT_TENANT_HEADER_NAME = 'X-Ateng-Job-Tenant';
const DEFAULT_TENANT_SCOPE = 'default';

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function normalizeExtJobMeta(
  raw: null | Partial<ExtJobMetaVO> | undefined,
): ExtJobMetaVO {
  const normalizedMode: ExtJobMode =
    raw?.mode === 'embedded' ? 'embedded' : 'remote';
  return {
    allowedWorkerGroups: normalizeStringArray(raw?.allowedWorkerGroups),
    authHeaderName: raw?.authHeaderName?.trim() || DEFAULT_AUTH_HEADER_NAME,
    authHeaderPrefix:
      typeof raw?.authHeaderPrefix === 'string' ? raw.authHeaderPrefix : '',
    canSwitchTenant: Boolean(raw?.canSwitchTenant),
    consoleUrl: raw?.consoleUrl?.trim() || DEFAULT_CONSOLE_URL,
    grantedPermissions: normalizeStringArray(raw?.grantedPermissions),
    initialTenantScope: raw?.initialTenantScope?.trim() || DEFAULT_TENANT_SCOPE,
    mode: normalizedMode,
    multiTenantEnabled: Boolean(raw?.multiTenantEnabled),
    tenantHeaderName:
      raw?.tenantHeaderName?.trim() || DEFAULT_TENANT_HEADER_NAME,
    upstreamConfigured: Boolean(raw?.upstreamConfigured),
    workerAuthMode: raw?.workerAuthMode?.trim() || 'HMAC_SHA256',
    workerEnabled: Boolean(raw?.workerEnabled),
    workerGroup: raw?.workerGroup?.trim() || 'solid-server',
    workerRunning: Boolean(raw?.workerRunning),
  };
}

/**
 * 拉取调度中心同源嵌入挂载元数据与当前后端节点执行器状态摘要。
 *
 * @returns 归一化后的嵌入挂载元数据
 */
export async function getExtJobMetaApi(): Promise<ExtJobMetaVO> {
  const result = await requestClient.get<ExtJobMetaVO>('/admin/ext/job/meta');
  return normalizeExtJobMeta(result);
}
