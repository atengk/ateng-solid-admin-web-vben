import type { AdminRequestConfig } from '../request';
import type { PageResult } from '../types';
import type {
  AdminLoginRequest,
  AdminLoginVO,
  AdminProfileVO,
  AvatarUploadVO,
  CaptchaVO,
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
