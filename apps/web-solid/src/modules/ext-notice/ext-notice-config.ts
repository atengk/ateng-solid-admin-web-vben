import type { ExtNoticeVO, NoticeInboxVO, NoticeReceiptVO } from './api/notice';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { $t } from '#/locales';

import { buildNoticeTimePresets } from './notice-helper';

/**
 * VBen 通知公告管理、个人收件箱与阅读回执检索表单和表格列配置。
 *
 * @author Ateng
 * @since 2026-12-05
 */

/**
 * 构建通知管理 6 项可折叠检索表单配置（默认折叠首行）。
 */
export function createExtNoticeSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-title',
        placeholder: $t('extNotice.search.titlePlaceholder'),
      },
      fieldName: 'title',
      label: $t('extNotice.search.title'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-type',
        enumName: 'noticeType',
        placeholder: $t('extNotice.search.noticeTypePlaceholder'),
        valueType: 'string',
      },
      fieldName: 'noticeType',
      label: $t('extNotice.search.noticeType'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-level',
        enumName: 'noticeLevel',
        placeholder: $t('extNotice.search.levelPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'level',
      label: $t('extNotice.search.level'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-status',
        enumName: 'noticeStatus',
        placeholder: $t('extNotice.search.statusPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'status',
      label: $t('extNotice.search.status'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-target-type',
        enumName: 'noticeTargetType',
        placeholder: $t('extNotice.search.targetTypePlaceholder'),
        valueType: 'string',
      },
      fieldName: 'targetType',
      label: $t('extNotice.search.targetType'),
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-notice-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildNoticeTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'createTimeRange',
      label: $t('extNotice.search.createTime'),
    },
  ];
}

/**
 * 构建通知管理表格列配置（控制于 1440px 视口预算内，低频字段默认隐藏）。
 */
export function createExtNoticeColumns(): VxeGridPropTypes.Columns<ExtNoticeVO> {
  return [
    {
      fixed: 'left',
      type: 'checkbox',
      width: 48,
    },
    {
      field: 'id',
      minWidth: 170,
      title: $t('extNotice.columns.id'),
      visible: false,
    },
    {
      field: 'title',
      minWidth: 190,
      slots: { default: 'title' },
      title: $t('extNotice.columns.title'),
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeType' } },
      field: 'noticeType',
      title: $t('extNotice.columns.noticeType'),
      width: 88,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeLevel' } },
      field: 'level',
      title: $t('extNotice.columns.level'),
      width: 84,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeStatus' } },
      field: 'status',
      title: $t('extNotice.columns.status'),
      width: 92,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeTargetType' } },
      field: 'targetType',
      title: $t('extNotice.columns.targetType'),
      width: 100,
    },
    {
      align: 'center',
      field: 'readCount',
      slots: { default: 'readCount' },
      title: $t('extNotice.columns.readCount'),
      width: 110,
    },
    {
      field: 'publishUserName',
      title: $t('extNotice.columns.publishUserName'),
      visible: false,
      width: 108,
    },
    {
      field: 'publishTime',
      title: $t('extNotice.columns.publishTime'),
      width: 160,
    },
    {
      field: 'createTime',
      title: $t('extNotice.columns.createTime'),
      visible: false,
      width: 168,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extNotice.columns.actions'),
      width: 268,
    },
  ];
}

/**
 * 构建个人收件箱 4 项检索表单配置。
 */
export function createNoticeInboxSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'notice-inbox-query-title',
        placeholder: $t('extNotice.search.titlePlaceholder'),
      },
      fieldName: 'title',
      label: $t('extNotice.search.title'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'notice-inbox-query-type',
        enumName: 'noticeType',
        placeholder: $t('extNotice.search.noticeTypePlaceholder'),
        valueType: 'string',
      },
      fieldName: 'noticeType',
      label: $t('extNotice.search.noticeType'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'notice-inbox-query-level',
        enumName: 'noticeLevel',
        placeholder: $t('extNotice.search.levelPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'level',
      label: $t('extNotice.search.level'),
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'notice-inbox-query-read',
        options: [
          { label: '未读', value: 0 },
          { label: '已读', value: 1 },
        ],
        placeholder: $t('extNotice.search.isReadPlaceholder'),
      },
      fieldName: 'isRead',
      label: $t('extNotice.search.isRead'),
    },
  ];
}

/**
 * 构建个人收件箱表格列配置。
 */
export function createNoticeInboxColumns(): VxeGridPropTypes.Columns<NoticeInboxVO> {
  return [
    {
      field: 'title',
      minWidth: 260,
      slots: { default: 'title' },
      title: $t('extNotice.columns.title'),
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeType' } },
      field: 'noticeType',
      title: $t('extNotice.columns.noticeType'),
      width: 96,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeLevel' } },
      field: 'level',
      title: $t('extNotice.columns.level'),
      width: 96,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'noticeTargetType' } },
      field: 'targetType',
      title: $t('extNotice.columns.targetType'),
      width: 104,
    },
    {
      align: 'center',
      field: 'isRead',
      slots: { default: 'isRead' },
      title: $t('extNotice.columns.isRead'),
      width: 96,
    },
    {
      field: 'publishTime',
      title: $t('extNotice.columns.publishTime'),
      width: 172,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extNotice.columns.actions'),
      width: 196,
    },
  ];
}

/**
 * 构建通知阅读回执明细表格列配置。
 */
export function createNoticeReceiptsColumns(): VxeGridPropTypes.Columns<NoticeReceiptVO> {
  return [
    {
      field: 'nickname',
      minWidth: 110,
      title: $t('extNotice.columns.nickname'),
    },
    {
      field: 'username',
      minWidth: 110,
      title: $t('extNotice.columns.username'),
    },
    {
      field: 'deptName',
      minWidth: 120,
      title: $t('extNotice.columns.deptName'),
    },
    {
      align: 'center',
      field: 'isRead',
      slots: { default: 'isRead' },
      title: $t('extNotice.columns.isRead'),
      width: 90,
    },
    {
      field: 'readTime',
      title: $t('extNotice.columns.readTime'),
      width: 168,
    },
    {
      align: 'center',
      field: 'isHidden',
      slots: { default: 'isHidden' },
      title: $t('extNotice.columns.isHidden'),
      width: 96,
    },
  ];
}
