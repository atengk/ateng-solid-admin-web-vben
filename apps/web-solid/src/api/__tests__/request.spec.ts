import type { AxiosAdapter, AxiosResponse } from '@vben/request';

import type { AdminRequestConfig } from '../request';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AdminApiError,
  extractLoginLockDetail,
  isInvalidTenantSwitchError,
} from '../error';
import * as requestModule from '../request';

function createJsonResponse(
  status: number,
  data: unknown,
  headers?: Record<string, string>,
  config: Record<string, any> = {},
): AxiosResponse {
  return {
    config: config as AxiosResponse['config'],
    data,
    headers: headers ?? { 'content-type': 'application/json' },
    status,
    statusText: status >= 200 && status < 300 ? 'OK' : 'ERROR',
  };
}

describe('/admin request client & 4-stage interceptors', () => {
  const onUnauthorized = vi.fn();
  const onInvalidTenantSwitch = vi.fn();
  const onErrorMessage = vi.fn();
  let tokenValue: null | string = 'token-abc-123';
  let tenantValue = '2001';

  beforeEach(() => {
    vi.clearAllMocks();
    tokenValue = 'token-abc-123';
    tenantValue = '2001';
    requestModule.resetRequestRuntimeState?.();
    requestModule.registerRequestHandlers?.({
      getAccessToken: () => tokenValue,
      getActiveTenantId: () => tenantValue,
      getLocale: () => 'zh-CN',
      onErrorMessage,
      onInvalidTenantSwitch,
      onUnauthorized,
    });
  });

  afterEach(() => {
    requestModule.resetRequestRuntimeState?.();
  });

  it('injects raw satoken-admin (without Bearer) and X-Tenant-Id headers and unwraps code 200 Result<T>', async () => {
    let capturedHeaders: Record<string, any> = {};
    const adapter: AxiosAdapter = async (config) => {
      capturedHeaders = Object.assign(
        {},
        config.headers as Record<string, unknown>,
      );
      return createJsonResponse(
        200,
        { code: 200, data: { username: 'super' }, msg: 'ok', success: true },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });
    const data = await client.get<{ username: string }>('/admin/auth/info');

    expect(data).toEqual({ username: 'super' });
    expect(capturedHeaders['satoken-admin']).toBe('token-abc-123');
    expect(capturedHeaders.Authorization).toBeUndefined();
    expect(capturedHeaders['X-Tenant-Id']).toBe('2001');
    expect(capturedHeaders['Accept-Language']).toBe('zh-CN');

    // skipAuthHeader 生效且空租户回落默认 '0'
    tenantValue = '';
    await client.get('/admin/auth/captcha', { skipAuthHeader: true } as any);
    expect(capturedHeaders['satoken-admin']).toBeUndefined();
    expect(capturedHeaders['X-Tenant-Id']).toBe('0');
  });

  it('supports raw / body responseReturn modes and non-JSON Blob download passthrough', async () => {
    const binaryBlob = new Blob(['excel-bytes'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/admin/system/user/export') {
        return createJsonResponse(
          200,
          binaryBlob,
          {
            'content-type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          config,
        );
      }
      return createJsonResponse(
        200,
        { code: 200, data: { ok: true }, msg: 'ok', traceId: 't-body' },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });

    const body = await client.get('/admin/ping', { responseReturn: 'body' });
    expect(body).toEqual({
      code: 200,
      data: { ok: true },
      msg: 'ok',
      traceId: 't-body',
    });

    const raw = await client.get('/admin/ping', { responseReturn: 'raw' });
    expect(raw.status).toBe(200);
    expect(raw.data.traceId).toBe('t-body');

    const blob = await client.get<Blob>('/admin/system/user/export', {
      responseType: 'blob',
    });
    expect(blob).toBe(binaryBlob);
  });

  it('sniffs Blob responses with JSON error payloads (both HTTP 200 and 4xx/5xx) and converts to AdminApiError', async () => {
    const adapter: AxiosAdapter = async (config) => {
      const jsonBlob = new Blob(
        [
          JSON.stringify({
            code: 100_400,
            data: null,
            msg: '导出条数超过限制',
            traceId: 'tr-blob-1',
          }),
        ],
        { type: 'application/json' },
      );

      if (config.url === '/admin/export-200-json') {
        return createJsonResponse(
          200,
          jsonBlob,
          { 'content-type': 'application/json;charset=utf-8' },
          config,
        );
      }

      const httpErr = Object.assign(
        new Error('Request failed with status code 400'),
        {
          config,
          isAxiosError: true,
          response: createJsonResponse(
            400,
            jsonBlob,
            { 'content-type': 'application/json' },
            config,
          ),
        },
      );
      throw httpErr;
    };

    const client = requestModule.createAdminRequestClient('', { adapter });

    await expect(
      client.get('/admin/export-200-json', { responseType: 'blob' }),
    ).rejects.toMatchObject({
      code: 100_400,
      msg: '导出条数超过限制',
      name: 'AdminApiError',
      traceId: 'tr-blob-1',
    });

    await expect(
      client.get('/admin/export-400-json', { responseType: 'blob' }),
    ).rejects.toMatchObject({
      code: 100_400,
      msg: '导出条数超过限制',
      name: 'AdminApiError',
      traceId: 'tr-blob-1',
    });
  });

  it('triggers single-flight onUnauthorized on HTTP 401, business 401, and authenticated 101005 without refresh retry', async () => {
    let callCount = 0;
    const adapter: AxiosAdapter = async (config) => {
      callCount += 1;
      if (config.url === '/admin/http-401') {
        throw Object.assign(new Error('Request failed with status code 401'), {
          config,
          isAxiosError: true,
          response: createJsonResponse(
            401,
            { code: 401, data: null, msg: '认证已过期' },
            undefined,
            config,
          ),
        });
      }
      return createJsonResponse(
        200,
        {
          code: config.url === '/admin/biz-101005' ? 101_005 : 401,
          data: null,
          msg: '会话已失效',
        },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });

    await Promise.allSettled([
      client.get('/admin/http-401'),
      client.get('/admin/biz-401'),
    ]);
    // 单飞节流窗口内并发 401 仅回调 1 次，且不发起 refresh 请求
    expect(callCount).toBe(2);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    requestModule.resetSessionExpiredCooldown?.();
    await expect(client.get('/admin/biz-101005')).rejects.toBeInstanceOf(
      AdminApiError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });

  it('does not trigger logout when /admin/auth/login fails with 101005 or 401', async () => {
    const adapter: AxiosAdapter = async (config) => {
      return createJsonResponse(
        200,
        { code: 101_005, data: null, msg: '当前租户已停用' },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });
    await expect(
      client.post('/admin/auth/login', { username: 'u' }),
    ).rejects.toMatchObject({
      code: 101_005,
      msg: '当前租户已停用',
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('triggers onInvalidTenantSwitch on code 100002 without logging out the super_admin session', async () => {
    const adapter: AxiosAdapter = async (config) => {
      return createJsonResponse(
        200,
        { code: 100_002, data: null, msg: '目标租户不可用' },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });
    let capturedError: unknown;
    try {
      await client.get('/admin/system/user/page');
    } catch (error) {
      capturedError = error;
    }

    expect(isInvalidTenantSwitchError(capturedError)).toBe(true);
    expect(onInvalidTenantSwitch).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('preserves 101004 LoginLockDetailVO without global error toast and respects silentError', async () => {
    const adapter: AxiosAdapter = async (config) => {
      if (config.url === '/admin/auth/login') {
        return createJsonResponse(
          200,
          {
            code: 101_004,
            data: { lockType: 'ACCOUNT', remainSeconds: 180 },
            msg: '登录失败次数过多',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/gateway-502') {
        throw Object.assign(new Error('502 Bad Gateway'), {
          config,
          isAxiosError: true,
          response: createJsonResponse(
            502,
            '502 Bad Gateway',
            { 'content-type': 'text/html' },
            config,
          ),
        });
      }
      return createJsonResponse(
        200,
        { code: 102_001, data: null, msg: '参数不合法' },
        undefined,
        config,
      );
    };

    const client = requestModule.createAdminRequestClient('', { adapter });

    let lockError: unknown;
    try {
      await client.post('/admin/auth/login', {});
    } catch (error) {
      lockError = error;
    }
    expect(extractLoginLockDetail(lockError)).toEqual({
      lockType: 'ACCOUNT',
      remainSeconds: 180,
    });
    expect(onErrorMessage).not.toHaveBeenCalled();

    await expect(
      client.get('/admin/silent-biz', {
        silentError: true,
      } as AdminRequestConfig),
    ).rejects.toMatchObject({ code: 102_001 });
    expect(onErrorMessage).not.toHaveBeenCalled();

    await expect(client.get('/admin/gateway-502')).rejects.toMatchObject({
      code: 502,
      msg: '网关或后端服务连接异常，请稍后重试',
    });
    expect(onErrorMessage).toHaveBeenCalledTimes(1);
    expect(onErrorMessage.mock.calls[0]?.[0]).toBe(
      '网关或后端服务连接异常，请稍后重试',
    );
  });

  it('serializes Spring MVC sorts/array query params and formats batch path ids safely', async () => {
    const serialized = requestModule.serializeAdminQueryParams({
      current: 1,
      ignoredNull: null,
      ignoredUndefined: undefined,
      names: ['commonStatus', 'configType'],
      postCode: 'CTO',
      size: 20,
      sorts: [
        { direction: 'ASC', property: 'sort' },
        { direction: 'DESC', property: 'createTime' },
      ],
    });
    const parsed = new URLSearchParams(serialized);
    expect(parsed.get('current')).toBe('1');
    expect(parsed.get('size')).toBe('20');
    expect(parsed.get('postCode')).toBe('CTO');
    expect(parsed.has('ignoredNull')).toBe(false);
    expect(parsed.has('ignoredUndefined')).toBe(false);
    expect(parsed.getAll('names')).toEqual(['commonStatus', 'configType']);
    expect(parsed.get('sorts[0].property')).toBe('sort');
    expect(parsed.get('sorts[0].direction')).toBe('ASC');
    expect(parsed.get('sorts[1].property')).toBe('createTime');
    expect(parsed.get('sorts[1].direction')).toBe('DESC');

    expect(requestModule.formatBatchPathIds(' 101 , 102 , ')).toBe('101,102');
    expect(requestModule.formatBatchPathIds([' 201 ', '', 'a/b'])).toBe(
      '201,a%2Fb',
    );

    let capturedConfig: Record<string, any> | undefined;
    const adapter: AxiosAdapter = async (config) => {
      capturedConfig = config;
      return createJsonResponse(
        200,
        { code: 200, data: { records: [], total: 0 }, msg: 'ok' },
        undefined,
        config,
      );
    };
    const client = requestModule.createAdminRequestClient('', { adapter });
    await client.get('/admin/system/post/page', {
      params: {
        current: 2,
        size: 10,
        sorts: [{ direction: 'ASC', property: 'sort' }],
      },
    });
    expect(typeof capturedConfig?.paramsSerializer?.serialize).toBe('function');
    const urlQuery = capturedConfig?.paramsSerializer.serialize(
      capturedConfig?.params,
    );
    expect(new URLSearchParams(urlQuery).get('sorts[0].property')).toBe('sort');
    expect(client.instance.getUri(capturedConfig as any)).toBe(
      '/admin/system/post/page?current=2&size=10&sorts%5B0%5D.direction=ASC&sorts%5B0%5D.property=sort',
    );
  });
});
