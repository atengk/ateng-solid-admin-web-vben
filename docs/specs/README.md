# 设计规格与工程规范索引 (`ateng-solid-admin-web-vben/docs/specs/`)

本目录汇总 VBen 生态版管理后台的架构实现规范、适配层契约与页面/权限真源文档，与源码及单元测试保持 1:1 同步。

| 文档 | 核心范围与内容 | 适用角色 |
| :-- | :-- | :-- |
| [VBen 架构与适配层规范](./vben-architecture-and-adapters-spec.md) | 工程边界、`/admin` 本地同源代理（`shouldChangeProxyOrigin` + 120s 超时）、四段式 HTTP 请求链、`adapter/` 表单与 VxeTable 适配器、13 个共享业务组件与单测基线 | 前端架构师、业务开发、AI Agent |
| [VBen 路由、视图、权限与 Store 契约](./views-and-routes-spec.md) | 静态核心路由、12 项系统管理路由组件映射、全量权限编码表（`system:*` / `auth:online:kickout`）、Pinia 三层状态机、`super_admin` 观察态与 `100002` 无登出自愈时序 | 前端开发、测试验收、AI Agent |

## 跨仓与根工作区相关规范

- [跨端契约规范（单一真源同步副本）](../agents/contracts.md)
- [VBen 与 antdv-next 栈规范](../agents/vben-and-antdv-next.md)
- [VBen 生态版架构蓝图（根工作区）](https://github.com/atengk/ateng-solid/blob/main/docs/specs/admin-web-vben-blueprint.md)
- [VBen 生态版详细实施规格（根工作区）](https://github.com/atengk/ateng-solid/blob/main/docs/specs/admin-web-vben-spec.md)
