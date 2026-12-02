import type { Component, VNode } from 'vue';
import type {
  RouteLocationNormalizedLoaded,
  RouteLocationNormalizedLoadedGeneric,
} from 'vue-router';

import { computed, defineComponent, h } from 'vue';

import { preferences, usePreferences } from '@vben/preferences';

const namedRouteWrapperCache = new WeakMap<object, Map<string, Component>>();
const componentTypeIdMap = new WeakMap<object, number>();
let nextComponentTypeId = 1;

function isWrappableComponentType(
  rawType: unknown,
): rawType is Component & object {
  return (
    (typeof rawType === 'object' && rawType !== null) ||
    typeof rawType === 'function'
  );
}

function resolveNamedRouteComponent(
  rawType: unknown,
  routeName: unknown,
): unknown {
  if (typeof routeName !== 'string' || !routeName) {
    return rawType;
  }
  if (!isWrappableComponentType(rawType)) {
    return rawType;
  }
  const componentMeta = rawType as { __name?: unknown; name?: unknown };
  const componentName = componentMeta.name ?? componentMeta.__name;
  if (componentName === routeName) {
    return rawType;
  }

  // 不直接篡改原 SFC 定义的 name，改为按 (组件引用, routeName) 稳定缓存薄包装组件，
  // 既隔离多路由复用同一组件时的 KeepAlive 缓存，又避免重建路由后引用漂移。
  let wrappersByName = namedRouteWrapperCache.get(rawType);
  if (!wrappersByName) {
    wrappersByName = new Map();
    namedRouteWrapperCache.set(rawType, wrappersByName);
  }
  const cached = wrappersByName.get(routeName);
  if (cached) {
    return cached;
  }
  const wrapped = defineComponent({
    name: routeName,
    setup(props, { attrs, slots }) {
      return () => h(rawType, { ...props, ...attrs }, slots);
    },
  });
  wrappersByName.set(routeName, wrapped);
  return wrapped;
}

function toRawChildren(children: VNode['children']): Parameters<typeof h>[2] {
  if (
    children === null ||
    typeof children === 'string' ||
    Array.isArray(children)
  ) {
    return children ?? undefined;
  }
  return children as Record<string, unknown>;
}

/**
 * 转换组件，确保组件 `name` 与当前路由 `route.name` 对齐而不污染共享组件定义。
 * @param component
 * @param route
 */
export function transformComponent(
  component: VNode,
  route: RouteLocationNormalizedLoadedGeneric,
) {
  // 组件视图未找到，如果有设置后备视图，则返回后备视图，如果没有，则抛出错误
  if (!component) {
    console.error(
      'Component view not found，please check the route configuration',
    );
    return undefined;
  }

  const routeName = route.name;
  if (typeof routeName !== 'string' || !routeName) {
    return component;
  }

  const resolvedType = resolveNamedRouteComponent(component.type, routeName);
  if (resolvedType === component.type) {
    return component;
  }

  return h(
    resolvedType as Component,
    component.props ?? undefined,
    toRawChildren(component.children),
  );
}

/**
 * 为 `<KeepAlive>` 生成绑定底层组件实例身份的稳定缓存键，
 * 防止同路径动态切换底层组件时触发 Vue `activate -> patch` 卸载崩溃。
 * @param component
 * @param route
 * @param baseKey
 */
export function getKeepAliveComponentKey(
  component: undefined | VNode,
  route: RouteLocationNormalizedLoadedGeneric,
  baseKey: string,
): string {
  const resolvedType = resolveNamedRouteComponent(component?.type, route.name);
  if (!isWrappableComponentType(resolvedType)) {
    return baseKey;
  }
  let typeId = componentTypeIdMap.get(resolvedType);
  if (!typeId) {
    typeId = nextComponentTypeId++;
    componentTypeIdMap.set(resolvedType, typeId);
  }
  return `${baseKey}::${typeId}`;
}

/**
 * Layout相关hook
 */
export function useLayoutHook() {
  const { keepAlive } = usePreferences();
  /**
   * 是否使用动画
   */
  const getEnabledTransition = computed(() => {
    const { transition } = preferences;
    const transitionName = transition.name;
    return transitionName && transition.enable;
  });

  /**
   * 获取路由过渡动画
   * @param _route
   */
  function getTransitionName(_route: RouteLocationNormalizedLoaded) {
    // 如果偏好设置未设置，则不使用动画
    const { tabbar, transition } = preferences;
    const transitionName = transition.name;
    if (!transitionName || !transition.enable) {
      return undefined;
    }

    // 标签页未启用或者未开启缓存，则使用全局配置动画
    if (!tabbar.enable || !keepAlive) {
      return transitionName;
    }

    // 如果页面已经加载过，则不使用动画
    // if (route.meta.loaded) {
    //   return;
    // }
    // 已经打开且已经加载过的页面不使用动画
    // const inTabs = getCachedTabs.value.includes(route.name as string);

    // return inTabs && route.meta.loaded ? undefined : transitionName;
    return transitionName;
  }

  return {
    getEnabledTransition,
    getTransitionName,
  };
}
