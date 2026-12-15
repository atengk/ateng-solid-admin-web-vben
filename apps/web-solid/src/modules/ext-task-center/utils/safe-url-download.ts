/**
 * 异步任务中心安全外链校验与浏览器直链下载辅助工具（零外部底座依赖，对称 `[U32]` 契约）。
 * 仅放行 `http:`、`https:`、`blob:` 与合法同源相对路径，拦截 `javascript:`、`data:`、`file:`、协议相对 `//` 及控制字符，
 * 避免大体积导出与纠错工作簿经 JS `Blob` 堆内存中转。
 *
 * @author Ateng
 * @since 2026-12-15
 */

const ALLOWED_PROTOCOLS = new Set(['blob:', 'http:', 'https:']);
const EXPLICIT_SCHEME_PATTERN = /^[a-z][a-z\d+\-.]*:/i;
const ASCII_CONTROL_MAX_CODE = 31;
const ASCII_DEL_CODE = 127;

function hasAsciiControlChars(raw: string): boolean {
  for (let idx = 0; idx < raw.length; idx += 1) {
    const code = raw.codePointAt(idx) ?? 0;
    if (code <= ASCII_CONTROL_MAX_CODE || code === ASCII_DEL_CODE) {
      return true;
    }
  }
  return false;
}

/**
 * 校验下载 URL 是否满足前端安全策略。
 *
 * @param url 待检查的预签名链接、Blob URL 或相对下载路径
 * @returns 合法安全返回 `true`
 */
export function isSafeDownloadUrl(url: string): boolean {
  if (typeof url !== 'string') {
    return false;
  }
  const trimmed = url.trim();
  if (!trimmed || hasAsciiControlChars(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('//') || trimmed.includes('\\')) {
    return false;
  }
  if (EXPLICIT_SCHEME_PATTERN.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase());
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * 清洗建议下载文件名，剔除控制字符、路径分隔符与目录穿越段。
 *
 * @param filename 服务端建议文件名
 * @returns 安全纯文件名（缺失时回退 `'download'`）
 */
export function sanitizeDownloadFilename(filename?: null | string): string {
  if (typeof filename !== 'string') {
    return 'download';
  }
  let cleaned = '';
  for (const ch of filename.trim()) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > ASCII_CONTROL_MAX_CODE && code !== ASCII_DEL_CODE) {
      cleaned += ch;
    }
  }
  const baseName = cleaned.split(/[/\\]/).pop()?.trim() ?? '';
  if (!baseName || baseName === '.' || baseName === '..') {
    return 'download';
  }
  return baseName;
}

/**
 * 安全校验并触发浏览器直链下载；校验不通过时立即抛出异常。
 *
 * @param url 合法下载链接（如 5 分钟预签名直链）
 * @param filename 可选下载保存文件名
 */
export function triggerUrlDownload(
  url: string,
  filename?: null | string,
): void {
  if (!isSafeDownloadUrl(url)) {
    throw new Error('不安全的下载地址，已拦截下载操作');
  }
  if (typeof document === 'undefined') {
    return;
  }
  const safeUrl = url.trim();
  const anchor = document.createElement('a');
  anchor.href = safeUrl;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  if (typeof filename === 'string' && filename.trim()) {
    anchor.download = sanitizeDownloadFilename(filename);
  }
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }
}
