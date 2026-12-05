import type { PageQuery, PageResult } from '#/api';

import { createPageResult, formatBatchPathIds, requestClient } from '#/api';

/**
 * 通知公告与站内信扩展 VBen HTTP API 与强类型契约（对齐后端 ExtNoticeController / ExtNoticeInboxController）。
 *
 * @author Ateng
 * @since 2026-12-05
 */

/** 通知体裁字面量 */
export type NoticeType = 'ANNOUNCEMENT' | 'MESSAGE';

/** 通知重要程度字面量 */
export type NoticeLevel = 'IMPORTANT' | 'NORMAL' | 'URGENT';

/** 通知生命周期状态字面量 */
export type NoticeStatus = 'DRAFT' | 'PUBLISHED' | 'REVOKED' | 'SCHEDULED';

/** 通知投递范围字面量 */
export type NoticeTargetType = 'ALL' | 'DEPT' | 'ROLE' | 'USER';

/** 保存提交动作字面量 */
export type NoticePublishAction = 'DRAFT' | 'PUBLISH' | 'SCHEDULE';

/** 管理端通知分页检索请求参数 */
export interface ExtNoticeQuery extends PageQuery {
  beginTime?: string;
  endTime?: string;
  level?: NoticeLevel;
  noticeType?: NoticeType;
  status?: NoticeStatus;
  targetType?: NoticeTargetType;
  title?: string;
}

/** 管理端通知列表与详情视图对象 */
export interface ExtNoticeVO {
  bizUrl?: null | string;
  content: string;
  createBy: string;
  createTime: string;
  failReason?: null | string;
  id: string;
  level: NoticeLevel;
  noticeType: NoticeType;
  publishTime?: null | string;
  publishUserId?: null | string;
  publishUserName?: null | string;
  readCount: number | string;
  revokeTime?: null | string;
  snapshotRecipientCount: number;
  status: NoticeStatus;
  targetIds: string[];
  targetNames: string[];
  targetType: NoticeTargetType;
  tenantId: string;
  title: string;
  unreadCount?: null | number | string;
  updateTime: string;
}

/** 新增或编辑通知请求体 */
export interface NoticeSaveRequest {
  bizUrl?: null | string;
  content: string;
  level: NoticeLevel;
  noticeType: NoticeType;
  publishAction?: NoticePublishAction;
  publishTime?: null | string;
  targetIds?: string[];
  targetType: NoticeTargetType;
  title: string;
}

/** 草稿发布或定时发布请求体 */
export interface NoticePublishRequest {
  publishTime?: null | string;
}

/** 阅读回执分页查询参数 */
export interface NoticeReceiptQuery extends PageQuery {
  isRead?: 0 | 1;
}

/** 阅读回执明细视图对象 */
export interface NoticeReceiptVO {
  createTime: string;
  deptName?: null | string;
  hiddenTime?: null | string;
  id: string;
  isHidden: 0 | 1;
  isRead: 0 | 1;
  nickname?: null | string;
  noticeId: string;
  readTime?: null | string;
  userId: string;
  username?: null | string;
}

/** 只读目标选择器：部门树选项 */
export interface RecipientDeptOption {
  children: RecipientDeptOption[];
  deptName: string;
  id: string;
  parentId: string;
  sort: number;
}

/** 只读目标选择器：角色选项 */
export interface RecipientRoleOption {
  id: string;
  roleKey: string;
  roleName: string;
  sort: number;
}

/** 只读目标选择器：在职用户非敏感摘要 */
export interface RecipientUserOption {
  deptId?: null | string;
  deptName?: null | string;
  nickname: string;
  userId: string;
  username: string;
}

/** 个人收件箱分页查询参数 */
export interface NoticeInboxQuery extends PageQuery {
  isRead?: 0 | 1;
  level?: NoticeLevel;
  noticeType?: NoticeType;
  title?: string;
}

/** 个人收件箱、最近列表与单条详情视图对象 */
export interface NoticeInboxVO {
  bizUrl?: null | string;
  content?: null | string;
  id: string;
  isRead: 0 | 1;
  level: NoticeLevel;
  noticeType: NoticeType;
  publishTime?: null | string;
  readTime?: null | string;
  targetType: NoticeTargetType;
  title: string;
}

/** SSE `event: notice` 轻量推送信封 */
export interface NoticeSseEnvelopeVO {
  bizUrl?: null | string;
  level: NoticeLevel;
  noticeId: string;
  noticeType: NoticeType;
  publishTime?: null | string;
  title: string;
}

function normalizeDeptTree(
  nodes?: null | RecipientDeptOption[],
): RecipientDeptOption[] {
  if (!Array.isArray(nodes)) {
    return [];
  }
  return nodes.map((node) => ({
    ...node,
    children: normalizeDeptTree(node.children),
    parentId: node.parentId ?? '0',
  }));
}

function normalizeNoticeRecord(record: ExtNoticeVO): ExtNoticeVO {
  return {
    ...record,
    targetIds: Array.isArray(record.targetIds) ? [...record.targetIds] : [],
    targetNames: Array.isArray(record.targetNames)
      ? [...record.targetNames]
      : [],
  };
}

/**
 * 分页查询当前工作租户下的通知公告记录。
 */
export async function getExtNoticePageApi(
  params?: ExtNoticeQuery,
): Promise<PageResult<ExtNoticeVO>> {
  const page = await requestClient.get<PageResult<ExtNoticeVO>>(
    '/admin/ext/notice/page',
    { params },
  );
  return createPageResult(
    Array.isArray(page?.records) ? page.records.map(normalizeNoticeRecord) : [],
    page?.total,
    {
      current: page?.current,
      pages: page?.pages,
      size: page?.size,
    },
  );
}

/**
 * 查询单条通知管理端详情（包含定向目标名称回显与已读统计）。
 */
export async function getExtNoticeDetailApi(id: string): Promise<ExtNoticeVO> {
  const detail = await requestClient.get<ExtNoticeVO>(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}`,
  );
  return normalizeNoticeRecord(detail);
}

/**
 * 新增通知记录（支持保存草稿、立即发布或提交定时发布）。
 */
export async function createExtNoticeApi(
  data: NoticeSaveRequest,
): Promise<string> {
  const id = await requestClient.post<number | string>(
    '/admin/ext/notice',
    data,
  );
  return String(id);
}

/**
 * 修改草稿或待发布定时通知记录。
 */
export async function updateExtNoticeApi(
  id: string,
  data: NoticeSaveRequest,
): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}`,
    data,
  );
}

/**
 * 将草稿立即发布或提交定时发布。
 */
export async function publishExtNoticeApi(
  id: string,
  data?: NoticePublishRequest,
): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}/publish`,
    data,
  );
}

/**
 * 将待发布定时通知退回草稿。
 */
export async function cancelExtNoticeScheduleApi(id: string): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}/cancel-schedule`,
  );
}

/**
 * 不可逆撤回已发布通知。
 */
export async function revokeExtNoticeApi(id: string): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}/revoke`,
  );
}

/**
 * 批量逻辑删除通知（仅限草稿与已撤回状态，单次最多 50 条）。
 */
export async function deleteExtNoticesApi(
  ids: readonly string[] | string,
): Promise<void> {
  const pathIds = formatBatchPathIds(ids);
  if (!pathIds) {
    return;
  }
  await requestClient.delete(`/admin/ext/notice/${pathIds}`);
}

/**
 * 分页查询指定通知的阅读回执明细。
 */
export async function getExtNoticeReceiptsPageApi(
  id: string,
  params?: NoticeReceiptQuery,
): Promise<PageResult<NoticeReceiptVO>> {
  const page = await requestClient.get<PageResult<NoticeReceiptVO>>(
    `/admin/ext/notice/${encodeURIComponent(id.trim())}/receipts/page`,
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 只读目标选择器：获取当前工作租户在用部门树。
 */
export async function getNoticeTargetDeptsApi(): Promise<
  RecipientDeptOption[]
> {
  const list = await requestClient.get<RecipientDeptOption[]>(
    '/admin/ext/notice/targets/depts',
  );
  return normalizeDeptTree(list);
}

/**
 * 只读目标选择器：获取当前工作租户在用角色列表。
 */
export async function getNoticeTargetRolesApi(): Promise<
  RecipientRoleOption[]
> {
  const list = await requestClient.get<RecipientRoleOption[]>(
    '/admin/ext/notice/targets/roles',
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 只读目标选择器：按关键字搜索当前工作租户正常在职用户非敏感摘要。
 */
export async function getNoticeTargetUsersApi(params?: {
  keyword?: string;
  limit?: number;
}): Promise<RecipientUserOption[]> {
  const list = await requestClient.get<RecipientUserOption[]>(
    '/admin/ext/notice/targets/users',
    { params },
  );
  return Array.isArray(list)
    ? list.map((item) => ({
        ...item,
        deptId: item.deptId ?? null,
      }))
    : [];
}

/**
 * 分页查询个人收件箱可见通知列表（不返回正文）。
 */
export async function getNoticeInboxPageApi(
  params?: NoticeInboxQuery,
): Promise<PageResult<NoticeInboxVO>> {
  const page = await requestClient.get<PageResult<NoticeInboxVO>>(
    '/admin/ext/notice/inbox/page',
    { params },
  );
  return createPageResult(page?.records, page?.total, {
    current: page?.current,
    pages: page?.pages,
    size: page?.size,
  });
}

/**
 * 获取顶栏铃铛抽屉最近通知列表（默认最多 8 条，未读优先）。
 */
export async function getRecentNoticeInboxApi(
  limit = 8,
): Promise<NoticeInboxVO[]> {
  const list = await requestClient.get<NoticeInboxVO[]>(
    '/admin/ext/notice/inbox/recent',
    { params: { limit } },
  );
  return Array.isArray(list) ? list : [];
}

/**
 * 查看个人收件箱单条通知详情（含纯文本正文，后端自动标为已读）。
 */
export async function getNoticeInboxDetailApi(
  id: string,
): Promise<NoticeInboxVO> {
  return requestClient.get<NoticeInboxVO>(
    `/admin/ext/notice/inbox/${encodeURIComponent(id.trim())}`,
  );
}

/**
 * 获取登录人归属租户下的未读通知总数。
 */
export async function getNoticeUnreadCountApi(): Promise<number> {
  const raw = await requestClient.get<number | string>(
    '/admin/ext/notice/unread-count',
  );
  const parsed = Number(raw ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

/**
 * 单条通知幂等标记为已读。
 */
export async function markNoticeReadApi(id: string): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/inbox/${encodeURIComponent(id.trim())}/read`,
  );
}

/**
 * 一键全部已读。
 */
export async function markAllNoticesReadApi(): Promise<void> {
  await requestClient.put('/admin/ext/notice/inbox/read-all');
}

/**
 * 从个人收件箱隐藏移除单条通知（严禁伪造已读状态）。
 */
export async function hideInboxNoticeApi(id: string): Promise<void> {
  await requestClient.put(
    `/admin/ext/notice/inbox/${encodeURIComponent(id.trim())}/hide`,
  );
}
