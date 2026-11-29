import { createApp, defineComponent, h, nextTick } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerSolidIcons } from '#/utils';

import {
  buildPageQuery,
  getVxeUI,
  initVbenVxeTable,
  normalizePageResponse,
  toPageQuery,
} from '../vxe-table';

describe('vxe-table adapter & pagination query converter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    registerSolidIcons();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converts Vxe pagination, sorts, and form filters into backend PageQuery contract', () => {
    expect(buildPageQuery).toBe(toPageQuery);

    const singleSortQuery = buildPageQuery(
      {
        page: { currentPage: 2, pageSize: 20 },
        sort: { field: 'sort', order: 'asc' },
      },
      {
        empty: '',
        ignoredNull: null,
        ignoredUndefined: undefined,
        keepFalse: false,
        keepZero: 0,
        postCode: '  CTO  ',
      },
    );

    expect(singleSortQuery).toEqual({
      current: 2,
      keepFalse: false,
      keepZero: 0,
      postCode: 'CTO',
      size: 20,
      sorts: [{ direction: 'ASC', property: 'sort' }],
    });

    const multiSortQuery = buildPageQuery(
      {
        page: { currentPage: 0, pageSize: -1 },
        sorts: [
          { field: 'sort', order: 'asc' },
          { field: 'ignored', order: null },
          { field: 'createTime', order: 'desc' },
        ],
      },
      {},
    );

    expect(multiSortQuery).toEqual({
      current: 1,
      size: 20,
      sorts: [
        { direction: 'ASC', property: 'sort' },
        { direction: 'DESC', property: 'createTime' },
      ],
    });
  });

  it('provides null-safe empty array fallback for records and total in normalizePageResponse', () => {
    expect(normalizePageResponse(null)).toEqual({
      current: 1,
      pages: 0,
      records: [],
      size: 20,
      total: 0,
    });

    expect(
      normalizePageResponse({
        current: 2,
        pages: 3,
        records: [{ id: '1' }],
        size: 10,
        total: 25,
      }),
    ).toEqual({
      current: 2,
      pages: 3,
      records: [{ id: '1' }],
      size: 10,
      total: 25,
    });
  });

  it('registers global response mapping and CellDictTag / CellStatusTag / CellCopyText renderers', async () => {
    initVbenVxeTable();

    const vxeUI = getVxeUI();
    expect(vxeUI).not.toBeNull();
    const gridConfig = (vxeUI?.getConfig().grid ?? {}) as Record<string, any>;
    expect(gridConfig.proxyConfig?.response).toMatchObject({
      list: 'records',
      result: 'records',
      total: 'total',
    });
    expect(gridConfig.sortConfig?.remote).toBe(true);

    const statusRenderer = vxeUI?.renderer.get('CellStatusTag');
    const dictRenderer = vxeUI?.renderer.get('CellDictTag');
    const copyRenderer = vxeUI?.renderer.get('CellCopyText');
    expect(statusRenderer).toBeDefined();
    expect(dictRenderer).toBeDefined();
    expect(copyRenderer).toBeDefined();

    const enabledVNode = statusRenderer?.renderTableDefault?.({ props: {} }, {
      column: { field: 'status' },
      row: { status: 0 },
    } as any) as any;
    expect(enabledVNode.props?.color).toBe('success');

    const disabledVNode = statusRenderer?.renderTableDefault?.({ props: {} }, {
      column: { field: 'status' },
      row: { status: 1 },
    } as any) as any;
    expect(disabledVNode.props?.color).toBe('error');

    const dictVNode = dictRenderer?.renderTableDefault?.(
      { props: { code: 'configType' } },
      { column: { field: 'configType' }, row: { configType: 'Y' } } as any,
    ) as any;
    expect(dictVNode.props).toMatchObject({
      code: 'configType',
      value: 'Y',
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const copyVNode = copyRenderer?.renderTableDefault?.(
      { props: { mono: true } },
      {
        column: { field: 'configKey' },
        row: { configKey: 'sys.user.initPassword' },
      } as any,
    ) as any;
    expect(copyVNode).toBeDefined();

    // 验证渲染函数挂载及复制按钮点击交互
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(
      defineComponent({ render: () => h('div', [copyVNode]) }),
    );
    app.mount(container);
    try {
      await nextTick();
      const copyBtn = container.querySelector('button');
      expect(copyBtn).not.toBeNull();
      copyBtn?.click();
      await vi.waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledWith('sys.user.initPassword');
      });
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
