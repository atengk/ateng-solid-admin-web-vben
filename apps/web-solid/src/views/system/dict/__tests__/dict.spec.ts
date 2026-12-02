import type {
  DictDataQuery,
  DictDataSaveRequest,
  DictDataVO,
  DictTypeQuery,
  DictTypeSaveRequest,
  DictTypeVO,
  OptionItem,
  PageResult,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { message, Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { AdminApiError } from '#/api';
import { DictSelect } from '#/components';
import { setupI18n } from '#/locales';
import { useAuthSessionStore, useTenantStore } from '#/store';
import { clearDictCache, getDictData, registerSolidIcons } from '#/utils';

import { createDictDataColumns, createDictTypeColumns } from '../dict-config';
import {
  buildDictDataSavePayload,
  buildDictTypeSavePayload,
  DICT_TYPE_PATTERN,
  isPlatformDictAccessible,
  resolveDictPreviewTag,
  syncSelectedDictType,
} from '../dict-helper';
import SysDictView from '../index.vue';

const dictViewApiMocks = vi.hoisted(() => ({
  createDictDataApi: vi.fn<(data: DictDataSaveRequest) => Promise<string>>(),
  createDictTypeApi: vi.fn<(data: DictTypeSaveRequest) => Promise<string>>(),
  deleteDictDataApi:
    vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  deleteDictTypesApi:
    vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getDictDataByTypeApi: vi.fn<(dictType: string) => Promise<DictDataVO[]>>(),
  getDictDataDetailApi: vi.fn<(id: string) => Promise<DictDataVO>>(),
  getDictDataPageApi:
    vi.fn<(params?: DictDataQuery) => Promise<PageResult<DictDataVO>>>(),
  getDictTypeDetailApi: vi.fn<(id: string) => Promise<DictTypeVO>>(),
  getDictTypePageApi:
    vi.fn<(params?: DictTypeQuery) => Promise<PageResult<DictTypeVO>>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  updateDictDataApi: vi.fn<(data: DictDataSaveRequest) => Promise<void>>(),
  updateDictDataStatusApi:
    vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
  updateDictTypeApi: vi.fn<(data: DictTypeSaveRequest) => Promise<void>>(),
  updateDictTypeStatusApi:
    vi.fn<(id: string, status: 0 | 1) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createDictDataApi: dictViewApiMocks.createDictDataApi,
    createDictTypeApi: dictViewApiMocks.createDictTypeApi,
    deleteDictDataApi: dictViewApiMocks.deleteDictDataApi,
    deleteDictTypesApi: dictViewApiMocks.deleteDictTypesApi,
    getDictDataByTypeApi: dictViewApiMocks.getDictDataByTypeApi,
    getDictDataDetailApi: dictViewApiMocks.getDictDataDetailApi,
    getDictDataPageApi: dictViewApiMocks.getDictDataPageApi,
    getDictTypeDetailApi: dictViewApiMocks.getDictTypeDetailApi,
    getDictTypePageApi: dictViewApiMocks.getDictTypePageApi,
    getEnumByNameApi: dictViewApiMocks.getEnumByNameApi,
    getEnumsBatchApi: dictViewApiMocks.getEnumsBatchApi,
    updateDictDataApi: dictViewApiMocks.updateDictDataApi,
    updateDictDataStatusApi: dictViewApiMocks.updateDictDataStatusApi,
    updateDictTypeApi: dictViewApiMocks.updateDictTypeApi,
    updateDictTypeStatusApi: dictViewApiMocks.updateDictTypeStatusApi,
  };
});

function createSampleTypes(): DictTypeVO[] {
  return [
    {
      createTime: '2026-11-30 08:00:00',
      dictName: '用户性别',
      dictType: 'sys_user_gender',
      id: '10001',
      remark: '用户性别动态业务字典',
      status: 0,
    },
    {
      createTime: '2026-11-30 08:10:00',
      dictName: '系统是否',
      dictType: 'sys_yes_no',
      id: '10002',
      remark: '系统通用是否标识',
      status: 0,
    },
  ];
}

function createGenderData(): DictDataVO[] {
  return [
    {
      createTime: '2026-11-30 08:01:00',
      cssClass: null,
      dictLabel: '男',
      dictType: 'sys_user_gender',
      dictValue: '0',
      id: '20001',
      isDefault: 0,
      sort: 1,
      status: 0,
      tagType: 'primary',
    },
    {
      createTime: '2026-11-30 08:02:00',
      cssClass: 'custom-unknown',
      dictLabel: '未知',
      dictType: 'sys_user_gender',
      dictValue: '2',
      id: '20002',
      isDefault: 1,
      sort: 3,
      status: 0,
      tagType: 'info',
    },
  ];
}

function createYesNoData(): DictDataVO[] {
  return [
    {
      createTime: '2026-11-30 08:12:00',
      dictLabel: '是',
      dictType: 'sys_yes_no',
      dictValue: 'Y',
      id: '20010',
      isDefault: 0,
      sort: 1,
      status: 0,
      tagType: 'success',
    },
  ];
}

async function mountDictPage(options: {
  activeTenantId?: string;
  permissions?: string[];
  roles?: string[];
  tenantEnabled?: boolean;
  withConsumerSelect?: boolean;
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({
    render: () =>
      options.withConsumerSelect
        ? h('div', [
            h(SysDictView),
            h(DictSelect, { dictType: 'sys_user_gender' }),
          ])
        : h(SysDictView),
  });
  await initStores(app, { namespace: `dict-view-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const sessionStore = useAuthSessionStore();
  const tenantStore = useTenantStore();

  accessStore.setAccessCodes(options.permissions ?? []);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'PlatformAdmin',
    roles: options.roles ?? [],
    userId: '1',
    username: 'superadmin',
  });

  const activeTenantId = options.activeTenantId ?? '0';
  sessionStore.setTenantEnabled(options.tenantEnabled ?? false);
  if (typeof localStorage !== 'undefined') {
    if (options.tenantEnabled && activeTenantId !== '0') {
      localStorage.setItem('solid-vben-active-tenant-id', activeTenantId);
    } else {
      localStorage.removeItem('solid-vben-active-tenant-id');
    }
  }
  tenantStore.initForUser({
    nickname: 'PlatformAdmin',
    passwordNeedsChange: false,
    permissions: options.permissions ?? [],
    roles: options.roles ?? [],
    tenantEnabled: options.tenantEnabled ?? false,
    tenantId: activeTenantId,
    tenantName: activeTenantId === '0' ? '平台默认租户' : '观察租户',
    userId: '1',
    username: 'superadmin',
  });

  app.mount(container);

  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
  };
}

function setFieldInput(root: ParentNode, testId: string, value: string): void {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Missing element [data-testid="${testId}"]`);
  }
  const input =
    host instanceof HTMLInputElement || host instanceof HTMLTextAreaElement
      ? host
      : host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          'input, textarea',
        );
  if (!input) {
    throw new Error(`Missing input/textarea inside [data-testid="${testId}"]`);
  }
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('/system/dict dual-panel management & cache invalidation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    const noopMessage = () => {};
    vi.spyOn(message, 'success').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.success>,
    );
    vi.spyOn(message, 'error').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.error>,
    );
    vi.spyOn(message, 'warning').mockImplementation(
      () => noopMessage as unknown as ReturnType<typeof message.warning>,
    );

    const statusOptions: OptionItem[] = [
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ];
    dictViewApiMocks.getEnumsBatchApi.mockResolvedValue({
      commonStatus: statusOptions,
    });
    dictViewApiMocks.getEnumByNameApi.mockResolvedValue(statusOptions);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    vi.restoreAllMocks();
  });

  it('dict-helper validates dictType pattern, resolves preview tag colors, guards observing tenants, and builds payloads', () => {
    expect(DICT_TYPE_PATTERN.test('sys_user_gender')).toBe(true);
    expect(DICT_TYPE_PATTERN.test('SysUserGender')).toBe(false);
    expect(DICT_TYPE_PATTERN.test('a')).toBe(false);

    expect(isPlatformDictAccessible(false, '0')).toBe(true);
    expect(isPlatformDictAccessible(true, '0')).toBe(true);
    expect(isPlatformDictAccessible(true, '1001')).toBe(false);

    expect(resolveDictPreviewTag('男', 'primary', 'gender-male')).toEqual({
      color: 'processing',
      cssClass: 'gender-male',
      label: '男',
    });
    expect(resolveDictPreviewTag('', '', '  ')).toEqual({
      color: 'default',
      cssClass: undefined,
      label: '预览标签效果',
    });
    expect(resolveDictPreviewTag('驳回', 'danger', '')).toEqual({
      color: 'error',
      cssClass: undefined,
      label: '驳回',
    });

    const types = createSampleTypes();
    expect(syncSelectedDictType(types, null)?.id).toBe('10001');
    expect(syncSelectedDictType(types, types[1] ?? null)?.id).toBe('10002');
    expect(syncSelectedDictType([], types[0] ?? null)).toBeNull();

    expect(
      buildDictTypeSavePayload('edit', '10001', {
        dictName: ' 用户性别 ',
        dictType: 'sys_user_gender',
        remark: '  ',
        status: 0,
      }),
    ).toEqual({
      dictName: '用户性别',
      dictType: 'sys_user_gender',
      id: '10001',
      remark: null,
      status: 0,
    });

    expect(
      buildDictDataSavePayload('create', undefined, 'sys_user_gender', {
        cssClass: ' badge-boy ',
        dictLabel: ' 男 ',
        dictValue: ' 0 ',
        isDefault: 1,
        remark: '',
        sort: 1,
        status: 0,
        tagType: 'success',
      }),
    ).toEqual({
      cssClass: 'badge-boy',
      dictLabel: '男',
      dictType: 'sys_user_gender',
      dictValue: '0',
      id: undefined,
      isDefault: 1,
      remark: null,
      sort: 1,
      status: 0,
      tagType: 'success',
    });
  });

  it('blocks dict management in observing tenant while allowing single-tenant mode', async () => {
    dictViewApiMocks.getDictTypePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createSampleTypes(),
      size: 10,
      total: 2,
    });
    dictViewApiMocks.getDictDataPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: createGenderData(),
      size: 10,
      total: 2,
    });

    const observingHarness = await mountDictPage({
      activeTenantId: '1001',
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
    });
    try {
      await vi.waitFor(() => {
        expect(
          observingHarness.container.querySelector(
            '[data-testid="dict-platform-guard"]',
          ),
        ).not.toBeNull();
      });
      expect(dictViewApiMocks.getDictTypePageApi).not.toHaveBeenCalled();
      expect(
        observingHarness.container.querySelector(
          '[data-testid="dict-type-add-btn"]',
        ),
      ).toBeNull();
    } finally {
      observingHarness.cleanup();
    }

    const singleTenantHarness = await mountDictPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: false,
    });
    try {
      await vi.waitFor(
        () => {
          expect(singleTenantHarness.container.textContent).toContain(
            '用户性别',
          );
          expect(singleTenantHarness.container.textContent).toContain('男');
        },
        { timeout: 3000 },
      );
      expect(
        singleTenantHarness.container.querySelector(
          '[data-testid="dict-platform-guard"]',
        ),
      ).toBeNull();
    } finally {
      singleTenantHarness.cleanup();
    }
  });

  it('links left dict types with right dict data, locks dictType on edit, previews tagType live, toggles isDefault, and invalidates dict cache', async () => {
    const types = createSampleTypes();
    const [firstType] = types;
    const [firstGenderItem] = createGenderData();
    if (!firstType || !firstGenderItem) {
      throw new Error('Missing sample dict fixtures');
    }
    dictViewApiMocks.getDictTypePageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: types,
      size: 10,
      total: 2,
    });
    dictViewApiMocks.getDictDataPageApi.mockImplementation(async (params) => {
      if (params?.dictType === 'sys_yes_no') {
        return {
          current: 1,
          pages: 1,
          records: createYesNoData(),
          size: 10,
          total: 1,
        };
      }
      return {
        current: 1,
        pages: 1,
        records: createGenderData(),
        size: 10,
        total: 2,
      };
    });
    dictViewApiMocks.getDictTypeDetailApi.mockResolvedValue(firstType);
    dictViewApiMocks.updateDictTypeApi.mockResolvedValue(undefined);
    dictViewApiMocks.deleteDictTypesApi.mockRejectedValueOnce(
      new AdminApiError({
        code: 102_005,
        msg: '字典类型【用户性别】下尚有 2 条字典数据，请先清空后再删除',
      }),
    );
    dictViewApiMocks.createDictDataApi.mockResolvedValue('20099');
    dictViewApiMocks.getDictDataDetailApi.mockResolvedValue(firstGenderItem);
    dictViewApiMocks.updateDictDataApi.mockResolvedValue(undefined);
    dictViewApiMocks.getDictDataByTypeApi.mockResolvedValue(createGenderData());

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountDictPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
      tenantEnabled: true,
      withConsumerSelect: true,
    });

    try {
      // 1. 初始加载自动选中左侧第一条 sys_user_gender 并加载右侧明细及默认标识
      await vi.waitFor(() => {
        expect(container.textContent).toContain('用户性别');
        expect(container.textContent).toContain('sys_user_gender');
        expect(container.textContent).toContain('默认');
      });
      expect(dictViewApiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);

      // 2. 点击左侧第二条 sys_yes_no，右侧立即切换所属类型胶囊与表格明细
      const secondSelectBtn = container.querySelector(
        '[data-testid="dict-type-select-10002"]',
      ) as HTMLButtonElement;
      secondSelectBtn.click();

      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="dict-active-type-badge"]')
            ?.textContent,
        ).toContain('sys_yes_no');
        expect(dictViewApiMocks.getDictDataPageApi).toHaveBeenLastCalledWith(
          expect.objectContaining({ dictType: 'sys_yes_no' }),
        );
      });

      // 切回 sys_user_gender 进行后续编辑与新增测试
      const firstSelectBtn = container.querySelector(
        '[data-testid="dict-type-select-10001"]',
      ) as HTMLButtonElement;
      firstSelectBtn.click();
      await vi.waitFor(() => {
        expect(
          container.querySelector('[data-testid="dict-active-type-badge"]')
            ?.textContent,
        ).toContain('sys_user_gender');
      });

      // 3. 尝试删除有子项的字典类型：102005 拦截且不影响现有类型列表
      const deleteTypeBtn = container.querySelector(
        '[data-testid="dict-type-delete-btn-10001"]',
      ) as HTMLButtonElement;
      deleteTypeBtn.click();
      await vi.waitFor(() => {
        expect(dictViewApiMocks.deleteDictTypesApi).toHaveBeenCalledWith(
          '10001',
        );
      });

      // 4. 编辑字典类型：dictType 锁定只读，修改名称后保存
      const editTypeBtn = container.querySelector(
        '[data-testid="dict-type-edit-btn-10001"]',
      ) as HTMLButtonElement;
      editTypeBtn.click();

      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector('[data-testid="dict-type-form-modal"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      const typeCodeInput = document.body.querySelector(
        '[data-testid="dict-type-form-code"]',
      ) as HTMLInputElement;
      expect(typeCodeInput.disabled).toBe(true);

      setFieldInput(document.body, 'dict-type-form-name', '用户性别v2');
      const saveTypeBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存字典类型'),
      ) as HTMLButtonElement;
      saveTypeBtn.click();

      await vi.waitFor(() => {
        expect(dictViewApiMocks.updateDictTypeApi).toHaveBeenCalledWith(
          expect.objectContaining({
            dictName: '用户性别v2',
            dictType: 'sys_user_gender',
            id: '10001',
          }),
          { silentError: true },
        );
      });

      // 5. 新增字典数据：实时预览 tagType、空 sort 中文提示、isDefault 开关与缓存即时刷新
      dictViewApiMocks.getDictDataByTypeApi.mockResolvedValue([
        ...createGenderData(),
        {
          dictLabel: '保密',
          dictType: 'sys_user_gender',
          dictValue: '3',
          id: '20099',
          isDefault: 1,
          sort: 4,
          status: 0,
          tagType: 'warning',
        },
      ]);
      const callsBeforeDataCreate =
        dictViewApiMocks.getDictDataByTypeApi.mock.calls.length;

      const addDataBtn = container.querySelector(
        '[data-testid="dict-data-add-btn"]',
      ) as HTMLButtonElement;
      addDataBtn.click();

      await vi.waitFor(
        () => {
          expect(
            document.body.querySelector('[data-testid="dict-data-form-modal"]'),
          ).not.toBeNull();
        },
        { timeout: 3000 },
      );

      setFieldInput(document.body, 'dict-data-form-label', '保密');
      setFieldInput(document.body, 'dict-data-form-value', '3');

      const warningRadio = document.body.querySelector(
        '[data-testid="dict-data-tag-warning"]',
      ) as HTMLElement;
      (warningRadio.querySelector('input') ?? warningRadio).click();
      await nextTick();

      const previewBox = document.body.querySelector(
        '[data-testid="dict-data-preview"]',
      );
      expect(previewBox?.textContent).toContain('保密');
      expect(previewBox?.querySelector('.ant-tag-warning')).not.toBeNull();

      // 校验 InputNumber 清空为 null 的中文提示，不透出 Zod 英文校验文本
      setFieldInput(document.body, 'dict-data-form-sort', '');
      const saveDataBtn = [...document.body.querySelectorAll('button')].find(
        (b) => b.textContent?.includes('保存字典数据'),
      ) as HTMLButtonElement;
      saveDataBtn.click();

      await vi.waitFor(
        () => {
          expect(document.body.textContent).toContain(
            '显示排序须为 0~9999 之间的整数',
          );
          expect(document.body.textContent).not.toContain('expected number');
        },
        { timeout: 3000 },
      );
      expect(dictViewApiMocks.createDictDataApi).not.toHaveBeenCalled();

      // 恢复有效排序并开启默认选项（互斥）
      setFieldInput(document.body, 'dict-data-form-sort', '4');
      const defaultSwitch = document.body.querySelector(
        '[data-testid="dict-data-form-default"]',
      ) as HTMLElement;
      defaultSwitch.click();
      await nextTick();

      saveDataBtn.click();

      await vi.waitFor(
        () => {
          expect(dictViewApiMocks.createDictDataApi).toHaveBeenCalledWith(
            expect.objectContaining({
              dictLabel: '保密',
              dictType: 'sys_user_gender',
              dictValue: '3',
              isDefault: 1,
              sort: 4,
              tagType: 'warning',
            }),
            { silentError: true },
          );
        },
        { timeout: 3000 },
      );

      // 保存成功后缓存已清除并自动驱使同页消费端重新拉取最新字典数据
      await vi.waitFor(() => {
        expect(
          dictViewApiMocks.getDictDataByTypeApi.mock.calls.length,
        ).toBeGreaterThan(callsBeforeDataCreate);
      });

      const refreshed = await getDictData('sys_user_gender');
      expect(refreshed.some((item) => item.dictLabel === '保密')).toBe(true);

      // 6. 点击刷新缓存按钮主动清空并提示成功
      const refreshCacheBtn = container.querySelector(
        '[data-testid="dict-refresh-cache-btn"]',
      ) as HTMLButtonElement;
      refreshCacheBtn.click();
      await vi.waitFor(() => {
        expect(message.success).toHaveBeenCalledWith(
          expect.stringContaining('sys_user_gender'),
        );
      });

      // 操作列宽度与 showOverflow 配置防止删除按钮截断或双层 Tooltip 重叠
      const typeActionsCol = createDictTypeColumns(true).find(
        (col) => col.field === 'actions',
      );
      const dataActionsCol = createDictDataColumns(true).find(
        (col) => col.field === 'actions',
      );
      expect(typeActionsCol?.showOverflow).toBe(false);
      expect(Number(typeActionsCol?.width)).toBeGreaterThanOrEqual(152);
      expect(dataActionsCol?.showOverflow).toBe(false);
      expect(Number(dataActionsCol?.width)).toBeGreaterThanOrEqual(152);
    } finally {
      cleanup();
    }
  }, 15_000);
});
