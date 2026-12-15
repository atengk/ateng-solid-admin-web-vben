import type { AuditDiffBizTypeVO, AuditDiffSummaryVO } from './api/audit-diff';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { buildAuditTimePresets } from '#/views/system/log/log-helper';

/**
 * 数据变更审计只读列表页面查询表单 Schema 与 VxeTable 列定义工厂
 * （1440px 视口默认可见列宽收口于 <= 1146px 零横向溢出预算，默认隐藏低频高宽标识列）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 统计默认可见列宽总和（供 1440px 列宽预算单元测试校验） */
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

/** 构建业务类型下拉选项 */
function buildBizTypeOptions(
  bizTypes: readonly AuditDiffBizTypeVO[],
): Array<{ label: string; value: string }> {
  return bizTypes.map((item) => ({
    label: item.bizName,
    value: item.bizType,
  }));
}

/** 构建变更审计折叠多条件查询表单 Schema */
export function createAuditDiffSearchSchema(
  bizTypes: readonly AuditDiffBizTypeVO[] = [],
): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'audit-diff-query-biz-type',
        filterOption: true,
        optionFilterProp: 'label',
        options: buildBizTypeOptions(bizTypes),
        placeholder: '全部业务类型',
        showSearch: true,
      },
      fieldName: 'bizType',
      label: '业务类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'audit-diff-query-keyword',
        placeholder: '对象名称或变更摘要',
      },
      fieldName: 'keyword',
      label: '关键字',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'audit-diff-query-trace',
        placeholder: '精确匹配 TraceId',
      },
      fieldName: 'traceId',
      label: 'TraceId',
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'audit-diff-query-type',
        enumName: 'operateType',
        placeholder: '全部操作类型',
        valueType: 'number',
      },
      fieldName: 'operateType',
      label: '操作类型',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'audit-diff-query-biz-id',
        placeholder: '精确匹配业务主键',
      },
      fieldName: 'bizId',
      label: '业务主键',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'audit-diff-query-operator',
        placeholder: '操作人账号或昵称',
      },
      fieldName: 'operatorUserName',
      label: '操作人员',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'audit-diff-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        presets: buildAuditTimePresets(),
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'occurredTimeRange',
      label: '发生时间',
    },
  ];
}

/** 构建变更审计只读表格列定义（默认隐藏 `id`/`bizId`/`traceId`，可见列总宽 1064px <= 1146px） */
export function createAuditDiffColumns(): VxeGridPropTypes.Columns<AuditDiffSummaryVO> {
  return [
    {
      field: 'id',
      minWidth: 168,
      slots: { default: 'id' },
      title: '审计 ID',
      visible: false,
    },
    {
      field: 'bizId',
      minWidth: 168,
      slots: { default: 'bizId' },
      title: '业务主键',
      visible: false,
    },
    {
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'traceId',
      minWidth: 180,
      title: 'TraceId',
      visible: false,
    },
    {
      field: 'bizName',
      slots: { default: 'bizName' },
      title: '业务类型',
      width: 120,
    },
    {
      field: 'bizLabel',
      minWidth: 152,
      slots: { default: 'bizLabel' },
      title: '业务对象',
    },
    {
      align: 'center',
      cellRender: { name: 'CellDictTag', props: { code: 'operateType' } },
      field: 'operateType',
      title: '操作类型',
      width: 88,
    },
    {
      field: 'changeSummary',
      minWidth: 236,
      showOverflow: false,
      slots: { default: 'changeSummary' },
      title: '变更摘要',
    },
    {
      align: 'right',
      field: 'changedCount',
      slots: { default: 'changedCount' },
      title: '变更项数',
      width: 92,
    },
    {
      field: 'operatorUserName',
      minWidth: 132,
      slots: { default: 'operatorUserName' },
      title: '操作人员',
    },
    {
      field: 'occurredAt',
      slots: { default: 'occurredAt' },
      title: '发生时间',
      width: 162,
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
