# VBen 生态版管理后台路由、视图、权限与 Store 契约规格 (`ateng-solid-admin-web-vben`)

> 本文档依据已落地的源码与自动化单测 1:1 逆向沉淀，涵盖全部静态核心路由、12 个业务菜单路由映射规则、全部权限编码、Pinia 三层状态机、切租户与 `100002` 自愈时序，以及关键页面交互边界。

---

## 1. 静态路由、动态路由转换与守卫边界

### 1.1 静态核心路由（[`apps/web-solid/src/router/routes/core.ts`](../../apps/web-solid/src/router/routes/core.ts)）

| 路由名（`name`） | 路径（`path`） | 组件 / 重定向 | 元数据与行为说明 |
| :-- | :-- | :-- | :-- |
| `Root` | `/` | `BasicLayout` ➔ 默认首页 `/dashboard` | 隐藏面包屑，动态路由作为其嵌套子路由挂载 |
| `Dashboard` | `/dashboard` | `#/views/dashboard/index.vue` | `affixTab: true`、`keepAlive: true`、`order: -1`；四段式布局（非阻塞改密引导、时段问候与三列工作摘要、动态扁平化快捷功能导航网格含 `platformOnly` 标识及 `0` 菜单受限兜底、运行态概要与 `auth:online:list` 联动在线会话入口） |
| `Profile` | `/profile` | `#/views/_core/profile/index.vue` | `hideInMenu: true`、`keepAlive: true`，支持 `?tab=password` 直达改密页签（与顶栏右上角 `UserDropdown`「修改密码」入口及工作台横幅联动） |
| `Forbidden` | `/403` | `#/views/_core/fallback/forbidden.vue` | 零菜单账号隔离落地页；`hasAccessibleMenus === false` 时隐藏“返回工作台”按钮，仅保留退出登录 |
| `Login` | `/auth/login` | `#/views/_core/authentication/login.vue`（嵌套于 `AuthPageLayout`） | `ignoreAccess: true`、`hideInTab: true`；Brand Lockup 统一展示 `Ateng Solid`，左侧展示定制主副标语与浮动插画 `LoginSloganIllustration` |
| `LoginAlias` | `/login` | 重定向至 `/auth/login` | 兼容自研版 URL 习惯与书签直达 |
| `FallbackNotFound` | `/:path(.*)*` | `#/views/_core/fallback/not-found.vue` | 全局兜底 404 |

### 1.2 动态菜单转换与安全守卫（`src/router/access.ts`、`guard.ts`、`redirect.ts`、`reset.ts`）

- **12 项系统管理业务视图组件注册表（`pageModules` 匹配）**：
  - `system/user/index` ➔ `/system/user`（用户管理，`keepAlive: true`）
  - `system/role/index` ➔ `/system/role`（角色管理，`keepAlive: true`）
  - `system/menu/index` ➔ `/system/menu`（菜单管理，`keepAlive: true`）
  - `system/dept/index` ➔ `/system/dept`（部门管理，`keepAlive: true`）
  - `system/post/index` ➔ `/system/post`（岗位管理，`keepAlive: true`）
  - `system/dict/index` ➔ `/system/dict`（数据字典，`keepAlive: true`）
  - `system/config/index` ➔ `/system/config`（系统参数，`keepAlive: true`）
  - `system/tenant/index` ➔ `/system/tenant`（租户管理，`keepAlive: true`）
  - `system/tenant-package/index` ➔ `/system/tenant-package`（租户套餐，`keepAlive: true`）
  - `system/oper-log/index` ➔ `/system/oper-log`（操作日志，强制审计实效）
  - `system/login-log/index` ➔ `/system/login-log`（登录日志，强制审计实效）
  - `system/online/index` ➔ `/system/online`（在线会话，**强制非保活 `keepAlive: false`**，每次切页强制拉取实时活跃会话与最新倒计时）
- **转换与兜底规则**：
  - 严格过滤 `menuType === 'F'` 按钮节点（仅写入权限码集合，不生成路由）。
  - 目录（`menuType === 'M'`）：一级目录（`depth === 0`）挂载 `BasicLayout`，深层目录组件留空 `''`；无有效子路由的非外链目录跳过挂载，合法时自动计算首条可访问子路由作为 `redirect`；外链（`isExternal === 1`）按 `iframeSrc` / `link` 协议转换；`visible === 1` 映射 `meta.hideInMenu: true`；未知 `component` 路径安全回退 `/_core/fallback/coming-soon`，不抛 Vue Router 崩溃。
  - **零菜单防死循环机制**：`hasAccessibleBusinessMenus(menus)` 判定不存在任何有效 `M`/`C` 路由时，将 `authSession.hasAccessibleMenus` 置 `false` 并重定向 `/403`，阻断 `/dashboard` ⇄ `/auth/login` 循环。
  - **Open Redirect 清洗（`sanitizeRedirectTarget`）**：支持双层安全解码并拦截 `//`、`/\`、反斜杠、控制字符及协议注入，且拒绝回跳 `/auth`、`/login`、`/403`、`/404`。

---

## 2. Store 状态职责与切租户 / `100002` 自愈时序

```mermaid
flowchart LR
    authStore["useAuthStore (登录 / 登出 / 改密后会话清理)"] -->|"单向依赖"| authSession["useAuthSessionStore (身份摘要 / tenantEnabled / 菜单可用性)"]
    tenantStore["useTenantStore (activeTenantId / 租户列表 / 观察态控制)"] -->|"单向依赖"| authSession
    authStore -->|"登出/切账号重置"| tenantStore
```

### 2.1 状态存储前缀与持久边界

- 应用命名空间：`VITE_APP_NAMESPACE=solid-vben`，与自研版 `ateng-solid-admin-web` 完全隔离。
- 工作租户主键持久化：`ACTIVE_TENANT_STORAGE_KEY = 'solid-vben-active-tenant-id'`（本地 `localStorage`）。
- 多租户开关持久化：`TENANT_ENABLED_STORAGE_KEY = 'solid-vben-tenant-enabled'`（本地 `localStorage`，由 `GET /admin/auth/captcha` 或 `/admin/auth/info` 最新返回值覆盖刷新）。
- 默认初始口令提醒闭环标记：`PASSWORD_REMINDER_DISMISS_PREFIX`（`sessionStorage` 维度，按 `userId` 隔离并在单次会话有效）。

### 2.2 `super_admin` 跨租户观察态与 `100002` 自动回退时序

```mermaid
sequenceDiagram
    participant Admin as "平台超管 (super_admin)"
    participant TenantStore as "useTenantStore"
    participant Router as "access.ts & resetDynamicRoutes"
    participant API as "后端 /admin/**"

    Admin->>TenantStore: 通过 TenantSwitcher 选择目标租户 T1 (!= 0)
    TenantStore->>TenantStore: 清空字典与枚举缓存 clearDictCache() 并写入 X-Tenant-Id = T1
    TenantStore->>Router: 调用 resetDynamicRoutes + reloadAccessRoutes
    Router->>API: 携带 X-Tenant-Id=T1 拉取 /admin/auth/info 与 /admin/auth/routes
    API-->>Router: 剔除 platformOnly 菜单，仅返回 T1 套餐允许菜单
    Router-->>Admin: 展示 36px 琥珀金 TenantObserveBanner，若当前在平台专属页则跳回 /dashboard
    Note over Admin,API: 若 T1 被另一管理员停用或删除
    Router->>API: 任意请求 / 刷新路由命中业务码 100002
    API-->>TenantStore: 触发 handleHttpInvalidTenantSwitch / 守卫恢复
    TenantStore->>TenantStore: 恢复 X-Tenant-Id = '0'，清空字典缓存
    TenantStore->>Router: 重新加载平台视角路由并保留 super_admin 当前登录令牌
```

---

## 3. 全量权限编码清单与业务视图契约

### 3.1 1:1 权限编码注册表（源自 `apps/web-solid/src/views/` 真实绑定）

| 模块 | 权限标识（`v-access:code` / `hasAccessByCodes`） | 高敏感防护约束 |
| :-- | :-- | :-- |
| 用户管理 (`/system/user`) | `system:user:create`、`system:user:update`、`system:user:delete`、`system:user:import`、`system:user:export` | 左侧部门树+右侧表格双栏联动；保护 `super_admin` 与当前登录人行不可删除/停用；编辑态本人角色锁；11 位手机号盲索引精确查询 |
| 角色管理 (`/system/role`) | `system:role:create`、`system:role:update`、`system:role:delete` | 内置 `super_admin` 禁用删改与数据权限；拦截保留 `roleKey`；菜单树叶子节点回显（不连带半选目录）；独立 `@DataScope` 弹窗强制 `CUSTOM`（`2`）须选至少一个部门并同步 `deptCheckStrictly` |
| 菜单管理 (`/system/menu`) | `system:menu:create`、`system:menu:update`、`system:menu:delete` | 全量 `M`/`C`/`F` 树呈现与仅查 `M`/`C` 交互提示；无子节点时允许 `M`/`C`/`F` 互转，存在直接 `M`/`C` 子节点锁为 `'M'`、存在 `'F'` 子节点锁为 `'C'`；`platformOnly` 继承锁定；保存时经 `toCompatibleMenuIcon` 双向兼容写回并在变更后调用 `reloadAccessRoutes()` 即时重建侧栏 |
| 部门管理 (`/system/dept`) | `system:dept:create`、`system:dept:update`、`system:dept:delete` | 编辑态部门树自动禁用自身及全量子孙防自环；`leaderUserId` 异步检索携带请求序号防竞态；负责人/手机/邮箱列表脱敏 + 详情真明文 |
| 岗位管理 (`/system/post`) | `system:post:create`、`system:post:update`、`system:post:delete` | 标准双卡 CRUD、`102002` 冲突内联高亮展示、批量删除与状态切换 |
| 数据字典 (`/system/dict`) | `system:dict:create`、`system:dict:update`、`system:dict:delete` | 左右双栏类型-数据联动；观察态（`isObserving`）整体禁止写操作仅单租户/平台视角放行；编辑字典项锁定 `dictType`、实时预览 `tagType`、唯一 `isDefault` 提示与同屏缓存精准失效 |
| 系统参数 (`/system/config`) | `system:config:create`、`system:config:update`、`system:config:delete` | 系统内置 `configType === 'Y'` 禁用复选、删除与改键名；针对 `sys.user.initPassword` 强制联检强口令策略；新增默认 `'N'` |
| 租户管理 (`/system/tenant`) | `system:tenant:create`、`system:tenant:update`、`system:tenant:delete` | 仅多租户开启且平台默认租户 `'0'` 允许管理操作；锁定平台租户 `'0'` 不可停用/删除（编辑仅限名称与备注）；创建成功后弹出初始管理员凭据（含一键复制与仅一次提示）；状态开关或删除成功同步刷新顶栏 `TenantSwitcher` |
| 租户套餐 (`/system/tenant-package`) | `system:tenant-package:create`、`system:tenant-package:update`、`system:tenant-package:delete` | 仅多租户开启且平台默认租户 `'0'` 允许管理操作；编辑菜单时过滤 `platformOnly`；保存前强制调用 `POST /admin/system/tenant-package/shrink-preview`，受影响租户非空时弹窗二次确认 |
| 操作日志 (`/system/oper-log`) | 随路由读权限控制（无写权限） | 严格只读（禁止增删改入口）；支持 TraceId 一键复制与 720px 只读详情抽屉，合法 JSON 自动执行 2 空格美化缩进与 `[EXCLUDED]` 脱敏报文折叠/复制 |
| 登录日志 (`/system/login-log`) | 随路由读权限控制（无写权限） | 严格只读；列表拆列呈现 `browser`、`os`、`clientIp`、状态标签、`msg` 与 `TraceId` 复制 |
| 在线会话 (`/system/online`) | `auth:online:kickout` | `keepAlive: false`；仅呈现脱敏 `tokenMask` 并以 `sessionId` 不透明签名句柄发起强退；锁定 `[当前会话]` 禁止自踢；达 `2000` 条扫描上限（`MAX_ONLINE_SCAN_LIMIT`）显示警告提示；支持 `101007` 提示 |
| 个人中心 (`/profile`) | 已认证用户全员可用（无需额外权限码） | 左侧概览卡提供头像上传（后缀与 `<=2MB` 校验）及手机/邮箱脱敏展示切换与明文复制；右侧**基本资料**直绑并提交内存真明文；**修改密码**校验强口令清单（8~20 位/无空白/3 类）与 `101006` 内联提示，成功后强制注销并跳转 `/auth/login` |
