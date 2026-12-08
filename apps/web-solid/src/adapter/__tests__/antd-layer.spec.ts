import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { h, nextTick, render } from 'vue';

import { ConfigProvider, message, Switch } from 'antdv-next';
import { afterEach, describe, expect, it } from 'vitest';

import {
  renderLayeredAntdHolder,
  wrapStandaloneAntdOverlay,
} from '../antd-layer';

/**
 * antdv-next 静态浮层与独立挂载浮层 CSS 级联层（`@layer antd`）隔离单元测试。
 *
 * @author Ateng
 * @since 2026-12-08
 */

function getCachePathStyles(): Array<{ path: string; text: string }> {
  return [
    ...document.head.querySelectorAll<HTMLStyleElement>(
      'style[data-cache-path]',
    ),
  ].map((styleEl) => ({
    path: styleEl.dataset.cachePath ?? '',
    text: styleEl.textContent ?? '',
  }));
}

async function flushAsyncRender(): Promise<void> {
  await nextTick();
  await new Promise((resolveTimer) => setTimeout(resolveTimer, 50));
  await nextTick();
}

describe('antdv-next css layer isolation', () => {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const webSolidSrcRoot = resolve(currentDir, '../..');
  const activeContainers: HTMLElement[] = [];

  afterEach(() => {
    message.destroy();
    for (const container of activeContainers.splice(0)) {
      render(null, container);
      container.remove();
    }
  });

  it('keeps static message styles inside @layer antd when holderRender is configured', async () => {
    ConfigProvider.config({
      holderRender: renderLayeredAntdHolder,
    });

    message.success('层隔离验证');
    await flushAsyncRender();

    expect(
      document.head.querySelector('style[vc-util-key="@ant-design-icons"]'),
    ).toBeNull();

    const cacheStyles = getCachePathStyles();
    const targetStyles = cacheStyles.filter(
      (item) =>
        item.path.includes('ant-design-icons|anticon') ||
        item.path.includes('Shared|ant') ||
        item.path.includes('Message-Message'),
    );

    expect(targetStyles.length).toBeGreaterThan(0);
    for (const item of targetStyles) {
      expect(item.path).toContain('|layer|');
      expect(item.text).toContain('@layer antd');
    }
  });

  it('wraps standalone rendered antdv-next overlay components inside @layer antd', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    activeContainers.push(container);

    render(
      wrapStandaloneAntdOverlay(() =>
        h(Switch, {
          checked: true,
          checkedChildren: '开',
          loading: true,
          unCheckedChildren: '停',
        }),
      ),
      container,
    );
    await flushAsyncRender();

    expect(
      container.querySelector('.ant-switch.ant-switch-loading'),
    ).not.toBeNull();
    expect(container.querySelector('.ant-switch-loading-icon')).not.toBeNull();
    expect(
      document.head.querySelector('style[vc-util-key="@ant-design-icons"]'),
    ).toBeNull();

    const cacheStyles = getCachePathStyles();
    const switchStyles = cacheStyles.filter((item) =>
      item.path.includes('Switch-Switch'),
    );
    expect(switchStyles.length).toBeGreaterThan(0);
    for (const item of switchStyles) {
      expect(item.path).toContain('|layer|');
      expect(item.text).toContain('@layer antd');
    }
  });

  it('guards app.vue, bootstrap.ts, and component adapter against unlayered mounts', () => {
    const appSource = readFileSync(resolve(webSolidSrcRoot, 'app.vue'), 'utf8');
    const bootstrapSource = readFileSync(
      resolve(webSolidSrcRoot, 'bootstrap.ts'),
      'utf8',
    );
    const componentAdapterSource = readFileSync(
      resolve(webSolidSrcRoot, 'adapter/component/index.ts'),
      'utf8',
    );

    expect(appSource).toContain('renderLayeredAntdHolder');
    expect(appSource).toMatch(/holderRender\s*:\s*renderLayeredAntdHolder/);

    expect(bootstrapSource).toContain('renderLayeredAntdHolder');
    expect(bootstrapSource).toMatch(
      /ConfigProvider\.config\(\s*\{[\s\S]*holderRender\s*:\s*renderLayeredAntdHolder/,
    );

    expect(componentAdapterSource).toContain('wrapStandaloneAntdOverlay');
    expect(componentAdapterSource).toMatch(
      /wrapStandaloneAntdOverlay\(\s*\(\)\s*=>\s*h\(\s*PreviewGroup/,
    );
    expect(componentAdapterSource).toMatch(
      /wrapStandaloneAntdOverlay\(\s*\(\)\s*=>\s*h\(\s*Modal/,
    );
  });
});
