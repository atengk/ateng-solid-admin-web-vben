import type {
  DesktopArch,
  DesktopChannel,
  DesktopDevicePageQuery,
  DesktopDeviceTrustStatus,
  DesktopOsType,
  DesktopReleasePageQuery,
  DesktopReleaseStatus,
  DesktopTarget,
} from './api/desktop';

import { AdminApiError } from '#/api';

/**
 * VBen 端跨平台桌面端发版与终端治理权限常量、错误码、标签映射、
 * SemVer 2.0 校验比较、HTTPS 下载地址与 Ed25519 Base64 签名纯函数工具。
 *
 * @author Ateng
 * @since 2026-12-30
 */

/** 桌面端扩展 9 项细粒度权限编码（1:1 对齐后端菜单种子 68100~68204）。 */
export const DESKTOP_PERMS = {
  DEVICE_LIST: 'ext:desktop:device:list',
  DEVICE_REVOKE: 'ext:desktop:device:revoke',
  DEVICE_TRUST: 'ext:desktop:device:trust',
  DEVICE_WIPE: 'ext:desktop:device:wipe',
  RELEASE_CREATE: 'ext:desktop:release:create',
  RELEASE_DELETE: 'ext:desktop:release:delete',
  RELEASE_LIST: 'ext:desktop:release:list',
  RELEASE_PUBLISH: 'ext:desktop:release:publish',
  RELEASE_UPDATE: 'ext:desktop:release:update',
} as const;

/** 桌面端扩展业务错误码（独占分段 129000 ~ 129999，实际占用 129001 ~ 129013）。 */
export const DESKTOP_ERROR_CODES = {
  DEVICE_ALREADY_WIPED: 129_011,
  DEVICE_NOT_FOUND: 129_006,
  DEVICE_PROOF_INVALID: 129_012,
  DEVICE_REQUEST_INVALID: 129_007,
  DEVICE_REVOKED: 129_009,
  DEVICE_STATE_INVALID: 129_008,
  DEVICE_WIPE_REQUIRED: 129_010,
  RELEASE_DOWNLOAD_URL_INSECURE: 129_005,
  RELEASE_DUPLICATE: 129_003,
  RELEASE_INVALID: 129_002,
  RELEASE_NOT_FOUND: 129_001,
  RELEASE_PLATFORM_ONLY: 129_013,
  RELEASE_PUBLISHED_CANNOT_DELETE: 129_004,
} as const;

/** 已发布版本禁用删除按钮提示语。 */
export const DESKTOP_RELEASE_PUBLISHED_DELETE_TIP =
  '已发布版本禁止直接删除，请先下线后再操作';

/** 恢复终端信任密钥轮换提示语。 */
export const DESKTOP_DEVICE_TRUST_CONFIRM_TIP =
  '恢复信任将清空该终端既有防伪密钥，迫使终端下次心跳时强制轮换签发全新密钥。确认继续恢复吗？';

/** 发布通道筛选项。 */
export const DESKTOP_CHANNEL_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopChannel;
}> = [
  { label: '正式通道 (stable)', value: 'stable' },
  { label: '测试通道 (beta)', value: 'beta' },
];

/** Tauri 目标系统筛选项。 */
export const DESKTOP_TARGET_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopTarget;
}> = [
  { label: 'Windows', value: 'windows' },
  { label: 'macOS (darwin)', value: 'darwin' },
  { label: 'Linux', value: 'linux' },
];

/** Tauri 目标 CPU 架构筛选项。 */
export const DESKTOP_ARCH_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopArch;
}> = [
  { label: 'x86_64', value: 'x86_64' },
  { label: 'ARM64 (aarch64)', value: 'aarch64' },
];

/** 版本发布状态筛选项。 */
export const DESKTOP_RELEASE_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopReleaseStatus;
}> = [
  { label: '已发布', value: 0 },
  { label: '草稿/下线', value: 1 },
];

/** 终端操作系统类型筛选项。 */
export const DESKTOP_OS_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopOsType;
}> = [
  { label: 'Windows', value: 'WINDOWS' },
  { label: 'macOS', value: 'MACOS' },
  { label: 'Linux', value: 'LINUX' },
];

/** 终端 4 态信任状态筛选项。 */
export const DESKTOP_DEVICE_TRUST_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: DesktopDeviceTrustStatus;
}> = [
  { label: '正常受信任', value: 'ACTIVE' },
  { label: '已吊销', value: 'REVOKED' },
  { label: '待远程擦除', value: 'WIPE_PENDING' },
  { label: '已擦除', value: 'WIPED' },
];

export interface DesktopTagMeta {
  color: string;
  label: string;
}

const CHANNEL_META: Readonly<Record<string, DesktopTagMeta>> = {
  beta: { color: 'orange', label: 'beta' },
  stable: { color: 'blue', label: 'stable' },
};

const TARGET_LABELS: Readonly<Record<string, string>> = {
  darwin: 'macOS',
  linux: 'Linux',
  windows: 'Windows',
};

const ARCH_LABELS: Readonly<Record<string, string>> = {
  aarch64: 'aarch64',
  x86_64: 'x86_64',
};

const RELEASE_STATUS_META: Readonly<Record<number, DesktopTagMeta>> = {
  0: { color: 'success', label: '已发布' },
  1: { color: 'default', label: '草稿/下线' },
};

const OS_TYPE_META: Readonly<Record<string, DesktopTagMeta>> = {
  LINUX: { color: 'green', label: 'Linux' },
  MACOS: { color: 'default', label: 'macOS' },
  WINDOWS: { color: 'blue', label: 'Windows' },
};

const DEVICE_TRUST_STATUS_META: Readonly<Record<string, DesktopTagMeta>> = {
  ACTIVE: { color: 'success', label: '正常受信任' },
  REVOKED: { color: 'warning', label: '已吊销' },
  WIPE_PENDING: { color: 'error', label: '待远程擦除' },
  WIPED: { color: 'default', label: '已擦除' },
};

/** 标准 SemVer 2.0 匹配正则（1:1 对齐后端 DesktopSemVerSupport）。 */
const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const NUMERIC_ONLY_PATTERN = /^\d+$/;
const BASE64_COMPACT_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

const MAX_SEMVER_LENGTH = 32;
const MAX_DOWNLOAD_URL_LENGTH = 1024;
const MAX_SIGNATURE_LENGTH = 2048;
const MAX_ACTION_REASON_LENGTH = 255;

export interface ParsedSemVer {
  major: number;
  minor: number;
  patch: number;
  prereleaseIds: readonly string[];
  raw: string;
}

/**
 * 解析并校验 SemVer 2.0 语义版本号（禁止 v 前缀、前导零与构建元数据）。
 */
export function parseSemVer(raw?: null | string): null | ParsedSemVer {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || trimmed.length > MAX_SEMVER_LENGTH) {
    return null;
  }
  const match = SEMVER_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (
    !Number.isSafeInteger(major) ||
    !Number.isSafeInteger(minor) ||
    !Number.isSafeInteger(patch)
  ) {
    return null;
  }
  const prereleaseRaw = match[4];
  const prereleaseIds: string[] = [];
  if (prereleaseRaw) {
    const parts = prereleaseRaw.split('.');
    for (const part of parts) {
      if (
        NUMERIC_ONLY_PATTERN.test(part) &&
        part.length > 1 &&
        part.startsWith('0')
      ) {
        return null;
      }
      prereleaseIds.push(part);
    }
  }
  return { major, minor, patch, prereleaseIds, raw: trimmed };
}

/**
 * 依据 SemVer 2.0 规范比较两个已解析版本的大小。
 */
export function compareParsedSemVer(
  left: ParsedSemVer,
  right: ParsedSemVer,
): number {
  if (left.major !== right.major) {
    return left.major - right.major;
  }
  if (left.minor !== right.minor) {
    return left.minor - right.minor;
  }
  if (left.patch !== right.patch) {
    return left.patch - right.patch;
  }
  const leftPre = left.prereleaseIds.length > 0;
  const rightPre = right.prereleaseIds.length > 0;
  if (!leftPre && !rightPre) {
    return 0;
  }
  if (!leftPre) {
    return 1;
  }
  if (!rightPre) {
    return -1;
  }
  const minLen = Math.min(
    left.prereleaseIds.length,
    right.prereleaseIds.length,
  );
  for (let i = 0; i < minLen; i += 1) {
    const a = left.prereleaseIds[i] ?? '';
    const b = right.prereleaseIds[i] ?? '';
    if (a === b) {
      continue;
    }
    const aNum = NUMERIC_ONLY_PATTERN.test(a);
    const bNum = NUMERIC_ONLY_PATTERN.test(b);
    if (aNum && bNum) {
      const aBig = BigInt(a);
      const bBig = BigInt(b);
      if (aBig !== bBig) {
        return aBig < bBig ? -1 : 1;
      }
    } else if (aNum) {
      return -1;
    } else if (bNum) {
      return 1;
    } else {
      return a < b ? -1 : 1;
    }
  }
  return left.prereleaseIds.length - right.prereleaseIds.length;
}

/**
 * 校验单个 SemVer 2.0 版本号输入（对齐后端 129002 规则）。
 */
export function validateSemVer(
  raw?: null | string,
  fieldLabel = '版本号',
  required = true,
): string {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return required ? `请输入${fieldLabel}` : '';
  }
  if (trimmed.length > MAX_SEMVER_LENGTH) {
    return `${fieldLabel}长度不能超过 ${MAX_SEMVER_LENGTH} 个字符`;
  }
  if (!parseSemVer(trimmed)) {
    return `${fieldLabel}须符合 SemVer 2.0 格式（如 1.2.0 或 1.2.0-beta.1）`;
  }
  return '';
}

/**
 * 校验可选最低兼容版本号（非空时须符合 SemVer 2.0 且 <= 当前发布版本号）。
 */
export function validateMinSupportedVersion(
  minSupportedRaw?: null | string,
  versionRaw?: null | string,
): string {
  const trimmedMin = minSupportedRaw?.trim() ?? '';
  if (!trimmedMin) {
    return '';
  }
  const formatErr = validateSemVer(trimmedMin, '最低兼容版本号', false);
  if (formatErr) {
    return formatErr;
  }
  const parsedMin = parseSemVer(trimmedMin);
  const parsedVersion = parseSemVer(versionRaw);
  if (
    parsedMin &&
    parsedVersion &&
    compareParsedSemVer(parsedMin, parsedVersion) > 0
  ) {
    return '最低兼容版本号不能大于当前发布版本号';
  }
  return '';
}

/**
 * 校验桌面安装包外部下载地址（强制 https:// 协议与有效主机名，<= 1024 字符）。
 */
export function validateDesktopDownloadUrl(rawUrl?: null | string): string {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) {
    return '请输入安装包 HTTPS 下载地址';
  }
  if (trimmed.length > MAX_DOWNLOAD_URL_LENGTH) {
    return `安装包下载地址长度不能超过 ${MAX_DOWNLOAD_URL_LENGTH} 个字符`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol.toLowerCase() !== 'https:' || !parsed.hostname) {
      return '安装包下载地址必须使用安全的 https:// 协议';
    }
    return '';
  } catch {
    return '安装包下载地址格式不合法，请检查 https:// 链接';
  }
}

/**
 * 校验 Tauri Ed25519 minisign Base64 签名文本（去除空白后须为合法非空 Base64，<= 2048 字符）。
 */
export function validateEd25519Signature(rawSignature?: null | string): string {
  const trimmed = rawSignature?.trim() ?? '';
  if (!trimmed) {
    return '请输入 Ed25519 签名文本';
  }
  if (trimmed.length > MAX_SIGNATURE_LENGTH) {
    return `Ed25519 签名文本长度不能超过 ${MAX_SIGNATURE_LENGTH} 个字符`;
  }
  const compact = trimmed.replaceAll(/\s+/g, '');
  if (
    !compact ||
    compact.length % 4 !== 0 ||
    !BASE64_COMPACT_PATTERN.test(compact)
  ) {
    return 'Ed25519 签名文本必须为有效的 Base64 编码';
  }
  try {
    if (typeof atob === 'function') {
      const decoded = atob(compact);
      if (decoded.length === 0) {
        return 'Ed25519 签名文本必须为有效的 Base64 编码';
      }
    }
    return '';
  } catch {
    return 'Ed25519 签名文本必须为有效的 Base64 编码';
  }
}

/**
 * 校验吊销或远程擦除可选操作原因（<= 255 字符）。
 */
export function validateDeviceActionReason(rawReason?: null | string): string {
  const trimmed = rawReason?.trim() ?? '';
  if (trimmed.length > MAX_ACTION_REASON_LENGTH) {
    return `原因说明长度不能超过 ${MAX_ACTION_REASON_LENGTH} 个字符`;
  }
  return '';
}

/** 归一化 68100 版本发布检索表单参数。 */
export function normalizeDesktopReleaseSearchQuery(
  rawValues: Record<string, unknown>,
): Omit<DesktopReleasePageQuery, 'current' | 'size'> {
  const channelRaw =
    typeof rawValues.channel === 'string'
      ? rawValues.channel.trim().toLowerCase()
      : '';
  const targetRaw =
    typeof rawValues.target === 'string'
      ? rawValues.target.trim().toLowerCase()
      : '';
  const archRaw =
    typeof rawValues.arch === 'string'
      ? rawValues.arch.trim().toLowerCase()
      : '';
  const keywordRaw =
    typeof rawValues.keyword === 'string' ? rawValues.keyword.trim() : '';
  const rawStatus = rawValues.status;

  let status: DesktopReleaseStatus | undefined;
  if (rawStatus === 0 || rawStatus === '0') {
    status = 0;
  } else if (rawStatus === 1 || rawStatus === '1') {
    status = 1;
  }

  return {
    arch: archRaw === 'aarch64' || archRaw === 'x86_64' ? archRaw : undefined,
    channel:
      channelRaw === 'beta' || channelRaw === 'stable' ? channelRaw : undefined,
    keyword: keywordRaw || undefined,
    status,
    target:
      targetRaw === 'darwin' || targetRaw === 'linux' || targetRaw === 'windows'
        ? targetRaw
        : undefined,
  };
}

/** 归一化 68200 终端治理检索表单参数。 */
export function normalizeDesktopDeviceSearchQuery(
  rawValues: Record<string, unknown>,
): Omit<DesktopDevicePageQuery, 'current' | 'size'> {
  const statusRaw =
    typeof rawValues.trustStatus === 'string'
      ? rawValues.trustStatus.trim().toUpperCase()
      : '';
  const osRaw =
    typeof rawValues.osType === 'string'
      ? rawValues.osType.trim().toUpperCase()
      : '';
  const keywordRaw =
    typeof rawValues.keyword === 'string' ? rawValues.keyword.trim() : '';

  let trustStatus: DesktopDeviceTrustStatus | undefined;
  if (
    statusRaw === 'ACTIVE' ||
    statusRaw === 'REVOKED' ||
    statusRaw === 'WIPE_PENDING' ||
    statusRaw === 'WIPED'
  ) {
    trustStatus = statusRaw;
  }

  let osType: DesktopOsType | undefined;
  if (osRaw === 'LINUX' || osRaw === 'MACOS' || osRaw === 'WINDOWS') {
    osType = osRaw;
  }

  return {
    keyword: keywordRaw || undefined,
    osType,
    trustStatus,
  };
}

/** 解析发布通道语义标签。 */
export function resolveDesktopChannelMeta(
  channel?: null | string,
): DesktopTagMeta {
  const key = channel?.trim().toLowerCase() ?? '';
  return CHANNEL_META[key] ?? { color: 'default', label: key || '未知通道' };
}

/** 解析 Tauri 目标系统展示标签。 */
export function resolveDesktopTargetLabel(target?: null | string): string {
  const key = target?.trim().toLowerCase() ?? '';
  return TARGET_LABELS[key] ?? (target?.trim() || '未知平台');
}

/** 解析 Tauri 目标架构展示标签。 */
export function resolveDesktopArchLabel(arch?: null | string): string {
  const key = arch?.trim().toLowerCase() ?? '';
  return ARCH_LABELS[key] ?? (arch?.trim() || '--');
}

/** 组合展示版本发布行的「平台 / 架构」。 */
export function formatReleasePlatformArch(
  target?: null | string,
  arch?: null | string,
): string {
  return `${resolveDesktopTargetLabel(target)} / ${resolveDesktopArchLabel(arch)}`;
}

/** 解析版本发布状态语义标签。 */
export function resolveDesktopReleaseStatusMeta(
  status?: null | number,
): DesktopTagMeta {
  const normalized = Number(status) === 0 ? 0 : 1;
  return (
    RELEASE_STATUS_META[normalized] ?? { color: 'default', label: '草稿/下线' }
  );
}

/** 解析桌面终端操作系统标签。 */
export function resolveDesktopOsMeta(osType?: null | string): DesktopTagMeta {
  const key = osType?.trim().toUpperCase() ?? '';
  return (
    OS_TYPE_META[key] ?? {
      color: 'default',
      label: osType?.trim() || '未知系统',
    }
  );
}

/** 组合展示终端 OS 与架构摘要。 */
export function formatDeviceOsSummary(
  osType?: null | string,
  osVersion?: null | string,
  arch?: null | string,
): string {
  const osLabel = resolveDesktopOsMeta(osType).label;
  const parts = [osLabel];
  if (osVersion?.trim()) {
    parts.push(osVersion.trim());
  }
  if (arch?.trim()) {
    parts.push(arch.trim());
  }
  return parts.join(' · ');
}

/** 解析桌面终端 4 态信任状态语义标签。 */
export function resolveDesktopTrustStatusMeta(
  status?: null | string,
): DesktopTagMeta {
  const key = status?.trim().toUpperCase() ?? '';
  return (
    DEVICE_TRUST_STATUS_META[key] ?? {
      color: 'default',
      label: key || '未知状态',
    }
  );
}

/** 判断终端当前状态是否允许执行「仅吊销」（仅 ACTIVE）。 */
export function canRevokeDeviceStatus(status?: null | string): boolean {
  return (status?.trim().toUpperCase() ?? '') === 'ACTIVE';
}

/** 判断终端当前状态是否允许发起「远程擦除」（ACTIVE 或 REVOKED）。 */
export function canWipeDeviceStatus(status?: null | string): boolean {
  const normalized = status?.trim().toUpperCase() ?? '';
  return normalized === 'ACTIVE' || normalized === 'REVOKED';
}

/** 判断终端当前状态是否允许执行「恢复信任」（REVOKED 或 WIPED）。 */
export function canTrustDeviceStatus(status?: null | string): boolean {
  const normalized = status?.trim().toUpperCase() ?? '';
  return normalized === 'REVOKED' || normalized === 'WIPED';
}

/** 判断异常是否命中「已发布桌面版本禁止直接删除（129004）」。 */
export function isDesktopReleasePublishedDeleteError(error: unknown): boolean {
  if (error instanceof AdminApiError) {
    return error.code === DESKTOP_ERROR_CODES.RELEASE_PUBLISHED_CANNOT_DELETE;
  }
  if (error && typeof error === 'object' && 'code' in error) {
    return (
      (error as { code?: unknown }).code ===
      DESKTOP_ERROR_CODES.RELEASE_PUBLISHED_CANNOT_DELETE
    );
  }
  return false;
}

/** 安全写入系统剪贴板（基于 Async Clipboard API）。 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  const value = text.trim();
  if (
    !value ||
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.writeText
  ) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
