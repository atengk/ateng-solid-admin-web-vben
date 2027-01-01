// cspell:words navs fesod
import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import {
  createPageResult,
  requestBlobDownload,
  requestClient,
  saveBlobDownload,
} from '#/api';

/**
 * VBen 端企业官网与多租户 CMS 内容门户管理端 HTTP API 与强类型契约
 * （1:1 对齐服务端 `/admin/ext/portal/**` 全量端点，全部 64 位雪花主外键统一为 `string` 防截断）。
 *
 * @author Ateng
 * @since 2026-12-31
 */

/* ==================== 1. 基础枚举与联合类型 ==================== */

/** 门户站点在线状态（1 正常在线 / 0 维护下线）。 */
export type PortalSiteStatus = 0 | 1;

/** 通用二进制启停标记（0 / 1）。 */
export type PortalBinaryFlag = 0 | 1;

/** 门户默认色模策略。 */
export type PortalColorMode = 'dark' | 'light' | 'system';

/** 门户公开栅格图片目录白名单。 */
export type PortalMediaFolder = 'block' | 'doc' | 'download' | 'entry' | 'site';

/** 门户导航挂载位置。 */
export type PortalNavPosition = 'FOOTER' | 'HEADER';

/** 门户导航链接类型。 */
export type PortalNavLinkType = 'EXTERNAL' | 'GROUP' | 'INTERNAL';

/** 10 类受控首页结构化区块类型白名单。 */
export type PortalBlockType =
  | 'cases_showcase'
  | 'cta_banner'
  | 'faq'
  | 'features'
  | 'hero'
  | 'logo_wall'
  | 'news_showcase'
  | 'products_showcase'
  | 'stats'
  | 'testimonials';

/** 首页区块发布状态。 */
export type PortalBlockStatus = 'DRAFT' | 'PUBLISHED';

/** 门户分类归属域类型（6 类）。 */
export type PortalCategoryType =
  | 'CASE'
  | 'DOC'
  | 'DOWNLOAD'
  | 'NEWS'
  | 'NOTICE'
  | 'PRODUCT';

/** 门户常规内容条目类型（不含帮助文档 DOC）。 */
export type PortalGeneralEntryType =
  | 'CASE'
  | 'NEWS'
  | 'NOTICE'
  | 'PAGE'
  | 'PRODUCT';

/** 门户全部内容条目类型（含 DOC）。 */
export type PortalEntryType = 'DOC' | PortalGeneralEntryType;

/** 门户内容条目发布生命周期状态。 */
export type PortalEntryStatus = 'DRAFT' | 'OFFLINE' | 'PUBLISHED' | 'SCHEDULED';

/** 门户草稿预览目标类型。 */
export type PortalPreviewTargetType = 'ENTRY' | 'HOME';

/** 门户留资线索业务类型。 */
export type PortalLeadType = 'CUSTOM' | 'DEMO' | 'LICENSE' | 'OTHER';

/** 门户留资线索跟进状态。 */
export type PortalLeadStatus = 'CONVERTED' | 'FOLLOWING' | 'INVALID' | 'NEW';

/** 门户留资跟进时间线动作类型。 */
export type PortalLeadActionType =
  | 'ASSIGN'
  | 'CREATE'
  | 'FOLLOW_NOTE'
  | 'STATUS_CHANGE';

/* ==================== 2. 站点配置、域名与导航树契约 ==================== */

/** 站点社媒链接项。 */
export interface PortalSocialLinkItem {
  icon?: null | string;
  label: string;
  url: string;
}

/** 站点多语种文案项。 */
export interface PortalSiteI18nVO {
  contactAddress?: null | string;
  copyrightText?: null | string;
  footerSummary?: null | string;
  localeCode: string;
  seoDescription?: null | string;
  seoKeywords?: null | string;
  seoTitleSuffix?: null | string;
  siteName: string;
  siteTagline?: null | string;
  slogan?: null | string;
}

/** 门户站点管理端详情视图对象。 */
export interface PortalSiteAdminVO {
  contactEmail?: null | string;
  contactPhone?: null | string;
  darkLogoKey?: null | string;
  darkLogoUrl?: null | string;
  defaultColorMode: string;
  defaultLocale: string;
  enabledLocales: string[];
  faviconKey?: null | string;
  faviconUrl?: null | string;
  icpNumber?: null | string;
  icpUrl?: null | string;
  id: string;
  leadMessageReceivers: string[];
  leadMessageTemplateCode?: null | string;
  leadNotifyUserIds: string[];
  logoKey?: null | string;
  logoUrl?: null | string;
  policeNumber?: null | string;
  policeUrl?: null | string;
  primaryDomain?: null | string;
  siteCode: string;
  siteVersion: number;
  socialLinks: PortalSocialLinkItem[];
  status: PortalSiteStatus;
  tenantId: string;
  themePrimaryColor?: null | string;
  translations: PortalSiteI18nVO[];
  updateTime?: null | string;
}

/** 门户站点配置更新请求体。 */
export interface PortalSiteUpdateRequest {
  contactEmail?: null | string;
  contactPhone?: null | string;
  darkLogoKey?: null | string;
  defaultColorMode?: string;
  defaultLocale?: string;
  enabledLocales?: string[];
  faviconKey?: null | string;
  icpNumber?: null | string;
  icpUrl?: null | string;
  leadMessageReceivers?: string[];
  leadMessageTemplateCode?: null | string;
  leadNotifyUserIds?: string[];
  logoKey?: null | string;
  policeNumber?: null | string;
  policeUrl?: null | string;
  siteCode?: string;
  socialLinks?: PortalSocialLinkItem[];
  status?: PortalSiteStatus;
  themePrimaryColor?: null | string;
  translations?: PortalSiteI18nVO[];
}

/** 站点独立域名视图对象。 */
export interface PortalDomainVO {
  createTime?: null | string;
  domain: string;
  id: string;
  primary: boolean;
  remark?: null | string;
  siteId: string;
  status: PortalBinaryFlag;
  updateTime?: null | string;
}

/** 绑定站点独立域名请求体。 */
export interface PortalDomainCreateRequest {
  domain: string;
  primary?: boolean;
  remark?: null | string;
}

/** 页头/页脚两级导航树节点视图对象。 */
export interface PortalNavVO {
  children: PortalNavVO[];
  id: string;
  linkType: string;
  linkUrl?: null | string;
  openNewTab: boolean;
  parentId: string;
  position: string;
  sort: number;
  title?: null | string;
  titleI18n: Record<string, string>;
  visible: boolean;
}

/** 新增/编辑导航节点请求体。 */
export interface PortalNavSaveRequest {
  linkType: PortalNavLinkType;
  linkUrl?: null | string;
  openNewTab?: boolean;
  parentId?: string;
  position: PortalNavPosition;
  sort?: number;
  titleI18n: Record<string, string>;
  visible?: boolean;
}

/** 批量排序通用项。 */
export interface PortalSortItem {
  id: string;
  sort: number;
}

/* ==================== 3. 媒体与 50MB 原始流上传契约 ==================== */

/** 门户公开图片上传成功响应视图。 */
export interface PortalMediaUploadVO {
  fileSize: number;
  mimeType: string;
  objectKey: string;
  previewUrl: string;
}

/** 门户公开资料原始二进制流上传成功响应视图。 */
export interface PortalDownloadUploadVO {
  fileExt: string;
  fileName: string;
  fileSize: number;
  objectKey: string;
  previewUrl: string;
}

/* ==================== 4. 首页受控区块与草稿预览契约 ==================== */

/** 区块多语种译文对象。 */
export interface PortalBlockI18nVO {
  content: Record<string, unknown>;
  localeCode: string;
  subtitle?: null | string;
  title?: null | string;
}

/** 首页结构化区块管理端视图对象。 */
export interface PortalBlockAdminVO {
  blockCode: string;
  blockType: string;
  config: Record<string, unknown>;
  createTime?: null | string;
  enabled: PortalBinaryFlag;
  id: string;
  pageKey: string;
  siteId: string;
  sort: number;
  status: string;
  translations: PortalBlockI18nVO[];
  updateTime?: null | string;
}

/** 首页区块保存请求体。 */
export interface PortalBlockSaveRequest {
  blockCode: string;
  blockType: PortalBlockType;
  config?: Record<string, unknown>;
  enabled?: PortalBinaryFlag;
  pageKey?: string;
  sort?: number;
  translations: PortalBlockI18nVO[];
}

/** 签发草稿预览令牌请求体。 */
export interface PortalPreviewTokenCreateRequest {
  locale?: null | string;
  targetId?: null | string;
  targetType: PortalPreviewTargetType;
}

/** 草稿预览令牌响应视图。 */
export interface PortalPreviewTokenVO {
  expireAt?: null | string;
  previewToken: string;
  suggestedPath: string;
  targetId?: null | string;
  targetType: string;
}

/* ==================== 5. 分类、统一内容与帮助文档契约 ==================== */

/** 门户分类/帮助文档目录视图对象。 */
export interface PortalCategoryVO {
  children: PortalCategoryVO[];
  code: string;
  descI18n: Record<string, string>;
  entryType: string;
  id: string;
  name?: null | string;
  nameI18n: Record<string, string>;
  parentId: string;
  sort: number;
  status: PortalBinaryFlag;
  updateTime?: null | string;
}

/** 分类保存请求体。 */
export interface PortalCategorySaveRequest {
  code: string;
  descI18n?: Record<string, string>;
  entryType: PortalCategoryType;
  nameI18n: Record<string, string>;
  parentId?: string;
  sort?: number;
  status?: PortalBinaryFlag;
}

/** 内容条目多语种译文对象。 */
export interface PortalEntryI18nVO {
  contentMd?: null | string;
  extraI18n?: null | Record<string, unknown>;
  localeCode: string;
  seoDescription?: null | string;
  seoKeywords?: null | string;
  seoTitle?: null | string;
  summary?: null | string;
  title: string;
}

/** 门户统一内容管理端视图对象。 */
export interface PortalEntryAdminVO {
  availableLocales: string[];
  categoryId?: null | string;
  categoryName?: null | string;
  coverKey?: null | string;
  coverUrl?: null | string;
  createTime?: null | string;
  defaultTitle?: null | string;
  entryType: string;
  extra?: null | Record<string, unknown>;
  id: string;
  isFeatured: PortalBinaryFlag;
  isPinned: PortalBinaryFlag;
  publishTime?: null | string;
  slug: string;
  sort: number;
  status: string;
  translations: PortalEntryI18nVO[];
  updateTime?: null | string;
  viewCount: number;
}

/** 内容列表分页查询参数。 */
export interface PortalEntryPageQuery extends PageQuery {
  categoryId?: string;
  entryType?: string;
  featured?: PortalBinaryFlag;
  keyword?: string;
  pinned?: PortalBinaryFlag;
  status?: string;
}

/** 新增/更新内容或帮助文档请求体。 */
export interface PortalEntrySaveRequest {
  categoryId?: null | string;
  coverKey?: null | string;
  entryType?: PortalEntryType;
  extra?: null | Record<string, unknown>;
  isFeatured?: PortalBinaryFlag;
  isPinned?: PortalBinaryFlag;
  slug: string;
  sort?: number;
  translations: PortalEntryI18nVO[];
}

/** 帮助文档树中单篇文档摘要节点。 */
export interface PortalDocTreeDocItem {
  availableLocales: string[];
  categoryId?: null | string;
  id: string;
  slug: string;
  sort: number;
  status: string;
  title: string;
}

/** 帮助文档多级目录树节点视图对象。 */
export interface PortalDocTreeNodeVO {
  categoryId: string;
  children: PortalDocTreeNodeVO[];
  code: string;
  docs: PortalDocTreeDocItem[];
  name: string;
  nameI18n: Record<string, string>;
  parentId: string;
  sort: number;
  status: PortalBinaryFlag;
}

/* ==================== 6. 公开资料下载台账契约 ==================== */

/** 门户公开资料管理端视图对象。 */
export interface PortalDownloadAdminVO {
  categoryId?: null | string;
  categoryName?: null | string;
  coverKey?: null | string;
  coverUrl?: null | string;
  createTime?: null | string;
  defaultTitle?: null | string;
  downloadCount: number;
  fileExt: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  id: string;
  sort: number;
  status: PortalBinaryFlag;
  summaryI18n: Record<string, string>;
  titleI18n: Record<string, string>;
  updateTime?: null | string;
  versionLabel?: null | string;
}

/** 公开资料分页查询参数。 */
export interface PortalDownloadPageQuery extends PageQuery {
  categoryId?: string;
  keyword?: string;
  status?: PortalBinaryFlag;
}

/** 公开资料保存请求体。 */
export interface PortalDownloadSaveRequest {
  categoryId?: null | string;
  coverKey?: null | string;
  fileExt: string;
  fileKey: string;
  fileName: string;
  fileSize: number;
  sort?: number;
  status?: PortalBinaryFlag;
  summaryI18n?: Record<string, string>;
  titleI18n: Record<string, string>;
  versionLabel?: null | string;
}

/* ==================== 7. 商机留资线索与在职选人契约 ==================== */

/** 商机留资列表行视图对象（`phone`/`email` 经服务端脱敏）。 */
export interface PortalLeadPageItemVO {
  assigneeName?: null | string;
  assigneeUserId?: null | string;
  companyName?: null | string;
  contactName: string;
  createTime?: null | string;
  email?: null | string;
  id: string;
  lastFollowTime?: null | string;
  leadType: string;
  phone?: null | string;
  productEntryId?: null | string;
  productSlug?: null | string;
  sourceLocale?: null | string;
  sourcePage?: null | string;
  status: string;
}

/** 商机留资只追加跟进时间线节点。 */
export interface PortalLeadLogVO {
  actionType: string;
  content?: null | string;
  createTime?: null | string;
  fromStatus?: null | string;
  id: string;
  operatorName?: null | string;
  operatorUserId?: null | string;
  toStatus?: null | string;
}

/** 商机留资详情视图对象（按 ADR-0007 返回明文手机/邮箱与完整时间线）。 */
export interface PortalLeadDetailVO {
  assigneeName?: null | string;
  assigneeUserId?: null | string;
  clientIp?: null | string;
  companyName?: null | string;
  contactName: string;
  createTime?: null | string;
  email?: null | string;
  id: string;
  lastFollowTime?: null | string;
  leadType: string;
  logs: PortalLeadLogVO[];
  phone?: null | string;
  productEntryId?: null | string;
  productSlug?: null | string;
  requirement?: null | string;
  sourceLocale?: null | string;
  sourcePage?: null | string;
  status: string;
  updateTime?: null | string;
  utmCampaign?: null | string;
  utmMedium?: null | string;
  utmSource?: null | string;
}

/** 商机留资分页与导出查询参数。 */
export interface PortalLeadPageQuery extends PageQuery {
  assigneeUserId?: string;
  createTimeEnd?: string;
  createTimeStart?: string;
  email?: string;
  keyword?: string;
  leadType?: string;
  phone?: string;
  status?: string;
}

/** 跟进流转与指派在职跟进人请求体。 */
export interface PortalLeadFollowRequest {
  assigneeUserId?: null | string;
  content?: null | string;
  status?: null | PortalLeadStatus;
}

/** 本租户在职正常员工精简选项。 */
export interface PortalRecipientOptionVO {
  deptId?: null | string;
  deptName?: null | string;
  nickname?: null | string;
  userId: string;
  username: string;
}

/* ==================== 8. 内部归一化与防截断辅助 ==================== */

const ADMIN_PORTAL_BASE = '/admin/ext/portal';
const MEDIA_UPLOAD_TIMEOUT_MS = 60_000;
const DOWNLOAD_STREAM_TIMEOUT_MS = 120_000;

function toPrimitiveString(value: unknown): string {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  return '';
}

function toStringId(value: unknown): string {
  return toPrimitiveString(value);
}

function toOptionalStringId(value: unknown): null | string {
  const str = toPrimitiveString(value);
  return str || null;
}

function encodeSegment(id: string): string {
  return encodeURIComponent(id.trim());
}

function formatBatchIds(ids: string[]): string {
  return ids
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => encodeURIComponent(item))
    .join(',');
}

function toNonNegativeNumber(value: unknown): number {
  const num = Number(value ?? 0);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function toBinaryFlag(
  value: unknown,
  fallback: PortalBinaryFlag = 0,
): PortalBinaryFlag {
  if (value === true || Number(value) === 1) {
    return 1;
  }
  if (value === false || Number(value) === 0) {
    return 0;
  }
  return fallback;
}

function normalizeStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const str = toPrimitiveString(val);
    if (val !== null && val !== undefined) {
      result[key] = str;
    }
  }
  return result;
}

function normalizePlainRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  return { ...(raw as Record<string, unknown>) };
}

function normalizeSiteAdmin(raw: PortalSiteAdminVO): PortalSiteAdminVO {
  return {
    ...raw,
    contactEmail: raw.contactEmail ?? null,
    contactPhone: raw.contactPhone ?? null,
    darkLogoKey: raw.darkLogoKey ?? null,
    darkLogoUrl: raw.darkLogoUrl ?? null,
    defaultColorMode: raw.defaultColorMode || 'system',
    defaultLocale: raw.defaultLocale || 'zh-CN',
    enabledLocales:
      Array.isArray(raw.enabledLocales) && raw.enabledLocales.length > 0
        ? raw.enabledLocales.map(String)
        : ['zh-CN'],
    faviconKey: raw.faviconKey ?? null,
    faviconUrl: raw.faviconUrl ?? null,
    icpNumber: raw.icpNumber ?? null,
    icpUrl: raw.icpUrl ?? null,
    id: toStringId(raw.id),
    leadMessageReceivers: Array.isArray(raw.leadMessageReceivers)
      ? raw.leadMessageReceivers.map(String).filter(Boolean)
      : [],
    leadMessageTemplateCode: raw.leadMessageTemplateCode ?? null,
    leadNotifyUserIds: Array.isArray(raw.leadNotifyUserIds)
      ? raw.leadNotifyUserIds.map((item) => toStringId(item)).filter(Boolean)
      : [],
    logoKey: raw.logoKey ?? null,
    logoUrl: raw.logoUrl ?? null,
    policeNumber: raw.policeNumber ?? null,
    policeUrl: raw.policeUrl ?? null,
    primaryDomain: raw.primaryDomain ?? null,
    siteCode: raw.siteCode ?? '',
    siteVersion: raw.siteVersion ?? 1,
    socialLinks: Array.isArray(raw.socialLinks)
      ? raw.socialLinks.map((item) => ({
          icon: item.icon || null,
          label: item.label ?? '',
          url: item.url ?? '',
        }))
      : [],
    status: toBinaryFlag(raw.status, 1),
    tenantId: toStringId(raw.tenantId),
    themePrimaryColor: raw.themePrimaryColor ?? null,
    translations: Array.isArray(raw.translations) ? raw.translations : [],
    updateTime: raw.updateTime ?? null,
  };
}

function normalizeDomain(raw: PortalDomainVO): PortalDomainVO {
  return {
    ...raw,
    createTime: raw.createTime ?? null,
    domain: raw.domain ?? '',
    id: toStringId(raw.id),
    primary: raw.primary ?? false,
    remark: raw.remark ?? null,
    siteId: toStringId(raw.siteId),
    status: toBinaryFlag(raw.status, 1),
    updateTime: raw.updateTime ?? null,
  };
}

function normalizeNav(raw: PortalNavVO): PortalNavVO {
  return {
    ...raw,
    children: Array.isArray(raw.children)
      ? raw.children.map((child) => normalizeNav(child))
      : [],
    id: toStringId(raw.id),
    linkType: raw.linkType || 'INTERNAL',
    linkUrl: raw.linkUrl ?? null,
    openNewTab: raw.openNewTab ?? false,
    parentId: toStringId(raw.parentId) || '0',
    position: raw.position || 'HEADER',
    sort: raw.sort ?? 0,
    title: raw.title ?? null,
    titleI18n: normalizeStringRecord(raw.titleI18n),
    visible: raw.visible ?? true,
  };
}

function normalizeBlock(raw: PortalBlockAdminVO): PortalBlockAdminVO {
  return {
    ...raw,
    blockCode: raw.blockCode || '',
    blockType: raw.blockType || 'hero',
    config: normalizePlainRecord(raw.config),
    createTime: raw.createTime ?? null,
    enabled: toBinaryFlag(raw.enabled, 1),
    id: toStringId(raw.id),
    pageKey: raw.pageKey || 'HOME',
    siteId: toStringId(raw.siteId),
    sort: raw.sort ?? 0,
    status: raw.status || 'DRAFT',
    translations: Array.isArray(raw.translations)
      ? raw.translations.map((tr) => ({
          content: normalizePlainRecord(tr.content),
          localeCode: tr.localeCode || 'zh-CN',
          subtitle: tr.subtitle ?? null,
          title: tr.title ?? null,
        }))
      : [],
    updateTime: raw.updateTime ?? null,
  };
}

function normalizeCategory(raw: PortalCategoryVO): PortalCategoryVO {
  return {
    ...raw,
    children: Array.isArray(raw.children)
      ? raw.children.map((child) => normalizeCategory(child))
      : [],
    code: raw.code ?? '',
    descI18n: normalizeStringRecord(raw.descI18n),
    entryType: raw.entryType || 'PRODUCT',
    id: toStringId(raw.id),
    name: raw.name ?? null,
    nameI18n: normalizeStringRecord(raw.nameI18n),
    parentId: toStringId(raw.parentId) || '0',
    sort: raw.sort ?? 0,
    status: toBinaryFlag(raw.status, 1),
    updateTime: raw.updateTime ?? null,
  };
}

function normalizeEntry(raw: PortalEntryAdminVO): PortalEntryAdminVO {
  return {
    ...raw,
    availableLocales: Array.isArray(raw.availableLocales)
      ? raw.availableLocales.map(String)
      : [],
    categoryId: toOptionalStringId(raw.categoryId),
    categoryName: raw.categoryName ?? null,
    coverKey: raw.coverKey ?? null,
    coverUrl: raw.coverUrl ?? null,
    createTime: raw.createTime ?? null,
    defaultTitle: raw.defaultTitle ?? null,
    entryType: raw.entryType || 'PRODUCT',
    extra: raw.extra ? normalizePlainRecord(raw.extra) : {},
    id: toStringId(raw.id),
    isFeatured: toBinaryFlag(raw.isFeatured, 0),
    isPinned: toBinaryFlag(raw.isPinned, 0),
    publishTime: raw.publishTime ?? null,
    slug: raw.slug ?? '',
    sort: raw.sort ?? 0,
    status: raw.status || 'DRAFT',
    translations: Array.isArray(raw.translations)
      ? raw.translations.map((tr) => ({
          contentMd: tr.contentMd ?? '',
          extraI18n: tr.extraI18n ? normalizePlainRecord(tr.extraI18n) : {},
          localeCode: tr.localeCode || 'zh-CN',
          seoDescription: tr.seoDescription ?? null,
          seoKeywords: tr.seoKeywords ?? null,
          seoTitle: tr.seoTitle ?? null,
          summary: tr.summary ?? null,
          title: tr.title ?? '',
        }))
      : [],
    updateTime: raw.updateTime ?? null,
    viewCount: raw.viewCount ?? 0,
  };
}

function normalizeDocTreeNode(raw: PortalDocTreeNodeVO): PortalDocTreeNodeVO {
  return {
    ...raw,
    categoryId: toStringId(raw.categoryId),
    children: Array.isArray(raw.children)
      ? raw.children.map((child) => normalizeDocTreeNode(child))
      : [],
    code: raw.code ?? '',
    docs: Array.isArray(raw.docs)
      ? raw.docs.map((doc) => ({
          ...doc,
          availableLocales: Array.isArray(doc.availableLocales)
            ? doc.availableLocales.map(String)
            : [],
          categoryId: toOptionalStringId(doc.categoryId),
          id: toStringId(doc.id),
          slug: doc.slug ?? '',
          sort: doc.sort ?? 0,
          status: doc.status || 'DRAFT',
          title: doc.title ?? '',
        }))
      : [],
    name: raw.name ?? '',
    nameI18n: normalizeStringRecord(raw.nameI18n),
    parentId: toStringId(raw.parentId) || '0',
    sort: raw.sort ?? 0,
    status: toBinaryFlag(raw.status, 1),
  };
}

function normalizeDownload(raw: PortalDownloadAdminVO): PortalDownloadAdminVO {
  return {
    ...raw,
    categoryId: toOptionalStringId(raw.categoryId),
    categoryName: raw.categoryName ?? null,
    coverKey: raw.coverKey ?? null,
    coverUrl: raw.coverUrl ?? null,
    createTime: raw.createTime ?? null,
    defaultTitle: raw.defaultTitle ?? null,
    downloadCount: toNonNegativeNumber(raw.downloadCount),
    fileExt: raw.fileExt ?? '',
    fileKey: raw.fileKey ?? '',
    fileName: raw.fileName ?? '',
    fileSize: toNonNegativeNumber(raw.fileSize),
    id: toStringId(raw.id),
    sort: raw.sort ?? 0,
    status: toBinaryFlag(raw.status, 1),
    summaryI18n: normalizeStringRecord(raw.summaryI18n),
    titleI18n: normalizeStringRecord(raw.titleI18n),
    updateTime: raw.updateTime ?? null,
    versionLabel: raw.versionLabel ?? null,
  };
}

function normalizeLeadPageItem(
  raw: PortalLeadPageItemVO,
): PortalLeadPageItemVO {
  return {
    ...raw,
    assigneeName: raw.assigneeName ?? null,
    assigneeUserId: toOptionalStringId(raw.assigneeUserId),
    companyName: raw.companyName ?? null,
    contactName: raw.contactName ?? '',
    createTime: raw.createTime ?? null,
    email: raw.email ?? null,
    id: toStringId(raw.id),
    lastFollowTime: raw.lastFollowTime ?? null,
    leadType: raw.leadType || 'DEMO',
    phone: raw.phone ?? null,
    productEntryId: toOptionalStringId(raw.productEntryId),
    productSlug: raw.productSlug ?? null,
    sourceLocale: raw.sourceLocale ?? null,
    sourcePage: raw.sourcePage ?? null,
    status: raw.status || 'NEW',
  };
}

function normalizeLeadDetail(raw: PortalLeadDetailVO): PortalLeadDetailVO {
  return {
    ...raw,
    assigneeName: raw.assigneeName ?? null,
    assigneeUserId: toOptionalStringId(raw.assigneeUserId),
    clientIp: raw.clientIp ?? null,
    companyName: raw.companyName ?? null,
    contactName: raw.contactName ?? '',
    createTime: raw.createTime ?? null,
    email: raw.email ?? null,
    id: toStringId(raw.id),
    lastFollowTime: raw.lastFollowTime ?? null,
    leadType: raw.leadType || 'DEMO',
    logs: Array.isArray(raw.logs)
      ? raw.logs.map((log) => ({
          ...log,
          actionType: log.actionType || 'FOLLOW_NOTE',
          content: log.content ?? null,
          createTime: log.createTime ?? null,
          fromStatus: log.fromStatus ?? null,
          id: toStringId(log.id),
          operatorName: log.operatorName ?? null,
          operatorUserId: toOptionalStringId(log.operatorUserId),
          toStatus: log.toStatus ?? null,
        }))
      : [],
    phone: raw.phone ?? null,
    productEntryId: toOptionalStringId(raw.productEntryId),
    productSlug: raw.productSlug ?? null,
    requirement: raw.requirement ?? null,
    sourceLocale: raw.sourceLocale ?? null,
    sourcePage: raw.sourcePage ?? null,
    status: raw.status || 'NEW',
    updateTime: raw.updateTime ?? null,
    utmCampaign: raw.utmCampaign ?? null,
    utmMedium: raw.utmMedium ?? null,
    utmSource: raw.utmSource ?? null,
  };
}

function normalizeRecipient(
  raw: PortalRecipientOptionVO,
): PortalRecipientOptionVO {
  return {
    deptId: toOptionalStringId(raw.deptId),
    deptName: raw.deptName ?? null,
    nickname: raw.nickname ?? null,
    userId: toStringId(raw.userId),
    username: raw.username ?? '',
  };
}

/* ==================== 9. 站点、域名与导航接口 ==================== */

/** 获取当前租户站点配置（首次自动幂等懒初始化）。 */
export async function getPortalSiteApi(): Promise<PortalSiteAdminVO> {
  const site = await requestClient.get<PortalSiteAdminVO>(
    `${ADMIN_PORTAL_BASE}/site`,
  );
  return normalizeSiteAdmin(site);
}

/** 更新当前租户站点配置。 */
export async function updatePortalSiteApi(
  data: PortalSiteUpdateRequest,
): Promise<PortalSiteAdminVO> {
  const updated = await requestClient.put<PortalSiteAdminVO>(
    `${ADMIN_PORTAL_BASE}/site`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeSiteAdmin(updated);
}

/** 查询当前站点已绑定的独立域名列表。 */
export async function listPortalDomainsApi(): Promise<PortalDomainVO[]> {
  const list = await requestClient.get<PortalDomainVO[]>(
    `${ADMIN_PORTAL_BASE}/domains`,
  );
  return Array.isArray(list) ? list.map((item) => normalizeDomain(item)) : [];
}

/** 绑定新的独立域名。 */
export async function bindPortalDomainApi(
  data: PortalDomainCreateRequest,
): Promise<PortalDomainVO> {
  const created = await requestClient.post<PortalDomainVO>(
    `${ADMIN_PORTAL_BASE}/domains`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDomain(created);
}

/** 原子切换指定域名为权威主域名。 */
export async function setPortalPrimaryDomainApi(
  id: string,
): Promise<PortalDomainVO> {
  const updated = await requestClient.put<PortalDomainVO>(
    `${ADMIN_PORTAL_BASE}/domains/${encodeSegment(id)}/primary`,
    undefined,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDomain(updated);
}

/** 切换独立域名启用/禁用状态。 */
export async function updatePortalDomainStatusApi(
  id: string,
  status: PortalBinaryFlag,
): Promise<PortalDomainVO> {
  const updated = await requestClient.put<PortalDomainVO>(
    `${ADMIN_PORTAL_BASE}/domains/${encodeSegment(id)}/status`,
    { status },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDomain(updated);
}

/** 解绑删除独立域名（站点存在其他已绑域名时禁止直删主域名）。 */
export async function deletePortalDomainApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_PORTAL_BASE}/domains/${encodeSegment(id)}`,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 查询页头或页脚两级导航树。 */
export async function listPortalNavsApi(
  position?: PortalNavPosition,
): Promise<PortalNavVO[]> {
  const list = await requestClient.get<PortalNavVO[]>(
    `${ADMIN_PORTAL_BASE}/navs`,
    {
      params: position ? { position } : undefined,
    },
  );
  return Array.isArray(list) ? list.map((item) => normalizeNav(item)) : [];
}

/** 新增导航节点。 */
export async function createPortalNavApi(
  data: PortalNavSaveRequest,
): Promise<PortalNavVO> {
  const created = await requestClient.post<PortalNavVO>(
    `${ADMIN_PORTAL_BASE}/navs`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeNav(created);
}

/** 更新导航节点。 */
export async function updatePortalNavApi(
  id: string,
  data: PortalNavSaveRequest,
): Promise<PortalNavVO> {
  const updated = await requestClient.put<PortalNavVO>(
    `${ADMIN_PORTAL_BASE}/navs/${encodeSegment(id)}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeNav(updated);
}

/** 批量调整导航排序。 */
export async function reorderPortalNavsApi(
  items: PortalSortItem[],
): Promise<void> {
  await requestClient.put(`${ADMIN_PORTAL_BASE}/navs/reorder`, { items }, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 删除导航节点。 */
export async function deletePortalNavApi(id: string): Promise<void> {
  await requestClient.delete(`${ADMIN_PORTAL_BASE}/navs/${encodeSegment(id)}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/* ==================== 10. 媒体与 50MB 原始流直传接口 ==================== */

/** 上传门户公开栅格图片（<= 5MB，永久禁裸 SVG）。 */
export async function uploadPortalMediaApi(
  file: File,
  folder: PortalMediaFolder = 'entry',
): Promise<PortalMediaUploadVO> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await requestClient.post<PortalMediaUploadVO>(
    `${ADMIN_PORTAL_BASE}/media/upload`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      params: { folder },
      silentError: true,
      timeout: MEDIA_UPLOAD_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return {
    fileSize: res?.fileSize ?? file.size,
    mimeType: res?.mimeType ?? file.type,
    objectKey: res?.objectKey ?? '',
    previewUrl: res?.previewUrl ?? '',
  };
}

/** 50MB 公开资料原始二进制流直传（`PUT application/octet-stream`，规避 5MB Multipart 限制）。 */
export async function uploadPortalDownloadStreamApi(
  file: File,
  options?: {
    onUploadProgress?: (percent: number, loaded: number, total: number) => void;
    signal?: AbortSignal;
  },
): Promise<PortalDownloadUploadVO> {
  const res = await requestClient.put<PortalDownloadUploadVO>(
    `${ADMIN_PORTAL_BASE}/downloads/upload`,
    file,
    {
      headers: {
        'Content-Type': 'application/octet-stream',
      },
      onUploadProgress: options?.onUploadProgress
        ? (event) => {
            const total = event.total ?? file.size;
            const percent =
              total > 0
                ? Math.min(100, Math.round((event.loaded / total) * 100))
                : 0;
            options.onUploadProgress?.(percent, event.loaded, total);
          }
        : undefined,
      params: { fileName: file.name },
      signal: options?.signal,
      silentError: true,
      timeout: DOWNLOAD_STREAM_TIMEOUT_MS,
    } as AdminRequestConfig,
  );
  return {
    fileExt: res?.fileExt ?? '',
    fileName: res?.fileName ?? file.name,
    fileSize: res?.fileSize ?? file.size,
    objectKey: res?.objectKey ?? '',
    previewUrl: res?.previewUrl ?? '',
  };
}

/* ==================== 11. 首页结构化区块与预览令牌接口 ==================== */

/** 查询首页区块列表。 */
export async function listPortalBlocksApi(params?: {
  blockType?: string;
  pageKey?: string;
  status?: string;
}): Promise<PortalBlockAdminVO[]> {
  const list = await requestClient.get<PortalBlockAdminVO[]>(
    `${ADMIN_PORTAL_BASE}/blocks`,
    { params },
  );
  return Array.isArray(list) ? list.map((item) => normalizeBlock(item)) : [];
}

/** 查询单条首页区块完整详情。 */
export async function getPortalBlockDetailApi(
  id: string,
): Promise<PortalBlockAdminVO> {
  const detail = await requestClient.get<PortalBlockAdminVO>(
    `${ADMIN_PORTAL_BASE}/blocks/${encodeSegment(id)}`,
  );
  return normalizeBlock(detail);
}

/** 新增首页受控结构化区块。 */
export async function createPortalBlockApi(
  data: PortalBlockSaveRequest,
): Promise<PortalBlockAdminVO> {
  const created = await requestClient.post<PortalBlockAdminVO>(
    `${ADMIN_PORTAL_BASE}/blocks`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeBlock(created);
}

/** 更新首页受控结构化区块。 */
export async function updatePortalBlockApi(
  id: string,
  data: PortalBlockSaveRequest,
): Promise<PortalBlockAdminVO> {
  const updated = await requestClient.put<PortalBlockAdminVO>(
    `${ADMIN_PORTAL_BASE}/blocks/${encodeSegment(id)}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeBlock(updated);
}

/** 发布或撤回首页区块（默认 `PUBLISHED`）。 */
export async function publishPortalBlockApi(
  id: string,
  status: PortalBlockStatus = 'PUBLISHED',
): Promise<PortalBlockAdminVO> {
  const updated = await requestClient.put<PortalBlockAdminVO>(
    `${ADMIN_PORTAL_BASE}/blocks/${encodeSegment(id)}/publish`,
    { status },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeBlock(updated);
}

/** 切换首页区块显隐状态。 */
export async function updatePortalBlockEnabledApi(
  id: string,
  enabled: PortalBinaryFlag,
): Promise<PortalBlockAdminVO> {
  const updated = await requestClient.put<PortalBlockAdminVO>(
    `${ADMIN_PORTAL_BASE}/blocks/${encodeSegment(id)}/enabled`,
    { enabled },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeBlock(updated);
}

/** 批量调整首页区块排序。 */
export async function reorderPortalBlocksApi(
  items: PortalSortItem[],
): Promise<void> {
  await requestClient.put(`${ADMIN_PORTAL_BASE}/blocks/reorder`, { items }, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 物理删除首页区块。 */
export async function deletePortalBlockApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_PORTAL_BASE}/blocks/${encodeSegment(id)}`,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 签发 10 分钟可重复刷新只读草稿预览令牌（`ptk_`）。 */
export async function createPortalPreviewTokenApi(
  data: PortalPreviewTokenCreateRequest,
): Promise<PortalPreviewTokenVO> {
  const vo = await requestClient.post<PortalPreviewTokenVO>(
    `${ADMIN_PORTAL_BASE}/preview-token`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return {
    expireAt: vo?.expireAt ?? null,
    previewToken: vo?.previewToken ?? '',
    suggestedPath: vo?.suggestedPath ?? '',
    targetId: toOptionalStringId(vo?.targetId),
    targetType: vo?.targetType || data.targetType,
  };
}

/* ==================== 12. 分类、统一内容与帮助文档接口 ==================== */

/** 查询分类列表或递归目录树。 */
export async function listPortalCategoriesApi(
  entryType?: PortalCategoryType,
  tree = true,
): Promise<PortalCategoryVO[]> {
  const list = await requestClient.get<PortalCategoryVO[]>(
    `${ADMIN_PORTAL_BASE}/categories`,
    {
      params: { entryType, tree },
    },
  );
  return Array.isArray(list) ? list.map((item) => normalizeCategory(item)) : [];
}

/** 新增分类或帮助文档目录节点。 */
export async function createPortalCategoryApi(
  data: PortalCategorySaveRequest,
): Promise<PortalCategoryVO> {
  const created = await requestClient.post<PortalCategoryVO>(
    `${ADMIN_PORTAL_BASE}/categories`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeCategory(created);
}

/** 更新分类或帮助文档目录节点。 */
export async function updatePortalCategoryApi(
  id: string,
  data: PortalCategorySaveRequest,
): Promise<PortalCategoryVO> {
  const updated = await requestClient.put<PortalCategoryVO>(
    `${ADMIN_PORTAL_BASE}/categories/${encodeSegment(id)}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeCategory(updated);
}

/** 删除分类（在用时返回 `131008` 拦截）。 */
export async function deletePortalCategoryApi(id: string): Promise<void> {
  await requestClient.delete(
    `${ADMIN_PORTAL_BASE}/categories/${encodeSegment(id)}`,
    { silentError: true } as AdminRequestConfig,
  );
}

/** 分页查询统一门户内容列表（不含 DOC）。 */
export async function getPortalEntryPageApi(
  params?: PortalEntryPageQuery,
): Promise<PageResult<PortalEntryAdminVO>> {
  const page = await requestClient.get<PageResult<PortalEntryAdminVO>>(
    `${ADMIN_PORTAL_BASE}/entries/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeEntry(item))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询单条内容完整详情。 */
export async function getPortalEntryDetailApi(
  id: string,
): Promise<PortalEntryAdminVO> {
  const detail = await requestClient.get<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/entries/${encodeSegment(id)}`,
  );
  return normalizeEntry(detail);
}

/** 新增内容条目。 */
export async function createPortalEntryApi(
  data: PortalEntrySaveRequest,
): Promise<PortalEntryAdminVO> {
  const created = await requestClient.post<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/entries`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(created);
}

/** 更新内容条目。 */
export async function updatePortalEntryApi(
  id: string,
  data: PortalEntrySaveRequest,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/entries/${encodeSegment(id)}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 立即发布或定时发布内容条目。 */
export async function publishPortalEntryApi(
  id: string,
  publishTime?: null | string,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/entries/${encodeSegment(id)}/publish`,
    publishTime ? { publishTime } : {},
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 下线内容条目。 */
export async function offlinePortalEntryApi(
  id: string,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/entries/${encodeSegment(id)}/offline`,
    undefined,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 批量删除内容条目。 */
export async function deletePortalEntriesApi(ids: string[]): Promise<void> {
  const pathIds = formatBatchIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`${ADMIN_PORTAL_BASE}/entries/${pathIds}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 查询多级帮助文档目录树与各目录下文档列表（独立 `ext:portal:doc:list` 权限）。 */
export async function getPortalDocTreeApi(): Promise<PortalDocTreeNodeVO[]> {
  const list = await requestClient.get<PortalDocTreeNodeVO[]>(
    `${ADMIN_PORTAL_BASE}/docs/tree`,
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeDocTreeNode(item))
    : [];
}

/** 查询单篇帮助文档详情。 */
export async function getPortalDocDetailApi(
  id: string,
): Promise<PortalEntryAdminVO> {
  const detail = await requestClient.get<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/docs/${encodeSegment(id)}`,
  );
  return normalizeEntry(detail);
}

/** 新增帮助文档。 */
export async function createPortalDocApi(
  data: PortalEntrySaveRequest,
): Promise<PortalEntryAdminVO> {
  const created = await requestClient.post<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/docs`,
    { ...data, entryType: 'DOC' },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(created);
}

/** 更新帮助文档。 */
export async function updatePortalDocApi(
  id: string,
  data: PortalEntrySaveRequest,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/docs/${encodeSegment(id)}`,
    { ...data, entryType: 'DOC' },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 立即发布或定时发布帮助文档。 */
export async function publishPortalDocApi(
  id: string,
  publishTime?: null | string,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/docs/${encodeSegment(id)}/publish`,
    publishTime ? { publishTime } : {},
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 下线帮助文档。 */
export async function offlinePortalDocApi(
  id: string,
): Promise<PortalEntryAdminVO> {
  const updated = await requestClient.put<PortalEntryAdminVO>(
    `${ADMIN_PORTAL_BASE}/docs/${encodeSegment(id)}/offline`,
    undefined,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeEntry(updated);
}

/** 删除帮助文档。 */
export async function deletePortalDocApi(id: string): Promise<void> {
  await requestClient.delete(`${ADMIN_PORTAL_BASE}/docs/${encodeSegment(id)}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/* ==================== 13. 公开资料下载台账接口 ==================== */

/** 分页查询门户公开资料台账。 */
export async function getPortalDownloadPageApi(
  params?: PortalDownloadPageQuery,
): Promise<PageResult<PortalDownloadAdminVO>> {
  const page = await requestClient.get<PageResult<PortalDownloadAdminVO>>(
    `${ADMIN_PORTAL_BASE}/downloads/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeDownload(item))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询单条公开资料台账详情。 */
export async function getPortalDownloadDetailApi(
  id: string,
): Promise<PortalDownloadAdminVO> {
  const detail = await requestClient.get<PortalDownloadAdminVO>(
    `${ADMIN_PORTAL_BASE}/downloads/${encodeSegment(id)}`,
  );
  return normalizeDownload(detail);
}

/** 新增公开资料台账。 */
export async function createPortalDownloadApi(
  data: PortalDownloadSaveRequest,
): Promise<PortalDownloadAdminVO> {
  const created = await requestClient.post<PortalDownloadAdminVO>(
    `${ADMIN_PORTAL_BASE}/downloads`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDownload(created);
}

/** 更新公开资料台账。 */
export async function updatePortalDownloadApi(
  id: string,
  data: PortalDownloadSaveRequest,
): Promise<PortalDownloadAdminVO> {
  const updated = await requestClient.put<PortalDownloadAdminVO>(
    `${ADMIN_PORTAL_BASE}/downloads/${encodeSegment(id)}`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDownload(updated);
}

/** 切换公开资料上下线状态。 */
export async function updatePortalDownloadStatusApi(
  id: string,
  status: PortalBinaryFlag,
): Promise<PortalDownloadAdminVO> {
  const updated = await requestClient.put<PortalDownloadAdminVO>(
    `${ADMIN_PORTAL_BASE}/downloads/${encodeSegment(id)}/status`,
    { status },
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeDownload(updated);
}

/** 批量删除公开资料台账。 */
export async function deletePortalDownloadsApi(ids: string[]): Promise<void> {
  const pathIds = formatBatchIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`${ADMIN_PORTAL_BASE}/downloads/${pathIds}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/* ==================== 14. 商机留资线索与在职选人接口 ==================== */

/** 分页查询商机留资台账（列表联系字段脱敏，支持完整手机/邮箱精确查询）。 */
export async function getPortalLeadPageApi(
  params?: PortalLeadPageQuery,
): Promise<PageResult<PortalLeadPageItemVO>> {
  const page = await requestClient.get<PageResult<PortalLeadPageItemVO>>(
    `${ADMIN_PORTAL_BASE}/leads/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((item) => normalizeLeadPageItem(item))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 查询商机留资详情（返回明文联系信息与完整只追加跟进时间线）。 */
export async function getPortalLeadDetailApi(
  id: string,
): Promise<PortalLeadDetailVO> {
  const detail = await requestClient.get<PortalLeadDetailVO>(
    `${ADMIN_PORTAL_BASE}/leads/${encodeSegment(id)}`,
  );
  return normalizeLeadDetail(detail);
}

/** 跟进状态流转、指派跟进人并追加跟进日志。 */
export async function followPortalLeadApi(
  id: string,
  data: PortalLeadFollowRequest,
): Promise<PortalLeadDetailVO> {
  const updated = await requestClient.post<PortalLeadDetailVO>(
    `${ADMIN_PORTAL_BASE}/leads/${encodeSegment(id)}/follow`,
    data,
    { silentError: true } as AdminRequestConfig,
  );
  return normalizeLeadDetail(updated);
}

/** 批量逻辑删除商机留资线索。 */
export async function deletePortalLeadsApi(ids: string[]): Promise<void> {
  const pathIds = formatBatchIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`${ADMIN_PORTAL_BASE}/leads/${pathIds}`, {
    silentError: true,
  } as AdminRequestConfig);
}

/** 流式导出 Fesod 脱敏商机留资 Excel（支持 Blob 双态 JSON 异常嗅探与安全文件名落盘）。 */
export async function exportPortalLeadsExcelApi(
  params?: PortalLeadPageQuery,
): Promise<string> {
  const fallbackName = '门户留资线索.xlsx';
  const result = await requestBlobDownload(
    'GET',
    `${ADMIN_PORTAL_BASE}/leads/export`,
    fallbackName,
    {
      config: {
        params: params ? { ...params } : undefined,
      },
    },
  );
  return saveBlobDownload(result, fallbackName);
}

/** 查询当前租户在职正常员工精简下拉选项（供站内信接收人与线索跟进人选择）。 */
export async function listPortalRecipientsApi(
  keyword?: string,
  limit = 50,
): Promise<PortalRecipientOptionVO[]> {
  const list = await requestClient.get<PortalRecipientOptionVO[]>(
    `${ADMIN_PORTAL_BASE}/recipients`,
    {
      params: {
        keyword: keyword?.trim() || undefined,
        limit,
      },
    },
  );
  return Array.isArray(list)
    ? list.map((item) => normalizeRecipient(item))
    : [];
}
