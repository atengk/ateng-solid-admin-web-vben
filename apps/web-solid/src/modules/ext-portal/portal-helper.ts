import type { Config as DomPurifyConfig } from 'dompurify';

import type {
  PortalBlockType,
  PortalCategoryType,
  PortalCategoryVO,
  PortalGeneralEntryType,
  PortalLeadActionType,
  PortalLeadStatus,
  PortalLeadType,
  PortalNavLinkType,
} from './api/portal';

import { isAdminApiError, resolveContextualErrorMessage } from '#/api';

/**
 * VBen 端门户管理共享权限码、业务错误码、10 类受控区块元数据、上传前置校验
 * 与懒加载 `markdown-it` + `dompurify` 安全渲染引擎（仅走安全 DOM 片段挂载，杜绝原始 HTML 直插）。
 *
 * @author Ateng
 * @since 2026-12-31
 */

/* ==================== 1. 权限码与错误码常量 ==================== */

/** 门户模块全部细粒度 RBAC 权限码（对齐 `70000~70605` 菜单基线）。 */
export const PORTAL_PERMS = {
  blockAdd: 'ext:portal:block:add',
  blockEdit: 'ext:portal:block:edit',
  blockList: 'ext:portal:block:list',
  blockPreview: 'ext:portal:block:preview',
  blockPublish: 'ext:portal:block:publish',
  blockRemove: 'ext:portal:block:remove',
  blockReorder: 'ext:portal:block:reorder',
  docAdd: 'ext:portal:doc:add',
  docCategoryManage: 'ext:portal:doc:category:manage',
  docEdit: 'ext:portal:doc:edit',
  docList: 'ext:portal:doc:list',
  docPublish: 'ext:portal:doc:publish',
  docRemove: 'ext:portal:doc:remove',
  downloadAdd: 'ext:portal:download:add',
  downloadEdit: 'ext:portal:download:edit',
  downloadList: 'ext:portal:download:list',
  downloadRemove: 'ext:portal:download:remove',
  entryAdd: 'ext:portal:entry:add',
  entryCategoryManage: 'ext:portal:entry:category:manage',
  entryEdit: 'ext:portal:entry:edit',
  entryList: 'ext:portal:entry:list',
  entryPublish: 'ext:portal:entry:publish',
  entryRemove: 'ext:portal:entry:remove',
  leadAssign: 'ext:portal:lead:assign',
  leadDetail: 'ext:portal:lead:detail',
  leadExport: 'ext:portal:lead:export',
  leadFollow: 'ext:portal:lead:follow',
  leadList: 'ext:portal:lead:list',
  leadRemove: 'ext:portal:lead:remove',
  siteDomainManage: 'ext:portal:site:domain:manage',
  siteEdit: 'ext:portal:site:edit',
  siteNavManage: 'ext:portal:site:nav:manage',
  siteView: 'ext:portal:site:view',
} as const;

/** 门户服务端业务错误码（`131005~131023`）。 */
export const PORTAL_ERROR_CODES = {
  blockInvalidSchema: 131_016,
  blockNotFound: 131_015,
  categoryInUse: 131_008,
  domainDuplicate: 131_005,
  domainPrimaryCannotDelete: 131_006,
  downloadFileTooLarge: 131_014,
  downloadFileTypeForbidden: 131_013,
  entryNotFound: 131_017,
  entrySlugDuplicate: 131_009,
  leadAssigneeInvalid: 131_020,
  leadNotFound: 131_019,
  localeInvalid: 131_010,
  mediaFileTooLarge: 131_012,
  mediaTypeForbidden: 131_011,
  navDepthExceeded: 131_007,
  previewTokenInvalid: 131_021,
  siteCodeDuplicate: 131_022,
  siteNotFound: 131_018,
  urlUnsafe: 131_023,
} as const;

/** 门户错误码的面向运营人员中文兜底文案。 */
const PORTAL_ERROR_TIPS: Record<number, string> = {
  [PORTAL_ERROR_CODES.blockInvalidSchema]:
    '区块配置超出受控白名单约束，请检查条目数量与必填 CTA 项',
  [PORTAL_ERROR_CODES.categoryInUse]:
    '该分类下仍存在子分类或已关联内容/资料，请先迁移或删除关联项',
  [PORTAL_ERROR_CODES.domainDuplicate]:
    '该域名已被绑定，请更换其他未占用的独立域名',
  [PORTAL_ERROR_CODES.domainPrimaryCannotDelete]:
    '当前站点仍绑定其他域名，请先将其他域名切换为主域名后再删除原主域名',
  [PORTAL_ERROR_CODES.downloadFileTooLarge]:
    '公开资料单文件不可超过 50MB，请压缩后重新上传',
  [PORTAL_ERROR_CODES.downloadFileTypeForbidden]:
    '公开资料仅允许上传 pdf / docx / xlsx / pptx / zip 格式文件',
  [PORTAL_ERROR_CODES.entrySlugDuplicate]:
    '当前分类类型下该 URL 标识（Slug）已存在，请调整后保存',
  [PORTAL_ERROR_CODES.leadAssigneeInvalid]:
    '所选跟进人不存在或非本租户在职正常员工，请重新选择',
  [PORTAL_ERROR_CODES.mediaFileTooLarge]:
    '门户公开图片单张不可超过 5MB，请压缩后再上传',
  [PORTAL_ERROR_CODES.mediaTypeForbidden]:
    '门户公开图片仅允许 jpg/jpeg/png/webp/gif/ico，禁止上传 SVG 文件',
  [PORTAL_ERROR_CODES.navDepthExceeded]:
    '页头与页脚导航仅支持两级结构，无法继续添加更深子节点',
  [PORTAL_ERROR_CODES.urlUnsafe]:
    '链接格式不安全，仅允许站内相对路径（/）或 http/https 协议链接',
};

/** 结合门户业务错误码与底座错误提取工具，返回明确可读的中文提示。 */
export function resolvePortalErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (isAdminApiError(error)) {
    const mapped = PORTAL_ERROR_TIPS[error.code];
    if (mapped) {
      return mapped;
    }
  }
  return resolveContextualErrorMessage(error, fallback);
}

/* ==================== 2. 语种、标签色与基础校验工具 ==================== */

/** Antdv Tag 语义色类型。 */
export type PortalTagColor =
  | 'blue'
  | 'default'
  | 'error'
  | 'geekblue'
  | 'green'
  | 'orange'
  | 'processing'
  | 'purple'
  | 'success'
  | 'warning';

/** 常用多语种预设选项。 */
export const PORTAL_LOCALE_OPTIONS: Array<{ label: string; value: string }> = [
  { label: '简体中文 (zh-CN)', value: 'zh-CN' },
  { label: 'English (en-US)', value: 'en-US' },
  { label: '繁體中文 (zh-TW)', value: 'zh-TW' },
  { label: '日本語 (ja-JP)', value: 'ja-JP' },
];

/** 站点色模选项。 */
export const PORTAL_COLOR_MODE_OPTIONS: Array<{
  label: string;
  value: string;
}> = [
  { label: '跟随系统 (system)', value: 'system' },
  { label: '浅色模式 (light)', value: 'light' },
  { label: '深色模式 (dark)', value: 'dark' },
];

/** 导航链接类型选项。 */
export const PORTAL_NAV_LINK_TYPE_OPTIONS: Array<{
  label: string;
  value: PortalNavLinkType;
}> = [
  { label: '站内路由', value: 'INTERNAL' },
  { label: '外部链接', value: 'EXTERNAL' },
  { label: '分组节点', value: 'GROUP' },
];

/** 常规内容类型选项卡（不含帮助文档 DOC）。 */
export const PORTAL_GENERAL_ENTRY_TYPES: ReadonlyArray<{
  label: string;
  supportsCategory: boolean;
  value: PortalGeneralEntryType;
}> = [
  { label: '产品中心', supportsCategory: true, value: 'PRODUCT' },
  { label: '客户案例', supportsCategory: true, value: 'CASE' },
  { label: '新闻动态', supportsCategory: true, value: 'NEWS' },
  { label: '平台公告', supportsCategory: true, value: 'NOTICE' },
  { label: '单页栏目', supportsCategory: false, value: 'PAGE' },
];

/** 门户分类归属域映射。 */
export const PORTAL_CATEGORY_TYPE_LABELS: Record<PortalCategoryType, string> = {
  CASE: '客户案例分类',
  DOC: '帮助文档目录',
  DOWNLOAD: '资料下载分类',
  NEWS: '新闻动态分类',
  NOTICE: '平台公告分类',
  PRODUCT: '产品中心分类',
};

/** 首页区块状态映射。 */
export const PORTAL_BLOCK_STATUS_META: Record<
  string,
  { color: PortalTagColor; label: string }
> = {
  DRAFT: { color: 'warning', label: '草稿' },
  PUBLISHED: { color: 'success', label: '已发布' },
};

/** 内容条目状态映射。 */
export const PORTAL_ENTRY_STATUS_META: Record<
  string,
  { color: PortalTagColor; label: string }
> = {
  DRAFT: { color: 'default', label: '草稿' },
  OFFLINE: { color: 'error', label: '已下线' },
  PUBLISHED: { color: 'success', label: '已发布' },
  SCHEDULED: { color: 'processing', label: '定时发布' },
};

/** 商机留资类型映射。 */
export const PORTAL_LEAD_TYPE_META: Record<
  PortalLeadType,
  { color: PortalTagColor; label: string }
> = {
  CUSTOM: { color: 'purple', label: '定制开发' },
  DEMO: { color: 'blue', label: '产品演示' },
  LICENSE: { color: 'geekblue', label: '商业授权' },
  OTHER: { color: 'default', label: '其他咨询' },
};

/** 商机留资状态映射。 */
export const PORTAL_LEAD_STATUS_META: Record<
  PortalLeadStatus,
  { color: PortalTagColor; label: string }
> = {
  CONVERTED: { color: 'success', label: '已转化' },
  FOLLOWING: { color: 'processing', label: '跟进中' },
  INVALID: { color: 'default', label: '无效线索' },
  NEW: { color: 'warning', label: '待跟进' },
};

/** 商机跟进动作类型映射。 */
export const PORTAL_LEAD_ACTION_META: Record<
  PortalLeadActionType,
  { color: PortalTagColor; label: string }
> = {
  ASSIGN: { color: 'geekblue', label: '指派跟进人' },
  CREATE: { color: 'default', label: '提交留资' },
  FOLLOW_NOTE: { color: 'blue', label: '跟进记录' },
  STATUS_CHANGE: { color: 'processing', label: '状态变更' },
};

/** 扁平化分类下拉项。 */
export interface PortalFlatCategoryOption {
  id: string;
  label: string;
  parentId: string;
}

/** 将分类树递归拍平为带缩进前缀的下拉选项列表。 */
export function flattenPortalCategoryOptions(
  nodes: PortalCategoryVO[],
  locale = 'zh-CN',
  depth = 0,
): PortalFlatCategoryOption[] {
  const result: PortalFlatCategoryOption[] = [];
  for (const node of nodes) {
    const prefix = depth > 0 ? '─ '.repeat(depth) : '';
    const title =
      resolveLocalizedText(node.nameI18n, locale) || node.name || node.code;
    result.push({
      id: node.id,
      label: `${prefix}${title}`,
      parentId: node.parentId,
    });
    if (Array.isArray(node.children) && node.children.length > 0) {
      result.push(
        ...flattenPortalCategoryOptions(node.children, locale, depth + 1),
      );
    }
  }
  return result;
}

/** 优先读取指定语种文案，依次回退 `zh-CN`、`en-US` 与首个非空值。 */
export function resolveLocalizedText(
  map?: null | Record<string, string>,
  preferredLocale = 'zh-CN',
): string {
  if (!map) {
    return '';
  }
  const direct = map[preferredLocale]?.trim();
  if (direct) {
    return direct;
  }
  const zh = map['zh-CN']?.trim();
  if (zh) {
    return zh;
  }
  const en = map['en-US']?.trim();
  if (en) {
    return en;
  }
  for (const val of Object.values(map)) {
    const trimmed = val?.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return '';
}

/** 格式化文件体积（B / KB / MB）。 */
export function formatPortalFileSize(bytes: null | number = 0): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** 校验门户 URL 安全性：允许空值（可选字段）、站内 `/` 路径或 `http(s)://`，禁止 `javascript:`/`data:`/`vbscript:`。 */
export function validatePortalSafeUrl(
  url?: null | string,
  required = false,
): null | string {
  const trimmed = url?.trim() ?? '';
  if (!trimmed) {
    return required ? '请输入有效的链接地址' : null;
  }
  if (/^(?:javascript|vbscript|data):/i.test(trimmed)) {
    return '禁止填写 javascript/data/vbscript 等不安全协议链接';
  }
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) {
    return null;
  }
  return '链接仅支持站内相对路径（以 / 开头）或 http://、https:// 协议';
}

/** 校验内容 URL 标识（Slug）格式。 */
export function validatePortalSlug(slug: string): null | string {
  const trimmed = slug.trim();
  if (!trimmed) {
    return '请输入 URL 标识（Slug）';
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmed)) {
    return 'Slug 仅支持小写字母、数字与连字符（如 smart-erp-cloud）';
  }
  return null;
}

/* ==================== 3. 媒体与公开资料上传前端硬拦截 ==================== */

/** 门户公开图片最大体积（5MB）。 */
export const PORTAL_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** 门户公开图片允许扩展名（严格排除 `.svg`）。 */
export const PORTAL_IMAGE_ALLOWED_EXTS = new Set([
  'gif',
  'ico',
  'jpeg',
  'jpg',
  'png',
  'webp',
]);

/** 门户公开资料最大体积（50MB）。 */
export const PORTAL_DOWNLOAD_MAX_BYTES = 50 * 1024 * 1024;

/** 门户公开资料允许扩展名白名单。 */
export const PORTAL_DOWNLOAD_ALLOWED_EXTS = new Set([
  'docx',
  'pdf',
  'pptx',
  'xlsx',
  'zip',
]);

function extractFileExt(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1 || idx === fileName.length - 1) {
    return '';
  }
  return fileName.slice(idx + 1).toLowerCase();
}

/** 校验门户公开图片：<= 5MB 且永久拦截 `.svg` / `image/svg+xml`。 */
export function validatePortalImageFile(file: File): null | string {
  const ext = extractFileExt(file.name);
  const mime = (file.type || '').toLowerCase();
  if (ext === 'svg' || mime.includes('svg')) {
    return '为防范存储型 XSS，门户图片禁止上传 SVG 文件，请改用 PNG/WebP/JPG';
  }
  if (ext && !PORTAL_IMAGE_ALLOWED_EXTS.has(ext)) {
    return '仅支持上传 jpg / jpeg / png / webp / gif / ico 格式图片';
  }
  if (!ext && mime && !mime.startsWith('image/')) {
    return '请选择有效的栅格图片文件';
  }
  if (file.size > PORTAL_IMAGE_MAX_BYTES) {
    return `图片大小超过 5MB 上限（当前 ${formatPortalFileSize(file.size)}）`;
  }
  return null;
}

/** 校验公开资料文件：<= 50MB 且仅允许 `pdf/docx/xlsx/pptx/zip`。 */
export function validatePortalDownloadFile(file: File): null | string {
  const ext = extractFileExt(file.name);
  if (!ext || !PORTAL_DOWNLOAD_ALLOWED_EXTS.has(ext)) {
    return '仅支持上传 pdf / docx / xlsx / pptx / zip 格式的公开资料';
  }
  if (file.size <= 0) {
    return '不允许上传空文件';
  }
  if (file.size > PORTAL_DOWNLOAD_MAX_BYTES) {
    return `文件大小超过 50MB 上限（当前 ${formatPortalFileSize(file.size)}）`;
  }
  return null;
}

/* ==================== 4. 10 类受控首页结构化区块元数据 ==================== */

/** 首页受控区块类型元信息。 */
export interface PortalBlockTypeMeta {
  description: string;
  label: string;
  maxItems?: number;
  type: PortalBlockType;
}

/** 10 类受控首页区块白名单（1:1 对齐服务端 Schema 校验）。 */
export const PORTAL_BLOCK_TYPE_LIST: ReadonlyArray<PortalBlockTypeMeta> = [
  {
    description: '首屏主视觉，含主副标题、主次按钮与背景图',
    label: '首屏横幅 (hero)',
    type: 'hero',
  },
  {
    description: '核心量化指标条，最多 6 项指标卡片',
    label: '核心指标 (stats)',
    maxItems: 6,
    type: 'stats',
  },
  {
    description: '平台核心能力矩阵，最多 12 项特性',
    label: '特性矩阵 (features)',
    maxItems: 12,
    type: 'features',
  },
  {
    description: '关联产品中心推荐内容（最多 24 条）',
    label: '产品展示 (products_showcase)',
    maxItems: 24,
    type: 'products_showcase',
  },
  {
    description: '关联标杆客户案例（最多 24 条）',
    label: '客户案例 (cases_showcase)',
    maxItems: 24,
    type: 'cases_showcase',
  },
  {
    description: '合作客户与生态伙伴 Logo 墙（最多 36 项）',
    label: '客户 Logo 墙 (logo_wall)',
    maxItems: 36,
    type: 'logo_wall',
  },
  {
    description: '客户证言与口碑评价轮播（最多 12 项）',
    label: '客户证言 (testimonials)',
    maxItems: 12,
    type: 'testimonials',
  },
  {
    description: '精选新闻与平台公告动态（最多 24 条）',
    label: '新闻动态 (news_showcase)',
    maxItems: 24,
    type: 'news_showcase',
  },
  {
    description: '常见问题折叠问答组（最多 30 项）',
    label: '常见问题 (faq)',
    maxItems: 30,
    type: 'faq',
  },
  {
    description: '底部行动号召横幅（主行动按钮 primaryCta 必填）',
    label: '转化横幅 (cta_banner)',
    type: 'cta_banner',
  },
];

/** 按类型查询区块元信息。 */
export function resolvePortalBlockTypeMeta(
  blockType: string,
): PortalBlockTypeMeta {
  return (
    PORTAL_BLOCK_TYPE_LIST.find((item) => item.type === blockType) ?? {
      description: '受控结构化区块',
      label: blockType,
      type: 'hero',
    }
  );
}

function resolveShowcaseCtaUrl(blockType: PortalBlockType): string {
  if (blockType === 'products_showcase') {
    return '/products';
  }
  if (blockType === 'cases_showcase') {
    return '/cases';
  }
  return '/news';
}

/** 构造指定区块类型的默认多语种 `content` 结构。 */
export function createDefaultPortalBlockContent(
  blockType: PortalBlockType,
): Record<string, unknown> {
  switch (blockType) {
    case 'cases_showcase':
    case 'news_showcase':
    case 'products_showcase': {
      return {
        ctaLabel: '查看全部',
        ctaUrl: resolveShowcaseCtaUrl(blockType),
      };
    }
    case 'cta_banner': {
      return {
        description: '',
        primaryCta: { label: '预约演示', url: '/contact' },
        secondaryCta: { label: '', url: '' },
      };
    }
    case 'faq': {
      return {
        items: [{ answer: '', question: '' }],
      };
    }
    case 'features': {
      return {
        items: [{ description: '', icon: 'lucide:sparkles', title: '' }],
      };
    }
    case 'hero': {
      return {
        backgroundImageKey: '',
        badge: '',
        description: '',
        primaryCta: { label: '预约演示', url: '/contact' },
        secondaryCta: { label: '产品文档', url: '/docs' },
      };
    }
    case 'logo_wall': {
      return {
        items: [{ logoKey: '', name: '', url: '' }],
      };
    }
    case 'stats': {
      return {
        items: [{ label: '企业客户', suffix: '+', value: '500' }],
      };
    }
    case 'testimonials': {
      return {
        items: [{ author: '', company: '', quote: '', role: '' }],
      };
    }
    default: {
      return {};
    }
  }
}

/** 构造指定区块类型的默认跨语种 `config` 结构。 */
export function createDefaultPortalBlockConfig(
  blockType: PortalBlockType,
): Record<string, unknown> {
  if (
    blockType === 'products_showcase' ||
    blockType === 'cases_showcase' ||
    blockType === 'news_showcase'
  ) {
    return {
      limit: 6,
      selectedEntryIds: [],
      sourceMode: 'AUTO_FEATURED',
    };
  }
  return {};
}

/** 校验指定区块的受控条目数上限与必填字段（与服务端 131016 规则对称）。 */
export function validatePortalBlockContent(
  blockType: PortalBlockType,
  content: Record<string, unknown>,
  config: Record<string, unknown>,
): null | string {
  const meta = resolvePortalBlockTypeMeta(blockType);
  if (
    blockType === 'stats' ||
    blockType === 'features' ||
    blockType === 'logo_wall' ||
    blockType === 'testimonials' ||
    blockType === 'faq'
  ) {
    const items = Array.isArray(content.items) ? content.items : [];
    if (meta.maxItems && items.length > meta.maxItems) {
      return `${meta.label} 最多允许配置 ${meta.maxItems} 项，当前为 ${items.length} 项`;
    }
  }
  if (
    blockType === 'products_showcase' ||
    blockType === 'cases_showcase' ||
    blockType === 'news_showcase'
  ) {
    const limit = Number(config.limit ?? 6);
    if (meta.maxItems && (limit < 1 || limit > meta.maxItems)) {
      return `${meta.label} 展示数量须在 1 ~ ${meta.maxItems} 之间`;
    }
    const selected = Array.isArray(config.selectedEntryIds)
      ? config.selectedEntryIds
      : [];
    if (meta.maxItems && selected.length > meta.maxItems) {
      return `${meta.label} 手动精选条目不可超过 ${meta.maxItems} 条`;
    }
  }
  if (blockType === 'cta_banner') {
    const primary = content.primaryCta as
      | undefined
      | { label?: string; url?: string };
    if (!primary?.label?.trim() || !primary?.url?.trim()) {
      return '转化横幅（cta_banner）必须填写主行动按钮文案与跳转链接';
    }
    const urlErr = validatePortalSafeUrl(primary.url, true);
    if (urlErr) {
      return `主行动按钮${urlErr}`;
    }
  }
  if (blockType === 'hero') {
    const primary = content.primaryCta as
      | undefined
      | { label?: string; url?: string };
    if (primary?.url?.trim()) {
      const urlErr = validatePortalSafeUrl(primary.url, false);
      if (urlErr) {
        return `主按钮${urlErr}`;
      }
    }
    const secondary = content.secondaryCta as
      | undefined
      | { label?: string; url?: string };
    if (secondary?.url?.trim()) {
      const urlErr = validatePortalSafeUrl(secondary.url, false);
      if (urlErr) {
        return `次按钮${urlErr}`;
      }
    }
  }
  return null;
}

/* ==================== 5. 懒加载安全 Markdown + DOMPurify ==================== */

/** 门户 Markdown 预览严格 DOMPurify 配置（彻底阻断脚本、内联事件、SVG/iframe 与危险 URI）。 */
export const PORTAL_DOMPURIFY_CONFIG: DomPurifyConfig = {
  ALLOW_UNKNOWN_PROTOCOLS: false,
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|\/)/i,
  FORBID_ATTR: ['style'],
  FORBID_TAGS: [
    'embed',
    'form',
    'iframe',
    'input',
    'math',
    'object',
    'script',
    'style',
    'svg',
    'textarea',
  ],
};

interface SafePortalMarkdownEngine {
  md: {
    render: (src: string) => string;
  };
  purify: {
    sanitize: ((
      source: Node | string,
      config: DomPurifyConfig & { RETURN_DOM_FRAGMENT: true },
    ) => DocumentFragment) &
      ((source: Node | string, config?: DomPurifyConfig) => string);
  };
}

let portalMarkdownEnginePromise: null | Promise<SafePortalMarkdownEngine> =
  null;

/** 按需异步动态加载 `markdown-it` 与 `dompurify`（单例缓存，不侵入首屏包体积）。 */
export async function loadPortalMarkdownEngine(): Promise<SafePortalMarkdownEngine> {
  if (!portalMarkdownEnginePromise) {
    portalMarkdownEnginePromise = Promise.all([
      import('markdown-it'),
      import('dompurify'),
    ]).then(([mdMod, purifyMod]) => {
      const MarkdownItCtor = mdMod.default;
      const purify = purifyMod.default;
      return {
        md: new MarkdownItCtor({
          breaks: true,
          html: false,
          linkify: true,
        }),
        purify: purify as unknown as SafePortalMarkdownEngine['purify'],
      };
    });
  }
  return portalMarkdownEnginePromise;
}

/** 对任意原始 HTML 字符串执行 DOMPurify 严格清洗。 */
export async function sanitizePortalHtml(rawHtml: string): Promise<string> {
  const { purify } = await loadPortalMarkdownEngine();
  return purify.sanitize(rawHtml, PORTAL_DOMPURIFY_CONFIG);
}

/** 将 Markdown 原文渲染并经 DOMPurify 清洗为安全 HTML 字符串（供安全核验与单测使用）。 */
export async function renderSafePortalMarkdownHtml(
  markdown: string,
): Promise<string> {
  if (!markdown) {
    return '';
  }
  const { md, purify } = await loadPortalMarkdownEngine();
  return purify.sanitize(md.render(markdown), PORTAL_DOMPURIFY_CONFIG);
}

function decoratePreviewLinks(fragment: DocumentFragment): void {
  for (const anchor of fragment.querySelectorAll('a')) {
    const href = anchor.getAttribute('href') ?? '';
    if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  }
  for (const img of fragment.querySelectorAll('img')) {
    img.setAttribute('loading', 'lazy');
  }
}

/**
 * 将 Markdown 原文渲染为经 DOMPurify 严格清洗后的安全 `DocumentFragment`，
 * 配合 `container.replaceChildren(fragment)` 挂载，实现彻底杜绝原始 HTML 直插的安全实时预览。
 */
export async function renderSafePortalMarkdownFragment(
  markdown: string,
): Promise<DocumentFragment> {
  const { md, purify } = await loadPortalMarkdownEngine();
  if (!markdown) {
    return document.createDocumentFragment();
  }
  const fragment = purify.sanitize(md.render(markdown), {
    ...PORTAL_DOMPURIFY_CONFIG,
    RETURN_DOM_FRAGMENT: true,
  });
  decoratePreviewLinks(fragment);
  return fragment;
}
