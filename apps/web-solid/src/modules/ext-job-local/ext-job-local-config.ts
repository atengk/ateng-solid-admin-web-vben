import type { JobInfoVO, JobLogVO } from './api/job-local';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import { $t } from '#/locales';

/**
 * VBen 定时任务管理与执行日志检索表单和表格列配置。
 *
 * @author Ateng
 * @since 2026-12-08
 */

/**
 * 构建定时任务 4 项高频检索表单配置。
 */
export function createExtJobLocalSearchFormSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'job-local-query-name',
        placeholder: $t('extJobLocal.search.jobNamePlaceholder'),
      },
      fieldName: 'jobName',
      label: $t('extJobLocal.search.jobName'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'job-local-query-source',
        enumName: 'jobSource',
        placeholder: $t('extJobLocal.search.jobSourcePlaceholder'),
        valueType: 'string',
      },
      fieldName: 'jobSource',
      label: $t('extJobLocal.search.jobSource'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'job-local-query-status',
        enumName: 'localJobStatus',
        placeholder: $t('extJobLocal.search.statusPlaceholder'),
        valueType: 'string',
      },
      fieldName: 'status',
      label: $t('extJobLocal.search.status'),
    },
    {
      component: 'EnumSelect',
      componentProps: {
        allowClear: true,
        'data-testid': 'job-local-query-trigger-type',
        enumName: 'localJobTriggerType',
        placeholder: $t('extJobLocal.search.triggerTypePlaceholder'),
        valueType: 'string',
      },
      fieldName: 'triggerType',
      label: $t('extJobLocal.search.triggerType'),
    },
  ];
}

/**
 * 构建定时任务主表列配置（默认可见列宽之和控制于 1440px 视口安全预算 <= 1146px，低频列默认隐藏）。
 */
export function createExtJobLocalColumns(): VxeGridPropTypes.Columns<JobInfoVO> {
  return [
    {
      fixed: 'left',
      type: 'checkbox',
      width: 44,
    },
    {
      field: 'id',
      minWidth: 168,
      title: $t('extJobLocal.columns.id'),
      visible: false,
    },
    {
      align: 'left',
      field: 'jobName',
      minWidth: 200,
      showOverflow: false,
      slots: { default: 'jobName' },
      title: $t('extJobLocal.columns.jobName'),
    },
    {
      field: 'triggerType',
      showOverflow: false,
      slots: { default: 'triggerRule' },
      title: $t('extJobLocal.columns.triggerRule'),
      width: 146,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: $t('extJobLocal.columns.status'),
      width: 100,
    },
    {
      field: 'lastStatus',
      showOverflow: false,
      slots: { default: 'lastRun' },
      title: $t('extJobLocal.columns.lastRun'),
      width: 168,
    },
    {
      field: 'nextExecutionTime',
      slots: { default: 'nextExecutionTime' },
      title: $t('extJobLocal.columns.nextExecutionTime'),
      width: 156,
    },
    {
      align: 'center',
      field: 'clusterLock',
      showOverflow: false,
      slots: { default: 'clusterLock' },
      title: $t('extJobLocal.columns.clusterLock'),
      width: 82,
    },
    {
      align: 'center',
      field: 'tenantMode',
      title: $t('extJobLocal.columns.tenantMode'),
      visible: false,
      width: 112,
    },
    {
      field: 'createTime',
      title: $t('extJobLocal.columns.createTime'),
      visible: false,
      width: 168,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extJobLocal.columns.actions'),
      width: 240,
    },
  ];
}

/**
 * 构建执行历史日志抽屉表格列配置。
 */
export function createJobLogColumns(): VxeGridPropTypes.Columns<JobLogVO> {
  return [
    {
      align: 'left',
      field: 'jobName',
      minWidth: 110,
      title: $t('extJobLocal.logColumns.jobName'),
    },
    {
      align: 'center',
      field: 'status',
      slots: { default: 'status' },
      title: $t('extJobLocal.logColumns.status'),
      width: 84,
    },
    {
      align: 'center',
      field: 'triggerType',
      slots: { default: 'triggerType' },
      title: $t('extJobLocal.logColumns.triggerType'),
      width: 80,
    },
    {
      align: 'center',
      field: 'fireTime',
      slots: { default: 'fireTime' },
      title: $t('extJobLocal.logColumns.fireTime'),
      width: 148,
    },
    {
      align: 'center',
      field: 'durationMs',
      slots: { default: 'durationMs' },
      title: $t('extJobLocal.logColumns.durationMs'),
      width: 72,
    },
    {
      align: 'left',
      field: 'nodeId',
      showOverflow: false,
      slots: { default: 'nodeId' },
      title: $t('extJobLocal.logColumns.nodeId'),
      width: 106,
    },
    {
      align: 'left',
      cellRender: { name: 'CellCopyText', props: { mono: true } },
      field: 'traceId',
      minWidth: 110,
      title: $t('extJobLocal.logColumns.traceId'),
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: $t('extJobLocal.logColumns.actions'),
      width: 68,
    },
  ];
}
