import type { LocaleMessages } from '@vben/locales';

/**
 * 扩展模块国际化消息自动扫描、安全深合并、点分展开与动态远端覆写钩子。
 * 兼容 `src/modules/ext-<id>/locales/<lang>/<ns>.json`、`langs/<lang>/<ns>.json` 与单文件 `<lang>.json` 约定。
 *
 * @author Ateng
 * @since 2026-12-03
 */

type LoadMessageFn = (lang: string) => Promise<LocaleMessages | undefined>;
type LocaleModuleImporter = () => Promise<unknown>;

/**
 * 动态远端国际化词条覆写加载器签名（切语时与静态语言包同源合并，优先级高于本地静态 JSON）。
 */
export type DynamicMessageOverlayLoader = (
  lang: string,
) =>
  | LocaleMessages
  | Promise<LocaleMessages | Record<string, unknown> | undefined>
  | Record<string, unknown>
  | undefined;

export interface CreateAppMessageLoaderOptions {
  /** 可选局部动态覆写加载器（优先级高于内置静态 JSON） */
  dynamicOverlayResolver?: DynamicMessageOverlayLoader;
}

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const EXTENSION_LOCALE_PATH_PATTERN =
  /(?:^|\/)modules\/ext-[a-z0-9][a-z0-9-]*\/locales\/(?:langs\/)?([^/]+)(?:\/(.+))?\.json$/i;

const dynamicOverlayLoaders = new Set<DynamicMessageOverlayLoader>();

function normalizeSlashes(rawPath: string): string {
  return rawPath.replaceAll('\\', '/');
}

function isPlainLocaleNamespace(value: unknown): value is LocaleMessages {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  // 排除 vue-i18n 预编译 AST 叶子节点，避免将其当作命名空间合并
  return (
    !('type' in value && value.type === 0 && 'body' in value) &&
    !('t' in value && value.t === 0 && 'b' in value)
  );
}

function sanitizeLocaleObject(source: LocaleMessages): LocaleMessages {
  const cleaned: LocaleMessages = {};
  for (const [key, value] of Object.entries(source)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) {
      continue;
    }
    cleaned[key] = isPlainLocaleNamespace(value)
      ? sanitizeLocaleObject(value)
      : value;
  }
  return cleaned;
}

/**
 * 按语言家族推断第三语种静态基线与组件库回退语种（`zh*` 回退 `zh-CN`，其余回退 `en-US`）。
 *
 * @param lang 目标 BCP-47 语种编码
 * @returns 静态回退语种编码
 */
export function resolveFallbackStaticLocale(lang: string): 'en-US' | 'zh-CN' {
  const normalized = lang.trim().toLowerCase();
  return normalized.startsWith('zh') ? 'zh-CN' : 'en-US';
}

function setNestedDottedValue(
  root: LocaleMessages,
  segments: string[],
  value: unknown,
): void {
  if (
    segments.length === 0 ||
    segments.some(
      (segment) => !segment || UNSAFE_OBJECT_KEYS.has(segment.toLowerCase()),
    )
  ) {
    return;
  }
  let cursor: LocaleMessages = root;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index];
    if (!segment) {
      return;
    }
    const existing = cursor[segment];
    if (!isPlainLocaleNamespace(existing)) {
      cursor[segment] = {};
    }
    cursor = cursor[segment] as LocaleMessages;
  }
  const leafKey = segments.at(-1);
  if (!leafKey || UNSAFE_OBJECT_KEYS.has(leafKey.toLowerCase())) {
    return;
  }
  if (isPlainLocaleNamespace(value)) {
    const expandedChild = expandDottedMessages(value);
    const existingLeaf = cursor[leafKey];
    cursor[leafKey] = isPlainLocaleNamespace(existingLeaf)
      ? mergeLocaleMessages(existingLeaf, expandedChild)
      : expandedChild;
    return;
  }
  cursor[leafKey] = value;
}

/**
 * 将后端下发的扁平点分词条对象（如 `{"ui.login.title": "..."}`）与嵌套对象统一展开并清洗为原型安全树结构。
 *
 * @param raw 原始词条映射表
 * @returns 展开并过滤原型污染键后的安全词条对象
 */
export function expandDottedMessages(
  raw?: null | Record<string, unknown>,
): LocaleMessages {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const expanded: LocaleMessages = {};
  for (const [rawKey, rawValue] of Object.entries(raw)) {
    const key = rawKey.trim();
    if (!key) {
      continue;
    }
    const segments = key.split('.').map((seg) => seg.trim());
    if (
      segments.some(
        (segment) => !segment || UNSAFE_OBJECT_KEYS.has(segment.toLowerCase()),
      )
    ) {
      continue;
    }
    setNestedDottedValue(expanded, segments, rawValue);
  }
  return expanded;
}

/**
 * 注册全局动态远端 UI 词条覆写加载器（供独立多语言扩展在激活时接入），返回注销清理函数。
 *
 * @param loader 动态词条加载函数
 * @returns 注销清理函数
 */
export function registerDynamicMessageOverlay(
  loader: DynamicMessageOverlayLoader,
): () => void {
  dynamicOverlayLoaders.add(loader);
  return () => {
    dynamicOverlayLoaders.delete(loader);
  };
}

/**
 * 清空已注册的全部动态远端 UI 词条覆写加载器（供登出清理或测试隔离调用）。
 */
export function clearDynamicMessageOverlays(): void {
  dynamicOverlayLoaders.clear();
}

/**
 * 原型污染安全的国际化消息深合并工具（`override` 在叶子键冲突时覆盖 `base`）。
 *
 * @param base 基础消息对象
 * @param override 覆盖层消息对象
 * @returns 深合并后的全新消息对象
 */
export function mergeLocaleMessages(
  base: LocaleMessages,
  override: LocaleMessages,
): LocaleMessages {
  const result = sanitizeLocaleObject(base);
  for (const [key, value] of Object.entries(override)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) {
      continue;
    }
    const existing = result[key];
    if (isPlainLocaleNamespace(value)) {
      result[key] = isPlainLocaleNamespace(existing)
        ? mergeLocaleMessages(existing, value)
        : sanitizeLocaleObject(value);
    } else {
      result[key] = value;
    }
  }
  return result;
}

function assignNestedNamespace(
  target: LocaleMessages,
  segments: string[],
  payload: LocaleMessages,
): LocaleMessages {
  if (segments.length === 0) {
    return mergeLocaleMessages(target, payload);
  }
  let nested: LocaleMessages = payload;
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (!segment || UNSAFE_OBJECT_KEYS.has(segment)) {
      return target;
    }
    nested = { [segment]: nested };
  }
  return mergeLocaleMessages(target, nested);
}

function extractModuleDefault(rawModule: unknown): LocaleMessages | null {
  if (!rawModule || typeof rawModule !== 'object' || Array.isArray(rawModule)) {
    return null;
  }
  const candidate =
    'default' in rawModule
      ? (rawModule as { default?: unknown }).default
      : rawModule;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }
  return candidate as LocaleMessages;
}

/**
 * 为扩展模块动态语言包映射构建按语言按需加载器（路径字典序加载，深合并所有扩展命名空间）。
 *
 * @param extensionModules Vite `import.meta.glob` 扫描到的扩展语言 JSON 映射表
 * @returns 按语言标识返回深合并扩展译文的异步加载函数
 */
export function createExtensionLocaleLoader(
  extensionModules: Record<string, LocaleModuleImporter>,
): LoadMessageFn {
  const sortedEntries = Object.entries(extensionModules).toSorted(([a], [b]) =>
    a.localeCompare(b),
  );
  const groupedByLang = new Map<
    string,
    Array<{ importer: LocaleModuleImporter; namespaceSegments: string[] }>
  >();

  for (const [rawPath, importer] of sortedEntries) {
    if (typeof importer !== 'function') {
      continue;
    }
    const normalizedPath = normalizeSlashes(rawPath).trim();
    const matched = EXTENSION_LOCALE_PATH_PATTERN.exec(normalizedPath);
    const lang = matched?.[1]?.trim();
    if (!lang || UNSAFE_OBJECT_KEYS.has(lang)) {
      continue;
    }
    const rawNamespace = matched?.[2]?.trim() ?? '';
    const namespaceSegments = rawNamespace
      ? rawNamespace
          .split('/')
          .map((seg) => seg.trim())
          .filter(Boolean)
      : [];
    if (namespaceSegments.some((seg) => UNSAFE_OBJECT_KEYS.has(seg))) {
      continue;
    }
    const entries = groupedByLang.get(lang) ?? [];
    entries.push({ importer, namespaceSegments });
    groupedByLang.set(lang, entries);
  }

  return async (lang: string): Promise<LocaleMessages | undefined> => {
    const entries = groupedByLang.get(lang);
    if (!entries || entries.length === 0) {
      return undefined;
    }
    const loadedPayloads = await Promise.all(
      entries.map(async (entry) => ({
        namespaceSegments: entry.namespaceSegments,
        payload: extractModuleDefault(await entry.importer()),
      })),
    );

    let merged: LocaleMessages = {};
    for (const item of loadedPayloads) {
      if (!item.payload) {
        continue;
      }
      merged = assignNestedNamespace(
        merged,
        item.namespaceSegments,
        item.payload,
      );
    }
    return merged;
  };
}

/**
 * 构建支持扩展模块语言包自动发现与动态远端 UI 词条覆写的应用级 `loadMessages`。
 * 同键优先级：远端动态 UI 词条 > 核心静态 JSON > 扩展静态 JSON；
 * 第三语种无独立静态包且启用动态覆写时自动按 `zh* -> zh-CN` / 其余 `-> en-US` 加载静态兜底基线防缺词报错。
 *
 * @param coreSource 核心 `./langs/<lang>/<ns>.json` Glob 映射表或核心加载器函数
 * @param extensionModules 扩展 `../modules/ext-<id>/locales/<lang>/<ns>.json` Glob 映射表
 * @param loaderOptions 可选局部动态覆写加载器配置
 * @returns 符合 VBen `LocaleSetupOptions.loadMessages` 契约的加载函数
 */
export function createAppMessageLoader(
  coreSource: LoadMessageFn | Record<string, LocaleModuleImporter>,
  extensionModules: Record<string, LocaleModuleImporter>,
  loaderOptions?: CreateAppMessageLoaderOptions,
): LoadMessageFn {
  const resolveCore =
    typeof coreSource === 'function'
      ? coreSource
      : createCoreMessageLoaderFallback(coreSource);
  const resolveExtension = createExtensionLocaleLoader(extensionModules);

  async function resolveStaticMessages(
    lang: string,
  ): Promise<LocaleMessages | undefined> {
    const [coreMessages, extensionMessages] = await Promise.all([
      resolveCore(lang),
      resolveExtension(lang),
    ]);

    if (!coreMessages && !extensionMessages) {
      return undefined;
    }
    if (!extensionMessages || Object.keys(extensionMessages).length === 0) {
      return coreMessages;
    }
    if (!coreMessages || Object.keys(coreMessages).length === 0) {
      return extensionMessages;
    }
    // 核心应用译文在同键冲突时覆盖扩展译文，避免扩展模块劫持核心系统文本
    return mergeLocaleMessages(extensionMessages, coreMessages);
  }

  async function resolveDynamicOverlays(lang: string): Promise<LocaleMessages> {
    const loaders: DynamicMessageOverlayLoader[] = [
      ...dynamicOverlayLoaders,
      ...(loaderOptions?.dynamicOverlayResolver
        ? [loaderOptions.dynamicOverlayResolver]
        : []),
    ];
    if (loaders.length === 0) {
      return {};
    }
    const payloads = await Promise.all(
      loaders.map(async (loader) => {
        try {
          return await loader(lang);
        } catch {
          return undefined;
        }
      }),
    );
    let merged: LocaleMessages = {};
    for (const payload of payloads) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        continue;
      }
      const expanded = expandDottedMessages(payload);
      if (Object.keys(expanded).length > 0) {
        merged = mergeLocaleMessages(merged, expanded);
      }
    }
    return merged;
  }

  return async (lang: string): Promise<LocaleMessages | undefined> => {
    const hasOverlayLoaders =
      dynamicOverlayLoaders.size > 0 ||
      Boolean(loaderOptions?.dynamicOverlayResolver);

    const [directStatic, dynamicOverlay] = await Promise.all([
      resolveStaticMessages(lang),
      resolveDynamicOverlays(lang),
    ]);

    let staticBase = directStatic;
    const hasDynamicMessages = Object.keys(dynamicOverlay).length > 0;
    if (
      (!staticBase || Object.keys(staticBase).length === 0) &&
      (hasOverlayLoaders || hasDynamicMessages)
    ) {
      const fallbackLocale = resolveFallbackStaticLocale(lang);
      if (fallbackLocale !== lang) {
        staticBase = await resolveStaticMessages(fallbackLocale);
      }
    }

    if (!hasDynamicMessages) {
      return staticBase;
    }
    if (!staticBase || Object.keys(staticBase).length === 0) {
      return dynamicOverlay;
    }
    // 远端动态 UI 词条在切语写入 setLocaleMessage 前覆盖静态基线，避免切语抹除动态词条
    return mergeLocaleMessages(staticBase, dynamicOverlay);
  };
}

function createCoreMessageLoaderFallback(
  coreModules: Record<string, LocaleModuleImporter>,
): LoadMessageFn {
  const corePattern = /(?:^|\/)langs\/([^/]+)\/(.+)\.json$/i;
  const sortedEntries = Object.entries(coreModules).toSorted(([a], [b]) =>
    a.localeCompare(b),
  );
  const grouped = new Map<
    string,
    Array<{ fileKey: string; importer: LocaleModuleImporter }>
  >();

  for (const [rawPath, importer] of sortedEntries) {
    if (typeof importer !== 'function') {
      continue;
    }
    const matched = corePattern.exec(normalizeSlashes(rawPath).trim());
    const lang = matched?.[1]?.trim();
    const fileKey = matched?.[2]?.trim();
    if (!lang || !fileKey) {
      continue;
    }
    const list = grouped.get(lang) ?? [];
    list.push({ fileKey, importer });
    grouped.set(lang, list);
  }

  return async (lang: string): Promise<LocaleMessages | undefined> => {
    const entries = grouped.get(lang);
    if (!entries || entries.length === 0) {
      return undefined;
    }
    const loaded = await Promise.all(
      entries.map(async (item) => [
        item.fileKey,
        extractModuleDefault(await item.importer()) ?? {},
      ]),
    );
    return Object.fromEntries(loaded) as LocaleMessages;
  };
}
