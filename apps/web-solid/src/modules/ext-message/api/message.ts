import type { PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * VBen 多通道消息中心与模板引擎管理台 HTTP API 与强类型契约
 * （1:1 对齐服务端 `/admin/ext/message/**` 21 个端点与 DTO/VO，零明文回显）。
 *
 * @author Ateng
 * @since 2026-12-13
 */

/** 消息中心菜单按钮权限码（对齐服务端 sys_menu 57001 ~ 57005） */
export const MESSAGE_PERMS = {
  CHANNEL: 'ext:message:channel',
  LIST: 'ext:message:list',
  LOG: 'ext:message:log',
  SEND: 'ext:message:send',
  TEMPLATE: 'ext:message:template',
} as const;

/** 官方收敛的五类消息触达通道 */
export type MessageChannelType =
  | 'DINGTALK'
  | 'EMAIL'
  | 'FEISHU'
  | 'SMS'
  | 'WECOM';

/** 模板正文体裁（受通道白名单约束） */
export type MessageContentType = 'CARD' | 'HTML' | 'MARKDOWN' | 'TEXT';

/** 邮件 SMTP 认证模式 */
export type MessageEmailAuthMode = 'AUTO' | 'NONE' | 'PASSWORD' | 'XOAUTH2';

/** 单目标发送台账投递状态 */
export type MessageLogStatus = 'FAILED' | 'SUCCESS';

/** 批次发信汇总状态 */
export type MessageSendStatus =
  | 'FAILED'
  | 'PARTIAL_SUCCESS'
  | 'SKIPPED'
  | 'SUCCESS';

/** 收件目标类型 */
export type MessageReceiverType = 'EMAIL' | 'PHONE' | 'ROBOT' | 'USER_ID';

/** 通用二值标记位（status: 0=正常 1=停用；布尔开关: 1=是 0=否） */
export type MessageBinaryFlag = 0 | 1;

/** 交互卡片顶栏主题色 */
export type MessageCardHeaderColor =
  | 'BLUE'
  | 'CARMINE'
  | 'GREEN'
  | 'GREY'
  | 'ORANGE'
  | 'PURPLE'
  | 'RED'
  | 'TURQUOISE'
  | 'WATHET'
  | 'YELLOW';

/** 交互卡片按钮排版方向 */
export type MessageCardBtnOrientation = 'HORIZONTAL' | 'VERTICAL';

/** 交互卡片按钮样式 */
export type MessageCardButtonType = 'DANGER' | 'DEFAULT' | 'PRIMARY';

/** 渠道非敏感公开配置模型 */
export interface MessageChannelPublicConfig {
  accessKeyId?: null | string;
  appId?: null | string;
  archiveBcc?: null | string;
  authMode?: MessageEmailAuthMode | null;
  burstPermitsPerSecond?: null | number;
  connectTimeoutMs?: null | number;
  dailyQuota?: null | number;
  defaultFrom?: null | string;
  defaultFromName?: null | string;
  defaultTemplateId?: null | string;
  endpoint?: null | string;
  extCode?: null | string;
  host?: null | string;
  permitsPerMinute?: null | number;
  port?: null | number;
  protocol?: null | string;
  providerCode?: null | string;
  readTimeoutMs?: null | number;
  region?: null | string;
  signId?: null | string;
  signName?: null | string;
  ssl?: boolean | null;
  sslTrust?: null | string;
  starttls?: boolean | null;
  statusCallback?: null | string;
  supplier?: null | string;
  username?: null | string;
}

/** 渠道敏感凭据写入模型（仅上行，绝不回显明文） */
export interface MessageChannelSecretConfig {
  accessKeySecret?: null | string;
  accessToken?: null | string;
  password?: null | string;
  webhookSecret?: null | string;
  webhookUrl?: null | string;
}

/** 渠道敏感凭据脱敏配置状态摘要视图 */
export interface MessageChannelSecretStatusVO {
  accessKeySecretConfigured: boolean;
  accessTokenConfigured: boolean;
  passwordConfigured: boolean;
  webhookSecretConfigured: boolean;
  webhookUrlConfigured: boolean;
  webhookUrlMasked?: null | string;
}

/** 消息渠道分页查询参数 */
export interface MessageChannelPageQuery extends PageQuery {
  channelCode?: string;
  channelName?: string;
  channelType?: MessageChannelType;
  status?: MessageBinaryFlag;
}

/** 消息渠道列表项视图 */
export interface MessageChannelVO {
  channelCode: string;
  channelName: string;
  channelType: MessageChannelType;
  id: string;
  isDefault: MessageBinaryFlag;
  platformShared: MessageBinaryFlag;
  providerCode?: null | string;
  publicConfig: MessageChannelPublicConfig;
  remark?: null | string;
  secretStatus: MessageChannelSecretStatusVO;
  status: MessageBinaryFlag;
  tenantId: string;
  updateTime: string;
  version: number;
}

/** 消息渠道详情视图 */
export interface MessageChannelDetailVO extends MessageChannelVO {
  createBy?: null | string;
  createTime: string;
  updateBy?: null | string;
}

/** 消息渠道轻量下拉选项 */
export interface MessageChannelOptionVO {
  channelCode: string;
  channelName: string;
  channelType: MessageChannelType;
  id: string;
  isDefault: MessageBinaryFlag;
}

/** 新增消息渠道请求体 */
export interface MessageChannelCreateRequest {
  channelCode: string;
  channelName: string;
  channelType: MessageChannelType;
  isDefault: MessageBinaryFlag;
  platformShared: MessageBinaryFlag;
  providerCode?: null | string;
  publicConfig: MessageChannelPublicConfig;
  remark?: null | string;
  secretConfig: MessageChannelSecretConfig;
  status: MessageBinaryFlag;
}

/** 编辑消息渠道请求体（编码与通道类型不可变；留空密钥保持不变） */
export interface MessageChannelUpdateRequest {
  channelCode?: string;
  channelName: string;
  channelType?: MessageChannelType;
  clearAccessKeySecret?: boolean;
  clearAccessToken?: boolean;
  clearPassword?: boolean;
  clearWebhookSecret?: boolean;
  isDefault: MessageBinaryFlag;
  platformShared: MessageBinaryFlag;
  providerCode?: null | string;
  publicConfig: MessageChannelPublicConfig;
  remark?: null | string;
  secretConfig?: MessageChannelSecretConfig;
  version?: number;
}

/** 状态切换请求体 */
export interface MessageStatusUpdateRequest {
  status: MessageBinaryFlag;
}

/** 渠道连通性探针或直发测试请求体 */
export interface MessageChannelTestRequest {
  channelId?: null | string;
  channelType?: MessageChannelType;
  providerCode?: null | string;
  providerTemplateId?: null | string;
  publicConfig?: MessageChannelPublicConfig;
  secretConfig?: MessageChannelSecretConfig;
  templateId?: null | string;
  testContent?: null | string;
  testReceiver?: null | string;
  testSubject?: null | string;
  variables?: Record<string, string>;
}

/** 渠道连通性测试回执视图 */
export interface MessageChannelTestResultVO {
  durationMs: number;
  errorCode?: null | string;
  errorMessage?: null | string;
  logId: string;
  providerMsgId?: null | string;
  success: boolean;
}

/** 模板声明变量 Schema 条目 */
export interface MessageVariableSchema {
  defaultValue?: null | string;
  exampleValue?: null | string;
  key: string;
  label?: null | string;
  required?: boolean;
}

/** 交互卡片底部动作按钮条目 */
export interface MessageCardButtonConfig {
  text: string;
  type?: MessageCardButtonType;
  url: string;
}

/** 交互卡片扩展结构配置模型 */
export interface MessageCardConfig {
  btnOrientation?: MessageCardBtnOrientation | null;
  buttons?: MessageCardButtonConfig[];
  headerColor?: MessageCardHeaderColor | null;
  mainImageUrl?: null | string;
  singleActionText?: null | string;
  singleActionUrl?: null | string;
}

/** 消息模板分页查询参数 */
export interface MessageTemplatePageQuery extends PageQuery {
  channelType?: MessageChannelType;
  status?: MessageBinaryFlag;
  templateCode?: string;
  templateName?: string;
}

/** 消息模板列表项视图 */
export interface MessageTemplateVO {
  allowMentionAll: MessageBinaryFlag;
  channelId?: null | string;
  channelType: MessageChannelType;
  contentType: MessageContentType;
  id: string;
  platformShared: MessageBinaryFlag;
  providerTemplateId?: null | string;
  remark?: null | string;
  status: MessageBinaryFlag;
  templateCode: string;
  templateName: string;
  tenantId: string;
  updateTime: string;
  version: number;
}

/** 消息模板完整详情视图 */
export interface MessageTemplateDetailVO extends MessageTemplateVO {
  cardConfig?: MessageCardConfig | null;
  contentTemplate: string;
  createBy?: null | string;
  createTime: string;
  titleTemplate?: null | string;
  updateBy?: null | string;
  variableSchema: MessageVariableSchema[];
}

/** 消息模板轻量下拉选项（含变量 Schema 供手动发送使用） */
export interface MessageTemplateOptionVO {
  allowMentionAll: MessageBinaryFlag;
  channelId?: null | string;
  channelType: MessageChannelType;
  contentType: MessageContentType;
  id: string;
  providerTemplateId?: null | string;
  templateCode: string;
  templateName: string;
  variableSchema: MessageVariableSchema[];
}

/** 新增消息模板请求体 */
export interface MessageTemplateCreateRequest {
  allowMentionAll: MessageBinaryFlag;
  cardConfig?: MessageCardConfig | null;
  channelId?: null | string;
  channelType: MessageChannelType;
  contentTemplate: string;
  contentType: MessageContentType;
  platformShared: MessageBinaryFlag;
  providerTemplateId?: null | string;
  remark?: null | string;
  status: MessageBinaryFlag;
  templateCode: string;
  templateName: string;
  titleTemplate?: null | string;
  variableSchema: MessageVariableSchema[];
}

/** 编辑消息模板请求体 */
export interface MessageTemplateUpdateRequest {
  allowMentionAll: MessageBinaryFlag;
  cardConfig?: MessageCardConfig | null;
  channelId?: null | string;
  channelType?: MessageChannelType;
  contentTemplate: string;
  contentType: MessageContentType;
  platformShared: MessageBinaryFlag;
  providerTemplateId?: null | string;
  remark?: null | string;
  templateCode?: string;
  templateName: string;
  titleTemplate?: null | string;
  variableSchema: MessageVariableSchema[];
  version?: number;
}

/** 后端权威模板预览请求体 */
export interface MessageTemplatePreviewRequest {
  cardConfig?: MessageCardConfig | null;
  channelType: MessageChannelType;
  contentTemplate: string;
  contentType: MessageContentType;
  titleTemplate?: null | string;
  variables?: Record<string, string>;
  variableSchema: MessageVariableSchema[];
}

/** 后端权威模板预览响应视图 */
export interface MessageTemplatePreviewVO {
  missingVariables: string[];
  renderedCard?: MessageCardConfig | null;
  renderedContent: string;
  renderedSubject?: null | string;
}

/** 零 PII 内部收件人下拉选项（严格对应 RecipientUserDTO，不含手机号或邮箱） */
export interface MessageRecipientUserDTO {
  deptId?: null | string;
  deptName?: null | string;
  nickname?: null | string;
  userId: string;
  username: string;
}

/** 管理台手动发送或试发请求体 */
export interface MessageSendRequest {
  bizId?: null | string;
  bizType?: null | string;
  channelCode?: null | string;
  channelId?: null | string;
  isTest?: boolean;
  mentionAll?: boolean;
  mentionMobiles?: string[];
  mentionUserIds?: string[];
  receivers?: string[];
  templateCode?: null | string;
  templateId?: null | string;
  userIds?: string[];
  variables?: Record<string, string>;
}

/** 单目标脱敏投递明细 */
export interface MessageSendItemResultVO {
  errorCode?: null | string;
  errorMessage?: null | string;
  logId?: null | string;
  receiverMasked: string;
  success: boolean;
}

/** 批次发信返回结果视图 */
export interface MessageSendResultVO {
  batchId: string;
  failedCount: number;
  items: MessageSendItemResultVO[];
  status: MessageSendStatus;
  successCount: number;
  totalCount: number;
}

/** 发送台账分页查询参数 */
export interface MessageLogPageQuery extends PageQuery {
  batchId?: string;
  beginTime?: string;
  bizType?: string;
  channelCode?: string;
  channelType?: MessageChannelType;
  endTime?: string;
  isTest?: MessageBinaryFlag;
  status?: MessageLogStatus;
  templateCode?: string;
}

/** 发送台账列表项视图（零密文出库） */
export interface MessageLogVO {
  batchId: string;
  bizId?: null | string;
  bizType?: null | string;
  canResend: boolean;
  channelCode?: null | string;
  channelId?: null | string;
  channelTenantId?: null | string;
  channelType: MessageChannelType;
  createBy?: null | string;
  createTime: string;
  durationMs: number;
  errorCode?: null | string;
  errorMessage?: null | string;
  id: string;
  isTest: MessageBinaryFlag;
  providerMsgId?: null | string;
  receiverMasked: string;
  receiverType: MessageReceiverType;
  receiverUserId?: null | string;
  renderedSubject?: null | string;
  retryable: MessageBinaryFlag;
  retryCount: number;
  retryFromLogId?: null | string;
  retryResolved: MessageBinaryFlag;
  rootLogId: string;
  status: MessageLogStatus;
  templateCode?: null | string;
  templateId?: null | string;
  tenantId: string;
  traceId?: null | string;
}

/** 发送台账详情视图（含渲染正文截断摘要与重发链状态） */
export interface MessageLogDetailVO extends MessageLogVO {
  renderedSnippet?: null | string;
  updateTime: string;
}

const ADMIN_MESSAGE_BASE = '/admin/ext/message';

function toOptionalStringId(value: unknown): null | string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === 'number' || typeof value === 'bigint') {
    return String(value);
  }
  return null;
}

function toRequiredStringId(value: unknown, fallback = ''): string {
  return toOptionalStringId(value) ?? fallback;
}

function toSafeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBinaryFlag(value: unknown): MessageBinaryFlag {
  return Number(value) === 1 ? 1 : 0;
}

function normalizeChannelType(value: unknown): MessageChannelType {
  switch (value) {
    case 'DINGTALK':
    case 'EMAIL':
    case 'FEISHU':
    case 'SMS':
    case 'WECOM': {
      return value;
    }
    default: {
      return 'WECOM';
    }
  }
}

function normalizeContentType(value: unknown): MessageContentType {
  switch (value) {
    case 'CARD':
    case 'HTML':
    case 'MARKDOWN':
    case 'TEXT': {
      return value;
    }
    default: {
      return 'TEXT';
    }
  }
}

function normalizeLogStatus(value: unknown): MessageLogStatus {
  return value === 'SUCCESS' ? 'SUCCESS' : 'FAILED';
}

function normalizeSendStatus(value: unknown): MessageSendStatus {
  switch (value) {
    case 'FAILED':
    case 'PARTIAL_SUCCESS':
    case 'SKIPPED':
    case 'SUCCESS': {
      return value;
    }
    default: {
      return 'FAILED';
    }
  }
}

function normalizeSecretStatus(
  status?: null | Partial<MessageChannelSecretStatusVO>,
): MessageChannelSecretStatusVO {
  return {
    accessKeySecretConfigured: Boolean(status?.accessKeySecretConfigured),
    accessTokenConfigured: Boolean(status?.accessTokenConfigured),
    passwordConfigured: Boolean(status?.passwordConfigured),
    webhookSecretConfigured: Boolean(status?.webhookSecretConfigured),
    webhookUrlConfigured: Boolean(status?.webhookUrlConfigured),
    webhookUrlMasked: status?.webhookUrlMasked ?? null,
  };
}

function normalizeChannelVO(item: MessageChannelVO): MessageChannelVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    id: toRequiredStringId(item.id),
    isDefault: toBinaryFlag(item.isDefault),
    platformShared: toBinaryFlag(item.platformShared),
    publicConfig: item.publicConfig ? { ...item.publicConfig } : {},
    secretStatus: normalizeSecretStatus(item.secretStatus),
    status: toBinaryFlag(item.status),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    version: toSafeNumber(item.version, 0),
  };
}

function normalizeChannelDetailVO(
  item: MessageChannelDetailVO,
): MessageChannelDetailVO {
  return {
    ...normalizeChannelVO(item),
    createBy: item.createBy ?? null,
    createTime: item.createTime ?? '',
    updateBy: item.updateBy ?? null,
  };
}

function normalizeChannelOptionVO(
  item: MessageChannelOptionVO,
): MessageChannelOptionVO {
  return {
    ...item,
    channelType: normalizeChannelType(item.channelType),
    id: toRequiredStringId(item.id),
    isDefault: toBinaryFlag(item.isDefault),
  };
}

function normalizeVariableSchemaList(
  list?: null | readonly MessageVariableSchema[],
): MessageVariableSchema[] {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter(
      (item): item is MessageVariableSchema =>
        Boolean(item) && typeof item.key === 'string',
    )
    .map((item) => ({
      defaultValue: item.defaultValue ?? '',
      exampleValue: item.exampleValue ?? '',
      key: item.key,
      label: item.label ?? '',
      required: item.required !== false,
    }));
}

function normalizeCardConfig(
  card?: MessageCardConfig | null,
): MessageCardConfig | null {
  if (!card) {
    return null;
  }
  return {
    btnOrientation: card.btnOrientation ?? 'VERTICAL',
    buttons: Array.isArray(card.buttons)
      ? card.buttons.map((btn) => ({
          text: btn.text ?? '',
          type: btn.type ?? 'DEFAULT',
          url: btn.url ?? '',
        }))
      : [],
    headerColor: card.headerColor ?? 'BLUE',
    mainImageUrl: card.mainImageUrl ?? null,
    singleActionText: card.singleActionText ?? null,
    singleActionUrl: card.singleActionUrl ?? null,
  };
}

function normalizeTemplateVO(item: MessageTemplateVO): MessageTemplateVO {
  return {
    ...item,
    allowMentionAll: toBinaryFlag(item.allowMentionAll),
    channelId: toOptionalStringId(item.channelId),
    channelType: normalizeChannelType(item.channelType),
    contentType: normalizeContentType(item.contentType),
    id: toRequiredStringId(item.id),
    platformShared: toBinaryFlag(item.platformShared),
    status: toBinaryFlag(item.status),
    tenantId: toRequiredStringId(item.tenantId, '0'),
    version: toSafeNumber(item.version, 0),
  };
}

function normalizeTemplateDetailVO(
  item: MessageTemplateDetailVO,
): MessageTemplateDetailVO {
  return {
    ...normalizeTemplateVO(item),
    cardConfig: normalizeCardConfig(item.cardConfig),
    contentTemplate: item.contentTemplate ?? '',
    createBy: item.createBy ?? null,
    createTime: item.createTime ?? '',
    titleTemplate: item.titleTemplate ?? null,
    updateBy: item.updateBy ?? null,
    variableSchema: normalizeVariableSchemaList(item.variableSchema),
  };
}

function normalizeTemplateOptionVO(
  item: MessageTemplateOptionVO,
): MessageTemplateOptionVO {
  return {
    ...item,
    allowMentionAll: toBinaryFlag(item.allowMentionAll),
    channelId: toOptionalStringId(item.channelId),
    channelType: normalizeChannelType(item.channelType),
    contentType: normalizeContentType(item.contentType),
    id: toRequiredStringId(item.id),
    variableSchema: normalizeVariableSchemaList(item.variableSchema),
  };
}

function normalizeRecipientUserDTO(
  item: MessageRecipientUserDTO,
): MessageRecipientUserDTO {
  return {
    deptId: toOptionalStringId(item.deptId),
    deptName: item.deptName ?? null,
    nickname: item.nickname ?? null,
    userId: toRequiredStringId(item.userId),
    username: item.username ?? '',
  };
}

function normalizeLogVO(item: MessageLogVO): MessageLogVO {
  const id = toRequiredStringId(item.id);
  return {
    ...item,
    canResend: item.canResend ?? false,
    channelId: toOptionalStringId(item.channelId),
    channelTenantId: toOptionalStringId(item.channelTenantId),
    channelType: normalizeChannelType(item.channelType),
    durationMs: toSafeNumber(item.durationMs, 0),
    id,
    isTest: toBinaryFlag(item.isTest),
    receiverUserId: toOptionalStringId(item.receiverUserId),
    retryable: toBinaryFlag(item.retryable),
    retryCount: toSafeNumber(item.retryCount, 0),
    retryFromLogId: toOptionalStringId(item.retryFromLogId),
    retryResolved: toBinaryFlag(item.retryResolved),
    rootLogId: toRequiredStringId(item.rootLogId, id),
    status: normalizeLogStatus(item.status),
    templateId: toOptionalStringId(item.templateId),
    tenantId: toRequiredStringId(item.tenantId, '0'),
  };
}

function normalizeLogDetailVO(item: MessageLogDetailVO): MessageLogDetailVO {
  return {
    ...normalizeLogVO(item),
    renderedSnippet: item.renderedSnippet ?? null,
    updateTime: item.updateTime ?? '',
  };
}

/**
 * 分页查询当前租户可见消息渠道列表（零明文凭据出库）。
 *
 * @param params 分页与筛选参数
 * @returns 空安全渠道分页结果
 */
export async function getMessageChannelPageApi(
  params?: MessageChannelPageQuery,
): Promise<PageResult<MessageChannelVO>> {
  const page = await requestClient.get<PageResult<MessageChannelVO>>(
    `${ADMIN_MESSAGE_BASE}/channels/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeChannelVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 获取当前租户启用态消息渠道精简下拉选项。
 *
 * @param channelType 可选通道类型过滤
 * @returns 启用渠道选项列表
 */
export async function getMessageChannelOptionsApi(
  channelType?: MessageChannelType,
): Promise<MessageChannelOptionVO[]> {
  const list = await requestClient.get<MessageChannelOptionVO[]>(
    `${ADMIN_MESSAGE_BASE}/channels/options`,
    { params: channelType ? { channelType } : undefined },
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeChannelOptionVO(item))
    : [];
}

/**
 * 查询单个消息渠道详情（含公开配置与脱敏凭据状态摘要）。
 *
 * @param id 渠道主键
 * @returns 渠道详情视图
 */
export async function getMessageChannelDetailApi(
  id: string,
): Promise<MessageChannelDetailVO> {
  const detail = await requestClient.get<MessageChannelDetailVO>(
    `${ADMIN_MESSAGE_BASE}/channels/${encodeURIComponent(id.trim())}`,
  );
  return normalizeChannelDetailVO(detail);
}

/**
 * 新增消息渠道。
 *
 * @param data 新增渠道请求参数
 * @returns 创建后的渠道详情视图
 */
export async function createMessageChannelApi(
  data: MessageChannelCreateRequest,
): Promise<MessageChannelDetailVO> {
  const created = await requestClient.post<MessageChannelDetailVO>(
    `${ADMIN_MESSAGE_BASE}/channels`,
    data,
  );
  return normalizeChannelDetailVO(created);
}

/**
 * 编辑消息渠道（编码与通道类型不可修改，留空密钥保持不变）。
 *
 * @param id   渠道主键
 * @param data 编辑请求参数
 * @returns 更新后的渠道详情视图
 */
export async function updateMessageChannelApi(
  id: string,
  data: MessageChannelUpdateRequest,
): Promise<MessageChannelDetailVO> {
  const updated = await requestClient.put<MessageChannelDetailVO>(
    `${ADMIN_MESSAGE_BASE}/channels/${encodeURIComponent(id.trim())}`,
    data,
  );
  return normalizeChannelDetailVO(updated);
}

/**
 * 切换消息渠道启用/停用状态并触发后端缓存驱逐。
 *
 * @param id     渠道主键
 * @param status 目标状态（0 正常，1 停用）
 * @returns 更新后的渠道详情视图
 */
export async function updateMessageChannelStatusApi(
  id: string,
  status: MessageBinaryFlag,
): Promise<MessageChannelDetailVO> {
  const payload: MessageStatusUpdateRequest = { status };
  const updated = await requestClient.put<MessageChannelDetailVO>(
    `${ADMIN_MESSAGE_BASE}/channels/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
  return normalizeChannelDetailVO(updated);
}

/**
 * 删除指定消息渠道（被启用模板绑定时服务端阻断并返回 118005）。
 *
 * @param id 渠道主键
 */
export async function deleteMessageChannelApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_MESSAGE_BASE}/channels/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 执行消息渠道连通性探针或试发测试（记入 `is_test=1` 审计台账）。
 *
 * @param data 渠道测试请求载荷
 * @returns 即时连通性测试结果
 */
export async function testMessageChannelApi(
  data: MessageChannelTestRequest,
): Promise<MessageChannelTestResultVO> {
  const res = await requestClient.post<MessageChannelTestResultVO>(
    `${ADMIN_MESSAGE_BASE}/channels/test`,
    data,
  );
  return {
    durationMs: toSafeNumber(res?.durationMs, 0),
    errorCode: res?.errorCode ?? null,
    errorMessage: res?.errorMessage ?? null,
    logId: toRequiredStringId(res?.logId),
    providerMsgId: res?.providerMsgId ?? null,
    success: res?.success ?? false,
  };
}

/**
 * 分页查询当前租户消息模板列表。
 *
 * @param params 分页与筛选参数
 * @returns 空安全模板分页结果
 */
export async function getMessageTemplatePageApi(
  params?: MessageTemplatePageQuery,
): Promise<PageResult<MessageTemplateVO>> {
  const page = await requestClient.get<PageResult<MessageTemplateVO>>(
    `${ADMIN_MESSAGE_BASE}/templates/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeTemplateVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 获取当前租户启用态消息模板下拉选项（含变量 Schema）。
 *
 * @param channelType 可选通道类型过滤
 * @returns 启用模板选项列表
 */
export async function getMessageTemplateOptionsApi(
  channelType?: MessageChannelType,
): Promise<MessageTemplateOptionVO[]> {
  const list = await requestClient.get<MessageTemplateOptionVO[]>(
    `${ADMIN_MESSAGE_BASE}/templates/options`,
    { params: channelType ? { channelType } : undefined },
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeTemplateOptionVO(item))
    : [];
}

/**
 * 查询单个消息模板完整详情。
 *
 * @param id 模板主键
 * @returns 模板详情视图
 */
export async function getMessageTemplateDetailApi(
  id: string,
): Promise<MessageTemplateDetailVO> {
  const detail = await requestClient.get<MessageTemplateDetailVO>(
    `${ADMIN_MESSAGE_BASE}/templates/${encodeURIComponent(id.trim())}`,
  );
  return normalizeTemplateDetailVO(detail);
}

/**
 * 新增消息模板。
 *
 * @param data 新增模板请求参数
 * @returns 创建后的模板详情视图
 */
export async function createMessageTemplateApi(
  data: MessageTemplateCreateRequest,
): Promise<MessageTemplateDetailVO> {
  const created = await requestClient.post<MessageTemplateDetailVO>(
    `${ADMIN_MESSAGE_BASE}/templates`,
    data,
  );
  return normalizeTemplateDetailVO(created);
}

/**
 * 编辑消息模板（编码与通道类型不可变）。
 *
 * @param id   模板主键
 * @param data 编辑模板请求参数
 * @returns 更新后的模板详情视图
 */
export async function updateMessageTemplateApi(
  id: string,
  data: MessageTemplateUpdateRequest,
): Promise<MessageTemplateDetailVO> {
  const updated = await requestClient.put<MessageTemplateDetailVO>(
    `${ADMIN_MESSAGE_BASE}/templates/${encodeURIComponent(id.trim())}`,
    data,
  );
  return normalizeTemplateDetailVO(updated);
}

/**
 * 切换消息模板启用/停用状态。
 *
 * @param id     模板主键
 * @param status 目标状态（0 正常，1 停用）
 * @returns 更新后的模板详情视图
 */
export async function updateMessageTemplateStatusApi(
  id: string,
  status: MessageBinaryFlag,
): Promise<MessageTemplateDetailVO> {
  const payload: MessageStatusUpdateRequest = { status };
  const updated = await requestClient.put<MessageTemplateDetailVO>(
    `${ADMIN_MESSAGE_BASE}/templates/${encodeURIComponent(id.trim())}/status`,
    payload,
  );
  return normalizeTemplateDetailVO(updated);
}

/**
 * 删除消息模板（逻辑删除，不影响历史发送台账）。
 *
 * @param id 模板主键
 */
export async function deleteMessageTemplateApi(id: string): Promise<void> {
  await requestClient.delete<unknown>(
    `${ADMIN_MESSAGE_BASE}/templates/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 调用唯一后端权威防注入渲染预览接口。
 *
 * @param data 模板预览请求载荷
 * @returns 分通道安全渲染结果与未解析变量列表
 */
export async function previewMessageTemplateApi(
  data: MessageTemplatePreviewRequest,
): Promise<MessageTemplatePreviewVO> {
  const preview = await requestClient.post<MessageTemplatePreviewVO>(
    `${ADMIN_MESSAGE_BASE}/templates/preview`,
    data,
  );
  return {
    missingVariables: Array.isArray(preview?.missingVariables)
      ? preview.missingVariables
      : [],
    renderedCard: normalizeCardConfig(preview?.renderedCard),
    renderedContent: preview?.renderedContent ?? '',
    renderedSubject: preview?.renderedSubject ?? null,
  };
}

/**
 * 搜索当前租户启用态系统内部收件人选项（零手机号/邮箱暴露，单次上限 50 条）。
 *
 * @param params 查询关键词与上限
 * @returns 非敏感内部用户选项列表
 */
export async function getMessageRecipientUsersApi(
  params: { keyword?: string; limit?: number } = {},
): Promise<MessageRecipientUserDTO[]> {
  const trimmedKeyword = params.keyword?.trim();
  const limit = Math.min(50, Math.max(1, params.limit ?? 20));
  const list = await requestClient.get<MessageRecipientUserDTO[]>(
    `${ADMIN_MESSAGE_BASE}/recipient-users`,
    {
      params: {
        ...(trimmedKeyword ? { keyword: trimmedKeyword } : {}),
        limit,
      },
    },
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeRecipientUserDTO(item))
    : [];
}

/**
 * 发起管理台手动发信或试发请求。
 *
 * @param data 手动发信参数
 * @returns 批次脱敏投递汇总结果
 */
export async function sendMessageApi(
  data: MessageSendRequest,
): Promise<MessageSendResultVO> {
  const result = await requestClient.post<MessageSendResultVO>(
    `${ADMIN_MESSAGE_BASE}/send`,
    data,
  );
  return {
    batchId: result?.batchId ?? '',
    failedCount: toSafeNumber(result?.failedCount, 0),
    items: Array.isArray(result?.items)
      ? result.items.map((item) => ({
          errorCode: item.errorCode ?? null,
          errorMessage: item.errorMessage ?? null,
          logId: toOptionalStringId(item.logId),
          receiverMasked: item.receiverMasked ?? '',
          success: item.success ?? false,
        }))
      : [],
    status: normalizeSendStatus(result?.status),
    successCount: toSafeNumber(result?.successCount, 0),
    totalCount: toSafeNumber(result?.totalCount, 0),
  };
}

/**
 * 分页查询当前租户消息发送台账列表（绝对零密文出库）。
 *
 * @param params 分页与多维筛选参数
 * @returns 空安全发送台账分页结果
 */
export async function getMessageLogPageApi(
  params?: MessageLogPageQuery,
): Promise<PageResult<MessageLogVO>> {
  const page = await requestClient.get<PageResult<MessageLogVO>>(
    `${ADMIN_MESSAGE_BASE}/logs/page`,
    { params },
  );
  const rows = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeLogVO(item))
    : [];
  return createPageResult(rows, toSafeNumber(page?.total, rows.length), {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 查询单条消息发送台账详情。
 *
 * @param id 台账主键
 * @returns 台账详情视图
 */
export async function getMessageLogDetailApi(
  id: string,
): Promise<MessageLogDetailVO> {
  const detail = await requestClient.get<MessageLogDetailVO>(
    `${ADMIN_MESSAGE_BASE}/logs/${encodeURIComponent(id.trim())}`,
  );
  return normalizeLogDetailVO(detail);
}

/**
 * 对可重发的正式失败台账触发不可变人工重发（基于根行 CAS 并发保护）。
 *
 * @param id 待重发失败台账主键
 * @returns 新生成的不可变重发子台账详情
 */
export async function resendMessageLogApi(
  id: string,
): Promise<MessageLogDetailVO> {
  const created = await requestClient.post<MessageLogDetailVO>(
    `${ADMIN_MESSAGE_BASE}/logs/${encodeURIComponent(id.trim())}/resend`,
  );
  return normalizeLogDetailVO(created);
}
