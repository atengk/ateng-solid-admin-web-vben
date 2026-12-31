import type { SolidModuleDescriptor } from '#/extensions';

/**
 * VBen 端企业官网与多租户 CMS 内容门户扩展模块（`ext-portal`，菜单基线 70000）。
 * 依托 `modules/ext-*\/index.ts` 自发现约定与 `views/<page>/index.vue -> /ext/portal/<page>/index.vue`
 * 动态视图映射零侵入挂载 6 个精细化权控运营页面，不改动核心路由与布局壳代码。
 *
 * @author Ateng
 * @since 2026-12-31
 */
const extPortalModule: SolidModuleDescriptor = {
  id: 'portal',
  name: '门户管理',
};

export default extPortalModule;
