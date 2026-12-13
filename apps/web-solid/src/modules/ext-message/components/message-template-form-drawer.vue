<script lang="ts" setup>
import type {
  MessageBinaryFlag,
  MessageCardBtnOrientation,
  MessageCardButtonConfig,
  MessageCardButtonType,
  MessageCardConfig,
  MessageCardHeaderColor,
  MessageChannelOptionVO,
  MessageChannelType,
  MessageContentType,
  MessageTemplateCreateRequest,
  MessageTemplateDetailVO,
  MessageTemplatePreviewVO,
  MessageTemplateUpdateRequest,
  MessageVariableSchema,
} from '../api/message';
import type { TemplatePlaceholderValidation } from '../message-helper';

import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Checkbox,
  Input,
  message,
  RadioButton,
  RadioGroup,
  Select,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { resolveContextualErrorMessage } from '#/api';
import { useTenantStore } from '#/store';

import {
  createMessageTemplateApi,
  getMessageChannelOptionsApi,
  getMessageTemplateDetailApi,
  previewMessageTemplateApi,
  updateMessageTemplateApi,
} from '../api/message';
import {
  buildDefaultPreviewVariables,
  canTogglePlatformShared,
  CARD_BTN_ORIENTATION_OPTIONS,
  CARD_BTN_TYPE_OPTIONS,
  CARD_HEADER_COLOR_OPTIONS,
  CHANNEL_TYPE_OPTIONS,
  CONTENT_TYPE_OPTIONS,
  getAllowedContentTypes,
  isContentTypeAllowed,
  isRobotChannelType,
  isValidCode,
  isValidTemplateUrlPattern,
  isValidVariableKey,
  supportsPlatformShared,
  validateTemplateDraftVariables,
  VARIABLE_KEY_PATTERN,
} from '../message-helper';
import TemplateVariableEditor from './template-variable-editor.vue';

/**
 * VBen 消息模板新建、编辑与后端权威实时预览抽屉（960px）：
 * 严格约束通道×正文体裁联动矩阵，集成自研 `<TemplateVariableEditor>`（光标芯片插入与扁平 `${var}` 阻断校验），
 * 并调用唯一后端权威预览接口（HTML 邮件强制锁定在空 `sandbox=""` 且禁 Referrer 的 `<iframe>` 中渲染）。
 *
 * @author Ateng
 * @since 2026-12-13
 */
export interface MessageTemplateFormDrawerData {
  mode: 'create' | 'edit';
  templateId?: string;
}

defineOptions({ name: 'MessageTemplateFormDrawer' });

const props = withDefaults(
  defineProps<{
    /** 可选外部缓存的启用态渠道选项（缺省或为空时按需自动拉取） */
    channelOptions?: readonly MessageChannelOptionVO[];
  }>(),
  {
    channelOptions: () => [],
  },
);

const emit = defineEmits<{
  saved: [];
}>();

const tenantStore = useTenantStore();

interface VariableSchemaDraftRow {
  defaultValue: string;
  exampleValue: string;
  key: string;
  label: string;
  required: boolean;
}

interface CardButtonDraftRow {
  text: string;
  type: MessageCardButtonType;
  url: string;
}

interface TemplateFormState {
  allowMentionAll: MessageBinaryFlag;
  cardBtnOrientation: MessageCardBtnOrientation;
  cardButtons: CardButtonDraftRow[];
  cardHeaderColor: MessageCardHeaderColor;
  cardMainImageUrl: string;
  cardSingleActionText: string;
  cardSingleActionUrl: string;
  channelId: string;
  channelType: MessageChannelType;
  contentTemplate: string;
  contentType: MessageContentType;
  platformShared: MessageBinaryFlag;
  providerTemplateId: string;
  remark: string;
  status: MessageBinaryFlag;
  templateCode: string;
  templateName: string;
  titleTemplate: string;
  variableSchema: VariableSchemaDraftRow[];
}

function createInitialFormState(): TemplateFormState {
  return {
    allowMentionAll: 0,
    cardBtnOrientation: 'VERTICAL',
    cardButtons: [],
    cardHeaderColor: 'BLUE',
    cardMainImageUrl: '',
    cardSingleActionText: '',
    cardSingleActionUrl: '',
    channelId: '',
    channelType: 'WECOM',
    contentTemplate: '',
    contentType: 'TEXT',
    platformShared: 0,
    providerTemplateId: '',
    remark: '',
    status: 0,
    templateCode: '',
    templateName: '',
    titleTemplate: '',
    variableSchema: [],
  };
}

const formState = reactive<TemplateFormState>(createInitialFormState());
const previewVariables = ref<Record<string, string>>({});
const localChannelOptions = ref<MessageChannelOptionVO[]>([]);

const mode = ref<'create' | 'edit'>('create');
const editingId = ref('');
const loadedDetail = ref<MessageTemplateDetailVO | null>(null);
const detailLoading = ref(false);
const detailLoadFailed = ref(false);
const submitting = ref(false);
const submitError = ref('');
const previewLoading = ref(false);
const previewError = ref('');
const previewResult = ref<MessageTemplatePreviewVO | null>(null);
const editorValidation = ref<null | TemplatePlaceholderValidation>(null);
let openSeq = 0;

const isEditMode = computed(() => mode.value === 'edit');
const isRobot = computed(() => isRobotChannelType(formState.channelType));
const showPlatformSharedSwitch = computed(() =>
  canTogglePlatformShared(tenantStore.activeTenantId, formState.channelType),
);
const requiresTitle = computed(
  () => formState.channelType === 'EMAIL' || formState.contentType === 'CARD',
);

const allowedContentTypeOptions = computed(() => {
  const allowed = getAllowedContentTypes(formState.channelType);
  return CONTENT_TYPE_OPTIONS.filter((item) => allowed.includes(item.value));
});

const effectiveChannelOptions = computed(() =>
  props.channelOptions.length > 0
    ? props.channelOptions
    : localChannelOptions.value,
);

const filteredChannelOptions = computed(() =>
  effectiveChannelOptions.value.filter(
    (item) => item.channelType === formState.channelType,
  ),
);

const declaredKeys = computed<string[]>(() => {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const row of formState.variableSchema) {
    const trimmed = row.key.trim();
    if (trimmed && isValidVariableKey(trimmed) && !seen.has(trimmed)) {
      seen.add(trimmed);
      keys.push(trimmed);
    }
  }
  return keys;
});

const cardDraftConfig = computed<MessageCardConfig | null>(() => {
  if (formState.contentType !== 'CARD') {
    return null;
  }
  const buttons: MessageCardButtonConfig[] = formState.cardButtons.map(
    (btn) => ({
      text: btn.text.trim(),
      type: btn.type,
      url: btn.url.trim(),
    }),
  );
  return {
    btnOrientation: formState.cardBtnOrientation,
    buttons,
    headerColor: formState.cardHeaderColor,
    mainImageUrl: formState.cardMainImageUrl.trim() || null,
    singleActionText: formState.cardSingleActionText.trim() || null,
    singleActionUrl: formState.cardSingleActionUrl.trim() || null,
  };
});

const draftValidation = computed(() =>
  validateTemplateDraftVariables({
    cardConfig: cardDraftConfig.value,
    contentTemplate: formState.contentTemplate,
    contentType: formState.contentType,
    declaredKeys: declaredKeys.value,
    titleTemplate: formState.titleTemplate,
  }),
);

const diagnosticIssues = computed<string[]>(() => {
  const issues: string[] = [];
  if (draftValidation.value.dottedPaths.length > 0) {
    issues.push(
      `禁止使用嵌套点号路径（仅支持扁平 \${var}）：${draftValidation.value.dottedPaths.join('、')}`,
    );
  }
  if (draftValidation.value.quietNotations.length > 0) {
    issues.push(
      `禁止使用高危静默语法 $!{...}：${draftValidation.value.quietNotations.join('、')}`,
    );
  }
  if (draftValidation.value.invalidTokens.length > 0) {
    issues.push(
      `存在非法占位符格式：${draftValidation.value.invalidTokens.join('、')}`,
    );
  }
  if (draftValidation.value.undeclaredVariables.length > 0) {
    issues.push(
      `存在未在变量声明表定义的占位符：${draftValidation.value.undeclaredVariables.map((key) => `\${${key}}`).join('、')}`,
    );
  }
  return issues;
});

function clearPreviewVariables(): void {
  previewVariables.value = {};
}

function resetState(): void {
  openSeq += 1;
  Object.assign(formState, createInitialFormState());
  formState.cardButtons = [];
  formState.variableSchema = [];
  clearPreviewVariables();
  mode.value = 'create';
  editingId.value = '';
  loadedDetail.value = null;
  detailLoading.value = false;
  detailLoadFailed.value = false;
  submitting.value = false;
  submitError.value = '';
  previewLoading.value = false;
  previewError.value = '';
  previewResult.value = null;
  editorValidation.value = null;
}

async function ensureChannelOptionsLoaded(): Promise<void> {
  if (props.channelOptions.length > 0 || localChannelOptions.value.length > 0) {
    return;
  }
  try {
    localChannelOptions.value = await getMessageChannelOptionsApi();
  } catch {
    // 非阻塞：未能预加载渠道选项时保留留空默认路由
  }
}

function applyDetailToForm(detail: MessageTemplateDetailVO): void {
  loadedDetail.value = detail;
  formState.templateName = detail.templateName ?? '';
  formState.templateCode = detail.templateCode ?? '';
  formState.channelType = detail.channelType;
  formState.channelId = detail.channelId ?? '';
  formState.contentType = detail.contentType;
  formState.providerTemplateId = detail.providerTemplateId ?? '';
  formState.titleTemplate = detail.titleTemplate ?? '';
  formState.contentTemplate = detail.contentTemplate ?? '';
  formState.variableSchema = (detail.variableSchema ?? []).map((item) => ({
    defaultValue: item.defaultValue ?? '',
    exampleValue: item.exampleValue ?? '',
    key: item.key ?? '',
    label: item.label ?? '',
    required: item.required !== false,
  }));
  formState.allowMentionAll = detail.allowMentionAll;
  formState.platformShared = detail.platformShared;
  formState.status = detail.status;
  formState.remark = detail.remark ?? '';

  const card = detail.cardConfig;
  formState.cardHeaderColor =
    ((card?.headerColor || 'BLUE').toUpperCase() as MessageCardHeaderColor) ||
    'BLUE';
  formState.cardBtnOrientation =
    ((
      card?.btnOrientation || 'VERTICAL'
    ).toUpperCase() as MessageCardBtnOrientation) || 'VERTICAL';
  formState.cardMainImageUrl = card?.mainImageUrl ?? '';
  formState.cardSingleActionText = card?.singleActionText ?? '';
  formState.cardSingleActionUrl = card?.singleActionUrl ?? '';
  formState.cardButtons = (card?.buttons ?? []).map((btn) => ({
    text: btn.text ?? '',
    type:
      ((btn.type || 'DEFAULT').toUpperCase() as MessageCardButtonType) ||
      'DEFAULT',
    url: btn.url ?? '',
  }));
}

async function prepareDrawer(
  data?: MessageTemplateFormDrawerData,
): Promise<void> {
  resetState();
  const currentSeq = openSeq;
  const targetMode = data?.mode ?? 'create';
  mode.value = targetMode;
  editingId.value = data?.templateId?.trim() ?? '';

  drawerApi.setState({
    title: targetMode === 'create' ? '新建消息模板' : '编辑消息模板',
  });

  void ensureChannelOptionsLoaded();

  if (targetMode === 'create') {
    return;
  }

  if (!editingId.value) {
    detailLoadFailed.value = true;
    submitError.value = '缺少消息模板主键，无法加载详情';
    return;
  }

  detailLoading.value = true;
  try {
    const detail = await getMessageTemplateDetailApi(editingId.value);
    if (currentSeq !== openSeq) {
      return;
    }
    applyDetailToForm(detail);
  } catch (error) {
    if (currentSeq !== openSeq) {
      return;
    }
    detailLoadFailed.value = true;
    submitError.value = resolveContextualErrorMessage(
      error,
      '加载消息模板详情失败，请关闭重试',
    );
  } finally {
    if (currentSeq === openSeq) {
      detailLoading.value = false;
    }
  }
}

function handleChannelTypeChange(nextType: MessageChannelType): void {
  formState.channelType = nextType;
  const allowed = getAllowedContentTypes(nextType);
  if (!isContentTypeAllowed(nextType, formState.contentType)) {
    formState.contentType = allowed[0] ?? 'TEXT';
  }
  if (
    formState.channelId &&
    !effectiveChannelOptions.value.some(
      (opt) => opt.id === formState.channelId && opt.channelType === nextType,
    )
  ) {
    formState.channelId = '';
  }
  if (!isRobotChannelType(nextType)) {
    formState.allowMentionAll = 0;
  }
  if (!supportsPlatformShared(nextType)) {
    formState.platformShared = 0;
  }
  previewResult.value = null;
  previewError.value = '';
}

function handleEditorValidationChange(
  result: TemplatePlaceholderValidation,
): void {
  editorValidation.value = result;
}

function addVariableRow(): void {
  formState.variableSchema.push({
    defaultValue: '',
    exampleValue: '',
    key: '',
    label: '',
    required: true,
  });
}

function removeVariableRow(index: number): void {
  const removed = formState.variableSchema[index];
  formState.variableSchema.splice(index, 1);
  const removedKey = removed?.key.trim();
  if (removedKey && removedKey in previewVariables.value) {
    previewVariables.value = Object.fromEntries(
      Object.entries(previewVariables.value).filter(([k]) => k !== removedKey),
    );
  }
}

function moveVariableRow(index: number, delta: -1 | 1): void {
  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= formState.variableSchema.length) {
    return;
  }
  const current = formState.variableSchema[index];
  const target = formState.variableSchema[targetIndex];
  if (!current || !target) {
    return;
  }
  formState.variableSchema.splice(index, 1, target);
  formState.variableSchema.splice(targetIndex, 1, current);
}

function addCardButton(): void {
  formState.cardButtons.push({
    text: '',
    type: 'DEFAULT',
    url: '',
  });
}

function removeCardButton(index: number): void {
  formState.cardButtons.splice(index, 1);
}

function validateVariableSchemaRows():
  | { list: MessageVariableSchema[]; ok: true }
  | { message: string; ok: false } {
  const seen = new Set<string>();
  const list: MessageVariableSchema[] = [];

  for (let i = 0; i < formState.variableSchema.length; i += 1) {
    const row = formState.variableSchema[i];
    if (!row) {
      continue;
    }
    const key = row.key.trim();
    if (!key) {
      return { message: `第 ${i + 1} 行变量键名不能为空`, ok: false };
    }
    if (!isValidVariableKey(key)) {
      return {
        message: `变量键名 "${key}" 不合法（仅允许字母或下划线开头，含字母/数字/下划线）`,
        ok: false,
      };
    }
    if (seen.has(key)) {
      return { message: `存在重复的变量声明键名：${key}`, ok: false };
    }
    seen.add(key);
    list.push({
      defaultValue: row.defaultValue,
      exampleValue: row.exampleValue,
      key,
      label: row.label.trim() || null,
      required: row.required,
    });
  }

  return { list, ok: true };
}

function validateCardInputs(): null | string {
  if (formState.contentType !== 'CARD') {
    return null;
  }
  const mainImage = formState.cardMainImageUrl.trim();
  if (mainImage && !isValidTemplateUrlPattern(mainImage)) {
    return '卡片主图链接仅允许 http:// 或 https:// 协议';
  }
  const singleUrl = formState.cardSingleActionUrl.trim();
  if (singleUrl && !isValidTemplateUrlPattern(singleUrl)) {
    return '单行动按钮跳转链接仅允许 http:// 或 https:// 协议';
  }
  for (let i = 0; i < formState.cardButtons.length; i += 1) {
    const btn = formState.cardButtons[i];
    if (!btn) {
      continue;
    }
    const text = btn.text.trim();
    const url = btn.url.trim();
    if (!text || !url) {
      return `第 ${i + 1} 个卡片交互按钮的文案与跳转链接均不能为空`;
    }
    if (!isValidTemplateUrlPattern(url)) {
      return `第 ${i + 1} 个卡片交互按钮链接仅允许 http:// 或 https:// 协议`;
    }
  }
  return null;
}

function validateDraftForAction(
  requireIdentity = true,
): MessageVariableSchema[] | null {
  if (requireIdentity) {
    const templateName = formState.templateName.trim();
    if (!templateName) {
      submitError.value = '请输入模板名称';
      return null;
    }
    if (templateName.length > 120) {
      submitError.value = '模板名称长度不能超过 120 个字符';
      return null;
    }
    if (!isEditMode.value) {
      const templateCode = formState.templateCode.trim();
      if (!templateCode) {
        submitError.value = '请输入模板编码';
        return null;
      }
      if (!isValidCode(templateCode)) {
        submitError.value =
          '模板编码仅允许小写字母、数字、下划线或短横线，且以字母或数字开头';
        return null;
      }
    }
  }

  if (!isContentTypeAllowed(formState.channelType, formState.contentType)) {
    const msg = `通道类型 ${formState.channelType} 不支持正文体裁 ${formState.contentType}`;
    submitError.value = msg;
    previewError.value = msg;
    return null;
  }
  if (requiresTitle.value && !formState.titleTemplate.trim()) {
    const msg =
      formState.channelType === 'EMAIL'
        ? '邮件模板必须填写邮件主题'
        : '交互卡片必须填写主标题';
    submitError.value = msg;
    previewError.value = msg;
    return null;
  }
  if (!formState.contentTemplate.trim()) {
    const msg = '正文模板内容不能为空';
    submitError.value = msg;
    previewError.value = msg;
    return null;
  }

  const schemaCheck = validateVariableSchemaRows();
  if (!schemaCheck.ok) {
    submitError.value = schemaCheck.message;
    previewError.value = schemaCheck.message;
    return null;
  }

  const cardError = validateCardInputs();
  if (cardError) {
    submitError.value = cardError;
    previewError.value = cardError;
    return null;
  }

  if (diagnosticIssues.value.length > 0) {
    const msg = diagnosticIssues.value[0] ?? '模板占位符校验未通过';
    submitError.value = msg;
    previewError.value = msg;
    return null;
  }
  if (editorValidation.value && !editorValidation.value.valid) {
    const msg = '模板正文存在未通过的扁平占位符语法异常';
    submitError.value = msg;
    previewError.value = msg;
    return null;
  }
  if (formState.remark.trim().length > 500) {
    submitError.value = '备注长度不能超过 500 个字符';
    return null;
  }
  return schemaCheck.list;
}

function buildPreviewVariablesMap(
  schema: readonly MessageVariableSchema[],
): Record<string, string> {
  const defaults = buildDefaultPreviewVariables(schema);
  for (const item of schema) {
    const override = previewVariables.value[item.key];
    if (typeof override === 'string' && override.length > 0) {
      defaults[item.key] = override;
    }
  }
  return defaults;
}

async function handlePreview(): Promise<void> {
  if (previewLoading.value || detailLoading.value) {
    return;
  }
  previewError.value = '';
  const schemaList = validateDraftForAction(false);
  if (!schemaList) {
    return;
  }

  previewLoading.value = true;
  try {
    previewResult.value = await previewMessageTemplateApi({
      cardConfig: cardDraftConfig.value,
      channelType: formState.channelType,
      contentTemplate: formState.contentTemplate.trim(),
      contentType: formState.contentType,
      titleTemplate: formState.titleTemplate.trim() || null,
      variables: buildPreviewVariablesMap(schemaList),
      variableSchema: schemaList,
    });
  } catch (error) {
    previewError.value = resolveContextualErrorMessage(
      error,
      '权威预览渲染失败，请检查模板语法',
    );
  } finally {
    previewLoading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (detailLoading.value || detailLoadFailed.value || submitting.value) {
    return;
  }
  submitError.value = '';
  const schemaList = validateDraftForAction(true);
  if (!schemaList) {
    return;
  }

  const allowMentionAllValue: MessageBinaryFlag = isRobot.value
    ? formState.allowMentionAll
    : 0;
  const platformSharedValue: MessageBinaryFlag = showPlatformSharedSwitch.value
    ? formState.platformShared
    : 0;

  submitting.value = true;
  drawerApi.setState({ submitting: true });
  try {
    if (isEditMode.value) {
      const updatePayload: MessageTemplateUpdateRequest = {
        allowMentionAll: allowMentionAllValue,
        cardConfig: cardDraftConfig.value,
        channelId: formState.channelId.trim() || null,
        contentTemplate: formState.contentTemplate.trim(),
        contentType: formState.contentType,
        platformShared: platformSharedValue,
        providerTemplateId: formState.providerTemplateId.trim() || null,
        remark: formState.remark.trim() || null,
        templateName: formState.templateName.trim(),
        titleTemplate: formState.titleTemplate.trim() || null,
        variableSchema: schemaList,
        version: loadedDetail.value?.version,
      };
      await updateMessageTemplateApi(editingId.value, updatePayload);
      message.success('已保存消息模板');
    } else {
      const createPayload: MessageTemplateCreateRequest = {
        allowMentionAll: allowMentionAllValue,
        cardConfig: cardDraftConfig.value,
        channelId: formState.channelId.trim() || null,
        channelType: formState.channelType,
        contentTemplate: formState.contentTemplate.trim(),
        contentType: formState.contentType,
        platformShared: platformSharedValue,
        providerTemplateId: formState.providerTemplateId.trim() || null,
        remark: formState.remark.trim() || null,
        status: formState.status,
        templateCode: formState.templateCode.trim(),
        templateName: formState.templateName.trim(),
        titleTemplate: formState.titleTemplate.trim() || null,
        variableSchema: schemaList,
      };
      await createMessageTemplateApi(createPayload);
      message.success('已创建消息模板');
    }
    await drawerApi.close();
    emit('saved');
  } catch (error) {
    submitError.value = resolveContextualErrorMessage(
      error,
      isEditMode.value
        ? '保存消息模板失败，请检查输入'
        : '创建消息模板失败，请检查输入',
    );
  } finally {
    submitting.value = false;
    drawerApi.setState({ submitting: false });
  }
}

const [Drawer, drawerApi] = useVbenDrawer<MessageTemplateFormDrawerData>({
  class: 'w-[960px]',
  destroyOnClose: true,
  onClosed: () => {
    resetState();
  },
  onOpenChange: (isOpen) => {
    if (!isOpen) {
      return;
    }
    void prepareDrawer(drawerApi.getData());
  },
  title: '新建消息模板',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-3" data-testid="message-template-drawer">
      <Alert
        v-if="submitError"
        data-testid="message-template-form-error"
        role="alert"
        show-icon
        :title="submitError"
        type="error"
        variant="outlined"
      />

      <Skeleton v-if="detailLoading" active :paragraph="{ rows: 8 }" />

      <div
        v-else-if="!detailLoadFailed"
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)]"
      >
        <div class="flex min-w-0 flex-col gap-3">
          <div
            v-if="isEditMode && loadedDetail"
            class="border-border bg-muted/40 text-muted-foreground flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
          >
            <span class="inline-flex items-center gap-1.5">
              <span>模板编码（不可变）：</span>
              <code class="text-foreground font-mono">{{
                loadedDetail.templateCode
              }}</code>
            </span>
            <span class="inline-flex items-center gap-2">
              <span>通道类型：</span>
              <Tag color="processing">{{ loadedDetail.channelType }}</Tag>
            </span>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                模板名称 <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.templateName"
                allow-clear
                data-testid="message-template-name-input"
                :maxlength="120"
                placeholder="例如：系统发布审批提醒"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                模板编码 <span class="text-destructive">*</span>
              </label>
              <Input
                v-model:value="formState.templateCode"
                allow-clear
                class="font-mono"
                data-testid="message-template-code-input"
                :disabled="isEditMode"
                :maxlength="64"
                placeholder="小写字母/数字开头，如 release_notice"
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                适用通道 <span class="text-destructive">*</span>
              </label>
              <Select
                class="w-full"
                data-testid="message-template-channel-type-select"
                :disabled="isEditMode"
                :options="CHANNEL_TYPE_OPTIONS.map((item) => ({ ...item }))"
                :value="formState.channelType"
                @change="
                  (val) => handleChannelTypeChange(val as MessageChannelType)
                "
              />
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                默认绑定渠道
              </label>
              <Select
                v-model:value="formState.channelId"
                allow-clear
                class="w-full"
                data-testid="message-template-channel-id-select"
                :options="
                  filteredChannelOptions.map((item) => ({
                    label: `${item.channelName} (${item.channelCode})`,
                    value: item.id,
                  }))
                "
                placeholder="留空按租户默认 > 平台兜底路由"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              正文体裁 <span class="text-destructive">*</span>
            </label>
            <RadioGroup
              v-model:value="formState.contentType"
              data-testid="message-template-content-type-group"
            >
              <RadioButton
                v-for="opt in allowedContentTypeOptions"
                :key="opt.value"
                :data-testid="`message-template-content-type-${opt.value}`"
                :value="opt.value"
              >
                {{ opt.label }}
              </RadioButton>
            </RadioGroup>
          </div>

          <div
            v-if="formState.channelType === 'SMS'"
            class="flex flex-col gap-1.5"
          >
            <label class="text-foreground text-xs font-medium">
              短信厂商模板 ID
            </label>
            <Input
              v-model:value="formState.providerTemplateId"
              allow-clear
              class="font-mono"
              placeholder="可选，如阿里云 SMS_123456789（留空走渠道默认模板）"
            />
          </div>

          <div class="border-border bg-muted/30 rounded-md border p-2.5">
            <div class="mb-2 flex items-center justify-between gap-2">
              <span class="text-muted-foreground text-xs font-medium">
                变量声明表（最多 30 个，仅支持扁平键名）
              </span>
              <Button
                data-testid="message-template-add-var-btn"
                size="small"
                type="link"
                @click="addVariableRow"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:plus" />
                </template>
                添加变量
              </Button>
            </div>
            <div
              v-if="formState.variableSchema.length === 0"
              class="text-muted-foreground text-xs"
            >
              未声明变量；若需使用 ${varName} 占位符，请先添加变量键名。
            </div>
            <div v-else class="flex flex-col gap-2">
              <div
                v-for="(row, index) in formState.variableSchema"
                :key="index"
                class="border-border bg-card grid grid-cols-1 gap-1.5 rounded border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_auto]"
              >
                <Input
                  v-model:value="row.key"
                  aria-label="变量键名"
                  class="font-mono"
                  :maxlength="64"
                  placeholder="键名如 orderNo"
                  size="small"
                />
                <Input
                  v-model:value="row.label"
                  aria-label="变量中文标签"
                  :maxlength="64"
                  placeholder="标签如 订单号"
                  size="small"
                />
                <Input
                  v-model:value="row.exampleValue"
                  aria-label="变量示例值"
                  :maxlength="500"
                  placeholder="预览示例值"
                  size="small"
                />
                <Input
                  v-model:value="row.defaultValue"
                  aria-label="变量默认值"
                  :maxlength="500"
                  placeholder="缺省默认值"
                  size="small"
                />
                <div class="flex items-center justify-end gap-1">
                  <Checkbox v-model:checked="row.required">必填</Checkbox>
                  <Button
                    aria-label="上移变量"
                    :disabled="index === 0"
                    size="small"
                    type="link"
                    @click="moveVariableRow(index, -1)"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:arrow-up" />
                    </template>
                  </Button>
                  <Button
                    aria-label="下移变量"
                    :disabled="index === formState.variableSchema.length - 1"
                    size="small"
                    type="link"
                    @click="moveVariableRow(index, 1)"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:arrow-down" />
                    </template>
                  </Button>
                  <Button
                    aria-label="删除变量"
                    danger
                    size="small"
                    type="link"
                    @click="removeVariableRow(index)"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="ep:delete" />
                    </template>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              标题 / 邮件主题
              <span v-if="requiresTitle" class="text-destructive">*</span>
            </label>
            <Input
              v-model:value="formState.titleTemplate"
              allow-clear
              data-testid="message-template-title-input"
              :maxlength="255"
              :placeholder="
                requiresTitle
                  ? '必填，支持 ${var} 占位符（禁止 CRLF 换行）'
                  : '可选，Markdown/文本消息标题'
              "
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">
              正文模板 <span class="text-destructive">*</span>
            </label>
            <TemplateVariableEditor
              v-model="formState.contentTemplate"
              :variables="formState.variableSchema"
              @validation-change="handleEditorValidationChange"
            />
            <Alert
              v-if="diagnosticIssues.length > 0"
              data-testid="message-template-var-diagnostic"
              role="alert"
              show-icon
              type="error"
              variant="outlined"
            >
              <template #title>
                <div class="flex flex-col gap-0.5 text-xs">
                  <span v-for="issue in diagnosticIssues" :key="issue">{{
                    issue
                  }}</span>
                </div>
              </template>
            </Alert>
          </div>

          <div
            v-if="formState.contentType === 'CARD'"
            class="border-border bg-muted/30 flex flex-col gap-2.5 rounded-md border p-3"
          >
            <div class="flex items-center justify-between">
              <span class="text-foreground text-xs font-semibold">
                交互卡片结构配置
              </span>
              <Button
                data-testid="message-template-add-card-btn"
                size="small"
                type="link"
                @click="addCardButton"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="ep:plus" />
                </template>
                添加动作按钮
              </Button>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  卡片主题色
                </label>
                <Select
                  v-model:value="formState.cardHeaderColor"
                  class="w-full"
                  :options="
                    CARD_HEADER_COLOR_OPTIONS.map((item) => ({ ...item }))
                  "
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  按钮排列
                </label>
                <Select
                  v-model:value="formState.cardBtnOrientation"
                  class="w-full"
                  :options="
                    CARD_BTN_ORIENTATION_OPTIONS.map((item) => ({ ...item }))
                  "
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  单行动文本
                </label>
                <Input
                  v-model:value="formState.cardSingleActionText"
                  allow-clear
                  placeholder="可选，如 查看工单"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <label class="text-foreground text-xs font-medium">
                  单行动链接
                </label>
                <Input
                  v-model:value="formState.cardSingleActionUrl"
                  allow-clear
                  placeholder="可选，https://..."
                />
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label class="text-foreground text-xs font-medium">
                卡片主图 URL
              </label>
              <Input
                v-model:value="formState.cardMainImageUrl"
                allow-clear
                placeholder="可选，https://... 图片地址"
              />
            </div>

            <div
              v-if="formState.cardButtons.length > 0"
              class="flex flex-col gap-2"
            >
              <div
                v-for="(btn, idx) in formState.cardButtons"
                :key="idx"
                class="border-border bg-card grid grid-cols-1 gap-1.5 rounded border p-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_130px_auto]"
              >
                <Input
                  v-model:value="btn.text"
                  aria-label="卡片按钮文案"
                  placeholder="按钮文案"
                  size="small"
                />
                <Input
                  v-model:value="btn.url"
                  aria-label="卡片按钮链接"
                  placeholder="https://... 跳转链接"
                  size="small"
                />
                <Select
                  v-model:value="btn.type"
                  aria-label="卡片按钮样式"
                  :options="CARD_BTN_TYPE_OPTIONS.map((opt) => ({ ...opt }))"
                  size="small"
                />
                <Button
                  aria-label="删除卡片按钮"
                  danger
                  size="small"
                  type="link"
                  @click="removeCardButton(idx)"
                >
                  <template #icon>
                    <IconifyIcon class="size-3.5" icon="ep:delete" />
                  </template>
                </Button>
              </div>
            </div>
          </div>

          <div
            v-if="isRobot || showPlatformSharedSwitch || !isEditMode"
            class="border-border bg-muted/30 grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-3"
          >
            <div v-if="isRobot" class="flex items-center justify-between gap-2">
              <span class="text-foreground text-xs font-medium">
                允许 @所有人
              </span>
              <Switch
                aria-label="允许触发 @所有人"
                :checked="formState.allowMentionAll === 1"
                @change="(val) => (formState.allowMentionAll = val ? 1 : 0)"
              />
            </div>

            <div
              v-if="showPlatformSharedSwitch"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-foreground text-xs font-medium">
                平台共享模板
              </span>
              <Switch
                aria-label="设为平台共享标准模板"
                :checked="formState.platformShared === 1"
                data-testid="message-template-platform-shared-switch"
                @change="(val) => (formState.platformShared = val ? 1 : 0)"
              />
            </div>

            <div
              v-if="!isEditMode"
              class="flex items-center justify-between gap-2"
            >
              <span class="text-foreground text-xs font-medium">
                初始状态
              </span>
              <Switch
                aria-label="模板初始启用状态"
                :checked="formState.status === 0"
                checked-children="启用"
                un-checked-children="停用"
                @change="(val) => (formState.status = val ? 0 : 1)"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <label class="text-foreground text-xs font-medium">备注说明</label>
            <TextArea
              v-model:value="formState.remark"
              :maxlength="500"
              placeholder="可选，描述模板适用业务场景"
              :rows="2"
              show-count
            />
          </div>
        </div>

        <section
          aria-label="后端权威预览面板"
          class="border-border bg-muted/30 flex min-w-0 flex-col gap-3 rounded-md border p-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-foreground m-0 text-sm font-semibold">
                后端实时权威预览
              </h3>
              <p class="text-muted-foreground m-0 mt-0.5 text-xs">
                调用后端权威转义与渲染引擎（HTML 强制沙箱隔离）
              </p>
            </div>
            <Button
              data-testid="message-template-preview-btn"
              :loading="previewLoading"
              size="small"
              type="primary"
              variant="outlined"
              @click="handlePreview"
            >
              <template #icon>
                <IconifyIcon class="size-3.5" icon="ep:view" />
              </template>
              权威预览
            </Button>
          </div>

          <div
            v-if="declaredKeys.length > 0"
            class="border-border bg-card flex flex-col gap-2 rounded-md border p-2.5"
          >
            <span class="text-muted-foreground text-xs font-medium">
              调试变量覆盖（留空将自动采用示例值 &gt; 默认值）
            </span>
            <div class="flex flex-col gap-1.5">
              <div
                v-for="row in formState.variableSchema.filter((item) =>
                  VARIABLE_KEY_PATTERN.test(item.key.trim()),
                )"
                :key="row.key"
                class="flex items-center gap-2"
              >
                <code
                  class="text-foreground w-24 shrink-0 truncate font-mono text-xs"
                >
                  {{ row.key.trim() }}
                </code>
                <Input
                  v-model:value="previewVariables[row.key.trim()]"
                  allow-clear
                  :aria-label="`调试变量 ${row.key.trim()}`"
                  :placeholder="
                    row.exampleValue ||
                    row.defaultValue ||
                    `输入 ${row.label || row.key}`
                  "
                  size="small"
                />
              </div>
            </div>
          </div>

          <Alert
            v-if="previewError"
            role="alert"
            show-icon
            :title="previewError"
            type="error"
            variant="outlined"
          />

          <div
            v-if="previewResult"
            aria-live="polite"
            class="flex min-w-0 flex-col gap-2.5"
            role="status"
          >
            <Alert
              v-if="previewResult.missingVariables.length > 0"
              data-testid="message-template-preview-missing"
              show-icon
              :title="`未解析变量（保留占位符）：${previewResult.missingVariables.join('、')}`"
              type="warning"
              variant="outlined"
            />

            <div
              v-if="previewResult.renderedSubject"
              class="border-border bg-card rounded-md border px-3 py-2 text-xs"
            >
              <span class="text-muted-foreground font-medium">
                主题 / 标题：
              </span>
              <span class="text-foreground">{{
                previewResult.renderedSubject
              }}</span>
            </div>

            <iframe
              v-if="formState.contentType === 'HTML'"
              class="border-border h-72 w-full rounded-md border bg-white"
              data-testid="message-template-preview-iframe"
              referrerpolicy="no-referrer"
              sandbox=""
              :srcdoc="previewResult.renderedContent"
              title="HTML 邮件安全预览"
            ></iframe>

            <pre
              v-else
              class="border-border bg-card text-foreground m-0 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border p-3 font-sans text-[13px] leading-relaxed"
              data-testid="message-template-preview-text"
              >{{ previewResult.renderedContent }}</pre>

            <div
              v-if="previewResult.renderedCard"
              class="border-border bg-card text-muted-foreground flex flex-col gap-1 rounded-md border p-2.5 text-xs"
            >
              <span>
                卡片主题色：{{ previewResult.renderedCard.headerColor }}
              </span>
              <span v-if="previewResult.renderedCard.singleActionText">
                单行动：{{ previewResult.renderedCard.singleActionText }}
                <template v-if="previewResult.renderedCard.singleActionUrl">
                  （{{ previewResult.renderedCard.singleActionUrl }}）
                </template>
              </span>
              <div
                v-if="(previewResult.renderedCard.buttons?.length ?? 0) > 0"
                class="flex flex-wrap gap-1.5 pt-1"
              >
                <Tag
                  v-for="(btn, idx) in previewResult.renderedCard.buttons"
                  :key="idx"
                >
                  {{ btn.text }} -> {{ btn.url }}
                </Tag>
              </div>
            </div>
          </div>

          <div
            v-else
            class="border-border bg-card text-muted-foreground flex flex-1 items-center justify-center rounded-md border border-dashed p-6 text-center text-xs"
          >
            点击右上角「权威预览」查看后端转义后的真实渲染结果
          </div>
        </section>
      </div>
    </div>

    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <Button :disabled="submitting" @click="() => drawerApi.close()">
          取消
        </Button>
        <Button
          v-if="!detailLoadFailed"
          data-testid="message-template-form-submit"
          :disabled="detailLoading"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          {{ isEditMode ? '保存修改' : '创建模板' }}
        </Button>
      </div>
    </template>
  </Drawer>
</template>
