/* eslint-disable vue/one-component-per-file */
import type {
  MessageChannelCreateRequest,
  MessageChannelDetailVO,
  MessageChannelOptionVO,
  MessageChannelPageQuery,
  MessageChannelTestRequest,
  MessageChannelTestResultVO,
  MessageChannelType,
  MessageChannelUpdateRequest,
  MessageChannelVO,
  MessageLogDetailVO,
  MessageLogPageQuery,
  MessageLogVO,
  MessageRecipientUserDTO,
  MessageSendRequest,
  MessageSendResultVO,
  MessageTemplateCreateRequest,
  MessageTemplateDetailVO,
  MessageTemplateOptionVO,
  MessageTemplatePageQuery,
  MessageTemplatePreviewRequest,
  MessageTemplatePreviewVO,
  MessageTemplateUpdateRequest,
  MessageTemplateVO,
} from '../api/message';

import type { PageResult } from '#/api';

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defineComponent, h, nextTick, onMounted, ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import { registerAccessDirective } from '@vben/access';
import { useVbenDrawer } from '@vben/common-ui';
import { initStores, useAccessStore } from '@vben/stores';

import { Modal } from 'antdv-next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initComponentAdapter } from '#/adapter/component';
import { initSetupVbenForm } from '#/adapter/form';
import { initVbenVxeTable } from '#/adapter/vxe-table';
import { createPageResult, DEFAULT_TENANT_ID } from '#/api';
import { normalizeViewComponentPath } from '#/extensions';
import { setupI18n } from '#/locales';
import { useTenantStore } from '#/store';
import {
  isKnownEpIcon,
  registerSolidIcons,
  resolveVbenMenuIcon,
} from '#/utils';

import MessageChannelFormDrawer from '../components/message-channel-form-drawer.vue';
import MessageLogTab from '../components/message-log-tab.vue';
import MessageSendDrawer from '../components/message-send-drawer.vue';
import MessageTemplateFormDrawer from '../components/message-template-form-drawer.vue';
import TemplateVariableEditor from '../components/template-variable-editor.vue';
import extMessageDescriptor from '../index';
import {
  createMessageChannelColumns,
  createMessageLogColumns,
  createMessageTemplateColumns,
  sumVisibleColumnWidths,
} from '../message-config';
import {
  buildDefaultPreviewVariables,
  canTogglePlatformShared,
  extractTemplateVariables,
  getAllowedContentTypes,
  MESSAGE_PERMS,
  normalizeChannelSearchQuery,
  normalizeLogSearchQuery,
  normalizeTemplateSearchQuery,
  parseExplicitReceivers,
  SMS_SUPPLIER_OPTIONS,
  validateTemplateDraftVariables,
  validateTemplatePlaceholders,
} from '../message-helper';
import ExtMessageView from '../views/index.vue';

/**
 * VBen 端 `ext-message` 三 Tab 管理台、五权限矩阵、轻量自研变量编辑器、
 * 渠道无密文回显与探针试发、模板沙箱安全预览、零 PII 发信与不可变重放离线单测（#226）。
 *
 * @author Ateng
 * @since 2026-12-13
 */

const ALL_MESSAGE_PERMS = [
  MESSAGE_PERMS.LIST,
  MESSAGE_PERMS.CHANNEL,
  MESSAGE_PERMS.TEMPLATE,
  MESSAGE_PERMS.SEND,
  MESSAGE_PERMS.LOG,
];

const messageApiMocks = vi.hoisted(() => ({
  createMessageChannelApi:
    vi.fn<
      (data: MessageChannelCreateRequest) => Promise<MessageChannelDetailVO>
    >(),
  createMessageTemplateApi:
    vi.fn<
      (data: MessageTemplateCreateRequest) => Promise<MessageTemplateDetailVO>
    >(),
  deleteMessageChannelApi: vi.fn<(id: string) => Promise<void>>(),
  deleteMessageTemplateApi: vi.fn<(id: string) => Promise<void>>(),
  getMessageChannelDetailApi:
    vi.fn<(id: string) => Promise<MessageChannelDetailVO>>(),
  getMessageChannelOptionsApi:
    vi.fn<
      (channelType?: MessageChannelType) => Promise<MessageChannelOptionVO[]>
    >(),
  getMessageChannelPageApi:
    vi.fn<
      (
        params?: MessageChannelPageQuery,
      ) => Promise<PageResult<MessageChannelVO>>
    >(),
  getMessageLogDetailApi: vi.fn<(id: string) => Promise<MessageLogDetailVO>>(),
  getMessageLogPageApi:
    vi.fn<
      (params?: MessageLogPageQuery) => Promise<PageResult<MessageLogVO>>
    >(),
  getMessageRecipientUsersApi:
    vi.fn<
      (params?: {
        keyword?: string;
        limit?: number;
      }) => Promise<MessageRecipientUserDTO[]>
    >(),
  getMessageTemplateDetailApi:
    vi.fn<(id: string) => Promise<MessageTemplateDetailVO>>(),
  getMessageTemplateOptionsApi:
    vi.fn<
      (channelType?: MessageChannelType) => Promise<MessageTemplateOptionVO[]>
    >(),
  getMessageTemplatePageApi:
    vi.fn<
      (
        params?: MessageTemplatePageQuery,
      ) => Promise<PageResult<MessageTemplateVO>>
    >(),
  previewMessageTemplateApi:
    vi.fn<
      (data: MessageTemplatePreviewRequest) => Promise<MessageTemplatePreviewVO>
    >(),
  resendMessageLogApi: vi.fn<(id: string) => Promise<MessageLogDetailVO>>(),
  sendMessageApi:
    vi.fn<(data: MessageSendRequest) => Promise<MessageSendResultVO>>(),
  testMessageChannelApi:
    vi.fn<
      (data: MessageChannelTestRequest) => Promise<MessageChannelTestResultVO>
    >(),
  updateMessageChannelApi:
    vi.fn<
      (
        id: string,
        data: MessageChannelUpdateRequest,
      ) => Promise<MessageChannelDetailVO>
    >(),
  updateMessageChannelStatusApi:
    vi.fn<(id: string, status: 0 | 1) => Promise<MessageChannelDetailVO>>(),
  updateMessageTemplateApi:
    vi.fn<
      (
        id: string,
        data: MessageTemplateUpdateRequest,
      ) => Promise<MessageTemplateDetailVO>
    >(),
  updateMessageTemplateStatusApi:
    vi.fn<(id: string, status: 0 | 1) => Promise<MessageTemplateDetailVO>>(),
}));

vi.mock('../api/message', async () => {
  const actual =
    await vi.importActual<typeof import('../api/message')>('../api/message');
  return {
    ...actual,
    createMessageChannelApi: messageApiMocks.createMessageChannelApi,
    createMessageTemplateApi: messageApiMocks.createMessageTemplateApi,
    deleteMessageChannelApi: messageApiMocks.deleteMessageChannelApi,
    deleteMessageTemplateApi: messageApiMocks.deleteMessageTemplateApi,
    getMessageChannelDetailApi: messageApiMocks.getMessageChannelDetailApi,
    getMessageChannelOptionsApi: messageApiMocks.getMessageChannelOptionsApi,
    getMessageChannelPageApi: messageApiMocks.getMessageChannelPageApi,
    getMessageLogDetailApi: messageApiMocks.getMessageLogDetailApi,
    getMessageLogPageApi: messageApiMocks.getMessageLogPageApi,
    getMessageRecipientUsersApi: messageApiMocks.getMessageRecipientUsersApi,
    getMessageTemplateDetailApi: messageApiMocks.getMessageTemplateDetailApi,
    getMessageTemplateOptionsApi: messageApiMocks.getMessageTemplateOptionsApi,
    getMessageTemplatePageApi: messageApiMocks.getMessageTemplatePageApi,
    previewMessageTemplateApi: messageApiMocks.previewMessageTemplateApi,
    resendMessageLogApi: messageApiMocks.resendMessageLogApi,
    sendMessageApi: messageApiMocks.sendMessageApi,
    testMessageChannelApi: messageApiMocks.testMessageChannelApi,
    updateMessageChannelApi: messageApiMocks.updateMessageChannelApi,
    updateMessageChannelStatusApi:
      messageApiMocks.updateMessageChannelStatusApi,
    updateMessageTemplateApi: messageApiMocks.updateMessageTemplateApi,
    updateMessageTemplateStatusApi:
      messageApiMocks.updateMessageTemplateStatusApi,
  };
});

function tplVar(expr: string): string {
  return `\${${expr}}`;
}

function buildSampleChannel(
  overrides: Partial<MessageChannelDetailVO> = {},
): MessageChannelDetailVO {
  return {
    channelCode: 'ops_wecom_alert',
    channelName: '运维企微告警群',
    channelType: 'WECOM',
    createTime: '2026-12-13 09:00:00',
    id: '201',
    isDefault: 1,
    platformShared: 0,
    publicConfig: {
      permitsPerMinute: 20,
    },
    remark: '生产集群通知群',
    secretStatus: {
      accessKeySecretConfigured: false,
      accessTokenConfigured: false,
      passwordConfigured: false,
      webhookSecretConfigured: false,
      webhookUrlConfigured: true,
      webhookUrlMasked: 'https://qyapi.weixin.qq.com/***',
    },
    status: 0,
    tenantId: '0',
    updateTime: '2026-12-13 09:05:00',
    version: 3,
    ...overrides,
  };
}

function buildSampleChannelOption(
  overrides: Partial<MessageChannelOptionVO> = {},
): MessageChannelOptionVO {
  return {
    channelCode: 'ops_wecom_alert',
    channelName: '运维企微告警群',
    channelType: 'WECOM',
    id: '201',
    isDefault: 1,
    ...overrides,
  };
}

function buildSampleTemplate(
  overrides: Partial<MessageTemplateDetailVO> = {},
): MessageTemplateDetailVO {
  return {
    allowMentionAll: 1,
    cardConfig: null,
    channelId: '201',
    channelType: 'WECOM',
    contentTemplate: `项目 ${tplVar('projectName')} 已由 ${tplVar('operator')} 完成发布。`,
    contentType: 'MARKDOWN',
    createTime: '2026-12-13 09:10:00',
    id: '301',
    platformShared: 0,
    providerTemplateId: null,
    remark: '上线发布广播',
    status: 0,
    templateCode: 'release_broadcast',
    templateName: '发布上线通知',
    tenantId: '0',
    titleTemplate: `发布通知 · ${tplVar('projectName')}`,
    updateTime: '2026-12-13 09:15:00',
    variableSchema: [
      {
        defaultValue: 'ateng-solid',
        exampleValue: 'ateng-solid',
        key: 'projectName',
        label: '项目名称',
        required: true,
      },
      {
        defaultValue: '',
        exampleValue: 'Ateng',
        key: 'operator',
        label: '操作人',
        required: false,
      },
    ],
    version: 1,
    ...overrides,
  };
}

function buildSampleTemplateOption(
  overrides: Partial<MessageTemplateOptionVO> = {},
): MessageTemplateOptionVO {
  return {
    allowMentionAll: 1,
    channelId: '201',
    channelType: 'WECOM',
    contentType: 'MARKDOWN',
    id: '301',
    providerTemplateId: null,
    templateCode: 'release_broadcast',
    templateName: '发布上线通知',
    variableSchema: [
      {
        defaultValue: 'ateng-solid',
        exampleValue: 'ateng-solid',
        key: 'projectName',
        label: '项目名称',
        required: true,
      },
      {
        defaultValue: '',
        exampleValue: 'Ateng',
        key: 'operator',
        label: '操作人',
        required: false,
      },
    ],
    ...overrides,
  };
}

function buildSampleLog(
  overrides: Partial<MessageLogDetailVO> = {},
): MessageLogDetailVO {
  return {
    batchId: 'batch_20261213_001',
    bizId: 'SO1001',
    bizType: 'RELEASE',
    canResend: true,
    channelCode: 'ops_wecom_alert',
    channelId: '201',
    channelTenantId: '0',
    channelType: 'WECOM',
    createTime: '2026-12-13 10:00:00',
    durationMs: 128,
    errorCode: 'HTTP_502',
    errorMessage: 'Upstream timeout',
    id: '401',
    isTest: 0,
    providerMsgId: null,
    receiverMasked: '企微群***99',
    receiverType: 'ROBOT',
    receiverUserId: null,
    renderedSnippet: '项目 ateng-solid 已发布 <script>alert(1)</script>',
    renderedSubject: '发布通知 · ateng-solid',
    retryable: 1,
    retryCount: 0,
    retryFromLogId: null,
    retryResolved: 0,
    rootLogId: '401',
    status: 'FAILED',
    templateCode: 'release_broadcast',
    templateId: '301',
    tenantId: '0',
    traceId: 'trace-msg-401',
    updateTime: '2026-12-13 10:00:01',
    ...overrides,
  };
}

function collectSourceFiles(dirPath: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dirPath)) {
    if (entry === '__tests__') {
      continue;
    }
    const fullPath = resolve(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      result.push(...collectSourceFiles(fullPath));
    } else if (/\.(?:ts|tsx|mts|vue)$/i.test(entry)) {
      result.push(fullPath);
    }
  }
  return result;
}

async function flushUi(waitMs = 30): Promise<void> {
  await Promise.resolve();
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, waitMs));
  await nextTick();
}

function setInputValueByTestId(
  root: ParentNode,
  testId: string,
  value: string,
): HTMLInputElement | HTMLTextAreaElement {
  const holder = root.querySelector(`[data-testid="${testId}"]`);
  const target =
    holder instanceof HTMLInputElement || holder instanceof HTMLTextAreaElement
      ? holder
      : holder?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          'input, textarea',
        );
  if (!target) {
    throw new Error(`Input not found for data-testid="${testId}"`);
  }
  target.value = value;
  target.dispatchEvent(new Event('input', { bubbles: true }));
  target.dispatchEvent(new Event('change', { bubbles: true }));
  return target;
}

async function mountTestComponent(
  component: Parameters<typeof createApp>[0],
  options: {
    accessCodes?: string[];
    activeTenantId?: string;
    props?: Record<string, unknown>;
  } = {},
) {
  const EmptyStub = defineComponent({ render: () => h('div') });
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ component: EmptyStub, path: '/' }],
  });
  await router.push('/');
  await router.isReady();

  const container = document.createElement('div');
  document.body.append(container);

  const app = createApp(component, options.props ?? {});
  await initStores(app, {
    namespace: `vben-ext-message-${Date.now()}-${Math.random()}`,
  });
  useAccessStore().setAccessCodes(options.accessCodes ?? ALL_MESSAGE_PERMS);
  if (options.activeTenantId !== undefined) {
    useTenantStore().activeTenantId = options.activeTenantId;
  }
  app.use(router);
  await setupI18n(app);
  registerAccessDirective(app);
  await initComponentAdapter();
  await initSetupVbenForm();
  initVbenVxeTable();
  registerSolidIcons();
  app.mount(container);
  await flushUi(50);

  return {
    container,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('vben ext-message module, lightweight editor & 3-tab workbench', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const moduleRoot = resolve(currentDir, '..');

  beforeEach(() => {
    vi.clearAllMocks();
    messageApiMocks.getMessageChannelPageApi.mockResolvedValue(
      createPageResult([buildSampleChannel()], 1),
    );
    messageApiMocks.getMessageChannelOptionsApi.mockResolvedValue([
      buildSampleChannelOption(),
    ]);
    messageApiMocks.getMessageTemplatePageApi.mockResolvedValue(
      createPageResult([buildSampleTemplate()], 1),
    );
    messageApiMocks.getMessageTemplateOptionsApi.mockResolvedValue([
      buildSampleTemplateOption(),
    ]);
    messageApiMocks.getMessageLogPageApi.mockResolvedValue(
      createPageResult([buildSampleLog()], 1),
    );
    messageApiMocks.getMessageRecipientUsersApi.mockResolvedValue([
      {
        deptId: '10',
        deptName: '平台研发部',
        nickname: '张三',
        userId: '1001',
        username: 'zhangsan',
      },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('registers module descriptor, resolves menu path & icon, enforces pure VBen guard, and fits 1440px column budgets', () => {
    expect(extMessageDescriptor).toEqual({
      id: 'message',
      name: '消息中心',
    });
    expect(
      normalizeViewComponentPath('../modules/ext-message/views/index.vue'),
    ).toBe('/ext/message/index.vue');
    expect(resolveVbenMenuIcon('Message')).toBe('ep:message');
    expect(isKnownEpIcon('message')).toBe(true);

    const files = collectSourceFiles(moduleRoot);
    const violations: string[] = [];
    for (const filePath of files) {
      const content = readFileSync(filePath, 'utf8');
      if (/(?:@atengk\/|['"]ant-design-vue['"])/.test(content)) {
        violations.push(`${filePath}: forbidden non-VBen import`);
      }
      if (/\bv-html\b|innerHTML\s*=|!important/.test(content)) {
        violations.push(`${filePath}: forbidden DOM sink or !important`);
      }
      if (/(?<![-.\w])solid-ext-[a-z0-9-]+(?![-.\w])/i.test(content)) {
        violations.push(`${filePath}: forbidden solid-ext-* token`);
      }
    }
    expect(violations).toEqual([]);

    expect(
      sumVisibleColumnWidths(createMessageChannelColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMessageTemplateColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createMessageLogColumns()),
    ).toBeLessThanOrEqual(1146);
  });

  it('validates flat placeholders, channel×contentType matrix, 15 SMS suppliers, platformShared gate, and search queries', () => {
    expect(SMS_SUPPLIER_OPTIONS).toHaveLength(15);
    expect(getAllowedContentTypes('SMS')).toEqual(['TEXT']);
    expect(getAllowedContentTypes('EMAIL')).toEqual(['TEXT', 'HTML']);
    expect(getAllowedContentTypes('WECOM')).toEqual([
      'TEXT',
      'MARKDOWN',
      'CARD',
    ]);

    expect(canTogglePlatformShared(DEFAULT_TENANT_ID, 'SMS')).toBe(true);
    expect(canTogglePlatformShared(DEFAULT_TENANT_ID, 'EMAIL')).toBe(true);
    expect(canTogglePlatformShared(DEFAULT_TENANT_ID, 'WECOM')).toBe(false);
    expect(canTogglePlatformShared('1001', 'SMS')).toBe(false);

    expect(
      extractTemplateVariables(
        `Hi ${tplVar('user')}, order ${tplVar('orderId')} & ${tplVar('user')}`,
      ),
    ).toEqual(['user', 'orderId']);

    const badValidation = validateTemplatePlaceholders(
      `Hi ${tplVar('order.id')} $!{rawHtml} ${tplVar('missingVar')} ${tplVar('')}`,
      ['projectName'],
    );
    expect(badValidation.valid).toBe(false);
    expect(badValidation.dottedPaths).toEqual([tplVar('order.id')]);
    expect(badValidation.quietNotations).toEqual(['$!{rawHtml}']);
    expect(badValidation.undeclaredVariables).toEqual(['missingVar']);
    expect(badValidation.invalidTokens).toEqual([tplVar('')]);

    expect(
      validateTemplateDraftVariables({
        cardConfig: {
          buttons: [
            { text: '查看', url: `https://example.com/${tplVar('order.no')}` },
          ],
        },
        contentTemplate: 'ok',
        contentType: 'CARD',
        declaredKeys: ['order'],
      }).valid,
    ).toBe(false);

    expect(
      parseExplicitReceivers(' 13800000001，13800000002;\n13800000001 '),
    ).toEqual(['13800000001', '13800000002']);

    expect(
      buildDefaultPreviewVariables([
        { defaultValue: 'def', exampleValue: 'ex', key: 'a', required: true },
        { defaultValue: 'defOnly', exampleValue: '', key: 'b', required: true },
      ]),
    ).toEqual({ a: 'ex', b: 'defOnly' });

    expect(
      normalizeChannelSearchQuery({
        channelCode: ' ops ',
        channelType: 'SMS',
        status: 0,
      }),
    ).toEqual({
      channelCode: 'ops',
      channelName: undefined,
      channelType: 'SMS',
      status: 0,
    });

    expect(normalizeTemplateSearchQuery({ templateName: ' 通知 ' })).toEqual({
      channelType: undefined,
      status: undefined,
      templateCode: undefined,
      templateName: '通知',
    });

    expect(
      normalizeLogSearchQuery({
        batchId: ' b1 ',
        timeRange: ['2026-12-13 00:00:00', '2026-12-13 23:59:59'],
      }),
    ).toEqual({
      batchId: 'b1',
      beginTime: '2026-12-13 00:00:00',
      channelType: undefined,
      endTime: '2026-12-13 23:59:59',
      isTest: undefined,
      status: undefined,
      templateCode: undefined,
    });
  });

  it('inserts variables at textarea cursor position and surfaces live flat placeholder diagnostics in TemplateVariableEditor', async () => {
    const validationEvents: boolean[] = [];
    const Host = defineComponent({
      setup() {
        const content = ref('Hello world');
        const variables = [
          {
            defaultValue: '',
            exampleValue: 'Ateng',
            key: 'operator',
            label: '操作人',
            required: true,
          },
        ];
        return () =>
          h(TemplateVariableEditor, {
            modelValue: content.value,
            'onUpdate:modelValue': (val: string) => {
              content.value = val;
            },
            onValidationChange: (res) => {
              validationEvents.push(res.valid);
            },
            variables,
          });
      },
    });

    const mounted = await mountTestComponent(Host);
    try {
      const textarea = mounted.container.querySelector(
        '[data-testid="message-template-editor-textarea"]',
      ) as HTMLTextAreaElement;
      textarea.focus();
      textarea.setSelectionRange(6, 6);
      textarea.dispatchEvent(new Event('click', { bubbles: true }));

      const chip = mounted.container.querySelector(
        '[data-testid="message-template-var-chip-operator"]',
      ) as HTMLButtonElement;
      chip.click();
      await flushUi();

      expect(textarea.value).toBe(`Hello ${tplVar('operator')}world`);

      // 输入嵌套点号路径，触发实时告警
      textarea.value = `Hi ${tplVar('user.name')}`;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await flushUi();

      const alertEl = mounted.container.querySelector(
        '[data-testid="message-template-editor-alert"]',
      );
      expect(alertEl).not.toBeNull();
      expect(validationEvents.at(-1)).toBe(false);
    } finally {
      mounted.unmount();
    }
  });

  it('lazy-mounts three tabs and enforces the 5-permission matrix', async () => {
    const fullMounted = await mountTestComponent(ExtMessageView);
    try {
      expect(
        fullMounted.container.querySelector('[data-testid="message-tabs"]'),
      ).not.toBeNull();
      expect(messageApiMocks.getMessageChannelPageApi).toHaveBeenCalledTimes(1);
      expect(messageApiMocks.getMessageTemplatePageApi).not.toHaveBeenCalled();
      expect(messageApiMocks.getMessageLogPageApi).not.toHaveBeenCalled();

      (
        fullMounted.container.querySelector(
          '[data-testid="message-tab-templates"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);
      expect(messageApiMocks.getMessageTemplatePageApi).toHaveBeenCalledTimes(
        1,
      );
      expect(messageApiMocks.getMessageChannelOptionsApi).toHaveBeenCalledTimes(
        1,
      );

      (
        fullMounted.container.querySelector(
          '[data-testid="message-tab-logs"]',
        ) as HTMLElement
      ).click();
      await flushUi(60);
      expect(messageApiMocks.getMessageLogPageApi).toHaveBeenCalledTimes(1);
    } finally {
      fullMounted.unmount();
    }

    // 仅 LOG 权限：直接落点 logs，不拉取 channels / templates
    vi.clearAllMocks();
    messageApiMocks.getMessageLogPageApi.mockResolvedValue(
      createPageResult([buildSampleLog()], 1),
    );
    const logOnly = await mountTestComponent(ExtMessageView, {
      accessCodes: [MESSAGE_PERMS.LOG],
    });
    try {
      expect(
        logOnly.container.querySelector('[data-testid="message-tab-channels"]'),
      ).toBeNull();
      expect(
        logOnly.container.querySelector(
          '[data-testid="message-tab-templates"]',
        ),
      ).toBeNull();
      expect(
        logOnly.container.querySelector('[data-testid="message-tab-logs"]'),
      ).not.toBeNull();
      expect(messageApiMocks.getMessageChannelPageApi).not.toHaveBeenCalled();
      expect(messageApiMocks.getMessageLogPageApi).toHaveBeenCalledTimes(1);
    } finally {
      logOnly.unmount();
    }

    // 仅 LIST 权限：隐藏日志 Tab 及写操作按钮
    vi.clearAllMocks();
    messageApiMocks.getMessageChannelPageApi.mockResolvedValue(
      createPageResult([buildSampleChannel()], 1),
    );
    const listOnly = await mountTestComponent(ExtMessageView, {
      accessCodes: [MESSAGE_PERMS.LIST],
    });
    try {
      expect(
        listOnly.container.querySelector('[data-testid="message-tab-logs"]'),
      ).toBeNull();
      expect(
        listOnly.container.querySelector(
          '[data-testid="message-channel-create-btn"]',
        ),
      ).toBeNull();
      expect(
        listOnly.container.querySelector(
          '[data-testid="message-channel-delete-btn-201"]',
        ),
      ).toBeNull();
    } finally {
      listOnly.unmount();
    }

    // 零权限：展示空权限占位
    const noAccess = await mountTestComponent(ExtMessageView, {
      accessCodes: [],
    });
    try {
      expect(
        noAccess.container.querySelector('[data-testid="message-no-access"]'),
      ).not.toBeNull();
    } finally {
      noAccess.unmount();
    }
  });

  it('supports channel unsaved connectivity probe, zero-plaintext edit, and platformShared tenant gating', async () => {
    messageApiMocks.testMessageChannelApi.mockResolvedValue({
      durationMs: 42,
      errorCode: null,
      errorMessage: null,
      logId: '9001',
      providerMsgId: 'wx-probe-01',
      success: true,
    });
    messageApiMocks.getMessageChannelDetailApi.mockResolvedValue(
      buildSampleChannel({
        channelType: 'EMAIL',
        id: '202',
        publicConfig: {
          authMode: 'PASSWORD',
          host: 'smtp.example.com',
          port: 465,
          ssl: true,
          starttls: false,
          username: 'noreply@example.com',
        },
        secretStatus: {
          accessKeySecretConfigured: false,
          accessTokenConfigured: false,
          passwordConfigured: true,
          webhookSecretConfigured: false,
          webhookUrlConfigured: false,
          webhookUrlMasked: null,
        },
      }),
    );

    // 1. 新建未保存状态直测连通性
    const CreateHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: MessageChannelFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'create' }).open();
        });
        return () => h(Drawer);
      },
    });
    const createMounted = await mountTestComponent(CreateHost, {
      activeTenantId: DEFAULT_TENANT_ID,
    });
    try {
      setInputValueByTestId(
        document.body,
        'message-channel-webhook-url-input',
        'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=mock',
      );
      (
        document.body.querySelector(
          '[data-testid="message-channel-test-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(messageApiMocks.testMessageChannelApi).toHaveBeenCalledWith(
        expect.objectContaining({
          channelId: null,
          channelType: 'WECOM',
        }),
      );
      expect(
        document.body.querySelector(
          '[data-testid="message-channel-test-result"]',
        )?.textContent,
      ).toContain('连通性测试通过');
      // 群机器人不显示 platformShared 开关
      expect(
        document.body.querySelector(
          '[data-testid="message-channel-platform-shared-switch"]',
        ),
      ).toBeNull();
    } finally {
      createMounted.unmount();
    }

    // 2. 编辑 EMAIL 渠道：零明文回显，仅平台租户 0 显示 platformShared，非平台租户隐藏
    const EditHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: MessageChannelFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ channelId: '202', mode: 'edit' }).open();
        });
        return () => h(Drawer);
      },
    });
    const subTenantMounted = await mountTestComponent(EditHost, {
      activeTenantId: '1002',
    });
    try {
      const passwordInput = document.body
        .querySelector('[data-testid="message-channel-email-password-input"]')
        ?.querySelector('input') as HTMLInputElement;
      expect(passwordInput?.value ?? '').toBe('');
      expect(
        document.body.querySelector(
          '[data-testid="message-channel-platform-shared-switch"]',
        ),
      ).toBeNull();
    } finally {
      subTenantMounted.unmount();
    }

    const platformMounted = await mountTestComponent(EditHost, {
      activeTenantId: DEFAULT_TENANT_ID,
    });
    try {
      expect(
        document.body.querySelector(
          '[data-testid="message-channel-platform-shared-switch"]',
        ),
      ).not.toBeNull();
    } finally {
      platformMounted.unmount();
    }
  });

  it('renders authoritative HTML email preview in sandboxed iframe without fake card links', async () => {
    messageApiMocks.getMessageTemplateDetailApi.mockResolvedValue(
      buildSampleTemplate({
        channelType: 'EMAIL',
        contentTemplate: `<p>您好，${tplVar('userName')}</p><script>alert(1)</script>`,
        contentType: 'HTML',
        id: '302',
        templateCode: 'email_html_welcome',
        titleTemplate: `欢迎加入 ${tplVar('userName')}`,
        variableSchema: [
          {
            defaultValue: '',
            exampleValue: '张三',
            key: 'userName',
            label: '用户姓名',
            required: true,
          },
        ],
      }),
    );
    messageApiMocks.previewMessageTemplateApi.mockResolvedValue({
      missingVariables: [],
      renderedCard: null,
      renderedContent: '<p>您好，张三</p>',
      renderedSubject: '欢迎加入 张三',
    });

    const PreviewHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: MessageTemplateFormDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ mode: 'edit', templateId: '302' }).open();
        });
        return () =>
          h(Drawer, {
            channelOptions: [
              buildSampleChannelOption({
                channelCode: 'corp_smtp',
                channelName: '企业邮箱',
                channelType: 'EMAIL',
                id: '202',
              }),
            ],
          });
      },
    });

    const mounted = await mountTestComponent(PreviewHost);
    try {
      (
        document.body.querySelector(
          '[data-testid="message-template-preview-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(messageApiMocks.previewMessageTemplateApi).toHaveBeenCalledWith(
        expect.objectContaining({
          cardConfig: null,
          channelType: 'EMAIL',
          contentType: 'HTML',
          variables: { userName: '张三' },
        }),
      );

      const iframe = document.body.querySelector(
        '[data-testid="message-template-preview-iframe"]',
      ) as HTMLIFrameElement | null;
      expect(iframe).not.toBeNull();
      expect(iframe?.getAttribute('sandbox')).toBe('');
      expect(iframe?.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(iframe?.getAttribute('srcdoc')).toBe('<p>您好，张三</p>');
    } finally {
      mounted.unmount();
    }
  });

  it('enforces zero-PII recipient dropdown, <=100 limit, isTest disabling @all, and immutable log resend', async () => {
    vi.spyOn(Modal, 'confirm').mockImplementation((config) => {
      void config?.onOk?.();
      return { destroy: vi.fn(), update: vi.fn() };
    });

    messageApiMocks.getMessageTemplateDetailApi.mockResolvedValue(
      buildSampleTemplate({
        allowMentionAll: 1,
        channelType: 'SMS',
        contentType: 'TEXT',
        id: '303',
        templateCode: 'sms_verify',
        templateName: '短信验证码',
        variableSchema: [
          {
            defaultValue: '',
            exampleValue: '654321',
            key: 'code',
            label: '验证码',
            required: true,
          },
        ],
      }),
    );
    messageApiMocks.sendMessageApi.mockResolvedValue({
      batchId: 'batch_999',
      failedCount: 0,
      items: [
        {
          errorCode: null,
          errorMessage: null,
          logId: '501',
          receiverMasked: '138****0001',
          success: true,
        },
      ],
      status: 'SUCCESS',
      successCount: 1,
      totalCount: 1,
    });
    messageApiMocks.getMessageLogDetailApi.mockResolvedValue(
      buildSampleLog({ id: '401' }),
    );
    messageApiMocks.resendMessageLogApi.mockResolvedValue(
      buildSampleLog({ id: '402', retryFromLogId: '401', status: 'SUCCESS' }),
    );

    // 1. 手动发送抽屉：超 100 人阻断，合法提交显示回执并支持跳日志
    const viewLogsSpy = vi.fn();
    const SendHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: MessageSendDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ templateId: '303' }).open();
        });
        return () =>
          h(Drawer, {
            onViewLogs: (batchId: string) => viewLogsSpy(batchId),
          });
      },
    });
    const sendMounted = await mountTestComponent(SendHost);
    try {
      const over100 = Array.from(
        { length: 101 },
        (_, i) => `1380000${String(i).padStart(4, '0')}`,
      ).join(',');
      setInputValueByTestId(
        document.body,
        'message-send-receivers-input',
        over100,
      );
      await flushUi();

      expect(
        document.body.querySelector(
          '[data-testid="message-send-receiver-count"]',
        )?.textContent,
      ).toContain('101 / 100');

      (
        document.body.querySelector(
          '[data-testid="message-send-submit-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(messageApiMocks.sendMessageApi).not.toHaveBeenCalled();

      // 改为 1 个合法接收号 + 填写必填变量 -> 发送成功
      setInputValueByTestId(
        document.body,
        'message-send-receivers-input',
        '13800000001',
      );
      const varInput = document.body.querySelector(
        'input[aria-label="变量 验证码"]',
      ) as HTMLInputElement;
      varInput.value = '654321';
      varInput.dispatchEvent(new Event('input', { bubbles: true }));
      await flushUi();

      (
        document.body.querySelector(
          '[data-testid="message-send-submit-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      expect(messageApiMocks.sendMessageApi).toHaveBeenCalledWith(
        expect.objectContaining({
          isTest: true,
          receivers: ['13800000001'],
          templateId: '303',
          variables: { code: '654321' },
        }),
      );
      expect(
        document.body.querySelector('[data-testid="message-send-result"]')
          ?.textContent,
      ).toContain('138****0001');
      (
        document.body.querySelector(
          '[data-testid="message-send-view-logs-btn"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi();
      expect(viewLogsSpy).toHaveBeenCalledWith('batch_999');
    } finally {
      sendMounted.unmount();
    }

    // 2. 群机器人发信：试发态（默认 isTest=true）自动禁用 @all 开关
    messageApiMocks.getMessageTemplateDetailApi.mockResolvedValueOnce(
      buildSampleTemplate({
        allowMentionAll: 1,
        channelType: 'WECOM',
        id: '301',
      }),
    );
    const robotSendHost = defineComponent({
      setup() {
        const [Drawer, drawerApi] = useVbenDrawer({
          connectedComponent: MessageSendDrawer,
        });
        onMounted(() => {
          drawerApi.setData({ templateId: '301' }).open();
        });
        return () => h(Drawer);
      },
    });
    const robotSendMounted = await mountTestComponent(robotSendHost);
    try {
      const mentionAllSwitch = document.body.querySelector(
        '[data-testid="message-send-mention-all-switch"]',
      ) as HTMLButtonElement | null;
      expect(mentionAllSwitch).not.toBeNull();
      expect(mentionAllSwitch?.disabled).toBe(true);
    } finally {
      robotSendMounted.unmount();
    }

    // 3. 日志台账页签：canResend=true 显示重发按钮，canResend=false 隐藏；详情 <pre> 安全转义 XSS
    messageApiMocks.getMessageLogPageApi.mockResolvedValue(
      createPageResult(
        [
          buildSampleLog({ canResend: true, id: '401', status: 'FAILED' }),
          buildSampleLog({ canResend: false, id: '403', status: 'SUCCESS' }),
        ],
        2,
      ),
    );
    const logMounted = await mountTestComponent(MessageLogTab);
    try {
      const resend401 = logMounted.container.querySelector(
        '[data-testid="message-log-resend-btn-401"]',
      ) as HTMLButtonElement | null;
      const resend403 = logMounted.container.querySelector(
        '[data-testid="message-log-resend-btn-403"]',
      );
      expect(resend401).not.toBeNull();
      expect(resend403).toBeNull();

      resend401?.click();
      await flushUi(50);
      expect(messageApiMocks.resendMessageLogApi).toHaveBeenCalledWith('401');

      (
        logMounted.container.querySelector(
          '[data-testid="message-log-detail-btn-401"]',
        ) as HTMLButtonElement
      ).click();
      await flushUi(50);

      const detailDrawer = document.body.querySelector(
        '[data-testid="message-log-detail-drawer"]',
      );
      expect(detailDrawer?.querySelector('script')).toBeNull();
      expect(
        document.body.querySelector(
          '[data-testid="message-log-detail-snippet"]',
        )?.textContent,
      ).toContain('<script>alert(1)</script>');
    } finally {
      logMounted.unmount();
    }
  });
});
