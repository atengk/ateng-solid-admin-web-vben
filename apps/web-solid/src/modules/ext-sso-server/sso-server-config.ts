import type { SsoClientVO, SsoGrantVO } from './api/sso-server';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  SSO_CLIENT_STATUS_OPTIONS,
  SSO_CLIENT_TYPE_OPTIONS,
} from './sso-server-helper';

/**
 * VBen 统一身份源控制台的检索表单 Schema 与 VxeTable 列定义工厂（均收敛于 1440px 视口 <= 1146px 列宽预算）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/**
 * Tab 1：OIDC 客户端应用三项单行检索表单配置。
 */
export function createSsoClientSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'sso-client-query-keyword',
        placeholder: '请输入应用名称或 clientId',
      },
      fieldName: 'keyword',
      label: '关键字',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'sso-client-query-type',
        options: SSO_CLIENT_TYPE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部类型',
      },
      fieldName: 'clientType',
      label: '客户端类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        'data-testid': 'sso-client-query-status',
        options: SSO_CLIENT_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/**
 * Tab 1：OIDC 客户端台账列配置（默认可见列宽总和 <= 1146px）。
 */
export function createSsoClientColumns(): VxeGridPropTypes.Columns<SsoClientVO> {
  return [
    {
      field: 'id',
      minWidth: 160,
      title: '客户端主键',
      visible: false,
    },
    {
      align: 'left',
      field: 'clientName',
      minWidth: 136,
      slots: { default: 'clientName' },
      title: '应用名称',
    },
    {
      align: 'left',
      field: 'clientId',
      showOverflow: false,
      slots: { default: 'clientId' },
      title: 'Client ID',
      width: 214,
    },
    {
      align: 'center',
      field: 'clientType',
      showOverflow: false,
      slots: { default: 'clientType' },
      title: '类型',
      width: 84,
    },
    {
      align: 'left',
      field: 'authorizedGrantTypes',
      minWidth: 158,
      showOverflow: false,
      slots: { default: 'authorizedGrantTypes' },
      title: '授权模式 / Scope',
    },
    {
      align: 'center',
      field: 'requirePkce',
      showOverflow: false,
      slots: { default: 'requirePkce' },
      title: 'PKCE',
      width: 78,
    },
    {
      align: 'left',
      field: 'secondarySecretMask',
      minWidth: 170,
      showOverflow: false,
      slots: { default: 'secondarySecretMask' },
      title: '副密钥宽限',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 78,
    },
    {
      align: 'center',
      field: 'updateTime',
      title: '更新时间',
      visible: false,
      width: 150,
    },
    {
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 196,
    },
  ];
}

/**
 * Tab 2：用户授权同意记录两项检索表单配置。
 */
export function createSsoGrantSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'sso-grant-query-client-id',
        placeholder: '请输入 clientId',
      },
      fieldName: 'clientId',
      label: 'Client ID',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        class: 'font-mono',
        'data-testid': 'sso-grant-query-user-id',
        placeholder: '请输入用户雪花主键 ID',
      },
      fieldName: 'userId',
      label: '用户 ID',
    },
  ];
}

/**
 * Tab 2：用户授权同意记录台账列配置（含动态可选操作列总和 <= 1146px）。
 */
export function createSsoGrantColumns(
  canRevoke: boolean,
): VxeGridPropTypes.Columns<SsoGrantVO> {
  const columns: VxeGridPropTypes.Columns<SsoGrantVO> = [
    {
      field: 'id',
      minWidth: 160,
      title: '记录 ID',
      visible: false,
    },
    {
      field: 'tenantId',
      minWidth: 140,
      title: '租户 ID',
      visible: false,
    },
    {
      align: 'left',
      field: 'userId',
      slots: { default: 'userId' },
      title: '授权用户 ID',
      width: 186,
    },
    {
      align: 'left',
      field: 'clientName',
      minWidth: 220,
      showOverflow: false,
      slots: { default: 'clientName' },
      title: '目标应用',
    },
    {
      align: 'left',
      field: 'grantedScopes',
      minWidth: 230,
      showOverflow: false,
      slots: { default: 'grantedScopes' },
      title: '已授权 Scope',
    },
    {
      align: 'center',
      field: 'grantedTime',
      slots: { default: 'grantedTime' },
      title: '最近授权时间',
      width: 164,
    },
  ];

  if (canRevoke) {
    columns.push({
      align: 'center',
      field: 'actions',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'actions' },
      title: '操作',
      width: 112,
    });
  }

  return columns;
}
