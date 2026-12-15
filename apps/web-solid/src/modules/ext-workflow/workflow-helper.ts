import type {
  BackendFieldPermission,
  CanonicalDynamicAction,
  CanonicalDynamicCondition,
  CanonicalDynamicRule,
  CanonicalFormSchema,
  CanonicalFormWidget,
  CanonicalWidgetType,
  ProcessDefinitionStatus,
  ProcessGraph,
  ProcessInstanceStatus,
  ProcessPolicy,
  SignType,
  WorkflowActionType,
  WorkflowExportDefinitionPayload,
  WorkflowNodeType,
  WorkflowTaskStatus,
} from './api/types';

/**
 * 轻量审批工作流权限码、双端同源 14+3 规范表单归一化、结构化 DynamicRule 零 eval 求值引擎与 JSON 导入导出工具。
 *
 * @author Ateng
 * @since 2026-12-15
 */

export const WORKFLOW_PERMS = {
  APPROVE: 'ext:workflow:approve',
  DEFINITION: 'ext:workflow:definition',
  INTERVENE: 'ext:workflow:intervene',
  MONITOR: 'ext:workflow:monitor',
  PUBLISH: 'ext:workflow:publish',
  START: 'ext:workflow:start',
} as const;

export const WORKFLOW_OBSERVATION_BLOCKED_TIP =
  '当前处于平台超管跨租户观察态，仅允许流程定义治理与实例监控，禁止发起、审批、转办、抄送或上传个人草案附件。';

/** 双端同源 14 类规范叶子控件白名单（与后端 WorkflowDefinitionValidator 严格一致）。 */
export const CANONICAL_LEAF_WIDGET_TYPES = [
  'input',
  'textarea',
  'input-number',
  'select',
  'radio',
  'checkbox',
  'switch',
  'date-picker',
  'date-range',
  'time-picker',
  'dict-select',
  'user-picker',
  'dept-picker',
  'file-upload',
] as const;

/** 双端同源 3 类规范容器控件白名单。 */
export const CANONICAL_CONTAINER_WIDGET_TYPES = [
  'grid',
  'card',
  'subform',
] as const;

export const CANONICAL_LEAF_WIDGET_SET = new Set<string>(
  CANONICAL_LEAF_WIDGET_TYPES,
);
export const CANONICAL_CONTAINER_WIDGET_SET = new Set<string>(
  CANONICAL_CONTAINER_WIDGET_TYPES,
);

export const WORKFLOW_CATEGORY_OPTIONS = [
  { label: '综合行政', value: 'GENERAL' },
  { label: '人事考勤', value: 'HR' },
  { label: '财务费控', value: 'FINANCE' },
  { label: '研发运维', value: 'IT' },
  { label: '采购合同', value: 'PURCHASE' },
  { label: '其他', value: 'OTHER' },
] as const;

export const WORKFLOW_DEFINITION_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: ProcessDefinitionStatus;
}> = [
  { label: '草稿', value: 'DRAFT' },
  { label: '已发布', value: 'PUBLISHED' },
  { label: '已挂起', value: 'SUSPENDED' },
];

export const WORKFLOW_INSTANCE_STATUS_OPTIONS: ReadonlyArray<{
  label: string;
  value: ProcessInstanceStatus;
}> = [
  { label: '审批中', value: 'RUNNING' },
  { label: '已退回', value: 'RETURNED' },
  { label: '已通过', value: 'APPROVED' },
  { label: '已驳回', value: 'REJECTED' },
  { label: '已撤回', value: 'WITHDRAWN' },
  { label: '已终止', value: 'TERMINATED' },
];

export type AntTagColor =
  | 'default'
  | 'error'
  | 'processing'
  | 'success'
  | 'warning';

export interface TagVisualMeta {
  color: AntTagColor;
  label: string;
}

export function resolveDefinitionStatusMeta(
  status?: null | string,
): TagVisualMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'DRAFT': {
      return { color: 'default', label: '草稿' };
    }
    case 'PUBLISHED': {
      return { color: 'success', label: '已发布' };
    }
    case 'SUSPENDED': {
      return { color: 'warning', label: '已挂起' };
    }
    default: {
      return { color: 'default', label: status || '未知' };
    }
  }
}

export function resolveInstanceStatusMeta(
  status?: null | string,
): TagVisualMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'APPROVED': {
      return { color: 'success', label: '已通过' };
    }
    case 'REJECTED': {
      return { color: 'error', label: '已驳回' };
    }
    case 'RETURNED': {
      return { color: 'warning', label: '已退回' };
    }
    case 'RUNNING': {
      return { color: 'processing', label: '审批中' };
    }
    case 'TERMINATED': {
      return { color: 'error', label: '已终止' };
    }
    case 'WITHDRAWN': {
      return { color: 'default', label: '已撤回' };
    }
    default: {
      return { color: 'default', label: status || '未知' };
    }
  }
}

export function resolveTaskStatusMeta(
  status?: null | (string & {}) | WorkflowTaskStatus,
): TagVisualMeta {
  switch ((status ?? '').toUpperCase()) {
    case 'APPROVED': {
      return { color: 'success', label: '已同意' };
    }
    case 'CANCELLED': {
      return { color: 'default', label: '已取消' };
    }
    case 'PENDING': {
      return { color: 'processing', label: '待处理' };
    }
    case 'REJECTED': {
      return { color: 'error', label: '已驳回' };
    }
    case 'RETURNED': {
      return { color: 'warning', label: '已退回' };
    }
    default: {
      return { color: 'default', label: status || '未知' };
    }
  }
}

export function resolveActionMeta(
  actionType?: null | WorkflowActionType,
): TagVisualMeta {
  switch ((actionType ?? '').toUpperCase()) {
    case 'ADMIN_REASSIGN': {
      return { color: 'warning', label: '管理员改派' };
    }
    case 'ADMIN_TERMINATE': {
      return { color: 'error', label: '管理员终止' };
    }
    case 'APPROVE': {
      return { color: 'success', label: '同意' };
    }
    case 'AUTO_PASS': {
      return { color: 'success', label: '自动通过' };
    }
    case 'AUTO_REJECT': {
      return { color: 'error', label: '自动驳回' };
    }
    case 'CC': {
      return { color: 'default', label: '抄送' };
    }
    case 'REJECT': {
      return { color: 'error', label: '驳回' };
    }
    case 'RESUBMIT': {
      return { color: 'processing', label: '重新提交' };
    }
    case 'RETURN': {
      return { color: 'warning', label: '退回' };
    }
    case 'SERVICE_EXEC': {
      return { color: 'processing', label: '服务节点' };
    }
    case 'START': {
      return { color: 'processing', label: '发起申请' };
    }
    case 'TRANSFER': {
      return { color: 'warning', label: '转办' };
    }
    case 'WITHDRAW': {
      return { color: 'default', label: '撤回' };
    }
    default: {
      return { color: 'default', label: actionType || '流转' };
    }
  }
}

export function resolveNodeTypeLabel(
  nodeType?: null | (string & {}) | WorkflowNodeType,
): string {
  switch ((nodeType ?? '').toUpperCase()) {
    case 'CC_TASK': {
      return '抄送节点';
    }
    case 'END': {
      return '结束节点';
    }
    case 'EXCLUSIVE_GATEWAY': {
      return '排他网关';
    }
    case 'PARALLEL_GATEWAY': {
      return '并行网关';
    }
    case 'SERVICE_TASK': {
      return '服务节点';
    }
    case 'START': {
      return '开始节点';
    }
    case 'USER_TASK': {
      return '审批节点';
    }
    default: {
      return nodeType || '节点';
    }
  }
}

export function resolveSignTypeLabel(
  signType?: null | SignType | (string & {}),
): string {
  switch ((signType ?? '').toUpperCase()) {
    case 'AND_SIGN': {
      return '会签';
    }
    case 'OR_SIGN': {
      return '或签';
    }
    case 'SINGLE': {
      return '单人审批';
    }
    default: {
      return '单人审批';
    }
  }
}

export function resolveCategoryLabel(category?: null | string): string {
  const matched = WORKFLOW_CATEGORY_OPTIONS.find(
    (item) => item.value === (category ?? '').toUpperCase(),
  );
  return matched?.label || category || '综合行政';
}

export function formatFileSize(bytes?: null | number): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return '--';
  }
  if (bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ---------- 规范表单 Schema 归一化与安全清洗 ----------

const FORBIDDEN_FORM_KEYS = new Set([
  'asyncvalidator',
  'dangerouslysetinnerhtml',
  'html',
  'innerhtml',
  'jscode',
  'script',
  'validator',
]);
const DANGEROUS_EVENT_KEY_PATTERN = /^on[A-Z].*/;
const MODEL_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

let widgetSeq = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneJsonValue<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

function stripForbiddenFormProps(
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    const lower = key.trim().toLowerCase();
    if (
      FORBIDDEN_FORM_KEYS.has(lower) ||
      DANGEROUS_EVENT_KEY_PATTERN.test(key)
    ) {
      continue;
    }
    if (Array.isArray(value)) {
      result[key] = value.map((item) =>
        isRecord(item) ? stripForbiddenFormProps(item) : cloneJsonValue(item),
      );
    } else if (isRecord(value)) {
      result[key] = stripForbiddenFormProps(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

/** 清洗任意候选标识为合法英文 modelKey（满足 ^[A-Za-z][A-Za-z0-9_]{0,63}$）。 */
export function sanitizeModelKey(
  raw?: null | string,
  prefix = 'field',
): string {
  const cleaned = (raw ?? '')
    .trim()
    .replaceAll('-', '_')
    .replaceAll(/[^\w]/g, '');
  if (MODEL_KEY_PATTERN.test(cleaned)) {
    return cleaned;
  }
  const safePrefix = MODEL_KEY_PATTERN.test(prefix) ? prefix : 'field';
  const suffix = cleaned.replace(/^[^A-Za-z0-9]+/, '');
  const merged = suffix
    ? `${safePrefix}_${suffix}`
    : `${safePrefix}_${Date.now().toString(36).slice(-4)}`;
  return merged.slice(0, 64);
}

/** 归一化控件类型短名为 14+3 规范类型。 */
export function normalizeCanonicalWidgetType(rawType?: null | string): string {
  const trimmed = (rawType ?? '').trim().toLowerCase();
  if (trimmed === 'checkbox-group') {
    return 'checkbox';
  }
  if (trimmed === 'datepicker') {
    return 'date-picker';
  }
  if (trimmed === 'timepicker') {
    return 'time-picker';
  }
  if (trimmed === 'inputnumber') {
    return 'input-number';
  }
  return trimmed.startsWith('el-') ? trimmed.slice(3) : trimmed;
}

function ensureWidgetId(rawId: unknown, type: string): string {
  if (typeof rawId === 'string' && rawId.trim()) {
    return rawId.trim();
  }
  widgetSeq += 1;
  return `${type.replaceAll('-', '_')}_${widgetSeq}`;
}

function extractRawWidgets(
  rawSchema: null | Record<string, unknown> | undefined,
): unknown[] {
  if (!rawSchema) {
    return [];
  }
  for (const key of ['widgets', 'widgetList', 'fields', 'items']) {
    const candidate = rawSchema[key];
    if (Array.isArray(candidate)) {
      return candidate;
    }
  }
  return [];
}

function extractRawModelKey(raw: Record<string, unknown>): string | undefined {
  if (typeof raw.modelKey === 'string') {
    return raw.modelKey;
  }
  if (typeof raw.key === 'string') {
    return raw.key;
  }
  if (typeof raw.field === 'string') {
    return raw.field;
  }
  return undefined;
}

function extractRawChildren(raw: Record<string, unknown>): unknown[] {
  if (Array.isArray(raw.children)) {
    return raw.children;
  }
  if (Array.isArray(raw.columns)) {
    return raw.columns;
  }
  return [];
}

function stringifyComparable(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function normalizeWidgetNode(
  raw: unknown,
  subformDepth: number,
): CanonicalFormWidget | null {
  if (!isRecord(raw)) {
    return null;
  }
  const normalizedType = normalizeCanonicalWidgetType(
    typeof raw.type === 'string' ? raw.type : undefined,
  );
  if (
    !CANONICAL_LEAF_WIDGET_SET.has(normalizedType) &&
    !CANONICAL_CONTAINER_WIDGET_SET.has(normalizedType)
  ) {
    return null;
  }
  if (normalizedType === 'subform' && subformDepth >= 1) {
    return null;
  }

  const id = ensureWidgetId(raw.id, normalizedType);
  const isLayout = normalizedType === 'grid' || normalizedType === 'card';
  const isSubform = normalizedType === 'subform';
  const rawProps = isRecord(raw.props)
    ? stripForbiddenFormProps(raw.props)
    : {};

  if (Array.isArray(raw.options) && !Array.isArray(rawProps.options)) {
    rawProps.options = cloneJsonValue(raw.options);
  }
  if (typeof raw.dictType === 'string' && !rawProps.dictType) {
    rawProps.dictType = raw.dictType;
  }
  if (typeof raw.code === 'string' && !rawProps.code && !rawProps.dictType) {
    rawProps.dictType = raw.code;
  }

  const label =
    typeof raw.label === 'string' && raw.label.trim()
      ? raw.label.trim()
      : normalizedType;
  const rawKey = extractRawModelKey(raw);
  const modelKey = isLayout
    ? undefined
    : sanitizeModelKey(rawKey || id, isSubform ? 'items' : 'field');

  const widget: CanonicalFormWidget = {
    ...(raw.defaultValue === undefined
      ? {}
      : { defaultValue: cloneJsonValue(raw.defaultValue) }),
    ...(Array.isArray(raw.dynamicRules)
      ? {
          dynamicRules: raw.dynamicRules.filter((item) => isRecord(item)),
        }
      : {}),
    id,
    label,
    ...(isRecord(raw.layout) ? { layout: cloneJsonValue(raw.layout) } : {}),
    ...(modelKey ? { modelKey } : {}),
    ...(typeof raw.placeholder === 'string'
      ? { placeholder: raw.placeholder }
      : {}),
    props: rawProps,
    rules: Array.isArray(raw.rules)
      ? raw.rules
          .filter((item) => isRecord(item))
          .map((item) => stripForbiddenFormProps(item))
      : [],
    type: normalizedType as CanonicalWidgetType,
  };

  if (isLayout || isSubform) {
    const rawChildren = extractRawChildren(raw);
    const nextDepth = isSubform ? subformDepth + 1 : subformDepth;
    widget.children = rawChildren
      .map((child) => normalizeWidgetNode(child, nextDepth))
      .filter((item): item is CanonicalFormWidget => item !== null);
  }

  return widget;
}

/** 将后端/外部 JSON 规范表单安全归一化为统一 `CanonicalFormSchema`。 */
export function normalizeCanonicalFormSchema(
  rawSchema?: null | Record<string, unknown>,
): CanonicalFormSchema {
  const widgets = extractRawWidgets(rawSchema)
    .map((item) => normalizeWidgetNode(item, 0))
    .filter((item): item is CanonicalFormWidget => item !== null);
  const rawConfig = isRecord(rawSchema?.formConfig) ? rawSchema.formConfig : {};
  const dynamicRules = Array.isArray(rawSchema?.dynamicRules)
    ? (rawSchema.dynamicRules.filter((item) =>
        isRecord(item),
      ) as CanonicalDynamicRule[])
    : [];

  return {
    ...(typeof rawSchema?.description === 'string'
      ? { description: rawSchema.description }
      : {}),
    ...(dynamicRules.length > 0 ? { dynamicRules } : {}),
    formConfig: {
      labelPosition: 'top',
      labelWidth: '110px',
      ...rawConfig,
    },
    ...(typeof rawSchema?.id === 'string' ? { id: rawSchema.id } : {}),
    ...(typeof rawSchema?.title === 'string' ? { title: rawSchema.title } : {}),
    version: typeof rawSchema?.version === 'string' ? rawSchema.version : '1.0',
    widgets,
  };
}

/** 扁平提取规范表单字段清单（供版本预览与摘要展示）。 */
export interface WorkflowFieldSummaryItem {
  key: string;
  label: string;
  parentSubform?: string;
  required: boolean;
  type: CanonicalWidgetType;
}

export function extractFormFieldSummaries(
  rawSchema?: null | Record<string, unknown>,
): WorkflowFieldSummaryItem[] {
  const schema = normalizeCanonicalFormSchema(rawSchema);
  const list: WorkflowFieldSummaryItem[] = [];

  function walk(
    widgets: readonly CanonicalFormWidget[],
    parentSubform?: string,
  ): void {
    for (const widget of widgets) {
      if (widget.type === 'grid' || widget.type === 'card') {
        walk(widget.children ?? [], parentSubform);
        continue;
      }
      if (widget.modelKey) {
        const key = parentSubform
          ? `${parentSubform}.${widget.modelKey}`
          : widget.modelKey;
        const required = Boolean(
          widget.rules?.some((rule) => rule.required === true),
        );
        list.push({
          key,
          label: widget.label,
          ...(parentSubform ? { parentSubform } : {}),
          required,
          type: widget.type,
        });
      }
      if (widget.type === 'subform' && widget.modelKey) {
        walk(widget.children ?? [], widget.modelKey);
      }
    }
  }

  walk(schema.widgets);
  return list;
}

// ---------- 结构化 DynamicRule 纯函数求值引擎（零 eval） ----------

export interface DynamicFieldState {
  disabled?: boolean;
  hasValueOverride?: boolean;
  required?: boolean;
  valueOverride?: unknown;
  visible?: boolean;
}

function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return false;
}

function evaluateCondition(
  condition: CanonicalDynamicCondition,
  values: Readonly<Record<string, unknown>>,
): boolean {
  const key = (condition.sourceKey || condition.field || '').trim();
  if (!key) {
    return false;
  }
  const actual = values[key];
  const expected = condition.value;
  const op = (condition.operator || 'eq').trim().toLowerCase();

  switch (op) {
    case '!=':
    case 'ne':
    case 'neq': {
      return (
        actual !== expected &&
        stringifyComparable(actual) !== stringifyComparable(expected)
      );
    }
    case '<':
    case 'lt': {
      return Number(actual) < Number(expected);
    }
    case '<=':
    case 'lte': {
      return Number(actual) <= Number(expected);
    }
    case '=':
    case '==':
    case 'eq': {
      if (typeof actual === 'boolean' || typeof expected === 'boolean') {
        return Boolean(actual) === Boolean(expected);
      }
      if (
        typeof actual === 'number' &&
        (typeof expected === 'number' || typeof expected === 'string')
      ) {
        const numExp = Number(expected);
        if (Number.isFinite(numExp)) {
          return actual === numExp;
        }
      }
      return (
        actual === expected ||
        stringifyComparable(actual) === stringifyComparable(expected)
      );
    }
    case '>':
    case 'gt': {
      return Number(actual) > Number(expected);
    }
    case '>=':
    case 'gte': {
      return Number(actual) >= Number(expected);
    }
    case 'contains': {
      if (Array.isArray(actual)) {
        return actual.some(
          (item) =>
            item === expected ||
            stringifyComparable(item) === stringifyComparable(expected),
        );
      }
      return stringifyComparable(actual).includes(
        stringifyComparable(expected),
      );
    }
    case 'in': {
      const list = Array.isArray(expected) ? expected : [expected];
      return list.some(
        (item) =>
          item === actual ||
          stringifyComparable(item) === stringifyComparable(actual),
      );
    }
    case 'is_empty': {
      return isEmptyValue(actual);
    }
    case 'is_not_empty': {
      return !isEmptyValue(actual);
    }
    case 'not_in': {
      const list = Array.isArray(expected) ? expected : [expected];
      return !list.some(
        (item) =>
          item === actual ||
          stringifyComparable(item) === stringifyComparable(actual),
      );
    }
    default: {
      return false;
    }
  }
}

function applyDynamicAction(
  targetMap: Record<string, DynamicFieldState>,
  action: CanonicalDynamicAction,
  fallbackTargetKey?: string,
): void {
  const key = (
    action.targetKey ||
    action.field ||
    fallbackTargetKey ||
    ''
  ).trim();
  if (!key) {
    return;
  }
  const current = targetMap[key] ?? {};
  const actionType = (action.type || '').trim().toLowerCase();

  if (actionType === 'visible' && typeof action.value === 'boolean') {
    current.visible = action.value;
  } else if (actionType === 'disabled' && typeof action.value === 'boolean') {
    current.disabled = action.value;
  } else if (actionType === 'required' && typeof action.value === 'boolean') {
    current.required = action.value;
  } else if (actionType === 'value') {
    current.hasValueOverride = true;
    current.valueOverride = cloneJsonValue(action.value);
  }

  if (typeof action.visible === 'boolean') {
    current.visible = action.visible;
  }
  if (typeof action.disabled === 'boolean') {
    current.disabled = action.disabled;
  }
  if (typeof action.required === 'boolean') {
    current.required = action.required;
  }
  targetMap[key] = current;
}

function collectRuleEntries(
  schema: CanonicalFormSchema,
): Array<{ rule: CanonicalDynamicRule; ownerKey?: string }> {
  const entries: Array<{ rule: CanonicalDynamicRule; ownerKey?: string }> = [];
  for (const rule of schema.dynamicRules ?? []) {
    entries.push({ rule });
  }

  function walk(widgets: readonly CanonicalFormWidget[]): void {
    for (const widget of widgets) {
      if (Array.isArray(widget.dynamicRules)) {
        for (const rule of widget.dynamicRules) {
          entries.push({ ownerKey: widget.modelKey, rule });
        }
      }
      if (widget.children && widget.children.length > 0) {
        walk(widget.children);
      }
    }
  }

  walk(schema.widgets);
  return entries;
}

/** 收集所有动态规则依赖的触发字段名。 */
export function collectDynamicRuleTriggerFields(
  schema: CanonicalFormSchema,
): string[] {
  const triggers = new Set<string>();
  for (const { rule } of collectRuleEntries(schema)) {
    if (Array.isArray(rule.conditions)) {
      for (const cond of rule.conditions) {
        const key = (cond.sourceKey || cond.field || '').trim();
        if (key) {
          triggers.add(key);
        }
      }
    }
    const singleKey = (rule.sourceKey || rule.field || '').trim();
    if (singleKey) {
      triggers.add(singleKey);
    }
  }
  return [...triggers];
}

/** 对规范表单内所有结构化 DynamicRule 执行纯函数求值（零 eval / new Function）。 */
export function evaluateDynamicRules(
  schema: CanonicalFormSchema,
  formValues: Readonly<Record<string, unknown>>,
): Record<string, DynamicFieldState> {
  const result: Record<string, DynamicFieldState> = {};

  for (const { ownerKey, rule } of collectRuleEntries(schema)) {
    let conditions: CanonicalDynamicCondition[] = [];
    if (Array.isArray(rule.conditions) && rule.conditions.length > 0) {
      conditions = rule.conditions;
    } else if (rule.sourceKey || rule.field) {
      conditions = [
        {
          operator: rule.operator || 'eq',
          sourceKey: rule.sourceKey || rule.field,
          value: rule.value,
        },
      ];
    }

    if (conditions.length === 0) {
      continue;
    }

    const isOr = (rule.logic || 'and').trim().toLowerCase() === 'or';
    const matched = isOr
      ? conditions.some((cond) => evaluateCondition(cond, formValues))
      : conditions.every((cond) => evaluateCondition(cond, formValues));

    if (Array.isArray(rule.actions) && rule.actions.length > 0) {
      const selected = matched ? rule.actions : (rule.otherwise ?? []);
      for (const action of selected) {
        applyDynamicAction(result, action, rule.targetKey || ownerKey);
      }
    } else if (ownerKey || rule.targetKey) {
      const targetKey = (rule.targetKey || ownerKey || '').trim();
      if (!targetKey) {
        continue;
      }
      const current = result[targetKey] ?? {};
      if (typeof rule.visible === 'boolean') {
        current.visible = matched ? rule.visible : !rule.visible;
      }
      if (typeof rule.disabled === 'boolean') {
        current.disabled = matched ? rule.disabled : !rule.disabled;
      }
      if (typeof rule.required === 'boolean') {
        current.required = matched ? rule.required : !rule.required;
      }
      result[targetKey] = current;
    }
  }

  return result;
}

export interface EffectiveFieldState {
  disabled: boolean;
  permission?: BackendFieldPermission;
  required: boolean;
  visible: boolean;
}

/**
 * 节点字段权限裁决：节点 `HIDDEN` 永不可被动态规则恢复显示，节点/全局 `READONLY` 永不可改为可编辑。
 */
export function resolveEffectiveFieldState(
  fieldKey: string,
  permissions?: null | Record<string, BackendFieldPermission>,
  formReadonly = false,
  baseRequired = false,
  dynamicState?: DynamicFieldState,
): EffectiveFieldState {
  const rawPerm = permissions?.[fieldKey];
  const perm = rawPerm
    ? (rawPerm.toUpperCase() as BackendFieldPermission)
    : undefined;

  if (perm === 'HIDDEN') {
    return {
      disabled: true,
      permission: 'HIDDEN',
      required: false,
      visible: false,
    };
  }

  const visible = dynamicState?.visible ?? true;
  const disabled =
    formReadonly || perm === 'READONLY' || Boolean(dynamicState?.disabled);
  const required =
    !disabled &&
    visible &&
    (perm === 'REQUIRED' || dynamicState?.required || baseRequired);

  return { disabled, permission: perm, required, visible };
}

/** 提交前剔除节点 `HIDDEN` 及无权限隐藏列（含 `subformKey.childKey` 二级裁剪）。 */
export function filterSubmittableFormData(
  rawValues: Readonly<Record<string, unknown>>,
  rawSchema: null | Record<string, unknown> | undefined,
  permissions?: null | Record<string, BackendFieldPermission>,
): Record<string, unknown> {
  const schema = normalizeCanonicalFormSchema(rawSchema);
  const dynamicStates = evaluateDynamicRules(schema, rawValues);
  const output: Record<string, unknown> = {};

  function collectSubmittable(widgets: readonly CanonicalFormWidget[]): void {
    for (const widget of widgets) {
      if (widget.type === 'grid' || widget.type === 'card') {
        collectSubmittable(widget.children ?? []);
        continue;
      }
      if (!widget.modelKey) {
        continue;
      }
      const key = widget.modelKey;
      const eff = resolveEffectiveFieldState(
        key,
        permissions,
        false,
        false,
        dynamicStates[key],
      );
      if (!eff.visible || eff.permission === 'READONLY') {
        continue;
      }

      const rawVal = rawValues[key];
      if (widget.type === 'subform') {
        const rows = Array.isArray(rawVal) ? rawVal : [];
        const allowedChildren = (widget.children ?? []).filter((child) => {
          if (!child.modelKey) {
            return false;
          }
          const childKey = `${key}.${child.modelKey}`;
          const childEff = resolveEffectiveFieldState(
            childKey,
            permissions,
            false,
            false,
            dynamicStates[childKey],
          );
          return childEff.visible && childEff.permission !== 'READONLY';
        });
        output[key] = rows.map((row) => {
          const safeRow = isRecord(row) ? row : {};
          const cleanedRow: Record<string, unknown> = {};
          for (const child of allowedChildren) {
            if (child.modelKey && safeRow[child.modelKey] !== undefined) {
              cleanedRow[child.modelKey] = cloneJsonValue(
                safeRow[child.modelKey],
              );
            }
          }
          return cleanedRow;
        });
        continue;
      }

      if (rawVal !== undefined) {
        output[key] = cloneJsonValue(rawVal);
      }
    }
  }

  collectSubmittable(schema.widgets);
  return output;
}

/** 构造规范表单初始默认值对象。 */
export function buildInitialFormValues(
  rawSchema: null | Record<string, unknown> | undefined,
  initialData?: null | Record<string, unknown>,
): Record<string, unknown> {
  const schema = normalizeCanonicalFormSchema(rawSchema);
  const values: Record<string, unknown> = {};

  function walk(widgets: readonly CanonicalFormWidget[]): void {
    for (const widget of widgets) {
      if (widget.type === 'grid' || widget.type === 'card') {
        walk(widget.children ?? []);
        continue;
      }
      if (!widget.modelKey) {
        continue;
      }
      const key = widget.modelKey;
      if (initialData && initialData[key] !== undefined) {
        values[key] = cloneJsonValue(initialData[key]);
      } else if (widget.defaultValue !== undefined) {
        values[key] = cloneJsonValue(widget.defaultValue);
      } else if (widget.type === 'subform' || widget.type === 'file-upload') {
        values[key] = [];
      } else if (widget.type === 'switch') {
        values[key] = false;
      }
    }
  }

  walk(schema.widgets);
  return values;
}

// ---------- 标准流程定义 JSON 导入导出 ----------

export interface ParsedWorkflowImportPayload {
  category?: string;
  fieldPermissions: Record<string, Record<string, BackendFieldPermission>>;
  formSchema: Record<string, unknown>;
  graph: ProcessGraph;
  name?: string;
  policy?: ProcessPolicy;
  processKey?: string;
}

/** 解析标准导出/导入的流程定义 JSON 文本，格式错误抛出清晰中文错误。 */
export function parseWorkflowDefinitionImportJson(
  rawText: string,
): ParsedWorkflowImportPayload {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('请先粘贴或选择流程定义 JSON 文件');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('JSON 语法无效，请检查括号、引号或逗号格式');
  }
  if (!isRecord(parsed)) {
    throw new Error('导入 JSON 根节点必须为对象');
  }

  const rawGraph = isRecord(parsed.graph) ? parsed.graph : null;
  if (
    !rawGraph ||
    !Array.isArray(rawGraph.nodes) ||
    !Array.isArray(rawGraph.edges)
  ) {
    throw new Error('导入 JSON 缺少有效的 graph.nodes / graph.edges 结构');
  }

  const formSchema = isRecord(parsed.formSchema)
    ? parsed.formSchema
    : { version: '1.0', widgets: [] };
  const fieldPermissions = isRecord(parsed.fieldPermissions)
    ? (parsed.fieldPermissions as Record<
        string,
        Record<string, BackendFieldPermission>
      >)
    : {};
  const policy = isRecord(parsed.policy)
    ? (parsed.policy as ProcessPolicy)
    : undefined;

  return {
    category:
      typeof parsed.category === 'string' && parsed.category.trim()
        ? parsed.category.trim().toUpperCase()
        : undefined,
    fieldPermissions,
    formSchema,
    graph: rawGraph as unknown as ProcessGraph,
    name:
      typeof parsed.name === 'string' && parsed.name.trim()
        ? parsed.name.trim()
        : undefined,
    policy,
    processKey:
      typeof parsed.processKey === 'string' && parsed.processKey.trim()
        ? parsed.processKey.trim()
        : undefined,
  };
}

/** 触发浏览器下载标准脱敏流程定义 JSON 文件。 */
export function downloadWorkflowDefinitionJson(
  payload: WorkflowExportDefinitionPayload,
): void {
  const fileName = `${payload.processKey || 'workflow'}.workflow.json`;
  const content = JSON.stringify(payload, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}
