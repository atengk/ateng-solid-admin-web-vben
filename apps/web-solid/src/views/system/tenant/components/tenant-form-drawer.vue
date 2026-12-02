<script lang="ts" setup>
import type { CreateTenantVO } from '#/api';

import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Input,
  InputNumber,
  InputPassword,
  Select,
  Tag,
} from 'antdv-next';

import { PasswordPolicyChecklist } from '#/components';

import { useTenantFormDrawer } from './use-tenant-drawer';

export type { TenantFormDrawerData } from './use-tenant-drawer';

/**
 * SaaS 租户新增与编辑表单抽屉：
 * 新增态采集原子初始化配置（预填 `sys.user.initPassword`、强口令校验与 6 位非保留编码生成）；
 * 编辑态严格保护 `0` 号默认租户仅维护名称与备注，并兼容已停用既绑套餐的禁选回显。
 *
 * @author Ateng
 * @since 2026-11-30
 */
defineOptions({ name: 'TenantFormDrawer' });

const emit = defineEmits<{
  /** 新增租户原子初始化成功后触发，携带一次性管理员凭据 */
  created: [payload: CreateTenantVO];
  /** 编辑租户保存成功后触发 */
  saved: [];
}>();

const {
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
} = useTenantFormDrawer({
  onCreated: (payload) => {
    emit('created', payload);
  },
  onSaved: () => {
    emit('saved');
  },
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="tenant-form-drawer">
      <Alert
        v-if="submitError"
        data-testid="tenant-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <div
        v-if="detailLoadFailed"
        class="py-6 text-center text-sm text-muted-foreground"
        data-testid="tenant-detail-error"
      >
        未能加载租户详情，请关闭抽屉后重试
      </div>

      <template v-else>
        <Alert
          v-if="isPlatformZero"
          data-testid="tenant-zero-banner"
          show-icon
          title="平台内置默认租户（000000）受系统保护，仅允许修改租户名称与备注"
          type="warning"
          variant="outlined"
        />

        <Form>
          <template #tenantCode="slotProps">
            <div class="flex w-full items-center gap-1.5">
              <Input
                :allow-clear="mode === 'create'"
                class="font-mono"
                data-testid="tenant-form-code"
                :disabled="mode === 'edit'"
                :maxlength="32"
                placeholder="4~32 位，禁填 000000"
                :value="slotProps.modelValue"
                @update:value="
                  (val) => slotProps.componentField['onUpdate:modelValue'](val)
                "
              />
              <Button
                v-if="mode === 'create'"
                data-testid="tenant-form-gen-code-btn"
                size="small"
                @click="handleGenerateTenantCode"
              >
                随机生成
              </Button>
            </div>
          </template>

          <template #packageId="slotProps">
            <Select
              class="w-full"
              data-testid="tenant-form-package"
              option-filter-prop="label"
              :options="packageSelectOptions"
              placeholder="请选择正常启用的租户套餐"
              show-search
              :value="slotProps.modelValue || undefined"
              @update:value="
                (val) => slotProps.componentField['onUpdate:modelValue'](val)
              "
            >
              <template #optionRender="{ option }">
                <div class="flex items-center justify-between gap-2">
                  <span>{{ option.label }}</span>
                  <Tag v-if="option.data?.status === 1" color="warning">
                    已停用
                  </Tag>
                </div>
              </template>
            </Select>
          </template>

          <template #accountCount="slotProps">
            <div class="flex w-full flex-col gap-1.5">
              <Checkbox
                :checked="unlimitedAccount"
                data-testid="tenant-form-unlimited-account"
                :disabled="isPlatformZero"
                @update:checked="handleUnlimitedChange"
              >
                不限账号配额 (-1)
              </Checkbox>
              <InputNumber
                v-if="!unlimitedAccount"
                class="w-full"
                data-testid="tenant-form-account-count"
                :disabled="isPlatformZero"
                :max="1000000"
                :min="1"
                :precision="0"
                placeholder="请输入最大可用账号数（最小 1）"
                :value="slotProps.modelValue"
                @update:value="
                  (val) => slotProps.componentField['onUpdate:modelValue'](val)
                "
              />
            </div>
          </template>

          <template #expireTime="slotProps">
            <div class="flex w-full flex-col gap-1.5">
              <Checkbox
                :checked="permanentExpire"
                data-testid="tenant-form-permanent-expire"
                :disabled="isPlatformZero"
                @update:checked="handlePermanentChange"
              >
                永久有效（不设过期时间）
              </Checkbox>
              <DatePicker
                v-if="!permanentExpire"
                class="w-full"
                data-testid="tenant-form-expire-time"
                :disabled="isPlatformZero"
                format="YYYY-MM-DD HH:mm:ss"
                placeholder="请选择到期时间"
                show-time
                value-format="YYYY-MM-DD HH:mm:ss"
                :value="slotProps.modelValue || undefined"
                @update:value="
                  (val) =>
                    slotProps.componentField['onUpdate:modelValue'](val ?? '')
                "
              />
            </div>
          </template>

          <template #adminPassword="slotProps">
            <div class="flex w-full flex-col gap-1">
              <InputPassword
                autocomplete="new-password"
                data-testid="tenant-form-admin-password"
                :maxlength="20"
                placeholder="已预填系统初始密码，可按 8~20 位强口令规则修改"
                :value="slotProps.modelValue"
                @update:value="
                  (val) => slotProps.componentField['onUpdate:modelValue'](val)
                "
              />
              <PasswordPolicyChecklist :password="currentAdminPassword" />
            </div>
          </template>
        </Form>
      </template>
    </div>
  </Drawer>
</template>
