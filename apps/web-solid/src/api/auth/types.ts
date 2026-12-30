import type { GenderValue, MenuType, PageQuery, VisibleStatus } from '../types';

/**
 * `/admin/auth/**` 认证、个人中心与在线会话强类型请求与响应模型。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** 登录图形验证码与运行时多租户开关前置配置 */
export interface CaptchaVO {
  enabled: boolean;
  tenantEnabled: boolean;
  captchaKey: string;
  imageBase64: string;
  expireSeconds: number;
}

/** 登录前公开扩展能力描述符（GET /admin/auth/login-config） */
export interface LoginExtensionVO {
  id: string;
  metadata: Record<string, unknown>;
}

/** 登录页前置能力配置响应（GET /admin/auth/login-config） */
export interface LoginConfigVO {
  tenantEnabled: boolean;
  captchaEnabled: boolean;
  enabledGrantTypes: string[];
  loginExtensions: LoginExtensionVO[];
}

/** 管理端登录请求载荷 */
export interface AdminLoginRequest {
  tenantCode?: string;
  username?: string;
  password?: string;
  captchaKey?: string;
  captchaCode?: string;
  grantType?: string;
  extras?: Record<string, string>;
}

/** 管理端登录成功会话或二阶段挑战响应摘要 */
export interface AdminLoginVO {
  expireIn: number;
  mfaChallengeExpireSeconds?: null | number;
  mfaChallengeToken?: null | string;
  mfaMethods?: string[];
  mfaRecoveryCodes?: null | string[];
  mfaRequired?: boolean;
  mfaSetupRequired?: boolean;
  tenantId: string;
  tenantName: string;
  tokenName?: null | string;
  tokenValue?: null | string;
}

/** 高频鉴权与工作台轻量身份摘要（GET /admin/auth/info） */
export interface AdminProfileVO {
  userId: string;
  tenantId: string;
  tenantName: string;
  username: string;
  nickname: string;
  avatar?: null | string;
  roles: string[];
  permissions: string[];
  enabledExtensions?: string[];
  tenantEnabled?: boolean;
  passwordNeedsChange: boolean;
  loginIp?: null | string;
  loginDate?: null | string;
}

/** 动态路由菜单树节点模型（GET /admin/auth/routes） */
export interface RouteMenuVO {
  id: string;
  parentId: string;
  menuType: MenuType;
  title: string;
  name?: null | string;
  path: string;
  component?: null | string;
  redirect?: null | string;
  icon?: null | string;
  sort?: null | number;
  visible: VisibleStatus;
  keepAlive?: boolean | null;
  isExternal?: boolean | null;
  platformOnly?: boolean | null;
  children: RouteMenuVO[];
}

/** 个人中心完整内存真明文资料（GET /admin/auth/profile） */
export interface PersonalProfileVO {
  userId: string;
  tenantId: string;
  tenantName: string;
  username: string;
  nickname: string;
  email?: null | string;
  phone?: null | string;
  gender: GenderValue;
  avatar?: null | string;
  deptName?: null | string;
  postNames: string[];
  roles: string[];
  loginIp?: null | string;
  loginDate?: null | string;
  createTime: string;
  passwordNeedsChange: boolean;
}

/** 更新本人基本资料载荷（PUT /admin/auth/profile） */
export interface UpdateProfileRequest {
  nickname: string;
  email?: null | string;
  phone?: null | string;
  gender: GenderValue;
}

/** 个人中心头像直传响应模型（POST /admin/auth/profile/avatar） */
export interface AvatarUploadVO {
  avatarUrl: string;
  objectPath: string;
}

/** 自助修改密码请求载荷（PUT /admin/auth/password） */
export interface UpdatePasswordRequest {
  oldPassword: string;
  newPassword: string;
}

/** 在线会话分页查询参数 */
export interface OnlineSessionQuery extends PageQuery {
  clientIp?: string;
  deviceId?: string;
  loginDevice?: string;
  username?: string;
}

/** 在线会话只读展示项 */
export interface OnlineSessionVO {
  clientIp?: null | string;
  currentSession: boolean;
  deviceId?: null | string;
  loginDevice?: null | string;
  loginTime?: null | string;
  nickname: string;
  sessionId: string;
  tenantId: string;
  tokenMask: string;
  tokenTimeout: number;
  userId: string;
  username: string;
}
