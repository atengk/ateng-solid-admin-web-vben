import type { AdminRequestConfig } from '../request';
import type { PageResult } from '../types';
import type {
  AdminLoginRequest,
  AdminLoginVO,
  AdminProfileVO,
  AvatarUploadVO,
  CaptchaVO,
  LoginConfigVO,
  LoginExtensionVO,
  OnlineSessionQuery,
  OnlineSessionVO,
  PersonalProfileVO,
  RouteMenuVO,
  UpdatePasswordRequest,
  UpdateProfileRequest,
} from './types';

import { requestClient } from '../request';
import { createPageResult } from '../types';

export * from './types';

/**
 * 管理端认证、个人中心与在线会话域强类型 API（对齐后端 `/admin/auth/**` 11 个端点）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

function normalizeRouteMenus(nodes?: null | RouteMenuVO[]): RouteMenuVO[] {
  if (!Array.isArray(nodes)) {
    return [];
  }
  return nodes.map((node) => ({
    ...node,
    children: normalizeRouteMenus(node.children),
  }));
}

const UNSAFE_EXTENSION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/**
 * 归一化扩展标识（去除首尾空白、统一转小写并拒绝原型链保留键）。
 *
 * @param rawId 原始扩展标识
 * @returns 归一化后的扩展标识；无效时返回空字符串
 */
export function normalizeExtensionId(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    return '';
  }
  const normalized = rawId.trim().toLowerCase();
  if (!normalized || UNSAFE_EXTENSION_KEYS.has(normalized)) {
    return '';
  }
  return normalized;
}

/**
 * 归一化扩展标识列表（去空、转小写、保序去重），绝不返回 null/undefined。
 *
 * @param rawList 原始扩展标识集合
 * @returns 归一化扩展标识数组
 */
export function normalizeExtensionIds(
  rawList?: null | readonly unknown[],
): string[] {
  if (!Array.isArray(rawList)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const id = normalizeExtensionId(item);
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * 归一化登录前公开扩展列表（过滤非法条目与非对象元数据，按小写 ID 去重保序）。
 *
 * @param rawList 后端 `loginExtensions` 原始列表
 * @returns 归一化登录前扩展能力集合
 */
export function normalizeLoginExtensions(
  rawList?: null | readonly unknown[],
): LoginExtensionVO[] {
  if (!Array.isArray(rawList)) {
    return [];
  }
  const seen = new Set<string>();
  const result: LoginExtensionVO[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const candidate = item as { id?: unknown; metadata?: unknown };
    const id = normalizeExtensionId(candidate.id);
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const metadata =
      candidate.metadata &&
      typeof candidate.metadata === 'object' &&
      !Array.isArray(candidate.metadata)
        ? { ...(candidate.metadata as Record<string, unknown>) }
        : {};
    result.push({ id, metadata });
  }
  return result;
}

/**
 * 拉取登录前极简能力配置（匿名访问：多租户开关、验证码开关、授权模式与登录扩展元数据）。
 */
export async function getLoginConfigApi(): Promise<LoginConfigVO> {
  const config = await requestClient.get<LoginConfigVO>(
    '/admin/auth/login-config',
    {
      silentError: true,
      skipAuthHeader: true,
    } as AdminRequestConfig,
  );
  const rawGrantTypes = Array.isArray(config?.enabledGrantTypes)
    ? config.enabledGrantTypes
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
    : [];
  return {
    captchaEnabled: config?.captchaEnabled ?? false,
    enabledGrantTypes:
      rawGrantTypes.length > 0 ? [...new Set(rawGrantTypes)] : ['password'],
    loginExtensions: normalizeLoginExtensions(config?.loginExtensions),
    tenantEnabled: config?.tenantEnabled ?? false,
  };
}

/**
 * 拉取登录图形验证码与多租户运行开关前置配置（匿名访问）。
 */
export async function getCaptcha(): Promise<CaptchaVO> {
  return await requestClient.get<CaptchaVO>('/admin/auth/captcha', {
    silentError: true,
    skipAuthHeader: true,
  } as AdminRequestConfig);
}

/**
 * 提交管理端账号密码登录请求（匿名访问，由登录页内联展示 101004/101005 提示）。
 */
export async function loginApi(data: AdminLoginRequest): Promise<AdminLoginVO> {
  return await requestClient.post<AdminLoginVO>('/admin/auth/login', data, {
    silentError: true,
    skipAuthHeader: true,
  } as AdminRequestConfig);
}

/**
 * 注销当前管理端登录会话。
 */
export async function logoutApi(): Promise<void> {
  await requestClient.post<unknown>('/admin/auth/logout', undefined, {
    silentError: true,
  } as AdminRequestConfig);
}

/**
 * 拉取当前登录用户轻量身份摘要、角色及细粒度权限码集合。
 */
export async function getAuthInfoApi(): Promise<AdminProfileVO> {
  const profile = await requestClient.get<AdminProfileVO>('/admin/auth/info');
  return {
    ...profile,
    enabledExtensions: normalizeExtensionIds(profile.enabledExtensions),
    permissions: profile.permissions ?? [],
    roles: profile.roles ?? [],
  };
}

/**
 * 拉取当前有效视角下的嵌套动态菜单路由树。
 */
export async function getAuthRoutesApi(): Promise<RouteMenuVO[]> {
  const routes = await requestClient.get<RouteMenuVO[]>('/admin/auth/routes');
  return normalizeRouteMenus(routes);
}

/**
 * 读取个人中心完整内存真明文资料。
 */
export async function getPersonalProfileApi(): Promise<PersonalProfileVO> {
  const profile = await requestClient.get<PersonalProfileVO>(
    '/admin/auth/profile',
  );
  return {
    ...profile,
    postNames: profile.postNames ?? [],
    roles: profile.roles ?? [],
  };
}

/**
 * 更新本人基本资料（由个人中心页内联展示错误，抑制全局重复弹窗）。
 */
export async function updatePersonalProfileApi(
  data: UpdateProfileRequest,
): Promise<void> {
  await requestClient.put<unknown>('/admin/auth/profile', data, {
    silentError: true,
  } as AdminRequestConfig);
}

/**
 * 上传并替换本人头像文件（仅限图片格式且 <= 2MB，由头像区独立接管内联错误）。
 */
export async function uploadProfileAvatarApi(
  file: File,
): Promise<AvatarUploadVO> {
  const formData = new FormData();
  formData.append('file', file);
  return await requestClient.post<AvatarUploadVO>(
    '/admin/auth/profile/avatar',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      silentError: true,
    } as AdminRequestConfig,
  );
}

/**
 * 自助修改当前用户登录密码（成功后服务端注销全端会话，错误由改密表单内联接管）。
 */
export async function updatePasswordApi(
  data: UpdatePasswordRequest,
): Promise<void> {
  await requestClient.put<unknown>('/admin/auth/password', data, {
    silentError: true,
  } as AdminRequestConfig);
}

/**
 * 分页查询当前工作租户下的在线会话列表。
 */
export async function getOnlineSessionPageApi(
  params?: OnlineSessionQuery,
): Promise<PageResult<OnlineSessionVO>> {
  const page = await requestClient.get<PageResult<OnlineSessionVO>>(
    '/admin/auth/online/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 强退指定不透明会话句柄对应的在线会话。
 *
 * @param sessionId 服务端签密的不透明会话操作句柄
 * @param config 可选管理端请求配置
 */
export async function kickoutOnlineSessionApi(
  sessionId: string,
  config?: AdminRequestConfig,
): Promise<void> {
  const trimmed = sessionId.trim();
  if (!trimmed) {
    return;
  }
  await requestClient.delete<unknown>(
    `/admin/auth/online/${encodeURIComponent(trimmed)}`,
    config,
  );
}
