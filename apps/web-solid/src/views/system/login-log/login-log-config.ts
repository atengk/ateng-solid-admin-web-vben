import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { LoginLogVO } from '#/api';

import { buildAuditTimePresets } from '../log/log-helper';

/**
 * 登录审计日志只读表格列配置与折叠检索表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建登录日志多条件检索表单配置（≥4 项默认折叠为 1 行）。
 */
export function createLoginLogSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'login-log-query-username',
        placeholder: '请输入登录账号',
      },
      fieldName: 'username',
      label: '登录账号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'login-log-query-ip',
        placeholder: '请输入客户端 IP',
      },
      fieldName: 'clientIp',
      label: '客户端 IP',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'login-log-query-status',
        enumName: 'logStatus',
        placeholder: '全部状态',
        valueType: 'number',
      },
      fieldName: 'status',
      label: '登录状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'login-log-query-trace',
        placeholder: '精确匹配 TraceId',
      },
      fieldName: 'traceId',
      label: 'TraceId',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'login-log-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildAuditTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'loginTimeRange',
      label: '登录时间',
    },
  ];
}

/**
 * 构建登录审计日志只读表格列配置（全字段表格直显，默认可见列宽收口至 1146px 预算内）。
 */
export function createLoginLogColumns(): VxeGridPropTypes.Columns<LoginLogVO> {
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
      field: 'username',
      minWidth: 112,
      slots: { default: 'username' },
      title: '登录账号',
    },
    {
      align: 'center',
      field: 'loginType',
      slots: { default: 'loginType' },
      title: '登录体系',
      visible: false,
      width: 96,
    },
    {
      field: 'clientIp',
      slots: { default: 'clientIp' },
      title: '客户端 IP',
      width: 124,
    },
    {
      field: 'loginLocation',
      minWidth: 108,
      slots: { default: 'loginLocation' },
      title: '登录地点',
      visible: false,
    },
    {
      field: 'browser',
      minWidth: 116,
      slots: { default: 'browser' },
      title: '浏览器',
    },
    {
      field: 'os',
      minWidth: 106,
      slots: { default: 'os' },
      title: '操作系统',
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'logStatus' } },
      field: 'status',
      title: '登录状态',
      width: 84,
    },
    {
      align: 'left',
      field: 'msg',
      minWidth: 186,
      showOverflow: false,
      slots: { default: 'msg' },
      title: '提示消息',
    },
    {
      field: 'loginTime',
      slots: { default: 'loginTime' },
      sortable: true,
      title: '登录时间',
      width: 162,
    },
  ];
}
