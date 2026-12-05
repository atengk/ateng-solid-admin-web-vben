import type { SolidModuleDescriptor } from '#/extensions';

/**
 * 通知公告、站内信与可选 SSE 实时通道 VBen 生态端模块自注册描述符（零核心静态依赖）。
 *
 * @author Ateng
 * @since 2026-12-05
 */
const extNoticeModuleDescriptor: SolidModuleDescriptor = {
  id: 'notice',
  name: '通知公告',
  protectedRoutes: [
    {
      component: () => import('./views/inbox/index.vue'),
      meta: {
        hideInMenu: true,
        keepAlive: true,
        title: '我的通知',
      },
      name: 'ExtNoticeInbox',
      path: '/ext/notice/inbox',
    },
  ],
  slots: [
    {
      key: 'notice-bell',
      label: '通知铃铛',
      loader: () => import('./components/notice-bell-slot.vue'),
      order: 10,
      target: 'header-right',
    },
  ],
};

export default extNoticeModuleDescriptor;
