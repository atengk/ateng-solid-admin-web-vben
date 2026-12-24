import type { AdminRequestConfig, PageQuery, PageResult } from '#/api';

import { createPageResult, requestClient } from '#/api';

/**
 * VBen 精简示范精品商城管理台 HTTP API 与强类型契约（1:1 对齐 `/admin/ext/mall/**` 全量 28 个运营端点）。
 * 全部雪花主外键 ID 与 tenantId 统一声明为 string 并在出参归一化层防截断。
 *
 * @author Ateng
 * @since 2026-12-25
 */

/** 通用二进制开关标记（0 否 / 1 是）。 */
export type MallBinaryFlag = 0 | 1;

/** 通用启停状态（0 启用 / 1 停用）。 */
export type MallBinaryStatus = 0 | 1;

/** 公开运营素材目录白名单。 */
export type MallMediaFolder = 'banner' | 'category' | 'product' | 'sku';

/** 轮播图站内白名单跳转类型。 */
export type MallBannerLinkType = 'CATEGORY' | 'NONE' | 'PRODUCT';

/** 商品上架状态枚举。 */
export type MallSaleStatus = 'DRAFT' | 'OFF_SALE' | 'ON_SALE';

/** 商品规格模式枚举。 */
export type MallSpecMode = 'MULTI' | 'SINGLE';

/** SKU 快捷调整库存模式。 */
export type MallStockAdjustMode = 'DECREASE' | 'INCREASE' | 'SET';

/** 纯结构化商品详情块类型（严禁 HTML）。 */
export type MallDetailBlockType = 'IMAGE' | 'TEXT';

/** 商城订单五项主状态。 */
export type MallOrderStatus =
  | 'CLOSED'
  | 'COMPLETED'
  | 'PENDING_PAY'
  | 'PENDING_SHIP'
  | 'SHIPPED';

/** 商城订单正交售后聚合状态。 */
export type MallOrderAfterSaleStatus = 'IN_PROGRESS' | 'NONE' | 'REFUNDED';

/** 整单售后类型。 */
export type MallAfterSaleType = 'REFUND_ONLY' | 'RETURN_REFUND';

/** 售后单生命周期状态。 */
export type MallAfterSaleStatus =
  | 'APPLIED'
  | 'APPROVED'
  | 'CANCELED'
  | 'REFUNDED'
  | 'REFUNDING'
  | 'REJECTED';

/** 公开素材上传响应视图（objectKey 为入库唯一真源，url 仅供前端预览）。 */
export interface MallMediaUploadVO {
  objectKey: string;
  url: string;
}

/** 通用启停状态更新请求参数。 */
export interface MallStatusUpdateRequest {
  status: MallBinaryStatus;
}

/** 后台首页轮播分页查询参数。 */
export interface MallBannerPageQuery extends PageQuery {
  linkType?: MallBannerLinkType;
  status?: MallBinaryStatus;
  title?: string;
}

/** 后台首页轮播视图对象（imageKey 为持久化对象键，imageUrl 为当前可预览地址）。 */
export interface MallBannerVO {
  createTime: string;
  id: string;
  imageKey: string;
  imageUrl: string;
  linkTarget?: null | string;
  linkType: string;
  sort: number;
  status: MallBinaryStatus;
  title: string;
  updateTime: string;
}

/** 后台首页轮播新增/编辑请求参数（imageUrl 传持久化对象键或 HTTPS 外链）。 */
export interface MallBannerSaveRequest {
  imageUrl: string;
  linkTarget?: null | string;
  linkType: MallBannerLinkType;
  sort?: number;
  status?: MallBinaryStatus;
  title: string;
}

/** 后台两级商品分类树节点视图对象。 */
export interface MallCategoryTreeVO {
  categoryName: string;
  children: MallCategoryTreeVO[];
  iconKey?: null | string;
  iconUrl?: null | string;
  id: string;
  parentId: string;
  sort: number;
  status: MallBinaryStatus;
}

/** 后台两级商品分类新增/编辑请求参数（iconUrl 传持久化对象键或 HTTPS 外链）。 */
export interface MallCategorySaveRequest {
  categoryName: string;
  iconUrl?: null | string;
  parentId?: null | string;
  sort?: number;
  status?: MallBinaryStatus;
}

/** 商品多规格维度定义 DTO。 */
export interface MallSpecGroupDTO {
  name: string;
  values: string[];
}

/** 商品 SKU 单个规格键值项 DTO。 */
export interface MallSpecValueDTO {
  name: string;
  value: string;
}

/** 纯结构化商品详情块保存入参（IMAGE 块 imageUrl 传持久化对象键或 HTTPS 外链）。 */
export interface MallDetailBlockDTO {
  caption?: null | string;
  content?: null | string;
  imageUrl?: null | string;
  type: MallDetailBlockType;
}

/** 纯结构化商品详情块查询视图（IMAGE 块同时返回 imageKey 与可预览 imageUrl）。 */
export interface MallDetailBlockVO {
  caption?: null | string;
  content?: null | string;
  imageKey?: null | string;
  imageUrl?: null | string;
  type: string;
}

/** 后台商品规格 SKU 视图对象。 */
export interface MallSkuVO {
  id: string;
  imageKey?: null | string;
  imageUrl?: null | string;
  marketPrice?: null | number;
  price: number;
  skuCode: string;
  soldCount: number;
  specLabel: string;
  specValues: MallSpecValueDTO[];
  spuId: string;
  status: MallBinaryStatus;
  stock: number;
}

/** 后台商品聚合提交单个 SKU 保存项 DTO（编辑传入 id 时服务端严格保留历史库存与销量）。 */
export interface MallSkuSaveItemDTO {
  id?: string;
  imageUrl?: null | string;
  marketPrice?: null | number;
  price: number;
  skuCode?: null | string;
  specLabel?: null | string;
  specValues?: MallSpecValueDTO[];
  status?: MallBinaryStatus;
  stock?: number;
}

/** 后台商品分页查询参数。 */
export interface MallProductPageQuery extends PageQuery {
  categoryId?: string;
  isRecommended?: MallBinaryFlag;
  keyword?: string;
  saleStatus?: MallSaleStatus;
}

/** 后台商品分页列表行视图对象。 */
export interface MallProductPageItemVO {
  categoryId: string;
  categoryName: string;
  coverKey: string;
  coverUrl: string;
  createTime: string;
  id: string;
  isRecommended: MallBinaryFlag;
  maxPrice: number;
  minPrice: number;
  salesCount: number;
  saleStatus: string;
  sort: number;
  specMode: string;
  spuCode: string;
  spuName: string;
  subtitle?: null | string;
  totalStock: number;
  updateTime: string;
}

/** 后台商品 SPU 与全量 SKU 聚合详情视图对象。 */
export interface MallProductDetailVO {
  categoryId: string;
  categoryName: string;
  coverKey: string;
  coverUrl: string;
  createTime: string;
  detailBlocks: MallDetailBlockVO[];
  id: string;
  isRecommended: MallBinaryFlag;
  maxPrice: number;
  minPrice: number;
  salesCount: number;
  saleStatus: string;
  skus: MallSkuVO[];
  sliderImageKeys: string[];
  sliderImages: string[];
  sort: number;
  specMode: string;
  specSchema: MallSpecGroupDTO[];
  spuCode: string;
  spuName: string;
  subtitle?: null | string;
  updateTime: string;
}

/** 后台商品 SPU 与 SKU 单事务聚合保存请求参数。 */
export interface MallProductSaveRequest {
  categoryId: string;
  coverUrl: string;
  detailBlocks?: MallDetailBlockDTO[];
  isRecommended?: MallBinaryFlag;
  saleStatus?: MallSaleStatus;
  skus: MallSkuSaveItemDTO[];
  sliderImages?: string[];
  sort?: number;
  specMode: MallSpecMode;
  specSchema?: MallSpecGroupDTO[];
  spuCode?: null | string;
  spuName: string;
  subtitle?: null | string;
}

/** 后台商品上下架状态切换请求参数。 */
export interface MallProductStatusRequest {
  saleStatus: MallSaleStatus;
}

/** 后台 SKU 快捷调库存请求参数。 */
export interface MallSkuStockAdjustRequest {
  mode: MallStockAdjustMode;
  quantity: number;
}

/** 商城后台详情内嵌的会员只读摘要（对齐 MemberSummaryDTO）。 */
export interface MallMemberSummaryVO {
  avatarUrl?: null | string;
  gender?: null | number;
  lastLoginTime?: null | string;
  memberId: string;
  memberNo: string;
  nickname: string;
  phone?: null | string;
  registerChannel?: null | string;
  status?: null | number;
  tenantId: string;
}

/** 商城订单明细不可变快照视图对象。 */
export interface MallOrderItemVO {
  id: string;
  imageKey: string;
  imageUrl: string;
  qty: number;
  skuId: string;
  specLabel: string;
  spuId: string;
  spuName: string;
  subtotal: number;
  unitPrice: number;
}

/** 订单详情内嵌的关联售后记录摘要视图对象。 */
export interface MallOrderAfterSaleSummaryVO {
  afterSaleNo: string;
  afterSaleType: string;
  createTime: string;
  id: string;
  refundAmount: number;
  status: string;
}

/** 后台商城订单分页查询参数（receiverPhone 仅支持完整 11 位精确匹配）。 */
export interface MallOrderAdminPageQuery extends PageQuery {
  afterSaleStatus?: MallOrderAfterSaleStatus;
  createTimeEnd?: string;
  createTimeStart?: string;
  orderNo?: string;
  payAnomaly?: MallBinaryFlag;
  receiverPhone?: string;
  status?: MallOrderStatus;
}

/** 后台商城订单分页列表行视图对象（receiverPhone 由服务端动态脱敏）。 */
export interface MallOrderAdminPageItemVO {
  afterSaleStatus: string;
  closeReason?: null | string;
  closeTime?: null | string;
  createTime: string;
  expireTime?: null | string;
  firstItemImageUrl?: null | string;
  firstItemName?: null | string;
  freightAmount: number;
  goodsAmount: number;
  id: string;
  itemCount: number;
  memberId: string;
  memberNickname?: null | string;
  memberNo?: null | string;
  merchantRemark?: null | string;
  orderNo: string;
  payAmount: number;
  payAnomaly: MallBinaryFlag;
  payChannel?: null | string;
  payOrderNo?: null | string;
  payTime?: null | string;
  receiverName: string;
  receiverPhone?: null | string;
  receiveTime?: null | string;
  shipCompany?: null | string;
  shipNo?: null | string;
  shipTime?: null | string;
  status: string;
}

/** 后台商城订单详情视图对象（遵循 ADR-0007 返回明文 receiverPhone 与不可变明细快照）。 */
export interface MallOrderAdminDetailVO {
  afterSales: MallOrderAfterSaleSummaryVO[];
  afterSaleStatus: string;
  buyerRemark?: null | string;
  closeReason?: null | string;
  closeTime?: null | string;
  createTime: string;
  expireTime?: null | string;
  freightAmount: number;
  goodsAmount: number;
  id: string;
  items: MallOrderItemVO[];
  member?: MallMemberSummaryVO | null;
  memberId: string;
  merchantRemark?: null | string;
  orderNo: string;
  payAmount: number;
  payAnomaly: MallBinaryFlag;
  payChannel?: null | string;
  payOrderNo?: null | string;
  payTime?: null | string;
  receiverAddress: string;
  receiverName: string;
  receiverPhone?: null | string;
  receiverRegion: string;
  receiveTime?: null | string;
  shipCompany?: null | string;
  shipNo?: null | string;
  shipTime?: null | string;
  status: string;
  updateTime?: null | string;
}

/** 后台订单发货与已发货态修正物流请求参数。 */
export interface MallOrderShipRequest {
  shipCompany: string;
  shipNo: string;
}

/** 后台更新订单商家备注请求参数。 */
export interface MallOrderRemarkRequest {
  merchantRemark?: null | string;
}

/** 后台售后退款台账分页查询参数。 */
export interface MallAfterSaleAdminPageQuery extends PageQuery {
  afterSaleNo?: string;
  afterSaleType?: MallAfterSaleType;
  createTimeEnd?: string;
  createTimeStart?: string;
  orderNo?: string;
  status?: MallAfterSaleStatus;
}

/** 后台售后退款分页列表行视图对象。 */
export interface MallAfterSaleAdminPageItemVO {
  afterSaleNo: string;
  afterSaleType: string;
  auditTime?: null | string;
  createTime: string;
  id: string;
  memberId: string;
  memberNickname?: null | string;
  memberNo?: null | string;
  orderId: string;
  orderNo: string;
  payRefundNo?: null | string;
  reason: string;
  refundAmount: number;
  refundFailReason?: null | string;
  refundTime?: null | string;
  retrySeq: number;
  returnCompany?: null | string;
  returnNo?: null | string;
  status: string;
}

/** 后台售后退款详情视图对象（含 2 小时 inline 预签名私有凭证与订单明文快照）。 */
export interface MallAfterSaleAdminDetailVO {
  afterSaleNo: string;
  afterSaleType: string;
  auditRemark?: null | string;
  auditTime?: null | string;
  createTime: string;
  description?: null | string;
  evidenceKeys: string[];
  evidenceUrls: string[];
  id: string;
  items: MallOrderItemVO[];
  member?: MallMemberSummaryVO | null;
  memberId: string;
  orderId: string;
  orderNo: string;
  orderStatus?: null | string;
  outRefundBizNo?: null | string;
  payChannel?: null | string;
  payOrderNo?: null | string;
  payRefundNo?: null | string;
  payTime?: null | string;
  reason: string;
  receiverAddress?: null | string;
  receiverName?: null | string;
  receiverPhone?: null | string;
  receiverRegion?: null | string;
  receiveTime?: null | string;
  refundAmount: number;
  refundFailReason?: null | string;
  refundTime?: null | string;
  retrySeq: number;
  returnCompany?: null | string;
  returnInstructions?: null | string;
  returnNo?: null | string;
  shipCompany?: null | string;
  shipNo?: null | string;
  shipTime?: null | string;
  status: string;
  updateTime?: null | string;
}

/** 后台售后申请审核请求参数。 */
export interface MallAfterSaleAuditRequest {
  approved: boolean;
  auditRemark?: null | string;
  returnInstructions?: null | string;
}

const ADMIN_MALL_BASE = '/admin/ext/mall';
const MEDIA_BASE = `${ADMIN_MALL_BASE}/media`;
const BANNERS_BASE = `${ADMIN_MALL_BASE}/banners`;
const CATEGORIES_BASE = `${ADMIN_MALL_BASE}/categories`;
const PRODUCTS_BASE = `${ADMIN_MALL_BASE}/products`;
const ORDERS_BASE = `${ADMIN_MALL_BASE}/orders`;
const AFTER_SALES_BASE = `${ADMIN_MALL_BASE}/after-sales`;

const SILENT_ERROR_CONFIG: AdminRequestConfig = { silentError: true };

function toStringId(value: unknown): string {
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

function toNumberValue(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNullableNumber(value: unknown): null | number {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toBinaryFlag(value: unknown): MallBinaryFlag {
  return Number(value) === 1 ? 1 : 0;
}

function toBinaryStatus(value: unknown): MallBinaryStatus {
  return Number(value) === 1 ? 1 : 0;
}

function encodeIdSegment(id: string): string {
  return encodeURIComponent(id.trim());
}

function normalizeBanner(item: MallBannerVO): MallBannerVO {
  return {
    ...item,
    createTime: item.createTime ?? '',
    id: toStringId(item.id),
    imageKey: item.imageKey ?? '',
    imageUrl: item.imageUrl ?? '',
    linkTarget:
      item.linkTarget !== null && item.linkTarget !== undefined
        ? toStringId(item.linkTarget)
        : null,
    linkType: item.linkType ?? 'NONE',
    sort: toNumberValue(item.sort, 0),
    status: toBinaryStatus(item.status),
    title: item.title ?? '',
    updateTime: item.updateTime ?? '',
  };
}

function normalizeCategoryNode(node: MallCategoryTreeVO): MallCategoryTreeVO {
  return {
    ...node,
    categoryName: node.categoryName ?? '',
    children: Array.isArray(node.children)
      ? node.children.map((child) => normalizeCategoryNode(child))
      : [],
    iconKey: node.iconKey ?? null,
    iconUrl: node.iconUrl ?? null,
    id: toStringId(node.id),
    parentId: toStringId(node.parentId || '0') || '0',
    sort: toNumberValue(node.sort, 0),
    status: toBinaryStatus(node.status),
  };
}

function normalizeDetailBlock(block: MallDetailBlockVO): MallDetailBlockVO {
  return {
    caption: block.caption ?? null,
    content: block.content ?? null,
    imageKey: block.imageKey ?? null,
    imageUrl: block.imageUrl ?? null,
    type: block.type ?? 'TEXT',
  };
}

function normalizeSku(sku: MallSkuVO): MallSkuVO {
  return {
    ...sku,
    id: toStringId(sku.id),
    imageKey: sku.imageKey ?? null,
    imageUrl: sku.imageUrl ?? null,
    marketPrice: toNullableNumber(sku.marketPrice),
    price: toNumberValue(sku.price, 0),
    skuCode: sku.skuCode ?? '',
    soldCount: toNumberValue(sku.soldCount, 0),
    specLabel: sku.specLabel ?? '默认规格',
    specValues: Array.isArray(sku.specValues)
      ? sku.specValues.map((entry) => ({
          name: entry.name ?? '',
          value: entry.value ?? '',
        }))
      : [],
    spuId: toStringId(sku.spuId),
    status: toBinaryStatus(sku.status),
    stock: toNumberValue(sku.stock, 0),
  };
}

function normalizeProductPageItem(
  item: MallProductPageItemVO,
): MallProductPageItemVO {
  return {
    ...item,
    categoryId: toStringId(item.categoryId),
    categoryName: item.categoryName ?? '',
    coverKey: item.coverKey ?? '',
    coverUrl: item.coverUrl ?? '',
    createTime: item.createTime ?? '',
    id: toStringId(item.id),
    isRecommended: toBinaryFlag(item.isRecommended),
    maxPrice: toNumberValue(item.maxPrice, 0),
    minPrice: toNumberValue(item.minPrice, 0),
    salesCount: toNumberValue(item.salesCount, 0),
    saleStatus: item.saleStatus ?? 'DRAFT',
    sort: toNumberValue(item.sort, 0),
    specMode: item.specMode ?? 'SINGLE',
    spuCode: item.spuCode ?? '',
    spuName: item.spuName ?? '',
    subtitle: item.subtitle ?? null,
    totalStock: toNumberValue(item.totalStock, 0),
    updateTime: item.updateTime ?? '',
  };
}

function normalizeProductDetail(
  item: MallProductDetailVO,
): MallProductDetailVO {
  return {
    ...item,
    categoryId: toStringId(item.categoryId),
    categoryName: item.categoryName ?? '',
    coverKey: item.coverKey ?? '',
    coverUrl: item.coverUrl ?? '',
    createTime: item.createTime ?? '',
    detailBlocks: Array.isArray(item.detailBlocks)
      ? item.detailBlocks.map((entry) => normalizeDetailBlock(entry))
      : [],
    id: toStringId(item.id),
    isRecommended: toBinaryFlag(item.isRecommended),
    maxPrice: toNumberValue(item.maxPrice, 0),
    minPrice: toNumberValue(item.minPrice, 0),
    salesCount: toNumberValue(item.salesCount, 0),
    saleStatus: item.saleStatus ?? 'DRAFT',
    skus: Array.isArray(item.skus)
      ? item.skus.map((entry) => normalizeSku(entry))
      : [],
    sliderImageKeys: Array.isArray(item.sliderImageKeys)
      ? item.sliderImageKeys.filter(Boolean)
      : [],
    sliderImages: Array.isArray(item.sliderImages)
      ? item.sliderImages.filter(Boolean)
      : [],
    sort: toNumberValue(item.sort, 0),
    specMode: item.specMode ?? 'SINGLE',
    specSchema: Array.isArray(item.specSchema)
      ? item.specSchema.map((group) => ({
          name: group.name ?? '',
          values: Array.isArray(group.values)
            ? group.values.map((val) => val ?? '')
            : [],
        }))
      : [],
    spuCode: item.spuCode ?? '',
    spuName: item.spuName ?? '',
    subtitle: item.subtitle ?? null,
    updateTime: item.updateTime ?? '',
  };
}

function normalizeMemberSummary(
  member?: MallMemberSummaryVO | null,
): MallMemberSummaryVO | null {
  if (!member) {
    return null;
  }
  return {
    ...member,
    avatarUrl: member.avatarUrl ?? null,
    lastLoginTime: member.lastLoginTime ?? null,
    memberId: toStringId(member.memberId),
    memberNo: member.memberNo ?? '',
    nickname: member.nickname ?? '',
    phone: member.phone ?? null,
    registerChannel: member.registerChannel ?? null,
    tenantId: toStringId(member.tenantId),
  };
}

function normalizeOrderItem(item: MallOrderItemVO): MallOrderItemVO {
  return {
    ...item,
    id: toStringId(item.id),
    imageKey: item.imageKey ?? '',
    imageUrl: item.imageUrl ?? '',
    qty: toNumberValue(item.qty, 0),
    skuId: toStringId(item.skuId),
    specLabel: item.specLabel ?? '',
    spuId: toStringId(item.spuId),
    spuName: item.spuName ?? '',
    subtotal: toNumberValue(item.subtotal, 0),
    unitPrice: toNumberValue(item.unitPrice, 0),
  };
}

function normalizeOrderAfterSaleSummary(
  item: MallOrderAfterSaleSummaryVO,
): MallOrderAfterSaleSummaryVO {
  return {
    ...item,
    afterSaleNo: item.afterSaleNo ?? '',
    afterSaleType: item.afterSaleType ?? 'REFUND_ONLY',
    createTime: item.createTime ?? '',
    id: toStringId(item.id),
    refundAmount: toNumberValue(item.refundAmount, 0),
    status: item.status ?? 'APPLIED',
  };
}

function normalizeOrderPageItem(
  item: MallOrderAdminPageItemVO,
): MallOrderAdminPageItemVO {
  return {
    ...item,
    afterSaleStatus: item.afterSaleStatus ?? 'NONE',
    closeReason: item.closeReason ?? null,
    closeTime: item.closeTime ?? null,
    createTime: item.createTime ?? '',
    expireTime: item.expireTime ?? null,
    firstItemImageUrl: item.firstItemImageUrl ?? null,
    firstItemName: item.firstItemName ?? null,
    freightAmount: toNumberValue(item.freightAmount, 0),
    goodsAmount: toNumberValue(item.goodsAmount, 0),
    id: toStringId(item.id),
    itemCount: toNumberValue(item.itemCount, 0),
    memberId: toStringId(item.memberId),
    memberNickname: item.memberNickname ?? null,
    memberNo: item.memberNo ?? null,
    merchantRemark: item.merchantRemark ?? null,
    orderNo: item.orderNo ?? '',
    payAmount: toNumberValue(item.payAmount, 0),
    payAnomaly: toBinaryFlag(item.payAnomaly),
    payChannel: item.payChannel ?? null,
    payOrderNo: item.payOrderNo ?? null,
    payTime: item.payTime ?? null,
    receiverName: item.receiverName ?? '',
    receiverPhone: item.receiverPhone ?? null,
    receiveTime: item.receiveTime ?? null,
    shipCompany: item.shipCompany ?? null,
    shipNo: item.shipNo ?? null,
    shipTime: item.shipTime ?? null,
    status: item.status ?? 'PENDING_PAY',
  };
}

function normalizeOrderDetail(
  item: MallOrderAdminDetailVO,
): MallOrderAdminDetailVO {
  return {
    ...item,
    afterSales: Array.isArray(item.afterSales)
      ? item.afterSales.map((entry) => normalizeOrderAfterSaleSummary(entry))
      : [],
    afterSaleStatus: item.afterSaleStatus ?? 'NONE',
    buyerRemark: item.buyerRemark ?? null,
    closeReason: item.closeReason ?? null,
    closeTime: item.closeTime ?? null,
    createTime: item.createTime ?? '',
    expireTime: item.expireTime ?? null,
    freightAmount: toNumberValue(item.freightAmount, 0),
    goodsAmount: toNumberValue(item.goodsAmount, 0),
    id: toStringId(item.id),
    items: Array.isArray(item.items)
      ? item.items.map((entry) => normalizeOrderItem(entry))
      : [],
    member: normalizeMemberSummary(item.member),
    memberId: toStringId(item.memberId),
    merchantRemark: item.merchantRemark ?? null,
    orderNo: item.orderNo ?? '',
    payAmount: toNumberValue(item.payAmount, 0),
    payAnomaly: toBinaryFlag(item.payAnomaly),
    payChannel: item.payChannel ?? null,
    payOrderNo: item.payOrderNo ?? null,
    payTime: item.payTime ?? null,
    receiverAddress: item.receiverAddress ?? '',
    receiverName: item.receiverName ?? '',
    receiverPhone: item.receiverPhone ?? null,
    receiverRegion: item.receiverRegion ?? '',
    receiveTime: item.receiveTime ?? null,
    shipCompany: item.shipCompany ?? null,
    shipNo: item.shipNo ?? null,
    shipTime: item.shipTime ?? null,
    status: item.status ?? 'PENDING_PAY',
    updateTime: item.updateTime ?? null,
  };
}

function normalizeAfterSalePageItem(
  item: MallAfterSaleAdminPageItemVO,
): MallAfterSaleAdminPageItemVO {
  return {
    ...item,
    afterSaleNo: item.afterSaleNo ?? '',
    afterSaleType: item.afterSaleType ?? 'REFUND_ONLY',
    auditTime: item.auditTime ?? null,
    createTime: item.createTime ?? '',
    id: toStringId(item.id),
    memberId: toStringId(item.memberId),
    memberNickname: item.memberNickname ?? null,
    memberNo: item.memberNo ?? null,
    orderId: toStringId(item.orderId),
    orderNo: item.orderNo ?? '',
    payRefundNo: item.payRefundNo ?? null,
    reason: item.reason ?? '',
    refundAmount: toNumberValue(item.refundAmount, 0),
    refundFailReason: item.refundFailReason ?? null,
    refundTime: item.refundTime ?? null,
    retrySeq: toNumberValue(item.retrySeq, 0),
    returnCompany: item.returnCompany ?? null,
    returnNo: item.returnNo ?? null,
    status: item.status ?? 'APPLIED',
  };
}

function normalizeAfterSaleDetail(
  item: MallAfterSaleAdminDetailVO,
): MallAfterSaleAdminDetailVO {
  return {
    ...item,
    afterSaleNo: item.afterSaleNo ?? '',
    afterSaleType: item.afterSaleType ?? 'REFUND_ONLY',
    auditRemark: item.auditRemark ?? null,
    auditTime: item.auditTime ?? null,
    createTime: item.createTime ?? '',
    description: item.description ?? null,
    evidenceKeys: Array.isArray(item.evidenceKeys)
      ? item.evidenceKeys.filter(Boolean)
      : [],
    evidenceUrls: Array.isArray(item.evidenceUrls)
      ? item.evidenceUrls.filter(Boolean)
      : [],
    id: toStringId(item.id),
    items: Array.isArray(item.items)
      ? item.items.map((entry) => normalizeOrderItem(entry))
      : [],
    member: normalizeMemberSummary(item.member),
    memberId: toStringId(item.memberId),
    orderId: toStringId(item.orderId),
    orderNo: item.orderNo ?? '',
    orderStatus: item.orderStatus ?? null,
    outRefundBizNo: item.outRefundBizNo ?? null,
    payChannel: item.payChannel ?? null,
    payOrderNo: item.payOrderNo ?? null,
    payRefundNo: item.payRefundNo ?? null,
    payTime: item.payTime ?? null,
    reason: item.reason ?? '',
    receiverAddress: item.receiverAddress ?? null,
    receiverName: item.receiverName ?? null,
    receiverPhone: item.receiverPhone ?? null,
    receiverRegion: item.receiverRegion ?? null,
    receiveTime: item.receiveTime ?? null,
    refundAmount: toNumberValue(item.refundAmount, 0),
    refundFailReason: item.refundFailReason ?? null,
    refundTime: item.refundTime ?? null,
    retrySeq: toNumberValue(item.retrySeq, 0),
    returnCompany: item.returnCompany ?? null,
    returnInstructions: item.returnInstructions ?? null,
    returnNo: item.returnNo ?? null,
    shipCompany: item.shipCompany ?? null,
    shipNo: item.shipNo ?? null,
    shipTime: item.shipTime ?? null,
    status: item.status ?? 'APPLIED',
    updateTime: item.updateTime ?? null,
  };
}

/** 1. 上传商城公开运营素材（独立于 ext-file，folder 仅支持 banner/category/product/sku）。 */
export async function uploadMallMediaApi(
  file: File,
  folder: MallMediaFolder,
): Promise<MallMediaUploadVO> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);
  const res = await requestClient.post<MallMediaUploadVO>(
    `${MEDIA_BASE}/upload`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      silentError: true,
    } as AdminRequestConfig,
  );
  return {
    objectKey: res?.objectKey ?? '',
    url: res?.url ?? '',
  };
}

/** 2. 分页查询首页轮播配置。 */
export async function getMallBannerPageApi(
  params?: MallBannerPageQuery,
): Promise<PageResult<MallBannerVO>> {
  const page = await requestClient.get<PageResult<MallBannerVO>>(
    `${BANNERS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeBanner(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 3. 新增首页轮播配置。 */
export async function createMallBannerApi(
  data: MallBannerSaveRequest,
): Promise<MallBannerVO> {
  const created = await requestClient.post<MallBannerVO>(
    BANNERS_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeBanner(created);
}

/** 4. 编辑首页轮播配置。 */
export async function updateMallBannerApi(
  id: string,
  data: MallBannerSaveRequest,
): Promise<MallBannerVO> {
  const updated = await requestClient.put<MallBannerVO>(
    `${BANNERS_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeBanner(updated);
}

/** 5. 切换首页轮播启停状态。 */
export async function updateMallBannerStatusApi(
  id: string,
  status: MallBinaryStatus,
): Promise<MallBannerVO> {
  const updated = await requestClient.put<MallBannerVO>(
    `${BANNERS_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies MallStatusUpdateRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeBanner(updated);
}

/** 6. 删除首页轮播配置。 */
export async function deleteMallBannerApi(id: string): Promise<void> {
  await requestClient.delete(
    `${BANNERS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}

/** 7. 查询两级商品分类树。 */
export async function getMallCategoryTreeApi(
  status?: MallBinaryStatus,
): Promise<MallCategoryTreeVO[]> {
  const list = await requestClient.get<MallCategoryTreeVO[]>(
    `${CATEGORIES_BASE}/tree`,
    {
      params: status === undefined ? undefined : { status },
    },
  );
  return Array.isArray(list)
    ? list.map((node) => normalizeCategoryNode(node))
    : [];
}

/** 8. 新增商品分类。 */
export async function createMallCategoryApi(
  data: MallCategorySaveRequest,
): Promise<MallCategoryTreeVO> {
  const created = await requestClient.post<MallCategoryTreeVO>(
    CATEGORIES_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeCategoryNode(created);
}

/** 9. 编辑商品分类。 */
export async function updateMallCategoryApi(
  id: string,
  data: MallCategorySaveRequest,
): Promise<MallCategoryTreeVO> {
  const updated = await requestClient.put<MallCategoryTreeVO>(
    `${CATEGORIES_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeCategoryNode(updated);
}

/** 10. 切换商品分类启停状态。 */
export async function updateMallCategoryStatusApi(
  id: string,
  status: MallBinaryStatus,
): Promise<MallCategoryTreeVO> {
  const updated = await requestClient.put<MallCategoryTreeVO>(
    `${CATEGORIES_BASE}/${encodeIdSegment(id)}/status`,
    { status } satisfies MallStatusUpdateRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeCategoryNode(updated);
}

/** 11. 删除商品分类（存在子分类或商品时服务端返回 128007）。 */
export async function deleteMallCategoryApi(id: string): Promise<void> {
  await requestClient.delete(
    `${CATEGORIES_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}

/** 12. 分页查询后台商品列表。 */
export async function getMallProductPageApi(
  params?: MallProductPageQuery,
): Promise<PageResult<MallProductPageItemVO>> {
  const page = await requestClient.get<PageResult<MallProductPageItemVO>>(
    `${PRODUCTS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeProductPageItem(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 13. 查询商品完整聚合详情（含全量 SKU 与纯结构化图文块）。 */
export async function getMallProductDetailApi(
  id: string,
): Promise<MallProductDetailVO> {
  const detail = await requestClient.get<MallProductDetailVO>(
    `${PRODUCTS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeProductDetail(detail);
}

/** 14. 单事务聚合新增商品 SPU 与 SKU。 */
export async function createMallProductApi(
  data: MallProductSaveRequest,
): Promise<MallProductDetailVO> {
  const created = await requestClient.post<MallProductDetailVO>(
    PRODUCTS_BASE,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeProductDetail(created);
}

/** 15. 单事务差量编辑商品 SPU 与 SKU（保留既有 SKU 历史库存与销量）。 */
export async function updateMallProductApi(
  id: string,
  data: MallProductSaveRequest,
): Promise<MallProductDetailVO> {
  const updated = await requestClient.put<MallProductDetailVO>(
    `${PRODUCTS_BASE}/${encodeIdSegment(id)}`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeProductDetail(updated);
}

/** 16. 快捷切换商品上下架状态（无有效启用 SKU 时服务端返回 128012）。 */
export async function updateMallProductStatusApi(
  id: string,
  saleStatus: MallSaleStatus,
): Promise<MallProductDetailVO> {
  const updated = await requestClient.put<MallProductDetailVO>(
    `${PRODUCTS_BASE}/${encodeIdSegment(id)}/status`,
    { saleStatus } satisfies MallProductStatusRequest,
    SILENT_ERROR_CONFIG,
  );
  return normalizeProductDetail(updated);
}

/** 17. 快捷调整指定 SKU 库存。 */
export async function adjustMallSkuStockApi(
  productId: string,
  skuId: string,
  data: MallSkuStockAdjustRequest,
): Promise<MallSkuVO> {
  const updated = await requestClient.put<MallSkuVO>(
    `${PRODUCTS_BASE}/${encodeIdSegment(productId)}/skus/${encodeIdSegment(skuId)}/stock`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeSku(updated);
}

/** 18. 逻辑删除商品（上架中或存在在途订单/售后时服务端返回 128011）。 */
export async function deleteMallProductApi(id: string): Promise<void> {
  await requestClient.delete(
    `${PRODUCTS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
}

/** 19. 分页查询后台商城订单列表（支持精确 11 位收货手机号筛选，出参手机号动态脱敏）。 */
export async function getMallOrderPageApi(
  params?: MallOrderAdminPageQuery,
): Promise<PageResult<MallOrderAdminPageItemVO>> {
  const page = await requestClient.get<PageResult<MallOrderAdminPageItemVO>>(
    `${ORDERS_BASE}/page`,
    { params },
  );
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeOrderPageItem(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 20. 查询商城订单详情（遵循 ADR-0007 返回明文收货手机号与不可变明细）。 */
export async function getMallOrderDetailApi(
  id: string,
): Promise<MallOrderAdminDetailVO> {
  const detail = await requestClient.get<MallOrderAdminDetailVO>(
    `${ORDERS_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeOrderDetail(detail);
}

/** 21. 后台订单发货（仅 PENDING_SHIP 且无在途售后允许）。 */
export async function shipMallOrderApi(
  id: string,
  data: MallOrderShipRequest,
): Promise<MallOrderAdminDetailVO> {
  const updated = await requestClient.post<MallOrderAdminDetailVO>(
    `${ORDERS_BASE}/${encodeIdSegment(id)}/ship`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeOrderDetail(updated);
}

/** 22. 修正已发货订单的物流信息（确认收货前允许）。 */
export async function updateMallOrderLogisticsApi(
  id: string,
  data: MallOrderShipRequest,
): Promise<MallOrderAdminDetailVO> {
  const updated = await requestClient.put<MallOrderAdminDetailVO>(
    `${ORDERS_BASE}/${encodeIdSegment(id)}/logistics`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeOrderDetail(updated);
}

/** 23. 更新订单商家内部备注。 */
export async function updateMallOrderRemarkApi(
  id: string,
  data: MallOrderRemarkRequest,
): Promise<MallOrderAdminDetailVO> {
  const updated = await requestClient.put<MallOrderAdminDetailVO>(
    `${ORDERS_BASE}/${encodeIdSegment(id)}/remark`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeOrderDetail(updated);
}

/** 24. 分页查询后台售后退款台账。 */
export async function getMallAfterSalePageApi(
  params?: MallAfterSaleAdminPageQuery,
): Promise<PageResult<MallAfterSaleAdminPageItemVO>> {
  const page = await requestClient.get<
    PageResult<MallAfterSaleAdminPageItemVO>
  >(`${AFTER_SALES_BASE}/page`, { params });
  const records = Array.isArray(page?.records)
    ? page.records.map((entry) => normalizeAfterSalePageItem(entry))
    : [];
  return createPageResult(records, page?.total ?? records.length, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/** 25. 查询售后详情（含 2 小时 inline 预签名私有凭证与订单明文快照）。 */
export async function getMallAfterSaleDetailApi(
  id: string,
): Promise<MallAfterSaleAdminDetailVO> {
  const detail = await requestClient.get<MallAfterSaleAdminDetailVO>(
    `${AFTER_SALES_BASE}/${encodeIdSegment(id)}`,
    SILENT_ERROR_CONFIG,
  );
  return normalizeAfterSaleDetail(detail);
}

/** 26. 审核售后申请（REFUND_ONLY 同意直退；RETURN_REFUND 同意待退货收货；驳回复位主单 NONE）。 */
export async function auditMallAfterSaleApi(
  id: string,
  data: MallAfterSaleAuditRequest,
): Promise<MallAfterSaleAdminDetailVO> {
  const updated = await requestClient.post<MallAfterSaleAdminDetailVO>(
    `${AFTER_SALES_BASE}/${encodeIdSegment(id)}/audit`,
    data,
    SILENT_ERROR_CONFIG,
  );
  return normalizeAfterSaleDetail(updated);
}

/** 27. 确认收到退货并触发原路退款（退款成功后不自动回补库存）。 */
export async function confirmMallAfterSaleReceiveApi(
  id: string,
): Promise<MallAfterSaleAdminDetailVO> {
  const updated = await requestClient.post<MallAfterSaleAdminDetailVO>(
    `${AFTER_SALES_BASE}/${encodeIdSegment(id)}/confirm-receive`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
  return normalizeAfterSaleDetail(updated);
}

/** 28. 手动主动同步 REFUNDING 退款状态。 */
export async function syncMallAfterSaleRefundApi(
  id: string,
): Promise<MallAfterSaleAdminDetailVO> {
  const updated = await requestClient.post<MallAfterSaleAdminDetailVO>(
    `${AFTER_SALES_BASE}/${encodeIdSegment(id)}/sync-refund`,
    undefined,
    SILENT_ERROR_CONFIG,
  );
  return normalizeAfterSaleDetail(updated);
}
