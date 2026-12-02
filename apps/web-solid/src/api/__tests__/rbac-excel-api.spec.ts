import type { AxiosAdapter, AxiosResponse } from '@vben/request';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createRoleApi,
  createUserApi,
  deleteRolesApi,
  deleteUsersApi,
  downloadImportFeedbackApi,
  downloadUserImportTemplateApi,
  exportUsersApi,
  getRoleDetailApi,
  getRoleGrantableMenuTreeApi,
  getRoleOptionsApi,
  getRolePageApi,
  getUserDetailApi,
  getUserOptionsApi,
  getUserPageApi,
  importUsersApi,
  parseContentDispositionFilename,
  registerRequestHandlers,
  requestClient,
  resetRequestRuntimeState,
  resetUserPasswordApi,
  saveBlobDownload,
  updateRoleApi,
  updateRoleDataScopeApi,
  updateRoleStatusApi,
  updateUserApi,
  updateUserStatusApi,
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

describe('rbac & excel api contracts', () => {
  const originalAdapter = requestClient.instance.defaults.adapter;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRequestRuntimeState();
    registerRequestHandlers({
      getAccessToken: () => 'rbac-token-001',
      getActiveTenantId: () => '3001',
      getLocale: () => 'zh-CN',
    });
  });

  afterEach(() => {
    requestClient.instance.defaults.adapter = originalAdapter;
    resetRequestRuntimeState();
    vi.restoreAllMocks();
  });

  it('parses RFC 5987 and quoted Content-Disposition filenames safely', () => {
    expect(
      parseContentDispositionFilename(
        "attachment; filename*=UTF-8''%E7%94%A8%E6%88%B7%E5%AF%BC%E5%85%A5%E6%89%B9%E6%B3%A8.xlsx",
      ),
    ).toBe('用户导入批注.xlsx');

    expect(
      parseContentDispositionFilename('attachment; filename="users_2026.xlsx"'),
    ).toBe('users_2026.xlsx');

    expect(
      parseContentDispositionFilename(
        String.raw`attachment; filename=../evil\path.xlsx`,
      ),
    ).toBe('path.xlsx');

    expect(parseContentDispositionFilename(undefined)).toBeUndefined();
  });

  it('calls role endpoints and normalizes empty lists and menu tree children', async () => {
    const calls: Array<{ data?: unknown; method?: string; url?: string }> = [];
    const adapter: AxiosAdapter = async (config) => {
      calls.push({
        data: config.data,
        method: config.method?.toUpperCase(),
        url: config.url,
      });

      if (config.url === '/admin/system/role/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: { current: 1, pages: 0, records: null, size: 10, total: 0 },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/role/options') {
        return buildResponse(
          200,
          { code: 200, data: null, msg: 'ok' },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/role/menu-tree') {
        return buildResponse(
          200,
          {
            code: 200,
            data: [
              {
                id: '100',
                menuType: 'M',
                parentId: '0',
                sort: 1,
                title: '系统',
              },
            ],
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/role/901') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              builtinSuperAdmin: false,
              createTime: '2026-11-30 09:00:00',
              dataScope: 2,
              deptCheckStrictly: false,
              deptIds: null,
              id: '901',
              menuCheckStrictly: true,
              menuIds: null,
              roleKey: 'ops',
              roleName: '运维',
              sort: 1,
              status: 0,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/role' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          { code: 200, data: '902', msg: 'ok' },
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

    const page = await getRolePageApi({ current: 1, size: 10 });
    expect(page.records).toEqual([]);

    expect(await getRoleOptionsApi()).toEqual([]);

    const menuTree = await getRoleGrantableMenuTreeApi();
    expect(menuTree).toHaveLength(1);
    expect(menuTree[0]?.children).toEqual([]);

    const detail = await getRoleDetailApi('901');
    expect(detail.menuIds).toEqual([]);
    expect(detail.deptIds).toEqual([]);

    const newId = await createRoleApi({
      menuIds: ['100'],
      roleKey: 'ops',
      roleName: '运维',
      sort: 1,
    });
    expect(newId).toBe('902');

    await updateRoleApi({
      id: '901',
      roleKey: 'ops',
      roleName: '运维2',
      sort: 2,
    });
    await updateRoleStatusApi('901', 1);
    await updateRoleDataScopeApi('901', {
      dataScope: 2,
      deptCheckStrictly: false,
      deptIds: ['101'],
    });
    await deleteRolesApi(['901', '902']);

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'GET /admin/system/role/page',
      'GET /admin/system/role/options',
      'GET /admin/system/role/menu-tree',
      'GET /admin/system/role/901',
      'POST /admin/system/role',
      'PUT /admin/system/role',
      'PUT /admin/system/role/901/status',
      'PUT /admin/system/role/901/data-scope',
      'DELETE /admin/system/role/901,902',
    ]);
  });

  it('calls user CRUD endpoints, enforces 120_000 timeout on importUsersApi, and preserves auth headers & filename on Excel endpoints', async () => {
    const capturedConfigs: Array<Record<string, any>> = [];
    const excelBlob = new Blob(['xlsx-binary'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const adapter: AxiosAdapter = async (config) => {
      capturedConfigs.push({
        data: config.data,
        headers: Object.assign({}, config.headers as Record<string, unknown>),
        method: config.method?.toUpperCase(),
        timeout: config.timeout,
        url: config.url,
      });

      if (config.url === '/admin/system/user/import') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              errors: null,
              failCount: 1,
              feedbackToken: 'fb-token-99',
              successCount: 0,
              totalCount: 2,
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (config.url?.startsWith('/admin/system/user/import/feedback/')) {
        return buildResponse(
          200,
          excelBlob,
          {
            'content-disposition':
              "attachment; filename*=UTF-8''%E5%AF%BC%E5%85%A5%E9%94%99%E8%AF%AF%E6%89%B9%E6%B3%A8.xlsx",
            'content-type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          config,
        );
      }
      if (config.url === '/admin/system/user/import/template') {
        return buildResponse(
          200,
          excelBlob,
          {
            'content-disposition': 'attachment; filename="user_template.xlsx"',
            'content-type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          config,
        );
      }
      if (config.url === '/admin/system/user/export') {
        return buildResponse(
          200,
          excelBlob,
          {
            'content-disposition': 'attachment; filename="users_export.xlsx"',
            'content-type':
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
          config,
        );
      }
      if (config.url === '/admin/system/user/201') {
        return buildResponse(
          200,
          {
            code: 200,
            data: {
              builtinSuperAdmin: false,
              createTime: '2026-11-30 09:00:00',
              id: '201',
              nickname: '张三',
              postIds: null,
              roleIds: null,
              status: 0,
              tenantId: '3001',
              username: 'zhangsan',
            },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      if (
        config.url === '/admin/system/user' &&
        config.method?.toUpperCase() === 'POST'
      ) {
        return buildResponse(
          200,
          { code: 200, data: '202', msg: 'ok' },
          undefined,
          config,
        );
      }
      if (config.url === '/admin/system/user/page') {
        return buildResponse(
          200,
          {
            code: 200,
            data: { current: 1, pages: 0, records: [], size: 10, total: 0 },
            msg: 'ok',
          },
          undefined,
          config,
        );
      }
      return buildResponse(
        200,
        { code: 200, data: [], msg: 'ok' },
        undefined,
        config,
      );
    };
    requestClient.instance.defaults.adapter = adapter;

    const emptyUserPage = await getUserPageApi({ current: 1, size: 10 });
    expect(emptyUserPage.records).toEqual([]);
    expect(await getUserOptionsApi('zhang')).toEqual([]);

    const detail = await getUserDetailApi('201');
    expect(detail.roleIds).toEqual([]);
    expect(detail.postIds).toEqual([]);

    expect(await createUserApi({ nickname: '李四', username: 'lisi' })).toBe(
      '202',
    );
    await updateUserApi({ id: '201', nickname: '张三丰' });
    await updateUserStatusApi('201', 1);
    await resetUserPasswordApi('201', { password: 'Password!1' });
    await deleteUsersApi(['201', '202']);

    const file = new File(['xlsx'], 'users.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const importResult = await importUsersApi(file);
    expect(importResult.errors).toEqual([]);
    expect(importResult.feedbackToken).toBe('fb-token-99');

    const importCall = capturedConfigs.find(
      (c) => c.url === '/admin/system/user/import',
    );
    expect(importCall?.timeout).toBe(120_000);
    expect(importCall?.headers['satoken-admin']).toBe('rbac-token-001');
    expect(importCall?.headers['X-Tenant-Id']).toBe('3001');
    expect(importCall?.data).toBeInstanceOf(FormData);

    const templateRes = await downloadUserImportTemplateApi();
    expect(templateRes.filename).toBe('user_template.xlsx');
    expect(templateRes.blob).toBe(excelBlob);

    const feedbackRes = await downloadImportFeedbackApi('fb-token-99');
    expect(feedbackRes.filename).toBe('导入错误批注.xlsx');
    expect(feedbackRes.blob).toBe(excelBlob);

    const feedbackCall = capturedConfigs.find(
      (c) => c.url === '/admin/system/user/import/feedback/fb-token-99',
    );
    expect(feedbackCall?.headers['satoken-admin']).toBe('rbac-token-001');
    expect(feedbackCall?.headers['X-Tenant-Id']).toBe('3001');

    const exportRes = await exportUsersApi({ deptId: '100' });
    expect(exportRes.filename).toBe('users_export.xlsx');
    expect(exportRes.blob).toBe(excelBlob);

    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:mock-url');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const savedName = saveBlobDownload(feedbackRes, 'fallback.xlsx');
    expect(savedName).toBe('导入错误批注.xlsx');
    expect(createObjectUrlSpy).toHaveBeenCalledWith(excelBlob);
  });

  it('rejects Excel download when server responds with JSON business error Blob', async () => {
    const adapter: AxiosAdapter = async (config) => {
      const errorBlob = new Blob(
        [
          JSON.stringify({
            code: 100_404,
            data: null,
            msg: '批注文件已过期或无权访问',
            traceId: 'tr-fb-404',
          }),
        ],
        { type: 'application/json' },
      );
      return buildResponse(
        200,
        errorBlob,
        { 'content-type': 'application/json;charset=utf-8' },
        config,
      );
    };
    requestClient.instance.defaults.adapter = adapter;

    await expect(
      downloadImportFeedbackApi('expired-token'),
    ).rejects.toMatchObject({
      code: 100_404,
      msg: '批注文件已过期或无权访问',
      name: 'AdminApiError',
    });
  });
});
