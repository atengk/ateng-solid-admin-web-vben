/**
 * 同源动态加载 AtengJob 官方免登 iframe 桥接 IIFE 脚本（/admin/ext/job/console/ateng-job/embed-sdk.js）。
 * 恪守 VBen 纯生态零私有 npm 包边界：完全复用后端受权代理透出的同源官方脚本，挂载全局 window.AtengJobEmbed。
 *
 * @author Ateng
 * @since 2027-01-01
 */

export type JobEmbedTheme = 'dark' | 'light';
export type JobEmbedDensity = 'compact' | 'default';
export type JobEmbedSidebarMode = 'collapsed' | 'expanded' | 'hidden';
export type JobEmbedAuthMode = 'cookie' | 'token';

export interface JobEmbedCapabilities {
  /** 控制面是否已启用 CEL 条件表达式沙箱插件 */
  celExpression: boolean;
  /** 控制面是否已启用跨执行全文日志检索插件 */
  logSearch: boolean;
}

export interface JobEmbedThemeChangePayload {
  density?: JobEmbedDensity;
  primaryColor?: string;
  sidebar?: JobEmbedSidebarMode;
  theme?: JobEmbedTheme;
}

export interface JobEmbedAccessTokenResult {
  accessToken: string;
  expiresAt?: number;
}

export type JobEmbedTokenProvider = (
  reason: 'init' | 'refresh',
) =>
  | JobEmbedAccessTokenResult
  | null
  | Promise<JobEmbedAccessTokenResult | null | string | undefined>
  | string
  | undefined;

export interface JobEmbedMountOptions {
  allowedOrigin?: string;
  authHeaderName?: string;
  authHeaderPrefix?: string;
  authMode?: JobEmbedAuthMode;
  consoleUrl: string;
  container?: HTMLElement;
  density?: JobEmbedDensity;
  getAccessToken?: JobEmbedTokenProvider;
  iframe?: HTMLIFrameElement;
  initialPath?: string;
  onAuthRefreshError?: (error: unknown) => void;
  onCapabilities?: (capabilities: JobEmbedCapabilities) => void;
  onReady?: () => void;
  onRouteChange?: (path: string, search: string) => void;
  primaryColor?: string;
  sidebar?: JobEmbedSidebarMode;
  syncHostQuery?: boolean | string;
  tenantHeaderName?: string;
  tenantId?: string;
  theme?: JobEmbedTheme;
}

export interface JobEmbedBridgeHandle {
  destroy(): void;
  getCapabilities(): JobEmbedCapabilities | null;
  readonly iframe: HTMLIFrameElement;
  navigate(path: string): void;
  setSidebar(mode: JobEmbedSidebarMode): void;
  setTenant(tenantId: string): void;
  setTheme(options: JobEmbedThemeChangePayload): void;
  setToken(accessToken: string, expiresAt?: number, tenantId?: string): void;
}

export interface JobEmbedSdkApi {
  mount(options: JobEmbedMountOptions): JobEmbedBridgeHandle;
}

interface JobEmbedGlobalWindow extends Window {
  AtengJobEmbed?: JobEmbedSdkApi;
}

const DEFAULT_CONSOLE_URL = '/admin/ext/job/console/ateng-job/';
const DEFAULT_LOAD_TIMEOUT_MS = 15_000;
const inflightLoads = new Map<string, Promise<JobEmbedSdkApi>>();

/**
 * 基于控制台同源根路径归一化 IIFE 桥接脚本加载地址。
 *
 * @param consoleUrl 同源控制台入口路径
 * @returns 同源 embed-sdk.js 路径
 */
export function resolveJobEmbedSdkUrl(consoleUrl?: string): string {
  const normalized = (consoleUrl?.trim() || DEFAULT_CONSOLE_URL).replace(
    /\/+$/,
    '',
  );
  return `${normalized}/embed-sdk.js`;
}

function readGlobalSdk(): JobEmbedSdkApi | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const sdk = (window as JobEmbedGlobalWindow).AtengJobEmbed;
  if (sdk && typeof sdk.mount === 'function') {
    return sdk;
  }
  return null;
}

/**
 * 按需动态加载同源官方 embed-sdk.js，内置并发去重与超时清理，失败后可再次重试。
 *
 * @param consoleUrl 同源控制台入口路径
 * @param timeoutMs 脚本加载超时时间（毫秒，默认 15000）
 * @returns 全局 AtengJobEmbed 挂载接口
 */
export function loadJobEmbedSdk(
  consoleUrl?: string,
  timeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
): Promise<JobEmbedSdkApi> {
  const existing = readGlobalSdk();
  if (existing) {
    return Promise.resolve(existing);
  }

  const sdkUrl = resolveJobEmbedSdkUrl(consoleUrl);
  const inflight = inflightLoads.get(sdkUrl);
  if (inflight) {
    return inflight;
  }

  const task = new Promise<JobEmbedSdkApi>((resolveSdk, rejectSdk) => {
    if (typeof document === 'undefined') {
      rejectSdk(new Error('当前运行环境缺少 DOM，无法加载调度控制台桥接脚本'));
      return;
    }

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;
    script.src = sdkUrl;
    script.dataset.extJobEmbedSdk = 'true';

    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      script.remove();
      inflightLoads.delete(sdkUrl);
      rejectSdk(new Error('加载调度控制台桥接脚本超时，请检查后端代理连通性'));
    }, timeoutMs);

    const finalize = (error?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      if (error) {
        script.remove();
        inflightLoads.delete(sdkUrl);
        rejectSdk(error);
        return;
      }
      const loaded = readGlobalSdk();
      if (!loaded) {
        script.remove();
        inflightLoads.delete(sdkUrl);
        rejectSdk(
          new Error('调度控制台桥接脚本已加载但未暴露 AtengJobEmbed 接口'),
        );
        return;
      }
      inflightLoads.delete(sdkUrl);
      resolveSdk(loaded);
    };

    script.addEventListener('load', () => finalize());
    script.addEventListener('error', () =>
      finalize(
        new Error('加载调度控制台桥接脚本失败，请检查同源反代与上游服务状态'),
      ),
    );

    document.head.append(script);
  });

  inflightLoads.set(sdkUrl, task);
  return task;
}

/**
 * 清理测试期并发加载缓存（仅用于单元测试隔离）。
 */
export function resetJobEmbedSdkLoaderForTest(): void {
  inflightLoads.clear();
}
