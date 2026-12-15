import type {
  ProcessGraph,
  WorkflowTaskHistoryVO,
  WorkflowTaskVO,
} from '../api/types';

import { describe, expect, it, vi } from 'vitest';

import extWorkflowDescriptor from '..';
import {
  putAttachmentPresignedObjectApi,
  sanitizeAttachmentDirectUploadHeaders,
} from '../api/workflow';
import { uploadWorkflowAttachment } from '../composables/use-workflow-attachment-upload';
import { filterSelectableUsers } from '../composables/use-workflow-recipients';
import {
  createCcColumns,
  createDefinitionColumns,
  createDoneColumns,
  createManageInstanceColumns,
  createMyStartedColumns,
  createTodoColumns,
  sumVisibleColumnWidths,
} from '../workflow-config';
import {
  buildInitialFormValues,
  evaluateDynamicRules,
  extractFormFieldSummaries,
  filterSubmittableFormData,
  normalizeCanonicalFormSchema,
  parseWorkflowDefinitionImportJson,
  resolveEffectiveFieldState,
} from '../workflow-helper';
import {
  buildWorkflowSvgLayout,
  mapBackendNodeStatusToSvg,
} from '../workflow-svg-layout';

/**
 * 轻量审批工作流 VBen 生态端核心单元测试：
 * 覆盖 14+3 规范表单与二级字段权限、零 `eval` 动态规则、纯 SVG 布局与折线兜底、
 * 三模附件直传请求头清洗、JSON 导入校验解析及全表格 1440px 视口列宽预算守卫。
 *
 * @author Ateng
 * @since 2026-12-15
 */

describe('ext-workflow pure VBen runtime helpers, SVG layout & upload guards', () => {
  it('normalizes 14+3 canonical widgets, strips dangerous props, and blocks nested subforms', () => {
    const schema = normalizeCanonicalFormSchema({
      widgets: [
        {
          id: 'g1',
          label: '基础信息',
          type: 'grid',
          children: [
            {
              id: 'w_title',
              label: '标题',
              modelKey: 'title',
              props: {
                onClick: 'alert(1)',
                placeholder: '输入标题',
                script: 'hack()',
              },
              rules: [{ required: true, validator: 'evil()' }],
              type: 'input',
            },
            {
              id: 'w_reason',
              label: '事由',
              modelKey: 'reason',
              props: {},
              type: 'textarea',
            },
            {
              id: 'w_amount',
              label: '金额',
              modelKey: 'amount',
              props: { min: 0 },
              type: 'input-number',
            },
            {
              id: 'w_type',
              label: '类型',
              modelKey: 'leaveType',
              options: [{ label: '年假', value: 'annual' }],
              props: {},
              type: 'select',
            },
          ],
        },
        {
          id: 'c1',
          label: '扩展项',
          type: 'card',
          children: [
            {
              id: 'w_r',
              label: '单选',
              modelKey: 'r',
              props: {},
              type: 'radio',
            },
            {
              id: 'w_c',
              label: '多选',
              modelKey: 'c',
              props: {},
              type: 'checkbox-group',
            },
            {
              id: 'w_s',
              label: '开关',
              modelKey: 's',
              props: {},
              type: 'switch',
            },
            {
              id: 'w_d',
              label: '日期',
              modelKey: 'd',
              props: {},
              type: 'date-picker',
            },
            {
              id: 'w_dr',
              label: '区间',
              modelKey: 'dr',
              props: {},
              type: 'date-range',
            },
            {
              id: 'w_t',
              label: '时间',
              modelKey: 't',
              props: {},
              type: 'time-picker',
            },
            {
              id: 'w_dict',
              label: '字典',
              modelKey: 'dict',
              dictType: 'sys_yes_no',
              props: {},
              type: 'dict-select',
            },
            {
              id: 'w_u',
              label: '人员',
              modelKey: 'u',
              props: {},
              type: 'user-picker',
            },
            {
              id: 'w_dp',
              label: '部门',
              modelKey: 'dp',
              props: {},
              type: 'dept-picker',
            },
            {
              id: 'w_f',
              label: '附件',
              modelKey: 'files',
              props: {},
              type: 'file-upload',
            },
          ],
        },
        {
          id: 'sf1',
          label: '报销明细',
          modelKey: 'expenseItems',
          type: 'subform',
          children: [
            {
              id: 'sf_name',
              label: '科目',
              modelKey: 'itemName',
              props: {},
              type: 'input',
            },
            {
              id: 'sf_amt',
              label: '金额',
              modelKey: 'itemAmount',
              props: {},
              type: 'input-number',
            },
            {
              id: 'sf_bad',
              label: '嵌套子表',
              modelKey: 'nested',
              props: {},
              type: 'subform',
              children: [],
            },
          ],
        },
      ],
    });

    const summaries = extractFormFieldSummaries(
      schema as unknown as Record<string, unknown>,
    );
    expect(summaries.map((item) => item.key)).toEqual([
      'title',
      'reason',
      'amount',
      'leaveType',
      'r',
      'c',
      's',
      'd',
      'dr',
      't',
      'dict',
      'u',
      'dp',
      'files',
      'expenseItems',
      'expenseItems.itemName',
      'expenseItems.itemAmount',
    ]);

    const firstChild = schema.widgets[0]?.children?.[0];
    expect(firstChild?.props).toEqual({ placeholder: '输入标题' });
    expect(firstChild?.rules).toEqual([{ required: true }]);

    const initial = buildInitialFormValues(
      schema as unknown as Record<string, unknown>,
    );
    expect(initial.expenseItems).toEqual([]);
    expect(initial.files).toEqual([]);
    expect(initial.s).toBe(false);
  });

  it('evaluates structured DynamicRules without eval and enforces HIDDEN/READONLY precedence', () => {
    const schema = normalizeCanonicalFormSchema({
      dynamicRules: [
        {
          actions: [
            { targetKey: 'detailNote', type: 'visible', value: true },
            { targetKey: 'detailNote', type: 'required', value: true },
            { targetKey: 'approverTip', type: 'value', value: '需总监复核' },
          ],
          conditions: [
            { operator: 'gte', sourceKey: 'amount', value: 5000 },
            { operator: 'eq', sourceKey: 'urgent', value: true },
          ],
          logic: 'and',
          otherwise: [
            { targetKey: 'detailNote', type: 'visible', value: false },
            { targetKey: 'detailNote', type: 'required', value: false },
          ],
        },
      ],
      widgets: [
        {
          id: 'w1',
          label: '金额',
          modelKey: 'amount',
          props: {},
          type: 'input-number',
        },
        {
          id: 'w2',
          label: '加急',
          modelKey: 'urgent',
          props: {},
          type: 'switch',
        },
        {
          id: 'w3',
          label: '说明',
          modelKey: 'detailNote',
          props: {},
          type: 'textarea',
        },
        {
          id: 'w4',
          label: '提示',
          modelKey: 'approverTip',
          props: {},
          type: 'input',
        },
        {
          children: [
            {
              id: 'c1',
              label: '科目',
              modelKey: 'subject',
              props: {},
              type: 'input',
            },
            {
              id: 'c2',
              label: '机密备注',
              modelKey: 'secret',
              props: {},
              type: 'input',
            },
          ],
          id: 'sf',
          label: '明细',
          modelKey: 'items',
          props: {},
          type: 'subform',
        },
      ],
    });

    const hit = evaluateDynamicRules(schema, { amount: 6000, urgent: true });
    expect(hit.detailNote).toEqual({ required: true, visible: true });
    expect(hit.approverTip).toEqual({
      hasValueOverride: true,
      valueOverride: '需总监复核',
    });

    // HIDDEN 与 READONLY 不可被动态规则覆写
    expect(
      resolveEffectiveFieldState(
        'detailNote',
        { detailNote: 'HIDDEN' },
        false,
        false,
        hit.detailNote,
      ),
    ).toEqual({
      disabled: true,
      permission: 'HIDDEN',
      required: false,
      visible: false,
    });
    expect(
      resolveEffectiveFieldState(
        'detailNote',
        { detailNote: 'READONLY' },
        false,
        true,
        hit.detailNote,
      ),
    ).toEqual({
      disabled: true,
      permission: 'READONLY',
      required: false,
      visible: true,
    });

    const submitted = filterSubmittableFormData(
      {
        amount: 6000,
        detailNote: 'secret',
        items: [{ secret: 'x', subject: '差旅' }],
        urgent: true,
      },
      schema as unknown as Record<string, unknown>,
      {
        detailNote: 'HIDDEN',
        'items.secret': 'HIDDEN',
      },
    );
    expect(submitted).toEqual({
      amount: 6000,
      items: [{ subject: '差旅' }],
      urgent: true,
    });
  });

  it('builds pure SVG layout preserving pointsList, auto-routing orthogonal fallback, and merging audit histories', () => {
    const graph: ProcessGraph = {
      edges: [
        {
          edgeId: 'e1',
          edgeName: '提交',
          properties: {
            pointsList: [
              { x: 180, y: 120 },
              { x: 260, y: 120 },
            ],
            text: { x: 220, y: 108 },
          },
          sourceNodeId: 'start',
          targetNodeId: 'n1',
        },
        {
          edgeId: 'e2',
          edgeName: '金额>=500',
          sourceNodeId: 'n1',
          targetNodeId: 'end',
        },
      ],
      nodes: [
        {
          nodeId: 'start',
          nodeName: '开始',
          nodeType: 'START',
          properties: { height: 54, width: 120, x: 120, y: 120 },
        },
        {
          nodeId: 'n1',
          nodeName: '部门主管审批',
          nodeType: 'USER_TASK',
          properties: { height: 72, width: 168, x: 344, y: 120 },
        },
        {
          nodeId: 'end',
          nodeName: '结束',
          nodeType: 'END',
          properties: { height: 54, width: 120, x: 580, y: 220 },
        },
      ],
    };

    const histories: WorkflowTaskHistoryVO[] = [
      {
        actionType: 'APPROVE',
        comment: '同意',
        id: 'h1',
        instanceId: 'inst1',
        nodeId: 'n1',
        operatorName: '张三',
        tenantId: '0',
      },
    ];
    const pendingTasks: WorkflowTaskVO[] = [
      {
        assigneeId: 'u2',
        assigneeInactive: true,
        assigneeName: '李四（已离职）',
        id: 't1',
        instanceId: 'inst1',
        nodeId: 'n1',
        status: 'PENDING',
        tenantId: '0',
      },
    ];

    const layout = buildWorkflowSvgLayout(
      graph,
      { end: 'PENDING', n1: 'CURRENT', start: 'COMPLETED' },
      histories,
      pendingTasks,
    );

    expect(mapBackendNodeStatusToSvg('COMPLETED')).toBe('completed');
    expect(mapBackendNodeStatusToSvg('CURRENT')).toBe('current');
    expect(mapBackendNodeStatusToSvg('RETURNED')).toBe('rejected');
    expect(mapBackendNodeStatusToSvg('WITHDRAWN')).toBe('terminated');
    expect(mapBackendNodeStatusToSvg('OTHER')).toBe('pending');

    expect(layout.edges[0]?.usedFallbackRouting).toBe(false);
    expect(layout.edges[0]?.pointsAttr).toBe('180,120 260,120');
    expect(layout.edges[0]?.labelX).toBe(220);
    expect(layout.edges[0]?.status).toBe('completed');

    expect(layout.edges[1]?.usedFallbackRouting).toBe(true);
    expect(layout.edges[1]?.points.length).toBeGreaterThanOrEqual(3);

    const n1 = layout.nodes.find((item) => item.nodeId === 'n1');
    expect(n1?.status).toBe('current');
    expect(n1?.hasInactiveAssignee).toBe(true);
    expect(n1?.auditRecords).toHaveLength(1);
    expect(layout.viewBox.split(' ')).toHaveLength(4);
  });

  it('sanitizes presigned upload headers and orchestrates 3-mode attachment uploads cleanly', async () => {
    const cleaned = sanitizeAttachmentDirectUploadHeaders({
      Authorization: 'Bearer secret',
      Connection: 'keep-alive',
      'Content-Length': '123',
      'Content-Type': 'application/pdf',
      Host: 'example.com',
      'satoken-admin': 'tok',
      'X-Tenant-Id': '100',
      'x-amz-acl': 'private',
    });
    expect(cleaned).toEqual({
      'Content-Type': 'application/pdf',
      'x-amz-acl': 'private',
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    try {
      await putAttachmentPresignedObjectApi(
        'https://storage.example.com/presigned',
        new Blob(['hello']),
        { 'Content-Type': 'text/plain', 'satoken-admin': 'tok' },
      );
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://storage.example.com/presigned',
        expect.objectContaining({
          credentials: 'omit',
          headers: { 'Content-Type': 'text/plain' },
          method: 'PUT',
        }),
      );
    } finally {
      fetchSpy.mockRestore();
    }

    const proxyPart = vi.fn().mockResolvedValue(undefined);
    const completeUpload = vi.fn().mockResolvedValue({
      contentType: 'text/plain',
      fileId: '9001',
      fileName: 'note.txt',
      fileSize: 10,
    });
    const file = new File(['0123456789'], 'note.txt', { type: 'text/plain' });
    const receipt = await uploadWorkflowAttachment(
      file,
      {},
      {
        completeUpload,
        initUpload: vi.fn().mockResolvedValue({
          expireAt: '2026-12-15 23:00:00',
          partSize: 4,
          totalParts: 3,
          uploadMode: 'SERVER_PROXY',
          uploadToken: 'up-tok',
        }),
        uploadProxyPart: proxyPart,
      },
    );

    expect(proxyPart).toHaveBeenCalledTimes(3);
    expect(completeUpload).toHaveBeenCalledWith(
      { uploadToken: 'up-tok' },
      undefined,
    );
    expect(receipt.fileId).toBe('9001');
  });

  it('parses workflow JSON import safely, filters starter-selectable users, and respects 1440px column budgets', () => {
    expect(() => parseWorkflowDefinitionImportJson('')).toThrow(
      '请先粘贴或选择流程定义 JSON 文件',
    );
    expect(() => parseWorkflowDefinitionImportJson('{bad')).toThrow(
      'JSON 语法无效',
    );
    expect(() => parseWorkflowDefinitionImportJson('{"name":"demo"}')).toThrow(
      'graph.nodes / graph.edges',
    );

    const parsed = parseWorkflowDefinitionImportJson(
      JSON.stringify({
        category: 'hr',
        fieldPermissions: {},
        formSchema: { version: '1.0', widgets: [] },
        graph: { edges: [], nodes: [] },
        name: '请假流程',
        processKey: 'leave_demo',
      }),
    );
    expect(parsed.category).toBe('HR');
    expect(parsed.processKey).toBe('leave_demo');

    const filtered = filterSelectableUsers(
      {
        candidateIds: ['d1'],
        candidateType: 'DEPT',
        multiple: false,
        nodeId: 'n1',
        nodeName: '负责人',
      },
      [
        { deptId: 'd1', nickname: '甲', userId: 'u1', username: 'a' },
        { deptId: 'd2', nickname: '乙', userId: 'u2', username: 'b' },
      ],
    );
    expect(filtered.map((item) => item.userId)).toEqual(['u1']);

    // 1440px 视口默认可见列宽总和守卫（<= 1146px）
    expect(
      sumVisibleColumnWidths(createDefinitionColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(sumVisibleColumnWidths(createTodoColumns())).toBeLessThanOrEqual(
      1146,
    );
    expect(sumVisibleColumnWidths(createDoneColumns())).toBeLessThanOrEqual(
      1146,
    );
    expect(
      sumVisibleColumnWidths(createMyStartedColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(sumVisibleColumnWidths(createCcColumns())).toBeLessThanOrEqual(1146);
    expect(
      sumVisibleColumnWidths(createManageInstanceColumns()),
    ).toBeLessThanOrEqual(1146);
    expect(extWorkflowDescriptor.id).toBe('workflow');
    expect(extWorkflowDescriptor.slots ?? []).toEqual([]);
  });
});
