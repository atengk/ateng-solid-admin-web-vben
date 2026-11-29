# Issue 跟踪器与工单协作规范 (GitHub Issues)

本仓库（`atengk/ateng-solid-admin-web-vben`）的规划决策单与前端编码实现工单（`[admin-web-vben]` 前缀、`ready-for-agent`）统一收口在聚合根仓库 **`atengk/ateng-solid`** 的 **GitHub Issues** 集中追踪与串联原生 `blockedBy` 依赖链，统一通过 `gh` CLI 附加 `-R atengk/ateng-solid` 操作（标签映射详见 [`triage-labels.md`](./triage-labels.md)）。

> **单仓统一工单 + 多仓物理隔离源码**：
> - **严禁在 `atengk/ateng-solid-admin-web-vben` 重复创建同类编码实现单**，请统一操作 `-R atengk/ateng-solid` 并在标题使用 `[admin-web-vben]` 前缀；
> - 前端源码开发、本地验证、Git 提交与推送仍严格在 `ateng-solid-admin-web-vben` 独立仓库内执行；
> - **`ADR-0010` 底座豁免**：本仓采用纯 VBen v5 + `antdv-next` 技术栈，显式豁免 `ateng-ui` 试金石与 `yalc` 门禁，严禁在本仓引入 `@atengk/*`。

---

## 1. `gh` CLI 常用操作约定

- **创建工单**：`gh issue create -R atengk/ateng-solid --title "[admin-web-vben] <标题>" --label "<标签>" -F <body-file>`（长文本强制使用 `-F <file>`）
- **查看工单**：`gh issue view <number> -R atengk/ateng-solid --json number,title,body,labels,comments`
- **列表查询**：`gh issue list -R atengk/ateng-solid --state open --label "ready-for-agent" --json number,title,labels,assignees`
- **关联父子工单（Sub-issues）**：`gh issue create -R atengk/ateng-solid --parent <parent> ...` 或 `gh issue edit <parent> -R atengk/ateng-solid --add-sub-issue <child>`
- **阻塞依赖（Blocking）**：优先使用原生依赖 `gh issue create -R atengk/ateng-solid --blocked-by "<n1>,<n2>"` 或 `gh issue edit <child> -R atengk/ateng-solid --add-blocked-by <blocker>`
- **关闭工单**：先评论交付验证摘要 `gh issue comment <number> -R atengk/ateng-solid -F <summary-file>`，再执行 `gh issue close <number> -R atengk/ateng-solid`（本仓已提交 `dev` 且通过本地四合一检查即可关单）

---

## 2. Windows PowerShell 避坑铁律与 Git 授权停止门禁

1. **特殊字符双引号包裹**：在 Windows PowerShell 中，包含 `@`、`,` 的参数必须加双引号（如 `--add-assignee "@me"`）。
2. **多行正文强制 `-F <file>`**：创建 Issue 或回写报告必须先写入会话 Scratch 临时文件再通过 `-F <file>` 传入，严禁在项目源码树内建 `scratch/` 目录，严禁正文泄漏本地盘符或凭据。
3. **显式两级 Git 授权门禁**：完成本地四合一门禁（`pnpm typecheck && pnpm lint && pnpm test && pnpm build`）后，未获用户明确“提交/commit”或“推送/push”指令前必须停留在工作区，严禁擅自提交、推送或关闭远端 Issue；获准提交时统一使用 `bash scripts/commit.sh`。
