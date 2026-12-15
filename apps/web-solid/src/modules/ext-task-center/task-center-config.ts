import type { TaskHandlerMetaVO, TaskItemVO } from './api/task';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { TASK_STATUS_OPTIONS, TASK_TYPE_OPTIONS } from './task-center-helper';

/**
 * 异步任务中心双视角控制台检索表单 Schema 与 VxeTable 列定义工厂
 * （双表默认可见列宽总和严格控制于 1440px 视口 <= 1146px 零横向溢出预算）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 统计表格默认可见列宽总和（供 1440px 视口零横向溢出守卫测试校验） */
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

function buildHandlerSelectOptions(
  handlers: readonly TaskHandlerMetaVO[],
): Array<{ label: string; value: string }> {
  return handlers.map((item) => ({
    label: `${item.displayName} (${item.taskCode})`,
    value: item.taskCode,
  }));
}

/** Tab 1：「我的任务」检索表单配置 */
export function createMyTaskSearchSchema(
  handlers: readonly TaskHandlerMetaVO[] = [],
): VbenFormSchema[] {
  return [
    {
      component: handlers.length > 0 ? 'Select' : 'Input',
      componentProps:
        handlers.length > 0
          ? {
              allowClear: true,
              class: 'w-full',
              'data-testid': 'task-center-my-query-code',
              optionFilterProp: 'label',
              options: buildHandlerSelectOptions(handlers),
              placeholder: '全部任务编码',
              showSearch: true,
            }
          : {
              allowClear: true,
              class: 'w-full font-mono',
              'data-testid': 'task-center-my-query-code',
              placeholder: '请输入任务编码',
            },
      fieldName: 'taskCode',
      label: '任务编码',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-my-query-type',
        options: TASK_TYPE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部类型',
      },
      fieldName: 'taskType',
      label: '任务类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-my-query-status',
        options: TASK_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '执行状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-my-query-keyword',
        placeholder: '任务名称 / 阶段说明 / 文件名',
      },
      fieldName: 'keyword',
      label: '关键字',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-my-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'timeRange',
      label: '创建时间',
    },
  ];
}

/** Tab 1：「我的任务」列配置（默认可见列宽总和 1108px <= 1146px） */
export function createMyTaskColumns(): VxeGridPropTypes.Columns<TaskItemVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '任务 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'taskName',
      minWidth: 140,
      showOverflow: false,
      slots: { default: 'taskName' },
      title: '任务名称',
    },
    {
      align: 'left',
      field: 'taskCode',
      showOverflow: false,
      slots: { default: 'taskCode' },
      title: '任务编码',
      width: 130,
    },
    {
      align: 'center',
      field: 'taskType',
      showOverflow: false,
      slots: { default: 'taskType' },
      title: '类型',
      width: 82,
    },
    {
      align: 'left',
      field: 'progress',
      showOverflow: false,
      slots: { default: 'progress' },
      title: '执行进度',
      width: 136,
    },
    {
      align: 'right',
      field: 'counts',
      showOverflow: false,
      slots: { default: 'counts' },
      title: '成 / 败 / 总数',
      width: 140,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 102,
    },
    {
      align: 'right',
      field: 'duration',
      slots: { default: 'duration' },
      title: '耗时',
      width: 80,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '创建时间',
      width: 142,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 156,
    },
  ];
}

/** Tab 2：「全租户任务」治理检索表单配置 */
export function createManageTaskSearchSchema(
  handlers: readonly TaskHandlerMetaVO[] = [],
): VbenFormSchema[] {
  return [
    {
      component: handlers.length > 0 ? 'Select' : 'Input',
      componentProps:
        handlers.length > 0
          ? {
              allowClear: true,
              class: 'w-full',
              'data-testid': 'task-center-manage-query-code',
              optionFilterProp: 'label',
              options: buildHandlerSelectOptions(handlers),
              placeholder: '全部任务编码',
              showSearch: true,
            }
          : {
              allowClear: true,
              class: 'w-full font-mono',
              'data-testid': 'task-center-manage-query-code',
              placeholder: '请输入任务编码',
            },
      fieldName: 'taskCode',
      label: '任务编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-manage-query-operator',
        placeholder: '请输入提交人账号',
      },
      fieldName: 'operatorUsername',
      label: '提交人账号',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-manage-query-type',
        options: TASK_TYPE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部类型',
      },
      fieldName: 'taskType',
      label: '任务类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-manage-query-status',
        options: TASK_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '执行状态',
    },
    {
      component: 'RangePicker',
      componentProps: {
        allowClear: true,
        'data-testid': 'task-center-manage-query-time',
        format: 'YYYY-MM-DD HH:mm:ss',
        placeholder: ['开始时间', '结束时间'],
        showTime: true,
        valueFormat: 'YYYY-MM-DD HH:mm:ss',
      },
      fieldName: 'timeRange',
      label: '创建时间',
    },
  ];
}

/** Tab 2：「全租户任务」治理列配置（默认可见列宽总和 1142px <= 1146px） */
export function createManageTaskColumns(): VxeGridPropTypes.Columns<TaskItemVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '任务 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'taskName',
      minWidth: 138,
      showOverflow: false,
      slots: { default: 'taskName' },
      title: '任务名称',
    },
    {
      align: 'left',
      field: 'taskCode',
      showOverflow: false,
      slots: { default: 'taskCode' },
      title: '任务编码',
      width: 124,
    },
    {
      align: 'left',
      field: 'operatorUsername',
      showOverflow: 'tooltip',
      slots: { default: 'operatorUsername' },
      title: '提交人',
      width: 124,
    },
    {
      align: 'center',
      field: 'taskType',
      showOverflow: false,
      slots: { default: 'taskType' },
      title: '类型',
      width: 84,
    },
    {
      align: 'left',
      field: 'progress',
      showOverflow: false,
      slots: { default: 'progress' },
      title: '执行进度',
      width: 118,
    },
    {
      align: 'right',
      field: 'counts',
      showOverflow: false,
      slots: { default: 'counts' },
      title: '成 / 败 / 总数',
      width: 124,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 98,
    },
    {
      align: 'right',
      field: 'duration',
      slots: { default: 'duration' },
      title: '耗时',
      width: 74,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '创建时间',
      width: 138,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 120,
    },
  ];
}
