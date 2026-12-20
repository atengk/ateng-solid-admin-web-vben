import type {
  PayMerchantOptionVO,
  PayMerchantPageItemVO,
  PayNotifyLogPageItemVO,
  PayOrderPageItemVO,
  PayReconcileBatchVO,
  PayRefundItemVO,
} from './api/pay';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  MERCHANT_STATUS_OPTIONS,
  NOTIFY_PROCESS_STATUS_OPTIONS,
  NOTIFY_VERIFY_STATUS_OPTIONS,
  PAY_CHANNEL_OPTIONS,
  PAY_ORDER_REFUND_STATUS_OPTIONS,
  PAY_ORDER_STATUS_OPTIONS,
  PAY_REFUND_STATUS_OPTIONS,
  RECONCILE_BATCH_STATUS_OPTIONS,
  RECONCILE_SOURCE_MODE_OPTIONS,
} from './pay-helper';

/**
 * VBen 统一商业支付中心五 Tab 控制台检索表单 Schema 与 VxeTable 列定义工厂
 * （全部默认可见列宽总和均收敛于 1440px 视口 <= 1146px 零横向溢出预算）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/** 统计表格默认可见列宽总和（供 1440px 视口零横向溢出守护）。 */
export function sumVisibleColumnWidths<T>(
  columns: VxeGridPropTypes.Columns<T>,
): number {
  let total = 0;
  for (const col of columns) {
    if (col.visible === false) {
      continue;
    }
    const raw = col.width ?? col.minWidth ?? 0;
    const numeric = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(numeric)) {
      total += numeric;
    }
  }
  return total;
}

function toMerchantSelectOptions(
  merchantOptions: readonly PayMerchantOptionVO[],
) {
  return merchantOptions.map((item) => ({
    label: `${item.merchantName} (${item.merchantCode})`,
    value: item.id,
  }));
}

/** Tab 1：支付商户检索表单配置。 */
export function createPayMerchantSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '请输入商户名称关键字',
      },
      fieldName: 'merchantName',
      label: '商户名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入商户编码关键字',
      },
      fieldName: 'merchantCode',
      label: '商户编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_CHANNEL_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '支付渠道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MERCHANT_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** Tab 1：支付商户台账列配置（默认可见列宽总和 1106px <= 1146px）。 */
export function createPayMerchantColumns(): VxeGridPropTypes.Columns<PayMerchantPageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '商户 ID', visible: false },
    {
      align: 'left',
      field: 'merchantName',
      minWidth: 146,
      slots: { default: 'merchantName' },
      title: '商户名称',
    },
    {
      align: 'left',
      field: 'merchantCode',
      minWidth: 126,
      slots: { default: 'merchantCode' },
      title: '商户编码',
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '支付渠道',
      width: 100,
    },
    {
      align: 'left',
      field: 'appId',
      minWidth: 136,
      showOverflow: false,
      slots: { default: 'appId' },
      title: 'AppId / 商户号',
    },
    {
      align: 'left',
      field: 'externalMchId',
      title: '外部商户号',
      visible: false,
      width: 128,
    },
    {
      align: 'center',
      field: 'verifyMode',
      showOverflow: false,
      slots: { default: 'verifyMode' },
      title: '验签模式',
      width: 104,
    },
    {
      align: 'left',
      field: 'notifyUrl',
      showOverflow: false,
      slots: { default: 'notifyUrl' },
      title: '异步回调地址',
      width: 146,
    },
    {
      align: 'center',
      field: 'enabled',
      showOverflow: false,
      slots: { default: 'enabled' },
      title: '状态',
      width: 78,
    },
    {
      align: 'center',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      width: 136,
    },
    {
      align: 'left',
      field: 'remark',
      minWidth: 120,
      title: '备注',
      visible: false,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 134,
    },
  ];
}

/** Tab 2：支付订单检索表单配置。 */
export function createPayOrderSearchSchema(
  merchantOptions: readonly PayMerchantOptionVO[],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入支付单号',
      },
      fieldName: 'payOrderNo',
      label: '平台单号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入上游业务单号',
      },
      fieldName: 'bizOrderNo',
      label: '业务单号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_CHANNEL_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '支付渠道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: toMerchantSelectOptions(merchantOptions),
        placeholder: '全部商户',
      },
      fieldName: 'merchantId',
      label: '支付商户',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_ORDER_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '订单状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_ORDER_REFUND_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部退款态',
      },
      fieldName: 'refundStatus',
      label: '退款状态',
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
      label: '创建时间',
    },
  ];
}

/** Tab 2：支付订单台账列配置（默认可见列宽总和 1000px <= 1146px）。 */
export function createPayOrderColumns(): VxeGridPropTypes.Columns<PayOrderPageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '订单 ID', visible: false },
    {
      align: 'left',
      field: 'payOrderNo',
      minWidth: 166,
      slots: { default: 'payOrderNo' },
      title: '平台支付单号',
    },
    {
      align: 'left',
      field: 'bizOrderNo',
      minWidth: 126,
      showOverflow: false,
      slots: { default: 'bizOrderNo' },
      title: '业务单号 / 类型',
    },
    {
      align: 'left',
      field: 'merchantCode',
      showOverflow: false,
      slots: { default: 'merchantCode' },
      title: '商户 / 渠道',
      width: 132,
    },
    {
      align: 'center',
      field: 'tradeScene',
      title: '交易场景',
      visible: false,
      width: 112,
    },
    {
      align: 'right',
      field: 'totalAmount',
      showOverflow: false,
      slots: { default: 'totalAmount' },
      title: '金额(元)',
      width: 102,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '订单状态',
      width: 88,
    },
    {
      align: 'center',
      field: 'refundStatus',
      showOverflow: false,
      slots: { default: 'refundStatus' },
      title: '退款状态',
      width: 88,
    },
    {
      align: 'left',
      field: 'channelTradeNo',
      title: '渠道流水号',
      visible: false,
      width: 168,
    },
    {
      align: 'center',
      field: 'payTime',
      title: '支付时间',
      visible: false,
      width: 140,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '创建时间',
      width: 136,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 162,
    },
  ];
}

/** Tab 3：退款单检索表单配置。 */
export function createPayRefundSearchSchema(
  merchantOptions: readonly PayMerchantOptionVO[],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入平台退款单号',
      },
      fieldName: 'refundNo',
      label: '退款单号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入关联支付单号',
      },
      fieldName: 'payOrderNo',
      label: '支付单号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入幂等退款流水号',
      },
      fieldName: 'outRefundBizNo',
      label: '外部流水',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_CHANNEL_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '支付渠道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: toMerchantSelectOptions(merchantOptions),
        placeholder: '全部商户',
      },
      fieldName: 'merchantId',
      label: '支付商户',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_REFUND_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '退款状态',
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
      label: '创建时间',
    },
  ];
}

/** Tab 3：退款单台账列配置（默认可见列宽总和 1068px <= 1146px）。 */
export function createPayRefundColumns(): VxeGridPropTypes.Columns<PayRefundItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '退款单 ID', visible: false },
    {
      align: 'left',
      field: 'refundNo',
      minWidth: 170,
      slots: { default: 'refundNo' },
      title: '平台退款单号',
    },
    {
      align: 'left',
      field: 'payOrderNo',
      minWidth: 170,
      slots: { default: 'payOrderNo' },
      title: '关联支付单号',
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '渠道',
      width: 96,
    },
    {
      align: 'right',
      field: 'refundAmount',
      slots: { default: 'refundAmount' },
      title: '退款金额',
      width: 100,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '退款状态',
      width: 96,
    },
    {
      align: 'left',
      field: 'reason',
      minWidth: 160,
      slots: { default: 'reason' },
      title: '原因 / 失败摘要',
    },
    {
      align: 'left',
      field: 'channelRefundNo',
      title: '渠道退款单号',
      visible: false,
      width: 168,
    },
    {
      align: 'left',
      field: 'outRefundBizNo',
      title: '外部幂等单号',
      visible: false,
      width: 152,
    },
    {
      align: 'center',
      field: 'refundTime',
      slots: { default: 'refundTime' },
      title: '退款 / 创建时间',
      width: 144,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 132,
    },
  ];
}

/** Tab 4：异步通知日志检索表单配置。 */
export function createPayNotifyLogSearchSchema(
  merchantOptions: readonly PayMerchantOptionVO[],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入平台支付单号',
      },
      fieldName: 'payOrderNo',
      label: '支付单号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: toMerchantSelectOptions(merchantOptions),
        placeholder: '全部商户',
      },
      fieldName: 'merchantId',
      label: '支付商户',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_CHANNEL_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '支付渠道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: NOTIFY_VERIFY_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部验签态',
      },
      fieldName: 'verifyStatus',
      label: '验签状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: NOTIFY_PROCESS_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部处理态',
      },
      fieldName: 'processStatus',
      label: '处理状态',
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
      label: '接收时间',
    },
  ];
}

/** Tab 4：异步通知日志列配置（默认可见列宽总和 1030px <= 1146px）。 */
export function createPayNotifyLogColumns(): VxeGridPropTypes.Columns<PayNotifyLogPageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '日志 ID', visible: false },
    {
      align: 'left',
      field: 'payOrderNo',
      minWidth: 166,
      slots: { default: 'payOrderNo' },
      title: '支付单号',
    },
    {
      align: 'left',
      field: 'refundNo',
      title: '退款单号',
      visible: false,
      width: 168,
    },
    {
      align: 'left',
      field: 'merchantCode',
      showOverflow: false,
      slots: { default: 'merchantCode' },
      title: '商户 / 渠道',
      width: 132,
    },
    {
      align: 'center',
      field: 'notifyEventType',
      slots: { default: 'notifyEventType' },
      title: '事件类型',
      width: 86,
    },
    {
      align: 'center',
      field: 'verifyStatus',
      showOverflow: false,
      slots: { default: 'verifyStatus' },
      title: '验签状态',
      width: 96,
    },
    {
      align: 'center',
      field: 'processStatus',
      showOverflow: false,
      slots: { default: 'processStatus' },
      title: '处理状态',
      width: 96,
    },
    {
      align: 'center',
      field: 'httpStatus',
      slots: { default: 'httpStatus' },
      title: 'HTTP / 耗时',
      width: 108,
    },
    {
      align: 'center',
      field: 'replayCount',
      slots: { default: 'replayCount' },
      title: '重放次',
      width: 70,
    },
    {
      align: 'left',
      field: 'channelTradeNo',
      title: '渠道流水号',
      visible: false,
      width: 168,
    },
    {
      align: 'left',
      field: 'clientIp',
      title: '来源 IP',
      visible: false,
      width: 124,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '接收时间',
      width: 140,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 136,
    },
  ];
}

/** Tab 5：日终对账批次检索表单配置。 */
export function createPayReconcileBatchSearchSchema(
  merchantOptions: readonly PayMerchantOptionVO[],
): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: toMerchantSelectOptions(merchantOptions),
        placeholder: '全部商户',
      },
      fieldName: 'merchantId',
      label: '支付商户',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: PAY_CHANNEL_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '支付渠道',
    },
    {
      component: 'DatePicker',
      componentProps: {
        allowClear: true,
        format: 'YYYY-MM-DD',
        placeholder: '选择日期',
        valueFormat: 'YYYY-MM-DD',
      },
      fieldName: 'billDate',
      label: '账单日期',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: RECONCILE_SOURCE_MODE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部来源',
      },
      fieldName: 'sourceMode',
      label: '账单来源',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: RECONCILE_BATCH_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '批次状态',
    },
  ];
}

/** Tab 5：日终对账批次列配置（默认可见列宽总和 1052px <= 1146px）。 */
export function createPayReconcileBatchColumns(): VxeGridPropTypes.Columns<PayReconcileBatchVO> {
  return [
    { field: 'id', minWidth: 168, title: '批次 ID', visible: false },
    {
      align: 'left',
      field: 'batchNo',
      minWidth: 166,
      slots: { default: 'batchNo' },
      title: '批次号',
    },
    {
      align: 'center',
      field: 'billDate',
      slots: { default: 'billDate' },
      title: '账单日期',
      width: 98,
    },
    {
      align: 'left',
      field: 'merchantCode',
      showOverflow: false,
      slots: { default: 'merchantCode' },
      title: '商户 / 渠道',
      width: 132,
    },
    {
      align: 'center',
      field: 'billType',
      title: '账单类型',
      visible: false,
      width: 90,
    },
    {
      align: 'center',
      field: 'sourceMode',
      slots: { default: 'sourceMode' },
      title: '来源模式',
      width: 92,
    },
    {
      align: 'right',
      field: 'channelTotalAmount',
      showOverflow: false,
      slots: { default: 'channelSummary' },
      title: '渠道笔数 / 金额',
      width: 140,
    },
    {
      align: 'right',
      field: 'localTotalAmount',
      showOverflow: false,
      slots: { default: 'localSummary' },
      title: '本地笔数 / 金额',
      width: 140,
    },
    {
      align: 'center',
      field: 'diffCount',
      slots: { default: 'diffCount' },
      title: '差异 / 未决',
      width: 96,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '批次状态',
      width: 92,
    },
    {
      align: 'left',
      field: 'errorMessage',
      minWidth: 160,
      title: '失败摘要',
      visible: false,
    },
    {
      align: 'center',
      field: 'finishTime',
      title: '完成时间',
      visible: false,
      width: 144,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 96,
    },
  ];
}
