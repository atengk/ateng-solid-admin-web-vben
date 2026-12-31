<script lang="ts" setup>
import type {
  PortalCategorySaveRequest,
  PortalCategoryType,
  PortalCategoryVO,
} from '../api/portal';

import { computed, reactive, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Drawer,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Switch,
  Table,
  Tag,
} from 'antdv-next';

import {
  createPortalCategoryApi,
  deletePortalCategoryApi,
  listPortalCategoriesApi,
  updatePortalCategoryApi,
} from '../api/portal';
import {
  flattenPortalCategoryOptions,
  PORTAL_CATEGORY_TYPE_LABELS,
  resolveLocalizedText,
  resolvePortalErrorMessage,
} from '../portal-helper';

/**
 * VBen 门户通用分类/文档目录管理抽屉：
 * 适配 6 类归属域（PRODUCT/CASE/NEWS/NOTICE/DOC/DOWNLOAD），支持多语种名称编辑、
 * 帮助文档多级父节点选择与删除在用分类时的 `131008` 拦截提示。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'PortalCategoryManageDrawer' });

const props = withDefaults(
  defineProps<{
    canManage?: boolean;
    defaultLocale?: string;
    enabledLocales?: string[];
    entryType: PortalCategoryType;
    open: boolean;
  }>(),
  {
    canManage: true,
    defaultLocale: 'zh-CN',
    enabledLocales: () => ['zh-CN', 'en-US'],
  },
);

const emit = defineEmits<{
  changed: [];
  'update:open': [value: boolean];
}>();

interface FlatCategoryRow {
  code: string;
  depth: number;
  id: string;
  nameI18n: Record<string, string>;
  parentId: string;
  raw: PortalCategoryVO;
  sort: number;
  status: 0 | 1;
}

const loading = ref(false);
const categories = ref<PortalCategoryVO[]>([]);
const modalOpen = ref(false);
const saving = ref(false);
const editingId = ref<null | string>(null);
const modalError = ref('');

const form = reactive<{
  code: string;
  descI18n: Record<string, string>;
  nameI18n: Record<string, string>;
  parentId: string;
  sort: number;
  status: boolean;
}>({
  code: '',
  descI18n: {},
  nameI18n: {},
  parentId: '0',
  sort: 10,
  status: true,
});

const locales = computed(() =>
  props.enabledLocales.length > 0 ? props.enabledLocales : ['zh-CN'],
);

const drawerTitle = computed(
  () => PORTAL_CATEGORY_TYPE_LABELS[props.entryType] || '分类管理',
);

const flatRows = computed<FlatCategoryRow[]>(() => {
  const rows: FlatCategoryRow[] = [];
  const walk = (nodes: PortalCategoryVO[], depth: number) => {
    for (const node of nodes) {
      rows.push({
        code: node.code,
        depth,
        id: node.id,
        nameI18n: node.nameI18n,
        parentId: node.parentId,
        raw: node,
        sort: node.sort,
        status: node.status,
      });
      if (node.children?.length) {
        walk(node.children, depth + 1);
      }
    }
  };
  walk(categories.value, 0);
  return rows;
});

const parentOptions = computed(() => [
  { label: '顶级目录 / 根分类', value: '0' },
  ...flattenPortalCategoryOptions(categories.value, props.defaultLocale)
    .filter((item) => item.id !== editingId.value)
    .map((item) => ({
      label: item.label,
      value: item.id,
    })),
]);

const columns = [
  { dataIndex: 'code', key: 'name', title: '分类名称' },
  { dataIndex: 'code', key: 'code', title: '编码', width: 140 },
  { dataIndex: 'sort', key: 'sort', title: '排序', width: 70 },
  { dataIndex: 'status', key: 'status', title: '状态', width: 80 },
  { key: 'actions', title: '操作', width: 140 },
];

async function fetchCategories(): Promise<void> {
  loading.value = true;
  try {
    categories.value = await listPortalCategoriesApi(props.entryType, true);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载分类列表失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate(parentId = '0'): void {
  editingId.value = null;
  modalError.value = '';
  form.code = '';
  form.parentId = parentId;
  form.sort = 10;
  form.status = true;
  form.nameI18n = {};
  form.descI18n = {};
  for (const locale of locales.value) {
    form.nameI18n[locale] = '';
    form.descI18n[locale] = '';
  }
  modalOpen.value = true;
}

function openEdit(row: PortalCategoryVO): void {
  editingId.value = row.id;
  modalError.value = '';
  form.code = row.code;
  form.parentId = row.parentId || '0';
  form.sort = row.sort ?? 10;
  form.status = row.status === 1;
  form.nameI18n = {};
  form.descI18n = {};
  for (const locale of locales.value) {
    form.nameI18n[locale] = row.nameI18n[locale] ?? '';
    form.descI18n[locale] = row.descI18n[locale] ?? '';
  }
  modalOpen.value = true;
}

async function handleSave(): Promise<void> {
  if (saving.value) {
    return;
  }
  modalError.value = '';
  const code = form.code.trim();
  const defaultName = (form.nameI18n[props.defaultLocale] ?? '').trim();
  if (!code) {
    modalError.value = '请输入分类唯一编码';
    return;
  }
  if (!defaultName) {
    modalError.value = `请输入默认语种（${props.defaultLocale}）分类名称`;
    return;
  }

  const payload: PortalCategorySaveRequest = {
    code,
    descI18n: { ...form.descI18n },
    entryType: props.entryType,
    nameI18n: { ...form.nameI18n },
    parentId: props.entryType === 'DOC' ? form.parentId || '0' : '0',
    sort: form.sort,
    status: form.status ? 1 : 0,
  };

  saving.value = true;
  try {
    if (editingId.value) {
      await updatePortalCategoryApi(editingId.value, payload);
      message.success('分类已更新');
    } else {
      await createPortalCategoryApi(payload);
      message.success('分类已新增');
    }
    modalOpen.value = false;
    await fetchCategories();
    emit('changed');
  } catch (error) {
    const errMsg = resolvePortalErrorMessage(error, '保存分类失败');
    modalError.value = errMsg;
    message.error(errMsg);
  } finally {
    saving.value = false;
  }
}

function handleDelete(row: PortalCategoryVO): void {
  const displayName =
    resolveLocalizedText(row.nameI18n, props.defaultLocale) || row.code;
  Modal.confirm({
    content: `确认删除「${displayName}」？若该分类下仍有子目录或已绑定内容/资料，系统将返回 131008 拒绝删除。`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除分类确认',
    async onOk() {
      try {
        await deletePortalCategoryApi(row.id);
        message.success('分类已删除');
        await fetchCategories();
        emit('changed');
      } catch (error) {
        message.error(
          resolvePortalErrorMessage(error, '删除分类失败，请检查是否仍被引用'),
        );
      }
    },
  });
}

watch(
  () => [props.open, props.entryType] as const,
  ([opened]) => {
    if (opened) {
      void fetchCategories();
    }
  },
  { immediate: true },
);
</script>

<template>
  <Drawer
    :open="props.open"
    :size="680"
    :title="drawerTitle"
    @close="emit('update:open', false)"
  >
    <div
      class="flex flex-col gap-3"
      data-testid="portal-category-manage-drawer"
    >
      <div class="flex items-center justify-between">
        <span class="text-muted-foreground text-xs">
          归属域：{{ props.entryType }}（删除仍在使用的分类将触发 131008 保护）
        </span>
        <Button
          v-if="props.canManage"
          data-testid="portal-category-add-btn"
          html-type="button"
          size="small"
          type="primary"
          @click="openCreate('0')"
        >
          <template #icon>
            <IconifyIcon class="size-3.5" icon="lucide:plus" />
          </template>
          新增分类
        </Button>
      </div>

      <Table
        bordered
        :columns="columns"
        :data-source="flatRows"
        :loading="loading"
        :locale="{ emptyText: '暂无分类数据' }"
        :pagination="false"
        row-key="id"
        size="small"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="text-foreground text-xs font-medium">
              {{
                `${'─ '.repeat((record as FlatCategoryRow).depth)}${resolveLocalizedText((record as FlatCategoryRow).nameI18n, props.defaultLocale) || (record as FlatCategoryRow).code}`
              }}
            </span>
          </template>
          <template v-else-if="column.key === 'code'">
            <span class="font-mono text-xs">
              {{ (record as FlatCategoryRow).code }}
            </span>
          </template>
          <template v-else-if="column.key === 'status'">
            <Tag
              :color="
                (record as FlatCategoryRow).status === 1 ? 'success' : 'default'
              "
            >
              {{ (record as FlatCategoryRow).status === 1 ? '启用' : '停用' }}
            </Tag>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div v-if="props.canManage" class="flex items-center gap-1">
              <Button
                v-if="props.entryType === 'DOC'"
                html-type="button"
                size="small"
                type="link"
                @click="openCreate((record as FlatCategoryRow).id)"
              >
                子目录
              </Button>
              <Button
                html-type="button"
                size="small"
                type="link"
                @click="openEdit((record as FlatCategoryRow).raw)"
              >
                编辑
              </Button>
              <Button
                danger
                html-type="button"
                size="small"
                type="link"
                @click="handleDelete((record as FlatCategoryRow).raw)"
              >
                删除
              </Button>
            </div>
          </template>
        </template>
      </Table>
    </div>

    <Modal
      :footer="null"
      :open="modalOpen"
      :title="editingId ? '编辑分类' : '新增分类'"
      :width="520"
      @cancel="modalOpen = false"
    >
      <div class="flex flex-col gap-3">
        <Alert
          v-if="modalError"
          role="alert"
          show-icon
          :title="modalError"
          type="error"
          variant="outlined"
        />

        <div v-if="props.entryType === 'DOC'" class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">上级目录</label>
          <Select v-model:value="form.parentId" :options="parentOptions" />
        </div>

        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">分类编码</label>
          <Input
            v-model:value="form.code"
            allow-clear
            data-testid="portal-category-code-input"
            placeholder="例如：cloud-suite"
          />
        </div>

        <div
          v-for="locale in locales"
          :key="locale"
          class="flex flex-col gap-1"
        >
          <label class="text-foreground text-xs font-medium">
            分类名称（{{ locale }}）
          </label>
          <Input
            v-model:value="form.nameI18n[locale]"
            allow-clear
            :data-testid="`portal-category-name-${locale}`"
            :placeholder="`输入 ${locale} 分类名称`"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">排序号</label>
            <InputNumber
              v-model:value="form.sort"
              class="w-full"
              :max="9999"
              :min="0"
            />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-foreground text-xs font-medium">启用状态</span>
            <div class="flex h-8 items-center">
              <Switch
                v-model:checked="form.status"
                checked-children="启用"
                un-checked-children="停用"
              />
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <Button html-type="button" @click="modalOpen = false">取消</Button>
          <Button
            data-testid="portal-category-save-btn"
            html-type="button"
            :loading="saving"
            type="primary"
            @click="handleSave"
          >
            保存分类
          </Button>
        </div>
      </div>
    </Modal>
  </Drawer>
</template>
