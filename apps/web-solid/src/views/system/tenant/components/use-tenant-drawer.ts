import type { CreateTenantVO, TenantPackageOptionVO } from '#/api';

import { computed, nextTick, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'antdv-next';

import { useVbenForm } from '#/adapter/form';
import {
  createTenantApi,
  getConfigByKeyApi,
  getTenantDetailApi,
  getTenantPackageOptionsApi,
  INIT_PASSWORD_CONFIG_KEY,
  resolveContextualErrorMessage,
  updateTenantApi,
} from '#/api';
import { preloadDicts } from '#/utils';

import {
  buildTenantInitialFormState,
  createTenantFormSchema,
  toTenantDrawerFormState,
} from '../tenant-config';
import {
  buildSelectablePackageOptions,
  buildTenantCreatePayload,
  buildTenantUpdatePayload,
  DEFAULT_TENANT_ACCOUNT_QUOTA,
  generateRandomTenantCode,
  isProtectedPlatformTenant,
} from '../tenant-helper';

/**
 * SaaS 租户新增与编辑抽屉状态编排函数。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 租户抽屉打开入参载荷 */
export interface TenantFormDrawerData {
  /** 抽屉操作模式 */
  mode: 'create' | 'edit';
  /** 父页预加载的正常启用套餐选项（非空时免重复拉取） */
  packageOptions?: TenantPackageOptionVO[];
  /** 编辑模式下的目标租户主键 */
  tenantId?: string;
}

/** 租户抽屉持久化回调契约 */
export interface UseTenantFormDrawerCallbacks {
  /** 新增租户原子初始化成功后触发，携带一次性管理员凭据 */
  onCreated: (payload: CreateTenantVO) => void;
  /** 编辑租户保存成功后触发 */
  onSaved: () => void;
}

/**
 * 封装 SaaS 租户表单初始化、平台 `0` 号租户字段锁、配额/有效期开关与原子提交逻辑。
 *
 * @param callbacks 保存或新建完成后的通知回调
 * @returns 抽屉实例、表单实例与联动状态
 */
export function useTenantFormDrawer(callbacks: UseTenantFormDrawerCallbacks) {
  const mode = ref<'create' | 'edit'>('create');
  const editingId = ref<string | undefined>(undefined);
  const isPlatformZero = ref(false);
  const unlimitedAccount = ref(false);
  const permanentExpire = ref(false);
  const currentAdminPassword = ref('');
  const activePackages = ref<TenantPackageOptionVO[]>([]);
  const boundPackageSnapshot = ref<{
    packageId?: null | string;
    packageName?: null | string;
  }>({});
  const detailLoadFailed = ref(false);
  const submitError = ref('');

  let openSeq = 0;

  const packageSelectOptions = computed(() =>
    buildSelectablePackageOptions(
      activePackages.value,
      mode.value === 'edit' ? boundPackageSnapshot.value : undefined,
    ).map((item) => ({
      disabled: item.disabled,
      label: item.packageName,
      status: item.status,
      value: item.id,
    })),
  );

  const [Form, formApi] = useVbenForm({
    commonConfig: { componentProps: { class: 'w-full' }, labelWidth: 108 },
    handleValuesChange: (values) => {
      currentAdminPassword.value =
        typeof values.adminPassword === 'string' ? values.adminPassword : '';
    },
    layout: 'horizontal',
    schema: createTenantFormSchema({
      getMode: () => mode.value,
      getPermanentExpire: () => permanentExpire.value,
      getPlatformZero: () => isPlatformZero.value,
      getUnlimitedAccount: () => unlimitedAccount.value,
    }),
    showDefaultActions: false,
  });

  function resetLocalState(): void {
    mode.value = 'create';
    editingId.value = undefined;
    isPlatformZero.value = false;
    unlimitedAccount.value = false;
    permanentExpire.value = false;
    currentAdminPassword.value = '';
    activePackages.value = [];
    boundPackageSnapshot.value = {};
    detailLoadFailed.value = false;
    submitError.value = '';
  }

  function handleGenerateTenantCode(): void {
    void formApi.setFieldValue('tenantCode', generateRandomTenantCode());
  }

  function handleUnlimitedChange(checked: unknown): void {
    const isChecked = Boolean(checked);
    unlimitedAccount.value = isChecked;
    if (!isChecked) {
      void formApi.setFieldValue('accountCount', DEFAULT_TENANT_ACCOUNT_QUOTA);
    }
  }

  function handlePermanentChange(checked: unknown): void {
    permanentExpire.value = Boolean(checked);
  }

  async function initializeDrawer(data: TenantFormDrawerData): Promise<void> {
    openSeq += 1;
    const currentSeq = openSeq;

    resetLocalState();
    mode.value = data.mode;

    drawerApi.setState({
      confirmLoading: false,
      confirmText: data.mode === 'create' ? '创建租户' : '保存租户',
      loading: true,
      showConfirmButton: false,
      title: data.mode === 'create' ? '新增租户（原子初始化）' : '编辑租户',
    });

    try {
      const preloaded = data.packageOptions?.length
        ? data.packageOptions
        : null;
      const isEdit = data.mode === 'edit' && Boolean(data.tenantId);

      await preloadDicts(['commonStatus']);

      if (isEdit && data.tenantId) {
        const detail = await getTenantDetailApi(data.tenantId);
        const isZero = isProtectedPlatformTenant(detail);
        const packages = isZero
          ? ([] as TenantPackageOptionVO[])
          : (preloaded ?? (await getTenantPackageOptionsApi()));

        if (currentSeq !== openSeq) {
          return;
        }

        editingId.value = detail.id;
        isPlatformZero.value = isZero;
        activePackages.value = packages;
        boundPackageSnapshot.value = {
          packageId: detail.packageId,
          packageName: detail.packageName,
        };

        const initial = buildTenantInitialFormState(detail);
        unlimitedAccount.value = initial.unlimitedAccount;
        permanentExpire.value = initial.permanentExpire;

        drawerApi.setState({
          title: isZero ? '编辑平台默认租户 (0)' : '编辑租户',
        });
        await nextTick();
        await formApi.setValues(initial.values);
      } else {
        const [packages, initPassword] = await Promise.all([
          preloaded ? Promise.resolve(preloaded) : getTenantPackageOptionsApi(),
          // sys.user.initPassword 仅作新建默认密码预填项；未配置或无权读取时退化为空串由管理员手填
          getConfigByKeyApi(INIT_PASSWORD_CONFIG_KEY).catch(() => null),
        ]);

        if (currentSeq !== openSeq) {
          return;
        }

        activePackages.value = packages;
        const initial = buildTenantInitialFormState(null, initPassword);
        currentAdminPassword.value =
          typeof initial.values.adminPassword === 'string'
            ? initial.values.adminPassword
            : '';

        await nextTick();
        await formApi.reset({ values: initial.values });
      }

      await formApi.clearValidation();
      if (currentSeq === openSeq) {
        drawerApi.setState({ loading: false, showConfirmButton: true });
      }
    } catch (error) {
      if (currentSeq !== openSeq) {
        return;
      }
      detailLoadFailed.value = true;
      submitError.value = resolveContextualErrorMessage(
        error,
        '加载租户信息失败，请关闭重试',
      );
      drawerApi.setState({ loading: false, showConfirmButton: false });
    }
  }

  async function handleConfirm(): Promise<void> {
    if (detailLoadFailed.value) {
      return;
    }
    const { valid } = await formApi.validate();
    if (!valid) {
      return;
    }

    const values = await formApi.getValues();
    const formState = toTenantDrawerFormState(
      editingId.value,
      unlimitedAccount.value,
      permanentExpire.value,
      values,
    );

    submitError.value = '';
    drawerApi.lock();
    try {
      if (mode.value === 'edit' && formState.id) {
        const payload = buildTenantUpdatePayload(
          { ...formState, id: formState.id },
          isPlatformZero.value,
        );
        await updateTenantApi(payload, { silentError: true });
        message.success(
          isPlatformZero.value
            ? '已更新平台默认租户名称与备注'
            : `已保存租户【${payload.tenantName}】`,
        );
        callbacks.onSaved();
        await drawerApi.close();
        return;
      }

      const created = await createTenantApi(
        buildTenantCreatePayload(formState),
        { silentError: true },
      );
      message.success(`已新增并初始化租户【${created.tenantName}】`);
      callbacks.onCreated(created);
      await drawerApi.close();
    } catch (error) {
      submitError.value = resolveContextualErrorMessage(
        error,
        '保存租户信息失败，请核对后重试',
      );
    } finally {
      drawerApi.unlock();
    }
  }

  const [Drawer, drawerApi] = useVbenDrawer<TenantFormDrawerData>({
    cancelText: '取消',
    class: 'w-[560px]',
    confirmText: '保存租户',
    destroyOnClose: true,
    onClosed: () => {
      resetLocalState();
    },
    onConfirm: async () => {
      await handleConfirm();
    },
    onOpenChange: (isOpen) => {
      if (isOpen) {
        const data = drawerApi.getData() ?? { mode: 'create' };
        void initializeDrawer(data);
      }
    },
  });

  return {
    currentAdminPassword,
    detailLoadFailed,
    Drawer,
    Form,
    handleGenerateTenantCode,
    handlePermanentChange,
    handleUnlimitedChange,
    isPlatformZero,
    mode,
    packageSelectOptions,
    permanentExpire,
    submitError,
    unlimitedAccount,
  };
}
