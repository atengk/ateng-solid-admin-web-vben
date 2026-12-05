import type { ExtFileVO } from './api/file';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { $t } from '#/locales';

import { buildFileTimePresets } from './file-helper';

/**
 * VBen 文件与附件管理只读检索表单与表格列配置。
 *
 * @author Ateng
 * @since 2026-12-04
 */

/**
 * 构建文件管理 6 项可折叠检索表单配置（默认折叠为首行）。
 */
export function createExtFileSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-name',
        placeholder: $t('extFile.search.originalNamePlaceholder'),
      },
      fieldName: 'originalName',
      label: $t('extFile.search.originalName'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-access',
        enumName: 'fileAccessLevel',
        placeholder: $t('extFile.search.accessLevelPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'accessLevel',
      label: $t('extFile.search.accessLevel'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-category',
        enumName: 'fileCategory',
        placeholder: $t('extFile.search.fileCategoryPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'fileCategory',
      label: $t('extFile.search.fileCategory'),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-uploader',
        placeholder: $t('extFile.search.uploadUserNamePlaceholder'),
      },
      fieldName: 'uploadUserName',
      label: $t('extFile.search.uploadUserName'),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-biz-type',
        placeholder: $t('extFile.search.bizTypePlaceholder'),
      },
      fieldName: 'bizType',
      label: $t('extFile.search.bizType'),
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildFileTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'uploadTimeRange',
      label: $t('extFile.search.uploadTime'),
    },
  ];
}

/**
 * 构建文件台账只读表格列配置（默认可见列控制于 1440px 视口预算内，低频字段默认隐藏）。
 */
export function createExtFileColumns(): VxeGridPropTypes.Columns<ExtFileVO> {
  return [
    {
      fixed: 'left',
      type: 'checkbox',
      width: 48,
    },
    {
      field: 'originalName',
      minWidth: 210,
      slots: { default: 'originalName' },
      title: $t('extFile.columns.originalName'),
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'fileCategory' } },
      field: 'fileCategory',
      title: $t('extFile.columns.fileCategory'),
      width: 92,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'fileAccessLevel' } },
      field: 'accessLevel',
      title: $t('extFile.columns.accessLevel'),
      width: 96,
    },
    {
      align: 'center',
      field: 'fileExt',
      title: $t('extFile.columns.fileExt'),
      visible: false,
      width: 82,
    },
    {
      align: 'right',
      field: 'fileSize',
      slots: { default: 'fileSize' },
      sortable: true,
      title: $t('extFile.columns.fileSize'),
      width: 96,
    },
    {
      field: 'storageType',
      title: $t('extFile.columns.storageType'),
      visible: false,
      width: 108,
    },
    {
      field: 'contentType',
      minWidth: 160,
      title: $t('extFile.columns.contentType'),
      visible: false,
    },
    {
      field: 'bizType',
      minWidth: 112,
      title: $t('extFile.columns.bizType'),
    },
    {
      field: 'bizId',
      minWidth: 124,
      title: $t('extFile.columns.bizId'),
      visible: false,
    },
    {
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'objectKey',
      minWidth: 220,
      title: $t('extFile.columns.objectKey'),
      visible: false,
    },
    {
      field: 'etag',
      minWidth: 150,
      title: $t('extFile.columns.etag'),
      visible: false,
    },
    {
      field: 'uploadUserName',
      title: $t('extFile.columns.uploadUserName'),
      width: 112,
    },
    {
      field: 'remark',
      minWidth: 160,
      title: $t('extFile.columns.remark'),
      visible: false,
    },
    {
      field: 'createTime',
      sortable: true,
      title: $t('extFile.columns.createTime'),
      width: 168,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extFile.columns.actions'),
      width: 288,
    },
  ];
}
