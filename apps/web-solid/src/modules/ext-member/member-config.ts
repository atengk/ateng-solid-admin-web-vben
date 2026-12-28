import type {
  MemberAdminPageItemVO,
  MemberAppVersionVO,
  MemberClientVO,
} from './api/member';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  EXACT_PHONE_PLACEHOLDER,
  MEMBER_APP_PLATFORM_OPTIONS,
  MEMBER_APP_VERSION_STATUS_OPTIONS,
  MEMBER_CLIENT_CHANNEL_OPTIONS,
  MEMBER_CLIENT_STATUS_OPTIONS,
  MEMBER_REGISTER_CHANNEL_OPTIONS,
  MEMBER_STATUS_OPTIONS,
} from './member-helper';

/**
 * VBen C 端会员中心列表检索表单 Schema 与 VxeTable 列定义工厂（66100 / 66200 / 66300）。
 *
 * @author Ateng
 * @since 2026-12-24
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

/* ==================== 66100 会员管理 ==================== */

export function createMemberUserSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        autocapitalize: 'none',
        autocorrect: 'off',
        placeholder: '精确输入会员编号',
        spellcheck: false,
      },
      fieldName: 'memberNo',
      label: '会员编号',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        inputmode: 'numeric',
        maxlength: 11,
        placeholder: EXACT_PHONE_PLACEHOLDER,
      },
      fieldName: 'phone',
      label: '精确手机号',
    },
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '模糊检索会员昵称' },
      fieldName: 'nickname',
      label: '会员昵称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_REGISTER_CHANNEL_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部渠道',
      },
      fieldName: 'registerChannel',
      label: '注册渠道',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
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
      label: '注册时间',
    },
  ];
}

/** 66100 会员列表列定义（默认可见列宽总和 1060px <= 1146px）。 */
export function createMemberUserColumns(): VxeGridPropTypes.Columns<MemberAdminPageItemVO> {
  return [
    { field: 'id', title: '会员 ID', visible: false, width: 176 },
    {
      align: 'left',
      field: 'nickname',
      minWidth: 180,
      slots: { default: 'nickname' },
      title: '会员',
    },
    {
      align: 'left',
      field: 'memberNo',
      slots: { default: 'memberNo' },
      title: '会员编号',
      width: 170,
    },
    {
      align: 'left',
      field: 'phone',
      slots: { default: 'phone' },
      title: '手机号',
      width: 130,
    },
    {
      align: 'center',
      field: 'gender',
      slots: { default: 'gender' },
      title: '性别',
      width: 72,
    },
    {
      align: 'center',
      field: 'registerChannel',
      showOverflow: false,
      slots: { default: 'registerChannel' },
      title: '注册渠道',
      width: 108,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 88,
    },
    {
      align: 'left',
      field: 'lastLoginTime',
      showOverflow: false,
      slots: { default: 'lastLoginTime' },
      title: '最近登录',
      width: 172,
    },
    { field: 'createTime', title: '注册时间', visible: false, width: 160 },
    { field: 'remark', minWidth: 150, title: '客服备注', visible: false },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 140,
    },
  ];
}

/* ==================== 66200 终端应用配置 ==================== */

export function createMemberClientSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '模糊检索应用名称' },
      fieldName: 'clientName',
      label: '应用名称',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        autocapitalize: 'none',
        autocorrect: 'off',
        placeholder: '输入应用 AppID',
        spellcheck: false,
      },
      fieldName: 'appId',
      label: 'AppID',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_CLIENT_CHANNEL_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部渠道',
      },
      fieldName: 'channelType',
      label: '渠道类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_CLIENT_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

/** 66200 终端应用列表列定义（默认可见列宽总和 1092px <= 1146px）。 */
export function createMemberClientColumns(): VxeGridPropTypes.Columns<MemberClientVO> {
  return [
    { field: 'id', title: '应用 ID', visible: false, width: 176 },
    {
      align: 'left',
      field: 'clientName',
      minWidth: 150,
      slots: { default: 'clientName' },
      title: '应用名称',
    },
    {
      align: 'center',
      field: 'channelType',
      showOverflow: false,
      slots: { default: 'channelType' },
      title: '渠道类型',
      width: 108,
    },
    {
      align: 'left',
      field: 'appId',
      slots: { default: 'appId' },
      title: 'AppID',
      width: 148,
    },
    {
      align: 'left',
      field: 'secretMasked',
      slots: { default: 'secretMasked' },
      title: '密钥掩码',
      width: 116,
    },
    {
      align: 'center',
      field: 'platformShared',
      showOverflow: false,
      slots: { default: 'platformShared' },
      title: '共享模式',
      width: 96,
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 84,
    },
    {
      align: 'left',
      field: 'updateTime',
      slots: { default: 'updateTime' },
      title: '更新时间',
      width: 144,
    },
    { field: 'remark', minWidth: 140, title: '备注', visible: false },
    {
      align: 'center',
      fixed: 'right',
      showOverflow: false,
      slots: { default: 'action' },
      title: '操作',
      width: 246,
    },
  ];
}

/* ==================== 66300 版本发布管理 ==================== */

export function createMemberAppVersionSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_APP_PLATFORM_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部平台',
      },
      fieldName: 'platform',
      label: '运行平台',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: MEMBER_APP_VERSION_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '发布状态',
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        placeholder: '匹配版本号、更新日志或备注',
      },
      fieldName: 'keyword',
      label: '关键字',
    },
  ];
}

/** 66300 版本发布列表列定义（默认可见列宽总和 1040px <= 1146px）。 */
export function createMemberAppVersionColumns(): VxeGridPropTypes.Columns<MemberAppVersionVO> {
  return [
    { field: 'id', title: '版本 ID', visible: false, width: 176 },
    {
      align: 'center',
      field: 'platform',
      showOverflow: false,
      slots: { default: 'platform' },
      title: '平台',
      width: 96,
    },
    {
      align: 'left',
      field: 'versionName',
      slots: { default: 'versionName' },
      title: '版本号',
      width: 116,
    },
    {
      align: 'center',
      field: 'versionCode',
      slots: { default: 'versionCode' },
      title: '构建号',
      width: 96,
    },
    {
      align: 'center',
      field: 'minSupportedCode',
      slots: { default: 'minSupportedCode' },
      title: '最低兼容',
      width: 112,
    },
    {
      align: 'left',
      field: 'downloadUrl',
      minWidth: 186,
      slots: { default: 'downloadUrl' },
      title: '下载/商店链接',
    },
    {
      align: 'center',
      field: 'status',
      showOverflow: false,
      slots: { default: 'status' },
      title: '状态',
      width: 100,
    },
    {
      align: 'left',
      field: 'publishTime',
      slots: { default: 'publishTime' },
      title: '发布时间',
      width: 150,
    },
    { field: 'updateLog', minWidth: 180, title: '更新日志', visible: false },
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

export { MEMBER_CLIENT_STATUS_OPTIONS };
