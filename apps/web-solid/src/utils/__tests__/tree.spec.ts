import type { DeptTreeVO } from '#/api';

import { describe, expect, it } from 'vitest';

import {
  buildDeptSelectorOptions,
  collectTreeSubtreeIds,
  ROOT_DEPT_ID,
} from '../tree';

function createDeptNode(
  overrides: Partial<DeptTreeVO> & Pick<DeptTreeVO, 'deptName' | 'id'>,
): DeptTreeVO {
  return {
    ancestors: '0',
    children: [],
    createTime: '2026-11-29 10:00:00',
    leaderNickname: null,
    leaderUserId: null,
    leaderUsername: null,
    parentId: ROOT_DEPT_ID,
    sort: 0,
    status: 0,
    ...overrides,
  };
}

describe('tree helpers and dept anti-cycle selector builder', () => {
  const sampleTree: DeptTreeVO[] = [
    createDeptNode({
      children: [
        createDeptNode({
          ancestors: '0,100',
          children: [
            createDeptNode({
              ancestors: '0,100,101',
              deptName: '前端架构组',
              id: '1011',
              parentId: '101',
              sort: 1,
            }),
          ],
          deptName: '研发部',
          id: '101',
          parentId: '100',
          sort: 1,
        }),
        createDeptNode({
          ancestors: '0,100',
          deptName: '已停用测试组',
          id: '102',
          parentId: '100',
          sort: 2,
          status: 1,
        }),
      ],
      deptName: '阿腾科技',
      id: '100',
      sort: 1,
    }),
  ];

  it('collects target node and all nested descendants for cycle prevention', () => {
    expect([...collectTreeSubtreeIds(sampleTree, '101')]).toEqual([
      '101',
      '1011',
    ]);
    expect([...collectTreeSubtreeIds(sampleTree, '')]).toEqual([]);
    expect([...collectTreeSubtreeIds(sampleTree, '9999')]).toEqual([]);
  });

  it('builds anti-cycle dept selector options with root node and disabled subtree/inactive nodes', () => {
    const options = buildDeptSelectorOptions(sampleTree, {
      currentParentId: '102',
      excludeDeptId: '101',
      includeRoot: true,
    });

    expect(options[0]).toMatchObject({
      disabled: false,
      id: '0',
      label: '顶级部门',
    });

    const rootCompany = options[1];
    expect(rootCompany?.disabled).toBe(false);

    const rdDept = rootCompany?.children[0];
    const feTeam = rdDept?.children[0];
    const inactiveQa = rootCompany?.children[1];

    // 自身与全部子孙节点禁选，防止自环
    expect(rdDept?.disabled).toBe(true);
    expect(feTeam?.disabled).toBe(true);
    // 已停用但恰好为当前编辑上级时允许保留原上级
    expect(inactiveQa?.disabled).toBe(false);

    // 未充当当前上级且已停用的部门在新建场景下禁止挂载
    const createOptions = buildDeptSelectorOptions(sampleTree, {
      includeRoot: false,
      onlyActive: true,
    });
    expect(createOptions[0]?.children[1]?.disabled).toBe(true);
  });
});
