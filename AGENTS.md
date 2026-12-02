# ateng-solid-admin-web-vben 管理后台前端规范 (AGENTS.md)

`ateng-solid-admin-web-vben` 是 `ateng-solid` 生态下基于 Node 22.18+ / pnpm 11+ / Vue Vben Admin v5 / `antdv-next` / `VxeTable` / TypeScript Strict 的平行 PC 企业级管理后台（精简内部 Monorepo，`apps/web-solid` 为唯一业务应用）。依赖版本真源见根目录 [`package.json`](./package.json)、[`pnpm-workspace.yaml`](./pnpm-workspace.yaml) 与 [`apps/web-solid/package.json`](./apps/web-solid/package.json)。

---

## 1. 依赖边界与底座豁免约定 (`ADR-0010`)

- **纯 VBen 原生优先**：优先复用 `@vben/request`、`@vben/access`、`@vben/layouts`、`@vben/stores`、`@vben/preferences`、`@vben/common-ui`、`@vben/plugins/vxe-table`、`useVbenForm`、`useVbenVxeGrid`、`useVbenModal`/`Drawer` 与 `antdv-next`。
- **`ADR-0004` 前端底座门禁显式豁免**：依据根仓 `ADR-0010`，本仓**不依赖 `@atengk/{core,vue,element-plus}`**，因此显式豁免 `ateng-ui` 试金石与 `yalc` 联调锁版门禁；不得与自研 `ateng-solid-admin-web` 抽取私有共享包。
- **严禁引入**：`@atengk/*`、经典 `ant-design-vue`（已停滞）、`lodash`、`moment`、`jquery`、Options API、OpenAPI 代码生成工具、外部独立 Mock 服务（如 `@vben/backend-mock` / Nitro Mock）。

---

## 2. 协议、权限、Vue 3.5 与适配硬约束

- **后端 `/admin/**` 契约零修改，前端薄适配**：
  - 请求头注入裸 `satoken-admin`（禁 `Bearer ` 前缀）与 `X-Tenant-Id`（默认 `"0"`）；`Result<T>` 成功码为 `200`；显式关闭 `enableRefreshToken: false`；导出/批注下载遇 JSON 响应时前置解析为业务异常；`importUsers` 显式配置 `{ timeout: 120_000 }`；
  - 全部雪花主外键 ID 与 `tenantId` 统一声明为 `string`（严禁 `number`）；列表与分页兜底返回 `[]`。
- **超管通配、多租户与跨租户观察态**：
  - 唯一超管角色为 `super_admin`（全权限 `*:*:*`），严禁以 `'admin'` 作为超管免检角色；`@vben/access` 必须同时识别 `*:*:*` 通配与 `super_admin` 放行，且 `v-access:role` 须在 `backend` 路由模式下正常生效；
  - 依据登录前置接口 `tenantEnabled` 显隐租户入口；仅租户 `"0"` 的 `super_admin` 允许切换工作租户，严格执行 7 步切租户时序，遇 `100002` 单飞回退 `"0"` 而不强退平台会话。
- **品牌静态归属、双向图标与偏好**：
  - 保留 VBen 原生偏好设置抽屉与 `vue-i18n`（默认 `zh-CN`），但实例品牌短名、主标、主色与独立存储前缀仅在 `apps/web-solid/src/preferences.ts` 静态配置，切租户绝不换标；
  - 菜单图标解析兼容无前缀 Element Plus 存量名称（`Setting`/`User` 等 ➔ `ep:*`）与标准 Iconify 字符串，菜单管理保存时尽量保留存量名称不破坏自研版。
- **Vue 3.5 SFC 与工程质量**：
  - 统一 `<script setup lang="ts">`，禁生产裸 `any`、未防御非空断言与直接突变 `props`；表单与编辑状态保持“内存真明文”；所有副作用按生命周期成对释放；
  - 严格遵守 VBen ESLint Barrel 引入规则（应用内统一从 `#/api`、`#/layouts`、`#/locales`、`#/store` 桶文件导入）。

---

## 3. 验证门禁、本地配置与 Git 纪律

- **四合一验证门禁（推送前执行）**：**严禁每次修改完都执行耗时的全量四合一检查**；仅在**最终准备推送至远端前**在仓库根目录执行一次 `pnpm typecheck && pnpm lint && pnpm test && pnpm build` 全绿（日常修改除非用户显式要求，否则不跑全量检查并如实说明未执行验证；默认本地开发/预览端口 `28001`，通过 `/admin` 代理至 `http://127.0.0.1:28100`）；Vitest 仅在 HTTP 传输边界使用 `vi.mock` 离线自洽。
- **本地配置与 Git**：公共开发/生产配置写入 `apps/web-solid/.env.development` / `.env.production`（含 `.env.example`）；本机私有覆写写入被忽略的 `.env.local`；`dev` 分支开发、`main` 只读发布，未获明确指令不提交/推送，暂存显式指定路径，遵循 Conventional Commits（`bash scripts/commit.sh`）。

---

## 4. 按需必读文档（按场景触发）

| 触发场景（何时必先读） | 文档路径 |
| :-- | :-- |
| 编写 VBen 表单/表格适配器、偏好设置、样式或双向图标兼容 | [`docs/agents/vben-and-antdv-next.md`](./docs/agents/vben-and-antdv-next.md) |
| 新增或调整 `/admin/**` API、请求头、错误码、多租户、权限码或 Excel 协议 | [`docs/agents/contracts.md`](./docs/agents/contracts.md) |
| 拆分复杂视图/Composable、选型查找表、写注释或做 Code Review | [`docs/agents/coding-standards.md`](./docs/agents/coding-standards.md) |
| 功能通过四合一门禁后逆向沉淀 `README.md` / Specs / `CONTEXT.md` / `llms.txt` | [`docs/agents/documentation-specification.md`](./docs/agents/documentation-specification.md) |
| 全局索引、前端术语表与架构决策 | [`llms.txt`](./llms.txt) · [`CONTEXT.md`](./CONTEXT.md) · [`docs/adr/README.md`](./docs/adr/README.md) · [`docs/specs/README.md`](./docs/specs/README.md) |

## Agent skills

- **Issue tracker**: GitHub Issues (`gh` CLI，统一收口 `-R atengk/ateng-solid`) — [`docs/agents/issue-tracker.md`](./docs/agents/issue-tracker.md)
- **Triage labels**: 5 角色标签词表 — [`docs/agents/triage-labels.md`](./docs/agents/triage-labels.md)
- **Domain docs**: 单上下文（根 `CONTEXT.md` + `docs/adr/`）— [`docs/agents/domain.md`](./docs/agents/domain.md)
