import { requestClient } from '../request';

/**
 * 用户管理域下拉选项与核心引用契约（对齐后端 `SysUserController#options`）。
 *
 * @author Ateng
 * @since 2026-11-29
 */

/**
 * 用户下拉选择器轻量化视图对象（`GET /admin/system/user/options`）。
 */
export interface UserOptionVO {
  /** 用户主键（64 位雪花 ID 字符串） */
  userId: string;
  /** 登录账号 */
  username: string;
  /** 用户昵称 */
  nickname: string;
}

/**
 * 模糊检索当前租户下正常启用状态的用户下拉选项（供部门负责人异步搜索等受权场景消费）。
 *
 * @param keyword 账号或昵称模糊关键字（可选）
 * @returns 匹配的用户选项数组（空响应保底返回 `[]`）
 */
export async function getUserOptionsApi(
  keyword?: string,
): Promise<UserOptionVO[]> {
  const trimmed = keyword?.trim();
  const list = await requestClient.get<UserOptionVO[]>(
    '/admin/system/user/options',
    {
      params: trimmed ? { keyword: trimmed } : undefined,
    },
  );
  return Array.isArray(list) ? list : [];
}
