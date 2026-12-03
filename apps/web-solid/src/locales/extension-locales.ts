import type { LocaleMessages } from '@vben/locales';

/**
 * 扩展模块国际化消息自动扫描、安全深合并与命名空间装配工具。
 * 兼容 `src/modules/ext-<id>/locales/<lang>/<ns>.json`、`langs/<lang>/<ns>.json` 与单文件 `<lang>.json` 约定。
 *
 * @author Ateng
 * @since 2026-12-03
 */

type LoadMessageFn = (lang: string) => Promise<LocaleMessages | undefined>;
type LocaleModuleImporter = () => Promise<unknown>;

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const EXTENSION_LOCALE_PATH_PATTERN =
  /(?:^|\/)modules\/ext-[a-z0-9][a-z0-9-]*\/locales\/(?:langs\/)?([^/]+)(?:\/(.+))?\.json$/i;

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
 * 构建支持扩展模块语言包自动发现与深合并的应用级 `loadMessages`（核心译文优先防劫持）。
 *
 * @param coreSource 核心 `./langs/<lang>/<ns>.json` Glob 映射表或核心加载器函数
 * @param extensionModules 扩展 `../modules/ext-<id>/locales/<lang>/<ns>.json` Glob 映射表
 * @returns 符合 VBen `LocaleSetupOptions.loadMessages` 契约的加载函数
 */
export function createAppMessageLoader(
  coreSource: LoadMessageFn | Record<string, LocaleModuleImporter>,
  extensionModules: Record<string, LocaleModuleImporter>,
): LoadMessageFn {
  const resolveCore =
    typeof coreSource === 'function'
      ? coreSource
      : createCoreMessageLoaderFallback(coreSource);
  const resolveExtension = createExtensionLocaleLoader(extensionModules);

  return async (lang: string): Promise<LocaleMessages | undefined> => {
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
