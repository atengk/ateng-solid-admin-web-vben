<script lang="ts" setup>
import type {
  DocCapabilitiesVO,
  DocTemplateDetailVO,
  DocTemplateFieldSchema,
  DocumentRetentionPolicy,
  DocumentTemplateType,
} from '../api/document';

import { computed, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  message,
  RadioButton,
  RadioGroup,
  Select,
  SelectOption,
  Skeleton,
  Switch,
  Tag,
  TextArea,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  createDocTemplateApi,
  DOC_PERMS,
  getDocTemplateDetailApi,
  updateDocTemplateApi,
} from '../api/document';
import {
  FIELD_RENDER_KIND_OPTIONS,
  formatDocFileSize,
  resolveDocErrorMessage,
  RETENTION_POLICY_OPTIONS,
  validateTemplateUploadFile,
} from '../document-helper';

/**
 * VBen 文档模板新建上传与变量 Schema 编辑抽屉（660px）：
 * 新建上传（≤ 5MB .docx/.pdf）后自动切换至编辑态回显服务端逆向抽取的变量清单，
 * 平台共享模板仅平台默认租户（tenantId === '0'）可勾选；禁任何表达式脚本字段。
 *
 * @author Ateng
 * @since 2026-12-17
 */
export interface DocTemplateFormDrawerData {
  capabilities: DocCapabilitiesVO;
  mode: 'create' | 'edit';
  templateId?: string;
}

defineOptions({ name: 'DocTemplateFormDrawer' });

const emit = defineEmits<{
  saved: [];
}>();

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const internalMode = ref<'create' | 'edit'>('create');
const maxTemplateBytes = ref(5 * 1024 * 1024);
const loading = ref(false);
const errorMessage = ref('');
const activeDetail = ref<DocTemplateDetailVO | null>(null);
const selectedFile = ref<File | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);
let loadSeq = 0;

const canUsePermanent = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_PERMANENT]),
);
const canTogglePlatformShared = computed(
  () => authStore.profile?.tenantId === '0',
);

const form = reactive<{
  category: string;
  defaultRetentionPolicy: DocumentRetentionPolicy;
  description: string;
  fieldSchema: DocTemplateFieldSchema[];
  platformShared: boolean;
  templateCode: string;
  templateName: string;
  templateType: DocumentTemplateType;
}>({
  category: '',
  defaultRetentionPolicy: 'STANDARD',
  description: '',
  fieldSchema: [],
  platformShared: false,
  templateCode: '',
  templateName: '',
  templateType: 'WORD_DOCX',
});

function resetForm(): void {
  internalMode.value = 'create';
  activeDetail.value = null;
  selectedFile.value = null;
  errorMessage.value = '';
  form.templateCode = '';
  form.templateName = '';
  form.templateType = 'WORD_DOCX';
  form.category = '';
  form.description = '';
  form.defaultRetentionPolicy = 'STANDARD';
  form.platformShared = false;
  form.fieldSchema = [];
}

function hydrateDetail(detail: DocTemplateDetailVO): void {
  activeDetail.value = detail;
  internalMode.value = 'edit';
  form.templateCode = detail.templateCode;
  form.templateName = detail.templateName;
  form.templateType = detail.templateType;
  form.category = detail.category ?? '';
  form.description = detail.description ?? '';
  form.defaultRetentionPolicy = detail.defaultRetentionPolicy;
  form.platformShared = Boolean(detail.platformShared);
  form.fieldSchema = (detail.fieldSchema ?? []).map((item) => ({
    childFields: item.childFields
      ? item.childFields.map((child) => ({ ...child }))
      : [],
    defaultValue: item.defaultValue ?? '',
    exampleValue: item.exampleValue ?? '',
    label: item.label ?? '',
    name: item.name,
    renderKind: item.renderKind ?? 'TEXT',
    required: Boolean(item.required),
  }));
}

async function loadTemplateDetail(templateId: string): Promise<void> {
  const currentSeq = ++loadSeq;
  loading.value = true;
  errorMessage.value = '';
  try {
    const detail = await getDocTemplateDetailApi(templateId);
    if (currentSeq !== loadSeq) {
      return;
    }
    hydrateDetail(detail);
  } catch (error) {
    if (currentSeq !== loadSeq) {
      return;
    }
    errorMessage.value = resolveDocErrorMessage(
      error,
      '读取文档模板详情失败，请稍后重试',
    );
  } finally {
    if (currentSeq === loadSeq) {
      loading.value = false;
    }
  }
}

function triggerFilePick(): void {
  fileInputRef.value?.click();
}

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  const msg = validateTemplateUploadFile(file, maxTemplateBytes.value);
  if (msg) {
    errorMessage.value = msg;
    return;
  }
  errorMessage.value = '';
  selectedFile.value = file;
  form.templateType = file.name.toLowerCase().endsWith('.pdf')
    ? 'PDF_FORM'
    : 'WORD_DOCX';
}

function addChildField(parent: DocTemplateFieldSchema): void {
  if (!parent.childFields) {
    parent.childFields = [];
  }
  parent.childFields.push({
    label: '',
    name: '',
    renderKind: 'TEXT',
    required: false,
  });
}

function removeChildField(parent: DocTemplateFieldSchema, index: number): void {
  parent.childFields?.splice(index, 1);
}

const [Drawer, drawerApi] = useVbenDrawer<DocTemplateFormDrawerData>({
  class: 'w-[660px]',
  destroyOnClose: true,
  onConfirm: async () => {
    errorMessage.value = '';
    if (!form.templateName.trim()) {
      errorMessage.value = '请填写模板显示名称';
      return;
    }

    drawerApi.lock();
    try {
      if (internalMode.value === 'create') {
        if (!form.templateCode.trim()) {
          errorMessage.value = '请填写租户内唯一模板编码';
          return;
        }
        if (!selectedFile.value) {
          errorMessage.value = '请先上传 .docx 或 .pdf 模板源文件';
          return;
        }
        const fd = new FormData();
        fd.append('file', selectedFile.value);
        fd.append('templateCode', form.templateCode.trim());
        fd.append('templateName', form.templateName.trim());
        fd.append('templateType', form.templateType);
        if (form.category.trim()) {
          fd.append('category', form.category.trim());
        }
        if (form.description.trim()) {
          fd.append('description', form.description.trim());
        }
        fd.append('defaultRetentionPolicy', form.defaultRetentionPolicy);
        if (canTogglePlatformShared.value && form.platformShared) {
          fd.append('platformShared', 'true');
        }
        const created = await createDocTemplateApi(fd);
        hydrateDetail(created);
        drawerApi.setState({ title: '编辑文档模板与变量 Schema' });
        message.success(
          `模板创建成功，已自动提取 ${created.fieldSchema?.length ?? 0} 个变量，可继续完善字段标签与渲染策略`,
        );
        emit('saved');
        return;
      }

      if (!activeDetail.value?.id) {
        return;
      }
      const updated = await updateDocTemplateApi(activeDetail.value.id, {
        category: form.category.trim() || undefined,
        defaultRetentionPolicy: form.defaultRetentionPolicy,
        description: form.description.trim() || undefined,
        fieldSchema: form.fieldSchema.map((field) => ({
          childFields:
            field.renderKind === 'LOOP_ROW' ||
            field.renderKind === 'LOOP_COLUMN'
              ? (field.childFields ?? [])
                  .filter((c) => c.name.trim())
                  .map((c) => ({
                    label: c.label?.trim() || c.name.trim(),
                    name: c.name.trim(),
                    renderKind: 'TEXT' as const,
                    required: false,
                  }))
              : undefined,
          defaultValue: field.defaultValue?.trim() || undefined,
          exampleValue: field.exampleValue?.trim() || undefined,
          label: field.label?.trim() || field.name,
          name: field.name,
          renderKind: field.renderKind ?? 'TEXT',
          required: Boolean(field.required),
        })),
        platformShared: canTogglePlatformShared.value
          ? form.platformShared
          : undefined,
        templateName: form.templateName.trim(),
        version: activeDetail.value.version,
      });
      hydrateDetail(updated);
      message.success('模板元数据与变量 Schema 已保存');
      emit('saved');
      drawerApi.close();
    } catch (error) {
      errorMessage.value = resolveDocErrorMessage(
        error,
        internalMode.value === 'create'
          ? '上传新建文档模板失败'
          : '保存模板配置失败',
      );
    } finally {
      drawerApi.unlock();
    }
  },
  onOpenChange: async (isOpen) => {
    if (!isOpen) {
      loadSeq += 1;
      resetForm();
      return;
    }
    const data = drawerApi.getData() as DocTemplateFormDrawerData | undefined;
    resetForm();
    if (!data) {
      return;
    }
    maxTemplateBytes.value = data.capabilities.maxTemplateBytes;
    internalMode.value = data.mode;
    drawerApi.setState({
      title:
        data.mode === 'create' ? '新建文档模板' : '编辑文档模板与变量 Schema',
    });
    if (data.mode === 'edit' && data.templateId) {
      await loadTemplateDetail(data.templateId);
    }
  },
  title: '新建文档模板',
});
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4" data-testid="doc-tpl-drawer">
      <Skeleton v-if="loading" active :paragraph="{ rows: 8 }" />
      <template v-else>
        <Alert
          v-if="errorMessage"
          :closable="false"
          show-icon
          :title="errorMessage"
          type="error"
        />

        <div
          v-if="internalMode === 'edit' && activeDetail"
          class="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-foreground font-mono font-semibold">{{
              activeDetail.templateCode
            }}</span>
            <Tag color="processing">v{{ activeDetail.templateRevision }}</Tag>
            <Tag>{{ activeDetail.originalFilename }}</Tag>
          </div>
          <span class="text-muted-foreground tabular-nums">
            {{ formatDocFileSize(activeDetail.fileSize) }}
          </span>
        </div>

        <div class="flex flex-col gap-3">
          <div v-if="internalMode === 'create'" class="flex flex-col gap-1.5">
            <span class="text-foreground text-xs font-medium">
              模板源文件（.docx / .pdf ≤ 5MB）*
            </span>
            <input
              ref="fileInputRef"
              accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              class="sr-only"
              type="file"
              @change="handleFileChange"
            />
            <button
              class="border-border bg-muted/20 hover:border-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-4 py-5 text-xs transition-colors"
              type="button"
              @click="triggerFilePick"
            >
              <IconifyIcon
                class="text-muted-foreground size-5"
                icon="ep:upload-filled"
              />
              <span v-if="selectedFile" class="text-foreground font-medium">
                {{ selectedFile.name }}（{{
                  formatDocFileSize(selectedFile.size)
                }}）
              </span>
              <span v-else class="text-muted-foreground">
                点击选择本地 Word (.docx) 或 PDF 表单 (.pdf) 模板文件
              </span>
            </button>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium" for="tpl-code">
                模板编码 *
              </label>
              <Input
                id="tpl-code"
                v-model:value="form.templateCode"
                class="font-mono"
                :disabled="internalMode === 'edit'"
                placeholder="例如 contract_sales_v1"
              />
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium" for="tpl-name">
                模板名称 *
              </label>
              <Input
                id="tpl-name"
                v-model:value="form.templateName"
                placeholder="请输入模板显示名称"
              />
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-foreground text-xs font-medium">模板类型</span>
              <RadioGroup
                v-model:value="form.templateType"
                :disabled="internalMode === 'edit'"
                size="small"
              >
                <RadioButton value="WORD_DOCX">Word (.docx)</RadioButton>
                <RadioButton value="PDF_FORM">PDF 表单</RadioButton>
              </RadioGroup>
            </div>

            <div class="flex flex-col gap-1">
              <label class="text-foreground text-xs font-medium" for="tpl-cat">
                业务分类
              </label>
              <Input
                id="tpl-cat"
                v-model:value="form.category"
                placeholder="例如 合同协议 / 证明函"
              />
            </div>

            <div class="flex flex-col gap-1">
              <span class="text-foreground text-xs font-medium">
                默认产物保留策略
              </span>
              <Select
                v-model:value="form.defaultRetentionPolicy"
                class="w-full"
              >
                <SelectOption
                  v-for="item in RETENTION_POLICY_OPTIONS"
                  :key="item.value"
                  :disabled="item.value === 'PERMANENT' && !canUsePermanent"
                  :value="item.value"
                >
                  {{ item.label }}
                </SelectOption>
              </Select>
            </div>

            <div v-if="canTogglePlatformShared" class="flex flex-col gap-1">
              <span class="text-foreground text-xs font-medium">
                平台共享只读模板
              </span>
              <div class="flex h-8 items-center gap-2">
                <Switch v-model:checked="form.platformShared" />
                <span class="text-muted-foreground text-xs">
                  开启后租户仅可克隆或套打
                </span>
              </div>
            </div>
          </div>

          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium" for="tpl-desc">
              用途说明
            </label>
            <TextArea
              id="tpl-desc"
              v-model:value="form.description"
              :rows="2"
              placeholder="简述模板适用场景与必填变量说明"
            />
          </div>
        </div>

        <div v-if="internalMode === 'edit'" class="flex flex-col gap-3">
          <div
            class="border-border flex items-center justify-between border-b pb-2"
          >
            <h2 class="text-foreground m-0 text-sm font-semibold">
              变量元数据 Schema
            </h2>
            <Tag>共 {{ form.fieldSchema.length }} 项</Tag>
          </div>

          <p
            v-if="form.fieldSchema.length === 0"
            class="text-muted-foreground m-0 text-xs"
          >
            当前模板未提取到动态占位符或 AcroForm 域，直接套打将输出原样文档。
          </p>

          <div
            v-for="(field, idx) in form.fieldSchema"
            :key="`${field.name}-${idx}`"
            class="border-border bg-muted/20 flex flex-col gap-2 rounded-md border p-3"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-foreground font-mono text-xs font-semibold">
                {{ field.name }}
              </span>
              <div class="flex items-center gap-2">
                <span class="text-muted-foreground text-xs">必填</span>
                <Switch
                  :checked="Boolean(field.required)"
                  size="small"
                  @change="
                    (checked) => {
                      field.required = Boolean(checked);
                    }
                  "
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                v-model:value="field.label"
                placeholder="中文展示标签"
                size="small"
              />
              <Select
                v-model:value="field.renderKind"
                placeholder="渲染策略"
                size="small"
              >
                <SelectOption
                  v-for="opt in FIELD_RENDER_KIND_OPTIONS"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </SelectOption>
              </Select>
              <Input
                v-model:value="field.defaultValue"
                :disabled="
                  field.renderKind === 'IMAGE' ||
                  field.renderKind === 'FLOATING_SEAL'
                "
                :placeholder="
                  field.renderKind === 'IMAGE' ||
                  field.renderKind === 'FLOATING_SEAL'
                    ? '印章字段运行时下拉绑定 sealId'
                    : '默认值（可选）'
                "
                size="small"
              />
              <Input
                v-model:value="field.exampleValue"
                :disabled="
                  field.renderKind === 'IMAGE' ||
                  field.renderKind === 'FLOATING_SEAL'
                "
                placeholder="示例值（可选）"
                size="small"
              />
            </div>

            <div
              v-if="
                field.renderKind === 'LOOP_ROW' ||
                field.renderKind === 'LOOP_COLUMN'
              "
              class="border-border flex flex-col gap-1.5 border-t pt-2"
            >
              <div class="flex items-center justify-between">
                <span class="text-muted-foreground text-xs">
                  循环明细子字段
                </span>
                <Button
                  html-type="button"
                  size="small"
                  type="link"
                  @click="addChildField(field)"
                >
                  + 新增列字段
                </Button>
              </div>
              <div
                v-for="(child, cIdx) in field.childFields ?? []"
                :key="cIdx"
                class="flex items-center gap-2"
              >
                <Input
                  v-model:value="child.name"
                  class="font-mono"
                  placeholder="列键名"
                  size="small"
                />
                <Input
                  v-model:value="child.label"
                  placeholder="列标题"
                  size="small"
                />
                <Button
                  danger
                  html-type="button"
                  size="small"
                  type="link"
                  @click="removeChildField(field, cIdx)"
                >
                  移除
                </Button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </Drawer>
</template>
