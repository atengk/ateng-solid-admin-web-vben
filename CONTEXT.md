# ateng-solid-admin-web-vben

VBen 生态版 PC 管理后台应用上下文（基于 Vue Vben Admin v5 + `antdv-next` + `vxe-table`），承载与自研版 `ateng-solid-admin-web` 同源的多租户认证登录、动态菜单路由、RBAC 权限管控与系统运营管理交互。

## Language

### 认证与多租户

**管理端会话 (Admin Session)**:
面向后台管理端（`loginType = "admin"`）的独立登录凭据与当前用户信息，通过请求头 `satoken-admin` 传递裸令牌（不附加 `Bearer` 前缀）。
_Avoid_: 普通 Token、前台会话、`Authorization` Bearer 混用

**平台超级管理员 (Super Admin)**:
归属平台默认租户（`tenantId = "0"`）且拥有角色编码 `super_admin` 的全局治理身份，具备跨租户视角切换能力。
_Avoid_: `admin`（作为超管免检角色名）、普通管理员

**多租户模式开关 (Tenant Toggle)**:
由后端登录前置接口与身份摘要接口下发的全局多租户启用状态；关闭时前端隐藏登录页租户编码输入框、顶栏租户切换器及租户/套餐管理菜单，按极简单租户运行。
_Avoid_: 前端硬编码开启多租户界面导致单租户场景冗余交互

**工作租户视角 (Active Tenant)**:
当前前端请求通过 `X-Tenant-Id` 传递的业务租户标识（字符串形式的 64 位雪花 ID，默认 `"0"`）；普通用户固定锁定归属租户，仅平台超管可受控切换。
_Avoid_: 租户数字 ID（`number`）、硬编码租户编码作为主键

**跨租户观察态 (Cross-Tenant Observation Mode)**:
当多租户开关启用、平台租户 `"0"` 的 `super_admin` 切换至非 `"0"` 工作租户视角时所处的受控状态；前端在多页签栏下方固定展示 36px 琥珀金全宽通栏警示条（提供一键切回 `"0"` 出口），并同步隐藏平台专属菜单、重置动态路由与清扫非固定页签；若目标租户失效返回 `100002`，自动回退 `"0"` 而不登出平台会话。
_Avoid_: 跨租户模拟登录、触发 `100002` 后强制清除令牌登出

**租户套餐 (Tenant Package)**:
平台向租户授予的菜单与功能边界集合，限制租户下角色可分配的最大权限范围；编辑缩减菜单前强制执行影响预览（`shrink-preview`）二次确认。
_Avoid_: 权限组、角色模板、无预览直接缩减在用租户菜单

### 路由、菜单与权限

**权限菜单节点 (Menu Node)**:
后端下发并驱动前端侧边栏、动态路由与按钮显隐的树形节点，严格分为目录（`M`）、菜单页（`C`）与按钮权限（`F`）三类；包含是否平台专属（`platformOnly`）与在线会话非保活（`keepAlive: false`）约束。
_Avoid_: 权限项与路由混称、在动态路由中渲染 `F` 节点或保活在线会话页

**三段式权限码 (Permission Code)**:
统一采用 `<域>:<资源>:<动作>`（如 `system:user:create`、`auth:online:kickout`）的小写冒号权限标识，用于 `v-access:code` 与 `hasAccessByCodes` 按钮级控制。
_Avoid_: 同义异名动作后缀（如 `add`/`del`/`edit` 与 `create`/`delete`/`update` 混用）

**零菜单安全隔离 (Zero-Menu Isolation)**:
当已认证账号未分配任何有效目录（`M`）或菜单（`C`）时，路由守卫主动将其导向 `/403` 无权页并隐藏“返回工作台”按钮，仅提供退出登录出口，彻底阻断工作台与登录页之间的重跳死循环。
_Avoid_: 零菜单用户仍放行进入空工作台或不断重定向 `/dashboard`

**双向菜单图标兼容 (Bidirectional Menu Icon Compatibility)**:
在服务端持久化无前缀 Element Plus 图标名（如 `Setting`、`OfficeBuilding`）的前提下，前端离线注册 `ep` Iconify 图标集实现 `Setting ⇄ ep:setting` 双向转换，并在未更换图标编辑保存时无损保留原始图标值，保障 VBen 版与自研版后台同库图标互不破坏。
_Avoid_: 强制重写历史菜单为带前缀名或仅依赖在线 Iconify CDN 拉取基础菜单图标

**扩展插槽注册表 (Extension Slot Registry)**:
仅在登录方式页签（`login-tab`，无多模式扩展时零渲染）、登录页扩展区（`login-extra`）、登录认证挑战（`login-challenge`，仅当后端登录响应触发二阶段挑战时按需懒加载原地接管登录表单区）、顶栏右侧（`header-right`）、个人中心页签（`profile-tab`）与操作审计详情抽屉（`oper-log-detail`，仅当扩展启用且具备对应只读权限、`traceId` 非空时按需静默加载）六处核心壳位按需异步挂载扩展组件的轻量注册边界，显隐受后端已启用扩展能力驱动且严禁核心源码静态导入具体扩展。
_Avoid_: 在公共导出桶静态引入扩展模块，或跨端抽调自研版私有扩展组件

**登录扩展覆盖层 (Login Extension Overlay)**:
由登录页扩展插槽向宿主声明的临时认证上下文覆盖状态（用于承载跨页签提示横幅、目标租户锁定与附加认证参数），使扩展认证流程在不跨扩展耦合的前提下无缝复用账密及全部已启用登录方式。
_Avoid_: 在核心登录视图硬编码特定扩展分支、通过 URL Query 传递一次性绑定票据，或在扩展间互相静态导入表单组件

### 字典与数据展示

**静态枚举字典 (Static Enum)**:
后端不可运营变更的代码强类型状态选项（来源于 `/admin/system/enums`，别名采用 `lowerCamelCase` 如 `commonStatus`/`dataScopeType`），与可后台增删改的 `snake_case` 动态业务字典在命名空间上正交互斥，由统一缓存引擎注入代次隔离并映射展示。
_Avoid_: 将代码强类型枚举重复录入动态字典表

**动态业务字典 (Dynamic Dict)**:
由运营人员在后台维护的键值选项集合（`sys_dict_type` / `sys_dict_data`），通过带并发去重与切租户清空能力的缓存管理，并支持字典类型与数据变动的同屏订阅实时失效刷新。
_Avoid_: 切租户后残留旧租户字典缓存或硬编码下拉选项

**内存真明文与列表脱敏 (In-Memory Plaintext vs List Masking)**:
前端编辑表单与个人中心基本资料始终基于详情接口持有的原始真明文提交以避免掩码污染；列表接口响应经后端 `@FieldSensitive` 动态脱敏展示，11 位手机号查询对接服务端盲索引精确匹配契约。
_Avoid_: 在表单提交态回传带 `*` 掩码手机号或邮箱，或向分页列表全量下发明文联系方式

### 品牌、工作台与 VBen 生态适配

**品牌图形主标 (Brand Mark)**:
代表全工作区统一视觉身份的三阶几何图形标识（`Tri-Layer Precision Stack`），浏览器 Favicon 统一使用无框透明底三阶斜条并随浅/深色浏览器标签自动调色。
_Avoid_: 保留与同工作区不一致的独立蓝底包裹图标、通用字母占位块或单端孤立图标

**品牌组合标 (Brand Lockup)**:
由品牌图形主标与统一展示字标（`Ateng Solid`）构成的横向标准排印组合，用于侧栏顶部与登录区左上角标识；浏览器页面标题保留应用全称（`Ateng Solid 管理后台`）。
_Avoid_: 在侧栏与登录区直接截断展示全称（如 `ateng-solid 管理...`）

**工作台快捷导航 (Dashboard Shortcut)**:
首页工作台按当前账号已授予菜单动态抽取的可用业务叶子入口网格（最多 12 项，排除工作台本身），呈现菜单图标、名称、所属分组与路径，并对仅平台默认租户可见项标记 `平台专属`。
_Avoid_: 写死静态菜单快捷方式或绕过菜单权限裁剪直接暴露入口

**纯 VBen 栈边界 (Pure VBen Stack Boundary)**:
基于精简收敛的 Vue Vben Admin v5（`apps/web-solid`）搭配 `antdv-next` 与 VxeTable 实现完整管理控制台，严禁混入 `@atengk/*` 私有 UI 包与经典 `ant-design-vue` API，与自研版 `ateng-solid-admin-web` 在代码包层面彻底解耦。
_Avoid_: 从自研版抽调或回流私有共享 UI 源码包

**命名空间存储隔离 (Namespaced Storage Isolation)**:
通过独立的构建应用命名空间前缀（`solid-vben`）隔离浏览器持久化键（令牌、工作租户、偏好设置与口令提醒），确保双管理端并行运行于本机同域多端口（`28000` / `28001`）时互不污染会话状态。
_Avoid_: 与自研版共用同一 `localStorage` 键前缀

**受控二进制流与原子导入 (Controlled Binary Transfer & Atomic Import)**: Excel 模板下载、数据导出、整批校验失败批注工作簿下载与大文件导入统一经过受控 HTTP 客户端注入 `satoken-admin` 与 `X-Tenant-Id`（禁用裸 URL 下载），严格实行 120s 超时保护与“任一行失败整批 0 入库”原子反馈闭环。
_Avoid_: 通过 `window.open` 裸链触发导出下载导致丢失认证或跨租户请求头

**实例品牌归属 (Instance Brand)**:
前端界面呈现的品牌标识与名称始终归属当前部署的系统实例本身，不随多租户模式开关或平台超级管理员切换工作租户而变更。
_Avoid_: 租户自定义换标或观察态动态变更主视觉品牌
