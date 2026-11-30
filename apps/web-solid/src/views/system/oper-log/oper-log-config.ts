import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { OperLogVO } from '#/api';

import { buildAuditTimePresets } from '../log/log-helper';

/**
 * 操作审计日志只读表格列配置与折叠检索表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建操作日志多条件检索表单配置（≥4 项默认折叠为 1 行）。
 */
export function createOperLogSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'oper-log-query-module',
        placeholder: '请输入操作模块',
      },
      fieldName: 'module',
      label: '操作模块',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'oper-log-query-user',
        placeholder: '请输入操作人账号或昵称',
      },
      fieldName: 'userName',
      label: '操作人员',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'oper-log-query-type',
        enumName: 'operateType',
        placeholder: '全部类型',
        valueType: 'number',
      },
      fieldName: 'operateType',
      label: '操作类型',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'oper-log-query-status',
        enumName: 'logStatus',
        placeholder: '全部状态',
        valueType: 'number',
      },
      fieldName: 'status',
      label: '操作状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'oper-log-query-trace',
        placeholder: '精确匹配 TraceId',
      },
      fieldName: 'traceId',
      label: 'TraceId',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'oper-log-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildAuditTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'operateTimeRange',
      label: '操作时间',
    },
  ];
}

/**
 * 构建操作审计日志只读表格列配置（默认可见列宽收口至 1146px 预算内，低频列可在列配置开启）。
 */
export function createOperLogColumns(): VxeGridPropTypes.Columns<OperLogVO> {
  return [
    {
      field: 'id',
      minWidth: 168,
      slots: { default: 'id' },
      title: '日志 ID',
      visible: false,
    },
    {
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'traceId',
      minWidth: 164,
      title: 'TraceId',
    },
    {
      field: 'module',
      minWidth: 96,
      slots: { default: 'module' },
      title: '操作模块',
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'operateType' } },
      field: 'operateType',
      title: '操作类型',
      width: 88,
    },
    {
      align: 'left',
      field: 'requestUrl',
      minWidth: 178,
      showOverflow: false,
      slots: { default: 'requestUrl' },
      title: '请求方式与路径',
    },
    {
      field: 'userName',
      minWidth: 94,
      slots: { default: 'userName' },
      title: '操作人员',
    },
    {
      field: 'clientIp',
      slots: { default: 'clientIp' },
      title: '客户端 IP',
      width: 122,
    },
    {
      field: 'browser',
      minWidth: 156,
      slots: { default: 'browser' },
      title: '浏览器 / 系统',
      visible: false,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'logStatus' } },
      field: 'status',
      title: '状态',
      width: 80,
    },
    {
      align: 'right',
      field: 'costTime',
      slots: { default: 'costTime' },
      title: '耗时',
      width: 82,
    },
    {
      field: 'operateTime',
      slots: { default: 'operateTime' },
      sortable: true,
      title: '操作时间',
      width: 158,
    },
    {
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 82,
    },
  ];
}
