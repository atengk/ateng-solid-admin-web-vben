import type { FormValues } from '@vben/common-ui';
import type { VxeTableGridOptions } from '@vben/plugins/vxe-table';

import type { ComponentPropsMap, ComponentType } from './component';

import type { PageQuery, PageResult, PageSort } from '#/api';

import { h } from 'vue';

import { IconifyIcon } from '@vben/icons';
import {
  setupVbenVxeTable,
  useVbenVxeGrid as useGrid,
} from '@vben/plugins/vxe-table';

import { Button, Image, message, Tag } from 'antdv-next';

import { createPageResult } from '#/api';
import { DictTag } from '#/components';

import { useVbenForm } from './form';

/**
 * VxeTable 全局适配器：配置后端分页响应映射、公共查询转换器与业务单元格渲染器。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/** Vxe 代理分页入参子结构 */
export interface VxeProxyPageInput {
  currentPage?: number;
  pageSize?: number;
}

/** Vxe 代理排序入参子结构 */
export interface VxeProxySortInput {
  field?: string;
  order?: null | string;
}

/** Vxe `proxyConfig.ajax.query` 传入的第一参数结构 */
export interface VxeProxyQueryParams {
  page?: VxeProxyPageInput;
  sort?: VxeProxySortInput;
  sorts?: VxeProxySortInput[];
}

const DEFAULT_PAGE_SIZE = 20;
type VxeUIInstance = Parameters<
  Parameters<typeof setupVbenVxeTable>[0]['configVxeTable']
>[0];

let initialized = false;
let vxeUIInstance: null | VxeUIInstance = null;

/**
 * 获取已初始化的全局 `VxeUI` 实例（供运行时与离线测试断言配置及渲染器）。
 */
export function getVxeUI(): null | VxeUIInstance {
  return vxeUIInstance;
}

async function copyCellText(text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    message.success('已复制到剪贴板');
  } catch {
    // 浏览器剪贴板权限拒绝时静默降级
  }
}

/**
 * 将 Vxe 单列或多列排序状态转换为后端 `PageSort[]` 契约。
 *
 * @param params Vxe 代理查询回调入参
 * @returns 归一化后的排序字段列表（无效方向自动剔除）
 */
export function resolveVxeSorts(params?: VxeProxyQueryParams): PageSort[] {
  let rawSorts: VxeProxySortInput[] = [];
  if (Array.isArray(params?.sorts) && params.sorts.length > 0) {
    rawSorts = params.sorts;
  } else if (params?.sort) {
    rawSorts = [params.sort];
  }

  const sorts: PageSort[] = [];
  for (const item of rawSorts) {
    const property = item?.field?.trim();
    const order =
      typeof item?.order === 'string' ? item.order.toUpperCase() : '';
    if (property && (order === 'ASC' || order === 'DESC')) {
      sorts.push({
        direction: order,
        property,
      });
    }
  }
  return sorts;
}

/**
 * 将 Vxe 分页排序状态与表单筛选条件转换为后端统一 `PageQuery` 请求参数（自动清理空白字符串与空值）。
 *
 * @param params Vxe 分页与排序状态对象
 * @param formValues 搜索表单当前值
 * @param defaultSize 默认每页条数
 * @returns 对齐后端 `PageQuery` 契约的查询对象
 */
export function buildPageQuery(
  params?: VxeProxyQueryParams,
  formValues?: Record<string, unknown>,
  defaultSize = DEFAULT_PAGE_SIZE,
): PageQuery & Record<string, unknown> {
  const rawCurrent = params?.page?.currentPage;
  const current =
    typeof rawCurrent === 'number' &&
    Number.isFinite(rawCurrent) &&
    rawCurrent > 0
      ? Math.trunc(rawCurrent)
      : 1;

  const rawSize = params?.page?.pageSize;
  const size =
    typeof rawSize === 'number' && Number.isFinite(rawSize) && rawSize > 0
      ? Math.trunc(rawSize)
      : defaultSize;

  const cleanedFilters: Record<string, unknown> = {};
  if (formValues && typeof formValues === 'object') {
    for (const [key, value] of Object.entries(formValues)) {
      if (value === undefined || value === null) {
        continue;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed) {
          cleanedFilters[key] = trimmed;
        }
        continue;
      }
      cleanedFilters[key] = value;
    }
  }

  const sorts = resolveVxeSorts(params);
  return {
    ...cleanedFilters,
    current,
    size,
    ...(sorts.length > 0 ? { sorts } : {}),
  };
}

/** {@link buildPageQuery} 的语义别名 */
export const toPageQuery = buildPageQuery;

/**
 * 对后端分页返回执行空安全归一化，确保 `records` 永不为 `null`/`undefined`。
 *
 * @param page 后端返回的分页对象或空值
 * @returns 归一化且带 `[]` 兜底的分页结果
 */
export function normalizePageResponse<T>(
  page?: null | Partial<PageResult<T>>,
): PageResult<T> {
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 幂等初始化全局 `VxeTable` 配置与自定义单元格渲染器。
 */
export function initVbenVxeTable(): void {
  if (initialized) {
    return;
  }
  initialized = true;

  setupVbenVxeTable({
    configVxeTable: (vxeUI) => {
      vxeUIInstance = vxeUI;
      vxeUI.setConfig({
        grid: {
          align: 'center',
          border: false,
          columnConfig: {
            resizable: true,
          },
          formConfig: {
            // 全局禁用 vxe-table 内置表单，统一由 VbenForm 的 formOptions 接管
            enabled: false,
          },
          minHeight: 180,
          pagerConfig: {
            pageSize: 10,
            pageSizes: [10, 20, 30, 50, 100],
          },
          proxyConfig: {
            autoLoad: true,
            response: {
              list: 'records',
              result: 'records',
              total: 'total',
            },
            showActiveMsg: true,
            showResponseMsg: false,
          },
          round: true,
          showOverflow: true,
          size: 'small',
          sortConfig: {
            remote: true,
          },
        } as VxeTableGridOptions,
      });

      // 图片预览单元格：cellRender: { name: 'CellImage' }
      vxeUI.renderer.add('CellImage', {
        renderTableDefault(renderOpts, params) {
          const { props } = renderOpts;
          const { column, row } = params;
          return h(Image, { src: row[column.field], ...props });
        },
      });

      // 链接按钮单元格：cellRender: { name: 'CellLink' }
      vxeUI.renderer.add('CellLink', {
        renderTableDefault(renderOpts) {
          const { props } = renderOpts;
          return h(
            Button,
            { size: 'small', type: 'link' },
            { default: () => props?.text },
          );
        },
      });

      // 字典/枚举标签单元格：cellRender: { name: 'CellDictTag', props: { code: 'configType' } }
      vxeUI.renderer.add('CellDictTag', {
        renderTableDefault(renderOpts, params) {
          const { props } = renderOpts;
          const { column, row } = params;
          const field = props?.field || column.field;
          return h(DictTag, {
            code: String(props?.code ?? props?.dictType ?? ''),
            fallback: props?.fallback,
            value: row?.[field],
          });
        },
      });

      // 通用启停状态标签单元格：cellRender: { name: 'CellStatusTag' }
      vxeUI.renderer.add('CellStatusTag', {
        renderTableDefault(renderOpts, params) {
          const { props } = renderOpts;
          const { column, row } = params;
          const field = props?.field || column.field;
          const rawValue = row?.[field];
          if (rawValue === null || rawValue === undefined || rawValue === '') {
            return h(
              'span',
              { class: 'text-xs text-muted-foreground' },
              props?.fallback ?? '--',
            );
          }
          const activeValue = props?.activeValue ?? 0;
          const isActive = String(rawValue) === String(activeValue);
          const label = isActive
            ? (props?.activeText ?? '正常')
            : (props?.inactiveText ?? '停用');
          return h(Tag, { color: isActive ? 'success' : 'error' }, () => label);
        },
      });

      // 可一键复制文本单元格：cellRender: { name: 'CellCopyText', props: { mono: true } }
      vxeUI.renderer.add('CellCopyText', {
        renderTableDefault(renderOpts, params) {
          const { props } = renderOpts;
          const { column, row } = params;
          const field = props?.field || column.field;
          const rawValue = row?.[field];
          const text =
            rawValue === null || rawValue === undefined
              ? ''
              : String(rawValue).trim();
          if (!text) {
            return h(
              'span',
              { class: 'text-xs text-muted-foreground' },
              props?.fallback ?? '--',
            );
          }
          return h(
            'div',
            { class: 'inline-flex max-w-full items-center gap-1' },
            [
              h(
                'span',
                {
                  class: props?.mono
                    ? 'truncate font-mono text-foreground'
                    : 'truncate text-foreground',
                  title: text,
                },
                text,
              ),
              h(
                Button,
                {
                  'aria-label': `复制 ${text}`,
                  class: 'shrink-0 px-1',
                  onClick: (event: MouseEvent) => {
                    event.stopPropagation();
                    void copyCellText(text);
                  },
                  size: 'small',
                  type: 'link',
                },
                {
                  default: () =>
                    h(IconifyIcon, {
                      class: 'size-3.5',
                      icon: 'ep:copy-document',
                    }),
                },
              ),
            ],
          );
        },
      });
    },
    useVbenForm,
  });
}

initVbenVxeTable();

export const useVbenVxeGrid = <
  T extends Record<string, any>,
  TFormValues extends FormValues = FormValues,
  TSubmitValues extends FormValues = TFormValues,
>(
  ...rest: Parameters<
    typeof useGrid<
      T,
      ComponentType,
      ComponentPropsMap,
      TFormValues,
      TSubmitValues
    >
  >
) =>
  useGrid<T, ComponentType, ComponentPropsMap, TFormValues, TSubmitValues>(
    ...rest,
  );

export type * from '@vben/plugins/vxe-table';
