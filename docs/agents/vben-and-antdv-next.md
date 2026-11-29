# VBen 与 antdv-next 实施守则 (vben-and-antdv-next.md)

本守则规范 `ateng-solid-admin-web-vben` 在 Vue Vben Admin v5 + `antdv-next` + `VxeTable` 体系下的编码与适配边界。

---

## 1. 生态边界与原生能力优先原则

1. **严禁混入 `@atengk/*` 与经典 `ant-design-vue`**：本仓采用纯 VBen v5 原生包（`@vben/request`、`@vben/access`、`@vben/layouts`、`@vben/stores`、`@vben/preferences`、`@vben/common-ui`、`@vben/plugins/vxe-table`）及活跃演进的 `antdv-next`。
2. **保留内部 `@vben/*` 包名**：`packages/*` 与 `internal/*` 维持原有包名不动；业务代码统一收敛于 `apps/web-solid/`，并遵循 ESLint Barrel 规则（应用内统一从 `#/api`、`#/layouts`、`#/locales`、`#/store` 导入）。
3. **VBen 原生组件优先**：列表页优先采用 `useVbenVxeGrid`，表单/检索区优先采用 `useVbenForm`，弹窗与抽屉优先采用 `useVbenModal` / `useVbenDrawer`；保留 VBen 原生偏好设置抽屉与 `vue-i18n`（默认 `zh-CN`）。

---

## 2. 跨端协议与视觉兼容性避坑

- **认证与租户头**：使用裸 `satoken-admin`（禁 `Bearer ` 前缀）与 `X-Tenant-Id`（默认 `"0"`），关闭 `enableRefreshToken: false`，成功码 `200`，下载遇 JSON 自动转译异常。
- **超管全权限通配**：唯一超管角色为 `super_admin`（权限 `*:*:*`），严禁将 `'admin'` 当超管免检；角色指令在 `backend` 模式下同样生效。
- **图标双向兼容**：同时兼容数据库种子无前缀图标名（如 `Setting`、`User`、`OfficeBuilding` ➔ `ep:*`）与标准 Iconify 名称，菜单管理保存时尽量保留存量格式不破坏自研版。
- **实例品牌静态归属**：品牌名称、Logo 与默认主色（`#1d4ed8`）在 `apps/web-solid/src/preferences.ts` 集中覆写，不随切租户变更；存储命名空间固定为 `solid-vben-*`。
