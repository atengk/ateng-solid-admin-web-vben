import { addCollection } from '@vben/icons';

import epCollection from '@iconify/json/json/ep.json';

import { OFFLINE_ICON_SUBSETS } from './offline-icon-subsets';

/**
 * 双向兼容菜单图标解析与离线 Element Plus (`ep`) Iconify 图标集注册工具。
 *
 * 后端种子与自研版 `ateng-solid-admin-web` 持久化无前缀 Element Plus 名称（如 `Setting`、`OfficeBuilding`），
 * 本模块在客户端离线注册 `@iconify/json` `ep` 图标集并提供双向转换，确保双端图标持久化互不破坏。
 *
 * @author Ateng
 * @since 2026-11-29
 */

const HTTP_ICON_URL_PATTERN = /^https?:\/\//i;
const EL_ICON_PREFIX_PATTERN = /^el-icon-/i;
const CAMEL_BOUNDARY_PATTERN = /([a-z0-9])([A-Z])/g;
const SEPARATOR_PATTERN = /[_\s-]+/g;

/**
 * 数据库 `V1.0.1__system_init_seed.sql` 既有的 16 个无前缀 Element Plus 菜单种子图标。
 */
export const SEED_ELEMENT_PLUS_ICONS = [
  'Setting',
  'User',
  'UserFilled',
  'Menu',
  'OfficeBuilding',
  'Postcard',
  'Tools',
  'Collection',
  'Operation',
  'Grid',
  'Suitcase',
  'Tickets',
  'Monitor',
  'Document',
  'Key',
  'Connection',
] as const;

/**
 * 极少数非规则或连续大写 PascalCase 到 `ep` kebab-case 的显式兜底映射表。
 */
const LEGACY_EP_KEBAB_FALLBACK_MAP: Readonly<Record<string, string>> = {
  DArrowLeft: 'd-arrow-left',
  DArrowRight: 'd-arrow-right',
  DCaret: 'd-caret',
};

/**
 * 后端菜单种子引用的非 Element Plus 线性图标到离线 Iconify 子集的兼容兜底映射。
 * 例如 `ext-desktop` 菜单 68200（终端治理）使用 `Laptop`，而 Element Plus `ep` 图标集无同名图标。
 */
const NON_EP_LEGACY_ICON_ALIAS_MAP = new Map<string, string>([
  ['globe', 'lucide:globe'],
  ['laptop', 'lucide:laptop'],
]);

const rawEpIcons =
  (epCollection as { icons?: Record<string, unknown> }).icons ?? {};
const EP_ICON_KEY_SET = new Set<string>(Object.keys(rawEpIcons));

/**
 * 全量离线可用的 Element Plus 图标 kebab-case 名称列表。
 */
export const EP_ICON_NAMES: readonly string[] = [...EP_ICON_KEY_SET];

let offlineCollectionsRegistered = false;

/**
 * 幂等将离线 `ep` 全集及按需 `lucide` / `mdi` / `ant-design` / `fluent-mdl2` 子集注册到 `@iconify/vue`，
 * 保证纯内网/无外网环境正常渲染菜单与布局图标。
 */
export function registerSolidIcons(): void {
  if (offlineCollectionsRegistered) {
    return;
  }
  addCollection(epCollection);
  for (const subset of OFFLINE_ICON_SUBSETS) {
    addCollection(subset);
  }
  offlineCollectionsRegistered = true;
}

/**
 * 校验给定 kebab-case 图标名是否存在于离线 `ep` 图标集中。
 *
 * @param kebabName 不含 `ep:` 前缀的 kebab-case 图标名
 * @returns 是否命中离线 `ep` 图标集
 */
export function isKnownEpIcon(kebabName: string): boolean {
  const normalized = kebabName.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  return EP_ICON_KEY_SET.has(normalized);
}

function toEpKebabCase(rawName: string): string {
  const stripped = rawName.trim().replace(EL_ICON_PREFIX_PATTERN, '');
  if (!stripped) {
    return '';
  }
  const fallbackHit = LEGACY_EP_KEBAB_FALLBACK_MAP[stripped];
  if (fallbackHit) {
    return fallbackHit;
  }
  return stripped
    .replaceAll(CAMEL_BOUNDARY_PATTERN, '$1-$2')
    .replaceAll(SEPARATOR_PATTERN, '-')
    .replaceAll(/^-+|-+$/g, '')
    .toLowerCase();
}

function toEpPascalCase(kebabName: string): string {
  return kebabName
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

/**
 * 将后端菜单下发的图标名转换为 VBen `VbenIcon` 可直接渲染的 Iconify 字符串或 URL。
 *
 * - 已带冒号前缀（如 `ep:user`、`lucide:shield`）或 `http(s)://` URL：原样透传；
 * - 带 `el-icon-` 前缀或无前缀 PascalCase/kebab-case（如 `OfficeBuilding`）：统一转换为 `ep:<kebab-case>`；
 * - 空值或纯空白：安全返回 `undefined`。
 *
 * @param rawIcon 后端菜单或表单存储的原始图标标识
 * @returns 规范化后的 VBen 图标标识
 */
export function resolveVbenMenuIcon(
  rawIcon?: null | string,
): string | undefined {
  if (typeof rawIcon !== 'string') {
    return undefined;
  }
  const trimmed = rawIcon.trim();
  if (!trimmed) {
    return undefined;
  }
  if (HTTP_ICON_URL_PATTERN.test(trimmed) || trimmed.includes(':')) {
    return trimmed;
  }
  const stripped = trimmed.replace(EL_ICON_PREFIX_PATTERN, '');
  const nonEpAlias = NON_EP_LEGACY_ICON_ALIAS_MAP.get(stripped.toLowerCase());
  if (nonEpAlias) {
    return nonEpAlias;
  }
  const kebab = toEpKebabCase(trimmed);
  return kebab ? `ep:${kebab}` : undefined;
}

/**
 * 菜单编辑保存时的双向兼容转换器：
 * 1. 若用户未更换图标（规范化后与存量一致），优先原样保留 `originalIcon`，不破坏自研版既有数据；
 * 2. 若新选图标属于 `ep:` 集合，转回 PascalCase 无前缀名称（如 `ep:office-building` ➔ `OfficeBuilding`）以兼顾双端；
 * 3. 若新选图标属于其他 Iconify 集合（如 `lucide:*`）或外链 URL，原样保存。
 *
 * @param vbenIcon 当前选择器持有的 VBen/Iconify 图标值
 * @param originalIcon 编辑前的后端存量图标原值
 * @returns 可写回 `/admin/system/menu` 的兼容图标字段值
 */
export function toCompatibleMenuIcon(
  vbenIcon?: null | string,
  originalIcon?: null | string,
): string {
  const trimmed = typeof vbenIcon === 'string' ? vbenIcon.trim() : '';
  if (!trimmed) {
    return '';
  }

  const trimmedOriginal =
    typeof originalIcon === 'string' ? originalIcon.trim() : '';
  if (
    trimmedOriginal &&
    resolveVbenMenuIcon(trimmedOriginal) === resolveVbenMenuIcon(trimmed)
  ) {
    return trimmedOriginal;
  }

  if (HTTP_ICON_URL_PATTERN.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('ep:')) {
    const kebab = trimmed.slice('ep:'.length).trim();
    return kebab ? toEpPascalCase(kebab) : '';
  }

  if (trimmed.includes(':')) {
    return trimmed;
  }

  return trimmed;
}
