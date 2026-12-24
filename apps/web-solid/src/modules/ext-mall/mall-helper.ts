import type {
  MallAfterSaleAdminPageQuery,
  MallAfterSaleStatus,
  MallAfterSaleType,
  MallBannerLinkType,
  MallBannerPageQuery,
  MallBinaryFlag,
  MallBinaryStatus,
  MallCategoryTreeVO,
  MallOrderAdminPageQuery,
  MallOrderAfterSaleStatus,
  MallOrderStatus,
  MallProductPageQuery,
  MallSaleStatus,
  MallSpecGroupDTO,
  MallSpecMode,
  MallSpecValueDTO,
  MallStockAdjustMode,
} from './api/mall';

import { AdminApiError } from '#/api';
import { formatMaskedPhone } from '#/utils';

/**
 * VBen 端精简示范精品商城权限常量、枚举标签映射、业务错误码、SKU 笛卡尔生成与检索归一化工具。
 *
 * @author Ateng
 * @since 2026-12-25
 */

/** 标签展示元数据（对齐 antdv-next Tag color 语义）。 */
export interface MallTagMeta {
  color: string;
  label: string;
}

/** 商城管理细粒度权限编码（1:1 对齐双库菜单种子 67100 ~ 67504）。 */
export const MALL_PERMS = {
  AFTER_SALE_AUDIT: 'ext:mall:after-sale:audit',
  AFTER_SALE_CONFIRM_RECEIVE: 'ext:mall:after-sale:confirm-receive',
  AFTER_SALE_LIST: 'ext:mall:after-sale:list',
  AFTER_SALE_QUERY: 'ext:mall:after-sale:query',
  AFTER_SALE_SYNC_REFUND: 'ext:mall:after-sale:sync-refund',
  BANNER_CREATE: 'ext:mall:banner:create',
  BANNER_DELETE: 'ext:mall:banner:delete',
  BANNER_LIST: 'ext:mall:banner:list',
  BANNER_UPDATE: 'ext:mall:banner:update',
  CATEGORY_CREATE: 'ext:mall:category:create',
  CATEGORY_DELETE: 'ext:mall:category:delete',
  CATEGORY_LIST: 'ext:mall:category:list',
  CATEGORY_UPDATE: 'ext:mall:category:update',
  ORDER_LIST: 'ext:mall:order:list',
  ORDER_QUERY: 'ext:mall:order:query',
  ORDER_REMARK: 'ext:mall:order:remark',
  ORDER_SHIP: 'ext:mall:order:ship',
  PRODUCT_CREATE: 'ext:mall:product:create',
  PRODUCT_DELETE: 'ext:mall:product:delete',
  PRODUCT_LIST: 'ext:mall:product:list',
  PRODUCT_STATUS: 'ext:mall:product:status',
  PRODUCT_STOCK: 'ext:mall:product:stock',
  PRODUCT_UPDATE: 'ext:mall:product:update',
} as const;

/** 商城关键业务错误码（独占号段 128000 ~ 128999）。 */
export const MALL_ERROR_CODES = {
  AFTER_SALE_STATE_NOT_ALLOWED: 128_033,
  BANNER_TARGET_INVALID: 128_003,
  CATEGORY_HAS_CHILDREN_OR_PRODUCTS: 128_007,
  CATEGORY_LEVEL_EXCEEDED: 128_005,
  CATEGORY_NAME_DUPLICATE: 128_006,
  ORDER_HAS_ACTIVE_AFTER_SALE: 128_026,
  PRODUCT_CODE_DUPLICATE: 128_009,
  PRODUCT_DELETE_FORBIDDEN: 128_011,
  PRODUCT_ON_SALE_INVALID: 128_012,
  SKU_CODE_DUPLICATE: 128_014,
  STOCK_INSUFFICIENT: 128_015,
} as const;

/** 一级分类父节点 ID 字符串真源。 */
export const MALL_ROOT_CATEGORY_ID = '0';

/** 单张运营图片上传字节上限（默认 5MB）。 */
export const MALL_MEDIA_MAX_BYTES = 5 * 1024 * 1024;

/** 商城图片扩展名白名单。 */
export const MALL_MEDIA_ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'webp'] as const;

/** 订单收货手机号精确检索占位文案。 */
export const MALL_EXACT_PHONE_PLACEHOLDER = '输入完整 11 位收货手机号精确查询';

/** 订单收货手机号精确检索持久提示文案。 */
export const MALL_EXACT_PHONE_HINT =
  '收货手机号采用确定性加密存储，请输入完整 11 位收货手机号精确查询';

/** 分类存在子分类或商品禁删引导文案（128007）。 */
export const CATEGORY_DELETE_BLOCKED_ALERT =
  '该分类下存在子分类或商品，禁止删除。如需停止展示，请改用「停用」状态开关。';

/** 商品上架中或存在在途订单/售后禁删引导文案（128011）。 */
export const PRODUCT_DELETE_BLOCKED_ALERT =
  '该商品当前处于上架中或仍存在在途订单/售后单，禁止删除。请先下架并待相关订单终态后再尝试删除。';

/** 商品上架校验未通过引导文案（128012）。 */
export const PRODUCT_ON_SALE_INVALID_ALERT =
  '上架商品至少需要一个处于启用状态且售价大于 0 的规格（SKU），请进入商品编辑补全后再上架。';

/** 常用物流公司快捷选项。 */
export const MALL_SHIP_COMPANY_OPTIONS: ReadonlyArray<string> = [
  '顺丰速运',
  '京东物流',
  '中通快递',
  '圆通速递',
  '韵达速递',
  '申通快递',
  '邮政EMS',
  '极兔速递',
];

/** 通用启停状态筛选选项。 */
export const MALL_BINARY_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallBinaryStatus;
}> = [
  { label: '启用', value: 0 },
  { label: '停用', value: 1 },
];

/** 首页轮播跳转类型选项。 */
export const MALL_BANNER_LINK_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallBannerLinkType;
}> = [
  { label: '无跳转', value: 'NONE' },
  { label: '商品详情', value: 'PRODUCT' },
  { label: '商品分类', value: 'CATEGORY' },
];

/** 商品上架状态选项。 */
export const MALL_SALE_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallSaleStatus;
}> = [
  { label: '草稿', value: 'DRAFT' },
  { label: '上架中', value: 'ON_SALE' },
  { label: '已下架', value: 'OFF_SALE' },
];

/** 商品规格模式选项。 */
export const MALL_SPEC_MODE_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallSpecMode;
}> = [
  { label: '单规格', value: 'SINGLE' },
  { label: '多规格组合', value: 'MULTI' },
];

/** 首页推荐筛选项。 */
export const MALL_RECOMMEND_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallBinaryFlag;
}> = [
  { label: '首页推荐', value: 1 },
  { label: '常规商品', value: 0 },
];

/** SKU 快捷调库存模式选项。 */
export const MALL_STOCK_ADJUST_MODE_OPTIONS: ReadonlyArray<{
  hint: string;
  label: string;
  value: MallStockAdjustMode;
}> = [
  {
    hint: '直接将可用库存更新为目标值（允许设为 0）',
    label: '覆盖设置',
    value: 'SET',
  },
  {
    hint: '在当前库存基础上增加指定数量',
    label: '原子增加',
    value: 'INCREASE',
  },
  {
    hint: '从当前库存扣减指定数量（不可扣成负数）',
    label: '条件扣减',
    value: 'DECREASE',
  },
];

/** 订单主状态选项。 */
export const MALL_ORDER_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallOrderStatus;
}> = [
  { label: '待付款', value: 'PENDING_PAY' },
  { label: '待发货', value: 'PENDING_SHIP' },
  { label: '已发货', value: 'SHIPPED' },
  { label: '已完成', value: 'COMPLETED' },
  { label: '已关闭', value: 'CLOSED' },
];

/** 订单正交售后状态选项。 */
export const MALL_ORDER_AFTER_SALE_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallOrderAfterSaleStatus;
}> = [
  { label: '无售后', value: 'NONE' },
  { label: '售后处理中', value: 'IN_PROGRESS' },
  { label: '已整单退款', value: 'REFUNDED' },
];

/** 迟到支付异常筛选项。 */
export const MALL_PAY_ANOMALY_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallBinaryFlag;
}> = [
  { label: '迟到支付异常', value: 1 },
  { label: '支付正常', value: 0 },
];

/** 售后类型选项。 */
export const MALL_AFTER_SALE_TYPE_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallAfterSaleType;
}> = [
  { label: '仅退款', value: 'REFUND_ONLY' },
  { label: '退货退款', value: 'RETURN_REFUND' },
];

/** 售后状态选项。 */
export const MALL_AFTER_SALE_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: MallAfterSaleStatus;
}> = [
  { label: '待审核', value: 'APPLIED' },
  { label: '待退货收货', value: 'APPROVED' },
  { label: '已驳回', value: 'REJECTED' },
  { label: '退款处理中', value: 'REFUNDING' },
  { label: '已退款', value: 'REFUNDED' },
  { label: '已撤销', value: 'CANCELED' },
];

const BANNER_LINK_META: Readonly<Record<string, MallTagMeta>> = {
  CATEGORY: { color: 'green', label: '商品分类' },
  NONE: { color: 'default', label: '无跳转' },
  PRODUCT: { color: 'blue', label: '商品详情' },
};

const SALE_STATUS_META: Readonly<Record<string, MallTagMeta>> = {
  DRAFT: { color: 'default', label: '草稿' },
  OFF_SALE: { color: 'orange', label: '已下架' },
  ON_SALE: { color: 'green', label: '上架中' },
};

const ORDER_STATUS_META: Readonly<Record<string, MallTagMeta>> = {
  CLOSED: { color: 'default', label: '已关闭' },
  COMPLETED: { color: 'green', label: '已完成' },
  PENDING_PAY: { color: 'orange', label: '待付款' },
  PENDING_SHIP: { color: 'blue', label: '待发货' },
  SHIPPED: { color: 'processing', label: '已发货' },
};

const ORDER_AFTER_SALE_META: Readonly<Record<string, MallTagMeta>> = {
  IN_PROGRESS: { color: 'warning', label: '售后中' },
  NONE: { color: 'default', label: '无售后' },
  REFUNDED: { color: 'error', label: '已退款' },
};

const AFTER_SALE_TYPE_META: Readonly<Record<string, MallTagMeta>> = {
  REFUND_ONLY: { color: 'orange', label: '仅退款' },
  RETURN_REFUND: { color: 'blue', label: '退货退款' },
};

const AFTER_SALE_STATUS_META: Readonly<Record<string, MallTagMeta>> = {
  APPLIED: { color: 'warning', label: '待审核' },
  APPROVED: { color: 'processing', label: '待退货收货' },
  CANCELED: { color: 'default', label: '已撤销' },
  REFUNDED: { color: 'success', label: '已退款' },
  REFUNDING: { color: 'blue', label: '退款处理中' },
  REJECTED: { color: 'error', label: '已驳回' },
};

const PAY_CHANNEL_LABELS: Readonly<Record<string, string>> = {
  ALIPAY: '支付宝',
  MOCK: '模拟支付',
  WECHAT_PAY: '微信支付',
};

const HTML_TAG_REGEX = /<\s*[a-z/!?][^>]*>/i;
const JS_PROTOCOL_REGEX = /javascript\s*:/i;

function resolveMeta(
  map: Readonly<Record<string, MallTagMeta>>,
  raw?: null | string,
  fallbackLabel = '未知',
): MallTagMeta {
  const key = raw?.trim().toUpperCase() ?? '';
  return map[key] ?? { color: 'default', label: key || fallbackLabel };
}

export function resolveBannerLinkMeta(linkType?: null | string): MallTagMeta {
  return resolveMeta(BANNER_LINK_META, linkType, '无跳转');
}

export function resolveSaleStatusMeta(status?: null | string): MallTagMeta {
  return resolveMeta(SALE_STATUS_META, status, '草稿');
}

export function resolveOrderStatusMeta(status?: null | string): MallTagMeta {
  return resolveMeta(ORDER_STATUS_META, status, '未知状态');
}

export function resolveOrderAfterSaleMeta(status?: null | string): MallTagMeta {
  return resolveMeta(ORDER_AFTER_SALE_META, status, '无售后');
}

export function resolveAfterSaleTypeMeta(type?: null | string): MallTagMeta {
  return resolveMeta(AFTER_SALE_TYPE_META, type, '未知类型');
}

export function resolveAfterSaleStatusMeta(
  status?: null | string,
): MallTagMeta {
  return resolveMeta(AFTER_SALE_STATUS_META, status, '未知状态');
}

export function resolvePayChannelLabel(channel?: null | string): string {
  const key = channel?.trim().toUpperCase() ?? '';
  return PAY_CHANNEL_LABELS[key] ?? (key || '--');
}

/** 提取异常中的数字业务错误码（兼容 AdminApiError 与普通对象）。 */
export function isMallErrorCode(error: unknown, code: number): boolean {
  if (error instanceof AdminApiError) {
    return error.code === code;
  }
  if (error && typeof error === 'object' && 'code' in error) {
    return Number((error as { code?: unknown }).code) === code;
  }
  return false;
}

export function isCategoryDeleteBlockedError(error: unknown): boolean {
  return isMallErrorCode(
    error,
    MALL_ERROR_CODES.CATEGORY_HAS_CHILDREN_OR_PRODUCTS,
  );
}

export function isProductDeleteBlockedError(error: unknown): boolean {
  return isMallErrorCode(error, MALL_ERROR_CODES.PRODUCT_DELETE_FORBIDDEN);
}

export function isProductOnSaleInvalidError(error: unknown): boolean {
  return isMallErrorCode(error, MALL_ERROR_CODES.PRODUCT_ON_SALE_INVALID);
}

/** 格式化人民币金额（两位小数）。 */
export function formatMallAmount(amount?: null | number | string): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) {
    return '¥0.00';
  }
  return `¥${num.toFixed(2)}`;
}

/** 格式化商品价格区间文案。 */
export function formatMallPriceRange(
  minPrice?: null | number,
  maxPrice?: null | number,
): string {
  const min = Number.isFinite(Number(minPrice)) ? Number(minPrice) : 0;
  const max = Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : min;
  if (Math.abs(max - min) < 0.001) {
    return formatMallAmount(min);
  }
  return `${formatMallAmount(min)} ~ ${formatMallAmount(max)}`;
}

/** 格式化列表侧收货手机号展示（复用核心脱敏工具）。 */
export function formatMallReceiverPhoneDisplay(phone?: null | string): string {
  return formatMaskedPhone(phone, '--');
}

/** 检测纯文本是否混入禁止的 HTML 标签或脚本协议。 */
export function containsForbiddenHtml(text: null | string = ''): boolean {
  if (!text) {
    return false;
  }
  return HTML_TAG_REGEX.test(text) || JS_PROTOCOL_REGEX.test(text);
}

/** 校验待上传商城运营图片（仅放行 jpg/jpeg/png/webp 且 <= 5MB）。 */
export function validateMallImageFile(
  file: Pick<File, 'name' | 'size'>,
): string {
  const name = file.name?.trim() ?? '';
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx === -1 ? '' : name.slice(dotIdx + 1).toLowerCase();
  if (!ext || !(MALL_MEDIA_ALLOWED_EXTS as readonly string[]).includes(ext)) {
    return '仅支持 jpg、jpeg、png、webp 格式图片';
  }
  if (file.size <= 0) {
    return '图片文件不能为空';
  }
  if (file.size > MALL_MEDIA_MAX_BYTES) {
    return '单张图片大小不能超过 5MB';
  }
  return '';
}

/** 拍平两级分类树为下拉选项列表。 */
export interface MallFlatCategoryOption {
  categoryName: string;
  id: string;
  label: string;
  level: 1 | 2;
  parentId: string;
  status: MallBinaryStatus;
}

export function flattenCategoryOptions(
  tree: ReadonlyArray<MallCategoryTreeVO>,
): MallFlatCategoryOption[] {
  const options: MallFlatCategoryOption[] = [];
  for (const root of tree) {
    options.push({
      categoryName: root.categoryName,
      id: root.id,
      label: root.categoryName,
      level: 1,
      parentId: MALL_ROOT_CATEGORY_ID,
      status: root.status,
    });
    for (const child of root.children ?? []) {
      options.push({
        categoryName: child.categoryName,
        id: child.id,
        label: `${root.categoryName} / ${child.categoryName}`,
        level: 2,
        parentId: root.id,
        status: child.status,
      });
    }
  }
  return options;
}

/** 商品表单中可编辑 SKU 行模型（保留只读历史 id、库存与销量）。 */
export interface EditableMallSkuRow {
  id?: string;
  imageKey: string;
  imageUrl: string;
  marketPrice: null | number;
  price: number;
  rowKey: string;
  skuCode: string;
  soldCount: number;
  specLabel: string;
  specValues: MallSpecValueDTO[];
  status: MallBinaryStatus;
  stock: number;
}

/** 生成与后端一致的规格组合去重指纹。 */
export function buildSkuSpecFingerprint(
  specValues: ReadonlyArray<MallSpecValueDTO>,
): string {
  return specValues
    .map((item) => `${item.name.trim()}=${item.value.trim()}`)
    .toSorted()
    .join('|');
}

/**
 * 基于多规格维度定义生成笛卡尔积 SKU 行，并按指纹精准保留既有 SKU 的 id、编码、售价、库存、销量与图片。
 */
export function generateCartesianSkus(
  specGroups: ReadonlyArray<MallSpecGroupDTO>,
  existingSkus: ReadonlyArray<EditableMallSkuRow>,
): EditableMallSkuRow[] {
  const validGroups = specGroups
    .map((group) => ({
      name: group.name.trim(),
      values: [
        ...new Set(
          group.values.map((val) => val.trim()).filter((val) => val.length > 0),
        ),
      ],
    }))
    .filter((group) => group.name.length > 0 && group.values.length > 0);

  if (validGroups.length === 0) {
    return [];
  }

  const existingByFingerprint = new Map<string, EditableMallSkuRow>();
  for (const sku of existingSkus) {
    if (sku.specValues.length > 0) {
      existingByFingerprint.set(buildSkuSpecFingerprint(sku.specValues), sku);
    }
  }

  let combinations: MallSpecValueDTO[][] = [[]];
  for (const group of validGroups) {
    const next: MallSpecValueDTO[][] = [];
    for (const combo of combinations) {
      for (const value of group.values) {
        next.push([...combo, { name: group.name, value }]);
      }
    }
    combinations = next;
  }

  return combinations.map((specValues) => {
    const fingerprint = buildSkuSpecFingerprint(specValues);
    const matched = existingByFingerprint.get(fingerprint);
    const specLabel = specValues.map((item) => item.value).join(' / ');
    if (matched) {
      return {
        ...matched,
        rowKey: matched.id ? `sku-${matched.id}` : `fp-${fingerprint}`,
        specLabel,
        specValues,
      };
    }
    return {
      imageKey: '',
      imageUrl: '',
      marketPrice: null,
      price: 0,
      rowKey: `fp-${fingerprint}`,
      skuCode: '',
      soldCount: 0,
      specLabel,
      specValues,
      status: 0,
      stock: 0,
    };
  });
}

/** 不可变上移/下移数组元素。 */
export function moveArrayItem<T>(
  list: ReadonlyArray<T>,
  index: number,
  direction: 'down' | 'up',
): T[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (
    index < 0 ||
    index >= list.length ||
    targetIndex < 0 ||
    targetIndex >= list.length
  ) {
    return [...list];
  }
  const cloned = [...list];
  const current = cloned[index];
  const target = cloned[targetIndex];
  if (current === undefined || target === undefined) {
    return cloned;
  }
  cloned[index] = target;
  cloned[targetIndex] = current;
  return cloned;
}

function readOptionalTrimmed(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function readBinaryValue(value: unknown): MallBinaryStatus | undefined {
  return value === 0 || value === 1 ? value : undefined;
}

/** 归一化轮播列表查询参数。 */
export function normalizeMallBannerSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MallBannerPageQuery> {
  return {
    linkType: readOptionalTrimmed(
      formValues.linkType,
    ) as MallBannerPageQuery['linkType'],
    status: readBinaryValue(formValues.status),
    title: readOptionalTrimmed(formValues.title),
  };
}

/** 归一化商品分类查询状态参数。 */
export function normalizeMallCategorySearchQuery(
  formValues: Record<string, unknown>,
): MallBinaryStatus | undefined {
  return readBinaryValue(formValues.status);
}

/** 归一化商品列表查询参数。 */
export function normalizeMallProductSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MallProductPageQuery> {
  return {
    categoryId: readOptionalTrimmed(formValues.categoryId),
    isRecommended: readBinaryValue(formValues.isRecommended),
    keyword: readOptionalTrimmed(formValues.keyword),
    saleStatus: readOptionalTrimmed(
      formValues.saleStatus,
    ) as MallProductPageQuery['saleStatus'],
  };
}

/** 归一化订单列表查询参数（拆解下单时间区间并清理空白串）。 */
export function normalizeMallOrderSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MallOrderAdminPageQuery> {
  const range = Array.isArray(formValues.createTimeRange)
    ? formValues.createTimeRange
    : undefined;
  return {
    afterSaleStatus: readOptionalTrimmed(
      formValues.afterSaleStatus,
    ) as MallOrderAdminPageQuery['afterSaleStatus'],
    createTimeEnd: readOptionalTrimmed(range?.[1]),
    createTimeStart: readOptionalTrimmed(range?.[0]),
    orderNo: readOptionalTrimmed(formValues.orderNo),
    payAnomaly: readBinaryValue(formValues.payAnomaly),
    receiverPhone: readOptionalTrimmed(formValues.receiverPhone),
    status: readOptionalTrimmed(
      formValues.status,
    ) as MallOrderAdminPageQuery['status'],
  };
}

/** 归一化售后退款台账查询参数。 */
export function normalizeMallAfterSaleSearchQuery(
  formValues: Record<string, unknown>,
): Partial<MallAfterSaleAdminPageQuery> {
  const range = Array.isArray(formValues.createTimeRange)
    ? formValues.createTimeRange
    : undefined;
  return {
    afterSaleNo: readOptionalTrimmed(formValues.afterSaleNo),
    afterSaleType: readOptionalTrimmed(
      formValues.afterSaleType,
    ) as MallAfterSaleAdminPageQuery['afterSaleType'],
    createTimeEnd: readOptionalTrimmed(range?.[1]),
    createTimeStart: readOptionalTrimmed(range?.[0]),
    orderNo: readOptionalTrimmed(formValues.orderNo),
    status: readOptionalTrimmed(
      formValues.status,
    ) as MallAfterSaleAdminPageQuery['status'],
  };
}

/** 安全写入系统剪贴板。 */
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
