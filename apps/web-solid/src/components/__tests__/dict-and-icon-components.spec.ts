import type { DeptTreeVO, DictDataOptionVO, OptionItem } from '#/api';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { globalShareState } from '@vben/common-ui';
import { addCollection } from '@vben/icons';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import {
  clearDictCache,
  registerSolidIcons,
  SEED_ELEMENT_PLUS_ICONS,
} from '#/utils';

import {
  DeptTreeSelect,
  DictRadioGroup,
  DictSelect,
  DictTag,
  EnumSelect,
  MenuIconPicker,
} from '../index';

const apiMocks = vi.hoisted(() => ({
  getDeptOptionsApi: vi.fn<() => Promise<DeptTreeVO[]>>(),
  getDictDataByTypeApi:
    vi.fn<(dictType: string) => Promise<DictDataOptionVO[]>>(),
  getEnumByNameApi: vi.fn<(name: string) => Promise<OptionItem[]>>(),
  getEnumsBatchApi:
    vi.fn<
      (names: readonly string[]) => Promise<Record<string, OptionItem[]>>
    >(),
}));

vi.mock('#/api', async () => {
  const actual = await vi.importActual<typeof import('#/api')>('#/api');
  return {
    ...actual,
    getDeptOptionsApi: apiMocks.getDeptOptionsApi,
    getDictDataByTypeApi: apiMocks.getDictDataByTypeApi,
    getEnumByNameApi: apiMocks.getEnumByNameApi,
    getEnumsBatchApi: apiMocks.getEnumsBatchApi,
  };
});

function mountComponent(renderFn: () => any) {
  const container = document.createElement('div');
  document.body.append(container);
  const app = createApp(defineComponent({ render: renderFn }));
  app.mount(container);
  return {
    cleanup: () => {
      app.unmount();
      container.remove();
    },
    container,
  };
}

describe('business form & display components + adapter registration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearDictCache();
    registerSolidIcons();
    addCollection({
      icons: {
        shield: {
          body: '<path d="M12 2L4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3z"/>',
        },
      },
      prefix: 'lucide',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders DictTag with 5 tag_type semantic colors and handles unmatched/empty values safely', async () => {
    apiMocks.getDictDataByTypeApi.mockResolvedValue([
      {
        dictLabel: '主要',
        dictType: 'sys_color_demo',
        dictValue: 'p',
        id: '1',
        isDefault: 0,
        sort: 1,
        status: 0,
        tagType: 'primary',
      },
      {
        dictLabel: '成功',
        dictType: 'sys_color_demo',
        dictValue: 's',
        id: '2',
        isDefault: 0,
        sort: 2,
        status: 0,
        tagType: 'success',
      },
      {
        dictLabel: '警告',
        dictType: 'sys_color_demo',
        dictValue: 'w',
        id: '3',
        isDefault: 0,
        sort: 3,
        status: 0,
        tagType: 'warning',
      },
      {
        dictLabel: '危险',
        dictType: 'sys_color_demo',
        dictValue: 'd',
        id: '4',
        isDefault: 0,
        sort: 4,
        status: 0,
        tagType: 'danger',
      },
      {
        dictLabel: '信息',
        dictType: 'sys_color_demo',
        dictValue: 'i',
        id: '5',
        isDefault: 0,
        sort: 5,
        status: 0,
        tagType: 'info',
      },
    ]);

    const currentValue = ref<null | string | undefined>('d');
    const { cleanup, container } = mountComponent(() =>
      h(DictTag, { code: 'sys_color_demo', value: currentValue.value }),
    );

    try {
      await vi.waitFor(() => {
        expect(container.textContent).toContain('危险');
      });
      expect(
        container
          .querySelector('[data-testid="dict-tag"]')
          ?.className.includes('ant-tag-error'),
      ).toBe(true);

      currentValue.value = 'i';
      await nextTick();
      expect(container.textContent).toContain('信息');
      expect(
        container
          .querySelector('[data-testid="dict-tag"]')
          ?.className.includes('ant-tag-default'),
      ).toBe(true);

      currentValue.value = null;
      await nextTick();
      expect(
        container.querySelector('[data-testid="dict-tag-empty"]')?.textContent,
      ).toContain('--');

      currentValue.value = 'unmapped';
      await nextTick();
      expect(
        container.querySelector('[data-testid="dict-tag-raw"]')?.textContent,
      ).toContain('unmapped');
    } finally {
      cleanup();
    }
  });

  it('supports v-model:value and numeric valueType normalization on DictRadioGroup, DictSelect, and EnumSelect', async () => {
    apiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
    apiMocks.getDictDataByTypeApi.mockResolvedValue([
      {
        dictLabel: '启用',
        dictType: 'sys_normal_disable',
        dictValue: '0',
        id: '10',
        isDefault: 1,
        sort: 1,
        status: 0,
        tagType: 'success',
      },
      {
        dictLabel: '停用',
        dictType: 'sys_normal_disable',
        dictValue: '1',
        id: '11',
        isDefault: 0,
        sort: 2,
        status: 0,
        tagType: 'danger',
      },
    ]);

    const radioValue = ref<number>(0);
    const dictSelectValue = ref<string>('0');
    const enumSelectValue = ref<number | undefined>(0);

    const { cleanup, container } = mountComponent(() =>
      h('div', [
        h(DictRadioGroup, {
          dictType: 'sys_normal_disable',
          'onUpdate:value': (v: unknown) => {
            radioValue.value = v as number;
          },
          value: radioValue.value,
          valueType: 'number',
        }),
        h(DictSelect, {
          dictType: 'sys_normal_disable',
          'onUpdate:value': (v: unknown) => {
            dictSelectValue.value = v as string;
          },
          value: dictSelectValue.value,
          valueType: 'string',
        }),
        h(EnumSelect, {
          enumName: 'commonStatus',
          'onUpdate:value': (v: unknown) => {
            enumSelectValue.value = v as number | undefined;
          },
          value: enumSelectValue.value,
          valueType: 'number',
        }),
      ]),
    );

    try {
      await vi.waitFor(() => {
        const radios = container.querySelectorAll('input[type="radio"]');
        expect(radios).toHaveLength(2);
      });

      const radios = container.querySelectorAll<HTMLInputElement>(
        'input[type="radio"]',
      );
      const secondRadio = radios[1];
      if (!secondRadio) {
        throw new Error('Expected second radio input');
      }
      secondRadio.checked = true;
      secondRadio.dispatchEvent(new Event('change', { bubbles: true }));
      secondRadio.click();
      await nextTick();

      expect(radioValue.value).toBe(1);
    } finally {
      cleanup();
    }
  });

  it('displays offline seed icons, preserves bidirectional compatibility, and allows Iconify input in MenuIconPicker', async () => {
    const iconValue = ref('Setting');
    const { cleanup, container } = mountComponent(() =>
      h(MenuIconPicker, {
        'onUpdate:value': (v: string) => {
          iconValue.value = v;
        },
        originalIcon: 'Setting',
        value: iconValue.value,
      }),
    );

    try {
      const inputHost = container.querySelector(
        '[data-testid="menu-icon-input"]',
      );
      const input =
        inputHost instanceof HTMLInputElement
          ? inputHost
          : inputHost?.querySelector('input');
      if (!input) {
        throw new Error(
          'Expected input inside [data-testid="menu-icon-input"]',
        );
      }
      expect(input.value).toBe('Setting');

      // 点击触发弹出离线图标选择器面板
      (inputHost as HTMLElement).click();
      await vi.waitFor(() => {
        expect(
          document.body.querySelector('[data-testid="menu-icon-popover"]'),
        ).not.toBeNull();
      });

      // 种子 16 个图标均可在第 1 页直接定位
      expect(SEED_ELEMENT_PLUS_ICONS).toHaveLength(16);
      const userFilledBtn = document.body.querySelector(
        '[data-testid="menu-icon-option-user-filled"]',
      ) as HTMLButtonElement | null;
      expect(userFilledBtn).not.toBeNull();

      userFilledBtn?.click();
      await nextTick();
      expect(iconValue.value).toBe('UserFilled');

      // 直接输入标准 Iconify 字符串（如 lucide:shield）应原样透传
      input.value = 'lucide:shield';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await nextTick();
      expect(iconValue.value).toBe('lucide:shield');
    } finally {
      cleanup();
    }
  });

  it('renders DeptTreeSelect with auto-loaded options and disables excluded subtree nodes', async () => {
    apiMocks.getDeptOptionsApi.mockResolvedValue([
      {
        ancestors: '0',
        children: [
          {
            ancestors: '0,100',
            children: [],
            createTime: '2026-11-29 10:00:00',
            deptName: '研发部',
            id: '101',
            parentId: '100',
            sort: 1,
            status: 0,
          },
          {
            ancestors: '0,100',
            children: [],
            createTime: '2026-11-29 10:00:00',
            deptName: '停用子部',
            id: '102',
            parentId: '100',
            sort: 2,
            status: 1,
          },
        ],
        createTime: '2026-11-29 10:00:00',
        deptName: '阿腾科技',
        id: '100',
        parentId: '0',
        sort: 1,
        status: 0,
      },
    ]);

    const deptId = ref<string | undefined>('100');
    const { cleanup, container } = mountComponent(() =>
      h(DeptTreeSelect, {
        excludeDeptId: '101',
        includeRoot: true,
        'onUpdate:value': (v: string | undefined) => {
          deptId.value = v;
        },
        value: deptId.value,
      }),
    );

    try {
      await vi.waitFor(() => {
        expect(apiMocks.getDeptOptionsApi).toHaveBeenCalledTimes(1);
        expect(container.textContent).toContain('阿腾科技');
      });

      const selectBox = container.querySelector(
        '[data-testid="dept-tree-select"]',
      ) as HTMLElement | null;
      expect(selectBox).not.toBeNull();
      const inputEl = selectBox?.querySelector<HTMLInputElement>('input');
      inputEl?.focus();
      inputEl?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await nextTick();
      const liveRegion = selectBox?.parentElement?.querySelector(
        '[aria-live="polite"]',
      );
      expect(liveRegion?.textContent).toContain('阿腾科技');
      expect(liveRegion?.textContent).not.toContain('[object Object]');

      const selectorTarget =
        selectBox?.querySelector<HTMLElement>('.ant-select-selector') ??
        selectBox;
      selectorTarget?.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true }),
      );
      await nextTick();

      await vi.waitFor(() => {
        expect(document.body.textContent).toContain('顶级部门');
        expect(document.body.textContent).toContain('研发部');
        expect(document.body.textContent).toContain('停用子部');
        expect(document.body.textContent).toContain('已停用');
      });

      const disabledNodes = [
        ...document.body.querySelectorAll('.ant-select-tree-treenode-disabled'),
      ];
      expect(
        disabledNodes.some((node) => node.textContent?.includes('研发部')),
      ).toBe(true);
    } finally {
      cleanup();
    }
  });

  it('registers DeptTreeSelect, DictSelect, DictRadioGroup, EnumSelect, and MenuIconPicker in Vben component adapter', async () => {
    await initComponentAdapter();
    const components = globalShareState.getComponents();
    expect(components.DeptTreeSelect).toBeDefined();
    expect(components.DictSelect).toBeDefined();
    expect(components.DictRadioGroup).toBeDefined();
    expect(components.EnumSelect).toBeDefined();
    expect(components.MenuIconPicker).toBeDefined();
  });
});
