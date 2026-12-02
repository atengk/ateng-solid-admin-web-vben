import type { AxiosResponse } from '@vben/request';

import type { AdminRequestConfig } from './request';

import { downloadFileFromBlob } from '@vben/utils';

import { getHeaderValue, requestClient } from './request';

/**
 * 二进制流下载响应解析、`Content-Disposition` 安全文件名提取与浏览器文件落盘工具。
 *
 * @author Ateng
 * @since 2026-11-30
 */

/** 二进制文件下载响应封装结构 */
export interface BlobDownloadResult {
  /** 下载得到的二进制 Blob 主体 */
  blob: Blob;
  /** 经响应头解析并脱敏后的建议文件名 */
  filename: string;
}

const RFC5987_FILENAME_PATTERN =
  /filename\*\s*=\s*(?:utf-8''|UTF-8'')([^;\r\n]+)/i;
const QUOTED_FILENAME_PATTERN = /filename\s*=\s*"([^"\r\n]+)"/i;
const BARE_FILENAME_PATTERN = /filename\s*=\s*([^;\r\n]+)/i;

function sanitizeDownloadFilename(raw: string): string | undefined {
  const withoutQuotes = raw.trim().replaceAll(/^["']|["']$/g, '');
  const baseName = withoutQuotes.split(/[/\\]/).pop()?.trim() ?? '';
  if (!baseName || baseName === '.' || baseName === '..') {
    return undefined;
  }
  return baseName;
}

/**
 * 从 `Content-Disposition` 响应头安全提取下载文件名，优先解析 RFC 5987 `filename*` 编码并剔除路径穿越字符。
 *
 * @param headerValue 响应头原始字符串值
 * @returns 安全可用的纯文件名；无法识别时返回 `undefined`
 */
export function parseContentDispositionFilename(
  headerValue?: unknown,
): string | undefined {
  if (typeof headerValue !== 'string' || !headerValue.trim()) {
    return undefined;
  }

  const rfc5987Match = RFC5987_FILENAME_PATTERN.exec(headerValue);
  if (rfc5987Match?.[1]) {
    const rawEncoded = rfc5987Match[1].trim();
    try {
      const decoded = decodeURIComponent(rawEncoded);
      const sanitized = sanitizeDownloadFilename(decoded);
      if (sanitized) {
        return sanitized;
      }
    } catch {
      const sanitized = sanitizeDownloadFilename(rawEncoded);
      if (sanitized) {
        return sanitized;
      }
    }
  }

  const quotedMatch = QUOTED_FILENAME_PATTERN.exec(headerValue);
  if (quotedMatch?.[1]) {
    return sanitizeDownloadFilename(quotedMatch[1]);
  }

  const bareMatch = BARE_FILENAME_PATTERN.exec(headerValue);
  if (bareMatch?.[1]) {
    return sanitizeDownloadFilename(bareMatch[1]);
  }

  return undefined;
}

/**
 * 将 `responseReturn: 'raw'` 的 Axios 响应或直接返回的 `Blob` 统一提取为 {@link BlobDownloadResult}。
 *
 * @param response 原始 Axios 响应或 `Blob` 实例
 * @param fallbackFilename 响应头未携带文件名时的默认回退名
 * @returns 包含 `blob` 与安全 `filename` 的结果对象
 */
export function extractBlobDownloadResult(
  response: unknown,
  fallbackFilename: string,
): BlobDownloadResult {
  if (typeof Blob !== 'undefined' && response instanceof Blob) {
    return {
      blob: response,
      filename: fallbackFilename,
    };
  }
  const rawResponse = response as Partial<AxiosResponse<Blob>> | undefined;
  const blob = rawResponse?.data;
  if (typeof Blob === 'undefined' || !(blob instanceof Blob)) {
    throw new TypeError('下载响应不是有效的二进制 Blob 数据');
  }
  const disposition = getHeaderValue(
    rawResponse?.headers,
    'content-disposition',
  );
  return {
    blob,
    filename: parseContentDispositionFilename(disposition) ?? fallbackFilename,
  };
}

/**
 * 经受控 `requestClient` 发起二进制下载请求（自动注入鉴权头与租户头、支持 Blob JSON 异常嗅探及安全文件名提取）。
 *
 * @param method HTTP 请求方法（`GET` / `POST`）
 * @param url 接口路径
 * @param fallbackFilename 缺省文件名
 * @param options 请求体与附加请求配置
 * @returns 二进制下载结果封装
 */
export async function requestBlobDownload(
  method: 'GET' | 'POST',
  url: string,
  fallbackFilename: string,
  options?: { config?: AdminRequestConfig; data?: unknown },
): Promise<BlobDownloadResult> {
  const requestConfig: AdminRequestConfig = {
    silentError: true,
    ...options?.config,
    responseReturn: 'raw',
    responseType: 'blob',
  };
  const response =
    method === 'POST'
      ? await requestClient.post<unknown>(
          url,
          options?.data ?? {},
          requestConfig,
        )
      : await requestClient.get<unknown>(url, requestConfig);
  return extractBlobDownloadResult(response, fallbackFilename);
}

/**
 * 触发浏览器将下载得到的 `Blob` 或 {@link BlobDownloadResult} 保存到本地文件。
 *
 * @param result 二进制响应封装或 `Blob` 实例
 * @param fallbackFilename 缺少响应头文件名时的默认文件名
 * @returns 实际用于下载保存的文件名
 */
export function saveBlobDownload(
  result: Blob | BlobDownloadResult,
  fallbackFilename: string,
): string {
  const normalized: BlobDownloadResult =
    'blob' in result ? result : { blob: result, filename: fallbackFilename };
  const fileName = normalized.filename.trim() || fallbackFilename;
  downloadFileFromBlob({
    fileName,
    source: normalized.blob,
  });
  return fileName;
}
