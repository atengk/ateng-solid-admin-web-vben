const BasicLayout = () => import('./basic.vue');
const AuthPageLayout = () => import('./auth.vue');
const FallbackLayout = () => import('./fallback-layout.vue');

const IFrameView = () => import('@vben/layouts').then((m) => m.IFrameView);

export { AuthPageLayout, BasicLayout, FallbackLayout, IFrameView };
