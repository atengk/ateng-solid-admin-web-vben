import type { Config as DomPurifyConfig } from 'dompurify';

import type {
  PortalBlockI18nVO,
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

/** 门户模块全部细粒度 RBAC 权限码（1:1 对齐后端 Flyway 种子 `70000~70605` 共 30 项）。 */
export const PORTAL_PERMS = {
  blockCreate: 'ext:portal:block:create',
  blockDelete: 'ext:portal:block:delete',
  blockList: 'ext:portal:block:list',
  blockPublish: 'ext:portal:block:publish',
  blockUpdate: 'ext:portal:block:update',
  categoryManage: 'ext:portal:category:manage',
  docCreate: 'ext:portal:doc:create',
  docDelete: 'ext:portal:doc:delete',
  docList: 'ext:portal:doc:list',
  docPublish: 'ext:portal:doc:publish',
  docUpdate: 'ext:portal:doc:update',
  domainManage: 'ext:portal:domain:manage',
  downloadCreate: 'ext:portal:download:create',
  downloadDelete: 'ext:portal:download:delete',
  downloadList: 'ext:portal:download:list',
  downloadUpdate: 'ext:portal:download:update',
  entryCreate: 'ext:portal:entry:create',
  entryDelete: 'ext:portal:entry:delete',
  entryList: 'ext:portal:entry:list',
  entryPublish: 'ext:portal:entry:publish',
  entryUpdate: 'ext:portal:entry:update',
  leadDelete: 'ext:portal:lead:delete',
  leadDetail: 'ext:portal:lead:detail',
  leadExport: 'ext:portal:lead:export',
  leadFollow: 'ext:portal:lead:follow',
  leadList: 'ext:portal:lead:list',
  navManage: 'ext:portal:nav:manage',
  previewCreate: 'ext:portal:preview:create',
  siteUpdate: 'ext:portal:site:update',
  siteView: 'ext:portal:site:view',
} as const;

/** 门户服务端独占业务错误码（1:1 对齐后端 `ExtPortalResultCode` `131001~131024` 共 24 项）。 */
export const PORTAL_ERROR_CODES = {
  blockSchemaInvalid: 131_007,
  categoryInUse: 131_008,
  domainInvalidOrOccupied: 131_005,
  downloadNotFound: 131_019,
  entryNotFound: 131_010,
  entryPublishStateInvalid: 131_011,
  entrySlugDuplicate: 131_009,
  leadAssigneeInvalid: 131_017,
  leadCaptchaInvalid: 131_012,
  leadContactRateLimited: 131_015,
  leadContactRequired: 131_014,
  leadDisabled: 131_013,
  leadStateInvalid: 131_016,
  localeNotEnabled: 131_004,
  mediaSizeExceeded: 131_021,
  mediaTypeNotAllowed: 131_020,
  navConstraintViolated: 131_023,
  previewTokenInvalid: 131_018,
  primaryDomainDeleteForbidden: 131_006,
  siteCodeInvalidOrDuplicate: 131_024,
  siteMaintenance: 131_002,
  siteNotFound: 131_001,
  tenantUnavailable: 131_003,
  urlPolicyViolated: 131_022,
} as const;

/** 门户错误码的面向运营人员中文兜底文案（完整覆盖 `131001~131024`）。 */
export const PORTAL_ERROR_TIPS: Record<number, string> = {
  [PORTAL_ERROR_CODES.blockSchemaInvalid]:
    '首页区块类型不支持或配置结构、条目数量与必填 CTA 校验未通过',
  [PORTAL_ERROR_CODES.categoryInUse]:
    '该分类下仍存在子分类或已关联内容/公开资料，请先清理或迁移后再删除',
  [PORTAL_ERROR_CODES.domainInvalidOrOccupied]:
    '域名格式不合法、命中禁绑规则或已被其他站点占用，请更换后重试',
  [PORTAL_ERROR_CODES.downloadNotFound]: '公开资料不存在或已下线',
  [PORTAL_ERROR_CODES.entryNotFound]:
    '内容条目不存在、未发布或缺少目标语种译文',
  [PORTAL_ERROR_CODES.entryPublishStateInvalid]:
    '发布状态流转不合法，或定时发布时间未晚于当前时间',
  [PORTAL_ERROR_CODES.entrySlugDuplicate]:
    '同内容类型下该 URL 标识（Slug）已存在，请调整后保存',
  [PORTAL_ERROR_CODES.leadAssigneeInvalid]:
    '所选跟进人或通知接收人不存在、已停用或不属于当前租户，请重新选择',
  [PORTAL_ERROR_CODES.leadCaptchaInvalid]:
    '图形验证码错误或已失效，请刷新后重试',
  [PORTAL_ERROR_CODES.leadContactRateLimited]:
    '同一联系方式短时间内提交过于频繁，请稍后再试',
  [PORTAL_ERROR_CODES.leadContactRequired]: '联系电话与企业邮箱至少填写一项',
  [PORTAL_ERROR_CODES.leadDisabled]: '当前站点暂未开放商务留资功能',
  [PORTAL_ERROR_CODES.leadStateInvalid]: '留资线索不存在或跟进状态流转不合法',
  [PORTAL_ERROR_CODES.localeNotEnabled]: '当前站点未启用所请求的语种',
  [PORTAL_ERROR_CODES.mediaSizeExceeded]:
    '上传文件体积超出上限（图片 ≤ 5MB，公开资料 ≤ 50MB），请压缩后重试',
  [PORTAL_ERROR_CODES.mediaTypeNotAllowed]:
    '文件类型不在白名单内、禁止上传裸 SVG 或文件头魔数校验未通过',
  [PORTAL_ERROR_CODES.navConstraintViolated]:
    '导航节点存在子节点禁止删除，或已超出两级导航层级上限',
  [PORTAL_ERROR_CODES.previewTokenInvalid]:
    '草稿预览令牌无效、已过期或与预览目标不匹配，请重新签发',
  [PORTAL_ERROR_CODES.primaryDomainDeleteForbidden]:
    '当前站点仍绑定其他域名，请先将其他域名切换为主域名后再删除原主域名',
  [PORTAL_ERROR_CODES.siteCodeInvalidOrDuplicate]:
    '站点编码格式不合法或已被其他站点占用，请调整后重试',
  [PORTAL_ERROR_CODES.siteMaintenance]: '门户站点正在维护中，请稍后访问',
  [PORTAL_ERROR_CODES.siteNotFound]: '门户站点不存在或域名未绑定',
  [PORTAL_ERROR_CODES.tenantUnavailable]:
    '站点所属租户不可用、已过期或未授权门户服务',
  [PORTAL_ERROR_CODES.urlPolicyViolated]:
    '链接协议不安全或尝试持久化临时预签名地址，仅允许站内 / 路径或 http(s):// 链接',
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

/** 格式化文件体积（B / KB / MB，兼容后端 Long 序列化为字符串）。 */
export function formatPortalFileSize(
  bytes: null | number | string = 0,
): string {
  const size = Number(bytes ?? 0);
  if (!Number.isFinite(size) || size <= 0) {
    return '0 B';
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

/** 校验门户 URL 安全性：允许空值（可选字段）、站内 `/` 路径（禁协议相对 `//`）、锚点 `#` 或 `http(s)://`，禁止 `javascript:`/`data:`/`vbscript:`。 */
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
  if (trimmed.startsWith('//')) {
    return '禁止填写协议相对链接（//），请使用站内 / 路径或完整 https:// 链接';
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    /^https?:\/\//i.test(trimmed)
  ) {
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

function resolveShowcaseCtaHref(blockType: PortalBlockType): string {
  if (blockType === 'products_showcase') {
    return '/products';
  }
  if (blockType === 'cases_showcase') {
    return '/cases';
  }
  return '/news';
}

/** 构造指定区块类型的默认多语种 `content` 结构（1:1 对齐后端 `PortalBlockSchemaValidator`）。 */
export function createDefaultPortalBlockContent(
  blockType: PortalBlockType,
): Record<string, unknown> {
  switch (blockType) {
    case 'cases_showcase':
    case 'news_showcase':
    case 'products_showcase': {
      return {
        moreCta: {
          href: resolveShowcaseCtaHref(blockType),
          label: '查看全部',
        },
      };
    }
    case 'cta_banner': {
      return {
        description: '',
        primaryCta: { href: '/contact', label: '预约演示' },
      };
    }
    case 'faq': {
      return {
        items: [{ answer: '', question: '' }],
      };
    }
    case 'features': {
      return {
        items: [
          { description: '', href: '', icon: 'lucide:sparkles', title: '' },
        ],
      };
    }
    case 'hero': {
      return {
        badge: '',
        description: '',
        primaryCta: { href: '/contact', label: '预约演示' },
        secondaryCta: { href: '/docs', label: '产品文档' },
      };
    }
    case 'logo_wall': {
      return {
        items: [{ logoKey: '', name: '', url: '' }],
      };
    }
    case 'stats': {
      return {
        items: [
          { description: '', label: '企业客户', suffix: '+', value: '500' },
        ],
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

/** 构造指定区块类型的默认跨语种 `config` 结构（1:1 对齐后端 `config_json` 契约）。 */
export function createDefaultPortalBlockConfig(
  blockType: PortalBlockType,
): Record<string, unknown> {
  if (
    blockType === 'products_showcase' ||
    blockType === 'cases_showcase' ||
    blockType === 'news_showcase'
  ) {
    return {
      itemIds: [],
      limit: 6,
      mode: 'AUTO',
    };
  }
  if (blockType === 'hero' || blockType === 'cta_banner') {
    return {
      backgroundImageKey: '',
    };
  }
  if (blockType === 'features' || blockType === 'stats') {
    return {
      columns: 3,
    };
  }
  return {};
}

function toTrimmedString(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value).trim();
  }
  return '';
}

function validateBlockCtaRecord(
  cta: unknown,
  fieldLabel: string,
  required: boolean,
): null | string {
  if (cta === undefined || cta === null) {
    return required ? `${fieldLabel} 为必填项，须填写按钮文案与跳转链接` : null;
  }
  if (typeof cta !== 'object' || Array.isArray(cta)) {
    return `${fieldLabel} 格式非法，必须为包含 label 与 href 的对象`;
  }
  const record = cta as Record<string, unknown>;
  const label = toTrimmedString(record.label);
  const href = toTrimmedString(record.href);
  if (!label && !href && !required) {
    return null;
  }
  if (!label || !href) {
    return `${fieldLabel} 必须同时包含非空文案（label）与跳转链接（href）`;
  }
  const urlErr = validatePortalSafeUrl(href, true);
  return urlErr ? `${fieldLabel}${urlErr}` : null;
}

/** 校验单个语种区块的受控结构、条目上下限、必填字段与 URL 安全性（与后端 `131007` / `131022` 对称）。 */
export function validatePortalBlockContent(
  blockType: PortalBlockType,
  content: Record<string, unknown>,
  config: Record<string, unknown>,
): null | string {
  const meta = resolvePortalBlockTypeMeta(blockType);
  if (
    blockType === 'products_showcase' ||
    blockType === 'cases_showcase' ||
    blockType === 'news_showcase'
  ) {
    const limit = Number(config.limit ?? 6);
    if (
      !Number.isFinite(limit) ||
      !Number.isInteger(limit) ||
      (meta.maxItems && (limit < 1 || limit > meta.maxItems))
    ) {
      return `${meta.label} 展示数量（limit）须为 1 ~ ${meta.maxItems ?? 24} 之间的整数`;
    }
    if (config.itemIds !== undefined && !Array.isArray(config.itemIds)) {
      return `${meta.label} 手选条目（itemIds）必须为数组`;
    }
    const itemIds = Array.isArray(config.itemIds) ? config.itemIds : [];
    if (meta.maxItems && itemIds.length > meta.maxItems) {
      return `${meta.label} 手动精选条目不可超过 ${meta.maxItems} 条`;
    }
    const moreErr = validateBlockCtaRecord(
      content.moreCta,
      '查看更多按钮（moreCta）',
      false,
    );
    if (moreErr) {
      return moreErr;
    }
    return null;
  }

  if (blockType === 'cta_banner') {
    const primaryErr = validateBlockCtaRecord(
      content.primaryCta,
      '转化横幅主行动按钮（primaryCta）',
      true,
    );
    if (primaryErr) {
      return primaryErr;
    }
    return validateBlockCtaRecord(
      content.secondaryCta,
      '次行动按钮（secondaryCta）',
      false,
    );
  }

  if (blockType === 'hero') {
    const primaryErr = validateBlockCtaRecord(
      content.primaryCta,
      '主行动按钮（primaryCta）',
      false,
    );
    if (primaryErr) {
      return primaryErr;
    }
    return validateBlockCtaRecord(
      content.secondaryCta,
      '次行动按钮（secondaryCta）',
      false,
    );
  }

  if (
    blockType === 'stats' ||
    blockType === 'features' ||
    blockType === 'logo_wall' ||
    blockType === 'testimonials' ||
    blockType === 'faq'
  ) {
    if (
      (blockType === 'stats' || blockType === 'features') &&
      config.columns !== undefined
    ) {
      const columns = Number(config.columns);
      if (
        !Number.isFinite(columns) ||
        !Number.isInteger(columns) ||
        columns < 2 ||
        columns > 6
      ) {
        return `${meta.label} 桌面网格列数须为 2 ~ 6 之间的整数`;
      }
    }
    const items = Array.isArray(content.items) ? content.items : [];
    if (items.length === 0) {
      return `${meta.label} 至少需要配置 1 项数据`;
    }
    if (meta.maxItems && items.length > meta.maxItems) {
      return `${meta.label} 最多允许配置 ${meta.maxItems} 项，当前为 ${items.length} 项`;
    }
    for (const [idx, rawItem] of items.entries()) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return `${meta.label} 第 ${idx + 1} 项数据结构非法`;
      }
      const row = rawItem as Record<string, unknown>;
      if (
        blockType === 'stats' &&
        (!toTrimmedString(row.label) || !toTrimmedString(row.value))
      ) {
        return `${meta.label} 第 ${idx + 1} 项必须同时填写指标名称与数值`;
      }
      if (blockType === 'features' && !toTrimmedString(row.title)) {
        return `${meta.label} 第 ${idx + 1} 项必须填写特性标题`;
      }
      if (
        blockType === 'logo_wall' &&
        !toTrimmedString(row.name) &&
        !toTrimmedString(row.logoKey)
      ) {
        return `${meta.label} 第 ${idx + 1} 项至少需填写客户名称或上传 Logo`;
      }
      if (
        blockType === 'testimonials' &&
        (!toTrimmedString(row.quote) || !toTrimmedString(row.author))
      ) {
        return `${meta.label} 第 ${idx + 1} 项必须同时填写评价正文与评价人`;
      }
      if (
        blockType === 'faq' &&
        (!toTrimmedString(row.question) || !toTrimmedString(row.answer))
      ) {
        return `${meta.label} 第 ${idx + 1} 项必须同时填写问题与解答`;
      }
      const linkVal = toTrimmedString(row.href) || toTrimmedString(row.url);
      if (linkVal) {
        const urlErr = validatePortalSafeUrl(linkVal, false);
        if (urlErr) {
          return `${meta.label} 第 ${idx + 1} 项${urlErr}`;
        }
      }
    }
  }
  return null;
}

/** 校验整份首页区块保存载荷（跨语种 `config` + 全部提交语种的 `translations`）。 */
export function validatePortalBlockPayload(
  blockType: PortalBlockType,
  config: Record<string, unknown>,
  translations: PortalBlockI18nVO[],
): null | string {
  if (translations.length === 0) {
    return '请至少配置一种语种的区块内容';
  }
  for (const tr of translations) {
    const localeLabel = tr.localeCode || '默认语种';
    const err = validatePortalBlockContent(blockType, tr.content ?? {}, config);
    if (err) {
      return `[${localeLabel}] ${err}`;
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
