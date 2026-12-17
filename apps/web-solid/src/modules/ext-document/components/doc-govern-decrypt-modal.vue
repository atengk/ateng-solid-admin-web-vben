<script lang="ts" setup>
import type {
  DocOperationResultVO,
  DocumentRetentionPolicy,
} from '../api/document';

import { computed, ref, watch } from 'vue';

import { useAccess } from '@vben/access';

import {
  Alert,
  Button,
  Checkbox,
  InputPassword,
  message,
  Modal,
  Select,
  SelectOption,
} from 'antdv-next';

import { decryptDocPdfApi, DOC_PERMS } from '../api/document';
import {
  resolveDocErrorMessage,
  RETENTION_POLICY_OPTIONS,
} from '../document-helper';

/**
 * 独立高危「PDF 去密导出」二次确认弹层：
 * 强制输入源 PDF 口令并显式勾选风险确认，产物与调用全程记入不可篡改台账与审计日志。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'DocGovernDecryptModal' });

const props = defineProps<{
  /** 当前输入源可读名称。 */
  sourceLabel: string;
  /** 可选已有记录 ID（与 uploadToken 二选一）。 */
  sourceRecordId?: string;
  /** 可选已上传会话令牌（与 sourceRecordId 二选一）。 */
  uploadToken?: string;
}>();

const emit = defineEmits<{
  completed: [result: DocOperationResultVO];
}>();

const open = defineModel<boolean>('open', { default: false });

const { hasAccessByCodes } = useAccess();
const canUsePermanent = computed(() =>
  hasAccessByCodes([DOC_PERMS.RECORD_PERMANENT]),
);

const sourcePassword = ref('');
const retentionPolicy = ref<DocumentRetentionPolicy>('STANDARD');
const riskConfirmed = ref(false);
const submitting = ref(false);
const errorMessage = ref('');

function resetState(): void {
  sourcePassword.value = '';
  retentionPolicy.value = 'STANDARD';
  riskConfirmed.value = false;
  errorMessage.value = '';
}

async function handleSubmit(): Promise<void> {
  if (submitting.value) {
    return;
  }
  if (!props.uploadToken && !props.sourceRecordId) {
    errorMessage.value = '请先在工作台上传待去密 PDF 或选择已有 PDF 记录';
    return;
  }
  if (!sourcePassword.value.trim()) {
    errorMessage.value =
      '请输入源 PDF 正确口令（仅用于本次内存解密，绝不落库）';
    return;
  }
  if (!riskConfirmed.value) {
    errorMessage.value = '请先勾选确认知晓高危去密导出风险并同意写入审计日志';
    return;
  }

  submitting.value = true;
  errorMessage.value = '';
  try {
    const result = await decryptDocPdfApi({
      retentionPolicy: retentionPolicy.value,
      sourcePassword: sourcePassword.value,
      sourceRecordId: props.uploadToken ? undefined : props.sourceRecordId,
      uploadToken: props.uploadToken || undefined,
    });
    message.success('已完成 PDF 去密导出并记录不可篡改高危审计台账');
    open.value = false;
    emit('completed', result);
  } catch (error) {
    errorMessage.value = resolveDocErrorMessage(
      error,
      'PDF 去密导出失败，请核对口令后重试',
    );
  } finally {
    submitting.value = false;
  }
}

watch(open, (opened) => {
  if (opened) {
    resetState();
  } else {
    sourcePassword.value = '';
  }
});
</script>

<template>
  <Modal
    v-model:open="open"
    :footer="null"
    title="高危操作：PDF 去密导出"
    width="520px"
  >
    <div class="flex flex-col gap-3" data-testid="doc-govern-decrypt-dialog">
      <Alert
        :closable="false"
        show-icon
        title="去密导出将移除 PDF 全部打开口令与权限限制，生成明文无保护副本。本次操作与操作人身份将永久记录于不可篡改台账。"
        type="error"
      />

      <Alert
        v-if="errorMessage"
        :closable="false"
        show-icon
        :title="errorMessage"
        type="warning"
      />

      <div class="text-muted-foreground text-xs">
        目标文档：<strong class="text-foreground">{{
          sourceLabel || '未指定'
        }}</strong>
      </div>

      <div class="flex flex-col gap-1">
        <label class="text-foreground text-xs font-medium" for="decrypt-pwd">
          源 PDF 口令 *
        </label>
        <InputPassword
          id="decrypt-pwd"
          v-model:value="sourcePassword"
          autocomplete="new-password"
          placeholder="请输入源文档打开口令或管理口令"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-foreground text-xs font-medium">产物保留策略</span>
        <Select v-model:value="retentionPolicy" class="w-full">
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

      <Checkbox v-model:checked="riskConfirmed">
        <span class="text-xs">
          我已知晓移除保护的风险，并确认本次操作写入不可篡改台账供合规审计。
        </span>
      </Checkbox>

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button html-type="button" @click="open = false">取消</Button>
        <Button
          danger
          :disabled="!riskConfirmed"
          html-type="button"
          :loading="submitting"
          type="primary"
          @click="handleSubmit"
        >
          确认去密导出
        </Button>
      </div>
    </div>
  </Modal>
</template>
