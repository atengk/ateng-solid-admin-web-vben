## 变更说明

<!-- 请简要说明此 PR 解决的问题、涉及的页面/适配器或 API 对齐范围 -->

## 关联 Issue

- 修复/关联: close #

## 变更类型

- [ ] `feat`: 新增页面或功能
- [ ] `fix`: 缺陷修复
- [ ] `docs`: 文档变动
- [ ] `style`: 样式/格式调整
- [ ] `refactor`: 代码重构
- [ ] `perf`: 性能优化
- [ ] `test`: Vitest 单测补充或修改
- [ ] `build`: 依赖、Vite 或构建配置变动
- [ ] `ci`: CI/CD 流水线变动
- [ ] `chore`: 其他日常维护

## 前端自检清单

- [ ] 提交信息与 PR 标题符合 Conventional Commits 规范
- [ ] 业务主外键 ID 与 `tenantId` 统一声明为 `string`，已对接后端 `/admin/**` 契约
- [ ] 优先复用 VBen 原生能力（`useVbenForm`、`useVbenVxeGrid`、`@vben/preferences`），未引入 `@atengk/*` 或经典 `ant-design-vue`
- [ ] 严格遵守实例品牌静态归属（切租户不换标）与表单内存真明文边界
- [ ] 本地已通过 `pnpm typecheck && pnpm lint && pnpm test && pnpm build`
