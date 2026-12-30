import type {
  DocRecordPageItemVO,
  DocSealPageItemVO,
  DocTemplatePageItemVO,
} from './api/document';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  ARTIFACT_CLEANED_OPTIONS,
  ENABLED_STATUS_OPTIONS,
  OPERATION_TYPE_OPTIONS,
  RECORD_STATUS_OPTIONS,
  RETENTION_POLICY_OPTIONS,
  TEMPLATE_SOURCE_SCOPE_OPTIONS,
  TEMPLATE_TYPE_OPTIONS,
} from './document-helper';

/**
 * VBen 文档中心三张列表表（模板管理 / 视觉印章库 / 生成与治理台账）
 * 检索表单 Schema 与 VxeTable 列定义工厂（默认可见列宽总和 ≤ 1146px）。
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

/** Tab 1：文档模板检索表单配置。 */
export function createDocTemplateSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入模板编码',
      },
      fieldName: 'templateCode',
      label: '模板编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '请输入模板名称',
      },
      fieldName: 'templateName',
      label: '模板名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: TEMPLATE_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部类型',
      },
      fieldName: 'templateType',
      label: '模板类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: TEMPLATE_SOURCE_SCOPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部来源',
      },
      fieldName: 'sourceScope',
      label: '模板来源',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: ENABLED_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** Tab 1：文档模板列配置（默认可见列宽总和 966px ≤ 1146px）。 */
export function createDocTemplateColumns(): VxeGridPropTypes.Columns<DocTemplatePageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '模板 ID', visible: false },
    {
      align: 'left',
      field: 'templateCode',
      slots: { default: 'templateCode' },
      title: '模板编码',
      width: 120,
    },
    {
      align: 'left',
      field: 'templateName',
      minWidth: 156,
      slots: { default: 'templateName' },
      title: '模板名称',
    },
    {
      align: 'center',
      field: 'templateType',
      showOverflow: false,
      slots: { default: 'templateType' },
      title: '类型',
      width: 100,
    },
    {
      align: 'center',
      field: 'templateRevision',
      showOverflow: false,
      slots: { default: 'templateRevision' },
      title: '修订号',
      width: 76,
    },
    {
      align: 'center',
      field: 'isShared',
      showOverflow: false,
      slots: { default: 'isShared' },
      title: '来源',
      width: 84,
    },
    {
      align: 'center',
      field: 'defaultRetentionPolicy',
      showOverflow: false,
      slots: { default: 'defaultRetentionPolicy' },
      title: '保留期',
      width: 88,
    },
    {
      align: 'center',
      field: 'enabled',
      showOverflow: false,
      slots: { default: 'enabled' },
      title: '状态',
      width: 74,
    },
    {
      align: 'left',
      field: 'originalFilename',
      title: '原始文件名',
      visible: false,
      width: 160,
    },
    {
      align: 'left',
      field: 'category',
      title: '分类',
      visible: false,
      width: 100,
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
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 292,
    },
  ];
}

/** Tab 2：视觉印章检索表单配置。 */
export function createDocSealSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入印章编码',
      },
      fieldName: 'sealCode',
      label: '印章编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '请输入印章名称',
      },
      fieldName: 'sealName',
      label: '印章名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: ENABLED_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** Tab 2：视觉印章列配置（默认可见列宽总和 822px ≤ 1146px）。 */
export function createDocSealColumns(): VxeGridPropTypes.Columns<DocSealPageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '印章 ID', visible: false },
    {
      align: 'center',
      field: 'thumbnail',
      showOverflow: false,
      slots: { default: 'thumbnail' },
      title: '缩略图',
      width: 76,
    },
    {
      align: 'left',
      field: 'sealCode',
      slots: { default: 'sealCode' },
      title: '印章编码',
      width: 132,
    },
    {
      align: 'left',
      field: 'sealName',
      minWidth: 164,
      slots: { default: 'sealName' },
      title: '印章名称',
    },
    {
      align: 'center',
      field: 'sealScope',
      showOverflow: false,
      slots: { default: 'sealScope' },
      title: '作用域',
      width: 104,
    },
    {
      align: 'center',
      field: 'defaultSize',
      slots: { default: 'defaultSize' },
      title: '默认尺寸(pt)',
      width: 108,
    },
    {
      align: 'right',
      field: 'fileSize',
      title: '大小',
      visible: false,
      width: 88,
    },
    {
      align: 'left',
      field: 'remark',
      title: '备注',
      visible: false,
      width: 148,
    },
    {
      align: 'center',
      field: 'enabled',
      showOverflow: false,
      slots: { default: 'enabled' },
      title: '状态',
      width: 74,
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
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 164,
    },
  ];
}

/** Tab 4：生成与治理台账检索表单配置。 */
export function createDocRecordSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        placeholder: '请输入记录编号',
      },
      fieldName: 'recordNo',
      label: '记录编号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: OPERATION_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部类型',
      },
      fieldName: 'operationType',
      label: '操作类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '模板名 / 源或产物文件名',
      },
      fieldName: 'keyword',
      label: '关键词',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: RECORD_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '执行状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: RETENTION_POLICY_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部策略',
      },
      fieldName: 'retentionPolicy',
      label: '保留策略',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: ARTIFACT_CLEANED_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部',
      },
      fieldName: 'artifactCleaned',
      label: '产物状态',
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

/** Tab 4：生成与治理台账列配置（含操作人列总宽 1142px ≤ 1146px）。 */
export function createDocRecordColumns(
  canListAll: boolean,
): VxeGridPropTypes.Columns<DocRecordPageItemVO> {
  return [
    { field: 'id', minWidth: 168, title: '记录 ID', visible: false },
    {
      align: 'left',
      field: 'recordNo',
      slots: { default: 'recordNo' },
      title: '记录编号',
      width: 146,
    },
    {
      align: 'center',
      field: 'operationType',
      showOverflow: false,
      slots: { default: 'operationType' },
      title: '操作类型',
      width: 106,
    },
    {
      align: 'left',
      field: 'artifactFilename',
      minWidth: 136,
      slots: { default: 'artifactFilename' },
      title: '产物 / 源文件名',
    },
    {
      align: 'left',
      field: 'templateCode',
      title: '模板编码',
      visible: false,
      width: 132,
    },
    {
      align: 'left',
      field: 'operatorUsername',
      title: '操作人',
      visible: canListAll,
      width: 92,
    },
    {
      align: 'center',
      field: 'retentionPolicy',
      showOverflow: false,
      slots: { default: 'retentionPolicy' },
      title: '保留期',
      visible: false,
      width: 88,
    },
    {
      align: 'center',
      field: 'artifactCleaned',
      showOverflow: false,
      slots: { default: 'artifactCleaned' },
      title: '产物状态',
      width: 84,
    },
    {
      align: 'right',
      field: 'printCount',
      slots: { default: 'printCount' },
      title: '打印次数',
      width: 78,
    },
    {
      align: 'center',
      field: 'lastPrintedAt',
      slots: { default: 'lastPrintedAt' },
      title: '末次打印时间',
      width: 144,
    },
    {
      align: 'right',
      field: 'artifactFileSize',
      slots: { default: 'artifactFileSize' },
      title: '大小',
      visible: false,
      width: 84,
    },
    {
      align: 'right',
      field: 'pageCount',
      title: '页数',
      visible: false,
      width: 64,
    },
    {
      align: 'right',
      field: 'durationMs',
      title: '耗时(ms)',
      visible: false,
      width: 84,
    },
    {
      align: 'left',
      field: 'traceId',
      title: '追踪号',
      visible: false,
      width: 144,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '创建时间',
      width: 144,
    },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 212,
    },
  ];
}
