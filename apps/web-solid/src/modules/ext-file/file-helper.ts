import type { Dayjs } from 'dayjs';

import type {
  ExtFileQuery,
  ExtFileVO,
  FileAccessLevel,
  FileAccessUrlVO,
  FileBizScope,
  FileCategory,
  FileSharePageQuery,
  FileShareStatus,
  FileShareVO,
} from './api/file';

import { message } from 'antdv-next';
import dayjs from 'dayjs';

import { AdminApiError, resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

/**
 * VBen 文件管理扩展模块共享纯函数与展示格式化工具。
 *
 * @author Ateng
 * @since 2026-12-04
 */

/** 文件管理扩展权限编码常量（与后端 sys_menu 51001~51005 对齐） */
export const FILE_PERMS = {
  DELETE: 'ext:file:delete',
  DOWNLOAD: 'ext:file:download',
  LIST: 'ext:file:list',
  SHARE_MANAGE: 'ext:file:share:manage',
  UPLOAD: 'ext:file:upload',
} as const;

/** 单次批量删除最大允许勾选数量 */
export const MAX_BATCH_DELETE_COUNT = 50;

/** 外链分享有效期与下载上限约束 */
export const FILE_SHARE_DEFAULT_EXPIRE_DAYS = 7;
export const FILE_SHARE_MAX_EXPIRE_DAYS = 30;
export const FILE_SHARE_MAX_DOWNLOADS_CAP = 10_000;
export const FILE_SHARE_EXPIRE_PRESET_DAYS = [1, 3, 7, 15, 30] as const;

/** 文件来源空间域选项 */
export const FILE_BIZ_SCOPE_OPTIONS: readonly {
  label: string;
  value: FileBizScope;
}[] = [
  { label: '后台台账', value: 'LEDGER' },
  { label: '个人快传', value: 'PERSONAL_DROP' },
];

/** 外链分享状态选项 */
export const FILE_SHARE_STATUS_OPTIONS: readonly {
  label: string;
  value: FileShareStatus;
}[] = [
  { label: '生效中', value: 'ACTIVE' },
  { label: '已撤销', value: 'REVOKED' },
];

/** 外链分享与空间域业务错误码提示映射（110010 ~ 110016） */
export const FILE_RESULT_CODE_MESSAGES: Readonly<Record<number, string>> = {
  110_010: '外链分享不存在或已失效',
  110_011: '外链分享已过期或已撤销',
  110_012: '外链分享已达到最大下载次数上限',
  110_013: '提取码不正确',
  110_014: '提取码连续错误次数过多，请稍后再试',
  110_015: '外链分享参数配置不合法，请检查有效期、提取码或下载上限',
  110_016: '个人空间仅允许操作本人上传的个人快传文件',
};

const EXTRACT_CODE_REGEX = /^[a-z0-9]{4,8}$/i;
const EXTRACT_CODE_ALPHABET =
  '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** 纯文本在线预览允许的最大字节体积（2MB） */
export const TEXT_PREVIEW_MAX_BYTES = 2 * 1024 * 1024;

export const IMAGE_PREVIEW_EXTENSIONS = new Set([
  'bmp',
  'gif',
  'jpeg',
  'jpg',
  'png',
  'webp',
]);

export const TEXT_PREVIEW_EXTENSIONS = new Set(['csv', 'json', 'md', 'txt']);

export type FilePreviewKind = 'image' | 'pdf' | 'text' | 'unsupported';

export interface FileTimePresetItem {
  label: string;
  value: () => [Dayjs, Dayjs];
}

function formatRangeBoundary(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { format?: (fmt: string) => string }).format === 'function'
  ) {
    return (value as { format: (fmt: string) => string }).format(
      'YYYY-MM-DD HH:mm:ss',
    );
  }
  return undefined;
}

function readTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

/**
 * 构造上传时间区间检索快捷预设项。
 */
export function buildFileTimePresets(): FileTimePresetItem[] {
  const createRange = (daysBack: number): [Dayjs, Dayjs] => [
    dayjs().subtract(daysBack, 'day').startOf('day'),
    dayjs().endOf('day'),
  ];

  return [
    { label: '今天', value: () => createRange(0) },
    { label: '最近 7 天', value: () => createRange(6) },
    { label: '最近 30 天', value: () => createRange(29) },
  ];
}

/**
 * 归一化文件检索表单参数（拆解 `uploadTimeRange` 为 `beginTime` / `endTime`）。
 */
export function normalizeFileSearchQuery(
  formValues: Record<string, unknown>,
): Omit<ExtFileQuery, 'current' | 'size' | 'sorts'> {
  const rawRange = formValues.uploadTimeRange;
  let beginTime: string | undefined;
  let endTime: string | undefined;
  if (Array.isArray(rawRange) && rawRange.length === 2) {
    beginTime = formatRangeBoundary(rawRange[0]);
    endTime = formatRangeBoundary(rawRange[1]);
  }

  return {
    accessLevel: readTrimmedString(formValues.accessLevel) as
      | FileAccessLevel
      | undefined,
    beginTime,
    bizScope: readTrimmedString(formValues.bizScope) as
      | FileBizScope
      | undefined,
    bizType: readTrimmedString(formValues.bizType),
    endTime,
    fileCategory: readTrimmedString(formValues.fileCategory) as
      | FileCategory
      | undefined,
    originalName: readTrimmedString(formValues.originalName),
    uploadUserName: readTrimmedString(formValues.uploadUserName),
  };
}

/**
 * 归一化外链分享管理检索表单参数。
 */
export function normalizeFileShareSearchQuery(
  formValues: Record<string, unknown>,
): Omit<FileSharePageQuery, 'current' | 'size' | 'sorts'> {
  return {
    originalName: readTrimmedString(formValues.originalName),
    shareCode: readTrimmedString(formValues.shareCode),
    status: readTrimmedString(formValues.status) as FileShareStatus | undefined,
  };
}

/**
 * 解析文件业务空间域展示标签与 Tag 颜色。
 */
export function resolveBizScopeMeta(bizScope?: null | string): {
  color: 'default' | 'warning';
  label: string;
} {
  if (bizScope?.trim().toUpperCase() === 'PERSONAL_DROP') {
    return { color: 'warning', label: '个人快传' };
  }
  return { color: 'default', label: '后台台账' };
}

/**
 * 解析受控外链分享综合状态（区分已撤销、源文件已删、已过期、次数耗尽与生效中）。
 */
export function resolveShareDisplayStatus(
  share: Pick<
    FileShareVO,
    'downloadCount' | 'expireTime' | 'fileDeleted' | 'maxDownloads' | 'status'
  >,
  nowMs = Date.now(),
): {
  code: 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED' | 'FILE_DELETED' | 'REVOKED';
  color: 'default' | 'error' | 'success' | 'warning';
  label: string;
  revocable: boolean;
} {
  if (share.status === 'REVOKED') {
    return {
      code: 'REVOKED',
      color: 'default',
      label: '已撤销',
      revocable: false,
    };
  }
  if (share.fileDeleted) {
    return {
      code: 'FILE_DELETED',
      color: 'error',
      label: '源文件已删',
      revocable: true,
    };
  }
  if (share.expireTime) {
    const parsed = Date.parse(share.expireTime.replace(' ', 'T'));
    if (Number.isFinite(parsed) && parsed <= nowMs) {
      return {
        code: 'EXPIRED',
        color: 'warning',
        label: '已过期',
        revocable: true,
      };
    }
  }
  if (
    share.maxDownloads !== null &&
    share.maxDownloads !== undefined &&
    share.downloadCount >= share.maxDownloads
  ) {
    return {
      code: 'EXHAUSTED',
      color: 'warning',
      label: '次数耗尽',
      revocable: true,
    };
  }
  return { code: 'ACTIVE', color: 'success', label: '生效中', revocable: true };
}

/**
 * 校验可选外链提取码格式（空串允许，非空须为 4~8 位字母或数字）。
 */
export function validateShareExtractCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (!EXTRACT_CODE_REGEX.test(trimmed)) {
    return '提取码仅支持 4 ~ 8 位字母或数字组合';
  }
  return '';
}

/**
 * 生成易读随机外链提取码（默认 4 位）。
 */
export function generateRandomExtractCode(length = 4): string {
  const safeLen = Math.min(8, Math.max(4, Math.trunc(length)));
  const chars: string[] = [];
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint32Array(safeLen);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < safeLen; i += 1) {
      const idx = (bytes[i] ?? 0) % EXTRACT_CODE_ALPHABET.length;
      chars.push(EXTRACT_CODE_ALPHABET.charAt(idx));
    }
    return chars.join('');
  }
  for (let i = 0; i < safeLen; i += 1) {
    const idx = Math.floor(Math.random() * EXTRACT_CODE_ALPHABET.length);
    chars.push(EXTRACT_CODE_ALPHABET.charAt(idx));
  }
  return chars.join('');
}

/**
 * 拼装受控外链公开提取地址（对齐后端 /public/ext/file/share/{shareCode}）。
 */
export function buildPublicFileShareUrl(shareCode: string): string {
  const cleanCode = shareCode.trim();
  if (!cleanCode) {
    return '';
  }
  const encodedPath = `/public/ext/file/share/${encodeURIComponent(cleanCode)}`;
  const rawBase = String(import.meta.env.VITE_GLOB_API_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  if (/^https?:\/\//i.test(rawBase)) {
    return `${rawBase}${encodedPath}`;
  }
  let normalizedPrefix = '';
  if (rawBase) {
    normalizedPrefix = rawBase.startsWith('/') ? rawBase : `/${rawBase}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${normalizedPrefix}${encodedPath}`;
  }
  return `${normalizedPrefix}${encodedPath}`;
}

/**
 * 组装「公开分享链接 + 提取码」一键复制文案。
 */
export function formatShareClipboardBundle(
  shareUrl: string,
  extractCode?: null | string,
): string {
  const cleanUrl = shareUrl.trim();
  const cleanCode = extractCode?.trim();
  if (!cleanCode) {
    return cleanUrl;
  }
  return `分享链接：${cleanUrl}\n提取码：${cleanCode}`;
}

/**
 * 优先按文件扩展错误码解析可读中文提示。
 */
export function resolveFileErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof AdminApiError && FILE_RESULT_CODE_MESSAGES[error.code]) {
    return error.msg || FILE_RESULT_CODE_MESSAGES[error.code] || fallback;
  }
  return resolveContextualErrorMessage(error, fallback);
}

/**
 * 根据文件扩展名、分类、MIME 与体积判断原生安全预览形态。
 */
export function resolveFilePreviewKind(
  file:
    | null
    | Pick<ExtFileVO, 'contentType' | 'fileCategory' | 'fileExt' | 'fileSize'>
    | undefined,
): FilePreviewKind {
  if (!file) {
    return 'unsupported';
  }
  const ext = (file.fileExt ?? '').trim().toLowerCase();
  const mime = (file.contentType ?? '').trim().toLowerCase();
  if (file.fileCategory === 'IMAGE' || IMAGE_PREVIEW_EXTENSIONS.has(ext)) {
    return 'image';
  }
  if (ext === 'pdf' || mime === 'application/pdf') {
    return 'pdf';
  }
  if (
    TEXT_PREVIEW_EXTENSIONS.has(ext) &&
    (file.fileSize ?? 0) <= TEXT_PREVIEW_MAX_BYTES
  ) {
    return 'text';
  }
  return 'unsupported';
}

/**
 * 判断指定文件是否允许开启在线原生预览。
 */
export function isFilePreviewSupported(
  file:
    | null
    | Pick<ExtFileVO, 'contentType' | 'fileCategory' | 'fileExt' | 'fileSize'>
    | undefined,
): boolean {
  return resolveFilePreviewKind(file) !== 'unsupported';
}

/**
 * 解析文件字节大小（兼容 Jackson Long 序列化为字符串的场景）。
 */
export function parseFileSize(bytes?: null | number | string): null | number {
  if (typeof bytes === 'number') {
    return Number.isFinite(bytes) && bytes >= 0 ? bytes : null;
  }
  if (typeof bytes === 'string') {
    const trimmed = bytes.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

/**
 * 格式化文件字节体积。
 */
export function formatFileSize(bytes?: null | number | string): string {
  const normalized = parseFileSize(bytes);
  if (normalized === null) {
    return '--';
  }
  if (normalized < 1024) {
    return `${normalized} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = normalized / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  let fractionDigits = 2;
  if (value >= 100) {
    fractionDigits = 0;
  } else if (value >= 10) {
    fractionDigits = 1;
  }
  return `${value.toFixed(fractionDigits)} ${units[unitIndex] ?? 'KB'}`;
}

/**
 * 格式化链接复制成功后的差异化提示文本。
 */
export function formatCopyAccessUrlMessage(
  access: Pick<FileAccessUrlVO, 'expireAt' | 'urlType'>,
): string {
  if (access.urlType === 'PUBLIC_DIRECT') {
    const localized = $t('extFile.messages.copyPublicDirect');
    return localized === 'extFile.messages.copyPublicDirect'
      ? '已复制公开直链（永久有效）'
      : localized;
  }
  const expireAt = access.expireAt?.trim();
  if (expireAt) {
    const localized = $t('extFile.messages.copyPresignedWithExpire', {
      expireAt,
    });
    return localized === 'extFile.messages.copyPresignedWithExpire'
      ? `已复制临时访问链接（有效截止至 ${expireAt}）`
      : localized;
  }
  const fallback = $t('extFile.messages.copyPresignedFallback');
  return fallback === 'extFile.messages.copyPresignedFallback'
    ? '已复制临时访问链接'
    : fallback;
}

function copyTextWithLegacyFallback(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }
  const previousFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.insetBlockStart = '0';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  try {
    return (
      typeof document.execCommand === 'function' && document.execCommand('copy')
    );
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

/**
 * 将文本写入系统剪贴板（优先 Async Clipboard API，非安全上下文降级兼容并恢复焦点）。
 */
export async function copyPlainText(
  text: string,
  successMessage: string,
): Promise<boolean> {
  const value = text.trim();
  if (!value) {
    message.warning('未获取到可复制的内容');
    return false;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      message.success(successMessage);
      return true;
    }
  } catch {
    // 剪贴板权限受限时尝试降级方案
  }
  if (copyTextWithLegacyFallback(value)) {
    message.success(successMessage);
    return true;
  }
  message.warning('当前环境不支持自动写入剪贴板，请手动复制');
  return false;
}

/**
 * 复制文件访问链接到剪贴板，并精准区分公开直链与临时预签名链接失效时间。
 */
export async function copyFileAccessUrlText(
  access: FileAccessUrlVO,
): Promise<boolean> {
  const value = access.url?.trim() ?? '';
  if (!value) {
    message.warning('未获取到有效的访问链接');
    return false;
  }
  return copyPlainText(value, formatCopyAccessUrlMessage(access));
}

/**
 * 触发浏览器下载或新标签页内联打开目标文件。
 */
export function triggerBrowserFileOpen(
  url: string,
  fileName?: string,
  openInline = false,
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.rel = 'noopener noreferrer';
  if (openInline) {
    anchor.target = '_blank';
  } else if (fileName?.trim()) {
    anchor.download = fileName.trim();
  }
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
