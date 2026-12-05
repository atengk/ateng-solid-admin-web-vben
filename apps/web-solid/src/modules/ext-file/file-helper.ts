import type { Dayjs } from 'dayjs';

import type {
  ExtFileQuery,
  ExtFileVO,
  FileAccessLevel,
  FileAccessUrlVO,
  FileCategory,
} from './api/file';

import { message } from 'antdv-next';
import dayjs from 'dayjs';

import { $t } from '#/locales';

/**
 * VBen 文件管理扩展模块共享纯函数与展示格式化工具。
 *
 * @author Ateng
 * @since 2026-12-04
 */

/** 单次批量删除最大允许勾选数量 */
export const MAX_BATCH_DELETE_COUNT = 50;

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
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      message.success(formatCopyAccessUrlMessage(access));
      return true;
    }
  } catch {
    // 剪贴板权限受限时温和回落
  }
  message.warning('当前环境不支持自动写入剪贴板，请手动复制');
  return false;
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
