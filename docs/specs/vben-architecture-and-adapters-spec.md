# VBen 生态版管理后台前端架构、适配层与工程规范 (`ateng-solid-admin-web-vben`)

> 本文档依据已落地的源码与单测 1:1 逆向沉淀，定义 `ateng-solid-admin-web-vben`（基于 Vue Vben Admin v5 + `antdv-next` + `vxe-table`）与后端 `/admin/**` 契约对接的技术架构、适配边界、共享组件体系与工程红线。跨仓契约真源见 [contracts.md](../agents/contracts.md)，VBen 栈约束见 [vben-and-antdv-next.md](../agents/vben-and-antdv-next.md)。

---

## 1. 工程定位与工作区目录边界

`ateng-solid-admin-web-vben` 是 `ateng-solid` 生态下独立运行的 VBen 生态版 PC 管理后台（Monorepo 结构，应用收敛于 `apps/web-solid/`），与自研版 `ateng-solid-admin-web` 遵循同一套后端 `/admin/**` 接口、错误码与安全基线，同时彻底解耦前端代码包（零 `@atengk/*` 私有包、零经典 `ant-design-vue`）。

```text
ateng-solid-admin-web-vben/
├── apps/web-solid/                  # 主管理后台应用（Vite 端口 28001）
│   ├── src/
│   │   ├── adapter/                 # VBen Form / VxeTable / antdv-next 组件注册适配层
│   │   ├── api/                     # /admin/** HTTP 客户端、查询编码、下载、错误归一与域 API
│   │   ├── components/              # 业务增强共享控件（字典、部门树、Excel、多租户、登录插画等）
│   │   ├── layouts/                 # VBen AuthPageLayout（Ateng Solid + 浮动插画）/ BasicLayout（观察态横幅、租户切换器、个人中心/修改密码下拉）
│   │   ├── locales/                 # vue-i18n 多语言扩展（zh-CN / en-US，含登录页独立品牌文案覆盖）
│   │   ├── router/                  # 静态路由、动态路由递归转换、导航守卫、redirect 清洗与重置
│   │   ├── store/                   # Pinia 认证会话底座、认证 Store 与多租户观察态 Store
│   │   ├── utils/                   # 双向图标、字典与枚举缓存、脱敏、强口令策略、防环树工具
│   │   └── views/                   # _core（登录/个人中心/403/404/占位）、四段式工作台与 12 个 system 业务域页面
│   ├── .env / .env.development      # VITE_APP_TITLE=Ateng Solid 管理后台 · VITE_APP_NAMESPACE=solid-vben · VITE_PORT=28001
│   ├── package.json                 # 应用依赖真源（通过 catalog: / workspace:* 继承根工作区）
│   └── vite.config.ts               # 本地 /admin 代理、同源 Host 保护与 120s 长请求超时
├── packages/                        # 保留精简的 VBen v5 核心底座包（@vben/*、@vben-core/*）
├── internal/                        # VBen lint / tsconfig / vite-config 内部工具包
├── vitest.config.ts                 # happy-dom + antdv-next 单元测试配置
└── docs/                            # 子仓 AGENT 规范副本、ADR 与本目录 Specs
```

### 工程硬红线

1. **包管理与导入路径**：应用内业务导入统一使用 `#/*` 桶出口（如 `#/api`、`#/store`、`#/components`、`#/utils`、`#/adapter/vxe-table`），禁止跨目录深层路径耦合。
2. **UI 栈纯粹性**：统一导入 `'antdv-next'`（严禁 `'ant-design-vue'` 或 `@atengk/*`），弹窗、抽屉与表格表单优先通过 VBen 原生能力或 `src/adapter/` 适配使用；`RichEditor`（富文本上传）、`IconPicker`（离线图标选择）等统一经 `initComponentAdapter` 注入 `globalShareState`。
3. **开发代理同源契约（[`apps/web-solid/vite.config.ts`](../../apps/web-solid/vite.config.ts)）**：
   - `VITE_PORT` 默认 `28_001`，`/admin` 代理目标默认 `http://127.0.0.1:28100`（透明适配单体与微服务网关），显式配置 `timeout: 120_000` 与 `proxyTimeout: 120_000` 以支撑用户批量 Excel 导入/导出耗时。
   - `shouldChangeProxyOrigin(target)` 针对 `127.0.0.1`、`localhost`、`::1`、`[::1]` 本机地址保持 `changeOrigin: false`（透传浏览器原始 `Host` 头 `localhost:28001`），确保与浏览器的 `Origin: http://localhost:28001` 一致，防止微服务 Spring Cloud Gateway 默认 `globalcors` 拦截 `28001` 发起的 `POST`/`PUT`/`DELETE` 请求返回 `403`；仅当指向远端域名时开启 `changeOrigin: true`。

---

## 2. 应用启动装配与四段式 HTTP 请求链

### 2.1 应用启动时序（[`apps/web-solid/src/bootstrap.ts`](../../apps/web-solid/src/bootstrap.ts)）

1. 调用 `registerSolidIcons()` 将 `@iconify/json` 中的离线 Element Plus（`ep`）图标集幂等注册到 `@iconify/vue`。
2. 依次初始化 `initComponentAdapter()`、`initSetupVbenForm()`、`initVbenVxeTable()` 完成全局表单组件映射、主题按钮兼容与 VxeTable 分页/排序代理绑定。
3. 创建 Vue 应用并注册 `v-loading` / `v-spinning`、`setupI18n(app)`、Pinia `initStores(app, { namespace })` 与 `@vben/access` 权限指令 `v-access:code`。
4. 挂载路由并注册 `registerAuthNavigation(router, resetRoutes)` 与 `registerTenantRouteController({ reloadAccessRoutes, resetDynamicRoutes })`。
5. 通过 `registerRequestHandlers(...)` 向 `/admin/**` 请求客户端注入统一会话令牌、当前工作租户、区域语言、服务端错误提示、401 回跳与 `100002` 无登出切租户回退回调。

### 2.2 统一 HTTP 请求与拦截协议（`src/api/request.ts`、`src/api/error.ts`、`src/api/query.ts`）

- **请求头注入**：自动附加 `satoken-admin: <token>`（裸令牌，无 `Bearer ` 前缀；匿名接口可通过 `skipAuthHeader: true` 跳过）、`X-Tenant-Id: <activeTenantId>` 与 `Accept-Language`。
- **GET 参数绑定规范（`serializeAdminQueryParams`）**：自动剔除 `undefined` / `null`；对象数组（如后端分页排序 `sorts`）序列化为 `sorts[0].property=...&sorts[0].direction=...`；标量数组展开为同名重复键，匹配 Spring MVC `@Valid` 参数绑定契约。
- **批量路径防重编码（`formatBatchPathIds`）**：统一清洗、去重并 `encodeURIComponent` 处理以逗号拼接的批量主键。
- **四段式异常与状态响应映射**：

| 触发条件 | 规范化类型与核心常量 | 前端运行时行为 |
| :-- | :-- | :-- |
| 业务 `code === 200`（`SUCCESS_CODE`） | 直接解包 `data` | 无异常抛出 |
| HTTP `401`（`HTTP_STATUS_UNAUTHORIZED`） | 会话失效冷却防抖 | 触发 `onUnauthorized`，弹出提示并将合规 `redirect` 回跳 `/auth/login` |
| 业务 `code === 100002`（`BIZ_INVALID_TENANT_SWITCH`） | `isInvalidTenantSwitchError()` | 触发 `onInvalidTenantSwitch`，在守卫非阻塞期自动切回平台默认租户 `'0'` 并重载权限路由，**不退出登录** |
| 业务 `code === 101004`（`BIZ_LOGIN_LOCKED`） | `isLoginLockedError()` + `extractLoginLockDetail()` | 由登录页内联接管，识别 `ACCOUNT` / `IP` 维度并启动实时倒计时禁用提交 |
| 业务 `code === 101005`（`BIZ_TENANT_UNAVAILABLE`） | 常量 `BIZ_TENANT_UNAVAILABLE` | 登录表单顶部内联展示租户被禁用/不存在/过期提示 |
| 业务 `code === 40003`（`BIZ_IDEMPOTENT_DUPLICATE`） | 常量 `BIZ_IDEMPOTENT_DUPLICATE` | 拦截重复提交并提示用户勿频繁操作 |
| HTTP `500`/`502`/`503`/`504` 与网络超时 | `isServerErrorCode()` / `resolveFriendlyServerErrorMessage()` | 若响应头携带 `X-Trace-Id`，错误提示自动追加 `（TraceId: ...）` 便于审计检索 |
| 二进制响应体返回 JSON 错误 | 请求拦截器 `Blob` JSON 嗅探 | 导入/导出失败时先按 JSON 解包 `code`/`msg`，触发统一业务异常分支 |

### 2.3 受控二进制下载契约（`src/api/download.ts`）

- 所有导出/模板/批注工作簿下载均经过 `requestBlobDownload(method, url, fallbackFilename, options)` 走受控 `requestClient`（携带 `satoken-admin` 与 `X-Tenant-Id`，使用 `responseReturn: 'raw'`、`responseType: 'blob'`）。
- `parseContentDispositionFilename(headerValue)` 优先解码 RFC 5987 `filename*=UTF-8''...` 并将路径分隔符与 `.`/`..` 剥离，防路径穿越；`saveBlobDownload()` 调用 `@vben/utils` 的 `downloadFileFromBlob` 完成浏览器落盘。

---

## 3. VBen 表单与 VxeTable 适配器契约（`src/adapter/`）

### 3.1 `adapter/component/index.ts` 全局组件注册表

| 注册键 | 底层实现 | 核心职责与定制行为 |
| :-- | :-- | :-- |
| `DefaultButton` / `PrimaryButton` | `createThemeAwareButton` + antdv `Button` | 统一 VBen 表单操作区主题按钮样式与事件透传 |
| `DeptTreeSelect` | `#/components/dept-tree-select.vue` | 树形部门选择，支持 `'0'` 顶级节点、防自环排除、停用部门保留旧上级 |
| `DictSelect` / `DictRadioGroup` | `#/components/dict-select.vue` / `dict-radio-group.vue` | 同源消费 `snake_case` 动态字典或 `lowerCamelCase` 静态枚举，支持 `'number'` / `'string'` 归一化 |
| `EnumSelect` | `#/components/enum-select.vue` | 专用于静态枚举下拉选择 |
| `MenuIconPicker` | `#/components/menu-icon-picker.vue` | 双向兼容 Element Plus 无前缀名与 Iconify `prefix:name` 的图标选择器 |
| `RichEditor` | `VbenTiptap` | 对接 `#/api/core/upload` 的 `upload_file`（当前保留 VBen 上游 `/upload` 占位实现，未接入 `/admin/**` 专属端点；头像上传独立走 `POST /admin/auth/profile/avatar`） |
| `Upload` / `IconPicker` / `CollapsibleParams` | antdv `Upload`（带预览）/ `Vben` 底座组件 | 通用表单上传、图标与可折叠参数区 |

### 3.2 `adapter/vxe-table.ts` 表格代理契约

- `useVbenVxeGrid` 在标准 `VbenVxeGrid` 之上强制封装 `buildPageQuery(params, formValues)`（别名 `toPageQuery`）与 `normalizePageResponse(page)`：
  - 将 Vxe `page.currentPage` / `page.pageSize` 转为 `{ current, size }`，将 Vxe 多列或单列 `sorts` 转为 `{ property, direction: 'ASC' \| 'DESC' }[]`。
  - 默认统一分页栏配置与紧凑样式，支持跨分页勾选与自适应高度。

---

## 4. 共享工具与 13 个业务增强组件（`src/utils/` & `src/components/`）

### 4.1 共享工具库导出矩阵

| 模块 | 核心导出符号 | 解决的核心工程问题 |
| :-- | :-- | :-- |
| `src/utils/icon.ts` | `registerSolidIcons`、`resolveVbenMenuIcon`、`toCompatibleMenuIcon`、`isKnownEpIcon`、`SEED_ELEMENT_PLUS_ICONS`、`EP_ICON_NAMES` | 离线注入全量 `ep` 图标集；`resolveVbenMenuIcon` 将种子与自研版无前缀名（如 `OfficeBuilding`）转为 `ep:office-building`；`toCompatibleMenuIcon` 在菜单编辑保存时保持未改图标原值或将 `ep:` 转回 PascalCase 写回库，保证双管理端双向图标 100% 兼容 |
| `src/utils/dict.ts` & `use-dict.ts` | `useDict`、`useEnum`、`loadDictOptions`、`getEnumOptions`、`subscribeDictInvalidation`、`clearDictCache` | 命名空间正交（含大写字母走枚举端点 `/admin/system/enums`，纯小写蛇形走 `/admin/system/dict/data/type/{type}`），并发 in-flight 去重、全局与单键代次（Epoch）防过期污染，支持切租户全量清缓存及同屏订阅实时失效刷新 |
| `src/utils/mask.ts` | `maskPhone`、`maskEmail`、`formatMaskedPhone`、`formatMaskedEmail` | 对接后端 `@FieldSensitive`，表格与概览卡默认展示脱敏串，防止表单二次提交将 `*` 号覆盖回数据库 |
| `src/utils/password.ts` | `evaluatePasswordPolicy`、`PASSWORD_MIN_LENGTH`（8）、`PASSWORD_MAX_LENGTH`（20）、`PASSWORD_MIN_CATEGORIES`（3） | 与后端 `PasswordPolicyValidator` 保持 1:1 规则：拒绝自动 `trim`，精确拦截 ASCII 空白与 C1 控制符并统计大/小写字母、数字、特殊字符命中数 |
| `src/utils/tree.ts` | `ROOT_DEPT_ID`（`'0'`）、`collectTreeNodeIds`、`treeContainsNodeId`、`collectTreeAncestorIds` 等 | 为角色菜单树、套餐菜单树、自定数据权限部门树及部门防自环选择器提供统一纯函数计算与半选父链补全 |

### 4.2 13 个共享业务组件（`src/components/index.ts`）

| 组件 | 关键 Props 与职责边界 |
| :-- | :-- |
| `TenantSwitcher` & `TenantObserveBanner` | 顶栏展示当前工作租户与切租户下拉检索；进入非 `'0'` 观察态时在多标签栏下方固定渲染 36px 琥珀金全宽通栏与一键切回 `'0'` 按钮 |
| `DictTag` / `DictSelect` / `DictRadioGroup` / `EnumSelect` | 依据字典 `tagType` / `extra.tagType` 自动映射 `antdv-next` Tag 语义色并支持同屏字典变更热刷新 |
| `DeptTreeSelect` | 支持 `includeRoot` 挂载 `'0'` 顶级节点、`excludeDeptId` 递归禁用自身及所有子孙、`currentParentId` 保留已停用原上级 |
| `MenuIconPicker` | 支持 `originalIcon` 感知：预览全量 `ep` 与自定义 Iconify 图标，不误修改存量无前缀名称 |
| `PasswordPolicyChecklist` | 实时可视化渲染长度（8~20）、禁空白字符、至少 3 类字符满足状态 |
| `ExcelExportButton` | 下拉切换“导出当前全部”与“导出已选行”，受控调用 `exportAction` 与 `saveBlobDownload` |
| `ExcelImportModal` & `ExcelFeedbackModal` | 约束仅 `.xlsx`、单文件不超过 `2MB`（默认）、单批不超过 `500` 行（默认），绑定 `120_000ms` 超时；失败时自动弹窗展示行/列/原值/原因表格及 15 分钟有效 `feedbackToken` 标红批注工作簿下载 |
| `TreeSelectionToolbar` | 提供“展开全部/折叠全部”、“全选/全不选”及受控“父子联动（`checkStrictly`）”工具栏 |

---

## 5. 测试验证体系与门禁基准

- 测试技术栈：根目录 `vitest.config.ts` 采用 `happy-dom` 环境并配置 `@` / `#` 别名与 `antdv-next` 内联变换。
- 应用内按域共覆盖 **32 个单元测试文件**（30 个 `*.spec.ts` 业务/API/路由/组件测试与 2 个 `*.test.ts` 适配器测试，分布于 `api/__tests__`、`adapter/`、`components/__tests__`、`router/__tests__`、`store/__tests__`、`utils/__tests__`、`views/dashboard/__tests__`、`views/_core/{authentication,profile}/__tests__` 与 `views/system/*/__tests__`）；连同工作区底座包测试全量通过 `136` 个测试文件 / `924` 条用例。
- 合规验证必须通过四合一全量门禁：
  1. `pnpm run typecheck`（`turbo run typecheck` 全 workspace Vue-TSC 严格校验）
  2. `pnpm run lint`（`vsh lint` 含 `oxlint`、`eslint`、`stylelint`、`cspell`、循环依赖与格式化检查）
  3. `pnpm exec vitest run --maxWorkers=4`
  4. `pnpm run build`（以生产构建产物通过打包校验为最终准绳）
