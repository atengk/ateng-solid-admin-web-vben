<script lang="ts" setup>
import type { I18nLanguageVO } from '../api/i18n';
import type {
  I18nExportScope,
  I18nJsonExportFormat,
  I18nMessageCategory,
} from '../i18n-helper';

import { reactive, ref, watch } from 'vue';

import {
  Button,
  Form,
  FormItem,
  message,
  Modal,
  Radio,
  RadioGroup,
  Select,
  SelectOption,
} from 'antdv-next';

import { exportI18nJsonApi } from '../api/i18n';
import {
  I18N_CATEGORY_OPTIONS,
  resolveUnhandledI18nErrorMessage,
} from '../i18n-helper';

/**
 * JSON 语言包导出配置弹窗（480px）：支持平铺/嵌套展开格式与生效全集/仅租户覆写范围导出。
 *
 * @author Ateng
 * @since 2026-12-17
 */
defineOptions({ name: 'I18nJsonExportModal' });

const props = defineProps<{
  /** 默认目标语种 */
  defaultLocaleCode?: string;
  /** 是否处于非平台租户作用域 */
  isTenantScope?: boolean;
  /** 可选语种清单 */
  languages: I18nLanguageVO[];
}>();

const open = defineModel<boolean>('open', { default: false });

const exporting = ref<boolean>(false);

const form = reactive({
  category: undefined as I18nMessageCategory | undefined,
  format: 'NESTED' as I18nJsonExportFormat,
  localeCode: '',
  scope: 'EFFECTIVE' as I18nExportScope,
});

watch(open, (opened) => {
  if (opened) {
    form.localeCode =
      props.defaultLocaleCode ||
      props.languages.find((item) => item.status === 0)?.localeCode ||
      'zh-CN';
    form.category = undefined;
    form.format = 'NESTED';
    form.scope = 'EFFECTIVE';
  }
});

async function handleExport(): Promise<void> {
  if (exporting.value || !form.localeCode) {
    return;
  }
  exporting.value = true;
  try {
    await exportI18nJsonApi({
      category: form.category || undefined,
      format: form.format,
      localeCode: form.localeCode,
      scope: form.scope,
    });
    message.success(`已导出 ${form.localeCode} JSON 语言包`);
    open.value = false;
  } catch (error) {
    const msg = resolveUnhandledI18nErrorMessage(
      error,
      '导出 JSON 语言包失败，请稍后重试',
    );
    if (msg) {
      message.error(msg);
    }
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <Modal
    v-model:open="open"
    destroy-on-hidden
    :footer="null"
    title="导出 JSON 语言包"
    width="480px"
  >
    <div class="flex flex-col gap-3 pt-1">
      <Form :model="form" layout="vertical">
        <FormItem label="导出语种">
          <Select v-model:value="form.localeCode" class="w-full">
            <SelectOption
              v-for="lang in languages"
              :key="lang.localeCode"
              :value="lang.localeCode"
            >
              {{ lang.displayName }} ({{ lang.localeCode }})
            </SelectOption>
          </Select>
        </FormItem>

        <FormItem label="筛选分类（可选）">
          <Select
            v-model:value="form.category"
            allow-clear
            class="w-full"
            placeholder="全部分类"
          >
            <SelectOption
              v-for="cat in I18N_CATEGORY_OPTIONS"
              :key="cat.value"
              :value="cat.value"
            >
              {{ cat.label }}
            </SelectOption>
          </Select>
        </FormItem>

        <FormItem label="输出结构格式">
          <RadioGroup v-model:value="form.format">
            <Radio value="NESTED">嵌套对象 (NESTED)</Radio>
            <Radio value="FLAT">扁平键值 (FLAT)</Radio>
          </RadioGroup>
        </FormItem>

        <FormItem label="导出数据范围">
          <RadioGroup v-model:value="form.scope">
            <Radio value="EFFECTIVE">当前生效合并包</Radio>
            <Radio value="OVERRIDE_ONLY">
              {{
                isTenantScope
                  ? '仅导出本租户覆写与专属词条'
                  : '仅导出当前作用域词条'
              }}
            </Radio>
          </RadioGroup>
        </FormItem>
      </Form>

      <div class="flex items-center justify-end gap-2 pt-2">
        <Button html-type="button" @click="open = false">取消</Button>
        <Button
          html-type="button"
          :loading="exporting"
          type="primary"
          @click="handleExport"
        >
          立即导出
        </Button>
      </div>
    </div>
  </Modal>
</template>
