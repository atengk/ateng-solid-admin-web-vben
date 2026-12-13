import type {
  MessageChannelVO,
  MessageLogVO,
  MessageTemplateVO,
} from './api/message';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  buildMessageTimePresets,
  CHANNEL_TYPE_OPTIONS,
  ENABLE_STATUS_OPTIONS,
  LOG_IS_TEST_OPTIONS,
  LOG_STATUS_OPTIONS,
} from './message-helper';

/**
 * VBen 多通道消息中心三 Tab 控制台检索表单 Schema 与 VxeTable 列定义工厂
 * （默认可见列宽总和均收敛于 1440px 视口 <= 1146px 零横向溢出预算）。
 *
 * @author Ateng
 * @since 2026-12-13
 */

/** 统计表格默认可见列宽总和（供 1440px 视口零横向溢出守护） */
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

/** Tab 1：消息渠道检索表单配置 */
export function createMessageChannelSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-channel-query-name',
        placeholder: '请输入渠道名称关键字',
      },
      fieldName: 'channelName',
      label: '渠道名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'message-channel-query-code',
        placeholder: '请输入渠道编码',
      },
      fieldName: 'channelCode',
      label: '渠道编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-channel-query-type',
        options: CHANNEL_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部通道',
      },
      fieldName: 'channelType',
      label: '通道类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-channel-query-status',
        options: ENABLE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** Tab 1：消息渠道台账列配置（默认可见列宽总和 1066px <= 1146px） */
export function createMessageChannelColumns(): VxeGridPropTypes.Columns<MessageChannelVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '渠道 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'channelName',
      minWidth: 146,
      slots: { default: 'channelName' },
      title: '渠道名称',
    },
    {
      align: 'left',
      field: 'channelCode',
      showOverflow: false,
      slots: { default: 'channelCode' },
      title: '渠道编码',
      width: 152,
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '通道类型',
      width: 112,
    },
    {
      align: 'left',
      field: 'publicConfig',
      minWidth: 186,
      slots: { default: 'publicConfig' },
      title: '通道摘要',
    },
    {
      align: 'left',
      field: 'secretStatus',
      minWidth: 174,
      showOverflow: false,
      slots: { default: 'secretStatus' },
      title: '凭据配置状态',
    },
    {
      align: 'center',
      field: 'platformShared',
      showOverflow: false,
      slots: { default: 'platformShared' },
      title: '平台兜底',
      width: 84,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 76,
    },
    {
      align: 'center',
      field: 'updateTime',
      title: '更新时间',
      visible: false,
      width: 148,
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

/** Tab 2：消息模板检索表单配置 */
export function createMessageTemplateSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-template-query-name',
        placeholder: '请输入模板名称关键字',
      },
      fieldName: 'templateName',
      label: '模板名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'message-template-query-code',
        placeholder: '请输入模板编码',
      },
      fieldName: 'templateCode',
      label: '模板编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-template-query-type',
        options: CHANNEL_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部通道',
      },
      fieldName: 'channelType',
      label: '通道类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-template-query-status',
        options: ENABLE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** Tab 2：消息模板台账列配置（默认可见列宽总和 1118px <= 1146px） */
export function createMessageTemplateColumns(): VxeGridPropTypes.Columns<MessageTemplateVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '模板 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'templateName',
      minWidth: 146,
      slots: { default: 'templateName' },
      title: '模板名称',
    },
    {
      align: 'left',
      field: 'templateCode',
      showOverflow: false,
      slots: { default: 'templateCode' },
      title: '模板编码',
      width: 156,
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '通道类型',
      width: 108,
    },
    {
      align: 'center',
      field: 'contentType',
      showOverflow: false,
      slots: { default: 'contentType' },
      title: '正文体裁',
      width: 96,
    },
    {
      align: 'left',
      field: 'providerTemplateId',
      slots: { default: 'providerTemplateId' },
      title: '绑定渠道/厂商ID',
      width: 132,
    },
    {
      align: 'center',
      field: 'platformShared',
      showOverflow: false,
      slots: { default: 'platformShared' },
      title: '共享模板',
      width: 84,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 76,
    },
    {
      align: 'center',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      width: 144,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 176,
    },
  ];
}

/** Tab 3：发送台账多维检索表单配置 */
export function createMessageLogSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'message-log-query-batch-id',
        placeholder: '请输入发送批次号',
      },
      fieldName: 'batchId',
      label: '批次号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-log-query-channel-type',
        options: CHANNEL_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部通道',
      },
      fieldName: 'channelType',
      label: '通道类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'message-log-query-template-code',
        placeholder: '请输入模板编码',
      },
      fieldName: 'templateCode',
      label: '模板编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-log-query-status',
        options: LOG_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '发送状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-log-query-is-test',
        options: LOG_IS_TEST_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部性质',
      },
      fieldName: 'isTest',
      label: '发送性质',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'message-log-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildMessageTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'timeRange',
      label: '发送时间',
    },
  ];
}

/** Tab 3：发送台账只读列配置（默认可见列宽总和 1088px <= 1146px） */
export function createMessageLogColumns(): VxeGridPropTypes.Columns<MessageLogVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '台账 ID',
      visible: false,
    },
    {
      field: 'batchId',
      title: '批次号',
      visible: false,
      width: 150,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '发送时间',
      width: 144,
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '通道',
      width: 96,
    },
    {
      align: 'left',
      field: 'templateCode',
      minWidth: 130,
      slots: { default: 'templateCode' },
      title: '模板编码',
    },
    {
      align: 'left',
      field: 'receiverMasked',
      minWidth: 140,
      slots: { default: 'receiverMasked' },
      title: '收件目标(脱敏)',
    },
    {
      align: 'left',
      field: 'renderedSubject',
      minWidth: 140,
      slots: { default: 'renderedSubject' },
      title: '主题 / 标题',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '发送状态',
      width: 88,
    },
    {
      align: 'center',
      field: 'isTest',
      showOverflow: false,
      slots: { default: 'isTest' },
      title: '性质',
      width: 70,
    },
    {
      align: 'right',
      field: 'retryCount',
      slots: { default: 'retryCount' },
      title: '重发',
      width: 74,
    },
    {
      align: 'right',
      field: 'durationMs',
      slots: { default: 'durationMs' },
      title: '耗时',
      width: 76,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 130,
    },
  ];
}
