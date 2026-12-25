import type {
  MallAfterSaleAdminDetailVO,
  MallBannerVO,
  MallCategoryTreeVO,
  MallOrderAdminDetailVO,
  MallOrderAdminPageItemVO,
  MallProductDetailVO,
} from '../api/mall';

import type { AdminProfileVO } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError, createPageResult, requestClient } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';
import { registerSolidIcons } from '#/utils';

import MallAfterSaleDetailDrawer from '../components/mall-after-sale-detail-drawer.vue';
import MallBannerFormDrawer from '../components/mall-banner-form-drawer.vue';
import MallCategoryFormDrawer from '../components/mall-category-form-drawer.vue';
import MallOrderDetailDrawer from '../components/mall-order-detail-drawer.vue';
import MallOrderShipModal from '../components/mall-order-ship-modal.vue';
import MallProductFormDrawer from '../components/mall-product-form-drawer.vue';
import MallSkuStockModal from '../components/mall-sku-stock-modal.vue';
import extMallDescriptor from '../index';
import {
  createMallAfterSaleColumns,
  createMallBannerColumns,
  createMallCategoryColumns,
  createMallOrderColumns,
  createMallProductColumns,
  sumVisibleColumnWidths,
} from '../mall-config';
import {
  CATEGORY_DELETE_BLOCKED_ALERT,
  containsForbiddenHtml,
  flattenCategoryOptions,
  formatMallAmount,
  formatMallPriceRange,
  formatMallReceiverPhoneDisplay,
  generateCartesianSkus,
  isCategoryDeleteBlockedError,
  isProductDeleteBlockedError,
  isProductOnSaleInvalidError,
  MALL_ERROR_CODES,
  MALL_EXACT_PHONE_HINT,
  MALL_PERMS,
  moveArrayItem,
  normalizeMallAfterSaleSearchQuery,
  normalizeMallOrderSearchQuery,
  PRODUCT_DELETE_BLOCKED_ALERT,
  PRODUCT_ON_SALE_INVALID_ALERT,
  validateMallImageFile,
} from '../mall-helper';
import ExtMallAfterSalesView from '../views/after-sales/index.vue';
import ExtMallBannersView from '../views/banners/index.vue';
import ExtMallCategoriesView from '../views/categories/index.vue';
import ExtMallOrdersView from '../views/orders/index.vue';
import ExtMallProductsView from '../views/products/index.vue';

/**
 * VBen 端 `ext-mall` 67000 商城管理 5 页面、多规格与结构化详情抽屉、订单/售后弹窗及零 `@atengk/*` 架构守卫单测（#333）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

const ALL_MALL_PERMS = Object.values(MALL_PERMS);

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['mall'],
    nickname: '测试管理员',
    passwordNeedsChange: false,
    permissions: ALL_MALL_PERMS,
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function createSampleBanner(
  overrides: Partial<MallBannerVO> = {},
): MallBannerVO {
  return {
    createTime: '2026-12-20 10:00:00',
    id: '90071992547510001',
    imageKey: 'mall/banner/spring.png',
    imageUrl: 'https://cdn.example.com/signed/spring.png',
    linkTarget: '3001',
    linkType: 'PRODUCT',
    sort: 10,
    status: 0,
    title: '春季茶器上新',
    updateTime: '2026-12-25 08:00:00',
    ...overrides,
  };
}

function createSampleCategoryTree(): MallCategoryTreeVO[] {
  return [
    {
      categoryName: '茶具器皿',
      children: [
        {
          categoryName: '手工紫砂',
          children: [],
          iconKey: null,
          iconUrl: null,
          id: '102',
          parentId: '101',
          sort: 1,
          status: 0,
        },
      ],
      iconKey: 'mall/category/tea.png',
      iconUrl: 'https://cdn.example.com/tea.png',
      id: '101',
      parentId: '0',
      sort: 1,
      status: 0,
    },
  ];
}

function createSampleProductDetail(
  overrides: Partial<MallProductDetailVO> = {},
): MallProductDetailVO {
  return {
    categoryId: '102',
    categoryName: '手工紫砂',
    coverKey: 'mall/product/cover.png',
    coverUrl: 'https://cdn.example.com/product/cover.png',
    createTime: '2026-12-20 09:00:00',
    detailBlocks: [
      {
        caption: null,
        content: '第一段详情文案',
        imageKey: null,
        imageUrl: null,
        type: 'TEXT',
      },
      {
        caption: null,
        content: '第二段详情文案',
        imageKey: null,
        imageUrl: null,
        type: 'TEXT',
      },
      {
        caption: '工艺实拍',
        content: null,
        imageKey: 'mall/product/detail-1.png',
        imageUrl: 'https://cdn.example.com/product/detail-1.png',
        type: 'IMAGE',
      },
    ],
    id: '3001',
    isRecommended: 1,
    maxPrice: 299,
    minPrice: 199,
    salesCount: 18,
    saleStatus: 'ON_SALE',
    skus: [
      {
        id: '30011',
        imageKey: 'mall/sku/black.png',
        imageUrl: 'https://cdn.example.com/sku/black.png',
        marketPrice: 329,
        price: 199,
        skuCode: 'SKU-BLACK',
        soldCount: 18,
        specLabel: '墨黑',
        specValues: [{ name: '颜色', value: '墨黑' }],
        spuId: '3001',
        status: 0,
        stock: 42,
      },
    ],
    sliderImageKeys: ['mall/product/slider-1.png'],
    sliderImages: ['https://cdn.example.com/product/slider-1.png'],
    sort: 5,
    specMode: 'MULTI',
    specSchema: [{ name: '颜色', values: ['墨黑'] }],
    spuCode: 'SPU-TEA-01',
    spuName: '景德镇茶壶套装',
    subtitle: '礼盒装手工陶瓷',
    updateTime: '2026-12-25 09:00:00',
    ...overrides,
  };
}

function createSampleOrderRow(
  overrides: Partial<MallOrderAdminPageItemVO> = {},
): MallOrderAdminPageItemVO {
  return {
    afterSaleStatus: 'NONE',
    closeReason: null,
    closeTime: null,
    createTime: '2026-12-24 10:00:00',
    expireTime: null,
    firstItemImageUrl: null,
    firstItemName: '景德镇茶壶套装',
    freightAmount: 0,
    goodsAmount: 199,
    id: '4001',
    itemCount: 1,
    memberId: '8001',
    memberNickname: '测试会员',
    memberNo: 'M8001',
    merchantRemark: null,
    orderNo: 'MO202612240001',
    payAmount: 199,
    payAnomaly: 0,
    payChannel: 'MOCK',
    payOrderNo: 'PO202612240001',
    payTime: '2026-12-24 10:05:00',
    receiverName: '张三',
    receiverPhone: '138****5678',
    receiveTime: null,
    shipCompany: null,
    shipNo: null,
    shipTime: null,
    status: 'PENDING_SHIP',
    ...overrides,
  };
}

function createSampleOrderDetail(
  overrides: Partial<MallOrderAdminDetailVO> = {},
): MallOrderAdminDetailVO {
  return {
    afterSales: [],
    afterSaleStatus: 'NONE',
    buyerRemark: '请加固包装',
    closeReason: null,
    closeTime: null,
    createTime: '2026-12-24 10:00:00',
    expireTime: null,
    freightAmount: 0,
    goodsAmount: 199,
    id: '4002',
    items: [
      {
        id: '40021',
        imageKey: 'mall/sku/black.png',
        imageUrl: 'https://cdn.example.com/sku/black.png',
        qty: 1,
        skuId: '30011',
        specLabel: '墨黑',
        spuId: '3001',
        spuName: '景德镇茶壶套装',
        subtotal: 199,
        unitPrice: 199,
      },
    ],
    member: {
      avatarUrl: null,
      gender: 1,
      lastLoginTime: '2026-12-24 09:00:00',
      memberId: '8001',
      memberNo: 'M8001',
      nickname: '测试会员',
      phone: '138****5678',
      registerChannel: 'WECHAT_MP',
      status: 0,
      tenantId: '0',
    },
    memberId: '8001',
    merchantRemark: '待人工核实',
    orderNo: 'MO202612240002',
    payAmount: 199,
    payAnomaly: 1,
    payChannel: 'WECHAT_PAY',
    payOrderNo: 'PO202612240002',
    payTime: '2026-12-24 10:40:00',
    receiverAddress: '西湖区文三路 100 号',
    receiverName: '李四',
    receiverPhone: '13812345678',
    receiverRegion: '浙江省 杭州市',
    receiveTime: null,
    shipCompany: '顺丰速运',
    shipNo: 'SF123456789',
    shipTime: '2026-12-24 12:00:00',
    status: 'SHIPPED',
    updateTime: '2026-12-24 12:00:00',
    ...overrides,
  };
}

function createSampleAfterSaleDetail(
  overrides: Partial<MallAfterSaleAdminDetailVO> = {},
): MallAfterSaleAdminDetailVO {
  return {
    afterSaleNo: 'AS202612250001',
    afterSaleType: 'RETURN_REFUND',
    auditRemark: null,
    auditTime: null,
    createTime: '2026-12-25 09:00:00',
    description: '茶杯有轻微磕碰',
    evidenceKeys: ['mall-private/after-sale/ev1.png'],
    evidenceUrls: ['https://private.example.com/ev1.png?token=signed-2h'],
    id: '5001',
    items: [
      {
        id: '40021',
        imageKey: 'mall/sku/black.png',
        imageUrl: 'https://cdn.example.com/sku/black.png',
        qty: 1,
        skuId: '30011',
        specLabel: '墨黑',
        spuId: '3001',
        spuName: '景德镇茶壶套装',
        subtotal: 199,
        unitPrice: 199,
      },
    ],
    member: null,
    memberId: '8001',
    orderId: '4002',
    orderNo: 'MO202612240002',
    orderStatus: 'SHIPPED',
    outRefundBizNo: null,
    payChannel: 'WECHAT_PAY',
    payOrderNo: 'PO202612240002',
    payRefundNo: null,
    payTime: '2026-12-24 10:40:00',
    reason: '商品破损',
    receiverAddress: '西湖区文三路 100 号',
    receiverName: '李四',
    receiverPhone: '13812345678',
    receiverRegion: '浙江省 杭州市',
    receiveTime: null,
    refundAmount: 199,
    refundFailReason: '商户基本户余额不足',
    refundTime: null,
    retrySeq: 1,
    returnCompany: null,
    returnInstructions: null,
    returnNo: null,
    shipCompany: '顺丰速运',
    shipNo: 'SF123456789',
    shipTime: '2026-12-24 12:00:00',
    status: 'APPLIED',
    updateTime: '2026-12-25 09:05:00',
    ...overrides,
  };
}

function collectFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === '__tests__' || entry === 'dist') {
        continue;
      }
      result.push(...collectFiles(full));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(full);
    }
  }
  return result;
}

async function mountWithVben(
  rootComponent: Parameters<typeof createApp>[0],
  options: {
    enabledExtensions?: string[];
    permissions?: string[];
    props?: Record<string, unknown>;
    tenantId?: string;
  } = {},
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: { render: () => h('div') }, path: '/' }],
  });
  await router.push('/');
  await router.isReady();

  const app = createApp(rootComponent, options.props);
  await initStores(app, {
    namespace: `ext-mall-${Date.now()}-${Math.random()}`,
  });
  await setupI18n(app);
  app.use(router);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  accessStore.setAccessCodes(options.permissions ?? ALL_MALL_PERMS);
  accessStore.setAccessToken('valid-token');

  const authStore = useAuthStore();
  authStore.profile = createProfile({
    enabledExtensions: options.enabledExtensions ?? ['mall'],
    permissions: options.permissions ?? ALL_MALL_PERMS,
    tenantId: options.tenantId ?? '0',
  });

  const tenantStore = useTenantStore();
  tenantStore.activeTenantId = options.tenantId ?? '0';

  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
  };
}

describe('vben ext-mall 67000 5 views, SKU/block editors, order/after-sale workflows & zero @atengk/* (#333)', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    registerSolidIcons();
    await initComponentAdapter();
    await initSetupVbenForm();
    initVbenVxeTable();
    vi.spyOn(message, 'success').mockImplementation((() => undefined) as never);
    vi.spyOn(message, 'warning').mockImplementation((() => undefined) as never);
    vi.spyOn(message, 'error').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('registers mall descriptor, 5 view paths, 1440px column budgets, helper guards & zero @atengk/* boundary', () => {
    expect(extMallDescriptor).toEqual({ id: 'mall', name: '商城管理' });
    expect(normalizeViewComponentPath('ext/mall/banners/index')).toBe(
      '/ext/mall/banners/index.vue',
    );
    expect(normalizeViewComponentPath('ext/mall/categories/index')).toBe(
      '/ext/mall/categories/index.vue',
    );
    expect(normalizeViewComponentPath('ext/mall/products/index')).toBe(
      '/ext/mall/products/index.vue',
    );
    expect(normalizeViewComponentPath('ext/mall/orders/index')).toBe(
      '/ext/mall/orders/index.vue',
    );
    expect(normalizeViewComponentPath('ext/mall/after-sales/index')).toBe(
      '/ext/mall/after-sales/index.vue',
    );

    expect(
      sumVisibleColumnWidths(createMallBannerColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMallCategoryColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMallProductColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMallOrderColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMallAfterSaleColumns()),
    ).toBeLessThanOrEqual(1146);

    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(17);
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      const code = content.replaceAll(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '');
      expect(code).not.toMatch(
        /@atengk\/|['"]ant-design-vue['"]|@logicflow\/|['"](?:katex|mermaid|prismjs)['"]/,
      );
      expect(code).not.toMatch(
        /\bas\s+any\b|@ts-expect-error|\bv-html\b|innerHTML|!important/,
      );
      expect(code).not.toMatch(/#\/modules\/ext-mall/);
      expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content).not.toMatch(/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i);
    }

    expect(
      isCategoryDeleteBlockedError(
        new AdminApiError({
          code: MALL_ERROR_CODES.CATEGORY_HAS_CHILDREN_OR_PRODUCTS,
          msg: '禁止删除',
        }),
      ),
    ).toBe(true);
    expect(
      isProductDeleteBlockedError(
        new AdminApiError({
          code: MALL_ERROR_CODES.PRODUCT_DELETE_FORBIDDEN,
          msg: '禁止删除商品',
        }),
      ),
    ).toBe(true);
    expect(
      isProductOnSaleInvalidError(
        new AdminApiError({
          code: MALL_ERROR_CODES.PRODUCT_ON_SALE_INVALID,
          msg: '上架校验失败',
        }),
      ),
    ).toBe(true);
    expect(formatMallAmount(99.5)).toBe('¥99.50');
    expect(formatMallPriceRange(199, 199)).toBe('¥199.00');
    expect(formatMallPriceRange(199, 299)).toBe('¥199.00 ~ ¥299.00');
    expect(formatMallReceiverPhoneDisplay('13812345678')).toBe('138****5678');
    expect(containsForbiddenHtml('<script>alert(1)</script>')).toBe(true);
    expect(containsForbiddenHtml('纯文本说明')).toBe(false);
    expect(validateMallImageFile({ name: 'bad.gif', size: 100 })).toContain(
      'webp',
    );
    expect(
      validateMallImageFile({ name: 'big.png', size: 6 * 1024 * 1024 }),
    ).toContain('5MB');
    expect(validateMallImageFile({ name: 'ok.webp', size: 1024 })).toBe('');

    const flat = flattenCategoryOptions(createSampleCategoryTree());
    expect(flat.map((item) => item.label)).toEqual([
      '茶具器皿',
      '茶具器皿 / 手工紫砂',
    ]);

    const skus = generateCartesianSkus(
      [
        { name: '颜色', values: ['墨黑', '素白'] },
        { name: '尺寸', values: ['标准'] },
      ],
      [
        {
          id: 'sku-keep',
          imageKey: 'mall/sku/old.png',
          imageUrl: 'https://cdn.example.com/old.png',
          marketPrice: 300,
          price: 199,
          rowKey: 'sku-keep',
          skuCode: 'OLD-1',
          soldCount: 12,
          specLabel: '墨黑 / 标准',
          specValues: [
            { name: '颜色', value: '墨黑' },
            { name: '尺寸', value: '标准' },
          ],
          status: 0,
          stock: 30,
        },
      ],
    );
    expect(skus).toHaveLength(2);
    expect(skus[0]).toMatchObject({
      id: 'sku-keep',
      soldCount: 12,
      stock: 30,
    });
    expect(moveArrayItem(['a', 'b', 'c'], 1, 'up')).toEqual(['b', 'a', 'c']);
    expect(
      normalizeMallOrderSearchQuery({
        createTimeRange: [' 2026-12-01 00:00:00 ', '2026-12-25 23:59:59'],
        receiverPhone: ' 13812345678 ',
      }),
    ).toMatchObject({
      createTimeEnd: '2026-12-25 23:59:59',
      createTimeStart: '2026-12-01 00:00:00',
      receiverPhone: '13812345678',
    });
    expect(
      normalizeMallAfterSaleSearchQuery({
        afterSaleNo: ' AS001 ',
        afterSaleType: 'RETURN_REFUND',
      }),
    ).toMatchObject({
      afterSaleNo: 'AS001',
      afterSaleType: 'RETURN_REFUND',
    });
  });

  it('renders zero DOM and issues zero requests when mall extension is disabled', async () => {
    const getSpy = vi
      .spyOn(requestClient, 'get')
      .mockResolvedValue(createPageResult([], 0));

    for (const [comp, testId] of [
      [ExtMallBannersView, 'ext-mall-banners-page'],
      [ExtMallCategoriesView, 'ext-mall-categories-page'],
      [ExtMallProductsView, 'ext-mall-products-page'],
      [ExtMallOrdersView, 'ext-mall-orders-page'],
      [ExtMallAfterSalesView, 'ext-mall-after-sales-page'],
    ] as const) {
      const ctx = await mountWithVben(comp, { enabledExtensions: [] });
      await nextTick();
      expect(
        ctx.container.querySelector(`[data-testid="${testId}"]`),
      ).toBeNull();
      ctx.cleanup();
    }

    expect(getSpy).not.toHaveBeenCalled();
  });

  it('handles 67100 banner drawer whitelist target selection & imageKey submission', async () => {
    const banner = createSampleBanner();
    vi.spyOn(requestClient, 'get').mockResolvedValue(
      createPageResult(
        [{ id: '3001', spuCode: 'SPU-TEA-01', spuName: '景德镇茶壶套装' }],
        1,
      ),
    );
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(banner);

    const ctx = await mountWithVben(MallBannerFormDrawer, {
      props: {
        banner,
        mode: 'edit',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      expect(document.body.querySelector('input[type="url"]')).toBeNull();
      expect(document.body.textContent).toContain('白名单');

      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-banner-submit-btn"]',
        )
        ?.click();

      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          `/admin/ext/mall/banners/${banner.id}`,
          expect.objectContaining({
            imageUrl: 'mall/banner/spring.png',
            linkTarget: '3001',
            linkType: 'PRODUCT',
          }),
          { silentError: true },
        );
      });
    } finally {
      ctx.cleanup();
    }
  });

  it('enforces 67200 category tree add-child only on root nodes & 128007 alert guard', async () => {
    const tree = createSampleCategoryTree();
    vi.spyOn(requestClient, 'get').mockResolvedValue(tree);

    const viewCtx = await mountWithVben(ExtMallCategoriesView);
    try {
      await vi.waitFor(() => {
        expect(
          viewCtx.container.querySelector(
            '[data-testid="mall-category-add-child-btn-101"]',
          ),
        ).not.toBeNull();
      });
      expect(
        viewCtx.container.querySelector(
          '[data-testid="mall-category-add-child-btn-102"]',
        ),
      ).toBeNull();
    } finally {
      viewCtx.cleanup();
    }

    const drawerCtx = await mountWithVben(MallCategoryFormDrawer, {
      props: {
        category: tree[0],
        categoryTree: tree,
        mode: 'edit',
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      expect(document.body.textContent).toContain('不可降级为二级分类');
    } finally {
      drawerCtx.cleanup();
    }

    const categoriesPageSource = readFileSync(
      resolve(moduleRoot, 'views/categories/index.vue'),
      'utf8',
    );
    expect(categoriesPageSource).toContain('CATEGORY_DELETE_BLOCKED_ALERT');
    expect(CATEGORY_DELETE_BLOCKED_ALERT).toContain('停用');
  });

  it('enforces 67300 product drawer readonly SKU stock/soldCount, block reorder, HTML rejection & stock modal PUT', async () => {
    const detail = createSampleProductDetail();
    vi.spyOn(requestClient, 'get').mockResolvedValue(detail);
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(detail);

    const drawerCtx = await mountWithVben(MallProductFormDrawer, {
      props: {
        categoryOptions: flattenCategoryOptions(createSampleCategoryTree()),
        mode: 'edit',
        open: true,
        productId: detail.id,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mall-sku-stock-readonly-30011"]',
          )?.textContent,
        ).toContain('42');
      });
      expect(
        document.body.querySelector('[data-testid="mall-sku-sold-30011"]')
          ?.textContent,
      ).toContain('18');

      // 上移第二个详情文本块
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-detail-block-up-1"]',
        )
        ?.click();
      await nextTick();
      const firstBlockTextarea =
        document.body.querySelector<HTMLTextAreaElement>(
          '[data-testid="mall-detail-block-text-0"]',
        );
      expect(firstBlockTextarea?.value).toBe('第二段详情文案');

      // 注入 HTML 标签并提交，前端拦截且不发出 PUT
      if (firstBlockTextarea) {
        firstBlockTextarea.value = '<script>alert(1)</script>';
        firstBlockTextarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-product-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="mall-product-form-error"]')
            ?.textContent,
        ).toContain('HTML');
      });
      expect(putSpy).not.toHaveBeenCalled();

      // 恢复合法文本并提交，确认既有 SKU 省略 stock 字段且图片提交 objectKey
      if (firstBlockTextarea) {
        firstBlockTextarea.value = '安全纯文本卖点';
        firstBlockTextarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-product-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledTimes(1);
      });
      const payload = putSpy.mock.calls[0]?.[1] as {
        coverUrl: string;
        detailBlocks: Array<{ imageUrl?: string; type: string }>;
        skus: Array<Record<string, unknown>>;
      };
      expect(payload.coverUrl).toBe('mall/product/cover.png');
      expect('stock' in (payload.skus[0] ?? {})).toBe(false);
      expect(payload.skus[0]?.id).toBe('30011');
      expect(payload.detailBlocks[2]?.imageUrl).toBe(
        'mall/product/detail-1.png',
      );
    } finally {
      drawerCtx.cleanup();
    }

    // 快捷调库存弹窗提交 PUT .../stock
    putSpy.mockClear();
    putSpy.mockResolvedValue({ ...detail.skus[0], stock: 43 });
    const stockCtx = await mountWithVben(MallSkuStockModal, {
      props: {
        open: true,
        productId: detail.id,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="mall-stock-submit-btn"]'),
        ).not.toBeNull();
      });
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-stock-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          '/admin/ext/mall/products/3001/skus/30011/stock',
          { mode: 'INCREASE', quantity: 1 },
          { silentError: true },
        );
      });
    } finally {
      stockCtx.cleanup();
    }

    const productsPageSource = readFileSync(
      resolve(moduleRoot, 'views/products/index.vue'),
      'utf8',
    );
    expect(productsPageSource).toContain('PRODUCT_ON_SALE_INVALID_ALERT');
    expect(productsPageSource).toContain('PRODUCT_DELETE_BLOCKED_ALERT');
    expect(PRODUCT_ON_SALE_INVALID_ALERT).toContain('SKU');
    expect(PRODUCT_DELETE_BLOCKED_ALERT).toContain('下架');
  });

  it('handles 67400 order hint, plaintext phone, payAnomaly alert, remark save & SHIPPED logistics update', async () => {
    const orderPending = createSampleOrderRow();
    const orderShipped = createSampleOrderRow({
      id: '4002',
      orderNo: 'MO202612240002',
      payAnomaly: 1,
      shipCompany: '顺丰速运',
      shipNo: 'SF123456789',
      status: 'SHIPPED',
    });
    vi.spyOn(requestClient, 'get').mockResolvedValue(
      createPageResult([orderPending, orderShipped], 2),
    );

    const viewCtx = await mountWithVben(ExtMallOrdersView);
    try {
      await vi.waitFor(() => {
        expect(
          viewCtx.container.querySelector(
            '[data-testid="mall-orders-phone-hint"]',
          )?.textContent,
        ).toContain(MALL_EXACT_PHONE_HINT);
        expect(
          viewCtx.container.querySelector(
            '[data-testid="mall-order-anomaly-badge-4002"]',
          ),
        ).not.toBeNull();
      });
      expect(
        viewCtx.container.querySelector(
          '[data-testid="mall-order-ship-btn-4001"]',
        ),
      ).not.toBeNull();
      expect(
        viewCtx.container.querySelector(
          '[data-testid="mall-order-logistics-btn-4002"]',
        ),
      ).not.toBeNull();
    } finally {
      viewCtx.cleanup();
    }

    const detail = createSampleOrderDetail();
    vi.spyOn(requestClient, 'get').mockResolvedValue(detail);
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(detail);

    const detailCtx = await mountWithVben(MallOrderDetailDrawer, {
      props: {
        open: true,
        orderId: detail.id,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mall-order-detail-anomaly-alert"]',
          ),
        ).not.toBeNull();
      });
      expect(
        document.body.querySelector('[data-testid="mall-order-detail-phone"]')
          ?.textContent,
      ).toContain('13812345678');

      const remarkInput = document.body.querySelector<HTMLTextAreaElement>(
        '[data-testid="mall-order-remark-input"]',
      );
      if (remarkInput) {
        remarkInput.value = '已电话联系客户退款';
        remarkInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-order-remark-save-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          '/admin/ext/mall/orders/4002/remark',
          { merchantRemark: '已电话联系客户退款' },
          { silentError: true },
        );
      });
    } finally {
      detailCtx.cleanup();
    }

    putSpy.mockClear();
    const shipCtx = await mountWithVben(MallOrderShipModal, {
      props: {
        mode: 'logistics',
        open: true,
        order: {
          id: '4002',
          orderNo: 'MO202612240002',
          shipCompany: '顺丰速运',
          shipNo: 'SF123456789',
        },
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await nextTick();
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-order-ship-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(putSpy).toHaveBeenCalledWith(
          '/admin/ext/mall/orders/4002/logistics',
          { shipCompany: '顺丰速运', shipNo: 'SF123456789' },
          { silentError: true },
        );
      });
    } finally {
      shipCtx.cleanup();
    }
  });

  it('handles 67500 after-sale evidence preview, refundFailReason alert, RETURN_REFUND audit, confirm-receive & sync-refund', async () => {
    const appliedDetail = createSampleAfterSaleDetail();
    vi.spyOn(requestClient, 'get').mockResolvedValue(appliedDetail);
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue({ ...appliedDetail, status: 'APPROVED' });
    const confirmSpy = vi
      .spyOn(Modal, 'confirm')
      .mockImplementation((() => undefined) as never);

    const appliedCtx = await mountWithVben(MallAfterSaleDetailDrawer, {
      props: {
        afterSaleId: appliedDetail.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mall-after-sale-fail-alert"]',
          )?.textContent,
        ).toContain('商户基本户余额不足');
      });
      expect(
        document.body
          .querySelector('[data-testid="mall-after-sale-evidence-list"] img')
          ?.getAttribute('src'),
      ).toContain('signed-2h');

      const instrInput = document.body.querySelector<HTMLTextAreaElement>(
        '[data-testid="mall-after-sale-return-instructions-input"]',
      );
      if (instrInput) {
        instrInput.value = '寄回至杭州仓售后组 0571-88888888';
        instrInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const remarkInput = document.body.querySelector<HTMLTextAreaElement>(
        '[data-testid="mall-after-sale-audit-remark-input"]',
      );
      if (remarkInput) {
        remarkInput.value = '同意退货';
        remarkInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-after-sale-audit-submit-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          '/admin/ext/mall/after-sales/5001/audit',
          {
            approved: true,
            auditRemark: '同意退货',
            returnInstructions: '寄回至杭州仓售后组 0571-88888888',
          },
          { silentError: true },
        );
      });
    } finally {
      appliedCtx.cleanup();
    }

    // APPROVED + RETURN_REFUND 显示确认收货退款按钮并警示不自动回补库存
    const approvedDetail = createSampleAfterSaleDetail({
      id: '5002',
      refundFailReason: null,
      status: 'APPROVED',
    });
    vi.spyOn(requestClient, 'get').mockResolvedValue(approvedDetail);
    const approvedCtx = await mountWithVben(MallAfterSaleDetailDrawer, {
      props: {
        afterSaleId: approvedDetail.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mall-after-sale-confirm-receive-btn"]',
          ),
        ).not.toBeNull();
      });
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-after-sale-confirm-receive-btn"]',
        )
        ?.click();
      expect(confirmSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.stringContaining('不会自动回补商品库存'),
        }),
      );
    } finally {
      approvedCtx.cleanup();
    }

    // REFUNDING 手动同步退款状态
    postSpy.mockClear();
    const refundingDetail = createSampleAfterSaleDetail({
      id: '5003',
      refundFailReason: null,
      status: 'REFUNDING',
    });
    vi.spyOn(requestClient, 'get').mockResolvedValue(refundingDetail);
    postSpy.mockResolvedValue({ ...refundingDetail, status: 'REFUNDED' });
    const refundingCtx = await mountWithVben(MallAfterSaleDetailDrawer, {
      props: {
        afterSaleId: refundingDetail.id,
        open: true,
        'onUpdate:open': () => undefined,
      },
    });
    try {
      await vi.waitFor(() => {
        expect(
          document.body.querySelector(
            '[data-testid="mall-after-sale-sync-refund-btn"]',
          ),
        ).not.toBeNull();
      });
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-testid="mall-after-sale-sync-refund-btn"]',
        )
        ?.click();
      await vi.waitFor(() => {
        expect(postSpy).toHaveBeenCalledWith(
          '/admin/ext/mall/after-sales/5003/sync-refund',
          undefined,
          { silentError: true },
        );
      });
    } finally {
      refundingCtx.cleanup();
    }
  });
});
