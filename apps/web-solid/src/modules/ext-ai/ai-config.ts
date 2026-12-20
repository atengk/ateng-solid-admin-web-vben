import type {
  AiAssistantPageItemVO,
  AiAuditLogVO,
  AiKbPageItemVO,
  AiModelPageItemVO,
  AiPromptPageItemVO,
} from './api/types';

import type { VbenFormSchema } from '#/adapter/form';
import type { VxeGridPropTypes } from '#/adapter/vxe-table';

import {
  AI_AUDIT_SOURCE_OPTIONS,
  AI_AUDIT_STATUS_OPTIONS,
  AI_ENABLED_STATUS_OPTIONS,
  AI_KB_RETRIEVAL_MODE_OPTIONS,
  AI_MODEL_TYPE_OPTIONS,
  AI_SOURCE_SCOPE_OPTIONS,
  AI_VISIBILITY_SCOPE_OPTIONS,
} from './ai-helper';

/**
 * VBen AI 中心列表检索表单 Schema 与 VxeTable 列定义工厂（62200 / 62300 / 62400 / 62500）。
 *
 * @author Ateng
 * @since 2026-12-17
 */

/* ==================== 62200 知识库 ==================== */

export function createAiKbSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '请输入知识库名称' },
      fieldName: 'kbName',
      label: '知识库名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_KB_RETRIEVAL_MODE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部模式',
      },
      fieldName: 'retrievalMode',
      label: '检索模式',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_VISIBILITY_SCOPE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部范围',
      },
      fieldName: 'visibilityScope',
      label: '可见范围',
    },
  ];
}

export function createAiKbColumns(): VxeGridPropTypes.Columns<AiKbPageItemVO> {
  return [
    { field: 'id', title: 'ID', visible: false, width: 170 },
    { field: 'kbCode', minWidth: 130, title: '编码' },
    { field: 'kbName', minWidth: 160, title: '名称' },
    {
      field: 'retrievalMode',
      slots: { default: 'retrievalMode' },
      title: '检索模式',
      width: 100,
    },
    {
      field: 'embeddingModelName',
      formatter: ({ cellValue }) => (cellValue ? String(cellValue) : '-'),
      minWidth: 140,
      title: '嵌入模型',
    },
    {
      align: 'right',
      field: 'embeddingDimension',
      slots: { default: 'embeddingDimension' },
      title: '维度',
      width: 72,
    },
    {
      field: 'visibilityScope',
      slots: { default: 'visibilityScope' },
      title: '可见范围',
      width: 118,
    },
    {
      field: 'activeIndexVersion',
      slots: { default: 'indexVersion' },
      title: '索引版本',
      width: 132,
    },
    { align: 'right', field: 'docCount', title: '文档', width: 68 },
    { align: 'right', field: 'chunkCount', title: '切片', width: 72 },
    {
      fixed: 'right',
      slots: { default: 'action' },
      title: '操作',
      width: 228,
    },
  ];
}

/* ==================== 62300 企业助手 ==================== */

export function createAiAssistantSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '请输入助手名称' },
      fieldName: 'assistantName',
      label: '助手名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_ENABLED_STATUS_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '状态',
    },
  ];
}

export function createAiAssistantColumns(): VxeGridPropTypes.Columns<AiAssistantPageItemVO> {
  return [
    { field: 'id', title: 'ID', visible: false, width: 170 },
    { field: 'assistantCode', minWidth: 132, title: '编码' },
    {
      field: 'assistantName',
      minWidth: 168,
      slots: { default: 'assistantName' },
      title: '名称',
    },
    { field: 'chatModelName', minWidth: 140, title: '默认对话模型' },
    { field: 'promptCode', minWidth: 132, title: '提示词编码' },
    {
      align: 'right',
      field: 'kbIds',
      slots: { default: 'kbCount' },
      title: '绑定库',
      width: 78,
    },
    {
      field: 'visibilityScope',
      slots: { default: 'visibilityScope' },
      title: '可见范围',
      width: 118,
    },
    {
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 78,
    },
    {
      fixed: 'right',
      slots: { default: 'action' },
      title: '操作',
      width: 136,
    },
  ];
}

/* ==================== 62300 版本化提示词 ==================== */

export function createAiPromptSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '请输入提示词名称' },
      fieldName: 'promptName',
      label: '提示词名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_SOURCE_SCOPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部来源',
      },
      fieldName: 'sourceScope',
      label: '来源',
    },
  ];
}

export function createAiPromptColumns(): VxeGridPropTypes.Columns<AiPromptPageItemVO> {
  return [
    { field: 'id', title: 'ID', visible: false, width: 170 },
    { field: 'promptCode', minWidth: 140, title: '编码' },
    {
      field: 'promptName',
      minWidth: 180,
      slots: { default: 'promptName' },
      title: '名称',
    },
    { field: 'category', title: '分类', width: 110 },
    {
      field: 'activeVersionNo',
      slots: { default: 'activeVersion' },
      title: '生效版本',
      width: 142,
    },
    { align: 'right', field: 'totalVersions', title: '版本数', width: 76 },
    { field: 'contentPreview', minWidth: 220, title: '摘要' },
    { field: 'updateTime', title: '更新时间', visible: false, width: 162 },
    {
      fixed: 'right',
      slots: { default: 'action' },
      title: '操作',
      width: 248,
    },
  ];
}

/* ==================== 62400 模型管理 ==================== */

export function createAiModelSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '请输入模型名称' },
      fieldName: 'modelName',
      label: '模型名称',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_MODEL_TYPE_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部类型',
      },
      fieldName: 'modelType',
      label: '模型类型',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_SOURCE_SCOPE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部来源',
      },
      fieldName: 'sourceScope',
      label: '来源',
    },
  ];
}

export function createAiModelColumns(): VxeGridPropTypes.Columns<AiModelPageItemVO> {
  return [
    { field: 'id', title: 'ID', visible: false, width: 170 },
    { field: 'modelCode', minWidth: 126, title: '编码' },
    {
      field: 'modelName',
      minWidth: 172,
      slots: { default: 'modelName' },
      title: '名称',
    },
    {
      field: 'modelType',
      slots: { default: 'modelType' },
      title: '类型',
      width: 108,
    },
    { field: 'providerCode', minWidth: 132, title: '厂商协议' },
    { field: 'modelIdentifier', minWidth: 132, title: '上游标识' },
    { field: 'baseUrl', title: '服务地址', visible: false, width: 220 },
    {
      field: 'apiKeyMasked',
      slots: { default: 'apiKeyMasked' },
      title: '凭据掩码',
      width: 118,
    },
    {
      field: 'enabled',
      slots: { default: 'enabled' },
      title: '启用',
      width: 76,
    },
    {
      fixed: 'right',
      slots: { default: 'action' },
      title: '操作',
      width: 178,
    },
  ];
}

/* ==================== 62500 只读调用审计 ==================== */

export function createAiAuditSearchSchema(): VbenFormSchema[] {
  return [
    {
      component: 'Input',
      componentProps: { allowClear: true, placeholder: '请输入操作用户名' },
      fieldName: 'username',
      label: '操作用户名',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_AUDIT_SOURCE_OPTIONS.map((item) => ({ ...item })),
        placeholder: '全部来源',
      },
      fieldName: 'invokeSource',
      label: '调用来源',
    },
    {
      component: 'Select',
      componentProps: {
        allowClear: true,
        options: AI_AUDIT_STATUS_OPTIONS.map((item) => ({
          label: item.label,
          value: item.value,
        })),
        placeholder: '全部状态',
      },
      fieldName: 'status',
      label: '执行状态',
    },
  ];
}

export function createAiAuditColumns(): VxeGridPropTypes.Columns<AiAuditLogVO> {
  return [
    { field: 'id', title: 'ID', visible: false, width: 170 },
    { field: 'traceId', title: '追踪 ID', visible: false, width: 168 },
    { field: 'createTime', title: '时间', width: 160 },
    { field: 'username', title: '用户', width: 128 },
    {
      field: 'invokeSource',
      slots: { default: 'invokeSource' },
      title: '调用来源',
      width: 124,
    },
    { field: 'modelCode', minWidth: 126, title: '模型' },
    {
      field: 'status',
      slots: { default: 'status' },
      title: '状态',
      width: 88,
    },
    {
      align: 'right',
      field: 'totalTokens',
      slots: { default: 'totalTokens' },
      title: 'Tokens',
      width: 88,
    },
    {
      align: 'right',
      field: 'estimatedCost',
      slots: { default: 'estimatedCost' },
      title: '估算费用',
      width: 102,
    },
    {
      align: 'right',
      field: 'firstTokenMs',
      slots: { default: 'firstTokenMs' },
      title: '首字耗时',
      width: 90,
    },
    {
      field: 'promptSummary',
      minWidth: 180,
      title: '提问摘要（脱敏）',
    },
  ];
}
