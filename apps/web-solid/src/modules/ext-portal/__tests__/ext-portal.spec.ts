import type {
  PortalBlockAdminVO,
  PortalDocTreeNodeVO,
  PortalDomainVO,
  PortalDownloadAdminVO,
  PortalEntryAdminVO,
  PortalLeadDetailVO,
  PortalLeadPageItemVO,
  PortalSiteAdminVO,
} from '../api/portal';

import type { AdminProfileVO } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, h, nextTick } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { initStores, useAccessStore } from '@vben/stores';

import { message } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminApiError, createPageResult, requestClient } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useAuthStore, useTenantStore } from '#/store';

import { uploadPortalDownloadStreamApi } from '../api/portal';
import PortalBlockFormDrawer from '../components/portal-block-form-drawer.vue';
import PortalEntryFormDrawer from '../components/portal-entry-form-drawer.vue';
import PortalMarkdownEditor from '../components/portal-markdown-editor.vue';
import extPortalDescriptor from '../index';
import {
  createDefaultPortalBlockConfig,
  createDefaultPortalBlockContent,
  PORTAL_DOWNLOAD_MAX_BYTES,
  PORTAL_ERROR_CODES,
  PORTAL_ERROR_TIPS,
  PORTAL_IMAGE_MAX_BYTES,
  PORTAL_PERMS,
  renderSafePortalMarkdownFragment,
  renderSafePortalMarkdownHtml,
  resolvePortalErrorMessage,
  validatePortalBlockContent,
  validatePortalBlockPayload,
  validatePortalDownloadFile,
  validatePortalImageFile,
  validatePortalSafeUrl,
} from '../portal-helper';
import ExtPortalBlocksView from '../views/blocks/index.vue';
import ExtPortalDocsView from '../views/docs/index.vue';
import ExtPortalDownloadsView from '../views/downloads/index.vue';
import ExtPortalEntriesView from '../views/entries/index.vue';
import ExtPortalLeadsView from '../views/leads/index.vue';
import ExtPortalSiteView from '../views/site/index.vue';

/**
 * VBen 端 `ext-portal`（菜单 70000~70605）自发现模块、6 视图核心交互、
 * 安全双栏 Markdown XSS 清洗、5MB 禁 SVG 图片上传与 50MB 原始流直传离线单测（#463）。
 *
 * @author Ateng
 * @since 2026-12-31
 */

const ALL_PORTAL_PERMS = Object.values(PORTAL_PERMS);

function createProfile(
  overrides: Partial<AdminProfileVO> = {},
): AdminProfileVO {
  return {
    avatar: '',
    enabledExtensions: ['portal'],
    nickname: '门户运营管理员',
    passwordNeedsChange: false,
    permissions: ALL_PORTAL_PERMS,
    roles: ['super_admin'],
    tenantEnabled: true,
    tenantId: '0',
    tenantName: '平台默认租户',
    userId: '10001',
    username: 'superadmin',
    ...overrides,
  };
}

function createSampleSite(): PortalSiteAdminVO {
  return {
    contactEmail: 'contact@example.com',
    contactPhone: '400-800-9000',
    darkLogoKey: null,
    darkLogoUrl: null,
    defaultColorMode: 'system',
    defaultLocale: 'zh-CN',
    enabledLocales: ['zh-CN', 'en-US'],
    faviconKey: null,
    faviconUrl: null,
    icpNumber: '渝ICP备2026000001号',
    icpUrl: 'https://beian.miit.gov.cn/',
    id: '90071992547470101',
    leadMessageReceivers: [],
    leadMessageTemplateCode: null,
    leadNotifyUserIds: ['10001'],
    logoKey: 'portal/site/logo.png',
    logoUrl: 'https://cdn.example.com/portal/site/logo.png',
    policeNumber: null,
    policeUrl: null,
    primaryDomain: 'www.example.com',
    siteCode: 'main-site',
    siteVersion: 3,
    socialLinks: [],
    status: 1,
    tenantId: '0',
    themePrimaryColor: '#2563eb',
    translations: [
      {
        contactAddress: '重庆市渝北区',
        copyrightText: '© 2026 Ateng Solid',
        footerSummary: '企业级多租户全端框架',
        localeCode: 'zh-CN',
        seoDescription: '企业官网',
        seoKeywords: 'ateng,solid',
        seoTitleSuffix: ' | Ateng Solid',
        siteName: 'Ateng Solid 官网',
        siteTagline: '稳定高效的开源底座',
        slogan: '开箱即用',
      },
    ],
    updateTime: '2026-12-31 10:00:00',
  };
}

function createSampleDomains(): PortalDomainVO[] {
  return [
    {
      createTime: '2026-12-30 10:00:00',
      domain: 'www.example.com',
      id: '90071992547470111',
      primary: true,
      remark: '主官网域名',
      siteId: '90071992547470101',
      status: 1,
      updateTime: '2026-12-30 10:00:00',
    },
    {
      createTime: '2026-12-30 10:05:00',
      domain: 'portal.example.com',
      id: '90071992547470112',
      primary: false,
      remark: '备用域名',
      siteId: '90071992547470101',
      status: 1,
      updateTime: '2026-12-30 10:05:00',
    },
  ];
}

function createSampleBlocks(): PortalBlockAdminVO[] {
  return [
    {
      blockCode: 'home-hero-main',
      blockType: 'hero',
      config: {},
      createTime: '2026-12-30 10:00:00',
      enabled: 1,
      id: '90071992547470201',
      pageKey: 'HOME',
      siteId: '90071992547470101',
      sort: 10,
      status: 'PUBLISHED',
      translations: [
        {
          content: {
            primaryCta: { href: '/contact', label: '预约演示' },
          },
          localeCode: 'zh-CN',
          subtitle: '企业级开源底座',
          title: '下一代多租户应用架构',
        },
      ],
      updateTime: '2026-12-30 10:00:00',
    },
    {
      blockCode: 'home-stats-kpi',
      blockType: 'stats',
      config: {},
      createTime: '2026-12-30 10:10:00',
      enabled: 1,
      id: '90071992547470202',
      pageKey: 'HOME',
      siteId: '90071992547470101',
      sort: 20,
      status: 'DRAFT',
      translations: [
        {
          content: {
            items: [{ label: '企业客户', suffix: '+', value: '500' }],
          },
          localeCode: 'zh-CN',
          subtitle: '核心运营指标',
          title: '值得信赖的生产级能力',
        },
      ],
      updateTime: '2026-12-30 10:10:00',
    },
  ];
}

function createSampleEntry(): PortalEntryAdminVO {
  return {
    availableLocales: ['zh-CN', 'en-US'],
    categoryId: '90071992547470300',
    categoryName: '云原生套件',
    coverKey: null,
    coverUrl: null,
    createTime: '2026-12-30 11:00:00',
    defaultTitle: 'Ateng Solid 企业开发平台',
    entryType: 'PRODUCT',
    extra: {},
    id: '90071992547470301',
    isFeatured: 1,
    isPinned: 0,
    publishTime: null,
    slug: 'solid-enterprise-platform',
    sort: 10,
    status: 'DRAFT',
    translations: [
      {
        contentMd: '# 产品介绍\n\n安全可控的开源架构。',
        extraI18n: {},
        localeCode: 'zh-CN',
        seoDescription: null,
        seoKeywords: null,
        seoTitle: null,
        summary: '企业级多租户全端框架',
        title: 'Ateng Solid 企业开发平台',
      },
    ],
    updateTime: '2026-12-30 11:00:00',
    viewCount: 128,
  };
}

function createSampleDocTree(): PortalDocTreeNodeVO[] {
  return [
    {
      categoryId: '90071992547470400',
      children: [],
      code: 'getting-started',
      docs: [
        {
          availableLocales: ['zh-CN'],
          categoryId: '90071992547470400',
          id: '90071992547470401',
          slug: 'quick-start',
          sort: 10,
          status: 'PUBLISHED',
          title: '5 分钟快速入门',
        },
      ],
      name: '快速入门',
      nameI18n: { 'zh-CN': '快速入门' },
      parentId: '0',
      sort: 10,
      status: 1,
    },
  ];
}

function createSampleDownload(): PortalDownloadAdminVO {
  return {
    categoryId: '90071992547470500',
    categoryName: '架构白皮书',
    coverKey: null,
    coverUrl: null,
    createTime: '2026-12-30 12:00:00',
    defaultTitle: '多租户安全架构白皮书',
    downloadCount: 42,
    fileExt: 'pdf',
    fileKey: 'portal/downloads/whitepaper.pdf',
    fileName: 'solid-whitepaper-v2.pdf',
    fileSize: 2 * 1024 * 1024,
    id: '90071992547470501',
    sort: 10,
    status: 1,
    summaryI18n: { 'zh-CN': '全面解读零侵入扩展架构' },
    titleI18n: { 'zh-CN': '多租户安全架构白皮书' },
    updateTime: '2026-12-30 12:00:00',
    versionLabel: 'v2.0',
  };
}

function createSampleLeadRow(): PortalLeadPageItemVO {
  return {
    assigneeName: '销售顾问',
    assigneeUserId: '10002',
    companyName: '星海科技',
    contactName: '林经理',
    createTime: '2026-12-31 09:00:00',
    email: 'li***@star.com',
    id: '90071992547470601',
    lastFollowTime: '2026-12-31 09:30:00',
    leadType: 'DEMO',
    phone: '138****8000',
    productEntryId: null,
    productSlug: null,
    sourceLocale: 'zh-CN',
    sourcePage: '/contact',
    status: 'NEW',
  };
}

function createSampleLeadDetail(): PortalLeadDetailVO {
  return {
    assigneeName: '销售顾问',
    assigneeUserId: '10002',
    clientIp: '10.20.30.40',
    companyName: '星海科技',
    contactName: '林经理',
    createTime: '2026-12-31 09:00:00',
    email: 'lin@star.com',
    id: '90071992547470601',
    lastFollowTime: '2026-12-31 09:30:00',
    leadType: 'DEMO',
    logs: [
      {
        actionType: 'CREATE',
        content: '客户官网提交演示预约',
        createTime: '2026-12-31 09:00:00',
        fromStatus: null,
        id: '90071992547470691',
        operatorName: '系统',
        operatorUserId: null,
        toStatus: 'NEW',
      },
    ],
    phone: '13800138000',
    productEntryId: null,
    productSlug: null,
    requirement: '希望了解私有化多租户部署方案',
    sourceLocale: 'zh-CN',
    sourcePage: '/contact',
    status: 'NEW',
    updateTime: '2026-12-31 09:30:00',
    utmCampaign: 'launch',
    utmMedium: 'organic',
    utmSource: 'github',
  };
}

function collectFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === '__tests__' || entry === 'dist') {
        continue;
      }
      result.push(...collectFiles(full));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(full);
    }
  }
  return result;
}

async function flushUi(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
    await nextTick();
  }
}

async function mountWithVben(
  rootComponent: Parameters<typeof createApp>[0],
  options: {
    enabledExtensions?: string[];
    permissions?: string[];
    props?: Record<string, unknown>;
    roles?: string[];
  } = {},
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: { render: () => h('div') }, path: '/' }],
  });
  await router.push('/');
  await router.isReady();

  const app = createApp(rootComponent, options.props);
  await initStores(app, {
    namespace: `ext-portal-${Date.now()}-${Math.random()}`,
  });
  await setupI18n(app);
  app.use(router);
  registerAccessDirective(app);

  const accessStore = useAccessStore();
  accessStore.setAccessCodes(options.permissions ?? ALL_PORTAL_PERMS);
  accessStore.setAccessToken('valid-token');

  const authStore = useAuthStore();
  authStore.profile = createProfile({
    enabledExtensions: options.enabledExtensions ?? ['portal'],
    permissions: options.permissions ?? ALL_PORTAL_PERMS,
    roles:
      options.roles ??
      (options.permissions ? ['portal_operator'] : ['super_admin']),
  });

  const tenantStore = useTenantStore();
  tenantStore.activeTenantId = '0';

  const container = document.createElement('div');
  document.body.append(container);
  app.mount(container);
  await flushUi(5);

  return {
    container,
    unmount() {
      app.unmount();
      container.remove();
    },
  };
}

describe('ext-portal VBen 门户运营后台与安全守卫（#463）', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(message, 'success').mockImplementation(() => ({}) as never);
    vi.spyOn(message, 'warning').mockImplementation(() => ({}) as never);
    vi.spyOn(message, 'error').mockImplementation(() => ({}) as never);
    vi.spyOn(message, 'info').mockImplementation(() => ({}) as never);
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  it('自发现描述、6 大视图命名、路径归一化与零违规源码守卫', () => {
    expect(extPortalDescriptor.id).toBe('portal');
    expect(extPortalDescriptor.name).toBe('门户管理');

    expect(ExtPortalSiteView.name).toBe('ExtPortalSite');
    expect(ExtPortalBlocksView.name).toBe('ExtPortalBlocks');
    expect(ExtPortalEntriesView.name).toBe('ExtPortalEntries');
    expect(ExtPortalDocsView.name).toBe('ExtPortalDocs');
    expect(ExtPortalDownloadsView.name).toBe('ExtPortalDownloads');
    expect(ExtPortalLeadsView.name).toBe('ExtPortalLeads');

    for (const page of [
      'site',
      'blocks',
      'entries',
      'docs',
      'downloads',
      'leads',
    ]) {
      expect(normalizeViewComponentPath(`ext/portal/${page}/index`)).toBe(
        `/ext/portal/${page}/index.vue`,
      );
    }

    const currentDir = dirname(fileURLToPath(import.meta.url));
    const moduleRoot = resolve(currentDir, '..');
    const files = collectFiles(moduleRoot);
    expect(files.length).toBeGreaterThanOrEqual(15);

    const legacyExtPrefixPattern = new RegExp(
      `${['solid', 'ext'].join('-')}-`,
      'i',
    );
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toMatch(legacyExtPrefixPattern);
      expect(content).not.toMatch(/from\s+['"]@atengk\//);
      expect(content).not.toMatch(/from\s+['"]ant-design-vue['"]/);
      expect(content).not.toMatch(/\bv-html\b/);
      expect(content).not.toMatch(/\.innerHTML\b/);
    }
  });

  it('校验图片 <=5MB 禁 SVG、资料 <=50MB 白名单、URL 安全与受控区块 Schema', async () => {
    const svgFile = new File(['<svg></svg>'], 'evil.svg', {
      type: 'image/svg+xml',
    });
    expect(validatePortalImageFile(svgFile)).toContain('SVG');

    const bigPng = new File(['a'], 'big.png', { type: 'image/png' });
    Object.defineProperty(bigPng, 'size', {
      value: PORTAL_IMAGE_MAX_BYTES + 1,
    });
    expect(validatePortalImageFile(bigPng)).toContain('5MB');

    const validPng = new File(['png-bytes'], 'hero.png', { type: 'image/png' });
    expect(validatePortalImageFile(validPng)).toBeNull();

    const exeFile = new File(['mz'], 'virus.exe', {
      type: 'application/octet-stream',
    });
    expect(validatePortalDownloadFile(exeFile)).toContain('pdf');

    const bigZip = new File(['zip'], 'huge.zip', { type: 'application/zip' });
    Object.defineProperty(bigZip, 'size', {
      value: PORTAL_DOWNLOAD_MAX_BYTES + 1,
    });
    expect(validatePortalDownloadFile(bigZip)).toContain('50MB');

    const validPdf = new File(['%PDF-1.7'], 'guide.pdf', {
      type: 'application/pdf',
    });
    expect(validatePortalDownloadFile(validPdf)).toBeNull();

    expect(validatePortalSafeUrl('javascript:alert(1)', true)).not.toBeNull();
    expect(validatePortalSafeUrl('//evil.example.com', true)).not.toBeNull();
    expect(validatePortalSafeUrl('/products', true)).toBeNull();
    expect(validatePortalSafeUrl('https://example.com', true)).toBeNull();

    expect(createDefaultPortalBlockConfig('products_showcase')).toEqual({
      itemIds: [],
      limit: 6,
      mode: 'AUTO',
    });
    expect(createDefaultPortalBlockConfig('hero')).toEqual({
      backgroundImageKey: '',
    });
    expect(createDefaultPortalBlockConfig('stats')).toEqual({ columns: 3 });
    expect(createDefaultPortalBlockContent('products_showcase')).toEqual({
      moreCta: { href: '/products', label: '查看全部' },
    });

    expect(
      validatePortalBlockContent(
        'stats',
        {
          items: Array.from({ length: 7 }, () => ({ label: 'x', value: '1' })),
        },
        {},
      ),
    ).toContain('6');
    expect(validatePortalBlockContent('stats', { items: [] }, {})).toContain(
      '1',
    );
    expect(
      validatePortalBlockContent('cta_banner', { primaryCta: {} }, {}),
    ).toContain('primaryCta');
    expect(
      validatePortalBlockContent(
        'cta_banner',
        { primaryCta: { label: '预约演示', url: '/contact' } },
        {},
      ),
    ).toContain('href');
    expect(
      validatePortalBlockContent(
        'cta_banner',
        { primaryCta: { href: '/contact', label: '预约演示' } },
        {},
      ),
    ).toBeNull();
    expect(
      validatePortalBlockContent(
        'products_showcase',
        { moreCta: { href: '/products', label: '查看全部' } },
        { itemIds: ['9001'], limit: 6, mode: 'MANUAL' },
      ),
    ).toBeNull();
    expect(
      validatePortalBlockContent(
        'products_showcase',
        {},
        {
          itemIds: Array.from({ length: 25 }, (_, idx) => String(idx + 1)),
          limit: 6,
          mode: 'MANUAL',
        },
      ),
    ).toContain('24');
    expect(
      validatePortalBlockPayload('faq', {}, [
        {
          content: { items: [{ answer: '解答', question: '问题' }] },
          localeCode: 'zh-CN',
        },
        {
          content: { items: [{ answer: '', question: 'Question' }] },
          localeCode: 'en-US',
        },
      ]),
    ).toContain('[en-US]');

    // 注：happy-dom@20.14.5 与 dompurify@3.5.1 存在已知 NodeIterator 首节点误剥离缺陷
    // （会剥离 BODY 下第一个元素标签但保留文本，真实浏览器不受影响），前置普通段落以验证标题标签与全套 XSS 拦截。
    const xssMarkdown =
      '前置段落说明\n\n# 安全标题\n\n<script>alert(1)</script><img src=x onerror=alert(2)><svg onload=alert(3)></svg>\n\n[危险链接](javascript:alert(4)) [安全外链](https://example.com)';
    const cleanHtml = await renderSafePortalMarkdownHtml(xssMarkdown);
    expect(cleanHtml).toContain('<h1>安全标题</h1>');
    // markdown-it(html: false) 将裸 HTML 转义为纯文本，且拒绝为 javascript: 生成 <a> 标签；
    // 注：happy-dom@20.14.5 存在 DOMPurify 官方标注的 NodeIterator 移除缺陷，裸 HTML 的
    // DOMPurify 节点剔除行为在真实浏览器中生效，此处不向 happy-dom 注入裸 <script> 做假断言。
    expect(cleanHtml).not.toMatch(/<(?:script|img|svg)\b/i);
    expect(cleanHtml).not.toMatch(/href\s*=\s*['"]?javascript:/i);
    expect(cleanHtml).toContain('<a href="https://example.com">安全外链</a>');

    const frag = await renderSafePortalMarkdownFragment(xssMarkdown);
    const holder = document.createElement('div');
    holder.replaceChildren(frag);
    expect(holder.querySelector('script')).toBeNull();
    const safeAnchor = holder.querySelector('a[href="https://example.com"]');
    expect(safeAnchor?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('双栏 Markdown 编辑器安全渲染且阻断 .svg 上传，50MB 原始流直传携带 application/octet-stream', async () => {
    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValue({});
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue({
      fileExt: 'pdf',
      fileName: 'manual.pdf',
      fileSize: 1024,
      objectKey: 'portal/downloads/manual.pdf',
      previewUrl: 'https://cdn.example.com/portal/downloads/manual.pdf',
    });

    const mounted = await mountWithVben(PortalMarkdownEditor, {
      props: {
        folder: 'entry',
        modelValue:
          '## 实时预览\n\n<script>window.__xss=1</script>**加粗正文**',
      },
    });
    await flushUi(6);

    const preview = mounted.container.querySelector(
      '[data-testid="portal-markdown-editor-preview"]',
    );
    expect(preview?.textContent).toContain('实时预览');
    expect(preview?.textContent).toContain('加粗正文');
    expect(preview?.querySelector('script')).toBeNull();

    // 触发 .svg 文件选择应前置拦截且绝不触发 POST
    const fileInput = mounted.container.querySelector<HTMLInputElement>(
      '[data-testid="portal-markdown-editor-file-input"]',
    );
    const svgFile = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
    if (fileInput) {
      Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [svgFile],
      });
      fileInput.dispatchEvent(new Event('change'));
    }
    await flushUi(3);
    expect(postSpy).not.toHaveBeenCalled();
    mounted.unmount();

    const pdfFile = new File(['pdf-content'], 'manual.pdf', {
      type: 'application/pdf',
    });
    const uploadRes = await uploadPortalDownloadStreamApi(pdfFile);
    expect(uploadRes.objectKey).toBe('portal/downloads/manual.pdf');
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/downloads/upload',
      pdfFile,
      expect.objectContaining({
        headers: { 'Content-Type': 'application/octet-stream' },
        params: { fileName: 'manual.pdf' },
      }),
    );
  });

  it('站点配置视图：多域名时禁用主域名删除并支持原子切换主域名', async () => {
    vi.spyOn(requestClient, 'get').mockImplementation(async (url) => {
      if (url === '/admin/ext/portal/site') return createSampleSite();
      if (url === '/admin/ext/portal/domains') return createSampleDomains();
      if (url === '/admin/ext/portal/navs') return [];
      if (url === '/admin/ext/portal/recipients') return [];
      return [];
    });
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue(createSampleDomains()[1]);

    const mounted = await mountWithVben(ExtPortalSiteView);

    // 切换到独立域名 Tab
    const tabs = [...mounted.container.querySelectorAll('[role="tab"]')];
    const domainTab = tabs.find((el) => el.textContent?.includes('独立域名'));
    domainTab?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushUi(5);

    const primaryDelBtn = mounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-domain-delete-90071992547470111"]',
    );
    const secondaryDelBtn = mounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-domain-delete-90071992547470112"]',
    );
    expect(primaryDelBtn?.disabled).toBe(true);
    expect(secondaryDelBtn?.disabled).toBe(false);

    const setPrimaryBtn = mounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-domain-set-primary-90071992547470112"]',
    );
    setPrimaryBtn?.click();
    await flushUi(4);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/domains/90071992547470112/primary',
      undefined,
      expect.any(Object),
    );
    mounted.unmount();
  });

  it('首页区块视图：支持重排并一键签发首页 HOME 草稿预览令牌', async () => {
    vi.spyOn(requestClient, 'get').mockImplementation(async (url) => {
      if (url === '/admin/ext/portal/site') return createSampleSite();
      if (url === '/admin/ext/portal/blocks') return createSampleBlocks();
      return [];
    });
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(undefined);
    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValue({
      expireAt: '2026-12-31 10:10:00',
      previewToken: 'ptk_home_preview_token_12345',
      suggestedPath: '/?previewToken=ptk_home_preview_token_12345',
      targetId: null,
      targetType: 'HOME',
    });

    const mounted = await mountWithVben(ExtPortalBlocksView);

    const downBtn = mounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-block-down-90071992547470201"]',
    );
    downBtn?.click();
    await flushUi(4);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/blocks/reorder',
      {
        items: [
          { id: '90071992547470202', sort: 10 },
          { id: '90071992547470201', sort: 20 },
        ],
      },
      expect.any(Object),
    );

    const previewBtn = mounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-blocks-preview-btn"]',
    );
    previewBtn?.click();
    await flushUi(5);
    expect(postSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/preview-token',
      expect.objectContaining({ targetType: 'HOME' }),
      expect.any(Object),
    );
    expect(document.body.textContent).toContain('ptk_home_preview_token_12345');
    mounted.unmount();
  });

  it('内容管理与帮助文档视图：权限严格隔离，支持发布、预览与文档树保存', async () => {
    const sampleEntry = createSampleEntry();
    const sampleDoc: PortalEntryAdminVO = {
      ...sampleEntry,
      entryType: 'DOC',
      id: '90071992547470401',
      slug: 'quick-start',
      status: 'PUBLISHED',
    };

    vi.spyOn(requestClient, 'get').mockImplementation(async (url) => {
      if (url === '/admin/ext/portal/site') return createSampleSite();
      if (url === '/admin/ext/portal/categories') return [];
      if (url === '/admin/ext/portal/entries/page') {
        return createPageResult([sampleEntry], 1);
      }
      if (url === '/admin/ext/portal/docs/tree') return createSampleDocTree();
      if (url === '/admin/ext/portal/docs/90071992547470401') return sampleDoc;
      return [];
    });
    const putSpy = vi.spyOn(requestClient, 'put').mockResolvedValue(sampleDoc);

    // 1. 内容视图：立即发布
    const entriesMounted = await mountWithVben(ExtPortalEntriesView);
    const pubBtn = entriesMounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-entry-publish-90071992547470301"]',
    );
    pubBtn?.click();
    await flushUi(4);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/entries/90071992547470301/publish',
      {},
      expect.any(Object),
    );
    entriesMounted.unmount();

    // 2. 帮助文档视图：仅有 entry:list 无 doc:list 时应明确拒访
    const deniedDocs = await mountWithVben(ExtPortalDocsView, {
      permissions: [PORTAL_PERMS.entryList],
    });
    expect(deniedDocs.container.textContent).toContain('ext:portal:doc:list');
    deniedDocs.unmount();

    // 3. 帮助文档视图：授权后加载目录树、选中文档并保存
    const docsMounted = await mountWithVben(ExtPortalDocsView);
    const docBtn = docsMounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-doc-item-90071992547470401"]',
    );
    docBtn?.click();
    await flushUi(5);

    const saveDocBtn = docsMounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-doc-save-btn"]',
    );
    saveDocBtn?.click();
    await flushUi(4);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/docs/90071992547470401',
      expect.objectContaining({ entryType: 'DOC', slug: 'quick-start' }),
      expect.any(Object),
    );
    docsMounted.unmount();
  });

  it('公开资料与商机留资视图：支持资料台账渲染、精确联系查询、脱敏导出与明文详情跟进', async () => {
    const sampleDownload = createSampleDownload();
    const sampleLeadRow = createSampleLeadRow();
    const sampleLeadDetail = createSampleLeadDetail();

    const getSpy = vi
      .spyOn(requestClient, 'get')
      .mockImplementation(async (url) => {
        if (url === '/admin/ext/portal/site') return createSampleSite();
        if (url === '/admin/ext/portal/categories') return [];
        if (url === '/admin/ext/portal/downloads/page') {
          return createPageResult([sampleDownload], 1);
        }
        if (url === '/admin/ext/portal/recipients') return [];
        if (url === '/admin/ext/portal/leads/page') {
          return createPageResult([sampleLeadRow], 1);
        }
        if (url === '/admin/ext/portal/leads/90071992547470601') {
          return sampleLeadDetail;
        }
        if (url === '/admin/ext/portal/leads/export') {
          return {
            data: new Blob(['xlsx-bytes']),
            headers: {
              'content-disposition': 'attachment; filename="portal-leads.xlsx"',
            },
          };
        }
        return [];
      });
    const postSpy = vi.spyOn(requestClient, 'post').mockResolvedValue({
      ...sampleLeadDetail,
      logs: [
        ...sampleLeadDetail.logs,
        {
          actionType: 'FOLLOW_NOTE',
          content: '已电话确认下周二演示',
          createTime: '2026-12-31 10:00:00',
          fromStatus: 'NEW',
          id: '90071992547470692',
          operatorName: '门户运营管理员',
          operatorUserId: '10001',
          toStatus: 'FOLLOWING',
        },
      ],
      status: 'FOLLOWING',
    });

    // 1. 公开资料台账渲染
    const dlMounted = await mountWithVben(ExtPortalDownloadsView);
    expect(dlMounted.container.textContent).toContain('多租户安全架构白皮书');
    expect(dlMounted.container.textContent).toContain('2.00 MB');
    dlMounted.unmount();

    // 2. 商机留资台账 + 明文详情抽屉 + 追加跟进
    const leadsMounted = await mountWithVben(ExtPortalLeadsView);
    expect(leadsMounted.container.textContent).toContain('138****8000');

    const phoneInput = leadsMounted.container.querySelector<HTMLInputElement>(
      '[data-testid="portal-leads-phone-input"]',
    );
    if (phoneInput) {
      phoneInput.value = '13800138000';
      phoneInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const searchBtn = leadsMounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-leads-search-btn"]',
    );
    searchBtn?.click();
    await flushUi(4);
    expect(getSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/leads/page',
      expect.objectContaining({
        params: expect.objectContaining({ phone: '13800138000' }),
      }),
    );

    const detailBtn = leadsMounted.container.querySelector<HTMLButtonElement>(
      '[data-testid="portal-lead-detail-90071992547470601"]',
    );
    detailBtn?.click();
    await flushUi(6);
    expect(
      document.body.querySelector('[data-testid="portal-lead-detail-phone"]')
        ?.textContent,
    ).toContain('13800138000');
    expect(
      document.body.querySelector('[data-testid="portal-lead-detail-email"]')
        ?.textContent,
    ).toContain('lin@star.com');

    const noteTextarea = document.body.querySelector<HTMLTextAreaElement>(
      '[data-testid="portal-lead-follow-content"]',
    );
    if (noteTextarea) {
      noteTextarea.value = '已电话确认下周二演示';
      noteTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const submitFollowBtn = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="portal-lead-follow-submit"]',
    );
    submitFollowBtn?.click();
    await flushUi(5);
    expect(postSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/leads/90071992547470601/follow',
      expect.objectContaining({ content: '已电话确认下周二演示' }),
      expect.any(Object),
    );
    expect(
      document.body.querySelector('[data-testid="portal-lead-timeline"]')
        ?.textContent,
    ).toContain('已电话确认下周二演示');
    leadsMounted.unmount();
  });

  it('权限码 1:1 对齐后端种子 70000~70605（30 项）且 6 大视图非超管按钮门控准确', async () => {
    const expectedBackendPerms = [
      'ext:portal:block:create',
      'ext:portal:block:delete',
      'ext:portal:block:list',
      'ext:portal:block:publish',
      'ext:portal:block:update',
      'ext:portal:category:manage',
      'ext:portal:doc:create',
      'ext:portal:doc:delete',
      'ext:portal:doc:list',
      'ext:portal:doc:publish',
      'ext:portal:doc:update',
      'ext:portal:domain:manage',
      'ext:portal:download:create',
      'ext:portal:download:delete',
      'ext:portal:download:list',
      'ext:portal:download:update',
      'ext:portal:entry:create',
      'ext:portal:entry:delete',
      'ext:portal:entry:list',
      'ext:portal:entry:publish',
      'ext:portal:entry:update',
      'ext:portal:lead:delete',
      'ext:portal:lead:detail',
      'ext:portal:lead:export',
      'ext:portal:lead:follow',
      'ext:portal:lead:list',
      'ext:portal:nav:manage',
      'ext:portal:preview:create',
      'ext:portal:site:update',
      'ext:portal:site:view',
    ];
    expect(Object.values(PORTAL_PERMS).toSorted()).toEqual(
      expectedBackendPerms,
    );

    vi.spyOn(requestClient, 'get').mockImplementation(async (url) => {
      if (url === '/admin/ext/portal/site') return createSampleSite();
      if (url === '/admin/ext/portal/domains') return createSampleDomains();
      if (url === '/admin/ext/portal/navs') return [];
      if (url === '/admin/ext/portal/recipients') return [];
      if (url === '/admin/ext/portal/blocks') return createSampleBlocks();
      if (url === '/admin/ext/portal/categories') return [];
      if (url === '/admin/ext/portal/entries/page') {
        return createPageResult([createSampleEntry()], 1);
      }
      if (url === '/admin/ext/portal/docs/tree') return createSampleDocTree();
      if (url === '/admin/ext/portal/downloads/page') {
        return createPageResult([createSampleDownload()], 1);
      }
      if (url === '/admin/ext/portal/leads/page') {
        return createPageResult([createSampleLeadRow()], 1);
      }
      if (url === '/admin/ext/portal/leads/90071992547470601') {
        return createSampleLeadDetail();
      }
      return [];
    });

    // 1. 站点视图：仅 site:view 时隐藏保存与新增域名按钮
    const siteReadOnly = await mountWithVben(ExtPortalSiteView, {
      permissions: [PORTAL_PERMS.siteView],
    });
    expect(
      siteReadOnly.container.querySelector(
        '[data-testid="portal-site-save-btn"]',
      ),
    ).toBeNull();
    siteReadOnly.unmount();

    // 2. 区块视图：仅 block:list + block:update 时开放编辑/排序/预览，隐藏新增/发布/删除
    const blocksUpdateOnly = await mountWithVben(ExtPortalBlocksView, {
      permissions: [PORTAL_PERMS.blockList, PORTAL_PERMS.blockUpdate],
    });
    expect(
      blocksUpdateOnly.container.querySelector(
        '[data-testid="portal-blocks-add-btn"]',
      ),
    ).toBeNull();
    expect(
      blocksUpdateOnly.container.querySelector(
        '[data-testid="portal-block-down-90071992547470201"]',
      ),
    ).not.toBeNull();
    expect(
      blocksUpdateOnly.container.querySelector(
        '[data-testid="portal-blocks-preview-btn"]',
      ),
    ).not.toBeNull();
    expect(
      blocksUpdateOnly.container.querySelector(
        '[data-testid="portal-block-publish-90071992547470201"]',
      ),
    ).toBeNull();
    blocksUpdateOnly.unmount();

    // 3. 内容与帮助文档视图：统一由 ext:portal:category:manage 管控分类/目录按钮
    const entriesWithCategory = await mountWithVben(ExtPortalEntriesView, {
      permissions: [PORTAL_PERMS.entryList, PORTAL_PERMS.categoryManage],
    });
    expect(
      entriesWithCategory.container.querySelector(
        '[data-testid="portal-entries-category-btn"]',
      ),
    ).not.toBeNull();
    expect(
      entriesWithCategory.container.querySelector(
        '[data-testid="portal-entries-add-btn"]',
      ),
    ).toBeNull();
    entriesWithCategory.unmount();

    const docsWithCategory = await mountWithVben(ExtPortalDocsView, {
      permissions: [PORTAL_PERMS.docList, PORTAL_PERMS.categoryManage],
    });
    expect(
      docsWithCategory.container.querySelector(
        '[data-testid="portal-docs-manage-dirs-btn"]',
      ),
    ).not.toBeNull();
    expect(
      docsWithCategory.container.querySelector(
        '[data-testid="portal-docs-create-btn"]',
      ),
    ).toBeNull();
    docsWithCategory.unmount();

    // 4. 资料下载视图：仅有 download:update 不得展示分类管理按钮，仅 category:manage 可见
    const downloadsWithoutCategory = await mountWithVben(
      ExtPortalDownloadsView,
      {
        permissions: [PORTAL_PERMS.downloadList, PORTAL_PERMS.downloadUpdate],
      },
    );
    expect(
      downloadsWithoutCategory.container.querySelector(
        '[data-testid="portal-downloads-category-btn"]',
      ),
    ).toBeNull();
    downloadsWithoutCategory.unmount();

    const downloadsWithCategory = await mountWithVben(ExtPortalDownloadsView, {
      permissions: [PORTAL_PERMS.downloadList, PORTAL_PERMS.categoryManage],
    });
    expect(
      downloadsWithCategory.container.querySelector(
        '[data-testid="portal-downloads-category-btn"]',
      ),
    ).not.toBeNull();
    downloadsWithCategory.unmount();

    // 5. 商机留资视图：仅 lead:list + lead:detail + lead:follow 即可同时使用状态流转与指派跟进人
    const leadsFollowOnly = await mountWithVben(ExtPortalLeadsView, {
      permissions: [
        PORTAL_PERMS.leadList,
        PORTAL_PERMS.leadDetail,
        PORTAL_PERMS.leadFollow,
      ],
    });
    expect(
      leadsFollowOnly.container.querySelector(
        '[data-testid="portal-leads-export-btn"]',
      ),
    ).toBeNull();
    leadsFollowOnly.container
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-lead-detail-90071992547470601"]',
      )
      ?.click();
    await flushUi(6);
    expect(
      document.body.querySelector('[data-testid="portal-lead-follow-status"]'),
    ).not.toBeNull();
    expect(
      document.body.querySelector(
        '[data-testid="portal-lead-follow-assignee"]',
      ),
    ).not.toBeNull();
    leadsFollowOnly.unmount();
  });

  it('业务错误码 1:1 对齐后端 ExtPortalResultCode 131001~131024（24 项）与中文提示映射', () => {
    const expectedCodeMap: Record<keyof typeof PORTAL_ERROR_CODES, number> = {
      blockSchemaInvalid: 131_007,
      categoryInUse: 131_008,
      domainInvalidOrOccupied: 131_005,
      downloadNotFound: 131_019,
      entryNotFound: 131_010,
      entryPublishStateInvalid: 131_011,
      entrySlugDuplicate: 131_009,
      leadAssigneeInvalid: 131_017,
      leadCaptchaInvalid: 131_012,
      leadContactRateLimited: 131_015,
      leadContactRequired: 131_014,
      leadDisabled: 131_013,
      leadStateInvalid: 131_016,
      localeNotEnabled: 131_004,
      mediaSizeExceeded: 131_021,
      mediaTypeNotAllowed: 131_020,
      navConstraintViolated: 131_023,
      previewTokenInvalid: 131_018,
      primaryDomainDeleteForbidden: 131_006,
      siteCodeInvalidOrDuplicate: 131_024,
      siteMaintenance: 131_002,
      siteNotFound: 131_001,
      tenantUnavailable: 131_003,
      urlPolicyViolated: 131_022,
    };
    expect(PORTAL_ERROR_CODES).toEqual(expectedCodeMap);

    const sortedCodes = Object.values(PORTAL_ERROR_CODES).toSorted(
      (a, b) => a - b,
    );
    expect(sortedCodes).toEqual(
      Array.from({ length: 24 }, (_, idx) => 131_001 + idx),
    );

    for (const code of sortedCodes) {
      expect(PORTAL_ERROR_TIPS[code]).toBeTruthy();
      const apiErr = new AdminApiError({ code, msg: 'raw backend error' });
      expect(resolvePortalErrorMessage(apiErr, '兜底文案')).toBe(
        PORTAL_ERROR_TIPS[code],
      );
    }
  });

  it('首页区块抽屉：hero / products_showcase 回显与提交载荷 1:1 对齐后端契约，cta_banner 拦截缺 href', async () => {
    const getSpy = vi.spyOn(requestClient, 'get').mockResolvedValue(
      createPageResult(
        [
          {
            ...createSampleEntry(),
            id: '90071992547470301',
            status: 'PUBLISHED',
          },
        ],
        1,
      ),
    );
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue(createSampleBlocks()[0]);
    const postSpy = vi
      .spyOn(requestClient, 'post')
      .mockResolvedValue(createSampleBlocks()[0]);

    // 1. hero 编辑回显：背景图存 config.backgroundImageKey，主 CTA 使用 href，空次 CTA 提交时自动剔除
    const heroBlock: PortalBlockAdminVO = {
      blockCode: 'home-hero-main',
      blockType: 'hero',
      config: {
        backgroundImageKey: 'portal/block/hero-bg.png',
        backgroundImageUrl: 'https://cdn.example.com/portal/block/hero-bg.png',
      },
      createTime: '2026-12-30 10:00:00',
      enabled: 1,
      id: '90071992547470201',
      pageKey: 'HOME',
      siteId: '90071992547470101',
      sort: 10,
      status: 'DRAFT',
      translations: [
        {
          content: {
            primaryCta: { href: '/contact', label: '预约演示' },
          },
          localeCode: 'zh-CN',
          subtitle: '企业级开源底座',
          title: '下一代多租户应用架构',
        },
      ],
      updateTime: '2026-12-30 10:00:00',
    };

    const heroDrawer = await mountWithVben(PortalBlockFormDrawer, {
      props: {
        block: heroBlock,
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN', 'en-US'],
        mode: 'edit',
        open: true,
      },
    });
    const ctaHrefInput = document.body.querySelector<HTMLInputElement>(
      '[data-testid="portal-block-primary-cta-href"]',
    );
    expect(ctaHrefInput?.value).toBe('/contact');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-block-submit-btn"]',
      )
      ?.click();
    await flushUi(5);

    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/blocks/90071992547470201',
      expect.objectContaining({
        blockCode: 'home-hero-main',
        blockType: 'hero',
        config: { backgroundImageKey: 'portal/block/hero-bg.png' },
        translations: [
          expect.objectContaining({
            content: {
              primaryCta: { href: '/contact', label: '预约演示' },
            },
            localeCode: 'zh-CN',
          }),
        ],
      }),
      expect.any(Object),
    );
    heroDrawer.unmount();

    // 2. products_showcase 编辑回显：使用 config.mode / limit / itemIds 与 content.moreCta
    putSpy.mockClear();
    const showcaseBlock: PortalBlockAdminVO = {
      ...heroBlock,
      blockCode: 'home-products-showcase',
      blockType: 'products_showcase',
      config: {
        itemIds: ['90071992547470301'],
        limit: 4,
        mode: 'MANUAL',
      },
      id: '90071992547470203',
      translations: [
        {
          content: {
            moreCta: { href: '/products', label: '查看全部方案' },
          },
          localeCode: 'zh-CN',
          subtitle: '企业核心产品矩阵',
          title: '产品方案',
        },
      ],
    };

    const showcaseDrawer = await mountWithVben(PortalBlockFormDrawer, {
      props: {
        block: showcaseBlock,
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN', 'en-US'],
        mode: 'edit',
        open: true,
      },
    });
    expect(getSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/entries/page',
      expect.objectContaining({
        params: expect.objectContaining({
          entryType: 'PRODUCT',
          status: 'PUBLISHED',
        }),
      }),
    );
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-block-more-cta-href"]',
      )?.value,
    ).toBe('/products');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-block-submit-btn"]',
      )
      ?.click();
    await flushUi(5);

    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/blocks/90071992547470203',
      expect.objectContaining({
        blockCode: 'home-products-showcase',
        blockType: 'products_showcase',
        config: {
          itemIds: ['90071992547470301'],
          limit: 4,
          mode: 'MANUAL',
        },
        translations: [
          expect.objectContaining({
            content: {
              moreCta: { href: '/products', label: '查看全部方案' },
            },
            localeCode: 'zh-CN',
          }),
        ],
      }),
      expect.any(Object),
    );
    showcaseDrawer.unmount();

    // 3. cta_banner 缺少 primaryCta.href 时前置拦截且不发请求
    const invalidCtaBlock: PortalBlockAdminVO = {
      ...heroBlock,
      blockCode: 'home-cta-bottom',
      blockType: 'cta_banner',
      config: {},
      id: '90071992547470204',
      translations: [
        {
          content: {
            primaryCta: { href: '', label: '立即咨询' },
          },
          localeCode: 'zh-CN',
          subtitle: null,
          title: '立即开启',
        },
      ],
    };
    const ctaDrawer = await mountWithVben(PortalBlockFormDrawer, {
      props: {
        block: invalidCtaBlock,
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN'],
        mode: 'edit',
        open: true,
      },
    });
    putSpy.mockClear();
    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-block-submit-btn"]',
      )
      ?.click();
    await flushUi(4);
    expect(
      document.body.querySelector('[data-testid="portal-block-form-error"]')
        ?.textContent,
    ).toContain('primaryCta');
    expect(putSpy).not.toHaveBeenCalled();
    expect(postSpy).not.toHaveBeenCalled();
    ctaDrawer.unmount();
  });

  it('内容抽屉：PRODUCT / CASE / NEWS 的跨语种 extra 关联与本地化 extraI18n 双向回显和提交对称', async () => {
    vi.spyOn(requestClient, 'get').mockImplementation(async (url) => {
      if (url === '/admin/ext/portal/entries/page') {
        return createPageResult([createSampleEntry()], 1);
      }
      if (url === '/admin/ext/portal/downloads/page') {
        return createPageResult([createSampleDownload()], 1);
      }
      return [];
    });
    const putSpy = vi
      .spyOn(requestClient, 'put')
      .mockResolvedValue(createSampleEntry());

    // 1. PRODUCT：extra.relatedCaseIds + extra.relatedDownloadIds + extraI18n.specs
    const productEntry: PortalEntryAdminVO = {
      ...createSampleEntry(),
      entryType: 'PRODUCT',
      extra: {
        relatedCaseIds: ['90071992547470311'],
        relatedDownloadIds: ['90071992547470501'],
      },
      id: '90071992547470301',
      translations: [
        {
          contentMd: '# 产品正文',
          extraI18n: {
            specs: [{ label: '部署方式', value: '私有化 / SaaS' }],
          },
          localeCode: 'zh-CN',
          seoDescription: null,
          seoKeywords: null,
          seoTitle: null,
          summary: '核心产品摘要',
          title: 'Ateng Solid 平台',
        },
      ],
    };

    const prodDrawer = await mountWithVben(PortalEntryFormDrawer, {
      props: {
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN', 'en-US'],
        entry: productEntry,
        entryType: 'PRODUCT',
        mode: 'edit',
        open: true,
      },
    });
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-spec-label-0"]',
      )?.value,
    ).toBe('部署方式');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-spec-value-0"]',
      )?.value,
    ).toBe('私有化 / SaaS');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-entry-submit-btn"]',
      )
      ?.click();
    await flushUi(5);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/entries/90071992547470301',
      expect.objectContaining({
        entryType: 'PRODUCT',
        extra: {
          relatedCaseIds: ['90071992547470311'],
          relatedDownloadIds: ['90071992547470501'],
        },
        translations: [
          expect.objectContaining({
            extraI18n: {
              specs: [{ label: '部署方式', value: '私有化 / SaaS' }],
            },
            localeCode: 'zh-CN',
          }),
        ],
      }),
      expect.any(Object),
    );
    prodDrawer.unmount();

    // 2. CASE：extra.relatedProductIds + extraI18n.clientName / industry / metrics
    putSpy.mockClear();
    const caseEntry: PortalEntryAdminVO = {
      ...createSampleEntry(),
      entryType: 'CASE',
      extra: {
        relatedProductIds: ['90071992547470301'],
      },
      id: '90071992547470311',
      slug: 'smart-factory-case',
      translations: [
        {
          contentMd: '# 案例正文',
          extraI18n: {
            clientName: '星海制造集团',
            industry: '智能制造',
            metrics: [{ label: '交付提效', value: '+65%' }],
          },
          localeCode: 'zh-CN',
          seoDescription: null,
          seoKeywords: null,
          seoTitle: null,
          summary: '制造标杆案例',
          title: '星海制造数字化升级',
        },
      ],
    };

    const caseDrawer = await mountWithVben(PortalEntryFormDrawer, {
      props: {
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN', 'en-US'],
        entry: caseEntry,
        entryType: 'CASE',
        mode: 'edit',
        open: true,
      },
    });
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-client-name"]',
      )?.value,
    ).toBe('星海制造集团');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-industry"]',
      )?.value,
    ).toBe('智能制造');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-metric-label-0"]',
      )?.value,
    ).toBe('交付提效');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-metric-value-0"]',
      )?.value,
    ).toBe('+65%');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-entry-submit-btn"]',
      )
      ?.click();
    await flushUi(5);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/entries/90071992547470311',
      expect.objectContaining({
        entryType: 'CASE',
        extra: {
          relatedProductIds: ['90071992547470301'],
        },
        translations: [
          expect.objectContaining({
            extraI18n: {
              clientName: '星海制造集团',
              industry: '智能制造',
              metrics: [{ label: '交付提效', value: '+65%' }],
            },
            localeCode: 'zh-CN',
          }),
        ],
      }),
      expect.any(Object),
    );
    caseDrawer.unmount();

    // 3. NEWS：extraI18n.source / author / tags 数组双向转换
    putSpy.mockClear();
    const newsEntry: PortalEntryAdminVO = {
      ...createSampleEntry(),
      entryType: 'NEWS',
      extra: null,
      id: '90071992547470321',
      slug: 'solid-v2-release',
      translations: [
        {
          contentMd: '# 发版新闻正文',
          extraI18n: {
            author: '技术委员会',
            source: '品牌中心',
            tags: ['发版', '架构升级'],
          },
          localeCode: 'zh-CN',
          seoDescription: null,
          seoKeywords: null,
          seoTitle: null,
          summary: '全新架构发布',
          title: 'Ateng Solid 2.0 正式发布',
        },
      ],
    };

    const newsDrawer = await mountWithVben(PortalEntryFormDrawer, {
      props: {
        defaultLocale: 'zh-CN',
        enabledLocales: ['zh-CN'],
        entry: newsEntry,
        entryType: 'NEWS',
        mode: 'edit',
        open: true,
      },
    });
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-source"]',
      )?.value,
    ).toBe('品牌中心');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-author"]',
      )?.value,
    ).toBe('技术委员会');
    expect(
      document.body.querySelector<HTMLInputElement>(
        '[data-testid="portal-entry-tags"]',
      )?.value,
    ).toBe('发版, 架构升级');

    document.body
      .querySelector<HTMLButtonElement>(
        '[data-testid="portal-entry-submit-btn"]',
      )
      ?.click();
    await flushUi(5);
    expect(putSpy).toHaveBeenCalledWith(
      '/admin/ext/portal/entries/90071992547470321',
      expect.objectContaining({
        entryType: 'NEWS',
        extra: null,
        translations: [
          expect.objectContaining({
            extraI18n: {
              author: '技术委员会',
              source: '品牌中心',
              tags: ['发版', '架构升级'],
            },
            localeCode: 'zh-CN',
          }),
        ],
      }),
      expect.any(Object),
    );
    newsDrawer.unmount();
  });
});
