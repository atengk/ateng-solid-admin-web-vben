import type {
  MallAfterSaleAdminPageItemVO,
  MallBannerVO,
  MallCategoryTreeVO,
  MallOrderAdminPageItemVO,
  MallProductPageItemVO,
} from './api/mall';
import type { MallFlatCategoryOption } from './mall-helper';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  MALL_AFTER_SALE_STATUS_OPTIONS,
  MALL_AFTER_SALE_TYPE_OPTIONS,
  MALL_BANNER_LINK_TYPE_OPTIONS,
  MALL_BINARY_STATUS_OPTIONS,
  MALL_EXACT_PHONE_PLACEHOLDER,
  MALL_ORDER_AFTER_SALE_STATUS_OPTIONS,
  MALL_ORDER_STATUS_OPTIONS,
  MALL_PAY_ANOMALY_OPTIONS,
  MALL_RECOMMEND_OPTIONS,
  MALL_SALE_STATUS_OPTIONS,
} from './mall-helper';

/**
 * VBen 精简示范精品商城 5 页列表检索表单 Schema 与 VxeTable 列定义工厂（67100 ~ 67500）。
 * 全部默认可见列宽总和严格 <= 1146px（1440x900 展开侧栏视口预算）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

/** 统计 1440px 视口默认可见列宽总和（供列预算单测断言）。 */
export function sumVisibleColumnWidths(
  columns: ReadonlyArray<{
    minWidth?: number | string;
    visible?: boolean;
    width?: number | string;
  }>,
): number {
  let total = 0;
  for (const col of columns) {
    if (col.visible === false) {
      continue;
    }
    const rawWidth = col.width ?? col.minWidth ?? 0;
    const numeric = Number(rawWidth);
    if (Number.isFinite(numeric)) {
      total += numeric;
    }
  }
  return total;
}

/* ==================== 67100 首页配置 ==================== */

export function createMallBannerSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '模糊检索轮播标题' },
      fieldName: 'title',
      label: '轮播标题',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_BANNER_LINK_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部类型',
      },
      fieldName: 'linkType',
      label: '跳转类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_BINARY_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** 67100 首页轮播列定义（默认可见列宽总和 1036px <= 1146px）。 */
export function createMallBannerColumns(): VxeGridPropTypes.Columns<MallBannerVO> {
  return [
    { field: 'id', title: '轮播 ID', visible: false, width: 176 },
    {
      align: 'center',
      field: 'imageUrl',
      showOverflow: false,
      slots: { default: 'imageUrl' },
      title: '预览图',
      width: 104,
    },
    {
      align: 'left',
      field: 'title',
      minWidth: 180,
      slots: { default: 'title' },
      title: '轮播标题',
    },
    {
      align: 'center',
      field: 'linkType',
      showOverflow: false,
      slots: { default: 'linkType' },
      title: '跳转类型',
      width: 108,
    },
    {
      align: 'left',
      field: 'linkTarget',
      slots: { default: 'linkTarget' },
      title: '跳转目标 ID',
      width: 160,
    },
    {
      align: 'center',
      field: 'sort',
      slots: { default: 'sort' },
      title: '排序',
      width: 80,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 88,
    },
    { field: 'createTime', title: '创建时间', visible: false, width: 156 },
    {
      align: 'left',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      width: 156,
    },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 160,
    },
  ];
}

/* ==================== 67200 商品分类 ==================== */

export function createMallCategorySearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_BINARY_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** 67200 两级商品分类树列定义（默认可见列宽总和 876px <= 1146px）。 */
export function createMallCategoryColumns(): VxeGridPropTypes.Columns<MallCategoryTreeVO> {
  return [
    {
      align: 'left',
      field: 'categoryName',
      minWidth: 240,
      slots: { default: 'categoryName' },
      title: '分类名称',
      treeNode: true,
    },
    {
      align: 'center',
      field: 'iconUrl',
      showOverflow: false,
      slots: { default: 'iconUrl' },
      title: '图标',
      width: 80,
    },
    {
      align: 'left',
      field: 'id',
      slots: { default: 'id' },
      title: '分类 ID',
      width: 168,
    },
    {
      align: 'center',
      field: 'sort',
      slots: { default: 'sort' },
      title: '排序',
      width: 80,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 88,
    },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 220,
    },
  ];
}

/* ==================== 67300 商品管理 ==================== */

export function createMallProductSearchSchema(
  categoryOptions: ReadonlyArray<MallFlatCategoryOption> = [],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '商品名称或 SPU 编码' },
      fieldName: 'keyword',
      label: '关键词',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        filterOption: true,
        optionFilterProp: 'label',
        options: categoryOptions.map((item) => ({
          label: item.label,
          value: item.id,
        })),
        placeholder: '全部分类',
        showSearch: true,
      },
      fieldName: 'categoryId',
      label: '商品分类',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_SALE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'saleStatus',
      label: '上架状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_RECOMMEND_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部商品',
      },
      fieldName: 'isRecommended',
      label: '推荐标记',
    },
  ];
}

/** 67300 商品管理列定义（默认可见列宽总和 1100px <= 1146px）。 */
export function createMallProductColumns(): VxeGridPropTypes.Columns<MallProductPageItemVO> {
  return [
    { field: 'id', title: '商品 ID', visible: false, width: 176 },
    { field: 'spuCode', title: '商品编码', visible: false, width: 160 },
    {
      align: 'left',
      field: 'spuName',
      minWidth: 210,
      slots: { default: 'spuName' },
      title: '商品',
    },
    {
      align: 'left',
      field: 'categoryName',
      title: '所属分类',
      width: 124,
    },
    {
      align: 'center',
      field: 'specMode',
      showOverflow: false,
      slots: { default: 'specMode' },
      title: '规格',
      width: 88,
    },
    {
      align: 'right',
      field: 'minPrice',
      slots: { default: 'priceRange' },
      title: '售价区间',
      width: 128,
    },
    {
      align: 'right',
      field: 'totalStock',
      slots: { default: 'totalStock' },
      title: '总库存',
      width: 80,
    },
    {
      align: 'right',
      field: 'salesCount',
      slots: { default: 'salesCount' },
      title: '净销量',
      width: 76,
    },
    {
      align: 'center',
      field: 'isRecommended',
      showOverflow: false,
      slots: { default: 'isRecommended' },
      title: '推荐',
      width: 82,
    },
    {
      align: 'center',
      field: 'saleStatus',
      showOverflow: false,
      slots: { default: 'saleStatus' },
      title: '上架',
      width: 96,
    },
    { field: 'createTime', title: '创建时间', visible: false, width: 156 },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 216,
    },
  ];
}

/* ==================== 67400 订单管理 ==================== */

export function createMallOrderSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '输入商城订单号' },
      fieldName: 'orderNo',
      label: '订单号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'mall-orders-query-phone',
        inputmode: 'numeric',
        maxlength: 11,
        placeholder: MALL_EXACT_PHONE_PLACEHOLDER,
      },
      fieldName: 'receiverPhone',
      label: '收货手机号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_ORDER_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '订单状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_ORDER_AFTER_SALE_STATUS_OPTIONS.map((item) => ({
          ...item,
        })),
        placeholder: '全部售后态',
      },
      fieldName: 'afterSaleStatus',
      label: '售后状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_PAY_ANOMALY_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部订单',
      },
      fieldName: 'payAnomaly',
      label: '支付异常',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'createTimeRange',
      label: '下单时间',
    },
  ];
}

/** 67400 订单管理列定义（默认可见列宽总和 1126px <= 1146px）。 */
export function createMallOrderColumns(): VxeGridPropTypes.Columns<MallOrderAdminPageItemVO> {
  return [
    { field: 'id', title: '订单 ID', visible: false, width: 176 },
    {
      align: 'left',
      field: 'orderNo',
      minWidth: 196,
      showOverflow: false,
      slots: { default: 'orderNo' },
      title: '订单号',
    },
    {
      align: 'left',
      field: 'firstItemName',
      minWidth: 160,
      slots: { default: 'firstItemName' },
      title: '商品摘要',
    },
    {
      align: 'right',
      field: 'payAmount',
      slots: { default: 'payAmount' },
      title: '实付金额',
      width: 96,
    },
    {
      align: 'left',
      field: 'receiverName',
      title: '收货人',
      width: 84,
    },
    {
      align: 'left',
      field: 'receiverPhone',
      slots: { default: 'receiverPhone' },
      title: '收货手机号',
      width: 120,
    },
    { field: 'payOrderNo', title: '支付单号', visible: false, width: 168 },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '主状态',
      width: 88,
    },
    {
      align: 'center',
      field: 'afterSaleStatus',
      showOverflow: false,
      slots: { default: 'afterSaleStatus' },
      title: '售后态',
      width: 88,
    },
    {
      field: 'merchantRemark',
      minWidth: 140,
      title: '商家备注',
      visible: false,
    },
    {
      align: 'left',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '下单时间',
      width: 148,
    },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 146,
    },
  ];
}

/* ==================== 67500 售后退款 ==================== */

export function createMallAfterSaleSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '输入售后单号' },
      fieldName: 'afterSaleNo',
      label: '售后单号',
    },
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '输入关联订单号' },
      fieldName: 'orderNo',
      label: '订单号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_AFTER_SALE_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部类型',
      },
      fieldName: 'afterSaleType',
      label: '售后类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MALL_AFTER_SALE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '售后状态',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'createTimeRange',
      label: '申请时间',
    },
  ];
}

/** 67500 售后退款列定义（默认可见列宽总和 1124px <= 1146px）。 */
export function createMallAfterSaleColumns(): VxeGridPropTypes.Columns<MallAfterSaleAdminPageItemVO> {
  return [
    { field: 'id', title: '售后 ID', visible: false, width: 176 },
    {
      align: 'left',
      field: 'afterSaleNo',
      minWidth: 176,
      slots: { default: 'afterSaleNo' },
      title: '售后单号',
    },
    {
      align: 'left',
      field: 'orderNo',
      slots: { default: 'orderNo' },
      title: '关联订单号',
      width: 166,
    },
    {
      align: 'center',
      field: 'afterSaleType',
      showOverflow: false,
      slots: { default: 'afterSaleType' },
      title: '售后类型',
      width: 92,
    },
    {
      align: 'right',
      field: 'refundAmount',
      slots: { default: 'refundAmount' },
      title: '退款金额',
      width: 96,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '售后状态',
      width: 124,
    },
    { field: 'payRefundNo', title: '支付退款单号', visible: false, width: 166 },
    {
      align: 'center',
      field: 'retrySeq',
      slots: { default: 'retrySeq' },
      title: '重试次数',
      width: 76,
    },
    { field: 'reason', minWidth: 150, title: '申请原因', visible: false },
    {
      align: 'left',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '申请时间',
      width: 148,
    },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 246,
    },
  ];
}
