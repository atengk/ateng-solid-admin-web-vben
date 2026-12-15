import type { RouteRecordRaw } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';

import { $t } from '#/locales';

const BasicLayout = () => import('#/layouts/basic.vue');
const AuthPageLayout = () => import('#/layouts/auth.vue');
const FallbackLayout = () => import('#/layouts/fallback-layout.vue');

/** 全局 404 页面 */
const fallbackNotFoundRoute: RouteRecordRaw = {
  children: [
    {
      component: () => import('#/views/_core/fallback/not-found.vue'),
      meta: {
        hideInBreadcrumb: true,
        hideInMenu: true,
        hideInTab: true,
        title: '404',
      },
      name: 'FallbackNotFound',
      path: '',
    },
  ],
  component: FallbackLayout,
  meta: {
    hideInBreadcrumb: true,
    hideInMenu: true,
    hideInTab: true,
    title: '404',
  },
  name: 'FallbackNotFoundLayout',
  path: '/:path(.*)*',
};

/** 核心静态路由（工作台、个人中心、403 无权页与登录页） */
const coreRoutes: RouteRecordRaw[] = [
  {
    children: [
      {
        component: () => import('#/views/dashboard/index.vue'),
        meta: {
          affixTab: true,
          icon: 'lucide:layout-dashboard',
          keepAlive: true,
          order: -1,
          title: $t('page.dashboard.workspace'),
        },
        name: 'Dashboard',
        path: '/dashboard',
      },
      {
        component: () => import('#/views/_core/profile/index.vue'),
        meta: {
          allowZeroMenuAuth: true,
          fullPathKey: false,
          hideInMenu: true,
          icon: 'lucide:user',
          keepAlive: true,
          title: $t('page.auth.profile'),
        },
        name: 'Profile',
        path: '/profile',
      },
    ],
    component: BasicLayout,
    meta: {
      hideInBreadcrumb: true,
      title: 'Root',
    },
    name: 'Root',
    path: '/',
    redirect: preferences.app.defaultHomePath,
  },
  {
    children: [
      {
        component: () => import('#/views/_core/fallback/forbidden.vue'),
        meta: {
          hideInBreadcrumb: true,
          hideInMenu: true,
          hideInTab: true,
          title: '403',
        },
        name: 'Forbidden',
        path: '',
      },
    ],
    component: FallbackLayout,
    meta: {
      hideInBreadcrumb: true,
      hideInMenu: true,
      hideInTab: true,
      title: '403',
    },
    name: 'ForbiddenLayout',
    path: '/403',
  },
  {
    children: [
      {
        component: () => import('#/views/_core/authentication/login.vue'),
        meta: {
          hideInBreadcrumb: true,
          hideInMenu: true,
          hideInTab: true,
          ignoreAccess: true,
          title: $t('page.auth.login'),
        },
        name: 'Login',
        path: 'login',
      },
    ],
    component: AuthPageLayout,
    meta: {
      hideInTab: true,
      title: 'Authentication',
    },
    name: 'Authentication',
    path: '/auth',
    redirect: LOGIN_PATH,
  },
  {
    meta: {
      hideInBreadcrumb: true,
      hideInMenu: true,
      hideInTab: true,
      ignoreAccess: true,
      title: $t('page.auth.login'),
    },
    name: 'LoginAlias',
    path: '/login',
    redirect: (to) => ({
      path: LOGIN_PATH,
      query: to.query,
    }),
  },
];

export { coreRoutes, fallbackNotFoundRoute };
