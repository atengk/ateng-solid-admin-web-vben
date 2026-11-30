import type { AxiosAdapter, AxiosResponse } from '@vben/request';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createTenantApi,
  createTenantPackageApi,
  deleteTenantPackagesApi,
  deleteTenantsApi,
  getTenantDetailApi,
  getTenantOptionsApi,
  getTenantPackageDetailApi,
  getTenantPackageOptionsApi,
  getTenantPackagePageApi,
  getTenantPageApi,
  previewPackageShrinkApi,
  registerRequestHandlers,
  requestClient,
  resetRequestRuntimeState,
  updateTenantApi,
  updateTenantPackageApi,
  updateTenantPackageStatusApi,
  updateTenantStatusApi,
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

describe('tenant & tenant-package api contracts', () => {
  const originalAdapter = requestClient.instance.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRequestRuntimeState();
    registerRequestHandlers({
      getAccessToken: () => 'tenant-admin-token',
      getActiveTenantId: () => '0',
      getLocale: () => 'zh-CN',
    });
  });

  afterEach(() => {
    requestClient.instance.defaults.adapter = originalAdapter;
    resetRequestRuntimeState();
    vi.restoreAllMocks();
  });

  it('calls tenant endpoints with auth/tenant headers and normalizes ids and empty lists', async () => {
    const calls: Array<{
      data?: unknown;
      headers?: unknown;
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
        headers: config.headers,
        method: config.method?.toUpperCase(),
        params: config.params,
        url: config.url,
      });

      if (config.url === '/admin/system/tenant/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              current: 1,
              pages: 1,
              records: [
                {
                  accountCount: 50,
                  createTime: '2026-11-30 09:00:00',
                  expired: false,
                  id: '1001',
                  packageId: '501',
                  packageName: '标准版套餐',
                  status: 0,
                  tenantCode: 'T1001',
                  tenantName: '华东租户',
                  usedAccountCount: 0,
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
      if (config.url === '/admin/system/tenant/options') {
        return buildResponse(
          200,
          { code: 200, data: null, msg: 'ok' },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/tenant/1001' &&
        config.method?.toUpperCase() === 'GET'
      ) {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              accountCount: -1,
              createTime: '2026-11-30 09:00:00',
              id: '1001',
              packageId: '501',
              status: 0,
              tenantCode: 'T1001',
              tenantName: '华东租户',
              usedAccountCount: 3,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/tenant' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              adminUsername: 't_admin',
              tenantCode: 'T1002',
              tenantId: '1002',
              tenantName: '华南租户',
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

    const page = await getTenantPageApi({
      current: 1,
      size: 10,
      tenantName: '华东',
    });
    expect(page.records).toHaveLength(1);
    expect(page.records[0]?.packageId).toBe('501');

    expect(await getTenantOptionsApi()).toEqual([]);

    const detail = await getTenantDetailApi('1001');
    expect(detail.accountCount).toBe(-1);
    expect(detail.usedAccountCount).toBe(3);

    const created = await createTenantApi({
      accountCount: 20,
      adminPassword: 'InitPwd!123',
      adminUsername: 't_admin',
      packageId: '501',
      status: 0,
      tenantCode: 'T1002',
      tenantName: '华南租户',
    });
    expect(created.tenantId).toBe('1002');
    expect(created.adminUsername).toBe('t_admin');

    await updateTenantApi({
      id: '0',
      remark: '平台备注',
      tenantName: '平台默认租户',
    });
    await updateTenantStatusApi('1001', 1);
    await deleteTenantsApi(['1001', '1002']);

    expect(calls[0]?.method).toBe('GET');
    expect(calls[0]?.url).toBe('/admin/system/tenant/page');
    expect(calls.at(-2)).toMatchObject({
      data: { status: 1 },
      method: 'PUT',
      url: '/admin/system/tenant/1001/status',
    });
    expect(calls.at(-1)).toMatchObject({
      method: 'DELETE',
      url: '/admin/system/tenant/1001,1002',
    });
  });

  it('calls tenant-package endpoints including options, shrink-preview, status, and batch delete', async () => {
    const calls: Array<{ data?: unknown; method?: string; url?: string }> = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push({
        data:
          typeof config.data === 'string'
            ? JSON.parse(config.data)
            : config.data,
        method: config.method?.toUpperCase(),
        url: config.url,
      });

      if (config.url === '/admin/system/tenant-package/page') {
        return buildResponse(
          200,
          { code: 200, data: { records: [], total: 0 }, msg: 'ok' },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/tenant-package/options') {
        return buildResponse(
          200,
          {
            code: 200,
            data: [{ id: '501', packageName: '标准版' }],
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/tenant-package/501') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              createTime: '2026-11-30 09:00:00',
              id: '501',
              menuCheckStrictly: true,
              menuIds: ['1100'],
              packageName: '标准版',
              status: 0,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/tenant-package/shrink-preview') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              affectedTenantCount: 1,
              affectedTenants: [
                { id: '1001', tenantCode: 'T1001', tenantName: '华东租户' },
              ],
              removedMenuIds: ['1200'],
              removedMenuTitles: ['岗位管理'],
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/tenant-package' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          { code: 200, data: '502', msg: 'ok' },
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

    const emptyPage = await getTenantPackagePageApi({ current: 1, size: 10 });
    expect(emptyPage.records).toEqual([]);
    expect(await getTenantPackageOptionsApi()).toEqual([
      { id: '501', packageName: '标准版' },
    ]);

    const detail = await getTenantPackageDetailApi('501');
    expect(detail.menuIds).toEqual(['1100']);

    const preview = await previewPackageShrinkApi({
      newMenuIds: ['1100'],
      packageId: '501',
    });
    expect(preview.affectedTenantCount).toBe(1);
    expect(preview.removedMenuTitles).toEqual(['岗位管理']);

    expect(
      await createTenantPackageApi({
        menuCheckStrictly: true,
        menuIds: ['1100'],
        packageName: '基础版',
        status: 0,
      }),
    ).toBe('502');
    await updateTenantPackageApi({
      id: '501',
      menuCheckStrictly: true,
      menuIds: ['1100'],
      packageName: '标准版V2',
      status: 0,
    });
    await updateTenantPackageStatusApi('501', 1);
    await deleteTenantPackagesApi(['501', '502']);

    expect(calls.at(-2)).toMatchObject({
      data: { status: 1 },
      method: 'PUT',
      url: '/admin/system/tenant-package/501/status',
    });
    expect(calls.at(-1)).toMatchObject({
      method: 'DELETE',
      url: '/admin/system/tenant-package/501,502',
    });
  });
});
