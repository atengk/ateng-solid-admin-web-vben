import type {
  ConfigQuery,
  ConfigSaveRequest,
  ConfigVO,
  OptionItem,
  PageResult,
} from '#/api';

import { createApp, h, nextTick } from 'vue';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { INIT_PASSWORD_CONFIG_KEY } from '#/api';
import { setupI18n } from '#/locales';
import {
  clearDictCache,
  PASSWORD_POLICY_SHORT_MESSAGE,
  registerSolidIcons,
} from '#/utils';

import SysConfigView from '../index.vue';

const configApiMocks = vi.hoisted(() => ({
  createConfigApi: vi.fn<(data: ConfigSaveRequest) => Promise<string>>(),
  deleteConfigsApi: vi.fn<(ids: readonly string[] | string) => Promise<void>>(),
  getConfigDetailApi: vi.fn<(id: string) => Promise<ConfigVO>>(),
  getConfigPageApi:
    vi.fn<(params?: ConfigQuery) => Promise<PageResult<ConfigVO>>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
  updateConfigApi: vi.fn<(data: ConfigSaveRequest) => Promise<void>>(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    createConfigApi: configApiMocks.createConfigApi,
    deleteConfigsApi: configApiMocks.deleteConfigsApi,
    getConfigDetailApi: configApiMocks.getConfigDetailApi,
    getConfigPageApi: configApiMocks.getConfigPageApi,
    getEnumByNameApi: configApiMocks.getEnumByNameApi,
    getEnumsBatchApi: configApiMocks.getEnumsBatchApi,
    updateConfigApi: configApiMocks.updateConfigApi,
  };
});

function createSampleConfig(overrides: Partial<ConfigVO> = {}): ConfigVO {
  return {
    configKey: INIT_PASSWORD_CONFIG_KEY,
    configName: '用户管理-初始默认密码',
    configType: 'Y',
    configValue: 'Solid@2026',
    createTime: '2026-11-29 10:00:00',
    id: '8001001',
    remark: '系统内置初始口令',
    ...overrides,
  };
}

async function mountConfigPage(options: {
  permissions?: string[];
  roles?: string[];
}) {
  registerSolidIcons();
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp({ render: () => h(SysConfigView) });
  await initStores(app, { namespace: `config-test-${Date.now()}` });
  await setupI18n(app);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  const userStore = useUserStore();
  accessStore.setAccessCodes(options.permissions ?? []);
  userStore.setUserInfo({
    avatar: '',
    homePath: '/dashboard',
    realName: 'Tester',
    roles: options.roles ?? [],
    userId: '1',
    username: 'tester',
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

function getFieldControl(
  root: ParentNode,
  testId: string,
): HTMLInputElement | HTMLTextAreaElement {
  const host = root.querySelector(`[data-testid="${testId}"]`);
  if (!host) {
    throw new Error(`Missing element [data-testid="${testId}"]`);
  }
  const control =
    host instanceof HTMLInputElement || host instanceof HTMLTextAreaElement
      ? host
      : host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          'input, textarea',
        );
  if (!control) {
    throw new Error(`Missing input/textarea inside [data-testid="${testId}"]`);
  }
  return control;
}

function setFieldValue(root: ParentNode, testId: string, value: string): void {
  const control = getFieldControl(root, testId);
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('/system/config CRUD view', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    const configTypeOptions: OptionItem[] = [
      { code: 'Y', label: '系统内置' },
      { code: 'N', label: '业务自建' },
    ];
    configApiMocks.getEnumByNameApi.mockResolvedValue(configTypeOptions);
    configApiMocks.getEnumsBatchApi.mockResolvedValue({
      configType: configTypeOptions,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('protects built-in configs from deletion/checkbox selection and enforces permission controls', async () => {
    const builtinRow = createSampleConfig();
    const customRow = createSampleConfig({
      configKey: 'portal.welcome.title',
      configName: '门户欢迎标题',
      configType: 'N',
      configValue: 'Welcome',
      id: '8001002',
    });

    configApiMocks.getConfigPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: [builtinRow, customRow],
      size: 10,
      total: 2,
    });
    configApiMocks.deleteConfigsApi.mockResolvedValue(undefined);

    vi.spyOn(Modal, 'confirm').mockImplementation((cfg: any) => {
      void cfg?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    const { cleanup, container } = await mountConfigPage({
      permissions: ['*:*:*'],
      roles: ['super_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('用户管理-初始默认密码');
        expect(container.textContent).toContain('门户欢迎标题');
      });

      // 内置参数删除按钮禁用，点击不会触发 deleteConfigsApi
      const builtinDeleteBtn = container.querySelector(
        '[data-testid="config-delete-btn-8001001"]',
      ) as HTMLButtonElement | null;
      expect(builtinDeleteBtn).not.toBeNull();
      expect(builtinDeleteBtn?.disabled).toBe(true);
      builtinDeleteBtn?.click();
      await nextTick();
      expect(configApiMocks.deleteConfigsApi).not.toHaveBeenCalled();

      // 业务自建参数可以正常触发单删
      const customDeleteBtn = container.querySelector(
        '[data-testid="config-delete-btn-8001002"]',
      ) as HTMLButtonElement | null;
      expect(customDeleteBtn).not.toBeNull();
      expect(customDeleteBtn?.disabled).toBe(false);
      customDeleteBtn?.click();

      await vi.waitFor(() => {
        expect(configApiMocks.deleteConfigsApi).toHaveBeenCalledWith('8001002');
      });

      // 全选仅选中非内置项（N），批量删除不会提交内置项 8001001
      const headerCheckbox = container.querySelector(
        '.vxe-table--header-wrapper .vxe-cell--checkbox',
      ) as HTMLElement | null;
      expect(headerCheckbox).not.toBeNull();
      headerCheckbox?.click();
      await nextTick();
      const batchDeleteBtn = container.querySelector(
        '[data-testid="config-batch-delete-btn"]',
      ) as HTMLButtonElement | null;
      expect(batchDeleteBtn).not.toBeNull();
      expect(batchDeleteBtn?.disabled).toBe(false);
      batchDeleteBtn?.click();
      await vi.waitFor(() => {
        expect(configApiMocks.deleteConfigsApi).toHaveBeenLastCalledWith([
          '8001002',
        ]);
      });
    } finally {
      cleanup();
    }
  });

  it('locks built-in configKey on edit, enforces strong password policy on sys.user.initPassword, and defaults new configs to N', async () => {
    const initPasswordRow = createSampleConfig();
    configApiMocks.getConfigPageApi.mockResolvedValue({
      current: 1,
      pages: 1,
      records: [initPasswordRow],
      size: 10,
      total: 1,
    });
    configApiMocks.getConfigDetailApi.mockResolvedValue(initPasswordRow);
    configApiMocks.updateConfigApi.mockResolvedValue(undefined);
    configApiMocks.createConfigApi.mockResolvedValue('8001099');

    const { cleanup, container } = await mountConfigPage({
      permissions: [
        'system:config:list',
        'system:config:create',
        'system:config:update',
      ],
      roles: ['tenant_admin'],
    });

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('sys.user.initPassword');
      });

      // 1. 编辑系统内置参数：configKey 锁定只读且展示强口令实时清单
      const editBtn = container.querySelector(
        '[data-testid="config-edit-btn-8001001"]',
      ) as HTMLButtonElement;
      editBtn.click();

      await vi.waitFor(() => {
        expect(configApiMocks.getConfigDetailApi).toHaveBeenCalledWith(
          '8001001',
        );
        const policyEl = document.body.querySelector(
          '[data-testid="config-password-policy"]',
        );
        expect(policyEl).not.toBeNull();
        // 强口令实时清单须位于参数键值字段内部（备注框之前），而非整个表单底部之外
        const formEl = document.body.querySelector(
          '[data-testid="config-form-modal"] form',
        );
        const remarkEl = document.body.querySelector(
          '[data-testid="config-form-remark"]',
        );
        expect(formEl?.contains(policyEl as Node)).toBe(true);
        expect(
          Boolean(
            policyEl &&
            remarkEl &&
            policyEl.compareDocumentPosition(remarkEl) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        ).toBe(true);
      });

      const keyControl = getFieldControl(document.body, 'config-form-key');
      expect(keyControl.disabled).toBe(true);
      expect(document.body.textContent).toContain(
        '系统内置核心参数（Y）受保护，禁止修改参数键名或降级',
      );

      // 输入弱口令或含前导空格的口令均被拦截
      setFieldValue(document.body, 'config-form-value', 'weak');
      const saveEditBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存参数'),
      );
      saveEditBtn?.click();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain(
          PASSWORD_POLICY_SHORT_MESSAGE,
        );
      });
      expect(configApiMocks.updateConfigApi).not.toHaveBeenCalled();

      setFieldValue(document.body, 'config-form-value', ' Solid@2026');
      saveEditBtn?.click();
      await nextTick();
      expect(configApiMocks.updateConfigApi).not.toHaveBeenCalled();

      // 输入合法强口令后保存：保留内置类型 Y 与原键名
      setFieldValue(document.body, 'config-form-value', 'Ateng#2026!');
      saveEditBtn?.click();

      await vi.waitFor(() => {
        expect(configApiMocks.updateConfigApi).toHaveBeenCalledWith(
          {
            configKey: INIT_PASSWORD_CONFIG_KEY,
            configName: '用户管理-初始默认密码',
            configType: 'Y',
            configValue: 'Ateng#2026!',
            id: '8001001',
            remark: '系统内置初始口令',
          },
          { silentError: true },
        );
      });

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="config-form-modal"]'),
        ).toBeNull();
      });

      // 2. 新增业务自建参数：默认且固定为 configType = 'N'
      const addBtn = container.querySelector(
        '[data-testid="config-add-btn"]',
      ) as HTMLButtonElement;
      addBtn.click();

      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="config-form-modal"]'),
        ).not.toBeNull();
      });

      expect(getFieldControl(document.body, 'config-form-key').disabled).toBe(
        false,
      );
      expect(
        document.body.querySelector('[data-testid="config-form-type"]')
          ?.textContent,
      ).toContain('业务自建');

      setFieldValue(document.body, 'config-form-name', '站点底部版权');
      setFieldValue(document.body, 'config-form-key', 'portal.footer.text');
      setFieldValue(document.body, 'config-form-value', 'Copyright 2026');

      const saveCreateBtn = [...document.body.querySelectorAll('button')].find(
        (btn) => btn.textContent?.includes('保存参数'),
      );
      saveCreateBtn?.click();

      await vi.waitFor(() => {
        expect(configApiMocks.createConfigApi).toHaveBeenCalledWith(
          {
            configKey: 'portal.footer.text',
            configName: '站点底部版权',
            configType: 'N',
            configValue: 'Copyright 2026',
            id: undefined,
            remark: null,
          },
          { silentError: true },
        );
      });
    } finally {
      cleanup();
    }
  });
});
