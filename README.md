# ateng-solid-admin-web-vben

> **基于 Vue Vben Admin v5 + antdv-next + VxeTable + Vue 3.5 + TypeScript 构建的 ateng-solid 生态版企业级多租户管理后台**（Polyrepo 独立子仓），默认端口 `28001`，1:1 完整接入 `ateng-solid-server` `/admin/**` 全链路契约，并与自研版 [`ateng-solid-admin-web`](https://github.com/atengk/ateng-solid-admin-web) 保持代码包零共享的平行双轨演进。

[![Frontend CI](https://github.com/atengk/ateng-solid-admin-web-vben/actions/workflows/ci.yml/badge.svg)](https://github.com/atengk/ateng-solid-admin-web-vben/actions/workflows/ci.yml) [![Release](https://img.shields.io/github/v/release/atengk/ateng-solid-admin-web-vben?style=flat-square&color=blue)](https://github.com/atengk/ateng-solid-admin-web-vben/releases) [![GHCR](https://img.shields.io/badge/GHCR-ateng--solid--admin--web--vben-0ea5e9?style=flat-square)](https://github.com/atengk/ateng-solid-admin-web-vben/pkgs/container/ateng-solid-admin-web-vben) [![Vue](https://img.shields.io/badge/Vue-3.5+-42b883.svg?style=flat-square)](https://vuejs.org/) [![Vben](https://img.shields.io/badge/Vben%20Admin-v5-6366f1.svg?style=flat-square)](https://doc.vben.pro/) [![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg?style=flat-square)](https://www.typescriptlang.org/) [![AI-Ready](https://img.shields.io/badge/AI--Ready-llms.txt-00b4d8.svg?style=flat-square)](./llms.txt) [![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg?style=flat-square)](./LICENSE)

- **快速索引**：[AI 索引 llms.txt](./llms.txt) · [业务词汇表 CONTEXT.md](./CONTEXT.md) · [子仓规范 AGENTS.md](./AGENTS.md) · [VBen 与 antdv-next 规范](./docs/agents/vben-and-antdv-next.md) · [Specs 索引](./docs/specs/README.md) · [ADR 看板](./docs/adr/README.md)
- **开源许可**：[LICENSE](./LICENSE)（Apache-2.0） · [NOTICE](./NOTICE)（保留 `Vue Vben Admin` MIT 上游版权与快照归属声明）

---

## 界面预览

> 基于 `1440×900` 桌面视口与多租户开启态实拍，支持 Vue Vben Admin v5 浅色 / 暗黑双态主题切换。

| 认证登录（浅色 · 图形验证码与多租户） | 工作台首页（浅色 · 租户切换与快捷导航） |
| :-: | :-: |
| ![认证登录](./docs/assets/screenshots/login-light.webp) | ![工作台首页](./docs/assets/screenshots/dashboard-light.webp) |

<details>
<summary>展开查看其余 6 张核心业务与暗黑模式界面截图</summary>

| 用户管理（左部门树 + 右分栏脱敏列表） | 菜单权限（树表与双向图标） |
| :-: | :-: |
| ![用户管理](./docs/assets/screenshots/user-management-light.webp) | ![菜单权限](./docs/assets/screenshots/menu-management-light.webp) |
| **动态数据字典（ColPage 同屏双面板）** | **多租户管理（平台租户与切换器）** |
| ![动态数据字典](./docs/assets/screenshots/dict-management-light.webp) | ![多租户管理](./docs/assets/screenshots/tenant-management-light.webp) |
| **登录审计日志（只读检索与终端指纹）** | **暗黑模式（用户管理深色态）** |
| ![登录审计日志](./docs/assets/screenshots/login-log-light.webp) | ![暗黑模式](./docs/assets/screenshots/user-management-dark.webp) |

</details>

### 可选扩展插件预览（23 项扩展全覆盖）

> 基于 `1440×900` 桌面视口、浅色模式与多租户开启态实拍，涵盖 VBen 生态端全部 23 项可插拔扩展模块（实时大屏仅暴露运行态与公开投屏，零 `gridstack` 依赖，含门户管理 6 视图与 `ext-job` 外接/内嵌双模式调度中心）。

| AI 智能对话（助手与模型切换、引导提问与配额展示） | 商城商品管理（SPU/SKU 与价格库存治理） |
| :-: | :-: |
| ![AI 智能对话](./docs/assets/screenshots/ext-ai-chat.webp) | ![商城商品管理](./docs/assets/screenshots/ext-mall-products.webp) |

<details>
<summary>展开查看认证安全、身份源与开发治理扩展（6 张）</summary>

| 多方式认证登录（邮箱验证码、图形验证码、社交登录与多语言） | 个人中心安全绑定（社交账号、TOTP 多因素认证与已授权应用） |
| :-: | :-: |
| ![多方式认证登录](./docs/assets/screenshots/ext-auth-login.webp) | ![个人中心安全绑定](./docs/assets/screenshots/ext-profile-security.webp) |
| **多因素认证台账（全局安全策略与绑定管理）** | **统一身份源（OIDC/OAuth2 客户端与密钥轮换）** |
| ![多因素认证台账](./docs/assets/screenshots/ext-auth-mfa.webp) | ![统一身份源](./docs/assets/screenshots/ext-sso-server.webp) |
| **数据变更审计（字段级前后值差异追踪）** | **开发期接口文档（Swagger UI 同源内嵌与令牌透传）** |
| ![数据变更审计](./docs/assets/screenshots/ext-audit-diff.webp) | ![开发期接口文档](./docs/assets/screenshots/ext-openapi.webp) |

</details>

<details>
<summary>展开查看基础运营、通信、文档、支付与实时大屏扩展（10 张）</summary>

| 文件管理（统一附件台账、分类分级与直传下载） | 通知公告（体裁级别、发布撤回与回执统计） |
| :-: | :-: |
| ![文件管理](./docs/assets/screenshots/ext-file.webp) | ![通知公告](./docs/assets/screenshots/ext-notice.webp) |
| **定时任务（静态与动态任务、分布式锁与日志）** | **开放平台（第三方应用、Webhook 与调用日志）** |
| ![定时任务](./docs/assets/screenshots/ext-job-local.webp) | ![开放平台](./docs/assets/screenshots/ext-open-platform.webp) |
| **消息中心（多通道配置、模板与发送台账）** | **异步任务中心（全租户任务进度与结果明细）** |
| ![消息中心](./docs/assets/screenshots/ext-message.webp) | ![异步任务中心](./docs/assets/screenshots/ext-task-center.webp) |
| **多语言管理（语种基线、词条行内补译与导入导出）** | **支付中心（多渠道商户、订单台账与沙箱收银）** |
| ![多语言管理](./docs/assets/screenshots/ext-i18n.webp) | ![支付中心](./docs/assets/screenshots/ext-pay.webp) |
| **文档中心（模板管理、视觉印章、PDF 治理与成文台账）** | **实时大屏运行态（WS 实时推流与多维可视化图表）** |
| ![文档中心](./docs/assets/screenshots/ext-document.webp) | ![实时大屏运行态](./docs/assets/screenshots/ext-screen-viewer.webp) |

</details>

<details>
<summary>展开查看审批中心与 AI 中心扩展（8 张）</summary>

| 审批中心 · 发起申请（按分类浏览已发布流程） | 审批中心 · 我的审批（待办、已办、我发起的与抄送） |
| :-: | :-: |
| ![发起申请](./docs/assets/screenshots/ext-workflow-start.webp) | ![我的审批](./docs/assets/screenshots/ext-workflow-workbench.webp) |
| **审批中心 · 流程定义（版本发布、挂起与预设导入）** | **审批中心 · 实例监控（全流程状态与干预入口）** |
| ![流程定义](./docs/assets/screenshots/ext-workflow-definition.webp) | ![实例监控](./docs/assets/screenshots/ext-workflow-instance.webp) |
| **AI 中心 · 知识库（混合检索、索引版本与切片统计）** | **AI 中心 · 助手与提示词（企业助手与版本化提示词）** |
| ![知识库](./docs/assets/screenshots/ext-ai-kb.webp) | ![助手与提示词](./docs/assets/screenshots/ext-ai-assistant.webp) |
| **AI 中心 · 模型管理（多厂商协议、探活与凭据掩码）** | **AI 中心 · 配额与审计（双层限额策略与调用审计）** |
| ![模型管理](./docs/assets/screenshots/ext-ai-model.webp) | ![配额与审计](./docs/assets/screenshots/ext-ai-quota.webp) |

</details>

<details>
<summary>展开查看 C 端会员中心与商城运营扩展（7 张）</summary>

| 会员管理（脱敏列表与强退离线） | 终端应用配置（四渠道 AppID 与掩码密钥） | 版本发布（Android / iOS 三态更新治理） |
| :-: | :-: | :-: |
| ![会员管理](./docs/assets/screenshots/ext-member-users.webp) | ![终端应用配置](./docs/assets/screenshots/ext-member-clients.webp) | ![版本发布](./docs/assets/screenshots/ext-member-versions.webp) |

| 商城首页配置（轮播与站内白名单跳转） | 商品分类管理（两级树形分类管理） |
| :-: | :-: |
| ![商城首页配置](./docs/assets/screenshots/ext-mall-banners.webp) | ![商品分类管理](./docs/assets/screenshots/ext-mall-categories.webp) |
| **订单管理（加密手机号检索与履约发货）** | **售后退款（整单审核与退货退款）** |
| ![订单管理](./docs/assets/screenshots/ext-mall-orders.webp) | ![售后退款](./docs/assets/screenshots/ext-mall-after-sales.webp) |

</details>

<details>
<summary>展开查看桌面工作台发版与终端治理扩展（2 张）</summary>

| 版本发布（平台独占 SemVer / 签名清单治理） | 终端治理（租户隔离、吊销、远程擦除与恢复信任） |
| :-: | :-: |
| ![版本发布](./docs/assets/screenshots/ext-desktop-releases.webp) | ![终端治理](./docs/assets/screenshots/ext-desktop-devices.webp) |

</details>

<details>
<summary>展开查看企业官网与多租户门户管理扩展（6 张）</summary>

| 站点配置（品牌多语、色模、备案与导航树） | 首页编排（10 类受控结构化区块与草稿预览） |
| :-: | :-: |
| ![站点配置](./docs/assets/screenshots/ext-portal-site.webp) | ![首页编排](./docs/assets/screenshots/ext-portal-blocks.webp) |
| **内容管理（产品、案例、新闻、公告与单页）** | **帮助文档（多级目录树与 Markdown 编辑）** |
| ![内容管理](./docs/assets/screenshots/ext-portal-entries.webp) | ![帮助文档](./docs/assets/screenshots/ext-portal-docs.webp) |
| **资料下载（公开 PDF/手册台账与上下线）** | **留资线索（脱敏展示、跟进状态与导出）** |
| ![资料下载](./docs/assets/screenshots/ext-portal-downloads.webp) | ![留资线索](./docs/assets/screenshots/ext-portal-leads.webp) |

</details>

<details>
<summary>展开查看分布式任务调度中心扩展（外接与内嵌双模式，4 张）</summary>

| 外接独立服务端 · 运行大盘（`mode=remote` · 远程执行器与吞吐趋势） | 外接独立服务端 · 任务定义（`mode=remote` · Cron 与动态切片编排） |
| :-: | :-: |
| ![外接模式运行大盘](./docs/assets/screenshots/ext-job-remote-overview.webp) | ![外接模式任务定义](./docs/assets/screenshots/ext-job-remote-definitions.webp) |
| **内嵌单进程模式 · 运行大盘（`mode=embedded` · 零额外进程）** | **内嵌单进程模式 · 任务定义（`mode=embedded` · 同源安全桥接）** |
| ![内嵌模式运行大盘](./docs/assets/screenshots/ext-job-embedded-overview.webp) | ![内嵌模式任务定义](./docs/assets/screenshots/ext-job-embedded-definitions.webp) |

</details>

---

## 1. 定位、核心亮点与双管理端对照

### 1.1 在 `ateng-solid` 全端生态中的边界

- **服务端零特殊适配**：本工程通过自包含适配层完全消化后端 `/admin/**` 返回结构，后端单体（`ateng-solid-bootstrap`）与微服务（`ateng-solid-cloud-gateway` / `auth` / `system`）无需为 VBen 版增设专用接口或特殊约定。
- **双轨平行、零共享包**：与 [`ateng-solid-admin-web`](https://github.com/atengk/ateng-solid-admin-web)（Element Plus + `ateng-ui`）共享同一后端数据与接口契约，互不抽取私有前端共享源码包，也不破坏存量图标/字典数据格式；通过独立命名空间（`solid-vben`）与端口（`28001`）实现同机同浏览器并行联调。
- **核心工程特性**：
  - **全离线图标与静音治理**：按需内置 `ep` 全量与 `lucide`/`mdi`/`ant-design`/`fluent-mdl2` 离线图标子集，彻底断绝外网 CDN 请求；正则收口动态中文菜单 i18n 缺失刷屏并稳定 `KeepAlive` 包装实例；
  - **四段式请求链与 `100002` 自愈**：三层解耦 Pinia Store（`authSession` / `auth` / `tenant`）统一处置 `401`/`101004`/`101005`/`100002` 与二进制流 JSON 异常嗅探；
  - **双向图标与无障碍增强**：兼容 `28000` / `28001` 同库菜单图标无损写回；部门 `TreeSelect` 节点渲染与纯文本 `label` 解耦消除屏幕阅读器 `[object Object]` 播报。

| 对比维度 | `ateng-solid-admin-web-vben`（本仓 · VBen 生态版） | `ateng-solid-admin-web`（平行仓 · 自研极简版） |
| :-- | :-- | :-- |
| **UI 与组件栈** | Vue Vben Admin v5 + `antdv-next` + VxeTable | Element Plus + `ateng-ui` + TailwindCSS v4（无 Preflight） |
| **默认端口 / 命名空间** | `28001` / `solid-vben` | `28000` / `BRAND_CONFIG.storagePrefix`（默认 `solid`） |
| **适用场景** | 偏好完整 VBen v5 企业级生态、VxeGrid 与 Ant Design 交互 | 偏好极简可控目录结构、零冗余封装与 `ateng-ui` 套件 |

### 1.2 内部目录裁剪边界

保留收敛的 VBen v5 核心底座（`packages/@core/*`、`packages/effects/*`、`internal/*`）与唯一主应用 `apps/web-solid/`；其余示例应用与多余演示模块已裁剪清理（依赖精确版本真源见 [`package.json`](./package.json)、[`pnpm-workspace.yaml`](./pnpm-workspace.yaml) 与 [`apps/web-solid/package.json`](./apps/web-solid/package.json)）。

```text
ateng-solid-admin-web-vben/
├── apps/web-solid/                  # 主管理端应用（唯一前端运行时出口）
│   ├── src/
│   │   ├── adapter/                 # antdv-next 组件注入 / VbenForm / VbenVxeGrid 分页排序适配器
│   │   ├── api/                     # /admin/** 请求客户端、错误归一、查询序列化、二进制下载与域 API
│   │   ├── components/              # 13 个业务增强共享控件 + TreeSelect 无障碍辅助 + 品牌插画
│   │   ├── layouts/                 # AuthLayout、BasicLayout、FallbackLayout（条件嵌入防空壳）
│   │   ├── locales/                 # zh-CN / en-US 国际化扩展与正则告警过滤
│   │   ├── router/                  # 静态路由、动态路由树转换、守卫、redirect 白名单与彻底卸载器
│   │   ├── store/                   # authSession（底座）、auth（认证会话）、tenant（多租户与观察态）
│   │   ├── utils/                   # 双向图标兼容、离线图标子集、字典与枚举缓存、头像、脱敏、强口令、树工具
│   │   └── views/                   # _core（登录/个人中心/403/404/占位）、dashboard、system（12 域页面）
│   ├── .env / .env.development      # 环境常量与代理端口真源
│   └── vite.config.ts               # 同源开发代理与构建配置
├── deploy/                          # 容器构建、Nginx 模板与 Compose 编排
├── packages/ & internal/            # VBen v5 内核底座与构建/Lint 基础设施
├── docs/                            # AGENT 规范同步副本、ADR 与本仓 1:1 技术规格（Specs）
└── vitest.config.ts                 # happy-dom 单元测试全局配置
```

---

## 2. 极速上手与双仓镜像发版 (Quick Start)

### 2.1 方式一：Docker Compose 容器启动与双仓镜像发版

容器构建与编排文件统一收口在 `deploy/` 目录（[`deploy/docker/Dockerfile`](./deploy/docker/Dockerfile)、[`deploy/docker/default.conf.template`](./deploy/docker/default.conf.template) 与 [`deploy/compose/compose.yaml`](./deploy/compose/compose.yaml)），运行阶段基于非特权基础镜像 `ghcr.io/atengk/nginx-unprivileged:1.30-alpine`（端口 `8080`），并通过 `API_UPSTREAM` 环境变量开箱反向代理 `/admin/**` 与 `/storage/local/download`：

```bash
# 1. 使用 Docker Compose 快速拉起（默认映射 28001:8080，并代理至宿主机 28100 后端）
cp deploy/compose/.env.example deploy/compose/.env
docker compose -f deploy/compose/compose.yaml up -d --build

# 2. 直接单镜像构建与运行（国内环境可覆盖 PNPM_REGISTRY 与 BASE_NGINX_IMAGE）
docker build -f deploy/docker/Dockerfile \
  --build-arg BASE_NGINX_IMAGE=registry.cn-chengdu.aliyuncs.com/atengk/nginx-unprivileged:1.30-alpine \
  --build-arg PNPM_REGISTRY=https://registry.npmmirror.com \
  -t ateng-solid-admin-web-vben:local .
docker run -d -p 28001:8080 -e API_UPSTREAM=http://host.docker.internal:28100 ateng-solid-admin-web-vben:local
```

- **双仓镜像发版**：[`.github/workflows/release.yml`](./.github/workflows/release.yml) 触发正式发版时自动推送双架构镜像至 `ghcr.io/<owner>/ateng-solid-admin-web-vben`；在仓库配置 `ACR_REGISTRY`、`ACR_NAMESPACE`（Variables）与 `ACR_USERNAME`、`ACR_PASSWORD`（Secrets）后自动非阻断同步至阿里云 ACR，并可选触发服务器 SSH 自动热更新。

### 2.2 方式二：本地源码开发与推送前质量门禁

```bash
pnpm install                                  # 安装并构建工作区内部包存根
pnpm dev                                      # 启动 @ateng-solid/web-solid 开发服务器（28001）

# 推送至远端前统一执行四合一验证门禁
pnpm run typecheck && pnpm run lint && pnpm exec vitest run --maxWorkers=4 && pnpm run build
```

### 2.3 首次登录：默认账号、密码与租户

启动后端与前端后访问 `http://localhost:28001`（后端遵循零内置弱口令基线，首次空库启动由 `SuperAdminBootstrapper` 自动引导建号）：

| 登录项 | 默认值 / 行为说明 | 后端配置项 / 环境变量 |
| :-- | :-- | :-- |
| **默认租户** | 租户编码 `000000`（租户 ID `0`，名称 `平台默认租户`）；默认单租户态自动隐藏租户输入框并归属 `0`，开启多租户后登录页默认预填 `000000` | `SOLID_TENANT_ENABLED`（默认 `false`，联动 `ateng.solid.tenant.enabled` 与 `ateng.boot.mybatis-plus.tenant.enabled`） |
| **默认超管账号** | `superadmin`（角色编码 `super_admin`，默认昵称 `超级管理员`，归属根部门 `平台总部`） | `ateng.solid.init.super-admin-username` |
| **超管初始密码** | **零硬编码口令**：留空时首次启动自动生成 **16 位无歧义强随机口令**并在启动日志 `WARN` 框打印一次（容器看 `docker logs ateng-solid-server`，本地看 `logs/server.log`）；亦可在首次建号前显式注入强口令（`8~20` 位无空白，含大小写字母/数字/特殊字符至少 3 类） | `SOLID_INIT_SUPER_ADMIN_PASSWORD` / `ateng.solid.init.super-admin-password` |
| **图形验证码** | 默认开启，登录页自动拉取并展示图形验证码；本地联调或自动化测试可临时关闭 | `SOLID_AUTH_CAPTCHA_ENABLED`（默认 `true`） |
| **新建用户初始密码** | 由内置系统参数 `sys.user.initPassword` 托管，首次登录后可在「基础配置 ➔ 系统参数」查看与修改（受内置保护禁止删除） | `sys_config`（键名 `sys.user.initPassword`） |

> 安全提示：使用自动生成或预设的初始口令首次登录后，工作台顶部会提示尽快前往「个人中心」修改密码；改密成功后系统将强制注销当前及同账号全部活跃会话并要求重新登录。

---

## 3. 核心架构与认证/多租户流转

### 3.1 启动装配主链（[`apps/web-solid/src/bootstrap.ts`](./apps/web-solid/src/bootstrap.ts)）

```mermaid
flowchart LR
    Boot["bootstrap(namespace)"] --> Icons["registerSolidIcons() 注册离线 ep 与按需图标子集"]
    Icons --> Prefs["applySolidPreferenceMigrations() 同步实例偏好基线"]
    Prefs --> Adapters["initComponentAdapter() / initSetupVbenForm() / initVbenVxeTable()"]
    Adapters --> CorePlugins["setupI18n() + initStores() + registerAccessDirective('v-access:code')"]
    CorePlugins --> Controllers["registerAuthNavigation() + registerTenantRouteController()"]
    Controllers --> HttpHandlers["registerRequestHandlers(Token / TenantId / 401 / 100002 / ErrorToast)"]
```

### 3.2 认证、动态路由与跨租户观察态自愈时序

```mermaid
sequenceDiagram
    participant User as "管理员 / 浏览器"
    participant Login as "登录页 (/auth/login)"
    participant Guard as "router/guard.ts"
    participant TenantStore as "useTenantStore"
    participant Backend as "后端 (/admin/**)"

    User->>Login: 打开登录页 -> getCaptcha()
    Backend-->>Login: 返回 enabled / tenantEnabled / captchaKey / imageBase64
    User->>Login: 提交通行凭据 -> loginApi()
    Backend-->>Login: 返回 tokenValue + tenantId（或 101004 倒计时 / 101005 提示）
    Login->>Guard: resolveSafePostLoginPath(redirect) 导航进入应用
    Guard->>Backend: 并行拉取 /admin/auth/info + /admin/auth/routes
    alt 无可用 M/C 菜单
        Guard->>User: 经 FallbackLayout 全屏隔离至 /403（仅留退出登录）
    else 正常拥有菜单
        Guard->>Guard: convertRouteMenusToVbenRoutes() 稳定包装并挂载至 Root.children
    end
    Note over User,Backend: super_admin 通过 TenantSwitcher 切至租户 T1 (!= '0') 进入观察态
    TenantStore->>Backend: 携带 X-Tenant-Id = T1 重载 info 与 routes（剔除 platformOnly）
    opt 若 T1 在后台被停用/删除触发业务码 100002
        Backend-->>TenantStore: 拦截器或守卫捕获 100002
        TenantStore->>TenantStore: 清理字典缓存并自动回退 X-Tenant-Id = '0'，保留当前登录会话
    end
```

---

## 4. 全量契约与能力全景速查矩阵 (五维契约 100% 覆盖)

### 4.1 工程运行时与仓库治理基线

| 维度 | 核心约定 / 真实实现真源 |
| :-- | :-- |
| **工程定位** | VBen 生态平行管理端（遵循 [ADR-0010](https://github.com/atengk/ateng-solid/blob/main/docs/adr/0010-dual-admin-web-vben-architecture.md) 与 [vben-and-antdv-next.md](./docs/agents/vben-and-antdv-next.md)，禁用 `@atengk/*` 与经典 `ant-design-vue`） |
| **依赖真源** | [package.json](./package.json) · [pnpm-workspace.yaml](./pnpm-workspace.yaml) · [apps/web-solid/package.json](./apps/web-solid/package.json) |
| **默认端口与命名空间** | `VITE_PORT=28001`（dev/preview 共用），`VITE_APP_NAMESPACE=solid-vben`（严格隔离浏览器本地存储键） |
| **后端同源代理** | `VITE_PROXY_TARGET=http://127.0.0.1:28100`（透明适配单体 `bootstrap` 与微服务 `gateway`，配置 `120_000ms` 超时与本机同源 `Host` 透传） |
| **认证与多租户头** | 请求头 `satoken-admin: <token>`（裸令牌）、`X-Tenant-Id: <activeTenantId>`（默认 `'0'`）、`Accept-Language`；响应关注 `X-Trace-Id` |
| **推送前质量门禁** | `pnpm run typecheck && pnpm run lint && pnpm exec vitest run --maxWorkers=4 && pnpm run build` |
| **全栈编排启动** | `bash scripts/solid.sh start admin-web-vben` / `bash scripts/solid.sh --mode cloud start --web vben`（在根工作区执行） |

### 4.2 全量功能域、路由、权限、`src/api/*`、组件/Store 与 37 个单测锚点

<details>
<summary>展开查看全量功能域、路由、组件/Store 与 37 个单测全景速查矩阵（100% 覆盖）</summary>

| 功能域 | 路由 (`path`) / 模块 | 权限码 / 暴露标识 | 关联 API 模块与契约端点 (`apps/web-solid/src/api/*`) | 核心 Pinia Store / 适配器 / 共享组件 (`src/components/*`) | 锚定单测 (`apps/web-solid/src/`) |
| :-- | :-- | :-- | :-- | :-- | :-- |
| **实例偏好与布局样式基线** | `src/{preferences,bootstrap}.ts` · `src/layouts/{auth,basic,fallback-layout}.vue` | 默认亮色主题迁移、顶栏右距、`FallbackLayout` | 无网络接口（纯配置与本地偏好迁移） | `overridesPreferences`、`applySolidPreferenceMigrations`、`AuthPageLayout`（版本号/Slogan/页脚）、`FallbackLayout` | `__tests__/brand-and-layout.spec.ts` · `__tests__/preferences.spec.ts` |
| **HTTP 与协议基础设施** | `src/api/{request,error,query,download,types,core/upload}.ts` | 拦截 `401`/`403`/`429`/`40003`/`100002`/`101004`/`101005`/`5xx` | `requestClient`、`AdminApiError`、`serializeAdminQueryParams`、`formatBatchPathIds`、`requestBlobDownload`、`upload_file`（VBen `/upload` 占位） | [`bootstrap.ts`](./apps/web-solid/src/bootstrap.ts) 注入四段运行时回调 | `api/__tests__/request.spec.ts` |
| **适配器与底座组件** | `src/adapter/{component,form,vxe-table}.ts` | 注册 11 项扩展组件 + 表格分页代理 | `buildPageQuery`（`toPageQuery`）、`normalizePageResponse`、`createPageResult`、`VxeUI` | `useVbenForm`、`useVbenVxeGrid`、`DeptTreeSelect`、`DictSelect`、`DictRadioGroup`、`EnumSelect`、`MenuIconPicker`、`RichEditor`、`Upload` | `adapter/__tests__/vxe-adapter.spec.ts`、`adapter/component/__tests__/theme-aware-button.test.ts`、`adapter/form.test.ts` |
| **状态、路由、KeepAlive 与国际化** | `src/store/*` · `src/router/*` · `src/locales/*` | 动态菜单、`*:*:*`/`super_admin` 校验、正则 i18n 降噪、稳定 KeepAlive 包装 | `GET /admin/auth/info`、`GET /admin/auth/routes`、`RouteMenuVO` | `useAuthSessionStore`、`useAuthStore`、`useTenantStore`、`TenantSwitcher`、`TenantObserveBanner`、`BasicLayout`、`resolveNamedKeepAliveComponent` | `store/__tests__/tenant.spec.ts`、`router/__tests__/{access-refresh,fallback-routes,route-transform}.spec.ts`、`locales/__tests__/locales.spec.ts`、`components/__tests__/tenant-ui.spec.ts` |
| **共享工具与通用控件** | `src/utils/{avatar,dict,use-dict,icon,offline-icon-subsets,mask,password,tree}.ts` · `src/components/tree-select-title.ts` | 双向图标、全离线图标子集、TreeSelect 无障碍 `label`、头像首字、8~20 位强口令 | `getEnumOptions`（`GET /admin/system/enums*` / `POST /admin/system/enums/batch`）、`loadDictOptions` | 13 项组件：`DeptTreeSelect`（`attachTreeSelectNodeTitle`）、`DictRadioGroup`、`DictSelect`、`DictTag`、`EnumSelect`、`ExcelExportButton`、`ExcelFeedbackModal`、`ExcelImportModal`、`MenuIconPicker`、`PasswordPolicyChecklist`、`TenantObserveBanner`、`TenantSwitcher`、`TreeSelectionToolbar` | `utils/__tests__/{avatar,dict,icon,mask-and-password,tree}.spec.ts`、`components/__tests__/{dict-and-icon-components,excel-components}.spec.ts` |
| **认证登录** | `/auth/login`（别名 `/login`） | `ignoreAccess: true` | `auth/index.ts`：`GET /admin/auth/captcha`、`POST /admin/auth/login`、`POST /admin/auth/logout` | `use-login-auth`（`101004` 倒计时、`101005` 提示）、`sanitizeRedirectTarget`、`LoginSloganIllustration` | `views/_core/authentication/__tests__/login.spec.ts` |
| **首页工作台与安全拦截** | `/dashboard` · `/403` · `/:path(.*)*` | 已认证直访；0 菜单经 `FallbackLayout` 隔离 `/403` | `GET /admin/auth/info`、`GET /admin/auth/routes` | `useAuthSessionStore`、`PASSWORD_REMINDER_DISMISS_PREFIX`、`hasAccessibleMenuPath`（联动 `router.resolve` 核验） | `views/dashboard/__tests__/dashboard-and-guard.spec.ts` |
| **个人中心** | `/profile` | 已认证全员可用（`fullPathKey: false` 单一页签） | `auth/index.ts`：`GET/PUT /admin/auth/profile`、`POST /admin/auth/profile/avatar`、`PUT /admin/auth/password` | `overview-card.vue`（脱敏切换与复制）、`base-setting.vue`、`password-setting.vue`、`PasswordPolicyChecklist` | `views/_core/profile/__tests__/profile.spec.ts` |
| **用户管理与导入导出** | `/system/user` | `system:user:{create,update,delete,import,export}` | `system/user.ts`：`/admin/system/user/{page,options,{id},status,reset-password,import/template,import,import/feedback/{token},export}` | `DeptTreeSelect`、`DictSelect`、`ExcelImportModal`、`ExcelFeedbackModal`、`ExcelExportButton`、`PasswordPolicyChecklist` | `api/__tests__/rbac-excel-api.spec.ts`、`views/system/user/__tests__/user.spec.ts` |
| **角色与数据权限** | `/system/role` | `system:role:{create,update,delete}` | `system/role.ts`：`/admin/system/role/{page,options,menu-tree,{id},status,{id}/data-scope}` | `TreeSelectionToolbar`、`EnumSelect`、`DictTag` | `api/__tests__/rbac-excel-api.spec.ts`、`views/system/role/__tests__/role.spec.ts` |
| **菜单权限管理** | `/system/menu` | `system:menu:{create,update,delete}` | `system/menu.ts`：`/admin/system/menu/{tree,{id},status}` | `MenuIconPicker`、`EnumSelect`、`DictTag`、`reloadAccessRoutes()`（含停用父菜单禁增约束） | `api/__tests__/rbac-excel-api.spec.ts`、`views/system/menu/__tests__/menu.spec.ts` |
| **部门组织架构** | `/system/dept` | `system:dept:{create,update,delete}` | `system/dept.ts`：`/admin/system/dept/{tree,options,{id},status}` | `DeptTreeSelect`、`EnumSelect`、`DictTag` | `views/system/dept/__tests__/dept.spec.ts` |
| **岗位管理** | `/system/post` | `system:post:{create,update,delete}` | `system/post.ts`：`/admin/system/post/{page,options,{id},status}` | `useVbenVxeGrid`、`useVbenForm`、`EnumSelect`、`DictTag` | `views/system/post/__tests__/post.spec.ts` |
| **数据字典** | `/system/dict` | `system:dict:{create,update,delete}` | `system/dict.ts` + `system/enum.ts`：`/admin/system/dict/{type,data}/*` | `DictTag`、`useDict` / `clearDictCache`、`isPlatformDictAccessible` | `api/__tests__/dict-log-api.spec.ts`、`views/system/dict/__tests__/dict.spec.ts` |
| **系统参数** | `/system/config` | `system:config:{create,update,delete}` | `system/config.ts`：`/admin/system/config/{page,{id},key/{configKey}}` | `PasswordPolicyChecklist`、`EnumSelect`、`DictTag` | `api/__tests__/dict-log-api.spec.ts`、`views/system/config/__tests__/config.spec.ts` |
| **租户管理** | `/system/tenant` | `system:tenant:{create,update,delete}` | `system/tenant.ts`：`/admin/system/tenant/{page,options,{id},status}` | `PasswordPolicyChecklist`、`useTenantStore`（同步刷新顶栏切换器） | `api/__tests__/tenant-api.spec.ts`、`views/system/tenant/__tests__/tenant.spec.ts` |
| **租户套餐** | `/system/tenant-package` | `system:tenant-package:{create,update,delete}` | `system/tenant-package.ts`：`/admin/system/tenant-package/{page,options,shrink-preview,{id},status}` | `TreeSelectionToolbar`、`DictTag` | `api/__tests__/tenant-api.spec.ts`、`views/system/tenant-package/__tests__/tenant-package.spec.ts` |
| **操作审计日志** | `/system/oper-log` | 随路由只读（无写权限） | `system/log.ts`：`GET /admin/system/log/oper/page`、`GET /admin/system/log/oper/{id}` | `EnumSelect`、`DictTag`、`OperLogDetailDrawer`（720px JSON 美化抽屉） | `api/__tests__/dict-log-api.spec.ts`、`views/system/oper-log/__tests__/oper-log.spec.ts` |
| **登录审计日志** | `/system/login-log` | 随路由只读（无写权限） | `system/log.ts`：`GET /admin/system/log/login/page` | `EnumSelect`、`DictTag`、`useVbenVxeGrid` | `api/__tests__/dict-log-api.spec.ts`、`views/system/login-log/__tests__/login-log.spec.ts` |
| **在线会话治理** | `/system/online` | `auth:online:kickout` | `auth/index.ts`：`GET /admin/auth/online/page`、`DELETE /admin/auth/online/{sessionId}` | `keepAlive: false` 强制实效、禁止自踢、[2000 扫描上限警告] | `views/system/online/__tests__/online.spec.ts` |

</details>

---

## 5. 认证安全、多租户与动态路由鉴权

### 5.1 环境、存储键与偏好配置（[`apps/web-solid/src/preferences.ts`](./apps/web-solid/src/preferences.ts)）

```ts
// apps/web-solid/src/preferences.ts（实例品牌与偏好迁移单源配置）
export const overridesPreferences = defineOverridesPreferences({
  app: {
    accessMode: 'backend',
    defaultAvatar: '',
    defaultHomePath: '/dashboard',
    enableRefreshToken: false,
    locale: 'zh-CN',
    loginExpiredMode: 'page',
    name: import.meta.env.VITE_APP_TITLE,
  },
  theme: { builtinType: 'default', colorPrimary: '#1d4ed8', mode: 'light' },
  widget: {
    languageToggle: false,
    logoutButtonPosition: 'user-dropdown',
    timezone: false,
    timezoneButtonPosition: 'none',
  },
});
```

| 配置项 / 常量键 | 所在文件 | 默认行为与约束 |
| :-- | :-- | :-- |
| `VITE_APP_NAMESPACE` | `apps/web-solid/.env` | 固定 `solid-vben`，与 `ateng-solid-admin-web` 隔离 `localStorage` |
| `ACTIVE_TENANT_STORAGE_KEY` | `apps/web-solid/src/store/tenant.ts` | 键名 `solid-vben-active-tenant-id`，存储当前 `X-Tenant-Id`（默认 `'0'`） |
| `TENANT_ENABLED_STORAGE_KEY` | `apps/web-solid/src/store/auth-session.ts` | 键名 `solid-vben-tenant-enabled`，记录全局多租户运行开关状态 |
| `PASSWORD_REMINDER_DISMISS_PREFIX` | `apps/web-solid/src/store/auth.ts` | 前缀 `solid-vben-pwd-reminder-dismissed:`，按 `userId` 存 `sessionStorage` |

### 5.2 真实认证与跨租户切换调用示例

```ts
// 1. 提取自 apps/web-solid/src/api/auth/index.ts & store/tenant.ts
const captcha = await getCaptcha();
// 响应示例：{ "code": 200, "msg": "ok", "data": { "enabled": true, "tenantEnabled": true, "captchaKey": "cap_key", "imageBase64": "data:image/png;base64,...", "expireSeconds": 120 } }

const session = await loginApi({
  tenantCode: '000000',
  username: 'platform_admin',
  password: 'YOUR_PASSWORD',
  captchaKey: 'cap_key',
  captchaCode: '8K2M',
});
// 响应示例：{ "code": 200, "msg": "ok", "data": { "tokenName": "satoken-admin", "tokenValue": "YOUR_SESSION_TOKEN", "expireIn": 7200, "tenantId": "0", "tenantName": "平台默认租户" } }

// 2. 平台超管切入观察态并支持 100002 自动自愈回退 `'0'`
const tenantStore = useTenantStore();
await tenantStore.switchTenant('10002', router);
```

### 5.3 核心边界与安全防御

1. **三层解耦 Pinia Store**：`useAuthSessionStore` 作为单向依赖底座（持有 `profile`、`tenantEnabled`、`hasAccessibleMenus` 与 `refreshProfile()`），消除 `useAuthStore` 与 `useTenantStore` 循环依赖。
2. **登录防护与 Open Redirect 清洗**：
   - `use-login-auth.ts` 接管 `101004`（区分 `ACCOUNT` / `IP` 维度与秒级倒计时，账号名修改即重置 `ACCOUNT` 锁，单租户关闭时自动同步切回 `'000000'`）与 `101005`。
   - `sanitizeRedirectTarget()` 执行最多两轮 `decodeURIComponent` 并拒绝 `//`、`/\`、反斜杠、控制符、外域协议及 `/auth`、`/login`、`/403`、`/404` 嵌套回跳。
3. **动态路由稳定包装、异常布局隔离与双向图标兼容**：
   - 切租户或登出时通过 `resetDynamicRoutes()` 卸载旧 `Root.children` 并重添静态 `Root` 骨架，杜绝跨租户旧路由残留；`resolveNamedKeepAliveComponent` 基于 `WeakMap` 稳定复用命名包装避免动态路由重建报错；零有效 `M`/`C` 菜单时经 [`fallback-layout.vue`](./apps/web-solid/src/layouts/fallback-layout.vue) 全屏隔离 `/403`（仅留退出登录）。
   - `resolveVbenMenuIcon()` 将无前缀或 `el-icon-*` 名称转成离线 `ep:<kebab-case>`（并配合 `offline-icon-subsets.ts` 离线打包 `lucide`/`mdi`/`ant-design`/`fluent-mdl2` 按需子集消除外网图标请求）；`toCompatibleMenuIcon()` 在菜单编辑保存时未换图标原样回写 `originalIcon`，新选 `ep:*` 自动转 PascalCase，保障 `28001` 与 `28000` 同库双向兼容。

---

## 6. 请求客户端、适配器与共享组件体系

### 6.1 开发代理与 HTTP 适配（`vite.config.ts` & `src/api/`）

- **本地双端网关兼容代理**：[`vite.config.ts`](./apps/web-solid/vite.config.ts) 中 `shouldChangeProxyOrigin()` 识别 `127.0.0.1` / `localhost` / `::1` / `[::1]` 目标保持 `changeOrigin: false`，使浏览器的 `Host: localhost:28001` 与 `Origin: http://localhost:28001` 一致，防止微服务 Cloud Gateway 默认 `globalcors`（预设 `28000`）误判跨域拦截 `POST`/`PUT`/`DELETE` 返回 `403`；同时配置 `timeout: 120_000` / `proxyTimeout: 120_000`。
- **GET 参数与批量删除编码（`src/api/query.ts`）**：`serializeAdminQueryParams()` 剔除 `undefined`/`null` 并按 `sorts[0].property` / 重复键规范展开，完全适配 Spring MVC `@Valid` 查询绑定；`formatBatchPathIds()` 对批量主键去重与 URL 编码。
- **二进制流与 JSON 异常嗅探（`src/api/download.ts` + `request.ts`）**：导出与模板下载统一走 `requestBlobDownload()` 携带 `satoken-admin` 与 `X-Tenant-Id`，通过 `parseContentDispositionFilename()` 解析 RFC 5987 `filename*` 并清洗 `../`；若服务端返回 JSON 异常体则自动解析 `code`/`msg` 抛出 `AdminApiError`。

### 6.2 适配器与 13 个共享业务控件

- **`src/adapter/component/index.ts`**：向 VBen `globalShareState` 统一注册 `antdv-next` 基础表单控件、`RichEditor`（沿用 VBen 上游 `/upload` 占位，个人头像上传直连 `/admin/auth/profile/avatar`）、`CollapsibleParams`、`IconPicker` 以及 5 个平台增强控件（`DeptTreeSelect`、`DictSelect`、`DictRadioGroup`、`EnumSelect`、`MenuIconPicker`）。
- **`src/adapter/vxe-table.ts`**：`useVbenVxeGrid` 封装 `buildPageQuery`（别名 `toPageQuery`）与 `normalizePageResponse`，将 Vxe 分页与排序无缝转为后端 `PageQuery` / `PageResult<T>` 契约。
- **13 个共享业务组件（`src/components/index.ts`）**：

| 分类 | 组件清单 | 职责与核心约束 |
| :-- | :-- | :-- |
| 多租户控制 | `TenantSwitcher`、`TenantObserveBanner` | 顶栏切租户 + 多标签栏下方 36px 琥珀金观察态通栏与一键回 `'0'` |
| 字典与枚举 | `DictTag`、`DictSelect`、`DictRadioGroup`、`EnumSelect` | 对接 `useDict`/`useEnum` 命名空间正交（含大写走静态枚举，纯小写蛇形走动态字典）、并发去重与切租户/改字典代次失效 |
| 部门与权限树 | `DeptTreeSelect`、`MenuIconPicker`、`TreeSelectionToolbar` | 支持 `'0'` 顶级虚节点、部门子树防自环禁用、节点富文本与纯文本 `label` 无障碍解耦（`tree-select-title.ts`）、`ep:*` 离线预览、全选/展开/父子联动切换 |
| Excel 与口令安全 | `ExcelExportButton`、`ExcelImportModal`、`ExcelFeedbackModal`、`PasswordPolicyChecklist` | 受控流导出；限 `.xlsx` / `2MB` / `500` 行 / `120s` 导入 + 失败行列表与 15 分钟 `feedbackToken` 标红工作簿下载；8~20 位强口令实时检核 |

---

## 7. 核心业务能力域与 12 模块契约

### 7.1 列表分页与内存真明文 / 列表脱敏双轨

1. **适配器与查询配置（`src/adapter/vxe-table.ts`）**：默认分页大小为 `DEFAULT_PAGE_SIZE = 20`，多列/单列排序映射为 `sorts[0].property` & `direction`。
2. **真实调用示例（提取自 `src/api/system/user.ts`）**：

```ts
const page = await getUserPageApi({
  current: 1,
  size: 20,
  deptId: '100',
  phone: '13800138000', // 后端 11 位盲索引精确匹配
});
// 列表 VO 中 phone / email 为出界脱敏串（如 "138****8000"）；
// 点击编辑时调用 getUserDetailApi(id) 获取内存真明文回填表单，杜绝掩码脏写。
```

3. **边界防御**：详情加载前严禁以列表脱敏行直接提交保存；个人中心在左侧 [`overview-card.vue`](./apps/web-solid/src/views/_core/profile/overview-card.vue) 提供脱敏切换与明文复制，右侧 [`base-setting.vue`](./apps/web-solid/src/views/_core/profile/base-setting.vue) 始终绑定详情接口返回的真明文。

### 7.2 Excel 原子导入、15 分钟批注下载与流式导出

1. **常量与超时配置（`src/api/system/user.ts` & `excel-import-modal.vue`）**：`USER_IMPORT_TIMEOUT_MS = 120_000`；`ExcelImportModal` 默认限制后缀 `.xlsx`、单文件 `maxBytes = 2 * 1024 * 1024`（`2MB`）、单批 `maxRows = 500`。
2. **真实导入响应模型（`ImportResultVO`）与受控下载**：

```ts
const res = await importUsersApi(file); // 超时自动覆盖为 120_000ms
// 校验失败时服务端全事务回滚并返回明细（任一行失败整批 0 入库）：
// {
//   "totalCount": 3, "successCount": 0, "failCount": 2,
//   "feedbackToken": "32_CHAR_HEX_TOKEN",
//   "errors": [{ "rowNum": 2, "columnName": "手机号码", "rawValue": "123", "errorMessage": "手机号格式不正确" }]
// }
if (res.feedbackToken) {
  const blobRes = await downloadImportFeedbackApi(res.feedbackToken);
  saveBlobDownload(blobRes);
}
```

3. **边界防御**：严禁使用原生无鉴权 `<Upload action="...">` 或 `window.open()` 触发导出/批注下载，所有二进制流统一走 `requestBlobDownload` 携带 `satoken-admin` + `X-Tenant-Id` 并防目录穿越。

### 7.3 12 个系统管理模块 + 工作台 + 个人中心全量矩阵

详尽路由、组件路径、Store 字段与每页边界见 [views-and-routes-spec.md](./docs/specs/views-and-routes-spec.md)：

| 页面 / 模块 | 路由路径 | 控制权限码 | 核心实现特征与安全边界 |
| :-- | :-- | :-- | :-- |
| 工作台 | `/dashboard` | 登录即访 | 四段式工作台：非阻塞改密安全横幅（按 `userId` 会话隔离）、时段问候与三列摘要、动态扁平化快捷功能导航网格（含 `platformOnly` 标识与 0 菜单兜底）、运行态概要与安全规范指引（按 `auth:online:list` 且校验菜单与路由可达性联动在线会话入口，防止观察态误显） |
| 个人中心 | `/profile` | 登录即访 | 显式设置 `fullPathKey: false` 确保参数页签合并共享；左侧概览卡头像直传校验（`<= 2MB`）与手机/邮箱脱敏切换复制；右侧基本资料内存真明文提交；修改密码强口令检核与成功后全端注销 |
| 用户管理 | `/system/user` | `system:user:{create,update,delete,import,export}` | 部门树联动分页、11 位手机号盲索引精确查询（简洁占位提示防截断）、内置 `super_admin` 与本人行保护、Excel 原子导入/批注下载/导出 |
| 角色管理 | `/system/role` | `system:role:{create,update,delete}` | `super_admin` 行保护、菜单叶子节点精确回显、独立 `@DataScope` 弹窗校验 `CUSTOM`（`2`）非空部门树 |
| 菜单管理 | `/system/menu` | `system:menu:{create,update,delete}` | `M`/`C`/`F` 树表、停用父级菜单禁用行内「新增」按钮、无子节点允许类型互转而含子节点按层级锁定、`platformOnly` 继承锁、`toCompatibleMenuIcon` 兼容写回并即时重建侧栏 |
| 部门管理 | `/system/dept` | `system:dept:{create,update,delete}` | 停用父级禁增下级、编辑防子树自环、`leaderUserId` 竞态序号防御、脱敏展示 + 明文详情加载 |
| 岗位管理 | `/system/post` | `system:post:{create,update,delete}` | 编码/名称双检索、状态开关与 `102002` 冲突内联高亮展示 |
| 数据字典 | `/system/dict` | `system:dict:{create,update,delete}` | 类型-数据双栏联动、观察态禁写（单租户/平台可写）、`tagType` 样式实时预览、`isDefault` 冲突引导与同屏缓存刷新 |
| 系统参数 | `/system/config` | `system:config:{create,update,delete}` | `configType === 'Y'` 禁止勾选/删除/改键名、`sys.user.initPassword` 强制联检强口令 |
| 租户管理 | `/system/tenant` | `system:tenant:{create,update,delete}` | 仅多租户开启且平台默认租户 `'0'` 可管理；保护 `'0'` 租户；建租户弹窗展示初始超管账号口令；同步刷新顶栏 `TenantSwitcher` |
| 租户套餐 | `/system/tenant-package` | `system:tenant-package:{create,update,delete}` | 仅多租户开启且平台默认租户 `'0'` 可管理；排除 `platformOnly` 菜单；保存前强制调 `shrink-preview` 二次确认受影响在用租户 |
| 操作日志 | `/system/oper-log` | 随菜单只读控制 | 只读列表、TraceId 复制、720px 只读详情抽屉（2 空格 JSON 美化缩进与 `[EXCLUDED]` 脱敏显示） |
| 登录日志 | `/system/login-log` | 随菜单只读控制 | 只读审计；呈现 `browser`、`os`、`clientIp`、状态标签与提示 `msg` |
| 在线会话 | `/system/online` | `auth:online:kickout` | **强制 `keepAlive: false`**；脱敏 `tokenMask` + `sessionId` 不透明句柄；锁定 `[当前会话]` 禁自踢、达 `2000` 条扫描上限（`MAX_ONLINE_SCAN_LIMIT`）警告提示 |

---

## 8. 扩展点与非功能边界

- **可插拔扩展模块自注册（`apps/web-solid/src/modules/ext-*/`）**：可选扩展模块按独立目录组织并通过 `import.meta.glob` 按后端能力声明自注册，现已对称落地含 `ext-desktop`（`68000~68204` 版本发布与终端治理双页）在内的 21 个前端管理扩展（`ext-workspace` 无管理端页面，完整清单见 [`llms.txt`](./llms.txt)）。
- **新增系统管理业务页面（4 步接入）**：
  1. 在 `apps/web-solid/src/api/system/` 新建域 API 与类型并在 `src/api/index.ts` 桶导出；
  2. 在 `apps/web-solid/src/views/system/<domain>/` 落地页面并按 `<domain>-config.ts` / `<domain>-helper.ts` / `components/` 拆分（保持单 SFC <= 400 行、单 TS <= 500 行）；
  3. 确认组件名与服务端 `SysMenu.component` 路径（`<domain>/index`）及三段式权限标识一致；
  4. 补充对应 `vitest` 用例并跑通全量四合一门禁。
- **非功能底线**：
  - 静态枚举严格 `lowerCamelCase`，动态字典严格 `snake_case`，禁止混用命名空间；
  - 列表页严格保持脱敏展示与内存真明文分离；所有导出/导入必须走 `requestClient`，禁用裸链拼接令牌；
  - 在线会话页面保持非保活状态，禁止启用 `keepAlive` 缓存旧失效时间；
  - 本地开发（`pnpm dev`）默认开启端口 `28001`，可通过 `VITE_PORT` 与 `VITE_PROXY_TARGET` 环境变量按需覆写。

---

## 9. 配置项、脚本与错误码附录

### 9.1 `.env` / `.env.development` 关键环境变量

| 变量名 | 默认值（开发态） | 用途 |
| :-- | :-- | :-- |
| `VITE_APP_TITLE` | `Ateng Solid 管理后台` | 浏览器页签标题与默认应用名 |
| `VITE_APP_NAMESPACE` | `solid-vben` | 持久化前缀（隔离 token/tenant/偏好存储） |
| `VITE_PORT` | `28001` | Vite 开发与预览端口（`ADR-0009`） |
| `VITE_GLOB_API_URL` | `""`（空） | 留空以保持所有请求显式 `/admin/...` 走代理 |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:28100` | 单体 `bootstrap` 或微服务 `gateway` 目标地址 |
| `VITE_NITRO_MOCK` | `false` | 关闭 Mock，直连真实后端 |

### 9.2 常用脚本命令（仓库根目录 `ateng-solid-admin-web-vben/`）

```bash
pnpm install                                  # 安装并构建工作区内部包存根
pnpm dev                                      # 启动 @ateng-solid/web-solid 开发服务器（28001）
pnpm run typecheck                            # 全工作区 TypeScript / vue-tsc 严格检查
pnpm run lint                                 # VBen oxlint + eslint + stylelint + cspell + 循环依赖检查
pnpm exec vitest run --maxWorkers=4           # 运行全量单元测试（37 个应用测试文件）
pnpm run build                                # 执行生产环境 Vite 打包校验
```

### 9.3 核心业务与 HTTP 状态响应契约

| 状态 / 业务码 | 触发场景 | 前端处理机制 |
| :-- | :-- | :-- |
| `200` | 请求成功 | 解包 `data` 正常返回 |
| `401` | 未登录 / Token 失效 / 在线强退 | 防抖冷却触发登出，保留合法 `redirect` 回跳 `/auth/login` |
| `403` | 越权访问或权限不足 | 提示权限受限，无有效菜单时通过 `FallbackLayout` 导向全屏 `/403` 安全页 |
| `40003` | 幂等防重放拦截 | 拦截表单重复点击提交并提醒勿频繁操作 |
| `100002` | `super_admin` 目标工作租户不存在或已被停用 | `useTenantStore` 自动重置 `X-Tenant-Id` 回 `'0'` 并重载路由，不退出平台登录 |
| `101004` | 连续登录失败达到账号或 IP 锁定阈值 | 登录页识别 `ACCOUNT` / `IP` 维度并启动实时倒计时禁用登录按钮 |
| `101005` | 所选租户已被停用 / 不存在 / 已过期 | 登录页内联提示租户不可用原因 |
| `101006` | 个人中心修改密码校验不通过 | 密码设置表单内联展示具体错误 |
| `101007` | 在线会话强退受保护会话（如当前自身会话） | 提示禁止操作并刷新会话列表 |
| `500`/`502`/`503`/`504` | 服务端异常、网关断连或超时 | 友好文案提示，并在存在 `X-Trace-Id` 时附加展示以便追踪操作日志 |
