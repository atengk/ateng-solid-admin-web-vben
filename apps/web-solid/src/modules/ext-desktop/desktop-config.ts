import type { DesktopDeviceVO, DesktopReleaseVO } from './api/desktop';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  DESKTOP_ARCH_OPTIONS,
  DESKTOP_CHANNEL_OPTIONS,
  DESKTOP_DEVICE_TRUST_STATUS_OPTIONS,
  DESKTOP_OS_TYPE_OPTIONS,
  DESKTOP_RELEASE_STATUS_OPTIONS,
  DESKTOP_TARGET_OPTIONS,
} from './desktop-helper';

/**
 * VBen 跨平台桌面端发版与终端治理列表检索表单 Schema 与 VxeTable 列定义工厂（68100 / 68200）。
 *
 * @author Ateng
 * @since 2026-12-30
 */

/** 统计 1440px 视口默认可见列宽总和（供列预算单测断言）。 */
export function sumVisibleColumnWidths(
  columns: ReadonlyArray<{
    minWidth?: number | string;
    visible?: boolean;
    width?: number | string;
  }>,
): number {
  let total = 0;
  for (const col of columns) {
    if (col.visible === false) {
      continue;
    }
    const rawWidth = col.width ?? col.minWidth ?? 0;
    const numeric = Number(rawWidth);
    if (Number.isFinite(numeric)) {
      total += numeric;
    }
  }
  return total;
}

/* ==================== 68100 桌面版本发布 ==================== */

export function createDesktopReleaseSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_CHANNEL_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部通道',
      },
      fieldName: 'channel',
      label: '发布通道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_TARGET_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部平台',
      },
      fieldName: 'target',
      label: '目标平台',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_ARCH_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部架构',
      },
      fieldName: 'arch',
      label: '目标架构',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_RELEASE_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '发布状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '匹配版本号、更新说明或备注',
      },
      fieldName: 'keyword',
      label: '关键词',
    },
  ];
}

/** 68100 版本发布列表列定义（默认可见列宽总和 1114px <= 1146px）。 */
export function createDesktopReleaseColumns(): VxeGridPropTypes.Columns<DesktopReleaseVO> {
  return [
    { field: 'id', title: '版本 ID', visible: false, width: 176 },
    {
      align: 'left',
      field: 'version',
      slots: { default: 'version' },
      title: '版本号',
      width: 118,
    },
    {
      align: 'center',
      field: 'channel',
      showOverflow: false,
      slots: { default: 'channel' },
      title: '通道',
      width: 92,
    },
    {
      align: 'left',
      field: 'target',
      slots: { default: 'target' },
      title: '平台与架构',
      width: 172,
    },
    {
      align: 'center',
      field: 'minSupportedVersion',
      slots: { default: 'minSupportedVersion' },
      title: '最低兼容',
      width: 112,
    },
    {
      align: 'left',
      field: 'downloadUrl',
      minWidth: 176,
      slots: { default: 'downloadUrl' },
      title: '安装包地址',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '发布状态',
      width: 104,
    },
    {
      align: 'left',
      field: 'publishTime',
      slots: { default: 'publishTime' },
      title: '发布时间',
      width: 156,
    },
    { field: 'releaseNotes', minWidth: 180, title: '更新说明', visible: false },
    { field: 'remark', minWidth: 140, title: '备注', visible: false },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 184,
    },
  ];
}

/* ==================== 68200 桌面终端治理 ==================== */

export function createDesktopDeviceSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_DEVICE_TRUST_STATUS_OPTIONS.map((item) => ({
          ...item,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'trustStatus',
      label: '信任状态',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: DESKTOP_OS_TYPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部系统',
      },
      fieldName: 'osType',
      label: '操作系统',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '匹配员工账号、设备名称或设备指纹',
      },
      fieldName: 'keyword',
      label: '关键词',
    },
  ];
}

/** 68200 终端治理列表列定义（默认可见列宽总和 1112px <= 1146px）。 */
export function createDesktopDeviceColumns(): VxeGridPropTypes.Columns<DesktopDeviceVO> {
  return [
    { field: 'id', title: '记录 ID', visible: false, width: 176 },
    { field: 'userId', title: '员工 ID', visible: false, width: 160 },
    {
      align: 'left',
      field: 'username',
      slots: { default: 'username' },
      title: '员工账号',
      width: 124,
    },
    {
      align: 'left',
      field: 'deviceName',
      minWidth: 172,
      showOverflow: false,
      slots: { default: 'deviceName' },
      title: '设备与系统',
    },
    {
      align: 'left',
      field: 'deviceId',
      showOverflow: false,
      slots: { default: 'deviceId' },
      title: '设备指纹',
      width: 176,
    },
    {
      align: 'left',
      field: 'appVersion',
      showOverflow: false,
      slots: { default: 'appVersion' },
      title: '客户端版本',
      width: 124,
    },
    {
      align: 'left',
      field: 'lastHeartbeatTime',
      showOverflow: false,
      slots: { default: 'lastHeartbeatTime' },
      title: '最近心跳',
      width: 168,
    },
    {
      align: 'center',
      field: 'trustStatus',
      showOverflow: false,
      slots: { default: 'trustStatus' },
      title: '信任状态',
      width: 112,
    },
    { field: 'osVersion', title: '系统版本', visible: false, width: 140 },
    {
      field: 'revokeReason',
      minWidth: 160,
      title: '吊销/擦除原因',
      visible: false,
    },
    { field: 'wipedAt', title: '擦除回执时间', visible: false, width: 156 },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 236,
    },
  ];
}
