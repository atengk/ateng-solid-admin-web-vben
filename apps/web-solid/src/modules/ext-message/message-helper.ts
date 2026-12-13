import type { Dayjs } from 'dayjs';

import type {
  MessageBinaryFlag,
  MessageCardBtnOrientation,
  MessageCardButtonType,
  MessageCardConfig,
  MessageCardHeaderColor,
  MessageChannelPageQuery,
  MessageChannelSecretStatusVO,
  MessageChannelType,
  MessageChannelVO,
  MessageContentType,
  MessageEmailAuthMode,
  MessageLogPageQuery,
  MessageLogStatus,
  MessageSendStatus,
  MessageTemplatePageQuery,
  MessageVariableSchema,
} from './api/message';

import { message } from 'antdv-next';
import dayjs from 'dayjs';

import { DEFAULT_TENANT_ID } from '#/api';

/**
 * VBen 多通道消息中心权限码、通道×体裁合法约束矩阵、扁平变量校验汇总与脱敏展示辅助函数。
 *
 * @author Ateng
 * @since 2026-12-13
 */

export { MESSAGE_PERMS } from './api/message';

export const CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const VARIABLE_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const MAX_SEND_RECEIVER_COUNT = 100;
export const MAX_RESEND_ATTEMPTS = 3;

export interface SelectOption<T> {
  hint?: string;
  label: string;
  value: T;
}

export type AntTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

export interface TagVisualMeta {
  color: AntTagColor;
  label: string;
}

export interface TimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
}

export interface TemplatePlaceholderValidation {
  dottedPaths: string[];
  invalidTokens: string[];
  quietNotations: string[];
  undeclaredVariables: string[];
  usedVariables: string[];
  valid: boolean;
}

export interface TemplateDraftValidationInput {
  cardConfig?: MessageCardConfig | null;
  contentTemplate: string;
  contentType: MessageContentType;
  declaredKeys: readonly string[];
  titleTemplate?: null | string;
}

export const CHANNEL_TYPE_OPTIONS: readonly SelectOption<MessageChannelType>[] =
  [
    { label: '企业微信机器人', value: 'WECOM' },
    { label: '钉钉机器人', value: 'DINGTALK' },
    { label: '飞书机器人', value: 'FEISHU' },
    { label: '云短信', value: 'SMS' },
    { label: '电子邮件', value: 'EMAIL' },
  ];

export const CONTENT_TYPE_OPTIONS: readonly SelectOption<MessageContentType>[] =
  [
    { label: '纯文本', value: 'TEXT' },
    { label: 'Markdown', value: 'MARKDOWN' },
    { label: '交互卡片', value: 'CARD' },
    { label: 'HTML 富文本', value: 'HTML' },
  ];

export const CHANNEL_CONTENT_TYPE_MAP: Readonly<
  Record<MessageChannelType, readonly MessageContentType[]>
> = {
  DINGTALK: ['TEXT', 'MARKDOWN', 'CARD'],
  EMAIL: ['TEXT', 'HTML'],
  FEISHU: ['TEXT', 'MARKDOWN', 'CARD'],
  SMS: ['TEXT'],
  WECOM: ['TEXT', 'MARKDOWN', 'CARD'],
};

/** 允许配置的 15 家非 Mock 云短信厂商列表（严格对齐后端 MessageChannelCodec.ALLOWED_SMS_SUPPLIERS） */
export const SMS_SUPPLIER_OPTIONS: readonly SelectOption<string>[] = [
  { label: '阿里云短信 (ALIYUN)', value: 'ALIYUN' },
  { label: '腾讯云短信 (TENCENT)', value: 'TENCENT' },
  { label: '华为云短信 (HUAWEI)', value: 'HUAWEI' },
  { label: '云片网 (YUNPIAN)', value: 'YUNPIAN' },
  { label: '天翼云 (CTYUN)', value: 'CTYUN' },
  { label: '百度云 (BAIDU)', value: 'BAIDU' },
  { label: '京东云 (JDCLOUD)', value: 'JDCLOUD' },
  { label: '七牛云 (QINIU)', value: 'QINIU' },
  { label: '网易云信 (NETEASE)', value: 'NETEASE' },
  { label: '容联云通讯 (CLOOPEN)', value: 'CLOOPEN' },
  { label: '创蓝 253 (CHUANGLAN)', value: 'CHUANGLAN' },
  { label: '中国移动 MAS (MAS)', value: 'MAS' },
  { label: '合一短信 (UNISMS)', value: 'UNISMS' },
  { label: '助通科技 (ZHUTONG)', value: 'ZHUTONG' },
  { label: '自定义驱动 (CUSTOM)', value: 'CUSTOM' },
];

export const EMAIL_AUTH_MODE_OPTIONS: readonly SelectOption<MessageEmailAuthMode>[] =
  [
    { label: '自动协商 (AUTO)', value: 'AUTO' },
    { label: '账号口令/授权码 (PASSWORD)', value: 'PASSWORD' },
    { label: 'OAuth2 令牌 (XOAUTH2)', value: 'XOAUTH2' },
    { label: '无认证内网中继 (NONE)', value: 'NONE' },
  ];

export const CARD_HEADER_COLOR_OPTIONS: readonly SelectOption<MessageCardHeaderColor>[] =
  [
    { label: '钴蓝 (BLUE)', value: 'BLUE' },
    { label: '翠绿 (GREEN)', value: 'GREEN' },
    { label: '警示红 (RED)', value: 'RED' },
    { label: '橙色 (ORANGE)', value: 'ORANGE' },
    { label: '中性灰 (GREY)', value: 'GREY' },
    { label: '紫罗兰 (PURPLE)', value: 'PURPLE' },
    { label: '胭脂红 (CARMINE)', value: 'CARMINE' },
    { label: '青绿 (TURQUOISE)', value: 'TURQUOISE' },
    { label: '明黄 (YELLOW)', value: 'YELLOW' },
    { label: '天蓝 (WATHET)', value: 'WATHET' },
  ];

export const CARD_BTN_ORIENTATION_OPTIONS: readonly SelectOption<MessageCardBtnOrientation>[] =
  [
    { label: '竖向排列 (VERTICAL)', value: 'VERTICAL' },
    { label: '横向排列 (HORIZONTAL)', value: 'HORIZONTAL' },
  ];

export const CARD_BTN_TYPE_OPTIONS: readonly SelectOption<MessageCardButtonType>[] =
  [
    { label: '默认按钮 (DEFAULT)', value: 'DEFAULT' },
    { label: '主要按钮 (PRIMARY)', value: 'PRIMARY' },
    { label: '警示按钮 (DANGER)', value: 'DANGER' },
  ];

export const ENABLE_STATUS_OPTIONS: readonly SelectOption<MessageBinaryFlag>[] =
  [
    { label: '正常', value: 0 },
    { label: '停用', value: 1 },
  ];

export const LOG_STATUS_OPTIONS: readonly SelectOption<MessageLogStatus>[] = [
  { label: '发送成功', value: 'SUCCESS' },
  { label: '发送失败', value: 'FAILED' },
];

export const LOG_IS_TEST_OPTIONS: readonly SelectOption<MessageBinaryFlag>[] = [
  { label: '正式发送', value: 0 },
  { label: '试发/测试', value: 1 },
];

const QUIET_DOLLAR_BANG_PATTERN = /\$!\{[^}]*\}/g;
const ANY_DOLLAR_BRACE_PATTERN = /\$\{([^}]*)\}/g;

/**
 * 构建发送台账时间范围快捷预设。
 */
export function buildMessageTimePresets(): TimePresetItem[] {
  return [
    {
      label: '最近 1 小时',
      value: () => [dayjs().subtract(1, 'hour'), dayjs()],
    },
    {
      label: '今天',
      value: () => [dayjs().startOf('day'), dayjs()],
    },
    {
      label: '最近 7 天',
      value: () => [dayjs().subtract(6, 'day').startOf('day'), dayjs()],
    },
  ];
}

/**
 * 判断通道类型是否为群机器人。
 */
export function isRobotChannelType(
  channelType?: MessageChannelType | null,
): boolean {
  return (
    channelType === 'WECOM' ||
    channelType === 'DINGTALK' ||
    channelType === 'FEISHU'
  );
}

/**
 * 判断通道类型是否支持平台共享兜底（仅 SMS / EMAIL）。
 */
export function supportsPlatformShared(
  channelType?: MessageChannelType | null,
): boolean {
  return channelType === 'SMS' || channelType === 'EMAIL';
}

/**
 * 判断当前上下文租户是否为平台默认主租户（0）。
 */
export function isPlatformTenant(activeTenantId?: null | string): boolean {
  return (activeTenantId ?? '').trim() === DEFAULT_TENANT_ID;
}

/**
 * 判断是否允许操作 platformShared 开关（仅平台主租户 + SMS/EMAIL）。
 */
export function canTogglePlatformShared(
  activeTenantId?: null | string,
  channelType?: MessageChannelType | null,
): boolean {
  return (
    isPlatformTenant(activeTenantId) && supportsPlatformShared(channelType)
  );
}

/**
 * 获取指定通道允许的正文体裁列表。
 */
export function getAllowedContentTypes(
  channelType?: MessageChannelType | null,
): readonly MessageContentType[] {
  if (
    channelType === 'WECOM' ||
    channelType === 'DINGTALK' ||
    channelType === 'FEISHU' ||
    channelType === 'SMS' ||
    channelType === 'EMAIL'
  ) {
    return CHANNEL_CONTENT_TYPE_MAP[channelType];
  }
  return ['TEXT'];
}

/**
 * 判断通道与正文体裁组合是否合法。
 */
export function isContentTypeAllowed(
  channelType?: MessageChannelType | null,
  contentType?: MessageContentType | null,
): boolean {
  if (!contentType) {
    return false;
  }
  return getAllowedContentTypes(channelType).includes(contentType);
}

/**
 * 校验编码是否符合消息中心规范。
 */
export function isValidCode(code?: null | string): boolean {
  return typeof code === 'string' && CODE_PATTERN.test(code.trim());
}

/**
 * 校验变量键名是否符合扁平标识符规范。
 */
export function isValidVariableKey(key?: null | string): boolean {
  return typeof key === 'string' && VARIABLE_KEY_PATTERN.test(key.trim());
}

/**
 * 校验交互卡片或媒体 URL 模板是否以 http:// 或 https:// 开头。
 */
export function isValidTemplateUrlPattern(rawUrl: string): boolean {
  const normalized = rawUrl
    .replaceAll(/\$\{[^}]*\}/g, 'placeholder')
    .trim()
    .toLowerCase();
  return normalized.startsWith('https://') || normalized.startsWith('http://');
}

/**
 * 提取文本中合法的扁平 `${var}` 变量名列表（去重并保持首次出现顺序）。
 */
export function extractTemplateVariables(content: string): string[] {
  if (!content) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  ANY_DOLLAR_BRACE_PATTERN.lastIndex = 0;
  let match: null | RegExpExecArray;
  while ((match = ANY_DOLLAR_BRACE_PATTERN.exec(content)) !== null) {
    const startIndex = match.index;
    if (startIndex > 0 && content[startIndex - 1] === '!') {
      continue;
    }
    const inner = (match[1] ?? '').trim();
    if (inner && VARIABLE_KEY_PATTERN.test(inner) && !seen.has(inner)) {
      seen.add(inner);
      result.push(inner);
    }
  }
  return result;
}

/**
 * 对单段或拼接后的模板文本执行扁平 `${var}` 占位符安全扫描：
 * 阻断 `.` 嵌套点号路径、`$!{...}` 裸语法、非法占位符语法及未在声明表定义的变量。
 */
export function validateTemplatePlaceholders(
  content: string,
  declaredKeys: readonly string[],
): TemplatePlaceholderValidation {
  const source = content ?? '';
  const declaredSet = new Set(
    declaredKeys.map((key) => key.trim()).filter(Boolean),
  );

  const quietNotations: string[] = [];
  const dottedPaths: string[] = [];
  const invalidTokens: string[] = [];
  const undeclaredVariables: string[] = [];
  const usedVariables: string[] = [];

  const seenQuiet = new Set<string>();
  const seenDotted = new Set<string>();
  const seenInvalid = new Set<string>();
  const seenUndeclared = new Set<string>();
  const seenUsed = new Set<string>();

  const bangMatches = source.match(QUIET_DOLLAR_BANG_PATTERN) ?? [];
  for (const token of bangMatches) {
    if (!seenQuiet.has(token)) {
      seenQuiet.add(token);
      quietNotations.push(token);
    }
  }

  ANY_DOLLAR_BRACE_PATTERN.lastIndex = 0;
  let match: null | RegExpExecArray;
  while ((match = ANY_DOLLAR_BRACE_PATTERN.exec(source)) !== null) {
    const startIndex = match.index;
    // Skip $!{...} body already recorded in quietNotations
    if (startIndex > 0 && source[startIndex - 1] === '!') {
      continue;
    }
    const rawToken = match[0];
    const inner = (match[1] ?? '').trim();
    if (!inner) {
      if (!seenInvalid.has(rawToken)) {
        seenInvalid.add(rawToken);
        invalidTokens.push(rawToken);
      }
      continue;
    }
    if (inner.includes('.')) {
      if (!seenDotted.has(rawToken)) {
        seenDotted.add(rawToken);
        dottedPaths.push(rawToken);
      }
      continue;
    }
    if (!VARIABLE_KEY_PATTERN.test(inner)) {
      if (!seenInvalid.has(rawToken)) {
        seenInvalid.add(rawToken);
        invalidTokens.push(rawToken);
      }
      continue;
    }
    if (!seenUsed.has(inner)) {
      seenUsed.add(inner);
      usedVariables.push(inner);
    }
    if (!declaredSet.has(inner) && !seenUndeclared.has(inner)) {
      seenUndeclared.add(inner);
      undeclaredVariables.push(inner);
    }
  }

  return {
    dottedPaths,
    invalidTokens,
    quietNotations,
    undeclaredVariables,
    usedVariables,
    valid:
      dottedPaths.length === 0 &&
      invalidTokens.length === 0 &&
      quietNotations.length === 0 &&
      undeclaredVariables.length === 0,
  };
}

/**
 * 聚合扫描标题、正文与交互卡片扩展字段的全部占位符。
 */
export function validateTemplateDraftVariables(
  input: TemplateDraftValidationInput,
): TemplatePlaceholderValidation {
  const segments: string[] = [];
  if (input.titleTemplate?.trim()) {
    segments.push(input.titleTemplate);
  }
  segments.push(input.contentTemplate ?? '');
  if (input.contentType === 'CARD' && input.cardConfig) {
    if (input.cardConfig.singleActionText) {
      segments.push(input.cardConfig.singleActionText);
    }
    if (input.cardConfig.singleActionUrl) {
      segments.push(input.cardConfig.singleActionUrl);
    }
    if (input.cardConfig.mainImageUrl) {
      segments.push(input.cardConfig.mainImageUrl);
    }
    for (const btn of input.cardConfig.buttons ?? []) {
      if (btn.text) {
        segments.push(btn.text);
      }
      if (btn.url) {
        segments.push(btn.url);
      }
    }
  }
  return validateTemplatePlaceholders(segments.join('\n'), input.declaredKeys);
}

/**
 * 解析逗号、分号或换行分隔的显式接收目标为去重保序数组。
 */
export function parseExplicitReceivers(rawText: string): string[] {
  if (!rawText || !rawText.trim()) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of rawText.split(/[\r\n,;，；]+/)) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

/**
 * 基于变量声明表生成调试预览初始变量映射（优先 exampleValue > defaultValue）。
 */
export function buildDefaultPreviewVariables(
  schema: readonly MessageVariableSchema[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of schema) {
    const key = item.key?.trim();
    if (!key || !VARIABLE_KEY_PATTERN.test(key)) {
      continue;
    }
    const candidate =
      item.exampleValue?.trim() || item.defaultValue?.trim() || '';
    if (candidate) {
      result[key] = candidate;
    }
  }
  return result;
}

/**
 * 构建渠道公开非敏感摘要（用于表格快速识别配置主体）。
 */
export function buildChannelPublicConfigSummary(row: MessageChannelVO): string {
  const pub = row.publicConfig ?? {};
  if (row.channelType === 'SMS') {
    const supplier = pub.supplier?.trim() || row.providerCode?.trim() || 'SMS';
    const sign = pub.signName?.trim() ? ` · 【${pub.signName.trim()}】` : '';
    return `${supplier}${sign}`;
  }
  if (row.channelType === 'EMAIL') {
    const host = pub.host?.trim() || '--';
    const port = pub.port ? `:${pub.port}` : '';
    return `${host}${port}`;
  }
  const rate = pub.permitsPerMinute
    ? `${pub.permitsPerMinute} 次/分`
    : '默认限流';
  const maskedUrl = row.secretStatus?.webhookUrlMasked?.trim();
  return maskedUrl ? `${maskedUrl} (${rate})` : rate;
}

/**
 * 生成渠道敏感凭据脱敏状态摘要标签集合（绝不含任何明文密钥）。
 */
export function summarizeChannelSecretStatus(
  channelType: MessageChannelType,
  secretStatus?: MessageChannelSecretStatusVO | null,
): string[] {
  if (!secretStatus) {
    return ['未配置凭据'];
  }
  const items: string[] = [];
  if (isRobotChannelType(channelType)) {
    items.push(
      secretStatus.webhookUrlConfigured ? 'Webhook: 已配置' : 'Webhook: 未配置',
    );
    if (channelType !== 'WECOM') {
      items.push(
        secretStatus.webhookSecretConfigured
          ? '加签密钥: 已配置'
          : '加签密钥: 未配置',
      );
    }
    return items;
  }
  if (channelType === 'SMS') {
    items.push(
      secretStatus.accessKeySecretConfigured
        ? 'AccessKeySecret: 已配置'
        : 'AccessKeySecret: 未配置',
    );
    return items;
  }
  items.push(
    secretStatus.passwordConfigured ? 'SMTP 口令: 已配置' : 'SMTP 口令: 未配置',
  );
  if (secretStatus.accessTokenConfigured) {
    items.push('XOAUTH2 令牌: 已配置');
  }
  return items;
}

/**
 * 归一化渠道列表检索参数。
 */
export function normalizeChannelSearchQuery(
  raw: Record<string, unknown>,
): Omit<MessageChannelPageQuery, 'current' | 'size' | 'sorts'> {
  const channelName =
    typeof raw.channelName === 'string' && raw.channelName.trim()
      ? raw.channelName.trim()
      : undefined;
  const channelCode =
    typeof raw.channelCode === 'string' && raw.channelCode.trim()
      ? raw.channelCode.trim()
      : undefined;
  const channelType =
    typeof raw.channelType === 'string' && raw.channelType.trim()
      ? (raw.channelType.trim() as MessageChannelType)
      : undefined;
  const status = raw.status === 0 || raw.status === 1 ? raw.status : undefined;
  return {
    channelCode,
    channelName,
    channelType,
    status,
  };
}

/**
 * 归一化模板列表检索参数。
 */
export function normalizeTemplateSearchQuery(
  raw: Record<string, unknown>,
): Omit<MessageTemplatePageQuery, 'current' | 'size' | 'sorts'> {
  const templateName =
    typeof raw.templateName === 'string' && raw.templateName.trim()
      ? raw.templateName.trim()
      : undefined;
  const templateCode =
    typeof raw.templateCode === 'string' && raw.templateCode.trim()
      ? raw.templateCode.trim()
      : undefined;
  const channelType =
    typeof raw.channelType === 'string' && raw.channelType.trim()
      ? (raw.channelType.trim() as MessageChannelType)
      : undefined;
  const status = raw.status === 0 || raw.status === 1 ? raw.status : undefined;
  return {
    channelType,
    status,
    templateCode,
    templateName,
  };
}

/**
 * 归一化发送台账列表检索参数，拆分时间范围区间并清理空白字符串。
 */
export function normalizeLogSearchQuery(
  raw: Record<string, unknown>,
): Omit<MessageLogPageQuery, 'current' | 'size' | 'sorts'> {
  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (Array.isArray(raw.timeRange) && raw.timeRange.length >= 2) {
    const start = String(raw.timeRange[0] ?? '').trim();
    const end = String(raw.timeRange[1] ?? '').trim();
    beginTime = start || undefined;
    endTime = end || undefined;
  }
  const batchId =
    typeof raw.batchId === 'string' && raw.batchId.trim()
      ? raw.batchId.trim()
      : undefined;
  const channelType =
    typeof raw.channelType === 'string' && raw.channelType.trim()
      ? (raw.channelType.trim() as MessageChannelType)
      : undefined;
  const templateCode =
    typeof raw.templateCode === 'string' && raw.templateCode.trim()
      ? raw.templateCode.trim()
      : undefined;
  const status =
    raw.status === 'FAILED' || raw.status === 'SUCCESS'
      ? raw.status
      : undefined;
  const isTest = raw.isTest === 0 || raw.isTest === 1 ? raw.isTest : undefined;
  return {
    batchId,
    beginTime,
    channelType,
    endTime,
    isTest,
    status,
    templateCode,
  };
}

/** 解析通道类型展示标签与颜色 */
export function resolveChannelTypeMeta(
  channelType?: MessageChannelType | null,
): TagVisualMeta {
  switch (channelType) {
    case 'DINGTALK': {
      return { color: 'processing', label: '钉钉机器人' };
    }
    case 'EMAIL': {
      return { color: 'default', label: '电子邮件' };
    }
    case 'FEISHU': {
      return { color: 'success', label: '飞书机器人' };
    }
    case 'SMS': {
      return { color: 'warning', label: '云短信' };
    }
    case 'WECOM': {
      return { color: 'processing', label: '企业微信' };
    }
    default: {
      const fallback: unknown = channelType;
      return {
        color: 'default',
        label: typeof fallback === 'string' && fallback ? fallback : '未知通道',
      };
    }
  }
}

/** 解析正文体裁展示标签与颜色 */
export function resolveContentTypeMeta(
  contentType?: MessageContentType | null,
): TagVisualMeta {
  switch (contentType) {
    case 'CARD': {
      return { color: 'warning', label: '交互卡片' };
    }
    case 'HTML': {
      return { color: 'success', label: 'HTML 邮件' };
    }
    case 'MARKDOWN': {
      return { color: 'processing', label: 'Markdown' };
    }
    case 'TEXT': {
      return { color: 'default', label: '纯文本' };
    }
    default: {
      const fallback: unknown = contentType;
      return {
        color: 'default',
        label: typeof fallback === 'string' && fallback ? fallback : '未知',
      };
    }
  }
}

/** 解析启用/停用状态展示标签与颜色 */
export function resolveEnableStatusMeta(
  status?: MessageBinaryFlag | null,
): TagVisualMeta {
  return status === 1
    ? { color: 'default', label: '停用' }
    : { color: 'success', label: '正常' };
}

/** 解析单条台账投递状态展示标签与颜色 */
export function resolveLogStatusMeta(
  status?: MessageLogStatus | null,
): TagVisualMeta {
  return status === 'SUCCESS'
    ? { color: 'success', label: '发送成功' }
    : { color: 'error', label: '发送失败' };
}

/** 解析批次汇总发送状态展示标签与颜色 */
export function resolveSendStatusMeta(
  status?: MessageSendStatus | null,
): TagVisualMeta {
  switch (status) {
    case 'PARTIAL_SUCCESS': {
      return { color: 'warning', label: '部分成功' };
    }
    case 'SKIPPED': {
      return { color: 'default', label: '已跳过' };
    }
    case 'SUCCESS': {
      return { color: 'success', label: '全部成功' };
    }
    default: {
      return { color: 'error', label: '发送失败' };
    }
  }
}

/** 格式化收件目标类型中文描述 */
export function resolveReceiverTypeLabel(receiverType?: null | string): string {
  switch (receiverType) {
    case 'EMAIL': {
      return '电子邮箱';
    }
    case 'PHONE': {
      return '手机号';
    }
    case 'ROBOT': {
      return '群机器人';
    }
    case 'USER_ID': {
      return '系统用户';
    }
    default: {
      return receiverType || '--';
    }
  }
}

/** 格式化毫秒耗时 */
export function formatDurationMs(durationMs?: null | number): string {
  if (
    typeof durationMs !== 'number' ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return '--';
  }
  if (durationMs < 1000) {
    return `${Math.round(durationMs)} ms`;
  }
  return `${(durationMs / 1000).toFixed(2)} s`;
}

/** 安全复制纯文本到剪贴板并弹出一致反馈提示 */
export async function copyPlainText(
  text: string,
  successMessage: string,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(trimmed);
      message.success(successMessage);
      return true;
    }
    message.warning('当前浏览器环境不支持自动复制，请手动选择复制');
    return false;
  } catch {
    message.warning('剪贴板写入被拒绝，请手动选择复制');
    return false;
  }
}
