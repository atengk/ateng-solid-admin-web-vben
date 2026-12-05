import type { ExtFileVO } from '../api/file';

import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sanitizeDirectUploadHeaders } from '../api/file';
import {
  MAX_FILE_CONCURRENCY,
  MAX_PART_CONCURRENCY,
  useExtFileUpload,
} from '../composables/use-ext-file-upload';

/**
 * 文件三态并发上传调度器单元测试。
 *
 * @author Ateng
 * @since 2026-12-04
 */

function createDeferred() {
  let resolve!: () => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}

function createSampleFileVO(id: string, name: string): ExtFileVO {
  return {
    accessLevel: 'PRIVATE',
    contentType: 'application/octet-stream',
    createTime: '2026-12-04 10:00:00',
    fileCategory: 'OTHER',
    fileExt: 'bin',
    fileSize: 1024,
    id,
    objectKey: `tenant-1/${name}`,
    originalName: name,
    storageType: 'LOCAL',
    tenantId: '1',
    uploadUserId: '1',
    uploadUserName: 'admin',
  };
}

function mountUploadComposable(
  options: Parameters<typeof useExtFileUpload>[0] = {},
) {
  let state!: ReturnType<typeof useExtFileUpload>;
  const container = document.createElement('div');
  document.body.append(container);

  const Host = defineComponent({
    setup() {
      state = useExtFileUpload(options);
      return () => h('div');
    },
  });

  const app = createApp(Host);
  app.mount(container);

  return {
    state,
    unmount: () => {
      app.unmount();
      container.remove();
    },
  };
}

describe('useExtFileUpload', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizeDirectUploadHeaders 必须剥离认证与租户受限头', () => {
    const cleaned = sanitizeDirectUploadHeaders({
      Authorization: 'Bearer x',
      'Content-Length': '123',
      'Content-Type': 'image/png',
      'satoken-admin': 'tok',
      'X-Custom-Tag': 'ok',
      'x-tenant-id': '100',
    });
    expect(cleaned).toEqual({
      'Content-Type': 'image/png',
      'X-Custom-Tag': 'ok',
    });
  });

  it('严格限制最多 2 个文件并发执行', async () => {
    const inflight: ReturnType<typeof createDeferred>[] = [];
    let activeCount = 0;
    let maxObserved = 0;

    const { state, unmount } = mountUploadComposable({
      confirmUpload: async (token) => createSampleFileVO(token, `${token}.txt`),
      getActiveTenantId: () => '1',
      initUpload: async (req) => ({
        expireAt: '2026-12-04 12:00:00',
        objectKey: `tenant-1/${req.originalName}`,
        partSize: req.fileSize,
        totalParts: 1,
        uploadMode: 'PRESIGNED_SINGLE',
        uploadToken: `tok-${req.originalName}`,
        uploadUrl: `https://oss.example.com/${req.originalName}`,
      }),
      putPresigned: async () => {
        activeCount += 1;
        maxObserved = Math.max(maxObserved, activeCount);
        const gate = createDeferred();
        inflight.push(gate);
        await gate.promise;
        activeCount -= 1;
      },
    });

    const files = ['a.txt', 'b.txt', 'c.txt', 'd.txt'].map(
      (name) => new File(['hello'], name, { type: 'text/plain' }),
    );
    state.enqueueFiles(files);

    await vi.waitFor(() => {
      expect(inflight.length).toBe(MAX_FILE_CONCURRENCY);
    });
    expect(maxObserved).toBe(MAX_FILE_CONCURRENCY);

    while (inflight.length > 0) {
      inflight.shift()?.resolve();
      await nextTick();
      await new Promise((r) => setTimeout(r, 0));
    }

    await vi.waitFor(() => {
      expect(state.successCount.value).toBe(4);
    });
    expect(maxObserved).toBe(MAX_FILE_CONCURRENCY);
    unmount();
  });

  it('分片预签名模式限制单文件最多 3 个分片并发', async () => {
    let activeParts = 0;
    let maxParts = 0;
    const gates: ReturnType<typeof createDeferred>[] = [];

    const { state, unmount } = mountUploadComposable({
      confirmUpload: async (token) => createSampleFileVO(token, 'big.bin'),
      getActiveTenantId: () => '1',
      initUpload: async () => ({
        expireAt: '2026-12-04 12:00:00',
        objectKey: 'tenant-1/big.bin',
        partSize: 5,
        partUrls: Array.from({ length: 6 }, (_, idx) => ({
          partNumber: idx + 1,
          uploadUrl: `https://oss.example.com/part-${idx + 1}`,
        })),
        totalParts: 6,
        uploadMode: 'PRESIGNED_MULTIPART',
        uploadToken: 'multi-tok',
      }),
      putPresigned: async () => {
        activeParts += 1;
        maxParts = Math.max(maxParts, activeParts);
        const gate = createDeferred();
        gates.push(gate);
        await gate.promise;
        activeParts -= 1;
      },
    });

    const blob = new Uint8Array(30);
    state.enqueueFiles([
      new File([blob], 'big.bin', { type: 'application/octet-stream' }),
    ]);

    await vi.waitFor(() => {
      expect(gates.length).toBe(MAX_PART_CONCURRENCY);
    });
    expect(maxParts).toBe(MAX_PART_CONCURRENCY);

    while (gates.length > 0 || state.hasActiveTasks.value) {
      const next = gates.shift();
      if (next) {
        next.resolve();
      }
      await new Promise((r) => setTimeout(r, 0));
    }

    expect(state.tasks[0]?.status).toBe('success');
    unmount();
  });

  it('取消上传调用后端 abort 并支持重试成功；切租户时自动中止在传任务', async () => {
    const activeTenant = ref('100');
    const abortCalls: string[] = [];
    const tenantAborted = vi.fn();
    let shouldHold = true;
    let holdGate = createDeferred();

    const { state, unmount } = mountUploadComposable({
      abortUpload: async (token) => {
        abortCalls.push(token);
      },
      confirmUpload: async (token) => createSampleFileVO(token, 'doc.pdf'),
      getActiveTenantId: () => activeTenant.value,
      initUpload: async () => ({
        expireAt: '2026-12-04 12:00:00',
        objectKey: 'tenant-1/doc.pdf',
        partSize: 100,
        totalParts: 1,
        uploadMode: 'PRESIGNED_SINGLE',
        uploadToken: 'tok-cancel',
        uploadUrl: 'https://oss.example.com/doc.pdf',
      }),
      onTenantChangedAbort: tenantAborted,
      putPresigned: async (_url, _payload, _headers, signal) => {
        if (!shouldHold) {
          return;
        }
        await new Promise<void>((resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
          holdGate.promise.then(resolve, reject);
        });
      },
    });

    state.enqueueFiles([
      new File(['pdf'], 'doc.pdf', { type: 'application/pdf' }),
    ]);

    await vi.waitFor(() => {
      expect(state.tasks[0]?.status).toBe('uploading');
    });

    const firstTask = state.tasks[0];
    expect(firstTask).toBeDefined();
    const taskId = firstTask?.id ?? '';
    state.cancelTask(taskId);

    await vi.waitFor(() => {
      expect(state.tasks[0]?.status).toBe('canceled');
    });
    expect(abortCalls).toContain('tok-cancel');

    holdGate = createDeferred();
    state.retryTask(taskId);

    await vi.waitFor(() => {
      expect(state.tasks[0]?.status).toBe('uploading');
    });

    activeTenant.value = '200';
    await nextTick();

    await vi.waitFor(() => {
      expect(tenantAborted).toHaveBeenCalledTimes(1);
    });

    shouldHold = false;
    state.retryTask(taskId);
    await vi.waitFor(() => {
      expect(state.tasks[0]?.status).toBe('success');
    });

    unmount();
  });

  it('当后端 Jackson 将 Long 型 partSize/totalParts 序列化为字符串时仍正确切分多分片大小', async () => {
    const partSizes: number[] = [];

    const { state, unmount } = mountUploadComposable({
      confirmUpload: async (token) => createSampleFileVO(token, 'mp-str.bin'),
      getActiveTenantId: () => '1',
      initUpload: async () => ({
        expireAt: '2026-12-04 12:00:00',
        objectKey: 'tenant-1/mp-str.bin',
        partSize: '5',
        partUrls: [
          { partNumber: 1, uploadUrl: 'https://oss.example.com/p1' },
          { partNumber: 2, uploadUrl: 'https://oss.example.com/p2' },
          { partNumber: 3, uploadUrl: 'https://oss.example.com/p3' },
        ],
        totalParts: '3',
        uploadMode: 'PRESIGNED_MULTIPART',
        uploadToken: 'tok-str-mp',
      }),
      putPresigned: async (_url, payload) => {
        partSizes.push(payload.size);
      },
    });

    state.enqueueFiles([
      new File([new Uint8Array(12)], 'mp-str.bin', {
        type: 'application/octet-stream',
      }),
    ]);

    await vi.waitFor(() => {
      expect(state.tasks[0]?.status).toBe('success');
    });
    expect(partSizes.toSorted((a, b) => a - b)).toEqual([2, 5, 5]);
    unmount();
  });
});
