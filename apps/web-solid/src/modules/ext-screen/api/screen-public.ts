import type {
  PublicScreenMetaVO,
  PublicScreenUnlockRequest,
  PublicScreenUnlockVO,
  ScreenSnapshotVO,
  ScreenThemeCode,
  ScreenWsTicketVO,
} from './types';

import { useAppConfig } from '@vben/hooks';
import { RequestClient } from '@vben/request';

import {
  AdminApiError,
  resolveFriendlyServerErrorMessage,
  SUCCESS_CODE,
} from '#/api';

/**
 * 公开免登录受控投屏 HTTP 客户端（`/public/ext/screen/**`）。
 * 物理隔离于管理端 `requestClient`：不注入 `satoken-admin` / `X-Tenant-Id`，
 * 且不触发 `onUnauthorized` 全局跳登录，避免 401 口令错误误伤匿名投屏流程。
 *
 * @author Ateng
 * @since 2026-12-12
 */

const PUBLIC_SCREEN_BASE = '/public/ext/screen';
const PUBLIC_SCREEN_TIMEOUT_MS = 15_000;

/** 公开投屏只读访问凭证请求头名称 */
export const SHARE_ACCESS_HEADER = 'X-Screen-Share-Token';

interface AxiosLikeError {
  message?: string;
  response?: {
    data?: {
      code?: unknown;
      data?: unknown;
      msg?: unknown;
      traceId?: unknown;
    };
    status?: number;
  };
}

function normalizeTheme(value: unknown): ScreenThemeCode {
  if (value === 'ateng-dark' || value === 'ateng-light') {
    return value;
  }
  return 'ateng-screen-dark';
}

function createPublicScreenHttpClient(): RequestClient {
  const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);
  const client = new RequestClient({
    baseURL: apiURL,
    responseReturn: 'data',
    timeout: PUBLIC_SCREEN_TIMEOUT_MS,
  });

  client.addResponseInterceptor({
    fulfilled: (response) => {
      const { config, data: responseData, status } = response;
      if (config?.responseReturn === 'raw') {
        return response;
      }
      if (
        status >= 200 &&
        status < 400 &&
        responseData &&
        typeof responseData === 'object' &&
        (responseData as { code?: unknown }).code === SUCCESS_CODE
      ) {
        return (responseData as { data?: typeof responseData }).data;
      }

      const envelope = (responseData ?? {}) as {
        code?: unknown;
        data?: unknown;
        msg?: unknown;
        traceId?: unknown;
      };
      const numericCode = Number(envelope.code ?? status);
      throw new AdminApiError({
        cause: response,
        code: Number.isFinite(numericCode) ? numericCode : status,
        data: envelope.data,
        msg: typeof envelope.msg === 'string' ? envelope.msg : '',
        status,
        traceId:
          typeof envelope.traceId === 'string' ? envelope.traceId : undefined,
      });
    },
    rejected: (error: unknown) => {
      if (error instanceof AdminApiError) {
        return Promise.reject(error);
      }
      const errLike = (error ?? {}) as AxiosLikeError;
      const status = errLike.response?.status;
      const respData = errLike.response?.data;
      let code = status ?? 0;
      let msg = typeof errLike.message === 'string' ? errLike.message : '';
      let data: unknown;
      let traceId: string | undefined;

      if (respData && typeof respData === 'object' && 'code' in respData) {
        const parsedCode = Number(respData.code);
        if (Number.isFinite(parsedCode)) {
          code = parsedCode;
        }
        if (typeof respData.msg === 'string') {
          msg = respData.msg;
        }
        data = respData.data;
        traceId =
          typeof respData.traceId === 'string' ? respData.traceId : undefined;
      }

      const finalMsg =
        code <= 0 || code >= 500
          ? resolveFriendlyServerErrorMessage(code, msg)
          : msg;

      return Promise.reject(
        new AdminApiError({
          cause: error,
          code,
          data,
          msg: finalMsg,
          status,
          traceId,
        }),
      );
    },
  });

  return client;
}

/** 公开免登录投屏专用无认证 HTTP 客户端单例 */
export const publicScreenClient = createPublicScreenHttpClient();

/**
 * 获取受控分享前置展示元信息（未解锁绝不返还画布与指标）。
 */
export async function getPublicScreenMetaApi(
  shareToken: string,
): Promise<PublicScreenMetaVO> {
  const meta = await publicScreenClient.get<PublicScreenMetaVO>(
    `${PUBLIC_SCREEN_BASE}/shares/${encodeURIComponent(shareToken.trim())}/meta`,
  );
  return {
    ...meta,
    canvasHeight: meta.canvasHeight || 1080,
    canvasWidth: meta.canvasWidth || 1920,
    passcodeRequired: meta.passcodeRequired ?? false,
    themeCode: normalizeTheme(meta.themeCode),
  };
}

/**
 * 执行公开投屏两步解锁的第二步（口令防爆破核验 -> 颁发只读访问凭证与首连 WS 票据）。
 */
export async function unlockPublicScreenApi(
  shareToken: string,
  payload?: PublicScreenUnlockRequest,
): Promise<PublicScreenUnlockVO> {
  const unlocked = await publicScreenClient.post<PublicScreenUnlockVO>(
    `${PUBLIC_SCREEN_BASE}/shares/${encodeURIComponent(shareToken.trim())}/unlock`,
    payload ?? {},
  );
  return {
    ...unlocked,
    accessExpiresInSeconds: unlocked.accessExpiresInSeconds || 0,
    publishedVersion: unlocked.publishedVersion || 1,
    realtimeEnabled: unlocked.realtimeEnabled ?? false,
    screenId: unlocked.screenId ?? '',
  };
}

/**
 * 凭有效 `X-Screen-Share-Token` 拉取已发布大屏全卡指标快照。
 */
export async function getPublicScreenSnapshotApi(
  shareToken: string,
  shareAccessToken: string,
): Promise<ScreenSnapshotVO> {
  const snapshot = await publicScreenClient.post<ScreenSnapshotVO>(
    `${PUBLIC_SCREEN_BASE}/shares/${encodeURIComponent(shareToken.trim())}/metrics/snapshot`,
    undefined,
    {
      headers: {
        [SHARE_ACCESS_HEADER]: shareAccessToken,
      },
    },
  );
  return {
    ...snapshot,
    items: Array.isArray(snapshot.items) ? snapshot.items : [],
    mode: 'published',
    screenId: snapshot.screenId ?? '',
    version: snapshot.version || 1,
  };
}

/**
 * 凭有效 `X-Screen-Share-Token` 换取新的 15 秒一次性 WS 短票据（供断线重连换票）。
 */
export async function issuePublicScreenWsTicketApi(
  shareToken: string,
  shareAccessToken: string,
): Promise<ScreenWsTicketVO> {
  return await publicScreenClient.post<ScreenWsTicketVO>(
    `${PUBLIC_SCREEN_BASE}/shares/${encodeURIComponent(shareToken.trim())}/ws-ticket`,
    undefined,
    {
      headers: {
        [SHARE_ACCESS_HEADER]: shareAccessToken,
      },
    },
  );
}
