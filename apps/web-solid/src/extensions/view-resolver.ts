import type { ComponentRecordType } from '@vben/types';

/**
 * VBen 动态路由视图扫描与扩展模块组件短路径归一化解析器。
 * 同步扫描核心 `src/views/**` 与扩展 `src/modules/ext-<id>/views/**`，
 * 绕开上游 VBen `^/views` 剥离限制，将扩展页面精确映射为 `/ext/<id>/<page>.vue`（对齐后端 `ext/<id>/<page>/index`）。
 *
 * @author Ateng
 * @since 2026-12-03
 */

type PageModuleLoader = ComponentRecordType[string];

const CORE_VIEW_MODULES: ComponentRecordType = import.meta.glob(
  '../views/**/*.vue',
);
const EXTENSION_VIEW_MODULES: ComponentRecordType = import.meta.glob(
  '../modules/ext-*/views/**/*.vue',
);

const EXTENSION_MODULE_VIEW_PATTERN =
  /^\/modules\/ext-([a-z0-9][a-z0-9-]*)\/views\/(.+)$/i;
const EXTENSION_COMPONENT_PREFIX_PATTERN = /^\/ext\/([^/]+)(\/.*)?$/i;

const extraExtensionViewModules = new Map<string, PageModuleLoader>();

function normalizeSlashes(rawPath: string): string {
  return rawPath.replaceAll('\\', '/');
}

function ensureVueExtension(normalizedPath: string): string {
  return normalizedPath.endsWith('.vue')
    ? normalizedPath
    : `${normalizedPath}.vue`;
}

/**
 * 归一化后端 `sys_menu.component` 与 Vite Glob 视图键名，兼容核心视图与扩展模块视图：
 * - `../views/system/user/index.vue` -> `/system/user/index.vue`
 * - `../modules/ext-<id>/views/<page>/index.vue` -> `/ext/<id>/<page>/index.vue`
 * - `ext/<id>/<page>/index` -> `/ext/<id>/<page>/index.vue`
 *
 * @param rawPath 原始组件路径或 Glob 模块键名
 * @returns 带前导斜杠与 `.vue` 后缀的归一化路径
 */
export function normalizeViewComponentPath(rawPath: string): string {
  const withoutRelativePrefix = normalizeSlashes(rawPath)
    .trim()
    .replace(/^(\.\.?\/)+/, '');
  const withLeadingSlash = withoutRelativePrefix.startsWith('/')
    ? withoutRelativePrefix
    : `/${withoutRelativePrefix}`;

  const extMatched = EXTENSION_MODULE_VIEW_PATTERN.exec(withLeadingSlash);
  if (extMatched?.[1] && extMatched[2]) {
    const extId = extMatched[1].toLowerCase();
    const innerView = extMatched[2].replace(/^\/+/, '');
    return ensureVueExtension(`/ext/${extId}/${innerView}`);
  }

  const normalizedCore = withLeadingSlash.replace(/^\/views(?=\/)/, '');
  const extComponentMatched =
    EXTENSION_COMPONENT_PREFIX_PATTERN.exec(normalizedCore);
  if (extComponentMatched?.[1]) {
    const extId = extComponentMatched[1].toLowerCase();
    const suffix = extComponentMatched[2] ?? '';
    return ensureVueExtension(`/ext/${extId}${suffix}`);
  }

  return ensureVueExtension(normalizedCore);
}

/**
 * 合并核心视图映射表与扩展模块视图映射表，生成可直接传入 `@vben/access` 的归一化 `pageMap`。
 * 核心视图优先级高于扩展视图，防止同键覆写；非 `ext-*` 扩展目录下的无效键将被安全忽略。
 *
 * @param coreModules 核心 `../views/<dir>/<page>.vue` Glob 映射
 * @param extensionModules 扩展 `../modules/ext-<id>/views/<page>.vue` Glob 映射
 * @returns 归一化键名到异步视图加载函数的映射表
 */
export function buildMergedPageMap(
  coreModules: ComponentRecordType,
  extensionModules: ComponentRecordType,
): ComponentRecordType {
  const merged: ComponentRecordType = {};

  for (const [globPath, loader] of Object.entries(coreModules)) {
    if (typeof loader !== 'function') {
      continue;
    }
    const key = normalizeViewComponentPath(globPath);
    merged[key] = loader;
  }

  for (const [globPath, loader] of Object.entries(extensionModules)) {
    if (typeof loader !== 'function') {
      continue;
    }
    const stripped = normalizeSlashes(globPath)
      .trim()
      .replace(/^(\.\.?\/)+/, '');
    const cleanedPath = stripped.startsWith('/') ? stripped : `/${stripped}`;
    if (!EXTENSION_MODULE_VIEW_PATTERN.test(cleanedPath)) {
      continue;
    }
    const key = normalizeViewComponentPath(cleanedPath);
    if (!merged[key]) {
      merged[key] = loader;
    }
  }

  return merged;
}

/**
 * 获取当前运行态完整的视图 `pageMap`（合并编译期扫描核心/扩展视图及测试注入视图）。
 *
 * @returns 归一化 `ComponentRecordType` 映射
 */
export function getRuntimePageMap(): ComponentRecordType {
  return buildMergedPageMap(CORE_VIEW_MODULES, {
    ...EXTENSION_VIEW_MODULES,
    ...Object.fromEntries(extraExtensionViewModules),
  });
}

/**
 * 注册额外的模拟扩展视图模块（仅供离线单元测试验证动态路由解析使用）。
 *
 * @param modules 相对 `src/` 的扩展 Glob 路径与异步组件加载器映射（`../modules/ext-...`）
 */
export function registerExtraViewModules(
  modules: Record<string, PageModuleLoader>,
): void {
  for (const [globPath, loader] of Object.entries(modules)) {
    const normalizedPath = normalizeSlashes(globPath).trim();
    if (normalizedPath.startsWith('../modules/')) {
      extraExtensionViewModules.set(normalizedPath, loader);
    }
  }
}

/**
 * 清理全部单元测试注入的额外扩展视图模块，恢复编译期扫描基线。
 */
export function resetExtraViewModules(): void {
  extraExtensionViewModules.clear();
}
