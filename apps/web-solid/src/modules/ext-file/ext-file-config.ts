import type { ExtFileVO, FileShareVO } from './api/file';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { $t } from '#/locales';

import {
  buildFileTimePresets,
  FILE_BIZ_SCOPE_OPTIONS,
  FILE_SHARE_STATUS_OPTIONS,
} from './file-helper';

/**
 * VBen 文件与附件管理（台账 + 外链分享）检索表单与表格列配置。
 *
 * @author Ateng
 * @since 2026-12-04
 */

/** 统计表格默认可见列宽总和（供 1440px 视口列宽预算守护）。 */
export function sumVisibleExtFileColumnWidths<T>(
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

/**
 * 构建文件管理 7 项可折叠检索表单配置（默认折叠为首行）。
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
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-query-biz-scope',
        options: FILE_BIZ_SCOPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: $t('extFile.search.bizScopePlaceholder'),
      },
      fieldName: 'bizScope',
      label: $t('extFile.search.bizScope'),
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
 * 构建文件台账只读表格列配置（默认可见列宽总和 1142px ≤ 1146px）。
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
      minWidth: 180,
      slots: { default: 'originalName' },
      title: $t('extFile.columns.originalName'),
    },
    {
      align: 'center',
      field: 'bizScope',
      showOverflow: false,
      slots: { default: 'bizScope' },
      title: $t('extFile.columns.bizScope'),
      width: 92,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'fileCategory' } },
      field: 'fileCategory',
      title: $t('extFile.columns.fileCategory'),
      width: 88,
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'fileAccessLevel' } },
      field: 'accessLevel',
      title: $t('extFile.columns.accessLevel'),
      width: 88,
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
      width: 92,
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
      visible: false,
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
      width: 96,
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
      width: 158,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extFile.columns.actions'),
      width: 300,
    },
  ];
}

/**
 * 构建外链分享 Tab 平铺 3 项检索表单配置（不折叠）。
 */
export function createExtFileShareSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-share-query-name',
        placeholder: '请输入关联文件名称',
      },
      fieldName: 'originalName',
      label: '文件名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'ext-file-share-query-status',
        options: FILE_SHARE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '外链状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'ext-file-share-query-code',
        placeholder: '请输入 12 位分享短码',
      },
      fieldName: 'shareCode',
      label: '分享短码',
    },
  ];
}

/**
 * 构建外链分享治理表格列配置（默认可见列宽总和 1104px ≤ 1146px，零明文提取码列）。
 */
export function createExtFileShareColumns(): VxeGridPropTypes.Columns<FileShareVO> {
  return [
    { field: 'id', title: '外链 ID', visible: false, width: 168 },
    {
      field: 'originalName',
      minWidth: 180,
      slots: { default: 'originalName' },
      title: '关联文件',
    },
    {
      field: 'shareCode',
      slots: { default: 'shareCode' },
      title: '分享短码',
      width: 140,
    },
    {
      align: 'center',
      field: 'bizScope',
      showOverflow: false,
      slots: { default: 'bizScope' },
      title: '来源',
      visible: false,
      width: 96,
    },
    {
      align: 'center',
      field: 'hasExtractCode',
      showOverflow: false,
      slots: { default: 'hasExtractCode' },
      title: '提取码保护',
      width: 104,
    },
    {
      align: 'right',
      field: 'downloadCount',
      slots: { default: 'downloadCount' },
      title: '已下载 / 上限',
      width: 104,
    },
    {
      field: 'expireTime',
      slots: { default: 'expireTime' },
      title: '过期时间',
      width: 158,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 96,
    },
    {
      field: 'creatorUserName',
      title: '创建人',
      visible: false,
      width: 104,
    },
    {
      field: 'revokedTime',
      title: '撤销时间',
      visible: false,
      width: 158,
    },
    {
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '创建时间',
      width: 158,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 164,
    },
  ];
}
