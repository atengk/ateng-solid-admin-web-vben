import type { PageQuery } from '#/api';

/**
 * 轻量审批工作流前端强类型请求、响应、图与规范表单契约定义（全部雪花主键统一声明为 string）。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 流程节点类型（与后端 WorkflowNodeType 对齐）。 */
export type WorkflowNodeType =
  | 'CC_TASK'
  | 'END'
  | 'EXCLUSIVE_GATEWAY'
  | 'PARALLEL_GATEWAY'
  | 'SERVICE_TASK'
  | 'START'
  | 'USER_TASK';

/** 审批节点会签模式。 */
export type SignType = 'AND_SIGN' | 'OR_SIGN' | 'SINGLE';

/** 会签通过阈值类型。 */
export type AndSignThresholdType = 'ALL' | 'COUNT' | 'PERCENT';

/** 会签驳回短路策略。 */
export type AndSignRejectPolicy =
  | 'IMPOSSIBLE_TO_PASS'
  | 'ONE_REJECT'
  | 'WAIT_ALL';

/** 并行网关角色。 */
export type ParallelGatewayRole = 'FORK' | 'JOIN';

/** 审批人解析策略类型（开放 7 类后端受控类型）。 */
export type AssigneeType =
  | 'DEPT_LEADER'
  | 'FORM_FIELD'
  | 'REPORT_LINE'
  | 'ROLES'
  | 'STARTER'
  | 'STARTER_SELECT'
  | 'USERS';

/** 审批人解析为空时的兜底策略。 */
export type EmptyAssigneePolicy =
  | 'AUTO_PASS'
  | 'AUTO_REJECT'
  | 'FAIL_FAST'
  | 'FALLBACK_ASSIGNEE';

/** 撤回策略。 */
export type WithdrawPolicy =
  | 'ANYTIME_RUNNING'
  | 'BEFORE_FIRST_APPROVAL'
  | 'DISABLED';

/** 退回范围策略。 */
export type ReturnScope = 'ANY_PASSED' | 'PREVIOUS' | 'START';

/** 流程定义状态。 */
export type ProcessDefinitionStatus = 'DRAFT' | 'PUBLISHED' | 'SUSPENDED';

/** 流程实例状态。 */
export type ProcessInstanceStatus =
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'RUNNING'
  | 'TERMINATED'
  | 'WITHDRAWN';

/** 审批任务状态。 */
export type WorkflowTaskStatus =
  | 'APPROVED'
  | 'CANCELLED'
  | 'PENDING'
  | 'REJECTED'
  | 'RETURNED';

/** 抄送阅读状态。 */
export type CcReadStatus = 'READ' | 'UNREAD';

/** 后端节点字段权限枚举（大写）。 */
export type BackendFieldPermission =
  | 'EDITABLE'
  | 'HIDDEN'
  | 'READONLY'
  | 'REQUIRED';

/** 条件组逻辑关系。 */
export type ConditionLogic = 'AND' | 'OR';

/** 结构化条件运算符。 */
export type ConditionOperator =
  | 'CONTAINS'
  | 'EQ'
  | 'GT'
  | 'GTE'
  | 'IN'
  | 'IS_EMPTY'
  | 'IS_NOT_EMPTY'
  | 'LT'
  | 'LTE'
  | 'NE'
  | 'NOT_IN';

/** 审批流转动作类型。 */
export type WorkflowActionType =
  | 'ADMIN_REASSIGN'
  | 'ADMIN_TERMINATE'
  | 'APPROVE'
  | 'AUTO_PASS'
  | 'AUTO_REJECT'
  | 'CC'
  | 'REJECT'
  | 'RESUBMIT'
  | 'RETURN'
  | 'SERVICE_EXEC'
  | 'START'
  | 'TRANSFER'
  | 'WITHDRAW'
  | (string & {});

/** 审批附件三模上传模式。 */
export type WorkflowAttachmentUploadMode =
  | 'PRESIGNED_MULTIPART'
  | 'PRESIGNED_SINGLE'
  | 'SERVER_PROXY';

/** 双端同源规范叶子控件类型（14 类）。 */
export type CanonicalLeafWidgetType =
  | 'checkbox'
  | 'date-picker'
  | 'date-range'
  | 'dept-picker'
  | 'dict-select'
  | 'file-upload'
  | 'input'
  | 'input-number'
  | 'radio'
  | 'select'
  | 'switch'
  | 'textarea'
  | 'time-picker'
  | 'user-picker';

/** 双端同源规范容器控件类型（3 类）。 */
export type CanonicalContainerWidgetType = 'card' | 'grid' | 'subform';

/** 双端同源规范控件联合类型（14 + 3）。 */
export type CanonicalWidgetType =
  | CanonicalContainerWidgetType
  | CanonicalLeafWidgetType;

/** 结构化表单动态规则单条条件（零 eval）。 */
export interface CanonicalDynamicCondition {
  field?: string;
  operator?: string;
  sourceKey?: string;
  value?: unknown;
}

/** 结构化表单动态规则动作。 */
export interface CanonicalDynamicAction {
  disabled?: boolean;
  field?: string;
  required?: boolean;
  targetKey?: string;
  type?: 'disabled' | 'required' | 'value' | 'visible' | (string & {});
  value?: unknown;
  visible?: boolean;
}

/** 结构化表单动态联动规则。 */
export interface CanonicalDynamicRule {
  actions?: CanonicalDynamicAction[];
  conditions?: CanonicalDynamicCondition[];
  disabled?: boolean;
  field?: string;
  logic?: 'and' | 'AND' | 'or' | 'OR';
  operator?: string;
  otherwise?: CanonicalDynamicAction[];
  required?: boolean;
  sourceKey?: string;
  targetKey?: string;
  value?: unknown;
  visible?: boolean;
}

/** 规范表单选项项。 */
export interface CanonicalSelectOption {
  disabled?: boolean;
  label: string;
  value: boolean | number | string;
}

/** 规范表单单控件节点（纯 JSON，无外部组件库类型依赖）。 */
export interface CanonicalFormWidget {
  children?: CanonicalFormWidget[];
  defaultValue?: unknown;
  dynamicRules?: CanonicalDynamicRule[];
  id: string;
  label: string;
  layout?: {
    span?: number;
    [key: string]: unknown;
  };
  modelKey?: string;
  placeholder?: string;
  props: Record<string, unknown>;
  rules?: Array<Record<string, unknown>>;
  type: CanonicalWidgetType;
}

/** 规范表单完整 Schema。 */
export interface CanonicalFormSchema {
  description?: string;
  dynamicRules?: CanonicalDynamicRule[];
  formConfig: Record<string, unknown>;
  id?: string;
  title?: string;
  version: string;
  widgets: CanonicalFormWidget[];
}

/** 节点会签配置。 */
export interface AndSignConfig {
  rejectPolicy?: AndSignRejectPolicy;
  thresholdType?: AndSignThresholdType;
  thresholdValue?: number;
}

/** 节点审批人配置。 */
export interface AssigneeConfig {
  formField?: string;
  level?: number;
  params?: Record<string, unknown>;
  type: AssigneeType;
  values?: string[];
}

/** 单条结构化条件规则。 */
export interface ConditionRule {
  fieldPath: string;
  operator: ConditionOperator;
  value?: unknown;
}

/** 结构化条件组。 */
export interface ConditionGroup {
  groups?: ConditionGroup[];
  logic: ConditionLogic;
  rules?: ConditionRule[];
}

/** 流程图节点定义（几何坐标保存在 properties.{x,y,width,height}）。 */
export interface WorkflowNode {
  andSignConfig?: AndSignConfig;
  assigneeConfig?: AssigneeConfig;
  emptyAssigneePolicy?: EmptyAssigneePolicy;
  endStatus?: ProcessInstanceStatus;
  fallbackAssigneeIds?: string[];
  gatewayRole?: ParallelGatewayRole;
  handlerKey?: string;
  nodeId: string;
  nodeName: string;
  nodeType: WorkflowNodeType;
  properties?: Record<string, unknown>;
  signType?: SignType;
}

/** 流程图连线定义（折线锚点保存在 properties.{pointsList,text}）。 */
export interface WorkflowEdge {
  conditionGroup?: ConditionGroup;
  defaultEdge?: boolean;
  edgeId: string;
  edgeName?: string;
  priority?: number;
  properties?: Record<string, unknown>;
  sourceNodeId: string;
  spelExpression?: string;
  targetNodeId: string;
}

/** 后端标准流程图结构。 */
export interface ProcessGraph {
  edges: WorkflowEdge[];
  nodes: WorkflowNode[];
}

/** 流程全局策略。 */
export interface ProcessPolicy {
  fieldPermissionMode?: 'REJECT' | 'STRIP' | (string & {});
  preventDuplicateActiveBusinessKey?: boolean;
  withdrawPolicy?: WithdrawPolicy;
}

/** 白名单 SERVICE_TASK 处理器元数据。 */
export interface WorkflowServiceHandlerVO {
  description?: string;
  displayName: string;
  handlerKey: string;
}

/** 内置只读示范流程预设模板。 */
export interface WorkflowPresetVO {
  category: string;
  categoryLabel?: string;
  description?: string;
  fieldPermissions: Record<string, Record<string, BackendFieldPermission>>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  name: string;
  policy?: ProcessPolicy;
  presetKey: string;
  suggestedKey: string;
}

/** 流程定义主模板及草稿视图对象。 */
export interface WorkflowDefinitionVO {
  category?: string;
  categoryLabel?: string;
  createTime?: string;
  draftFieldPermissions?: Record<
    string,
    Record<string, BackendFieldPermission>
  >;
  draftFormSchema?: Record<string, unknown>;
  draftGraph?: null | ProcessGraph;
  draftPolicy?: null | ProcessPolicy;
  id: string;
  latestVersion?: null | number;
  name: string;
  processKey: string;
  publishedVersion?: null | number;
  spelEnabled: boolean;
  status: ProcessDefinitionStatus;
  statusLabel?: string;
  tenantId: string;
  updateTime?: string;
  version?: null | number;
}

/** 已发布不可变版本快照视图对象。 */
export interface WorkflowDefinitionVersionVO {
  category?: string;
  categoryLabel?: string;
  createTime?: string;
  fieldPermissions: Record<string, Record<string, BackendFieldPermission>>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  id: string;
  name: string;
  policy?: null | ProcessPolicy;
  processDefId: string;
  processKey: string;
  spelEnabled: boolean;
  tenantId: string;
  versionNo: number;
}

/** 干跑校验单条诊断问题。 */
export interface WorkflowValidationIssueVO {
  code?: number;
  errorKey?: string;
  message: string;
  path?: string;
}

/** 干跑校验结果。 */
export interface WorkflowValidationVO {
  issues: WorkflowValidationIssueVO[];
  valid: boolean;
}

/** 部门选项节点（含负责人 ID）。 */
export interface WorkflowDeptOptionVO {
  children: WorkflowDeptOptionVO[];
  deptName: string;
  id: string;
  leaderUserId?: null | string;
  parentId: string;
  sort?: number;
}

/** 角色选项节点。 */
export interface WorkflowRoleOptionVO {
  id: string;
  roleKey: string;
  roleName: string;
  sort?: number;
}

/** 脱敏在职人员选项节点（不含手机号、邮箱）。 */
export interface WorkflowUserOptionVO {
  deptId?: null | string;
  deptName?: null | string;
  nickname: string;
  userId: string;
  username: string;
}

/** 统一选人非敏感选项聚合视图。 */
export interface WorkflowRecipientOptionsVO {
  departments: WorkflowDeptOptionVO[];
  roles: WorkflowRoleOptionVO[];
  users: WorkflowUserOptionVO[];
}

/** 发起人自选审批人节点候选规则摘要。 */
export interface StarterSelectableNodeVO {
  candidateIds: string[];
  candidateType?: 'DEPT' | 'ROLE' | 'USER' | null | (string & {});
  multiple: boolean;
  nodeId: string;
  nodeName: string;
}

/** 发起申请页可用流程定义视图。 */
export interface WorkflowAvailableDefinitionVO {
  category?: string;
  categoryLabel?: string;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  name: string;
  policy?: null | ProcessPolicy;
  processKey: string;
  startFieldPermissions: Record<string, BackendFieldPermission>;
  starterSelectableNodes: StarterSelectableNodeVO[];
  versionNo: number;
}

/** 流程实例列表行与概要视图。 */
export interface WorkflowInstanceVO {
  bizKey?: null | string;
  bizType?: null | string;
  businessKey?: null | string;
  endTime?: null | string;
  formData: Record<string, unknown>;
  id: string;
  processDefId: string;
  processKey: string;
  processName?: null | string;
  starterId: string;
  starterName?: null | string;
  startTime?: string;
  status: ProcessInstanceStatus;
  statusLabel?: null | string;
  tenantId: string;
  title: string;
  variables: Record<string, unknown>;
  versionNo: number;
}

/** 不可变审批流转流水视图。 */
export interface WorkflowTaskHistoryVO {
  actionLabel?: null | string;
  actionType: WorkflowActionType;
  comment?: null | string;
  id: string;
  instanceId: string;
  nodeId?: null | string;
  nodeName?: null | string;
  operateTime?: string;
  operatorId?: null | string;
  operatorName?: null | string;
  targetNodeId?: null | string;
  targetUserId?: null | string;
  targetUserName?: null | string;
  taskId?: null | string;
  tenantId: string;
}

/** 待办与已办任务行视图。 */
export interface WorkflowTaskVO {
  assigneeId: string;
  assigneeInactive: boolean;
  assigneeName?: null | string;
  comment?: null | string;
  createTime?: string;
  dueTime?: null | string;
  finishTime?: null | string;
  id: string;
  instanceId: string;
  nodeId: string;
  nodeName?: null | string;
  processKey?: null | string;
  signType?: SignType;
  starterId?: null | string;
  starterName?: null | string;
  status: WorkflowTaskStatus;
  statusLabel?: null | string;
  tenantId: string;
  title?: null | string;
  tokenId?: null | string;
}

/** 流程实例全量聚合详情视图。 */
export interface WorkflowInstanceDetailVO {
  canIntervene: boolean;
  canResubmit: boolean;
  canWithdraw: boolean;
  effectiveFieldPermissions: Record<string, BackendFieldPermission>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  histories: WorkflowTaskHistoryVO[];
  instance: WorkflowInstanceVO;
  nodeStatusMap: Record<string, string>;
  pendingTasks: WorkflowTaskVO[];
  policy?: null | ProcessPolicy;
  starterSelectableNodes: StarterSelectableNodeVO[];
  viewMode: 'MONITOR' | 'PERSONAL' | (string & {});
}

/** 待办可执行动作策略。 */
export interface TaskAvailableActionsVO {
  approve: boolean;
  cc: boolean;
  reject: boolean;
  returnScope?: null | ReturnScope | (string & {});
  returnTask: boolean;
  transfer: boolean;
}

/** 待办办理详情视图。 */
export interface WorkflowTaskDetailVO {
  availableActions: TaskAvailableActionsVO;
  fieldPermissions: Record<string, BackendFieldPermission>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  histories: WorkflowTaskHistoryVO[];
  instance: WorkflowInstanceVO;
  nodeStatusMap: Record<string, string>;
  task: WorkflowTaskVO;
}

/** 允许退回的前置节点视图。 */
export interface WorkflowReturnableNodeVO {
  nodeId: string;
  nodeName: string;
  nodeType: WorkflowNodeType;
}

/** 抄送收件箱记录视图。 */
export interface WorkflowCcRecordVO {
  comment?: null | string;
  createTime?: string;
  id: string;
  instanceId: string;
  nodeId?: null | string;
  nodeName?: null | string;
  processKey?: null | string;
  readStatus: CcReadStatus;
  readTime?: null | string;
  receiverId: string;
  receiverName?: null | string;
  senderId?: null | string;
  senderName?: null | string;
  taskId?: null | string;
  tenantId: string;
  title?: null | string;
}

/** 工作台四 Tab 徽标统计视图。 */
export interface WorkflowWorkbenchCountsVO {
  returnedCount: number;
  todoCount: number;
  unreadCcCount: number;
}

/** 附件上传预签名分片项。 */
export interface WorkflowAttachmentPartUrlVO {
  headers?: Record<string, string>;
  partNumber: number;
  uploadUrl: string;
}

/** 审批附件上传初始化响应。 */
export interface WorkflowAttachmentInitVO {
  expireAt: string;
  partSize: number;
  partUrls?: WorkflowAttachmentPartUrlVO[];
  totalParts: number;
  uploadHeaders?: Record<string, string>;
  uploadMode: WorkflowAttachmentUploadMode;
  uploadToken: string;
  uploadUrl?: null | string;
}

/** 审批附件完成上传脱敏视图。 */
export interface WorkflowAttachmentVO {
  contentType: string;
  fileId: string;
  fileName: string;
  fileSize: number;
}

/** 审批附件现签下载短链视图。 */
export interface WorkflowAttachmentDownloadVO {
  contentType: string;
  downloadUrl: string;
  expireAt: string;
  fileId: string;
  fileName: string;
  fileSize: number;
}

/** 流程定义分页查询参数。 */
export interface WorkflowDefinitionPageQuery extends PageQuery {
  category?: string;
  nameKeyword?: string;
  processKey?: string;
  status?: ProcessDefinitionStatus;
}

/** 干跑校验请求载荷。 */
export interface WorkflowValidateDefinitionRequest {
  fieldPermissions?: Record<string, Record<string, BackendFieldPermission>>;
  formSchema?: Record<string, unknown>;
  graph: ProcessGraph;
  policy?: ProcessPolicy;
  processKey?: string;
}

/** 保存流程定义草稿请求载荷。 */
export interface WorkflowSaveDraftRequest {
  category?: string;
  fieldPermissions?: Record<string, Record<string, BackendFieldPermission>>;
  formSchema?: Record<string, unknown>;
  graph: ProcessGraph;
  name: string;
  policy?: ProcessPolicy;
  processKey: string;
  version?: number;
}

/** 发起审批实例请求载荷。 */
export interface WorkflowInstanceStartRequest {
  bizKey?: string;
  bizType?: string;
  businessKey?: string;
  ccUserIds?: string[];
  comment?: string;
  formData?: Record<string, unknown>;
  preventDuplicateActiveBusinessKey?: boolean;
  processKey: string;
  starterSelectedAssignees?: Record<string, string[]>;
  title?: string;
  variables?: Record<string, unknown>;
  versionNo?: number;
}

/** 重提退回实例请求载荷。 */
export interface WorkflowInstanceResubmitRequest {
  ccUserIds?: string[];
  comment?: string;
  formData?: Record<string, unknown>;
  starterSelectedAssignees?: Record<string, string[]>;
  variables?: Record<string, unknown>;
}

/** 撤回在途实例请求载荷。 */
export interface WorkflowInstanceWithdrawRequest {
  comment?: string;
}

/** 流程实例分页查询参数。 */
export interface WorkflowInstancePageQuery extends PageQuery {
  businessKey?: string;
  processKey?: string;
  starterId?: string;
  status?: ProcessInstanceStatus;
  titleKeyword?: string;
}

/** 任务分页查询参数。 */
export interface WorkflowTaskPageQuery extends PageQuery {
  instanceId?: string;
  nodeId?: string;
  status?: WorkflowTaskStatus;
}

/** 同意审批待办请求载荷。 */
export interface WorkflowApproveTaskRequest {
  ccUserIds?: string[];
  comment?: string;
  formData?: Record<string, unknown>;
}

/** 驳回终止待办请求载荷。 */
export interface WorkflowRejectTaskRequest {
  ccUserIds?: string[];
  comment?: string;
}

/** 退回前置节点请求载荷。 */
export interface WorkflowReturnTaskRequest {
  ccUserIds?: string[];
  comment?: string;
  targetNodeId: string;
}

/** 转办待办请求载荷。 */
export interface WorkflowTransferTaskRequest {
  ccUserIds?: string[];
  comment?: string;
  targetUserId: string;
}

/** 人工抄送请求载荷。 */
export interface WorkflowCcProcessRequest {
  comment?: string;
  receiverIds: string[];
  taskId?: string;
}

/** 抄送分页查询参数。 */
export interface WorkflowCcPageQuery extends PageQuery {
  instanceId?: string;
  readStatus?: CcReadStatus;
}

/** 批量已读请求载荷。 */
export interface WorkflowCcReadBatchRequest {
  ccIds: string[];
}

/** 管理员强制改派请求载荷。 */
export interface WorkflowAdminReassignRequest {
  reason?: string;
  targetUserId: string;
}

/** 管理员强制终止请求载荷。 */
export interface WorkflowAdminTerminateRequest {
  reason?: string;
}

/** 审批附件上传初始化请求。 */
export interface WorkflowAttachmentInitRequest {
  contentType?: string;
  fileName: string;
  fileSize: number;
}

/** 审批附件上传完成确认请求。 */
export interface WorkflowAttachmentCompleteRequest {
  uploadToken: string;
}

/** 标准流程定义 JSON 导入导出脱敏载荷。 */
export interface WorkflowExportDefinitionPayload {
  category?: string;
  fieldPermissions: Record<string, Record<string, BackendFieldPermission>>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  name: string;
  policy?: ProcessPolicy;
  processKey: string;
  schemaVersion: '1.0';
}
