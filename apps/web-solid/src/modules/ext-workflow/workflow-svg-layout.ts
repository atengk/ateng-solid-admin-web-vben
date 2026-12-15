import type {
  ProcessGraph,
  WorkflowNode,
  WorkflowNodeType,
  WorkflowTaskHistoryVO,
  WorkflowTaskVO,
} from './api/types';

/**
 * 纯原生 SVG 流程图运行态布局计算器（零第三方图库依赖）：
 * 优先精确还原 `edge.properties.pointsList` 与 `text.{x,y}`；缺失几何锚点时自动计算正交折线并推导 `viewBox`。
 *
 * @author Ateng
 * @since 2026-12-15
 */

/** 五态 SVG 运行态枚举。 */
export type WorkflowSvgStatus =
  | 'completed'
  | 'current'
  | 'pending'
  | 'rejected'
  | 'terminated';

/** 二维点坐标。 */
export interface SvgPoint {
  x: number;
  y: number;
}

/** 单个可渲染 SVG 节点几何与状态载荷。 */
export interface SvgNodeRenderItem {
  auditRecords: WorkflowTaskHistoryVO[];
  centerX: number;
  centerY: number;
  hasInactiveAssignee: boolean;
  height: number;
  node: WorkflowNode;
  nodeId: string;
  nodeName: string;
  nodeType: WorkflowNodeType;
  pendingTasks: WorkflowTaskVO[];
  status: WorkflowSvgStatus;
  width: number;
  x: number;
  y: number;
}

/** 单条可渲染 SVG 连线折线几何与状态载荷。 */
export interface SvgEdgeRenderItem {
  edgeId: string;
  isDefault: boolean;
  label: string;
  labelX: number;
  labelY: number;
  points: SvgPoint[];
  pointsAttr: string;
  sourceNodeId: string;
  status: 'completed' | 'pending';
  targetNodeId: string;
  usedFallbackRouting: boolean;
}

/** 完整 SVG 图布局结果。 */
export interface SvgGraphLayout {
  edges: SvgEdgeRenderItem[];
  height: number;
  nodes: SvgNodeRenderItem[];
  viewBox: string;
  width: number;
}

const DEFAULT_NODE_SIZES: Record<
  WorkflowNodeType,
  { height: number; width: number }
> = {
  CC_TASK: { height: 68, width: 164 },
  END: { height: 54, width: 120 },
  EXCLUSIVE_GATEWAY: { height: 76, width: 112 },
  PARALLEL_GATEWAY: { height: 76, width: 112 },
  SERVICE_TASK: { height: 68, width: 164 },
  START: { height: 54, width: 120 },
  USER_TASK: { height: 72, width: 168 },
};

const CANVAS_PADDING = 56;
const MIN_VIEW_WIDTH = 480;
const MIN_VIEW_HEIGHT = 240;

function readFiniteNumber(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function readOptionalFiniteNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 将后端大写五态节点状态归一化为 SVG 运行态枚举。 */
export function mapBackendNodeStatusToSvg(
  rawStatus?: null | string,
): WorkflowSvgStatus {
  switch ((rawStatus ?? '').trim().toUpperCase()) {
    case 'APPROVED':
    case 'COMPLETED': {
      return 'completed';
    }
    case 'CURRENT':
    case 'PROCESSING':
    case 'RUNNING': {
      return 'current';
    }
    case 'REJECTED':
    case 'RETURNED': {
      return 'rejected';
    }
    case 'TERMINATED':
    case 'WITHDRAWN': {
      return 'terminated';
    }
    default: {
      return 'pending';
    }
  }
}

function parsePointsList(raw: unknown): SvgPoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const points: SvgPoint[] = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      continue;
    }
    const x = readOptionalFiniteNumber(item.x);
    const y = readOptionalFiniteNumber(item.y);
    if (x !== undefined && y !== undefined) {
      points.push({ x, y });
    }
  }
  return points;
}

function computeOrthogonalFallback(
  source: SvgNodeRenderItem,
  target: SvgNodeRenderItem,
): SvgPoint[] {
  const dx = target.centerX - source.centerX;
  const dy = target.centerY - source.centerY;

  // 水平顺流：优先从右边界出、左边界入，必要时折成 4 点正交折线
  if (dx >= Math.abs(dy) * 0.45 && dx > 0) {
    const startX = source.centerX + source.width / 2;
    const startY = source.centerY;
    const endX = target.centerX - target.width / 2;
    const endY = target.centerY;
    if (Math.abs(startY - endY) <= 4) {
      return [
        { x: startX, y: startY },
        { x: endX, y: endY },
      ];
    }
    const midX = Math.round((startX + endX) / 2);
    return [
      { x: startX, y: startY },
      { x: midX, y: startY },
      { x: midX, y: endY },
      { x: endX, y: endY },
    ];
  }

  // 垂直顺流：从下边界出、上边界入
  if (dy > 0 && Math.abs(dx) < Math.abs(dy) * 1.4) {
    const startX = source.centerX;
    const startY = source.centerY + source.height / 2;
    const endX = target.centerX;
    const endY = target.centerY - target.height / 2;
    if (Math.abs(startX - endX) <= 4) {
      return [
        { x: startX, y: startY },
        { x: endX, y: endY },
      ];
    }
    const midY = Math.round((startY + endY) / 2);
    return [
      { x: startX, y: startY },
      { x: startX, y: midY },
      { x: endX, y: midY },
      { x: endX, y: endY },
    ];
  }

  // 逆向回退或跨列绕行：从上方或下方正交绕行，避免斜穿节点
  const goAbove = source.centerY <= target.centerY;
  const clearance = 42;
  const startX = source.centerX;
  const startY = goAbove
    ? source.centerY - source.height / 2
    : source.centerY + source.height / 2;
  const endX = target.centerX;
  const endY = goAbove
    ? target.centerY - target.height / 2
    : target.centerY + target.height / 2;
  const railY = goAbove
    ? Math.min(startY, endY) - clearance
    : Math.max(startY, endY) + clearance;
  return [
    { x: startX, y: startY },
    { x: startX, y: railY },
    { x: endX, y: railY },
    { x: endX, y: endY },
  ];
}

function computePolylineMidpoint(points: readonly SvgPoint[]): SvgPoint {
  if (points.length === 0) {
    return { x: 0, y: 0 };
  }
  if (points.length === 1) {
    return points[0] as SvgPoint;
  }
  let totalLength = 0;
  const segmentLengths: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i] as SvgPoint;
    const b = points[i + 1] as SvgPoint;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segmentLengths.push(len);
    totalLength += len;
  }
  if (totalLength <= 0) {
    return points[0] as SvgPoint;
  }
  let target = totalLength / 2;
  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i] ?? 0;
    if (target <= segLen && segLen > 0) {
      const a = points[i] as SvgPoint;
      const b = points[i + 1] as SvgPoint;
      const ratio = target / segLen;
      return {
        x: Math.round(a.x + (b.x - a.x) * ratio),
        y: Math.round(a.y + (b.y - a.y) * ratio),
      };
    }
    target -= segLen;
  }
  return points.at(-1) as SvgPoint;
}

/** 计算纯原生 `<svg>` 流程图的节点矩形、正交折线、审计归并与自适应 `viewBox`。 */
export function buildWorkflowSvgLayout(
  graph?: null | ProcessGraph,
  nodeStatusMap?: null | Record<string, string>,
  histories?: null | readonly WorkflowTaskHistoryVO[],
  pendingTasks?: null | readonly WorkflowTaskVO[],
): SvgGraphLayout {
  const rawNodes = graph?.nodes ?? [];
  const rawEdges = graph?.edges ?? [];

  const auditByNode = new Map<string, WorkflowTaskHistoryVO[]>();
  for (const record of histories ?? []) {
    const nodeId = record.nodeId?.trim();
    if (!nodeId) {
      continue;
    }
    const list = auditByNode.get(nodeId) ?? [];
    list.push(record);
    auditByNode.set(nodeId, list);
  }

  const pendingByNode = new Map<string, WorkflowTaskVO[]>();
  for (const task of pendingTasks ?? []) {
    const nodeId = task.nodeId?.trim();
    if (!nodeId) {
      continue;
    }
    const list = pendingByNode.get(nodeId) ?? [];
    list.push(task);
    pendingByNode.set(nodeId, list);
  }

  const nodes: SvgNodeRenderItem[] = rawNodes.map((node, index) => {
    const props = isRecord(node.properties) ? node.properties : {};
    const defaults = DEFAULT_NODE_SIZES[node.nodeType] ?? {
      height: 68,
      width: 164,
    };
    const width = readOptionalFiniteNumber(props.width) ?? defaults.width;
    const height = readOptionalFiniteNumber(props.height) ?? defaults.height;
    const centerX = readFiniteNumber(props.x, 120 + index * 220);
    const centerY = readFiniteNumber(props.y, 160);
    const nodePending = pendingByNode.get(node.nodeId) ?? [];
    return {
      auditRecords: auditByNode.get(node.nodeId) ?? [],
      centerX,
      centerY,
      hasInactiveAssignee: nodePending.some((item) => item.assigneeInactive),
      height,
      node,
      nodeId: node.nodeId,
      nodeName: node.nodeName || node.nodeId,
      nodeType: node.nodeType,
      pendingTasks: nodePending,
      status: mapBackendNodeStatusToSvg(nodeStatusMap?.[node.nodeId]),
      width,
      x: centerX - width / 2,
      y: centerY - height / 2,
    };
  });

  const nodeMap = new Map(nodes.map((item) => [item.nodeId, item]));
  const edges: SvgEdgeRenderItem[] = [];

  for (const edge of rawEdges) {
    const source = nodeMap.get(edge.sourceNodeId);
    const target = nodeMap.get(edge.targetNodeId);
    if (!source || !target) {
      continue;
    }
    const edgeProps = isRecord(edge.properties) ? edge.properties : {};
    const rawPoints = parsePointsList(edgeProps.pointsList);
    const usedFallbackRouting = rawPoints.length < 2;
    const points = usedFallbackRouting
      ? computeOrthogonalFallback(source, target)
      : rawPoints;

    const rawText = isRecord(edgeProps.text) ? edgeProps.text : undefined;
    const textX = readOptionalFiniteNumber(rawText?.x);
    const textY = readOptionalFiniteNumber(rawText?.y);
    const fallbackMid = computePolylineMidpoint(points);
    const labelX = textX ?? fallbackMid.x;
    const labelY = textY ?? fallbackMid.y - 8;
    const label = edge.edgeName?.trim() || (edge.defaultEdge ? '默认' : '');

    const isCompletedEdge =
      source.status === 'completed' &&
      (target.status === 'completed' ||
        target.status === 'current' ||
        target.status === 'rejected');

    edges.push({
      edgeId: edge.edgeId,
      isDefault: Boolean(edge.defaultEdge),
      label,
      labelX,
      labelY,
      points,
      pointsAttr: points
        .map((pt) => `${Math.round(pt.x)},${Math.round(pt.y)}`)
        .join(' '),
      sourceNodeId: edge.sourceNodeId,
      status: isCompletedEdge ? 'completed' : 'pending',
      targetNodeId: edge.targetNodeId,
      usedFallbackRouting,
    });
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.width);
    maxY = Math.max(maxY, node.y + node.height);
  }
  for (const edge of edges) {
    for (const pt of edge.points) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
    if (edge.label) {
      minX = Math.min(minX, edge.labelX - 36);
      maxX = Math.max(maxX, edge.labelX + 36);
      minY = Math.min(minY, edge.labelY - 14);
      maxY = Math.max(maxY, edge.labelY + 14);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return {
      edges,
      height: MIN_VIEW_HEIGHT,
      nodes,
      viewBox: `0 0 ${MIN_VIEW_WIDTH} ${MIN_VIEW_HEIGHT}`,
      width: MIN_VIEW_WIDTH,
    };
  }

  const startX = Math.floor(minX - CANVAS_PADDING);
  const startY = Math.floor(minY - CANVAS_PADDING);
  const width = Math.max(
    MIN_VIEW_WIDTH,
    Math.ceil(maxX - minX + CANVAS_PADDING * 2),
  );
  const height = Math.max(
    MIN_VIEW_HEIGHT,
    Math.ceil(maxY - minY + CANVAS_PADDING * 2),
  );

  return {
    edges,
    height,
    nodes,
    viewBox: `${startX} ${startY} ${width} ${height}`,
    width,
  };
}
