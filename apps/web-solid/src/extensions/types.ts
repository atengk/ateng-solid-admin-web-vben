import type { Component } from 'vue';
import type { RouteRecordRaw } from 'vue-router';

/**
 * VBen 管理端可插拔扩展模块描述符、核心壳位插槽与能力上下文契约类型。
 *
 * @author Ateng
 * @since 2026-12-03
 */

/**
 * 唯一允许异步挂载扩展组件的七处核心壳位标识。
 */
export const SOLID_SLOT_TARGETS = [
  'login-tab',
  'login-extra',
  'login-challenge',
  'login-header-right',
  'header-right',
  'profile-tab',
  'oper-log-detail',
] as const;

/**
 * 传给 `'oper-log-detail'` 核心壳位扩展插槽的只读上下文参数。
 */
export interface SolidOperLogDetailSlotProps {
  /** 操作模块名称（可能为空） */
  module?: null | string;
  /** 当前操作日志主键 ID */
  operLogId?: string;
  /** 当前操作日志关联的全链路追踪号（可能为空） */
  traceId?: null | string;
}

/**
 * 核心壳位插槽目标联合字面量。
 */
export type SolidSlotTarget = (typeof SOLID_SLOT_TARGETS)[number];

/**
 * 扩展异步组件懒加载函数签名（未启用或未渲染时严禁触发调用）。
 */
export type SolidSlotLoader = () => Promise<Component | { default: Component }>;

/**
 * 权限或角色匹配模式（兼容 `all`/`every` 全满足 与 `any`/`some` 任一满足）。
 */
export type ExtensionPermissionMatchMode = 'all' | 'any' | 'every' | 'some';

/**
 * 传入扩展插槽条件裁决与渲染组件的只读上下文。
 */
export interface SolidSlotContext {
  /**
   * 当前视角下已启用的扩展 ID 集合（登录前源于 loginExtensions，登录后源于 enabledExtensions）
   */
  enabledExtensions: readonly string[];
  /**
   * 登录前公开扩展元数据映射表（键为归一化小写扩展 ID）
   */
  loginExtensionMetadata: Readonly<
    Record<string, Readonly<Record<string, unknown>>>
  >;
  /**
   * 登录前后端启用的认证授权模式集合
   */
  enabledGrantTypes: readonly string[];
  /**
   * 账号是否处于零菜单受限态（true 时仅允许显式声明 allowZeroMenuAuth 的 profile-tab 插槽）
   */
  zeroMenuRestricted?: boolean;
  /**
   * 当前是否开启 SaaS 多租户模式
   */
  tenantEnabled: boolean;
  /**
   * 当前登录用户拥有的角色编码列表
   */
  roles: readonly string[];
  /**
   * 当前登录用户拥有的细粒度按钮权限列表
   */
  permissions: readonly string[];
  /**
   * 判断指定扩展是否在当前上下文启用
   */
  hasExtension: (extensionId: string) => boolean;
  /**
   * 校验当前登录用户是否拥有指定角色编码
   */
  hasRole: (
    role: string | string[],
    mode?: ExtensionPermissionMatchMode,
  ) => boolean;
  /**
   * 校验当前登录用户是否拥有指定按钮权限标识
   */
  hasPermission: (
    code: string | string[],
    mode?: ExtensionPermissionMatchMode,
  ) => boolean;
}

/**
 * 扩展模块声明的单个壳位插槽项。
 */
export interface SolidExtensionSlot {
  /**
   * 目标核心壳位（仅允许 login-tab / login-extra / login-challenge / login-header-right / header-right / profile-tab / oper-log-detail）
   */
  target: SolidSlotTarget;
  /**
   * 同模块同壳位下的唯一键
   */
  key: string;
  /**
   * 页签或辅助展示标题（profile-tab 页签用于展示标签文本）
   */
  label?: string;
  /**
   * 零菜单员工豁免开关（仅允许 profile-tab 插槽声明为 true）
   */
  allowZeroMenuAuth?: boolean;
  /**
   * 渲染排序权重（升序排列，缺省默认为 100）
   */
  order?: number;
  /**
   * 按需异步加载目标组件的工厂函数
   */
  loader: SolidSlotLoader;
  /**
   * 可选二级可用性裁决回调（在后端启用基础上补充角色/权限或登录模式等约束）
   */
  isAvailable?: (context: SolidSlotContext) => boolean;
}

/**
 * 独立扩展模块向核心壳自注册的轻量化描述符契约（`src/modules/<ext>/index.ts` 默认导出）。
 */
export interface SolidModuleDescriptor {
  /**
   * 扩展唯一标识（小写字母/数字/连字符，与后端 SolidExtensionDescriptor.getExtensionId 对齐）
   */
  id: string;
  /**
   * 扩展展示名称
   */
  name?: string;
  /**
   * 免登录公开静态路由（默认自动注入匿名访问 meta 标记）
   */
  publicRoutes?: RouteRecordRaw[];
  /**
   * 登录后受保护静态路由（受后端启用开关与零菜单隔离保护）
   */
  protectedRoutes?: RouteRecordRaw[];
  /**
   * 声明挂载至七处核心壳位的异步插槽列表
   */
  slots?: SolidExtensionSlot[];
}

/**
 * 经注册表归一化并附带归属模块标识的可渲染插槽描述符。
 */
export interface ResolvedExtensionSlot {
  /**
   * 所属扩展模块唯一标识
   */
  moduleId: string;
  /**
   * 挂载目标壳位
   */
  target: SolidSlotTarget;
  /**
   * 插槽唯一键
   */
  key: string;
  /**
   * 展示标签（缺省回退为 key）
   */
  label: string;
  /**
   * 是否允许零菜单已认证账号访问（仅对 profile-tab 生效）
   */
  allowZeroMenuAuth?: boolean;
  /**
   * 归一化排序值
   */
  order: number;
  /**
   * 异步组件加载器
   */
  loader: SolidSlotLoader;
  /**
   * 可选二级可用性判定回调
   */
  isAvailable?: (context: SolidSlotContext) => boolean;
}

/**
 * 扩展登录页签向 VBen 宿主认证编排 Hook 提交的非账密授权登录载荷。
 */
export interface SolidGrantLoginPayload {
  /**
   * 扩展通道专属凭据键值映射
   */
  extras: Record<string, string>;
  /**
   * 认证授权模式标识
   */
  grantType: string;
}

/**
 * 登录页宿主向 `login-tab` 壳位组件透传的只读安全状态与受控认证动作。
 */
export interface SolidLoginTabSlotProps {
  /**
   * 当前图形验证码 Base64 DataURI
   */
  captchaImageBase64: string;
  /**
   * 当前图形验证码流水键
   */
  captchaKey: string;
  /**
   * 是否开启图形验证码
   */
  captchaEnabled: boolean;
  /**
   * 清理宿主错误横幅与账号维度锁定提示（保留 IP 维度锁定）
   */
  clearError: () => void;
  /**
   * 清理宿主顶部扩展操作提示横幅
   */
  clearNotice?: () => void;
  /**
   * 登录前置安全配置是否已就绪
   */
  configReady: boolean;
  /**
   * 登录前只读扩展能力上下文
   */
  context: SolidSlotContext;
  /**
   * 是否处于 IP 维度防爆破锁定状态
   */
  isIpLocked: boolean;
  /**
   * 是否处于任意维度登录锁定状态
   */
  isLocked: boolean;
  /**
   * 标记当前共享图形验证码已被扩展前置流程消费，切离页签时由宿主补刷新
   */
  markCaptchaConsumed?: () => void;
  /**
   * 触发宿主租户输入框聚焦反馈
   */
  onTenantUnavailable: () => void;
  /**
   * 刷新宿主图形验证码回调
   */
  refreshCaptcha: () => Promise<void>;
  /**
   * 上报扩展前置交互错误至宿主统一横幅/锁定/租户聚焦处理
   */
  reportError: (error: unknown, fallbackMessage?: string) => void;
  /**
   * 上报扩展操作提示至宿主顶部提示横幅（如验证码已发送）
   */
  reportNotice?: (notice: SolidLoginNoticePayload | string) => void;
  /**
   * 当前渲染页签的插槽唯一键
   */
  slotKey: string;
  /**
   * 向宿主统一提交扩展授权登录并收口租户、锁定、权限路由与回滚
   */
  submitGrantLogin: (payload: SolidGrantLoginPayload) => Promise<void>;
  /**
   * 宿主当前是否正在提交登录认证
   */
  submitting: boolean;
  /**
   * 宿主顶部公共租户编码输入当前值
   */
  tenantCode: string;
  /**
   * 是否开启 SaaS 多租户模式
   */
  tenantEnabled: boolean;
  /**
   * 触发宿主公共租户编码表单校验
   */
  validateTenantCode: () => Promise<boolean>;
}

/**
 * 扩展无关的登录扩展覆盖层契约（例如社交首登待绑定提示与目标租户锁定，宿主不感知具体扩展业务）。
 */
export interface SolidLoginOverlay {
  /**
   * 遇指定业务错误码时由宿主自动撤销覆盖层并触发 onCancel 回调
   */
  clearOnErrorCodes?: number[];
  /**
   * 覆盖层补充引导文案（可选）
   */
  description?: string;
  /**
   * 提交认证时自动并入 POST /admin/auth/login 的附加 extras
   */
  extras: Record<string, string>;
  /**
   * 多租户模式下强锁定的目标租户编码（锁定后宿主租户输入框只读禁改）
   */
  lockedTenantCode?: string;
  /**
   * 用户点击取消或命中 clearOnErrorCodes 自动撤回时的清理回调
   */
  onCancel?: () => void;
  /**
   * 携带覆盖层完成主认证成功后的扩展清理回调
   */
  onSuccess?: () => void;
  /**
   * 覆盖层引导主标题
   */
  title: string;
}

/**
 * 登录页宿主向 `login-extra` 壳位组件透传的只读安全状态、错误控制与登录覆盖层动作。
 */
export interface SolidLoginExtraSlotProps {
  /**
   * 清理宿主错误横幅与账号维度锁定提示（保留 IP 维度锁定）
   */
  clearError: () => void;
  /**
   * 清理宿主顶部扩展操作提示横幅
   */
  clearNotice?: () => void;
  /**
   * 静默清除登录扩展覆盖层（不触发 onCancel 回调）
   */
  clearLoginOverlay: () => void;
  /**
   * 登录前置安全配置是否已就绪
   */
  configReady: boolean;
  /**
   * 登录前只读扩展能力上下文
   */
  context: SolidSlotContext;
  /**
   * 是否处于 IP 维度防爆破锁定状态
   */
  isIpLocked: boolean;
  /**
   * 是否处于任意维度登录锁定状态
   */
  isLocked: boolean;
  /**
   * 触发宿主租户输入框聚焦反馈
   */
  onTenantUnavailable: () => void;
  /**
   * 上报扩展前置交互错误至宿主统一横幅/锁定/租户聚焦处理
   */
  reportError: (error: unknown, fallbackMessage?: string) => void;
  /**
   * 上报扩展操作提示至宿主顶部提示横幅（如验证码已发送）
   */
  reportNotice?: (notice: SolidLoginNoticePayload | string) => void;
  /**
   * 设置或更新登录扩展覆盖层
   */
  setLoginOverlay: (overlay: null | SolidLoginOverlay) => void;
  /**
   * 宿主当前是否正在提交登录认证
   */
  submitting: boolean;
  /**
   * 宿主公共租户编码输入当前值
   */
  tenantCode: string;
  /**
   * 是否开启 SaaS 多租户模式
   */
  tenantEnabled: boolean;
  /**
   * 触发宿主公共租户编码表单校验
   */
  validateTenantCode: () => Promise<boolean>;
}

/**
 * 登录页扩展通过宿主顶部提示槽展示操作反馈的结构化载荷。
 */
export interface SolidLoginNoticePayload {
  /**
   * 面向用户的提示文本
   */
  message: string;
  /**
   * 稳定定位标识（缺省由宿主默认为 `login-notice-alert`）
   */
  testId?: string;
}

/**
 * 一阶段认证通过后触发的二阶段登录挑战上下文（扩展无关契约）。
 */
export interface SolidLoginChallengeContext {
  /**
   * 一次性高熵挑战令牌
   */
  challengeToken: string;
  /**
   * 挑战类型标识（如 `mfa`）
   */
  challengeType: 'mfa';
  /**
   * 挑战令牌剩余有效秒数
   */
  expireSeconds: number;
  /**
   * 当前挑战允许使用的认证方式集合
   */
  methods: readonly string[];
  /**
   * 强制首绑确认后一次性下发的应急恢复码列表（非空时停留在确认态）
   */
  recoveryCodes?: readonly string[];
  /**
   * 是否需要进入强制首绑初始化流程
   */
  setupRequired: boolean;
  /**
   * 挑战期间绑定的目标租户编码
   */
  tenantCode: string;
}

/**
 * 登录页宿主向 `login-challenge` 壳位组件透传的只读挑战状态与受控二阶段提交动作。
 */
export interface SolidLoginChallengeSlotProps {
  /**
   * 取消当前二阶段挑战并返回一阶段登录视图
   */
  cancelChallenge: () => void;
  /**
   * 当前激活的二阶段挑战上下文
   */
  challenge: SolidLoginChallengeContext;
  /**
   * 清理宿主错误横幅与账号维度锁定提示（保留 IP 维度锁定）
   */
  clearError: () => void;
  /**
   * 清理宿主顶部扩展提示横幅
   */
  clearNotice: () => void;
  /**
   * 确认恢复码已妥善保存后完成最终身份拉取与工作台跳转
   */
  completeAuthenticatedLogin: () => Promise<void>;
  /**
   * 登录前只读扩展能力上下文
   */
  context: SolidSlotContext;
  /**
   * 是否处于 IP 维度防爆破锁定状态
   */
  isIpLocked: boolean;
  /**
   * 是否处于任意维度登录锁定状态
   */
  isLocked: boolean;
  /**
   * 上报二阶段交互异常至宿主顶部错误横幅/锁定倒计时
   */
  reportError: (error: unknown, fallbackMessage?: string) => void;
  /**
   * 上报操作成功或引导提示至宿主顶部提示横幅
   */
  reportNotice: (notice: SolidLoginNoticePayload | string) => void;
  /**
   * 提交二阶段挑战授权载荷（由宿主统一收口令牌签发、恢复码拦截与路由跳转）
   */
  submitChallengeGrant: (payload: SolidGrantLoginPayload) => Promise<void>;
  /**
   * 宿主当前是否正在提交二阶段认证请求
   */
  submitting: boolean;
}

declare module 'vue-router' {
  interface RouteMeta {
    /** 零菜单员工登录豁免标记（仅用于 /profile、/sso/consent 等自助认证页面） */
    allowZeroMenuAuth?: boolean;
    /** 允许访问该路由的角色编码列表（缺省不限制；命中任一即可放行） */
    roles?: readonly string[];
  }
}
