# ateng-solid-admin-web-vben 管理后台前端工程 (VBen 生态版)

**ateng-solid-admin-web-vben** 是 **ateng-solid** 全端开源上层框架基于 **Vue Vben Admin v5 + `antdv-next` + `VxeTable`** 的平行管理后台 Web 前端工程，与轻量自研版 `ateng-solid-admin-web` 长期平等并存、定位互补，共同零侵入消费同一套 `ateng-solid-server` `/admin/**` 契约。

> **当前状态（M0 骨架初始化完成）**：已完成基于 `vbenjs/vue-vben-admin`（基线提交 `a15f3bc`）的 Detach 裁剪与精简内部 Monorepo 收敛（唯一业务应用 `apps/web-solid`，保留 `@vben/*` 原包名），对齐多仓治理、Git Hooks、`28001` 默认端口与 `/admin` 代理配置。`M1`（认证/多租户/动态路由/个人中心）与 `M2`（12 个系统管理模块）将按工单推进并在四合一门禁全绿后 1:1 逆向沉淀至本门面。

---

## 1. 工程定位与核心目录结构

- **双管理端互补**：区别于定位“轻量自研 + `ateng-ui` 试金石”的 `ateng-solid-admin-web`，本仓彻底脱离 `@atengk/*` 并显式豁免 `ateng-ui` 门禁，专注提供 VBen v5 原生多布局、外观偏好抽屉、`VxeTable` 与 Schema 表单及 `antdv-next`（Ant Design v6 规范）体验；两个管理端之间零前端源码共享。
- **许可与上游归属**：本仓库主体遵循 [Apache License 2.0](./LICENSE)，并在 [NOTICE](./NOTICE) 中完整保留上游 `Vue Vben Admin`（MIT License）版权与源码归属声明。

```text
ateng-solid-admin-web-vben/
├── apps/
│   └── web-solid/           # 唯一业务管理后台应用（默认端口 28001，代理 /admin -> 28100）
├── packages/                # 保留的 VBen @core / effects / 基础共享包（原包名）
├── internal/                # 保留的 VBen 构建、TS、ESLint/Oxlint/Oxfmt/Stylelint 配置
├── scripts/                 # 规范提交/发版助手（commit.sh / release.sh）与 Monorepo 工具
├── docs/                    # 公共同步规约、前端守则、ADR 与 Specs
├── .githooks/               # Conventional Commits 与主干依赖边界守卫
└── .github/                 # CI 四合一门禁、Release 归档流水线与协作模板
```

---

## 2. 环境基线与快速开始

- **Node.js / pnpm**：Node.js `>= 22.18.0` + pnpm `11+`（精确基线见 [package.json](./package.json) 与 [pnpm-workspace.yaml](./pnpm-workspace.yaml)）

```bash
# 1. 安装依赖（含 postinstall 构建内部工具桩）
pnpm install

# 2. 启动本地开发服务器（默认监听 http://localhost:28001，/admin 代理至 127.0.0.1:28100）
pnpm dev

# 3. 提交前四合一质量门禁
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

> 如需覆盖本地后端代理地址或端口，请复制 `apps/web-solid/.env.example` 为受 Git 忽略的 `apps/web-solid/.env.local` 修改，严禁提交本地私人配置或密钥。

---

## 3. 治理与参考导航

- 开发规范与红线：[`AGENTS.md`](./AGENTS.md) · [`docs/agents/vben-and-antdv-next.md`](./docs/agents/vben-and-antdv-next.md) · [`docs/agents/contracts.md`](./docs/agents/contracts.md)
- AI 索引与领域词汇：[`llms.txt`](./llms.txt) · [`CONTEXT.md`](./CONTEXT.md)
- 贡献与安全披露：[`CONTRIBUTING.md`](./CONTRIBUTING.md) · [`SECURITY.md`](./SECURITY.md) · [`CODE_OF_CONDUCT.md`](./CODE_OF_CONDUCT.md)
