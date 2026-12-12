import type { ScreenPageItemVO } from './api/types';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { SCREEN_STATUS_OPTIONS } from './screen-helper';

/**
 * VBen 实时数据大屏管理列表检索表单 Schema 与 VxeTable 列定义工厂（收敛于 1440px 视口 <= 1146px 列宽预算）。
 *
 * @author Ateng
 * @since 2026-12-12
 */

/**
 * 实时数据大屏列表单行检索表单配置。
 */
export function createScreenSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'screen-query-name',
        placeholder: '请输入大屏名称关键字',
      },
      fieldName: 'screenName',
      label: '大屏名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'screen-query-code',
        placeholder: '请输入大屏编码',
      },
      fieldName: 'screenCode',
      label: '大屏编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'screen-query-status',
        options: SCREEN_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/**
 * 实时数据大屏台账列配置（默认可见列宽总和 `1000px <= 1146px`）。
 */
export function createScreenColumns(): VxeGridPropTypes.Columns<ScreenPageItemVO> {
  return [
    {
      field: 'id',
      minWidth: 168,
      title: '大屏 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'screenName',
      minWidth: 176,
      showOverflow: false,
      slots: { default: 'screenName' },
      title: '大屏名称',
    },
    {
      align: 'left',
      field: 'screenCode',
      slots: { default: 'screenCode' },
      title: '大屏编码',
      width: 140,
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
      align: 'left',
      field: 'themeCode',
      slots: { default: 'themeCode' },
      title: '画布与版本',
      width: 148,
    },
    {
      align: 'center',
      field: 'activeShareCount',
      slots: { default: 'activeShareCount' },
      title: '活跃分享',
      width: 84,
    },
    {
      align: 'center',
      field: 'onlineViewerCount',
      slots: { default: 'onlineViewerCount' },
      title: '在线观众',
      width: 84,
    },
    {
      align: 'center',
      field: 'publishedTime',
      slots: { default: 'publishedTime' },
      title: '最近发布时间',
      visible: false,
      width: 156,
    },
    {
      align: 'center',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      visible: false,
      width: 156,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 280,
    },
  ];
}
