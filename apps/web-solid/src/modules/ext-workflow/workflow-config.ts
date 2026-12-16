import type {
  WorkflowCcRecordVO,
  WorkflowDefinitionVO,
  WorkflowInstanceVO,
  WorkflowTaskVO,
} from './api/types';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  WORKFLOW_CATEGORY_OPTIONS,
  WORKFLOW_DEFINITION_STATUS_OPTIONS,
  WORKFLOW_INSTANCE_STATUS_OPTIONS,
} from './workflow-helper';

/**
 * 轻量审批工作流四页及工作台四页签的检索表单与 VxeTable 列定义工厂
 * （所有表格默认可见列宽总和严格控制于 1440px 视口 <= 1146px 零横向溢出预算）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 统计表格默认可见列宽总和（供单测守卫校验 1440px 视口零横向溢出）。 */
export function sumVisibleColumnWidths<T>(
  columns: VxeGridPropTypes.Columns<T>,
): number {
  let total = 0;
  for (const col of columns) {
    if (col.visible === false || col.type === 'checkbox') {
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

// ---------- 流程定义治理（59300） ----------

export function createDefinitionSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-def-query-key',
        placeholder: '请输入流程编码',
      },
      fieldName: 'processKey',
      label: '流程编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-def-query-name',
        placeholder: '请输入流程名称',
      },
      fieldName: 'nameKeyword',
      label: '流程名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-def-query-category',
        options: WORKFLOW_CATEGORY_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部分类',
      },
      fieldName: 'category',
      label: '业务分类',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-def-query-status',
        options: WORKFLOW_DEFINITION_STATUS_OPTIONS.map((item) => ({
          ...item,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

export function createDefinitionColumns(): VxeGridPropTypes.Columns<WorkflowDefinitionVO> {
  return [
    {
      align: 'left',
      field: 'name',
      minWidth: 168,
      slots: { default: 'name' },
      title: '流程名称',
    },
    {
      align: 'left',
      field: 'processKey',
      slots: { default: 'processKey' },
      title: '流程编码',
      width: 210,
    },
    {
      align: 'center',
      field: 'category',
      slots: { default: 'category' },
      title: '分类',
      width: 96,
    },
    {
      align: 'center',
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 96,
    },
    {
      align: 'center',
      field: 'publishedVersion',
      slots: { default: 'publishedVersion' },
      title: '版本',
      width: 100,
    },
    {
      align: 'center',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      width: 152,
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

// ---------- 工作台四页签（59200） ----------

export function createTodoSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-todo-query-node',
        placeholder: '节点编码',
      },
      fieldName: 'nodeId',
      label: '当前节点',
    },
  ];
}

export function createTodoColumns(): VxeGridPropTypes.Columns<WorkflowTaskVO> {
  return [
    {
      align: 'left',
      field: 'title',
      minWidth: 190,
      slots: { default: 'title' },
      title: '申请标题',
    },
    {
      align: 'left',
      field: 'processKey',
      slots: { default: 'processKey' },
      title: '流程编码',
      width: 200,
    },
    {
      align: 'left',
      field: 'nodeName',
      slots: { default: 'nodeName' },
      title: '待办节点',
      width: 140,
    },
    {
      align: 'left',
      field: 'starterName',
      slots: { default: 'starterName' },
      title: '发起人',
      width: 112,
    },
    {
      align: 'center',
      field: 'signType',
      slots: { default: 'signType' },
      title: '会签模式',
      width: 96,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '到达时间',
      width: 152,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 112,
    },
  ];
}

export function createDoneColumns(): VxeGridPropTypes.Columns<WorkflowTaskVO> {
  return [
    {
      align: 'left',
      field: 'title',
      minWidth: 190,
      slots: { default: 'title' },
      title: '申请标题',
    },
    {
      align: 'left',
      field: 'nodeName',
      slots: { default: 'nodeName' },
      title: '办理节点',
      width: 142,
    },
    {
      align: 'left',
      field: 'starterName',
      slots: { default: 'starterName' },
      title: '发起人',
      width: 112,
    },
    {
      align: 'center',
      field: 'status',
      slots: { default: 'status' },
      title: '办理结果',
      width: 100,
    },
    {
      align: 'left',
      field: 'comment',
      slots: { default: 'comment' },
      title: '审批意见',
      width: 180,
    },
    {
      align: 'center',
      field: 'finishTime',
      slots: { default: 'finishTime' },
      title: '办理时间',
      width: 152,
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

export function createMyStartedSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-my-query-title',
        placeholder: '输入申请标题关键字',
      },
      fieldName: 'titleKeyword',
      label: '申请标题',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-my-query-status',
        options: WORKFLOW_INSTANCE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '实例状态',
    },
  ];
}

export function createMyStartedColumns(): VxeGridPropTypes.Columns<WorkflowInstanceVO> {
  return [
    {
      align: 'left',
      field: 'title',
      minWidth: 200,
      slots: { default: 'title' },
      title: '申请标题',
    },
    {
      align: 'left',
      field: 'processName',
      slots: { default: 'processName' },
      title: '流程 / 版本',
      width: 170,
    },
    {
      align: 'left',
      field: 'businessKey',
      slots: { default: 'businessKey' },
      title: '业务键',
      width: 140,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 116,
    },
    {
      align: 'center',
      field: 'startTime',
      slots: { default: 'startTime' },
      title: '发起时间',
      width: 152,
    },
    {
      align: 'center',
      field: 'endTime',
      slots: { default: 'endTime' },
      title: '结束时间',
      width: 152,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 106,
    },
  ];
}

export function createCcSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-cc-query-read',
        options: [
          { label: '未读', value: 'UNREAD' },
          { label: '已读', value: 'READ' },
        ],
        placeholder: '全部状态',
      },
      fieldName: 'readStatus',
      label: '阅读状态',
    },
  ];
}

export function createCcColumns(): VxeGridPropTypes.Columns<WorkflowCcRecordVO> {
  return [
    {
      align: 'center',
      type: 'checkbox',
      width: 48,
    },
    {
      align: 'left',
      field: 'title',
      minWidth: 190,
      slots: { default: 'title' },
      title: '申请标题',
    },
    {
      align: 'left',
      field: 'nodeName',
      slots: { default: 'nodeName' },
      title: '来源节点',
      width: 132,
    },
    {
      align: 'left',
      field: 'senderName',
      slots: { default: 'senderName' },
      title: '抄送人',
      width: 108,
    },
    {
      align: 'left',
      field: 'comment',
      slots: { default: 'comment' },
      title: '附言',
      width: 156,
    },
    {
      align: 'center',
      field: 'readStatus',
      slots: { default: 'readStatus' },
      title: '状态',
      width: 88,
    },
    {
      align: 'center',
      field: 'createTime',
      slots: { default: 'createTime' },
      title: '抄送时间',
      width: 150,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 140,
    },
  ];
}

// ---------- 实例监控与特权干预（59400） ----------

export function createManageInstanceSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-mon-query-title',
        placeholder: '输入申请标题关键字',
      },
      fieldName: 'titleKeyword',
      label: '申请标题',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-mon-query-key',
        placeholder: '请输入流程编码',
      },
      fieldName: 'processKey',
      label: '流程编码',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-mon-query-biz',
        placeholder: '请输入业务键',
      },
      fieldName: 'businessKey',
      label: '业务键',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'wf-mon-query-status',
        options: WORKFLOW_INSTANCE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '实例状态',
    },
  ];
}

export function createManageInstanceColumns(): VxeGridPropTypes.Columns<WorkflowInstanceVO> {
  return [
    {
      align: 'left',
      field: 'title',
      minWidth: 184,
      slots: { default: 'title' },
      title: '申请标题',
    },
    {
      align: 'left',
      field: 'processName',
      slots: { default: 'processName' },
      title: '流程 / 版本',
      width: 162,
    },
    {
      align: 'left',
      field: 'starterName',
      slots: { default: 'starterName' },
      title: '发起人',
      width: 108,
    },
    {
      align: 'left',
      field: 'businessKey',
      slots: { default: 'businessKey' },
      title: '业务键',
      width: 132,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 116,
    },
    {
      align: 'center',
      field: 'startTime',
      slots: { default: 'startTime' },
      title: '发起时间',
      width: 148,
    },
    {
      align: 'center',
      field: 'endTime',
      slots: { default: 'endTime' },
      title: '结束时间',
      width: 148,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 112,
    },
  ];
}
