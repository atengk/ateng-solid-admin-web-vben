<script lang="ts" setup>
import type {
  NoticeLevel,
  NoticePublishAction,
  NoticeSaveRequest,
  NoticeTargetType,
  NoticeType,
  RecipientDeptOption,
  RecipientRoleOption,
  RecipientUserOption,
} from '../api/notice';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { Alert, DatePicker, message, Select, TreeSelect } from 'antdv-next';

import { useVbenForm, z } from '#/adapter/form';
import { resolveContextualErrorMessage } from '#/api';
import { $t } from '#/locales';

import {
  createExtNoticeApi,
  getExtNoticeDetailApi,
  getNoticeTargetDeptsApi,
  getNoticeTargetRolesApi,
  getNoticeTargetUsersApi,
  updateExtNoticeApi,
} from '../api/notice';
import { isFutureScheduleTime, validateNoticeBizUrl } from '../notice-helper';

/**
 * 通知公告与站内信新增 / 编辑 / 复制新建表单抽屉（`720px`）：
 * - 对接受 `ext:notice:create | update` 保护的只读目标选择器 `/admin/ext/notice/targets/{depts,roles,users}`；
 * - 严格按纯文本存储正文（禁止富文本注入），并在前端对称校验站内相对路径 `bizUrl` 与未来定时时间。
 *
 * @author Ateng
 * @since 2026-12-05
 */
defineOptions({ name: 'NoticeFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

export interface NoticeFormDrawerData {
  mode: 'copy' | 'create' | 'edit';
  noticeId?: string;
}

const mode = ref<'copy' | 'create' | 'edit'>('create');
const editingId = ref<string | undefined>(undefined);
const targetTypeState = ref<NoticeTargetType>('ALL');
const publishActionState = ref<NoticePublishAction>('DRAFT');
const deptOptions = ref<RecipientDeptOption[]>([]);
const roleOptions = ref<RecipientRoleOption[]>([]);
const userOptions = ref<RecipientUserOption[]>([]);
const targetOptionsLoading = ref(false);
const userSearchLoading = ref(false);
const failReasonHint = ref('');
const detailLoadFailed = ref(false);
const submitError = ref('');
let openSeq = 0;

const roleSelectOptions = computed(() =>
  roleOptions.value.map((role) => ({
    label: `${role.roleName} (${role.roleKey})`,
    value: role.id,
  })),
);

const userSelectOptions = computed(() =>
  userOptions.value.map((user) => {
    const base = user.nickname?.trim() || user.username || user.userId;
    const accountPart =
      user.username && user.username !== base ? ` (${user.username})` : '';
    const deptPart = user.deptName ? ` - ${user.deptName}` : '';
    return {
      label: `${base}${accountPart}${deptPart}`,
      value: user.userId,
    };
  }),
);

function resolveConfirmText(action: NoticePublishAction): string {
  if (action === 'PUBLISH') {
    return $t('extNotice.formDrawer.publishNow');
  }
  if (action === 'SCHEDULE') {
    return $t('extNotice.formDrawer.schedulePublish');
  }
  return $t('extNotice.formDrawer.saveDraft');
}

const [Form, formApi] = useVbenForm({
  commonConfig: {
    componentProps: {
      class: 'w-full',
    },
    labelWidth: 96,
  },
  layout: 'horizontal',
  schema: [
    {
      component: 'Input',
      componentProps: {
        'data-testid': 'notice-form-title',
        maxlength: 200,
        placeholder: '请输入清晰明确的通知标题',
        showCount: true,
      },
      fieldName: 'title',
      label: '通知标题',
      rules: z
        .string({ message: '请输入通知标题' })
        .trim()
        .min(1, '请输入通知标题')
        .max(200, '通知标题长度不能超过 200 个字符'),
    },
    {
      component: 'RadioGroup',
      componentProps: {
        buttonStyle: 'solid',
        'data-testid': 'notice-form-type',
        optionType: 'button',
        options: [
          { label: '公告', value: 'ANNOUNCEMENT' },
          { label: '站内信', value: 'MESSAGE' },
        ],
      },
      defaultValue: 'ANNOUNCEMENT',
      fieldName: 'noticeType',
      label: '通知体裁',
      rules: 'required',
    },
    {
      component: 'RadioGroup',
      componentProps: {
        buttonStyle: 'solid',
        'data-testid': 'notice-form-level',
        optionType: 'button',
        options: [
          { label: '普通', value: 'NORMAL' },
          { label: '重要', value: 'IMPORTANT' },
          { label: '紧急', value: 'URGENT' },
        ],
      },
      defaultValue: 'NORMAL',
      fieldName: 'level',
      label: '重要程度',
      rules: 'required',
    },
    {
      component: 'RadioGroup',
      componentProps: {
        buttonStyle: 'solid',
        'data-testid': 'notice-form-target-type',
        onChange: (event: unknown) => {
          const next =
            (event as { target?: { value?: NoticeTargetType } })?.target
              ?.value ?? (event as NoticeTargetType);
          if (next) {
            targetTypeState.value = next;
            void formApi.setFieldValue('targetIds', []);
            void ensureTargetOptionsLoaded(next);
          }
        },
        optionType: 'button',
        options: [
          { label: '全员', value: 'ALL' },
          { label: '指定部门', value: 'DEPT' },
          { label: '指定角色', value: 'ROLE' },
          { label: '指定人员', value: 'USER' },
        ],
      },
      defaultValue: 'ALL',
      fieldName: 'targetType',
      label: '投递范围',
      rules: 'required',
    },
    {
      component: 'Select',
      defaultValue: [],
      dependencies: {
        if(values) {
          return values.targetType !== 'ALL';
        },
        triggerFields: ['targetType'],
      },
      fieldName: 'targetIds',
      label: '接收目标',
      rules: z
        .array(z.string())
        .min(1, '请至少选择一个投递目标')
        .optional()
        .refine(
          (val) =>
            targetTypeState.value === 'ALL' ||
            (Array.isArray(val) && val.length > 0),
          '请至少选择一个投递目标',
        ),
    },
    {
      component: 'Input',
      componentProps: {
        allowClear: true,
        'data-testid': 'notice-form-biz-url',
        maxlength: 255,
        placeholder: '可选，如 /system/user（仅允许单斜杠开头的站内相对路由）',
      },
      fieldName: 'bizUrl',
      label: '站内跳转',
      rules: z
        .string()
        .optional()
        .superRefine((val, ctx) => {
          const result = validateNoticeBizUrl(val);
          if (!result.valid) {
            ctx.addIssue({
              code: 'custom',
              message: result.message || '站内跳转路径格式不合法',
            });
          }
        }),
    },
    {
      component: 'Textarea',
      componentProps: {
        'data-testid': 'notice-form-content',
        maxlength: 20_000,
        placeholder:
          '请输入纯文本通知正文内容（自动保留换行排版，不支持 HTML）',
        rows: 7,
        showCount: true,
      },
      fieldName: 'content',
      label: '通知正文',
      rules: z
        .string({ message: '请输入通知纯文本正文' })
        .trim()
        .min(1, '请输入通知纯文本正文')
        .max(20_000, '通知正文长度不能超过 20000 个字符'),
    },
    {
      component: 'RadioGroup',
      componentProps: {
        buttonStyle: 'solid',
        'data-testid': 'notice-form-action',
        onChange: (event: unknown) => {
          const next =
            (event as { target?: { value?: NoticePublishAction } })?.target
              ?.value ?? (event as NoticePublishAction);
          if (next) {
            publishActionState.value = next;
            drawerApi.setState({ confirmText: resolveConfirmText(next) });
            if (next !== 'SCHEDULE') {
              void formApi.setFieldValue('publishTime', undefined);
            }
          }
        },
        optionType: 'button',
        options: [
          { label: '保存草稿', value: 'DRAFT' },
          { label: '立即发布', value: 'PUBLISH' },
          { label: '定时发布', value: 'SCHEDULE' },
        ],
      },
      defaultValue: 'DRAFT',
      fieldName: 'publishAction',
      label: '提交方式',
      rules: 'required',
    },
    {
      component: 'DatePicker',
      dependencies: {
        if(values) {
          return values.publishAction === 'SCHEDULE';
        },
        triggerFields: ['publishAction'],
      },
      fieldName: 'publishTime',
      label: '定时时间',
      rules: z
        .string()
        .optional()
        .refine(
          (val) =>
            publishActionState.value !== 'SCHEDULE' ||
            (Boolean(val?.trim()) && isFutureScheduleTime(val)),
          '请选择严格晚于当前时间的定时发布时刻',
        ),
    },
  ],
  showDefaultActions: false,
});

function resetLocalState(): void {
  mode.value = 'create';
  editingId.value = undefined;
  targetTypeState.value = 'ALL';
  publishActionState.value = 'DRAFT';
  deptOptions.value = [];
  roleOptions.value = [];
  userOptions.value = [];
  failReasonHint.value = '';
  detailLoadFailed.value = false;
  submitError.value = '';
}

const [Drawer, drawerApi] = useVbenDrawer<NoticeFormDrawerData>({
  cancelText: '取消',
  class: 'w-[720px]',
  confirmText: $t('extNotice.formDrawer.saveDraft'),
  destroyOnClose: true,
  onClosed: () => {
    resetLocalState();
  },
  onConfirm: async () => {
    await handleConfirm();
  },
  onOpenChange: (isOpen) => {
    if (isOpen) {
      void initializeDrawer();
    }
  },
});

async function ensureTargetOptionsLoaded(
  targetType: NoticeTargetType,
): Promise<void> {
  if (targetType === 'ALL') {
    return;
  }
  targetOptionsLoading.value = true;
  try {
    if (targetType === 'DEPT' && deptOptions.value.length === 0) {
      deptOptions.value = await getNoticeTargetDeptsApi();
    } else if (targetType === 'ROLE' && roleOptions.value.length === 0) {
      roleOptions.value = await getNoticeTargetRolesApi();
    } else if (targetType === 'USER' && userOptions.value.length === 0) {
      userOptions.value = await getNoticeTargetUsersApi({ limit: 50 });
    }
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载投递目标选项失败，请重试',
    );
  } finally {
    targetOptionsLoading.value = false;
  }
}

async function handleSearchUsers(keyword: string): Promise<void> {
  userSearchLoading.value = true;
  try {
    const matched = await getNoticeTargetUsersApi({
      keyword: keyword.trim() || undefined,
      limit: 50,
    });
    const values = await formApi.getValues();
    const selected = Array.isArray(values.targetIds)
      ? (values.targetIds as string[])
      : [];
    const preserved = userOptions.value.filter(
      (option) =>
        selected.includes(option.userId) &&
        !matched.some((item) => item.userId === option.userId),
    );
    userOptions.value = [...preserved, ...matched];
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '检索在职人员失败，请稍后重试',
    );
  } finally {
    userSearchLoading.value = false;
  }
}

function seedSelectedUserLabels(
  targetIds: string[],
  targetNames: string[],
): void {
  if (targetIds.length === 0) {
    return;
  }
  const existingSet = new Set(userOptions.value.map((item) => item.userId));
  const fallbackUsers: RecipientUserOption[] = [];
  targetIds.forEach((userId, idx) => {
    if (existingSet.has(userId)) {
      return;
    }
    fallbackUsers.push({
      nickname: targetNames[idx]?.trim() || userId,
      userId,
      username: '',
    });
  });
  if (fallbackUsers.length > 0) {
    userOptions.value = [...fallbackUsers, ...userOptions.value];
  }
}

function resolveDrawerTitle(targetMode: 'copy' | 'create' | 'edit'): string {
  if (targetMode === 'edit') {
    return $t('extNotice.formDrawer.editTitle');
  }
  if (targetMode === 'copy') {
    return $t('extNotice.formDrawer.copyTitle');
  }
  return $t('extNotice.formDrawer.createTitle');
}

function resolveActionSuccessLabel(action: NoticePublishAction): string {
  if (action === 'PUBLISH') {
    return '已发布通知';
  }
  if (action === 'SCHEDULE') {
    return '已提交定时发布';
  }
  return '已保存通知草稿';
}

async function initializeDrawer(): Promise<void> {
  openSeq += 1;
  const currentSeq = openSeq;
  const data = drawerApi.getData() ?? { mode: 'create' };

  resetLocalState();
  mode.value = data.mode;

  const title = resolveDrawerTitle(data.mode);

  drawerApi.setState({
    confirmLoading: false,
    confirmText: $t('extNotice.formDrawer.saveDraft'),
    loading: true,
    showConfirmButton: false,
    title,
  });

  try {
    await formApi.resetForm();

    if ((data.mode === 'edit' || data.mode === 'copy') && data.noticeId) {
      const detail = await getExtNoticeDetailApi(data.noticeId);
      if (currentSeq !== openSeq) {
        return;
      }
      editingId.value = data.mode === 'edit' ? detail.id : undefined;
      targetTypeState.value = detail.targetType;
      const nextAction: NoticePublishAction =
        data.mode === 'edit' && detail.status === 'SCHEDULED'
          ? 'SCHEDULE'
          : 'DRAFT';
      publishActionState.value = nextAction;
      if (data.mode === 'edit') {
        failReasonHint.value = detail.failReason?.trim() ?? '';
      }
      if (detail.targetType === 'USER') {
        seedSelectedUserLabels(detail.targetIds, detail.targetNames);
      }
      if (detail.targetType !== 'ALL') {
        await ensureTargetOptionsLoaded(detail.targetType);
      }
      await formApi.setValues({
        bizUrl: detail.bizUrl ?? '',
        content: detail.content,
        level: detail.level,
        noticeType: detail.noticeType,
        publishAction: nextAction,
        publishTime:
          nextAction === 'SCHEDULE'
            ? (detail.publishTime ?? undefined)
            : undefined,
        targetIds: [...detail.targetIds],
        targetType: detail.targetType,
        title: detail.title,
      });
      drawerApi.setState({
        confirmText: resolveConfirmText(nextAction),
      });
    }

    drawerApi.setState({ loading: false, showConfirmButton: true });
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载通知详情失败，请关闭重试',
    );
    drawerApi.setState({ loading: false, showConfirmButton: false });
  }
}

async function handleConfirm(): Promise<void> {
  if (detailLoadFailed.value) {
    return;
  }
  submitError.value = '';
  const { valid } = await formApi.validate();
  if (!valid) {
    return;
  }
  const values = await formApi.getValues();
  const bizUrlCheck = validateNoticeBizUrl(
    typeof values.bizUrl === 'string' ? values.bizUrl : '',
  );
  if (!bizUrlCheck.valid) {
    submitError.value = bizUrlCheck.message || '站内跳转路径格式不合法';
    return;
  }

  const targetType = (values.targetType as NoticeTargetType) || 'ALL';
  const action = (values.publishAction as NoticePublishAction) || 'DRAFT';
  const payload: NoticeSaveRequest = {
    bizUrl: bizUrlCheck.normalized,
    content: String(values.content ?? '').trim(),
    level: (values.level as NoticeLevel) || 'NORMAL',
    noticeType: (values.noticeType as NoticeType) || 'ANNOUNCEMENT',
    publishAction: action,
    publishTime:
      action === 'SCHEDULE' && typeof values.publishTime === 'string'
        ? values.publishTime.trim()
        : null,
    targetIds:
      targetType === 'ALL' || !Array.isArray(values.targetIds)
        ? []
        : values.targetIds.map(String),
    targetType,
    title: String(values.title ?? '').trim(),
  };

  drawerApi.setState({ confirmLoading: true });
  try {
    await (mode.value === 'edit' && editingId.value
      ? updateExtNoticeApi(editingId.value, payload)
      : createExtNoticeApi(payload));
    const actionLabel = resolveActionSuccessLabel(action);
    message.success(`${actionLabel}【${payload.title}】`);
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      '保存通知失败，请核对后重试',
    );
  } finally {
    drawerApi.setState({ confirmLoading: false });
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="notice-form-drawer-body">
      <Alert
        v-if="submitError"
        data-testid="notice-form-error"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Alert
        v-if="failReasonHint"
        data-testid="notice-form-fail-reason"
        show-icon
        :title="`定时发送退回提示：${failReasonHint}`"
        type="warning"
        variant="outlined"
      />

      <Form v-if="!detailLoadFailed">
        <template #targetIds="slotProps">
          <TreeSelect
            v-if="targetTypeState === 'DEPT'"
            v-bind="slotProps"
            class="w-full"
            data-testid="notice-form-target-depts"
            :field-names="{
              label: 'deptName',
              value: 'id',
              children: 'children',
            }"
            :loading="targetOptionsLoading"
            multiple
            placeholder="请选择接收部门（默认包含子部门）"
            show-search
            tree-check-strictly
            tree-checkable
            :tree-data="deptOptions"
            tree-node-filter-prop="deptName"
          />

          <Select
            v-else-if="targetTypeState === 'ROLE'"
            v-bind="slotProps"
            class="w-full"
            data-testid="notice-form-target-roles"
            :loading="targetOptionsLoading"
            mode="multiple"
            option-filter-prop="label"
            :options="roleSelectOptions"
            placeholder="请选择接收角色"
            show-search
          />

          <Select
            v-else-if="targetTypeState === 'USER'"
            v-bind="slotProps"
            class="w-full"
            data-testid="notice-form-target-users"
            :filter-option="false"
            :loading="targetOptionsLoading || userSearchLoading"
            mode="multiple"
            :options="userSelectOptions"
            placeholder="输入账号或昵称搜索在职人员"
            show-search
            @search="handleSearchUsers"
          />
        </template>

        <template #publishTime="slotProps">
          <DatePicker
            v-bind="slotProps"
            class="w-full"
            data-testid="notice-form-publish-time"
            format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择晚于当前时间的发布时刻"
            show-time
            value-format="YYYY-MM-DD HH:mm:ss"
          />
        </template>
      </Form>
    </div>
  </Drawer>
</template>
