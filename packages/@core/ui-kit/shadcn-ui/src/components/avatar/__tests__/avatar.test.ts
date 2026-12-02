import { createApp, h, nextTick } from 'vue';

import { describe, expect, it } from 'vitest';

import VbenAvatar from '../avatar.vue';

describe('vben avatar component', () => {
  it('renders fallbackText when provided instead of slicing last two chars of alt', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(VbenAvatar, {
          alt: '超级管理员',
          fallbackText: '超',
          src: '',
        }),
    });
    app.mount(container);
    await nextTick();
    try {
      expect(container.textContent).toBe('超');
    } finally {
      app.unmount();
      container.remove();
    }
  });

  it('falls back to last two uppercase chars of alt when fallbackText is omitted', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(VbenAvatar, {
          alt: 'avatar',
          src: '',
        }),
    });
    app.mount(container);
    await nextTick();
    try {
      expect(container.textContent).toBe('AR');
    } finally {
      app.unmount();
      container.remove();
    }
  });
});
