/* eslint-disable vue/one-component-per-file */

import type { App } from 'vue';

import { createApp, defineComponent, h } from 'vue';

import { preferences, updatePreferences } from '@vben/preferences';
import { initStores, useAccessStore, useUserStore } from '@vben/stores';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import AccessControl from '../access-control.vue';
import { registerAccessDirective } from '../directive';
import { useAccess } from '../use-access';

describe('ateng-solid access extensions', () => {
  let activeApp: App | undefined;

  async function setupTestApp(template: string) {
    const Host = defineComponent({
      components: { AccessControl },
      template,
    });
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp(Host);
    await initStores(app, { namespace: 'solid-access-test' });
    registerAccessDirective(app);
    app.mount(container);
    activeApp = app;
    return container;
  }

  beforeEach(async () => {
    localStorage.clear();
    updatePreferences({
      app: {
        accessMode: 'backend',
      },
    });
    await setupTestApp('<div />');
  });

  afterEach(() => {
    activeApp?.unmount();
    activeApp = undefined;
    document.body.innerHTML = '';
  });

  it('allows *:*:* wildcard and super_admin role for any code, but never bypasses for admin alias', () => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    const { hasAccessByCodes, hasAccessByRoles } = useAccess();

    // 1. 普通 'admin' 或 'tenant_admin' 不得免检
    userStore.setUserRoles(['admin', 'tenant_admin']);
    accessStore.setAccessCodes(['system:user:list']);
    expect(hasAccessByCodes(['system:user:create'])).toBe(false);
    expect(hasAccessByCodes(['system:user:list'])).toBe(true);
    expect(hasAccessByRoles(['super_admin'])).toBe(false);

    // 2. 通配符 *:*:* 放行任意细粒度权限码，但不自动放行角色校验
    accessStore.setAccessCodes(['*:*:*']);
    expect(hasAccessByCodes(['system:tenant:delete'])).toBe(true);
    expect(hasAccessByRoles(['super_admin'])).toBe(false);

    // 3. super_admin 角色全放行权限码校验
    accessStore.setAccessCodes([]);
    userStore.setUserRoles(['super_admin']);
    expect(hasAccessByCodes(['system:role:delete'])).toBe(true);
    expect(hasAccessByRoles(['super_admin'])).toBe(true);
    expect(hasAccessByRoles(['tenant_admin'])).toBe(false);
  });

  it('supports some and every matching semantics for codes and roles', () => {
    const accessStore = useAccessStore();
    const userStore = useUserStore();
    const { hasAccessByCodes, hasAccessByRoles } = useAccess();

    userStore.setUserRoles(['auditor', 'operator']);
    accessStore.setAccessCodes(['system:log:list', 'system:dict:list']);

    expect(hasAccessByCodes([])).toBe(false);
    expect(hasAccessByRoles([])).toBe(false);
    expect(
      hasAccessByCodes(['system:log:list', 'system:user:list'], 'some'),
    ).toBe(true);
    expect(
      hasAccessByCodes(['system:log:list', 'system:user:list'], 'every'),
    ).toBe(false);
    expect(
      hasAccessByCodes(['system:log:list', 'system:dict:list'], 'every'),
    ).toBe(true);
    expect(hasAccessByRoles(['auditor', 'super_admin'], 'some')).toBe(true);
    expect(hasAccessByRoles(['auditor', 'super_admin'], 'every')).toBe(false);
  });

  it('evaluates v-access:role and v-access:code accurately in backend accessMode', async () => {
    activeApp?.unmount();
    document.body.innerHTML = '';

    expect(preferences.app.accessMode).toBe('backend');

    const container = document.createElement('div');
    document.body.append(container);
    const Host = defineComponent({
      components: { AccessControl },
      render() {
        return h('div', [
          h(AccessControl, { codes: ['tenant_admin'], type: 'role' }, () =>
            h('span', { 'data-testid': 'comp-role-ok' }, 'comp-role'),
          ),
          h(
            AccessControl,
            { codes: ['system:post:create'], type: 'code' },
            () => h('span', { 'data-testid': 'comp-code-ok' }, 'comp-code'),
          ),
        ]);
      },
    });
    const app = createApp(Host);
    await initStores(app, { namespace: 'solid-access-comp' });
    useUserStore().setUserRoles(['tenant_admin']);
    useAccessStore().setAccessCodes(['system:post:create']);
    app.mount(container);

    expect(
      container.querySelector('[data-testid="comp-role-ok"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-testid="comp-code-ok"]'),
    ).not.toBeNull();
    app.unmount();
    container.remove();

    const dirContainer = document.createElement('div');
    document.body.append(dirContainer);
    const DirHost = defineComponent({
      template: `
        <div>
          <button v-access:role="'tenant_admin'" data-testid="dir-role-ok">ok</button>
          <button v-access:role="'super_admin'" data-testid="dir-role-deny">no</button>
          <button v-access:code="'system:post:create'" data-testid="dir-code-ok">ok</button>
          <button v-access:code="'system:post:delete'" data-testid="dir-code-deny">no</button>
          <button v-access:code.every="['system:post:create', 'system:post:delete']" data-testid="dir-code-every-deny">no</button>
        </div>
      `,
    });
    const dirApp = createApp(DirHost);
    await initStores(dirApp, { namespace: 'solid-access-dir' });
    registerAccessDirective(dirApp);
    useUserStore().setUserRoles(['tenant_admin']);
    useAccessStore().setAccessCodes(['system:post:create']);
    dirApp.mount(dirContainer);
    activeApp = dirApp;

    expect(
      dirContainer.querySelector('[data-testid="dir-role-ok"]'),
    ).not.toBeNull();
    expect(
      dirContainer.querySelector('[data-testid="dir-role-deny"]'),
    ).toBeNull();
    expect(
      dirContainer.querySelector('[data-testid="dir-code-ok"]'),
    ).not.toBeNull();
    expect(
      dirContainer.querySelector('[data-testid="dir-code-deny"]'),
    ).toBeNull();
    expect(
      dirContainer.querySelector('[data-testid="dir-code-every-deny"]'),
    ).toBeNull();
  });
});
