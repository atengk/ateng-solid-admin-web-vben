<script lang="ts" setup>
import type {
  PortalDomainVO,
  PortalNavLinkType,
  PortalNavPosition,
  PortalNavSaveRequest,
  PortalNavVO,
  PortalRecipientOptionVO,
  PortalSiteAdminVO,
  PortalSiteI18nVO,
  PortalSiteUpdateRequest,
  PortalSocialLinkItem,
} from '../../api/portal';

import { computed, onMounted, reactive, ref } from 'vue';

import { useAccess } from '@vben/access';
import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import {
  Alert,
  Button,
  Input,
  InputNumber,
  message,
  Modal,
  Segmented,
  Select,
  Spin,
  Switch,
  Table,
  TabPane,
  Tabs,
  Tag,
  TextArea,
  Tooltip,
} from 'antdv-next';

import { useAuthStore } from '#/store';

import {
  bindPortalDomainApi,
  createPortalNavApi,
  deletePortalDomainApi,
  deletePortalNavApi,
  getPortalSiteApi,
  listPortalDomainsApi,
  listPortalNavsApi,
  listPortalRecipientsApi,
  reorderPortalNavsApi,
  setPortalPrimaryDomainApi,
  updatePortalDomainStatusApi,
  updatePortalNavApi,
  updatePortalSiteApi,
} from '../../api/portal';
import PortalMediaUploader from '../../components/portal-media-uploader.vue';
import {
  PORTAL_COLOR_MODE_OPTIONS,
  PORTAL_LOCALE_OPTIONS,
  PORTAL_NAV_LINK_TYPE_OPTIONS,
  PORTAL_PERMS,
  resolveLocalizedText,
  resolvePortalErrorMessage,
  validatePortalSafeUrl,
} from '../../portal-helper';

/**
 * VBen 门户站点配置视图（菜单 `70100`，`ext/portal/site/index`）：
 * 聚合基础品牌与多语种、备案联系与留资通知、独立域名管理（含主域名原子切换与多域名防误删保护）
 * 以及页头/页脚两级导航树 4 大工作区。
 *
 * @author Ateng
 * @since 2026-12-31
 */
defineOptions({ name: 'ExtPortalSite' });

const authStore = useAuthStore();
const { hasAccessByCodes } = useAccess();

const extensionEnabled = computed(() => authStore.hasExtension('portal'));
const canView = computed(() => hasAccessByCodes([PORTAL_PERMS.siteView]));
const canEdit = computed(() => hasAccessByCodes([PORTAL_PERMS.siteUpdate]));
const canManageDomains = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.domainManage]),
);
const canManageNavs = computed(() =>
  hasAccessByCodes([PORTAL_PERMS.navManage]),
);
const canListRecipients = computed(() =>
  hasAccessByCodes([
    PORTAL_PERMS.siteUpdate,
    PORTAL_PERMS.leadFollow,
    PORTAL_PERMS.leadList,
  ]),
);

const activeTab = ref<'basic' | 'compliance' | 'domains' | 'navs'>('basic');
const activeLocale = ref('zh-CN');
const loading = ref(false);
const savingSite = ref(false);
const siteMeta = ref<null | PortalSiteAdminVO>(null);

/* ==================== 1. 站点基础与备案表单 ==================== */

const siteForm = reactive<{
  contactEmail: string;
  contactPhone: string;
  darkLogoKey: string;
  darkLogoUrl: string;
  defaultColorMode: string;
  defaultLocale: string;
  enabledLocales: string[];
  faviconKey: string;
  faviconUrl: string;
  icpNumber: string;
  icpUrl: string;
  leadMessageReceivers: string[];
  leadMessageTemplateCode: string;
  leadNotifyUserIds: string[];
  logoKey: string;
  logoUrl: string;
  policeNumber: string;
  policeUrl: string;
  siteCode: string;
  socialLinks: PortalSocialLinkItem[];
  status: boolean;
  themePrimaryColor: string;
  translations: Record<string, PortalSiteI18nVO>;
}>({
  contactEmail: '',
  contactPhone: '',
  darkLogoKey: '',
  darkLogoUrl: '',
  defaultColorMode: 'system',
  defaultLocale: 'zh-CN',
  enabledLocales: ['zh-CN'],
  faviconKey: '',
  faviconUrl: '',
  icpNumber: '',
  icpUrl: '',
  leadMessageReceivers: [],
  leadMessageTemplateCode: '',
  leadNotifyUserIds: [],
  logoKey: '',
  logoUrl: '',
  policeNumber: '',
  policeUrl: '',
  siteCode: '',
  socialLinks: [],
  status: true,
  themePrimaryColor: '#2563eb',
  translations: {},
});

const recipients = ref<PortalRecipientOptionVO[]>([]);
const recipientsLoading = ref(false);

const recipientOptions = computed(() =>
  recipients.value.map((item) => ({
    label: item.nickname
      ? `${item.nickname} (${item.username})${item.deptName ? ` · ${item.deptName}` : ''}`
      : item.username,
    value: item.userId,
  })),
);

const enabledLocaleOptions = computed(() =>
  siteForm.enabledLocales.map((code) => ({
    label:
      PORTAL_LOCALE_OPTIONS.find((item) => item.value === code)?.label ?? code,
    value: code,
  })),
);

function ensureSiteTranslation(localeCode: string): PortalSiteI18nVO {
  if (!siteForm.translations[localeCode]) {
    siteForm.translations[localeCode] = {
      contactAddress: '',
      copyrightText: '',
      footerSummary: '',
      localeCode,
      seoDescription: '',
      seoKeywords: '',
      seoTitleSuffix: '',
      siteName: '',
      siteTagline: '',
      slogan: '',
    };
  }
  return siteForm.translations[localeCode];
}

const currentSiteTranslation = computed(() =>
  ensureSiteTranslation(activeLocale.value),
);

function applySite(site: PortalSiteAdminVO): void {
  siteMeta.value = site;
  siteForm.siteCode = site.siteCode || '';
  siteForm.status = site.status === 1;
  siteForm.defaultLocale = site.defaultLocale || 'zh-CN';
  siteForm.enabledLocales =
    site.enabledLocales.length > 0 ? [...site.enabledLocales] : ['zh-CN'];
  siteForm.themePrimaryColor = site.themePrimaryColor || '#2563eb';
  siteForm.defaultColorMode = site.defaultColorMode || 'system';
  siteForm.logoKey = site.logoKey ?? '';
  siteForm.logoUrl = site.logoUrl ?? '';
  siteForm.darkLogoKey = site.darkLogoKey ?? '';
  siteForm.darkLogoUrl = site.darkLogoUrl ?? '';
  siteForm.faviconKey = site.faviconKey ?? '';
  siteForm.faviconUrl = site.faviconUrl ?? '';
  siteForm.icpNumber = site.icpNumber ?? '';
  siteForm.icpUrl = site.icpUrl ?? '';
  siteForm.policeNumber = site.policeNumber ?? '';
  siteForm.policeUrl = site.policeUrl ?? '';
  siteForm.contactEmail = site.contactEmail ?? '';
  siteForm.contactPhone = site.contactPhone ?? '';
  siteForm.socialLinks = site.socialLinks.map((item) => ({ ...item }));
  siteForm.leadNotifyUserIds = [...site.leadNotifyUserIds];
  siteForm.leadMessageTemplateCode = site.leadMessageTemplateCode ?? '';
  siteForm.leadMessageReceivers = [...site.leadMessageReceivers];
  siteForm.translations = {};
  for (const locale of siteForm.enabledLocales) {
    const matched = site.translations.find(
      (item) => item.localeCode === locale,
    );
    siteForm.translations[locale] = {
      contactAddress: matched?.contactAddress ?? '',
      copyrightText: matched?.copyrightText ?? '',
      footerSummary: matched?.footerSummary ?? '',
      localeCode: locale,
      seoDescription: matched?.seoDescription ?? '',
      seoKeywords: matched?.seoKeywords ?? '',
      seoTitleSuffix: matched?.seoTitleSuffix ?? '',
      siteName: matched?.siteName ?? '',
      siteTagline: matched?.siteTagline ?? '',
      slogan: matched?.slogan ?? '',
    };
  }
  activeLocale.value = siteForm.defaultLocale;
}

function addSocialLink(): void {
  siteForm.socialLinks.push({ icon: 'lucide:globe', label: '', url: '' });
}

function removeSocialLink(index: number): void {
  siteForm.socialLinks.splice(index, 1);
}

async function fetchRecipients(keyword = ''): Promise<void> {
  if (!canListRecipients.value) {
    recipients.value = [];
    return;
  }
  recipientsLoading.value = true;
  try {
    recipients.value = await listPortalRecipientsApi(keyword, 50);
  } catch {
    recipients.value = [];
  } finally {
    recipientsLoading.value = false;
  }
}

async function handleSaveSite(): Promise<void> {
  if (!canEdit.value || savingSite.value) {
    return;
  }
  const defaultTr = ensureSiteTranslation(siteForm.defaultLocale);
  if (!defaultTr.siteName.trim()) {
    message.warning(`请填写默认语种（${siteForm.defaultLocale}）站点名称`);
    activeTab.value = 'basic';
    activeLocale.value = siteForm.defaultLocale;
    return;
  }
  for (const link of siteForm.socialLinks) {
    if (link.url.trim()) {
      const urlErr = validatePortalSafeUrl(link.url, false);
      if (urlErr) {
        message.warning(`社媒链接「${link.label || link.url}」${urlErr}`);
        return;
      }
    }
  }

  const enabledLocales = siteForm.enabledLocales.includes(
    siteForm.defaultLocale,
  )
    ? [...siteForm.enabledLocales]
    : [siteForm.defaultLocale, ...siteForm.enabledLocales];

  const payload: PortalSiteUpdateRequest = {
    contactEmail: siteForm.contactEmail.trim() || null,
    contactPhone: siteForm.contactPhone.trim() || null,
    darkLogoKey: siteForm.darkLogoKey.trim() || null,
    defaultColorMode: siteForm.defaultColorMode,
    defaultLocale: siteForm.defaultLocale,
    enabledLocales,
    faviconKey: siteForm.faviconKey.trim() || null,
    icpNumber: siteForm.icpNumber.trim() || null,
    icpUrl: siteForm.icpUrl.trim() || null,
    leadMessageReceivers: siteForm.leadMessageReceivers,
    leadMessageTemplateCode: siteForm.leadMessageTemplateCode.trim() || null,
    leadNotifyUserIds: siteForm.leadNotifyUserIds,
    logoKey: siteForm.logoKey.trim() || null,
    policeNumber: siteForm.policeNumber.trim() || null,
    policeUrl: siteForm.policeUrl.trim() || null,
    siteCode: siteForm.siteCode.trim() || undefined,
    socialLinks: siteForm.socialLinks.filter(
      (item) => item.label.trim() && item.url.trim(),
    ),
    status: siteForm.status ? 1 : 0,
    themePrimaryColor: siteForm.themePrimaryColor.trim() || null,
    translations: enabledLocales.map((locale) => {
      const tr = ensureSiteTranslation(locale);
      return {
        contactAddress: tr.contactAddress?.trim() || null,
        copyrightText: tr.copyrightText?.trim() || null,
        footerSummary: tr.footerSummary?.trim() || null,
        localeCode: locale,
        seoDescription: tr.seoDescription?.trim() || null,
        seoKeywords: tr.seoKeywords?.trim() || null,
        seoTitleSuffix: tr.seoTitleSuffix?.trim() || null,
        siteName: tr.siteName.trim(),
        siteTagline: tr.siteTagline?.trim() || null,
        slogan: tr.slogan?.trim() || null,
      };
    }),
  };

  savingSite.value = true;
  try {
    const updated = await updatePortalSiteApi(payload);
    applySite(updated);
    message.success('站点配置已保存并更新版本');
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '保存站点配置失败'));
  } finally {
    savingSite.value = false;
  }
}

/* ==================== 2. 独立域名管理 ==================== */

const domains = ref<PortalDomainVO[]>([]);
const domainsLoading = ref(false);
const domainModalOpen = ref(false);
const domainSaving = ref(false);
const domainForm = reactive({
  domain: '',
  primary: false,
  remark: '',
});

const domainColumns = [
  { dataIndex: 'domain', key: 'domain', title: '绑定域名' },
  { dataIndex: 'primary', key: 'primary', title: '主域名', width: 100 },
  { dataIndex: 'status', key: 'status', title: '状态', width: 100 },
  { dataIndex: 'remark', key: 'remark', title: '备注' },
  { key: 'actions', title: '操作', width: 220 },
];

async function fetchDomains(): Promise<void> {
  domainsLoading.value = true;
  try {
    domains.value = await listPortalDomainsApi();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载域名列表失败'));
  } finally {
    domainsLoading.value = false;
  }
}

async function handleBindDomain(): Promise<void> {
  if (domainSaving.value) {
    return;
  }
  const domain = domainForm.domain.trim().toLowerCase();
  if (!domain) {
    message.warning('请输入需要绑定的独立域名');
    return;
  }
  domainSaving.value = true;
  try {
    await bindPortalDomainApi({
      domain,
      primary: domainForm.primary,
      remark: domainForm.remark.trim() || null,
    });
    message.success('域名已绑定');
    domainModalOpen.value = false;
    domainForm.domain = '';
    domainForm.primary = false;
    domainForm.remark = '';
    await fetchDomains();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '绑定域名失败'));
  } finally {
    domainSaving.value = false;
  }
}

async function handleSetPrimaryDomain(row: PortalDomainVO): Promise<void> {
  try {
    await setPortalPrimaryDomainApi(row.id);
    message.success(`已将 ${row.domain} 设为主域名`);
    await fetchDomains();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '切换主域名失败'));
  }
}

async function handleToggleDomainStatus(
  row: PortalDomainVO,
  checked: boolean,
): Promise<void> {
  try {
    await updatePortalDomainStatusApi(row.id, checked ? 1 : 0);
    message.success(checked ? '域名已启用' : '域名已停用');
    await fetchDomains();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '更新域名状态失败'));
  }
}

function isPrimaryDeleteBlocked(row: PortalDomainVO): boolean {
  return row.primary && domains.value.length > 1;
}

function handleDeleteDomain(row: PortalDomainVO): void {
  if (isPrimaryDeleteBlocked(row)) {
    message.warning(
      '当前站点仍绑定其他域名，请先将其他域名切换为主域名后再删除原主域名',
    );
    return;
  }
  Modal.confirm({
    content: `确认解绑并删除独立域名「${row.domain}」？`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除域名确认',
    async onOk() {
      try {
        await deletePortalDomainApi(row.id);
        message.success('域名已解绑');
        await fetchDomains();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除域名失败'));
      }
    },
  });
}

/* ==================== 3. 页头/页脚两级导航树 ==================== */

const navPosition = ref<PortalNavPosition>('HEADER');
const navTree = ref<PortalNavVO[]>([]);
const navsLoading = ref(false);
const navModalOpen = ref(false);
const navSaving = ref(false);
const editingNavId = ref<null | string>(null);

const navForm = reactive<{
  linkType: PortalNavLinkType;
  linkUrl: string;
  openNewTab: boolean;
  parentId: string;
  sort: number;
  titleI18n: Record<string, string>;
  visible: boolean;
}>({
  linkType: 'INTERNAL',
  linkUrl: '',
  openNewTab: false,
  parentId: '0',
  sort: 10,
  titleI18n: {},
  visible: true,
});

interface FlatNavRow {
  depth: number;
  id: string;
  indexInSiblings: number;
  parentId: string;
  raw: PortalNavVO;
  siblings: PortalNavVO[];
}

const flatNavRows = computed<FlatNavRow[]>(() => {
  const rows: FlatNavRow[] = [];
  navTree.value.forEach((root, idx) => {
    rows.push({
      depth: 0,
      id: root.id,
      indexInSiblings: idx,
      parentId: '0',
      raw: root,
      siblings: navTree.value,
    });
    root.children.forEach((child, childIdx) => {
      rows.push({
        depth: 1,
        id: child.id,
        indexInSiblings: childIdx,
        parentId: root.id,
        raw: child,
        siblings: root.children,
      });
    });
  });
  return rows;
});

const navColumns = [
  { key: 'title', title: '导航标题' },
  { key: 'linkType', title: '类型', width: 100 },
  { key: 'linkUrl', title: '链接目标' },
  { key: 'visible', title: '可见', width: 80 },
  { key: 'actions', title: '操作', width: 260 },
];

async function fetchNavs(): Promise<void> {
  navsLoading.value = true;
  try {
    navTree.value = await listPortalNavsApi(navPosition.value);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载导航树失败'));
  } finally {
    navsLoading.value = false;
  }
}

function openCreateNav(parentId = '0'): void {
  editingNavId.value = null;
  navForm.parentId = parentId;
  navForm.linkType = 'INTERNAL';
  navForm.linkUrl = '';
  navForm.openNewTab = false;
  navForm.sort = 10;
  navForm.visible = true;
  navForm.titleI18n = {};
  for (const locale of siteForm.enabledLocales) {
    navForm.titleI18n[locale] = '';
  }
  navModalOpen.value = true;
}

function openEditNav(nav: PortalNavVO): void {
  editingNavId.value = nav.id;
  navForm.parentId = nav.parentId || '0';
  navForm.linkType = (nav.linkType as PortalNavLinkType) || 'INTERNAL';
  navForm.linkUrl = nav.linkUrl ?? '';
  navForm.openNewTab = nav.openNewTab;
  navForm.sort = nav.sort ?? 10;
  navForm.visible = nav.visible;
  navForm.titleI18n = {};
  for (const locale of siteForm.enabledLocales) {
    navForm.titleI18n[locale] = nav.titleI18n[locale] ?? '';
  }
  navModalOpen.value = true;
}

async function handleSaveNav(): Promise<void> {
  if (navSaving.value) {
    return;
  }
  const defaultTitle = (navForm.titleI18n[siteForm.defaultLocale] ?? '').trim();
  if (!defaultTitle) {
    message.warning(`请输入默认语种（${siteForm.defaultLocale}）导航标题`);
    return;
  }
  if (navForm.linkType !== 'GROUP') {
    const urlErr = validatePortalSafeUrl(navForm.linkUrl, true);
    if (urlErr) {
      message.warning(urlErr);
      return;
    }
  }
  const payload: PortalNavSaveRequest = {
    linkType: navForm.linkType,
    linkUrl: navForm.linkType === 'GROUP' ? null : navForm.linkUrl.trim(),
    openNewTab: navForm.openNewTab,
    parentId: navForm.parentId || '0',
    position: navPosition.value,
    sort: navForm.sort,
    titleI18n: { ...navForm.titleI18n },
    visible: navForm.visible,
  };
  navSaving.value = true;
  try {
    if (editingNavId.value) {
      await updatePortalNavApi(editingNavId.value, payload);
      message.success('导航节点已更新');
    } else {
      await createPortalNavApi(payload);
      message.success('导航节点已新增');
    }
    navModalOpen.value = false;
    await fetchNavs();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '保存导航节点失败'));
  } finally {
    navSaving.value = false;
  }
}

async function handleMoveNav(row: FlatNavRow, delta: -1 | 1): Promise<void> {
  const targetIdx = row.indexInSiblings + delta;
  if (targetIdx < 0 || targetIdx >= row.siblings.length) {
    return;
  }
  const reordered = [...row.siblings];
  const [moved] = reordered.splice(row.indexInSiblings, 1);
  if (!moved) {
    return;
  }
  reordered.splice(targetIdx, 0, moved);
  try {
    await reorderPortalNavsApi(
      reordered.map((item, idx) => ({ id: item.id, sort: (idx + 1) * 10 })),
    );
    message.success('导航排序已更新');
    await fetchNavs();
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '调整导航排序失败'));
  }
}

function handleDeleteNav(nav: PortalNavVO): void {
  const title =
    resolveLocalizedText(nav.titleI18n, siteForm.defaultLocale) ||
    nav.title ||
    nav.id;
  Modal.confirm({
    content: `确认删除导航节点「${title}」？`,
    okText: '确认删除',
    okType: 'danger',
    title: '删除导航确认',
    async onOk() {
      try {
        await deletePortalNavApi(nav.id);
        message.success('导航节点已删除');
        await fetchNavs();
      } catch (error) {
        message.error(resolvePortalErrorMessage(error, '删除导航节点失败'));
      }
    },
  });
}

/* ==================== 4. 初始化装载 ==================== */

async function loadAll(): Promise<void> {
  if (!extensionEnabled.value || !canView.value) {
    return;
  }
  loading.value = true;
  try {
    const [site] = await Promise.all([
      getPortalSiteApi(),
      fetchDomains(),
      fetchNavs(),
      fetchRecipients(),
    ]);
    applySite(site);
  } catch (error) {
    message.error(resolvePortalErrorMessage(error, '加载站点配置失败'));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadAll();
});
</script>

<template>
  <Page auto-content-height>
    <div
      class="bg-card border-border flex h-full flex-col gap-4 overflow-y-auto rounded-lg border p-4"
      data-testid="ext-portal-site-page"
    >
      <Alert
        v-if="!extensionEnabled"
        show-icon
        title="当前租户尚未启用「门户管理 (portal)」扩展能力。"
        type="warning"
        variant="outlined"
      />

      <Alert
        v-else-if="!canView"
        show-icon
        title="您当前缺少站点配置查看权限（ext:portal:site:view）。"
        type="warning"
        variant="outlined"
      />

      <Spin v-else :spinning="loading">
        <div class="flex flex-col gap-4">
          <!-- 顶部站点概览与在线状态 -->
          <div
            class="border-border bg-muted/25 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
          >
            <div class="flex flex-wrap items-center gap-3">
              <span class="text-foreground text-sm font-semibold">
                企业官网与多租户门户站点配置
              </span>
              <Tag v-if="siteMeta" color="blue">
                {{ siteMeta.siteCode || 'default' }} · v{{
                  siteMeta.siteVersion
                }}
              </Tag>
              <Tag :color="siteForm.status ? 'success' : 'warning'">
                {{ siteForm.status ? '正常在线' : '维护下线' }}
              </Tag>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <div class="flex items-center gap-2 text-xs">
                <span class="text-muted-foreground">站点状态</span>
                <Switch
                  v-model:checked="siteForm.status"
                  checked-children="在线"
                  data-testid="portal-site-status-switch"
                  :disabled="!canEdit"
                  un-checked-children="维护"
                />
              </div>

              <Button
                v-if="
                  canEdit &&
                  (activeTab === 'basic' || activeTab === 'compliance')
                "
                data-testid="portal-site-save-btn"
                html-type="button"
                :loading="savingSite"
                type="primary"
                @click="handleSaveSite"
              >
                <template #icon>
                  <IconifyIcon class="size-3.5" icon="lucide:save" />
                </template>
                保存站点配置
              </Button>
            </div>
          </div>

          <Tabs v-model:active-key="activeTab">
            <!-- Tab 1: 基础品牌与多语种 -->
            <TabPane key="basic" tab="基础品牌与多语种">
              <div class="flex flex-col gap-4 pt-2">
                <div class="grid grid-cols-1 gap-3 md:grid-cols-4">
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      站点标识 (siteCode)
                    </label>
                    <Input
                      v-model:value="siteForm.siteCode"
                      data-testid="portal-site-code-input"
                      :disabled="!canEdit"
                      placeholder="例如：main-site"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      启用语种列表
                    </label>
                    <Select
                      v-model:value="siteForm.enabledLocales"
                      :disabled="!canEdit"
                      mode="multiple"
                      :options="PORTAL_LOCALE_OPTIONS"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      默认语种
                    </label>
                    <Select
                      v-model:value="siteForm.defaultLocale"
                      :disabled="!canEdit"
                      :options="enabledLocaleOptions"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      默认色模与主题色
                    </label>
                    <div class="flex items-center gap-2">
                      <Select
                        v-model:value="siteForm.defaultColorMode"
                        class="flex-1"
                        :disabled="!canEdit"
                        :options="PORTAL_COLOR_MODE_OPTIONS"
                      />
                      <Input
                        v-model:value="siteForm.themePrimaryColor"
                        class="w-28"
                        :disabled="!canEdit"
                        placeholder="#2563eb"
                      />
                    </div>
                  </div>
                </div>

                <!-- 品牌 Logo 素材 -->
                <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div
                    class="border-border flex flex-col gap-1 rounded-md border p-3"
                  >
                    <span class="text-foreground text-xs font-medium">
                      浅色主 Logo
                    </span>
                    <PortalMediaUploader
                      v-model="siteForm.logoKey"
                      v-model:preview-url="siteForm.logoUrl"
                      compact
                      :disabled="!canEdit"
                      folder="site"
                      test-id="portal-site-logo"
                    />
                  </div>
                  <div
                    class="border-border flex flex-col gap-1 rounded-md border p-3"
                  >
                    <span class="text-foreground text-xs font-medium">
                      暗色模式 Logo
                    </span>
                    <PortalMediaUploader
                      v-model="siteForm.darkLogoKey"
                      v-model:preview-url="siteForm.darkLogoUrl"
                      compact
                      :disabled="!canEdit"
                      folder="site"
                      test-id="portal-site-dark-logo"
                    />
                  </div>
                  <div
                    class="border-border flex flex-col gap-1 rounded-md border p-3"
                  >
                    <span class="text-foreground text-xs font-medium">
                      站点图标 Favicon
                    </span>
                    <PortalMediaUploader
                      v-model="siteForm.faviconKey"
                      v-model:preview-url="siteForm.faviconUrl"
                      compact
                      :disabled="!canEdit"
                      folder="site"
                      test-id="portal-site-favicon"
                    />
                  </div>
                </div>

                <!-- 多语种站点文案 -->
                <div class="border-border rounded-md border p-3">
                  <Tabs v-model:active-key="activeLocale" size="small">
                    <TabPane
                      v-for="locale in siteForm.enabledLocales"
                      :key="locale"
                      :tab="
                        locale === siteForm.defaultLocale
                          ? `${locale} (默认)`
                          : locale
                      "
                    />
                  </Tabs>

                  <div class="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        站点名称
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.siteName"
                        data-testid="portal-site-name-input"
                        :disabled="!canEdit"
                        placeholder="例如：阿腾云原生企业官网"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        副标题 / Tagline
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.siteTagline"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        品牌口号 (Slogan)
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.slogan"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        SEO 标题后缀
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.seoTitleSuffix"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        SEO 关键词
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.seoKeywords"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        公司联系地址
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.contactAddress"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1 md:col-span-2">
                      <label class="text-foreground text-xs font-medium">
                        SEO 站点描述
                      </label>
                      <TextArea
                        v-model:value="currentSiteTranslation.seoDescription"
                        :disabled="!canEdit"
                        :rows="2"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        页脚版权声明
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.copyrightText"
                        :disabled="!canEdit"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        页脚简介
                      </label>
                      <Input
                        v-model:value="currentSiteTranslation.footerSummary"
                        :disabled="!canEdit"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </TabPane>

            <!-- Tab 2: 备案联系与留资通知 -->
            <TabPane key="compliance" tab="备案联系与留资通知">
              <div class="flex flex-col gap-4 pt-2">
                <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      ICP 备案号
                    </label>
                    <Input
                      v-model:value="siteForm.icpNumber"
                      :disabled="!canEdit"
                      placeholder="例如：渝ICP备2026000001号"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      ICP 备案跳转链接
                    </label>
                    <Input
                      v-model:value="siteForm.icpUrl"
                      :disabled="!canEdit"
                      placeholder="https://beian.miit.gov.cn/"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      公安联网备案号
                    </label>
                    <Input
                      v-model:value="siteForm.policeNumber"
                      :disabled="!canEdit"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      公安备案链接
                    </label>
                    <Input
                      v-model:value="siteForm.policeUrl"
                      :disabled="!canEdit"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      商务联系邮箱
                    </label>
                    <Input
                      v-model:value="siteForm.contactEmail"
                      :disabled="!canEdit"
                    />
                  </div>
                  <div class="flex flex-col gap-1">
                    <label class="text-foreground text-xs font-medium">
                      商务联系电话
                    </label>
                    <Input
                      v-model:value="siteForm.contactPhone"
                      :disabled="!canEdit"
                    />
                  </div>
                </div>

                <!-- 留资通知接收人配置 -->
                <div
                  class="border-border bg-muted/20 flex flex-col gap-3 rounded-md border p-3"
                >
                  <div class="text-foreground text-xs font-semibold">
                    新商机留资双通道提醒配置
                  </div>
                  <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        站内信提醒接收人（本租户在职员工）
                      </label>
                      <Select
                        v-model:value="siteForm.leadNotifyUserIds"
                        :disabled="!canEdit"
                        :filter-option="false"
                        :loading="recipientsLoading"
                        mode="multiple"
                        :options="recipientOptions"
                        placeholder="搜索并选择在职接收员工"
                        show-search
                        @search="fetchRecipients"
                      />
                    </div>
                    <div class="flex flex-col gap-1">
                      <label class="text-foreground text-xs font-medium">
                        外部消息模板编码（ext-message 选填）
                      </label>
                      <Input
                        v-model:value="siteForm.leadMessageTemplateCode"
                        :disabled="!canEdit"
                        placeholder="例如：PORTAL_NEW_LEAD"
                      />
                    </div>
                    <div class="flex flex-col gap-1 md:col-span-2">
                      <label class="text-foreground text-xs font-medium">
                        外部渠道接收人标识（手机号/邮箱/Webhook，回车分隔）
                      </label>
                      <Select
                        v-model:value="siteForm.leadMessageReceivers"
                        :disabled="!canEdit"
                        mode="tags"
                        placeholder="输入后回车添加"
                      />
                    </div>
                  </div>
                </div>

                <!-- 社媒链接 -->
                <div
                  class="border-border flex flex-col gap-2 rounded-md border p-3"
                >
                  <div class="flex items-center justify-between">
                    <span class="text-foreground text-xs font-semibold">
                      社交媒体与生态链接
                    </span>
                    <Button
                      v-if="canEdit"
                      html-type="button"
                      size="small"
                      @click="addSocialLink"
                    >
                      新增社媒链接
                    </Button>
                  </div>
                  <div
                    v-for="(item, idx) in siteForm.socialLinks"
                    :key="idx"
                    class="grid grid-cols-1 gap-2 sm:grid-cols-12"
                  >
                    <Input
                      v-model:value="item.label"
                      class="sm:col-span-3"
                      :disabled="!canEdit"
                      placeholder="名称（如 GitHub）"
                    />
                    <Input
                      v-model:value="item.icon"
                      class="sm:col-span-3"
                      :disabled="!canEdit"
                      placeholder="图标标识"
                    />
                    <Input
                      v-model:value="item.url"
                      class="sm:col-span-5"
                      :disabled="!canEdit"
                      placeholder="https://..."
                    />
                    <Button
                      v-if="canEdit"
                      class="sm:col-span-1"
                      danger
                      html-type="button"
                      size="small"
                      type="link"
                      @click="removeSocialLink(idx)"
                    >
                      移除
                    </Button>
                  </div>
                </div>
              </div>
            </TabPane>

            <!-- Tab 3: 独立域名管理 -->
            <TabPane key="domains" tab="独立域名管理">
              <div class="flex flex-col gap-3 pt-2">
                <div class="flex items-center justify-between">
                  <span class="text-muted-foreground text-xs">
                    每个站点仅允许唯一权威主域名；当绑定多个域名时，须先切换主域名再删除原主域名（131006
                    保护）。
                  </span>
                  <Button
                    v-if="canManageDomains"
                    data-testid="portal-domain-add-btn"
                    html-type="button"
                    size="small"
                    type="primary"
                    @click="domainModalOpen = true"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="lucide:plus" />
                    </template>
                    绑定独立域名
                  </Button>
                </div>

                <Table
                  bordered
                  :columns="domainColumns"
                  :data-source="domains"
                  :loading="domainsLoading"
                  :locale="{ emptyText: '暂未绑定独立域名' }"
                  :pagination="false"
                  row-key="id"
                  size="small"
                >
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'domain'">
                      <span class="font-mono text-xs font-medium">
                        {{ (record as PortalDomainVO).domain }}
                      </span>
                    </template>
                    <template v-else-if="column.key === 'primary'">
                      <Tag
                        v-if="(record as PortalDomainVO).primary"
                        color="blue"
                      >
                        主域名
                      </Tag>
                      <span v-else class="text-muted-foreground text-xs">
                        备选
                      </span>
                    </template>
                    <template v-else-if="column.key === 'status'">
                      <Switch
                        :checked="(record as PortalDomainVO).status === 1"
                        :disabled="!canManageDomains"
                        size="small"
                        @change="
                          (checked) =>
                            handleToggleDomainStatus(
                              record as PortalDomainVO,
                              Boolean(checked),
                            )
                        "
                      />
                    </template>
                    <template v-else-if="column.key === 'actions'">
                      <div
                        v-if="canManageDomains"
                        class="flex items-center gap-1"
                      >
                        <Button
                          v-if="!(record as PortalDomainVO).primary"
                          :data-testid="`portal-domain-set-primary-${(record as PortalDomainVO).id}`"
                          html-type="button"
                          size="small"
                          type="link"
                          @click="
                            handleSetPrimaryDomain(record as PortalDomainVO)
                          "
                        >
                          设为主域名
                        </Button>
                        <Tooltip
                          :title="
                            isPrimaryDeleteBlocked(record as PortalDomainVO)
                              ? '站点存在其他域名时禁止直接删除主域名，请先切换主域名'
                              : ''
                          "
                        >
                          <Button
                            danger
                            :data-testid="`portal-domain-delete-${(record as PortalDomainVO).id}`"
                            :disabled="
                              isPrimaryDeleteBlocked(record as PortalDomainVO)
                            "
                            html-type="button"
                            size="small"
                            type="link"
                            @click="
                              handleDeleteDomain(record as PortalDomainVO)
                            "
                          >
                            删除
                          </Button>
                        </Tooltip>
                      </div>
                    </template>
                  </template>
                </Table>
              </div>
            </TabPane>

            <!-- Tab 4: 页头与页脚两级导航树 -->
            <TabPane key="navs" tab="页头与页脚导航树">
              <div class="flex flex-col gap-3 pt-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <Segmented
                    v-model:value="navPosition"
                    :options="[
                      { label: '页头主导航 (HEADER)', value: 'HEADER' },
                      { label: '页脚导航组 (FOOTER)', value: 'FOOTER' },
                    ]"
                    @change="fetchNavs"
                  />
                  <Button
                    v-if="canManageNavs"
                    data-testid="portal-nav-add-root-btn"
                    html-type="button"
                    size="small"
                    type="primary"
                    @click="openCreateNav('0')"
                  >
                    <template #icon>
                      <IconifyIcon class="size-3.5" icon="lucide:plus" />
                    </template>
                    新增一级导航
                  </Button>
                </div>

                <Table
                  bordered
                  :columns="navColumns"
                  :data-source="flatNavRows"
                  :loading="navsLoading"
                  :locale="{ emptyText: '当前位置暂无导航配置' }"
                  :pagination="false"
                  row-key="id"
                  size="small"
                >
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'title'">
                      <span class="text-xs font-medium">
                        {{
                          `${(record as FlatNavRow).depth > 0 ? '└─ ' : ''}${resolveLocalizedText((record as FlatNavRow).raw.titleI18n, siteForm.defaultLocale) || (record as FlatNavRow).raw.title || '--'}`
                        }}
                      </span>
                    </template>
                    <template v-else-if="column.key === 'linkType'">
                      <Tag color="default">
                        {{ (record as FlatNavRow).raw.linkType }}
                      </Tag>
                    </template>
                    <template v-else-if="column.key === 'linkUrl'">
                      <span class="font-mono text-xs">
                        {{ (record as FlatNavRow).raw.linkUrl || '--' }}
                      </span>
                    </template>
                    <template v-else-if="column.key === 'visible'">
                      <Tag
                        :color="
                          (record as FlatNavRow).raw.visible
                            ? 'success'
                            : 'default'
                        "
                      >
                        {{
                          (record as FlatNavRow).raw.visible ? '显示' : '隐藏'
                        }}
                      </Tag>
                    </template>
                    <template v-else-if="column.key === 'actions'">
                      <div
                        v-if="canManageNavs"
                        class="flex flex-wrap items-center gap-1"
                      >
                        <Button
                          v-if="(record as FlatNavRow).depth === 0"
                          html-type="button"
                          size="small"
                          type="link"
                          @click="openCreateNav((record as FlatNavRow).id)"
                        >
                          加子项
                        </Button>
                        <Button
                          :disabled="
                            (record as FlatNavRow).indexInSiblings === 0
                          "
                          html-type="button"
                          size="small"
                          type="link"
                          @click="handleMoveNav(record as FlatNavRow, -1)"
                        >
                          上移
                        </Button>
                        <Button
                          :disabled="
                            (record as FlatNavRow).indexInSiblings >=
                            (record as FlatNavRow).siblings.length - 1
                          "
                          html-type="button"
                          size="small"
                          type="link"
                          @click="handleMoveNav(record as FlatNavRow, 1)"
                        >
                          下移
                        </Button>
                        <Button
                          html-type="button"
                          size="small"
                          type="link"
                          @click="openEditNav((record as FlatNavRow).raw)"
                        >
                          编辑
                        </Button>
                        <Button
                          danger
                          html-type="button"
                          size="small"
                          type="link"
                          @click="handleDeleteNav((record as FlatNavRow).raw)"
                        >
                          删除
                        </Button>
                      </div>
                    </template>
                  </template>
                </Table>
              </div>
            </TabPane>
          </Tabs>
        </div>
      </Spin>
    </div>

    <!-- 绑定独立域名弹窗 -->
    <Modal
      :footer="null"
      :open="domainModalOpen"
      title="绑定独立域名"
      :width="480"
      @cancel="domainModalOpen = false"
    >
      <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">域名</label>
          <Input
            v-model:value="domainForm.domain"
            data-testid="portal-domain-input"
            placeholder="例如：www.example.com"
          />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <span class="text-foreground font-medium">同时设为权威主域名</span>
          <Switch v-model:checked="domainForm.primary" size="small" />
        </div>
        <div class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">备注</label>
          <Input v-model:value="domainForm.remark" placeholder="选填说明" />
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <Button html-type="button" @click="domainModalOpen = false">
            取消
          </Button>
          <Button
            data-testid="portal-domain-submit-btn"
            html-type="button"
            :loading="domainSaving"
            type="primary"
            @click="handleBindDomain"
          >
            确认绑定
          </Button>
        </div>
      </div>
    </Modal>

    <!-- 新增/编辑导航弹窗 -->
    <Modal
      :footer="null"
      :open="navModalOpen"
      :title="editingNavId ? '编辑导航节点' : '新增导航节点'"
      :width="520"
      @cancel="navModalOpen = false"
    >
      <div class="flex flex-col gap-3">
        <div
          v-for="locale in siteForm.enabledLocales"
          :key="locale"
          class="flex flex-col gap-1"
        >
          <label class="text-foreground text-xs font-medium">
            导航标题（{{ locale }}）
          </label>
          <Input
            v-model:value="navForm.titleI18n[locale]"
            :placeholder="`输入 ${locale} 导航展示名`"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">链接类型</label>
            <Select
              v-model:value="navForm.linkType"
              :options="PORTAL_NAV_LINK_TYPE_OPTIONS"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-foreground text-xs font-medium">排序号</label>
            <InputNumber
              v-model:value="navForm.sort"
              class="w-full"
              :max="9999"
              :min="0"
            />
          </div>
        </div>
        <div v-if="navForm.linkType !== 'GROUP'" class="flex flex-col gap-1">
          <label class="text-foreground text-xs font-medium">目标路径</label>
          <Input
            v-model:value="navForm.linkUrl"
            placeholder="站内 /products 或外部 https://..."
          />
        </div>
        <div class="flex items-center gap-6 text-xs">
          <div class="flex items-center gap-2">
            <span>新标签页打开</span>
            <Switch v-model:checked="navForm.openNewTab" size="small" />
          </div>
          <div class="flex items-center gap-2">
            <span>前台可见</span>
            <Switch v-model:checked="navForm.visible" size="small" />
          </div>
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <Button html-type="button" @click="navModalOpen = false">取消</Button>
          <Button
            data-testid="portal-nav-submit-btn"
            html-type="button"
            :loading="navSaving"
            type="primary"
            @click="handleSaveNav"
          >
            保存导航
          </Button>
        </div>
      </div>
    </Modal>
  </Page>
</template>
