import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';
import type { OnlineSessionVO } from '#/api';

import { ONLINE_DEVICE_OPTIONS } from './online-helper';

/**
 * 在线会话治理表格列配置与检索表单 Schema。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/**
 * 构建在线会话平铺检索表单配置（3 项条件不折叠）。
 */
export function createOnlineSessionSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'online-query-username',
        placeholder: '请输入登录账号',
      },
      fieldName: 'username',
      label: '登录账号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'online-query-ip',
        placeholder: '支持精确 IP 或 CIDR（如 10.10.2.0/24）',
      },
      fieldName: 'clientIp',
      label: '客户端 IP',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'online-query-device',
        options: ONLINE_DEVICE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部终端',
      },
      fieldName: 'loginDevice',
      label: '登录终端',
    },
  ];
}

/**
 * 构建在线会话表格列配置（严禁暴露明文 Token，仅展示脱敏 `tokenMask`）。
 *
 * @param hasRowActions 当前用户是否具备 `auth:online:kickout` 强退权限
 */
export function createOnlineSessionColumns(
  hasRowActions: boolean,
): VxeGridPropTypes.Columns<OnlineSessionVO> {
  return [
    {
      align: 'left',
      field: 'tokenMask',
      minWidth: 204,
      slots: { default: 'tokenMask' },
      title: '会话标识',
    },
    {
      field: 'username',
      minWidth: 132,
      slots: { default: 'username' },
      title: '登录账号',
    },
    {
      field: 'nickname',
      minWidth: 120,
      title: '用户昵称',
    },
    {
      align: 'center',
      field: 'loginDevice',
      slots: { default: 'loginDevice' },
      title: '登录终端',
      width: 120,
    },
    {
      field: 'deviceId',
      minWidth: 180,
      slots: { default: 'deviceId' },
      title: '终端指纹',
      visible: false,
    },
    {
      field: 'clientIp',
      minWidth: 140,
      slots: { default: 'clientIp' },
      title: '客户端 IP',
    },
    {
      field: 'loginTime',
      minWidth: 170,
      slots: { default: 'loginTime' },
      title: '登录时间',
    },
    {
      field: 'tokenTimeout',
      slots: { default: 'tokenTimeout' },
      title: '剩余有效期',
      width: 130,
    },
    {
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      visible: hasRowActions,
      width: 100,
    },
  ];
}
