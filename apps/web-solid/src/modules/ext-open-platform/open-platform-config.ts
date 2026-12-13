import type {
  OpenAppVO,
  OpenCallLogVO,
  OpenWebhookEventDefinition,
  OpenWebhookLogVO,
  OpenWebhookVO,
} from './api/open-platform';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  APP_STATUS_OPTIONS,
  buildOpenPlatformTimePresets,
  HTTP_METHOD_OPTIONS,
  WEBHOOK_DELIVERY_STATUS_OPTIONS,
  WEBHOOK_LOG_TYPE_OPTIONS,
  WEBHOOK_STATUS_OPTIONS,
} from './open-platform-helper';

/**
 * VBen 开放平台四 Tab 控制台的检索表单 Schema 与 VxeTable 列定义工厂（均收敛于 1440px 视口 <= 1146px 列宽预算）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/**
 * Tab 1：开放应用三项单行检索表单配置。
 */
export function createOpenAppSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-app-query-name',
        placeholder: '请输入应用名称关键字',
      },
      fieldName: 'appName',
      label: '应用名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'open-app-query-key',
        placeholder: '请输入 AppKey 关键字',
      },
      fieldName: 'appKey',
      label: 'AppKey',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-app-query-status',
        options: APP_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/**
 * Tab 1：开放应用台账列配置（默认可见列宽总和 1132px <= 1146px）。
 */
export function createOpenAppColumns(): VxeGridPropTypes.Columns<OpenAppVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '应用 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'appName',
      minWidth: 128,
      slots: { default: 'appName' },
      title: '应用名称',
    },
    {
      align: 'left',
      field: 'appKey',
      showOverflow: false,
      slots: { default: 'appKey' },
      title: 'AppKey',
      width: 228,
    },
    {
      align: 'left',
      field: 'scopes',
      minWidth: 124,
      showOverflow: false,
      slots: { default: 'scopes' },
      title: '授权 Scope',
    },
    {
      align: 'right',
      field: 'rateLimitPerMinute',
      slots: { default: 'rateLimitPerMinute' },
      title: '每分钟限流',
      width: 96,
    },
    {
      align: 'left',
      field: 'hasSecondarySecret',
      minWidth: 194,
      showOverflow: false,
      slots: { default: 'hasSecondarySecret' },
      title: '副密钥宽限',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 78,
    },
    {
      align: 'center',
      field: 'lastCallTime',
      slots: { default: 'lastCallTime' },
      title: '最近调用时间',
      width: 148,
    },
    {
      align: 'center',
      field: 'expireTime',
      title: '授权过期时间',
      visible: false,
      width: 148,
    },
    {
      align: 'center',
      field: 'createTime',
      title: '创建时间',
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
      width: 148,
    },
  ];
}

/**
 * Tab 2：Webhook 订阅三项单行检索表单配置。
 */
export function createOpenWebhookSearchSchema(
  appOptions: readonly OpenAppVO[] = [],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-query-name',
        placeholder: '请输入订阅名称关键字',
      },
      fieldName: 'webhookName',
      label: '订阅名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-query-app',
        optionFilterProp: 'label',
        options: appOptions.map((item) => ({
          label: item.appName,
          value: item.id,
        })),
        placeholder: '全部关联应用',
        showSearch: true,
      },
      fieldName: 'appId',
      label: '关联应用',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-query-status',
        options: WEBHOOK_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '端点状态',
    },
  ];
}

/**
 * Tab 2：Webhook 订阅端点列配置（默认可见列宽总和 1144px <= 1146px）。
 */
export function createOpenWebhookColumns(): VxeGridPropTypes.Columns<OpenWebhookVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '订阅 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'webhookName',
      minWidth: 110,
      slots: { default: 'webhookName' },
      title: '订阅名称',
    },
    {
      align: 'center',
      field: 'appName',
      slots: { default: 'appName' },
      title: '关联应用',
      width: 112,
    },
    {
      align: 'left',
      field: 'targetUrlMasked',
      minWidth: 128,
      slots: { default: 'targetUrlMasked' },
      title: '回调地址',
    },
    {
      align: 'left',
      field: 'subscribedEvents',
      minWidth: 146,
      showOverflow: false,
      slots: { default: 'subscribedEvents' },
      title: '订阅事件',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '端点状态',
      width: 100,
    },
    {
      align: 'left',
      field: 'hasSecondarySecret',
      minWidth: 174,
      showOverflow: false,
      slots: { default: 'hasSecondarySecret' },
      title: '副密钥宽限',
    },
    {
      align: 'center',
      field: 'lastDeliveryTime',
      slots: { default: 'lastDeliveryTime' },
      title: '最近投递',
      width: 136,
    },
    {
      align: 'right',
      field: 'timeoutMs',
      title: '超时 (ms)',
      visible: false,
      width: 96,
    },
    {
      align: 'center',
      field: 'createTime',
      title: '创建时间',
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
      width: 236,
    },
  ];
}

/**
 * Tab 3：API 调用审计日志多维折叠检索配置。
 */
export function createOpenCallLogSearchSchema(
  appOptions: readonly OpenAppVO[] = [],
): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'open-call-log-query-key',
        placeholder: '请输入 AppKey 关键字',
      },
      fieldName: 'appKey',
      label: 'AppKey',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-call-log-query-method',
        options: HTTP_METHOD_OPTIONS.map((method) => ({
          label: method,
          value: method,
        })),
        placeholder: '全部方法',
      },
      fieldName: 'httpMethod',
      label: 'HTTP 方法',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-call-log-query-http-status',
        placeholder: '例如 200 / 401',
      },
      fieldName: 'httpStatus',
      label: 'HTTP 状态码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-call-log-query-biz-code',
        placeholder: '例如 200 / 116009',
      },
      fieldName: 'bizCode',
      label: '业务结果码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-call-log-query-app',
        optionFilterProp: 'label',
        options: appOptions.map((item) => ({
          label: item.appName,
          value: item.id,
        })),
        placeholder: '全部开放应用',
        showSearch: true,
      },
      fieldName: 'appId',
      label: '所属应用',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-call-log-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildOpenPlatformTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'timeRange',
      label: '调用时间',
    },
  ];
}

/**
 * Tab 3：API 调用审计日志只读列配置（默认可见列宽总和 1140px <= 1146px）。
 */
export function createOpenCallLogColumns(): VxeGridPropTypes.Columns<OpenCallLogVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '日志 ID',
      visible: false,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '调用时间',
      width: 152,
    },
    {
      align: 'left',
      field: 'appKey',
      slots: { default: 'appKey' },
      title: 'AppKey',
      width: 220,
    },
    {
      align: 'left',
      field: 'requestPath',
      minWidth: 180,
      showOverflow: false,
      slots: { default: 'requestPath' },
      title: '请求方法与路径',
    },
    {
      align: 'center',
      field: 'clientIp',
      slots: { default: 'clientIp' },
      title: '客户端 IP',
      width: 116,
    },
    {
      align: 'center',
      field: 'httpStatus',
      showOverflow: false,
      slots: { default: 'httpStatus' },
      title: 'HTTP',
      width: 76,
    },
    {
      align: 'center',
      field: 'bizCode',
      showOverflow: false,
      slots: { default: 'bizCode' },
      title: '业务码',
      width: 82,
    },
    {
      align: 'right',
      field: 'durationMs',
      slots: { default: 'durationMs' },
      title: '耗时',
      width: 74,
    },
    {
      align: 'left',
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'traceId',
      minWidth: 148,
      title: 'TraceId',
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

/**
 * Tab 4：出站 Webhook 投递日志多维折叠检索配置。
 */
export function createOpenWebhookLogSearchSchema(
  eventTypes: readonly OpenWebhookEventDefinition[] = [],
): VbenFormSchema[] {
  return [
    {
      component: 'AutoComplete',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-log-query-event-type',
        options: eventTypes.map((evt) => ({
          label: `${evt.label} (${evt.eventType})`,
          value: evt.eventType,
        })),
        placeholder: '全部或输入事件类型',
      },
      fieldName: 'eventType',
      label: '事件类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'open-webhook-log-query-event-id',
        placeholder: '请输入 EventId',
      },
      fieldName: 'eventId',
      label: 'EventId',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-log-query-status',
        options: WEBHOOK_DELIVERY_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'deliveryStatus',
      label: '投递状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-log-query-is-test',
        options: WEBHOOK_LOG_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部类型',
      },
      fieldName: 'isTest',
      label: '投递类型',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'open-webhook-log-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildOpenPlatformTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'timeRange',
      label: '触发时间',
    },
  ];
}

/**
 * Tab 4：出站 Webhook 投递台账列配置（默认可见列宽总和 1138px <= 1146px）。
 */
export function createOpenWebhookLogColumns(): VxeGridPropTypes.Columns<OpenWebhookLogVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '台账 ID',
      visible: false,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '触发时间',
      width: 148,
    },
    {
      align: 'left',
      field: 'eventType',
      minWidth: 146,
      slots: { default: 'eventType' },
      title: '事件类型',
    },
    {
      align: 'left',
      field: 'eventId',
      minWidth: 138,
      slots: { default: 'eventId' },
      title: 'EventId',
    },
    {
      align: 'left',
      field: 'targetUrlMasked',
      minWidth: 146,
      slots: { default: 'targetUrlMasked' },
      title: '目标地址 (脱敏)',
    },
    {
      align: 'center',
      field: 'isTest',
      showOverflow: false,
      slots: { default: 'isTest' },
      title: '类型',
      width: 70,
    },
    {
      align: 'center',
      field: 'deliveryStatus',
      showOverflow: false,
      slots: { default: 'deliveryStatus' },
      title: '投递状态',
      width: 98,
    },
    {
      align: 'center',
      field: 'retryCount',
      slots: { default: 'retryCount' },
      title: '已重试',
      width: 76,
    },
    {
      align: 'center',
      field: 'httpStatus',
      showOverflow: false,
      slots: { default: 'httpStatus' },
      title: 'HTTP',
      width: 76,
    },
    {
      align: 'right',
      field: 'durationMs',
      slots: { default: 'durationMs' },
      title: '耗时',
      width: 72,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 152,
    },
  ];
}
