import type { DictDataOptionVO, OptionItem } from '#/api';

import { defineComponent, effectScope, nextTick, ref } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as dictUtils from '../dict';
import { useDict, useEnum } from '../use-dict';

const apiMocks = vi.hoisted(() => ({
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
    getDictDataByTypeApi: apiMocks.getDictDataByTypeApi,
    getEnumByNameApi: apiMocks.getEnumByNameApi,
    getEnumsBatchApi: apiMocks.getEnumsBatchApi,
  };
});

function createDeferred<T>() {
  let resolveFn: (value: T) => void = () => undefined;
  let rejectFn: (reason?: unknown) => void = () => undefined;
  const promise = new Promise<T>((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  return { promise, reject: rejectFn, resolve: resolveFn };
}

describe('dict & enum cache utils', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dictUtils.clearDictCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps 5 backend tag_type values and fallbacks to antdv-next tag colors', () => {
    expect(dictUtils.mapTagTypeToAntColor('primary')).toBe('processing');
    expect(dictUtils.mapTagTypeToAntColor('success')).toBe('success');
    expect(dictUtils.mapTagTypeToAntColor('warning')).toBe('warning');
    expect(dictUtils.mapTagTypeToAntColor('danger')).toBe('error');
    expect(dictUtils.mapTagTypeToAntColor('info')).toBe('default');

    expect(dictUtils.mapTagTypeToAntColor('')).toBe('processing');
    expect(dictUtils.mapTagTypeToAntColor(null)).toBe('processing');
    expect(dictUtils.mapTagTypeToAntColor()).toBe('processing');
    expect(dictUtils.mapTagTypeToAntColor('default')).toBe('processing');
    expect(dictUtils.mapTagTypeToAntColor('custom-unknown')).toBe('processing');
  });

  it('deduplicates concurrent dynamic dict requests and prevents stale in-flight cache pollution on clearDictCache', async () => {
    const deferred = createDeferred<DictDataOptionVO[]>();
    apiMocks.getDictDataByTypeApi.mockReturnValueOnce(deferred.promise);

    const firstTask = dictUtils.getDictData('sys_user_gender');
    const secondTask = dictUtils.getDictData('sys_user_gender');
    expect(apiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(1);

    // 模拟在途请求未完成前触发租户切换（clearDictCache）
    dictUtils.clearDictCache();

    deferred.resolve([
      {
        dictLabel: '旧租户男',
        dictType: 'sys_user_gender',
        dictValue: '0',
        id: '1',
        isDefault: 0,
        sort: 1,
        status: 0,
        tagType: 'primary',
      },
    ]);

    const [firstResult, secondResult] = await Promise.all([
      firstTask,
      secondTask,
    ]);
    expect(firstResult[0]?.dictLabel).toBe('旧租户男');
    expect(secondResult[0]?.dictLabel).toBe('旧租户男');

    // 旧响应不应写回缓存：再次请求须重新发起 API 并写入新租户缓存
    apiMocks.getDictDataByTypeApi.mockResolvedValueOnce([
      {
        dictLabel: '新租户男',
        dictType: 'sys_user_gender',
        dictValue: '0',
        id: '2',
        isDefault: 1,
        sort: 1,
        status: 0,
        tagType: 'success',
      },
    ]);

    const fresh = await dictUtils.getDictData('sys_user_gender');
    expect(apiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(2);
    expect(fresh[0]?.dictLabel).toBe('新租户男');

    const cached = await dictUtils.getDictData('sys_user_gender');
    expect(apiMocks.getDictDataByTypeApi).toHaveBeenCalledTimes(2);
    expect(cached[0]?.dictLabel).toBe('新租户男');
  });

  it('caches static enums, deduplicates concurrent calls, and merges batch queries', async () => {
    const statusOptions: OptionItem[] = [
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ];
    const configOptions: OptionItem[] = [
      { code: 'Y', label: '系统内置' },
      { code: 'N', label: '业务自建' },
    ];

    apiMocks.getEnumByNameApi.mockResolvedValueOnce(statusOptions);
    const [a, b] = await Promise.all([
      dictUtils.getEnumOptions('commonStatus'),
      dictUtils.getEnumOptions('commonStatus'),
    ]);
    expect(apiMocks.getEnumByNameApi).toHaveBeenCalledTimes(1);
    expect(a).toEqual(statusOptions);
    expect(b).toEqual(statusOptions);

    // 批量查询应跳过已缓存的 commonStatus，仅补查缺失的 configType
    apiMocks.getEnumsBatchApi.mockResolvedValueOnce({
      configType: configOptions,
    });
    const batch = await dictUtils.getEnumsBatch(['commonStatus', 'configType']);
    expect(apiMocks.getEnumsBatchApi).toHaveBeenCalledTimes(1);
    expect(apiMocks.getEnumsBatchApi).toHaveBeenCalledWith(['configType']);
    expect(batch.commonStatus).toEqual(statusOptions);
    expect(batch.configType).toEqual(configOptions);

    // 清理缓存后，静态枚举也随之失效并可重新拉取
    dictUtils.clearDictCache();
    apiMocks.getEnumByNameApi.mockResolvedValueOnce(statusOptions);
    await dictUtils.getEnumOptions('commonStatus');
    expect(apiMocks.getEnumByNameApi).toHaveBeenCalledTimes(2);
  });

  it('provides reactive useDict and useEnum composables with valueType normalization and tag colors', async () => {
    apiMocks.getEnumByNameApi.mockResolvedValue([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);
    apiMocks.getDictDataByTypeApi.mockResolvedValue([
      {
        dictLabel: '操作日志',
        dictType: 'sys_oper_type',
        dictValue: '1',
        id: '101',
        isDefault: 0,
        sort: 1,
        status: 0,
        tagType: 'danger',
      },
      {
        dictLabel: '停用类型',
        dictType: 'sys_oper_type',
        dictValue: '9',
        id: '102',
        isDefault: 0,
        sort: 2,
        status: 1,
        tagType: 'info',
      },
    ]);

    const enumResult = useEnum('commonStatus', {
      valueType: 'number',
    });
    const dictTypeRef = ref('sys_oper_type');
    const dictResult = useDict(dictTypeRef);

    await vi.waitFor(() => {
      expect(enumResult.items.value).toHaveLength(2);
      expect(dictResult.items.value).toHaveLength(2);
    });

    expect(enumResult.options.value).toEqual([
      { disabled: false, label: '正常', value: 0 },
      { disabled: false, label: '停用', value: 1 },
    ]);
    expect(enumResult.getLabel(0)).toBe('正常');
    expect(enumResult.getTagColor(0)).toBe('success');
    expect(enumResult.getTagColor(1)).toBe('error');

    expect(dictResult.getLabel('1')).toBe('操作日志');
    expect(dictResult.getTagColor('1')).toBe('error');
    expect(dictResult.getTagColor('9')).toBe('default');
    expect(dictResult.options.value[1]?.disabled).toBe(true);
    expect(dictResult.getLabel('', '--')).toBe('--');
    expect(dictResult.getLabel('missing')).toBe('missing');

    // 改变响应式字典编码 ref 时自动清空并刷新为新字典项
    apiMocks.getDictDataByTypeApi.mockResolvedValueOnce([
      {
        dictLabel: '通知公告',
        dictType: 'sys_notice_type',
        dictValue: '1',
        id: '201',
        isDefault: 0,
        sort: 1,
        status: 0,
        tagType: 'warning',
      },
    ]);
    dictTypeRef.value = 'sys_notice_type';
    await vi.waitFor(() => {
      expect(dictResult.getLabel('1')).toBe('通知公告');
      expect(dictResult.getTagColor('1')).toBe('warning');
    });

    const Demo = defineComponent({
      setup() {
        return { dictResult };
      },
      template: '<div></div>',
    });
    expect(Demo).toBeDefined();
    await nextTick();
  });

  it('broadcasts full invalidation on parameterless clearDictCache and refreshes both useDict and useEnum immediately', async () => {
    apiMocks.getDictDataByTypeApi.mockResolvedValueOnce([
      {
        dictLabel: '男',
        dictType: 'sys_user_gender',
        dictValue: '0',
        id: '1',
        isDefault: 1,
        sort: 1,
        status: 0,
        tagType: 'primary',
      },
    ]);
    apiMocks.getEnumByNameApi.mockResolvedValueOnce([
      { code: 0, label: '正常' },
      { code: 1, label: '停用' },
    ]);

    const listenerEvents: string[] = [];
    const unsubscribeListener = dictUtils.subscribeDictInvalidation((code) => {
      listenerEvents.push(code);
    });

    const scope = effectScope();
    let scopedDict!: ReturnType<typeof useDict>;
    let scopedEnum!: ReturnType<typeof useEnum>;
    scope.run(() => {
      scopedDict = useDict('sys_user_gender');
      scopedEnum = useEnum('commonStatus', { valueType: 'number' });
    });

    try {
      await vi.waitFor(() => {
        expect(scopedDict.getLabel('0')).toBe('男');
        expect(scopedEnum.getLabel(0)).toBe('正常');
      });

      apiMocks.getDictDataByTypeApi.mockResolvedValueOnce([
        {
          dictLabel: 'Male',
          dictType: 'sys_user_gender',
          dictValue: '0',
          id: '1',
          isDefault: 1,
          sort: 1,
          status: 0,
          tagType: 'primary',
        },
      ]);
      apiMocks.getEnumByNameApi.mockResolvedValueOnce([
        { code: 0, label: 'Enabled' },
        { code: 1, label: 'Disabled' },
      ]);

      // 无参全量清空（切语/切租户场景）必须触发全量广播，驱动同屏 useDict 与 useEnum 即时重拉
      dictUtils.clearDictCache();
      expect(listenerEvents).toContain(dictUtils.DICT_INVALIDATION_ALL);

      await vi.waitFor(() => {
        expect(scopedDict.getLabel('0')).toBe('Male');
        expect(scopedEnum.getLabel(0)).toBe('Enabled');
      });
    } finally {
      unsubscribeListener();
      scope.stop();
    }
  });
});
