import type { AxiosAdapter, AxiosResponse } from '@vben/request';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createDictDataApi,
  createDictTypeApi,
  deleteDictDataApi,
  deleteDictTypesApi,
  getDictDataByTypeApi,
  getDictDataDetailApi,
  getDictDataPageApi,
  getDictTypeDetailApi,
  getDictTypeOptionsApi,
  getDictTypePageApi,
  getLoginLogPageApi,
  getOnlineSessionPageApi,
  getOperLogDetailApi,
  getOperLogPageApi,
  kickoutOnlineSessionApi,
  registerRequestHandlers,
  requestClient,
  resetRequestRuntimeState,
  updateDictDataApi,
  updateDictDataStatusApi,
  updateDictTypeApi,
  updateDictTypeStatusApi,
} from '#/api';

function buildResponse(
  status: number,
  data: unknown,
  headers?: Record<string, string>,
  config?: object,
): AxiosResponse {
  return {
    config: (config ?? {}) as AxiosResponse['config'],
    data,
    headers: headers ?? { 'content-type': 'application/json' },
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'ERROR',
  };
}

describe('dict, audit log & online session api contracts', () => {
  const originalAdapter = requestClient.instance.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRequestRuntimeState();
    registerRequestHandlers({
      getAccessToken: () => 'dict-audit-token',
      getActiveTenantId: () => '0',
      getLocale: () => 'zh-CN',
    });
  });

  afterEach(() => {
    requestClient.instance.defaults.adapter = originalAdapter;
    resetRequestRuntimeState();
    vi.restoreAllMocks();
  });

  it('calls all 14 dict endpoints with normalized ids and empty-safe lists', async () => {
    const calls: Array<{
      data?: unknown;
      method?: string;
      params?: unknown;
      url?: string;
    }> = [];

    const adapter: AxiosAdapter = async (config) => {
      calls.push({
        data:
          typeof config.data === 'string'
            ? JSON.parse(config.data)
            : config.data,
        method: config.method?.toUpperCase(),
        params: config.params,
        url: config.url,
      });

      if (config.url === '/admin/system/dict/type/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 1,
              records: [
                {
                  createTime: '2026-11-30 09:00:00',
                  dictName: '用户性别',
                  dictType: 'sys_user_gender',
                  id: '10001',
                  remark: '性别字典',
                  status: 0,
                },
              ],
              size: 10,
              total: 1,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/dict/type/options') {
        return buildResponse(
          200,
          { code: 200, data: null, msg: 'ok' },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/dict/type/10001' &&
        config.method?.toUpperCase() === 'GET'
      ) {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              createTime: '2026-11-30 09:00:00',
              dictName: '用户性别',
              dictType: 'sys_user_gender',
              id: '10001',
              status: 0,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/dict/type' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          { code: 200, data: '10009', msg: 'ok' },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/dict/data/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 1,
              records: null,
              size: 10,
              total: 0,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/dict/data/20001' &&
        config.method?.toUpperCase() === 'GET'
      ) {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              dictLabel: '男',
              dictType: 'sys_user_gender',
              dictValue: '0',
              id: '20001',
              isDefault: 1,
              sort: 1,
              status: 0,
              tagType: 'primary',
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/dict/data' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          { code: 200, data: '20009', msg: 'ok' },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/dict/data/type/sys_user_gender') {
        return buildResponse(
          200,
          {
            code: 200,
            data: [
              {
                dictLabel: '男',
                dictType: 'sys_user_gender',
                dictValue: '0',
                id: '20001',
                isDefault: 1,
                sort: 1,
                status: 0,
                tagType: 'primary',
              },
            ],
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      return buildResponse(
        200,
        { code: 200, data: null, msg: 'ok' },
        undefined,
        config,
      );
    };
    requestClient.instance.defaults.adapter = adapter;

    const typePage = await getDictTypePageApi({
      current: 1,
      dictName: '性别',
      size: 10,
    });
    expect(typePage.records[0]?.dictType).toBe('sys_user_gender');
    expect(await getDictTypeOptionsApi()).toEqual([]);

    const typeDetail = await getDictTypeDetailApi('10001');
    expect(typeDetail.id).toBe('10001');

    const createdTypeId = await createDictTypeApi({
      dictName: '订单状态',
      dictType: 'biz_order_status',
      status: 0,
    });
    expect(createdTypeId).toBe('10009');

    await updateDictTypeApi({
      dictName: '用户性别',
      dictType: 'sys_user_gender',
      id: '10001',
      status: 0,
    });
    await updateDictTypeStatusApi('10001', 1);
    await deleteDictTypesApi(['10001', '10002']);

    const dataPage = await getDictDataPageApi({
      current: 1,
      dictType: 'sys_user_gender',
      size: 10,
    });
    expect(dataPage.records).toEqual([]);

    const dataDetail = await getDictDataDetailApi('20001');
    expect(dataDetail.tagType).toBe('primary');

    const optionsByType = await getDictDataByTypeApi('sys_user_gender');
    expect(optionsByType).toHaveLength(1);

    expect(
      await createDictDataApi({
        dictLabel: '未知',
        dictType: 'sys_user_gender',
        dictValue: '2',
        isDefault: 0,
        sort: 3,
        status: 0,
        tagType: 'info',
      }),
    ).toBe('20009');
    await updateDictDataApi({
      dictLabel: '男',
      dictType: 'sys_user_gender',
      dictValue: '0',
      id: '20001',
      isDefault: 1,
      sort: 1,
      status: 0,
      tagType: 'primary',
    });
    await updateDictDataStatusApi('20001', 1);
    await deleteDictDataApi(['20001', '20002']);

    expect(
      calls.find((c) => c.url === '/admin/system/dict/type/10001/status'),
    ).toMatchObject({
      data: { status: 1 },
      method: 'PUT',
    });
    expect(calls.at(-2)).toMatchObject({
      data: { status: 1 },
      method: 'PUT',
      url: '/admin/system/dict/data/20001/status',
    });
    expect(calls.at(-1)).toMatchObject({
      method: 'DELETE',
      url: '/admin/system/dict/data/20001,20002',
    });
  });

  it('calls read-only oper-log, login-log and online-session endpoints and surfaces 101007/403 via interceptor', async () => {
    const onErrorMessage = vi.fn();
    registerRequestHandlers({
      getAccessToken: () => 'dict-audit-token',
      getActiveTenantId: () => '0',
      getLocale: () => 'zh-CN',
      onErrorMessage,
    });

    const calls: Array<{
      method?: string;
      params?: unknown;
      url?: string;
    }> = [];

    const adapter: AxiosAdapter = async (config) => {
      calls.push({
        method: config.method?.toUpperCase(),
        params: config.params,
        url: config.url,
      });

      if (config.url === '/admin/auth/online/opaque-handle-self') {
        return buildResponse(
          200,
          {
            code: 101_007,
            data: null,
            msg: '当前会话正在使用中，不可强退自身会话',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/auth/online/opaque-handle-forbidden') {
        return buildResponse(
          403,
          { code: 403, data: null, msg: '无操作权限' },
          undefined,
          config,
        );
      }

      if (config.url === '/admin/system/log/oper/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 1,
              records: [
                {
                  id: '7001',
                  operateTime: '2026-11-30 10:00:00',
                  operateType: 2,
                  status: 0,
                  traceId: 'trace-oper-01',
                },
              ],
              size: 10,
              total: 1,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/log/oper/7001') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              id: '7001',
              operateTime: '2026-11-30 10:00:00',
              operateType: 2,
              requestParams: '{"id":"1"}',
              responseResult: '{"code":200}',
              status: 0,
              traceId: 'trace-oper-01',
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/log/login/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 0,
              records: null,
              size: 10,
              total: 0,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/auth/online/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 1,
              records: [
                {
                  currentSession: true,
                  nickname: '平台超管',
                  sessionId: 'opaque-handle-1',
                  tenantId: '0',
                  tokenMask: 'abc123****wxyz',
                  tokenTimeout: 3600,
                  userId: '1',
                  username: 'superadmin',
                },
              ],
              size: 10,
              total: 1,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      return buildResponse(
        200,
        { code: 200, data: null, msg: 'ok' },
        undefined,
        config,
      );
    };
    requestClient.instance.defaults.adapter = adapter;

    const operPage = await getOperLogPageApi({
      beginTime: '2026-11-30 00:00:00',
      current: 1,
      endTime: '2026-11-30 23:59:59',
      module: '数据字典',
      operateType: 2,
      size: 10,
      status: 0,
      traceId: 'trace-oper-01',
    });
    expect(operPage.records).toHaveLength(1);

    const operDetail = await getOperLogDetailApi('7001');
    expect(operDetail.requestParams).toBe('{"id":"1"}');

    const loginPage = await getLoginLogPageApi({
      clientIp: '127.0.0.1',
      current: 1,
      size: 10,
      username: 'admin',
    });
    expect(loginPage.records).toEqual([]);

    const onlinePage = await getOnlineSessionPageApi({
      clientIp: '10.10.2.0/24',
      current: 1,
      size: 10,
    });
    expect(onlinePage.records[0]?.tokenMask).toBe('abc123****wxyz');

    await kickoutOnlineSessionApi('opaque-handle-2');

    await expect(kickoutOnlineSessionApi('opaque-handle-self')).rejects.toThrow(
      '当前会话正在使用中，不可强退自身会话',
    );
    await expect(
      kickoutOnlineSessionApi('opaque-handle-forbidden'),
    ).rejects.toThrow('无操作权限');
    expect(onErrorMessage).toHaveBeenCalledTimes(2);
    expect(onErrorMessage).toHaveBeenNthCalledWith(
      1,
      '当前会话正在使用中，不可强退自身会话',
      expect.objectContaining({ code: 101_007 }),
    );
    expect(onErrorMessage).toHaveBeenNthCalledWith(
      2,
      '无操作权限',
      expect.objectContaining({ code: 403 }),
    );

    expect(calls[0]).toMatchObject({
      method: 'GET',
      url: '/admin/system/log/oper/page',
    });
    expect(calls[1]).toMatchObject({
      method: 'GET',
      url: '/admin/system/log/oper/7001',
    });
    expect(calls[2]).toMatchObject({
      method: 'GET',
      url: '/admin/system/log/login/page',
    });
    expect(
      calls.find((c) => c.url === '/admin/auth/online/opaque-handle-2'),
    ).toMatchObject({
      method: 'DELETE',
      url: '/admin/auth/online/opaque-handle-2',
    });
  });
});
