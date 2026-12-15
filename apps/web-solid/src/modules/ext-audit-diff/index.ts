import type { SolidModuleDescriptor } from '#/extensions';

import { AUDIT_DIFF_PERMS } from './audit-diff-helper';

/**
 * 字段级数据变更审计扩展 VBen 端模块自注册描述符（零外部自研组件库与零核心静态依赖）：
 * 仅当后端启用 `audit-diff` 扩展且当前账号具备 `ext:audit-diff:list` 权限时，
 * 向第 6 核心壳位 `'oper-log-detail'` 按需懒加载操作日志内嵌字段变更卡片。
 *
 * @author Ateng
 * @since 2026-12-15
 */
const extAuditDiffModuleDescriptor: SolidModuleDescriptor = {
  id: 'audit-diff',
  name: '数据变更审计',
  slots: [
    {
      isAvailable: (context) =>
        context.hasExtension('audit-diff') &&
        context.hasPermission(AUDIT_DIFF_PERMS.LIST),
      key: 'oper-log-audit-diff',
      label: '数据变更明细',
      loader: () => import('./components/oper-log-audit-diff-panel.vue'),
      order: 10,
      target: 'oper-log-detail',
    },
  ],
};

export default extAuditDiffModuleDescriptor;
